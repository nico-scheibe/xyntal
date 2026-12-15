import Foundation
import Observation

/// Ein Einladungscode, der auf den Beitritt wartet. Kommt aus einem geöffneten Link (Universal Link oder
/// xyntal://j/<code>), aus der Zwischenablage nach der Installation oder aus der Eingabe von Hand.
///
/// Der Code bleibt gespeichert, bis der Beitritt abgeschlossen oder abgebrochen ist. So geht er beim
/// SMS-Schritt oder einem Neustart der App nicht verloren. Er ist kein Geheimnis, nur eine Einladung.
@MainActor
@Observable
final class InviteStore {
    static let shared = InviteStore()

    private static let codeKey = "pendingInviteCode"

    /// Der Code, für den der Beitritt gerade läuft. RootView zeigt dann den Beitritt.
    private(set) var pendingCode: String?

    private init() {
        pendingCode = UserDefaults.standard.string(forKey: Self.codeKey).flatMap { InviteLinks.isCode($0) ? $0 : nil }
    }

    /// Ein geöffneter Link. Gibt false zurück, wenn er keine Einladung ist.
    @discardableResult
    func handle(url: URL) -> Bool {
        guard let code = InviteLinks.code(from: url) else { return false }
        start(code: code)
        return true
    }

    /// Text aus der Zwischenablage oder der Eingabe. Gibt false zurück, wenn kein Code darin steckt.
    @discardableResult
    func handle(text: String) -> Bool {
        guard let code = InviteLinks.code(in: text) else { return false }
        start(code: code)
        return true
    }

    func start(code: String) {
        pendingCode = code
        UserDefaults.standard.set(code, forKey: Self.codeKey)
    }

    /// Beitritt fertig (drin oder Anfrage gestellt) oder abgebrochen.
    func finish() {
        pendingCode = nil
        UserDefaults.standard.removeObject(forKey: Self.codeKey)
    }
}
