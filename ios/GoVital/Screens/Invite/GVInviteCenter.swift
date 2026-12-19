import Foundation
import Observation

/// Einladungscodes lesen: aus der Eingabe (Großbuchstaben, ohne Leerzeichen und Bindestriche) oder aus einem Link
/// (https://xyntal.com/j/<code>, govital://j/<code>).
enum GVInviteCode {
    static let minimumLength = 4
    static let maximumLength = 64

    /// Normalisiert eine Eingabe. Ein eingefügter Link wird auf den Code gekürzt.
    static func normalize(_ input: String) -> String {
        let trimmed = input.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.contains("/"), let url = URL(string: trimmed), let code = fromLink(url) {
            return code
        }
        let cleaned = trimmed.uppercased().unicodeScalars.filter { scalar in
            ("A"..."Z").contains(Character(scalar)) || ("0"..."9").contains(Character(scalar))
        }
        return String(String.UnicodeScalarView(cleaned).prefix(maximumLength))
    }

    /// Code aus einem GoVital-Einladungslink. nil für alles andere.
    static func fromLink(_ url: URL) -> String? {
        let scheme = url.scheme?.lowercased()
        let host = url.host?.lowercased()
        var parts = url.pathComponents.filter { $0 != "/" }
        if scheme == "govital" {
            // govital://j/<code>: „j“ steht als Host da.
            if host == "j" {
                // ok
            } else if parts.first == "j" {
                parts.removeFirst()
            } else {
                return nil
            }
        } else if scheme == "https", host == "xyntal.com" || host == "www.xyntal.com", parts.first == "j" {
            parts.removeFirst()
        } else {
            return nil
        }
        guard parts.count == 1 else { return nil }
        let code = normalize(parts[0])
        return code.count >= minimumLength ? code : nil
    }

    /// Code aus einem gescannten Text (nur Links, kein loser Text).
    static func fromScanned(_ text: String) -> String? {
        guard let url = URL(string: text.trimmingCharacters(in: .whitespacesAndNewlines)) else { return nil }
        return fromLink(url)
    }
}

/// Was der Einladungsablauf zeigen soll: Code und, falls schon geladen, die Vorschau.
struct GVInviteStart: Identifiable {
    let id = UUID()
    let code: String
    var preview: GVInvitePreview?
}

/// Steuert „nur auf Einladung“ über alle Bildschirme: offener Ablauf (Vollbild), Code-Prüfung mit Sperre nach 429,
/// Hinweis-Toast auf oberster Ebene. Lebt so lange wie die App.
@MainActor
@Observable
final class GVInviteCenter {
    /// Offener Ablauf (Vorschau → Konto → Fragen → Ergebnis).
    var active: GVInviteStart?
    /// Eingabe der Code-Felder (Willkommen und Blatt „Einladungscode eingeben“ teilen sie).
    var codeText = ""
    /// Fehler unter dem Code-Feld.
    var codeError: String?
    private(set) var isChecking = false
    /// Nach 429 bleibt „Weiter“ bis hierhin aus.
    private(set) var blockedUntil: Date?
    /// Blatt „Einladungscode eingeben“ (angemeldet, Fast geschafft).
    var showsCodeEntry = false
    /// Toast auf oberster Ebene, z. B. „Du bist schon Mitglied von …“.
    var toast: String?

    var isBlocked: Bool {
        guard let blockedUntil else { return false }
        return blockedUntil > .now
    }

    /// Sperre nach 429 aufheben, sobald sie abgelaufen ist (isBlocked hängt an der Uhrzeit und wird sonst nicht neu gelesen).
    func unblockIfExpired() {
        if let blockedUntil, blockedUntil <= .now { self.blockedUntil = nil }
    }

    var normalizedCode: String { GVInviteCode.normalize(codeText) }

    var canContinue: Bool {
        !isChecking && !isBlocked && normalizedCode.count >= GVInviteCode.minimumLength
    }

