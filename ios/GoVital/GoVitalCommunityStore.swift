import Foundation
import Observation

/// Die eine Community, an die die GoVital-App gebunden ist. Lädt Eintrag, Rolle und Rechte über die
/// vorhandenen API-Aufrufe und bietet den Beitritt an, falls das Konto noch kein Mitglied ist.
@MainActor
@Observable
final class GoVitalCommunityStore {
    enum Phase: Equatable {
        case idle
        case loading
        case member
        case notMember
        /// Beitritt angefragt, die Community gibt Mitglieder erst nach Freigabe frei.
        case pendingApproval
        /// Im Build fehlt die Community-ID. Kein Netzfehler, ein erneuter Versuch hilft nicht.
        case misconfigured
        case failed(String)
    }

    let communityId: String

    private(set) var phase: Phase = .idle
    /// Eintrag wie im Verzeichnis. Die geteilte Mitglieder-Ansicht braucht genau diesen Typ.
    private(set) var community: DiscoverCommunity?
    /// Kanäle, Rolle und Rechte. nil, solange nicht geladen oder kein Mitglied.
    private(set) var detail: MemberCommunity?
    private(set) var isJoining = false
    private(set) var joinError: String?
    /// true, wenn der letzte Beitritt am fehlenden Arbeitsstil-Test scheiterte. Die Ansicht bietet dann den Test an.
    private(set) var joinNeedsAssessment = false
    /// true, solange ein Neuladen ohne Ladebildschirm läuft (etwa „Neu laden“ beim Warten auf Freigabe).
    private(set) var isRefreshing = false

    /// Der Server hat den Beitritt angenommen, aber noch nicht freigegeben (joined == false).
    /// Das Verzeichnis meldet offene Anfragen nicht, deshalb merkt sich der Store das für diese Anmeldung.
    private var requestPending = false
    /// Erhöht sich bei jedem Laden und beim Abmelden. Antworten eines älteren Ladens werden verworfen.
    private var generation = 0
    /// Erhöht sich nur beim Abmelden. Ein Beitritt aus der alten Anmeldung setzt danach nichts mehr.
    private var sessionGeneration = 0

    init(communityId: String) {
        self.communityId = communityId
    }

    var name: String {
        if let name = detail?.settings.name, !name.isEmpty { return name }
        if let name = community?.name?.trimmingCharacters(in: .whitespacesAndNewlines), !name.isEmpty { return name }
        return GoVitalConfig.displayName
    }

    var role: String { detail?.settings.role ?? "member" }
    var isAdmin: Bool { role == "owner" }
    var canManageEvents: Bool { role == "owner" || role == "moderator" }
    var canApprove: Bool { detail?.settings.canApprove ?? false }
    var pendingRequests: Int { detail?.settings.pendingRequests ?? 0 }
    var channels: [MemberCommunity.Channel] { detail?.channels ?? [] }

    /// Beim Abmelden: nichts von der alten Anmeldung bleibt stehen.
    func reset() {
        generation += 1
        sessionGeneration += 1
        phase = .idle
        community = nil
        detail = nil
        isJoining = false
        joinError = nil
        joinNeedsAssessment = false
        isRefreshing = false
        requestPending = false
    }

    func load(session: SessionStore) async {
        guard !communityId.isEmpty else {
            phase = .misconfigured
            return
        }
        generation += 1
        let current = generation
        switch phase {
        case .member, .notMember, .pendingApproval:
            // Inhalt bleibt stehen, während neu geladen wird.
            isRefreshing = true
        default:
            phase = .loading
        }
        defer { if current == generation { isRefreshing = false } }
        do {
            let list = try await session.withAccess { token in
                try await session.api.discoverCommunities(token: token)
            }
            guard current == generation else { return }
            let entry = list.first { $0.id.caseInsensitiveCompare(communityId) == .orderedSame }

            if let entry, !entry.isMember {
                community = entry
                detail = nil
                phase = requestPending ? .pendingApproval : .notMember
                return
            }

            // Mitglied (oder im Verzeichnis nicht sichtbar): Rolle und Kanäle direkt laden.
            // 404 heißt: kein Mitglied (die Community ist dann nur nicht im Verzeichnis gelistet).
            let loaded = try await session.withAccess { token in
                try await session.api.goVitalMemberCommunity(id: communityId, token: token)
            }
            guard current == generation else { return }
            guard let loaded else {
                community = entry
                detail = nil
                phase = requestPending ? .pendingApproval : .notMember
                return
            }
            requestPending = false
            detail = loaded
            community = entry ?? Self.makeEntry(id: communityId, detail: loaded)
            phase = community == nil ? .failed(AppError.genericMessage) : .member
        } catch is CancellationError {
            guard current == generation else { return }
            if phase == .loading {
                // Abgebrochen, bevor etwas da war. Hat die Ansicht abgebrochen: zurück auf Anfang, das nächste
                // Erscheinen lädt neu. Sonst (Netzaufruf ohne Grund abgebrochen) nicht ewig laden, sondern Fehler zeigen.
                phase = Task.isCancelled ? .idle : .failed(AppError.genericMessage)
            }
        } catch {
            guard current == generation else { return }
            if community != nil, phase == .member {
                // Schon geladen: Inhalt bleibt stehen, nur das Neuladen ist gescheitert.
                return
            }
            phase = .failed(AppError.displayText(for: error))
        }
    }