    /// Wartet, bis das Blatt „Einladungscode eingeben“ zu ist (zwei Präsentationen gleichzeitig gehen schief).
    private var queuedStart: GVInviteStart?

    /// Öffnet den Ablauf. Ist das Blatt offen, erst schließen; sheetDismissed() öffnet dann.
    private func present(_ start: GVInviteStart) {
        if showsCodeEntry {
            queuedStart = start
            showsCodeEntry = false
        } else {
            active = start
        }
    }

    /// onDismiss des Blatts „Einladungscode eingeben“.
    func sheetDismissed() {
        guard let queued = queuedStart else { return }
        queuedStart = nil
        active = queued
    }

    /// Link aus onOpenURL. Nicht unterstützte Links werden ignoriert.
    func handle(url: URL, session: SessionStore) {
        guard GoVitalFeatures.inviteOnly, let code = GVInviteCode.fromLink(url) else { return }
        codeText = code
        codeError = nil
        present(GVInviteStart(code: code, preview: nil))
    }

    /// Code aus dem Scanner (nachdem der Scanner geschlossen ist): direkt in den Ablauf.
    func openScanned(_ code: String) {
        codeText = code
        codeError = nil
        present(GVInviteStart(code: code, preview: nil))
    }

    /// „Weiter“ unter dem Code-Feld: Vorschau laden, bei Erfolg den Ablauf öffnen, sonst Fehler unter dem Feld.
    func checkEnteredCode(session: SessionStore) async {
        guard canContinue else { return }
        let code = normalizedCode
        isChecking = true
        codeError = nil
        defer { isChecking = false }
        do {
            let preview = try await Self.loadPreview(code: code, session: session)
            present(GVInviteStart(code: code, preview: preview))
        } catch is CancellationError {
            return
        } catch {
            codeError = message(for: error)
        }
    }

    /// Text für Fehler beim Prüfen. 429 sperrt „Weiter“ 60 Sekunden.
    func message(for error: Error) -> String {
        if let appError = error as? AppError {
            if appError.isGoVitalInviteInvalid { return APIClient.goVitalInviteInvalidText }
            if appError.isGoVitalInviteRateLimited {
                blockedUntil = Date.now.addingTimeInterval(60)
                return APIClient.goVitalInviteRateText
            }
            if case .network = appError { return APIClient.goVitalInviteOfflineText }
        }
        return AppError.displayText(for: error)
    }

    /// GET /join/:code, angemeldet mit Token (dann kommt state mit). Andere oder fehlende Marke: ungültig.
    static func loadPreview(code: String, session: SessionStore) async throws -> GVInvitePreview {
        let preview: GVInvitePreview
        if session.state == .signedIn {
            preview = try await session.withAccess { token in
                try await session.api.goVitalInvitePreview(code: code, token: token)
            }
        } else {
            preview = try await session.api.goVitalInvitePreview(code: code, token: nil)
        }
        // Nur Codes der GoVital-Marke. Fehlt brandId (oder im Build die Marke), gilt der Code als ungültig.
        guard let brand = preview.brandId, !GoVitalConfig.brandId.isEmpty,
              brand.caseInsensitiveCompare(GoVitalConfig.brandId) == .orderedSame else {
            throw AppError.stale(APIClient.goVitalInviteInvalidMarker)
        }
        return preview
    }

    /// Beim Ende der Sitzung. endedSignedInSession: Es war jemand angemeldet (Abmelden, Sitzung abgelaufen) – dann
    /// bleibt nichts stehen. Sonst (App-Start mit ungültiger gespeicherter Sitzung) bleibt ein schon über einen Link
    /// geöffneter Ablauf offen.
    func reset(endedSignedInSession: Bool) {
        showsCodeEntry = false
        codeError = nil
        guard endedSignedInSession else { return }
        codeText = ""
        queuedStart = nil
        blockedUntil = nil
        active = nil
    }
}