    func join(session: SessionStore) async {
        guard !isJoining, !communityId.isEmpty else { return }
        let current = sessionGeneration
        isJoining = true
        joinError = nil
        joinNeedsAssessment = false
        defer { if current == sessionGeneration { isJoining = false } }
        do {
            let joined = try await session.withAccess { token in
                try await session.api.goVitalJoinCommunity(id: communityId, token: token)
            }
            guard current == sessionGeneration else { return }
            if joined {
                requestPending = false
                await load(session: session)
            } else {
                requestPending = true
                phase = .pendingApproval
            }
        } catch is CancellationError {
            return
        } catch {
            guard current == sessionGeneration else { return }
            joinError = AppError.displayText(for: error)
            if let appError = error as? AppError, case .assessmentRequired = appError {
                joinNeedsAssessment = true
            }
        }
    }

    /// Nach dem Arbeitsstil-Test: der Hinweis zum fehlenden Test ist überholt, „Beitreten“ ist wieder frei.
    func assessmentCompleted() {
        joinError = nil
        joinNeedsAssessment = false
    }

    /// Verzeichniseintrag aus den Mitgliederdaten, falls die Community im Verzeichnis fehlt.
    /// DiscoverCommunity lässt sich nur dekodieren; der Dekoder ist nachsichtig und füllt Fehlendes mit Standardwerten.
    private static func makeEntry(id: String, detail: MemberCommunity) -> DiscoverCommunity? {
        var object: [String: Any] = [
            "id": id,
            "name": detail.settings.name,
            "description": detail.settings.description,
            "category": detail.settings.category,
            "tags": detail.settings.tags,
            "isMember": true,
            "channelCount": detail.channels.count
        ]
        if let avatar = detail.avatar { object["avatar"] = avatar }
        guard let data = try? JSONSerialization.data(withJSONObject: object) else { return nil }
        return try? JSONDecoder().decode(DiscoverCommunity.self, from: data)
    }
}

/// Aufrufe nur für GoVital. Wie joinCommunity und memberCommunity in APIClient+Community.swift, aber mit dem,
/// was GoVital zusätzlich braucht: das Feld joined (Freigabe nötig) und 404 als „kein Mitglied“.
/// Steht hier statt in der Xyntal-Datei, damit sich die Xyntal-App nicht ändert.
extension APIClient {
    /// Interner Platzhalter für 404 von GET /communities/:id. Wird in goVitalMemberCommunity abgefangen und nie angezeigt.
    private static let goVitalNotMemberMarker = "govital.not-member"

    /// GET /communities/:id (mit Token). nil, wenn der Server 404 meldet (kein Mitglied).
    func goVitalMemberCommunity(id: String, token: String) async throws -> MemberCommunity? {
        let communityId = try Self.validatedPathId(id)
        do {
            return try await send("communities/\(communityId)",
                                  token: token,
                                  as: MemberCommunity.self,
                                  mapFailure: { status, _, _ in
                                      status == 404 ? .stale(APIClient.goVitalNotMemberMarker) : nil
                                  })
        } catch AppError.stale(let marker) where marker == Self.goVitalNotMemberMarker {
            return nil
        }
    }

    /// POST /communities/:id/join (mit Token). true: Mitglied. false: Anfrage gestellt, wartet auf Freigabe.
    /// Fehlt das Feld, gilt der Beitritt wie in Xyntal als erfolgt.
    func goVitalJoinCommunity(id: String, token: String) async throws -> Bool {
        let communityId = try Self.validatedPathId(id)
        let result = try await send("communities/\(communityId)/join",
                                    method: "POST",
                                    token: token,
                                    as: CommunityJoinResult.self,
                                    mapFailure: { status, code, _ in
                                        // Gleiche Texte wie communityJoinFailure (dort privat).
                                        switch (status, code) {
                                        case (403, "DNA_REQUIRED"):
                                            return .assessmentRequired("Bevor du beitrittst, machst du den Arbeitsstil-Test. Danach kannst du hier beitreten.")
                                        case (404, "NOT_FOUND"):
                                            return .message("Diese Community gibt es nicht mehr.")
                                        default:
                                            return nil
                                        }
                                    })
        return result.joined ?? true
    }
}
