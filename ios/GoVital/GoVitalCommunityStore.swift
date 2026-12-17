import Foundation
import Observation

/// Die Communitys der Marke (GET /brands/:id/communities) und die gerade aktive davon. Lädt für die aktive Eintrag,
/// Rolle und Rechte über die vorhandenen API-Aufrufe und bietet den Beitritt an, falls das Konto noch kein Mitglied ist.
/// Kennt der Server die Marke nicht (404 oder älterer Server), bleibt es bei der einen Community aus dem Build.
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

    /// Die aktive Community. Wechselt über select(communityId:session:).
    private(set) var communityId: String
    /// Standard aus dem Build (GoVitalCommunityID).
    let defaultCommunityId: String
    let brandId: String

    /// Communitys der Marke. Leer, solange nicht geladen oder ohne Marke.
    private(set) var brandCommunities: [GVBrandCommunity] = []
    /// Name der Marke, falls der Server ihn schickt.
    private(set) var brandName: String?
    /// Zuletzt gewählter Tab, damit ein Wechsel der Community nicht auf „Start“ zurückspringt.
    var lastTab: GVTab = .start
    /// Unterbereiche (Kanäle) der anderen Communitys, in denen du Mitglied bist (Schlüssel: Id klein geschrieben).
    private(set) var otherChannels: [String: [MemberCommunity.Channel]] = [:]
    private var otherChannelsLoadedAt: [String: Date] = [:]
    private var otherChannelsGeneration = 0
    /// Ziel im Tab „Bereiche“ nach einem Wechsel der Community (der Tab wird dabei neu aufgebaut).
    private(set) var pendingAreaRoute: GVPendingAreaRoute?

    /// Zeitpunkt des letzten erfolgreichen Ladens (Bereiche laden beim Erscheinen nur, wenn das länger her ist).
    private(set) var lastLoadedAt: Date?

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
    private var pendingIds: Set<String> = []
    /// Die Marke wurde in dieser Anmeldung schon abgefragt (auch erfolglos).
    private var brandLoaded = false
    /// Die aktive Community wurde in dieser Anmeldung schon gewählt.
    private var didChooseActive = false
    /// Konto-Id für die gemerkte Auswahl (UserDefaults je Konto).
    private var userId: String?
    /// Erhöht sich bei jedem Laden und beim Abmelden. Antworten eines älteren Ladens werden verworfen.
    private var generation = 0
    /// Erhöht sich nur beim Abmelden. Ein Beitritt aus der alten Anmeldung setzt danach nichts mehr.
    private var sessionGeneration = 0

    init(communityId: String, brandId: String = "") {
        self.communityId = communityId
        self.defaultCommunityId = communityId
        self.brandId = brandId
    }

    /// Mehr als eine Community: der Wechsler wird angeboten.
    var hasSwitcher: Bool { brandCommunities.count > 1 }

    /// Karte der aktiven Community aus der Markenliste (Logo, Mitgliederzahl).
    var activeCard: GVBrandCommunity? {
        brandCommunities.first { $0.id.caseInsensitiveCompare(communityId) == .orderedSame }
    }

    /// Logo der aktiven Community (data-URL oder Pfad), soweit bekannt.
    var logo: String? {
        activeCard?.logo ?? detail?.avatar ?? community?.avatar
    }

    var name: String {
        if let name = detail?.settings.name, !name.isEmpty { return name }
        if let name = community?.name?.trimmingCharacters(in: .whitespacesAndNewlines), !name.isEmpty { return name }
        if let name = activeCard?.name, !name.isEmpty { return name }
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
        pendingIds = []
        communityId = defaultCommunityId
        brandCommunities = []
        brandName = nil
        brandLoaded = false
        didChooseActive = false
        userId = nil
        lastTab = .start
        lastLoadedAt = nil
        otherChannels = [:]
        otherChannelsLoadedAt = [:]
        otherChannelsGeneration += 1
        pendingAreaRoute = nil
        GVCoverLoader.shared.clear()
    }

    /// Wie select, öffnet danach im Tab „Bereiche“ das Ziel. Klappt der Wechsel nicht (kein Mitglied, Fehler,
    /// inzwischen andere Community), wird das Ziel verworfen.
    func select(communityId id: String, openingArea route: GVAreaRoute, session: SessionStore) async {
        pendingAreaRoute = GVPendingAreaRoute(communityId: id, route: route)
        lastTab = .areas
        await select(communityId: id, session: session)
        if phase != .member || pendingAreaRoute?.communityId.caseInsensitiveCompare(communityId) != .orderedSame {
            pendingAreaRoute = nil
        }
    }

    /// Ziel für den Tab „Bereiche“ abholen: nur, wenn es zur aktiven, geladenen Community gehört. Einmalig.
    func takePendingAreaRoute() -> GVAreaRoute? {
        guard let pending = pendingAreaRoute else { return nil }
        pendingAreaRoute = nil
        guard phase == .member, pending.communityId.caseInsensitiveCompare(communityId) == .orderedSame else { return nil }
        return pending.route
    }

    /// Ziel verwerfen (z. B. wenn ein Beitritt danach scheitert).
    func discardPendingAreaRoute() {
        pendingAreaRoute = nil
    }

    /// Wechselt die aktive Community und lädt sie. Die Auswahl merkt sich die App je Konto.
    func select(communityId id: String, session: SessionStore) async {
        guard id.caseInsensitiveCompare(communityId) != .orderedSame else { return }
        generation += 1
        communityId = id
        remember(id)
        community = nil
        detail = nil
        isJoining = false
        joinError = nil
        joinNeedsAssessment = false
        phase = .loading
        await load(session: session)
    }

    /// Unterbereiche einer Community: die aktive aus den geladenen Daten, andere aus dem Zwischenspeicher.
    func channels(of id: String) -> [MemberCommunity.Channel]? {
        if id.caseInsensitiveCompare(communityId) == .orderedSame, detail != nil { return channels }
        return otherChannels[id.lowercased()]
    }

    /// Lädt die Kanäle der anderen Mitglieds-Communitys über GET /communities/:id: höchstens drei gleichzeitig,
    /// je Community höchstens einmal pro Minute (force: immer). Antworten eines älteren Durchlaufs werden verworfen.
    func loadOtherChannels(session: SessionStore, force: Bool = false) async {
        otherChannelsGeneration += 1
        let current = otherChannelsGeneration
        let now = Date.now
        let ids = brandCommunities
            .filter { $0.myStatus == "member" && $0.id.caseInsensitiveCompare(communityId) != .orderedSame }
            .map(\.id)
            .filter { force || now.timeIntervalSince(otherChannelsLoadedAt[$0.lowercased()] ?? .distantPast) > 60 }
        var index = 0
        while index < ids.count {
            let chunk = Array(ids[index..<min(index + 3, ids.count)])
            index += 3
            let results: [(String, [MemberCommunity.Channel]?)] = await withTaskGroup(of: (String, [MemberCommunity.Channel]?).self) { group in
                for id in chunk {
                    group.addTask {
                        let loaded = try? await session.withAccess { token in
                            try await session.api.goVitalMemberCommunity(id: id, token: token)
                        }
                        return (id, loaded?.channels)
                    }
                }
                var collected: [(String, [MemberCommunity.Channel]?)] = []
                for await result in group { collected.append(result) }
                return collected
            }
            guard current == otherChannelsGeneration else { return }
            for (id, channels) in results {
                guard let channels else { continue }
                otherChannels[id.lowercased()] = channels
                otherChannelsLoadedAt[id.lowercased()] = .now
            }
        }
    }

    /// Nur die Markenliste neu holen (Sheet „Meine Communitys“).
    func refreshBrand(session: SessionStore) async {
        await loadBrand(session: session)
    }

    private var defaultsKey: String? {
        guard let userId, !brandId.isEmpty else { return nil }
        return "govital.activeCommunity.\(brandId).\(userId)"
    }

    private func remember(_ id: String) {
        guard let key = defaultsKey else { return }
        UserDefaults.standard.set(id, forKey: key)
    }

    /// GET /brands/:id/communities. Fehler und 404 lassen die Liste leer: dann wie bisher mit einer Community.
    private func loadBrand(session: SessionStore) async {
        guard !brandId.isEmpty else { return }
        let session0 = sessionGeneration
        if userId == nil {
            let id = try? await session.withAccess { token in try await session.api.me(token: token) }.id
            // Nach einem Abmelden in der Zwischenzeit gehört die Id zum alten Konto.
            guard session0 == sessionGeneration else { return }
            userId = id
        }
        do {
            let list = try await session.withAccess { token in
                try await session.api.goVitalBrandCommunities(brandId: brandId, token: token)
            }
            guard session0 == sessionGeneration else { return }
            brandLoaded = true
            brandCommunities = list?.communities ?? []
            brandName = list?.brandName
            for card in brandCommunities {
                if card.myStatus == "pending" { pendingIds.insert(card.id.lowercased()) }
                if card.myStatus == "member" { pendingIds.remove(card.id.lowercased()) }
            }
        } catch is CancellationError {
            return
        } catch {
            guard session0 == sessionGeneration else { return }
            // Netzfehler: beim nächsten Laden noch einmal versuchen.
        }
    }

    /// Zuletzt gewählte (falls noch in der Marke), sonst die erste, in der du Mitglied bist, sonst der Standard aus dem Build.
    private func chooseActive() {
        guard !didChooseActive else { return }
        didChooseActive = true
        guard !brandCommunities.isEmpty else { return }
        let ids = brandCommunities.map(\.id)
        func contains(_ id: String) -> Bool { ids.contains { $0.caseInsensitiveCompare(id) == .orderedSame } }
        if let key = defaultsKey, let saved = UserDefaults.standard.string(forKey: key), contains(saved) {
            communityId = saved
        } else if let member = brandCommunities.first(where: { $0.myStatus == "member" }) {
            communityId = member.id
        } else if !defaultCommunityId.isEmpty, contains(defaultCommunityId) {
            communityId = defaultCommunityId
        } else if let first = brandCommunities.first {
            communityId = first.id
        }
    }

    private var requestPending: Bool {
        get { pendingIds.contains(communityId.lowercased()) }
        set {
            if newValue { pendingIds.insert(communityId.lowercased()) } else { pendingIds.remove(communityId.lowercased()) }
        }
    }

    func load(session: SessionStore) async {
        let session0 = sessionGeneration
        if !brandLoaded {
            await loadBrand(session: session)
        } else if phase == .member || phase == .notMember || phase == .pendingApproval {
            // Status der anderen Communitys (Anfrage freigegeben?) beim Neuladen mitnehmen.
            await loadBrand(session: session)
        }
        // Abgemeldet, während die Marke lud: nichts mehr setzen.
        guard session0 == sessionGeneration else { return }
        chooseActive()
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
            lastLoadedAt = .now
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
        let joiningId = communityId
        isJoining = true
        joinError = nil
        joinNeedsAssessment = false
        defer { if current == sessionGeneration { isJoining = false } }
        do {
            let joined = try await session.withAccess { token in
                try await session.api.goVitalJoinCommunity(id: communityId, token: token)
            }
            guard current == sessionGeneration, joiningId == communityId else { return }
            if joined {
                requestPending = false
                await load(session: session)
            } else {
                requestPending = true
                phase = .pendingApproval
            }
            await loadBrand(session: session)
        } catch is CancellationError {
            return
        } catch {
            guard current == sessionGeneration, joiningId == communityId else { return }
            joinError = AppError.displayText(for: error)
            if let appError = error as? AppError, case .assessmentRequired = appError {
                joinNeedsAssessment = true
            }
        }
    }

    /// Anfrage an eine Community mit Freigabe (POST /brands/:id/communities/:cid/requests) mit den Antworten.
    /// Danach steht sie als „Anfrage offen“ in der Liste. Fehler gehen an die Ansicht (u. a. assessmentRequired).
    /// answers: ein Text pro Frage in der Reihenfolge von questions. Rückgabe true: sofort Mitglied.
    @discardableResult
    func request(_ card: GVBrandCommunity, answers: [String], session: SessionStore) async throws -> Bool {
        let current = sessionGeneration
        let status = try await session.withAccess { token in
            try await session.api.goVitalRequestMembership(brandId: brandId, communityId: card.id, answers: answers, token: token)
        }
        guard current == sessionGeneration else { return false }
        if status == "member" {
            pendingIds.remove(card.id.lowercased())
            if let index = brandCommunities.firstIndex(where: { $0.id == card.id }) {
                brandCommunities[index].myStatus = "member"
            }
            if card.id.caseInsensitiveCompare(communityId) == .orderedSame {
                await load(session: session)
            } else {
                await loadBrand(session: session)
            }
            return true
        }
        pendingIds.insert(card.id.lowercased())
        if let index = brandCommunities.firstIndex(where: { $0.id == card.id }) {
            brandCommunities[index].myStatus = "pending"
        }
        if card.id.caseInsensitiveCompare(communityId) == .orderedSame, phase == .notMember {
            phase = .pendingApproval
        }
        await loadBrand(session: session)
        return false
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

    /// GET /brands/:id/communities (mit Token). nil, wenn der Server die Marke oder die Route nicht kennt (404).
    func goVitalBrandCommunities(brandId: String, token: String) async throws -> GVBrandList? {
        let id = try Self.validatedPathId(brandId)
        do {
            return try await send("brands/\(id)/communities",
                                  token: token,
                                  as: GVBrandList.self,
                                  mapFailure: { status, _, _ in
                                      status == 404 ? .stale(APIClient.goVitalNotMemberMarker) : nil
                                  },
                                  maxBytes: APIClient.maxListResponseBytes)
        } catch AppError.stale(let marker) where marker == Self.goVitalNotMemberMarker {
            return nil
        }
    }

    /// POST /brands/:brandId/communities/:communityId/requests { answers: [Text je Frage] } → status pending oder member.
    /// DNA_REQUIRED führt zum Arbeitsstil-Test, PHONE_REQUIRED zum Hinweis auf die Handynummer,
    /// 403 FORBIDDEN und 404 (auch alter Server) zu „Einladung nötig“.
    func goVitalRequestMembership(brandId: String, communityId: String, answers: [String], token: String) async throws -> String {
        let brand = try Self.validatedPathId(brandId)
        let community = try Self.validatedPathId(communityId)
        let result = try await send("brands/\(brand)/communities/\(community)/requests", method: "POST", token: token,
                                    body: GVJoinRequestBody(answers: answers), as: GVJoinRequestResult.self,
                                    mapFailure: { status, code, message in
                                        switch (status, code) {
                                        case (403, "DNA_REQUIRED"):
                                            return .assessmentRequired("Bevor du anfragst, machst du den Arbeitsstil-Test. Danach kannst du die Anfrage senden.")
                                        case (403, "PHONE_REQUIRED"):
                                            return .message("Bestätige zuerst deine Handynummer.")
                                        case (403, "FORBIDDEN"), (404, _):
                                            return .message("Für diese Community brauchst du eine Einladung.")
                                        case (403, _):
                                            return Self.serverTextFailure(status: status, code: code, message: message)
                                                ?? .message("Für diese Community brauchst du eine Einladung.")
                                        default:
                                            return Self.serverTextFailure(status: status, code: code, message: message)
                                        }
                                    })
        return result.status ?? "pending"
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

/// Antwort von GET /brands/:id/communities: { brand, communities } (zur Sicherheit auch eine nackte Liste).
struct GVBrandList: Decodable {
    var brandName: String?
    var communities: [GVBrandCommunity]

    private enum CodingKeys: String, CodingKey { case brand, communities }
    private struct Brand: Decodable { var name: String? }

    init(from decoder: Decoder) throws {
        if let c = try? decoder.container(keyedBy: CodingKeys.self) {
            brandName = c.lenient(Brand.self, .brand)?.name.nonEmptyText
            communities = c.lenient(LossyArray<GVBrandCommunity>.self, .communities)?.elements ?? []
        } else {
            brandName = nil
            communities = (try? decoder.singleValueContainer().decode(LossyArray<GVBrandCommunity>.self))?.elements ?? []
        }
    }
}

/// Eine Community der Marke, wie der Wechsler sie zeigt.
struct GVBrandCommunity: Decodable, Identifiable, Hashable {
    let id: String
    var name: String
    var description: String?
    /// Logo als data-URL (avatar) oder Pfad (iconUrl).
    var logo: String?
    var memberCount: Int?
    var joinPolicy: String
    var questions: [GVJoinQuestion]
    /// member, pending oder none.
    var myStatus: String
    var role: String?
    /// Anfrage über die Marke möglich. Fehlt das Feld (älterer Server), gilt es bei Freigabe-Communitys als ja;
    /// der Server meldet dann selbst, dass eine Einladung nötig ist.
    var canRequest: Bool
    var requirePhone: Bool

    var needsApproval: Bool { joinPolicy == "approval" }

    private enum CodingKeys: String, CodingKey {
        case id, name, description, avatar, iconUrl, memberCount, joinPolicy, questions, joinQuestions, myStatus, role, canRequest, requirePhone
    }

    private struct RawQuestion: Decodable {
        var id: String?
        var text: String?
        var required: Bool?

        private enum Keys: String, CodingKey { case id, questionId, question, text, label, required }

        init(from decoder: Decoder) throws {
            if let plain = try? decoder.singleValueContainer().decode(String.self) {
                text = plain
                return
            }
            let c = try decoder.container(keyedBy: Keys.self)
            id = c.lenient(String.self, .id) ?? c.lenient(String.self, .questionId)
            text = c.lenient(String.self, .question) ?? c.lenient(String.self, .text) ?? c.lenient(String.self, .label)
            required = c.lenient(Bool.self, .required)
        }
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        name = (c.lenient(String.self, .name) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        description = c.lenient(String.self, .description).nonEmptyText
        logo = c.lenient(String.self, .avatar).nonEmptyText ?? c.lenient(String.self, .iconUrl).nonEmptyText
        memberCount = c.lenient(Int.self, .memberCount)
        joinPolicy = c.lenient(String.self, .joinPolicy) ?? "open"
        let raw = c.lenient(LossyArray<RawQuestion>.self, .questions) ?? c.lenient(LossyArray<RawQuestion>.self, .joinQuestions)
        questions = (raw?.elements ?? []).enumerated().compactMap { index, question in
            guard let text = question.text?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty else { return nil }
            return GVJoinQuestion(index: index, id: question.id, text: text, required: question.required ?? true)
        }
        myStatus = c.lenient(String.self, .myStatus) ?? "none"
        role = c.lenient(String.self, .role)
        canRequest = c.lenient(Bool.self, .canRequest) ?? (joinPolicy == "approval")
        requirePhone = c.lenient(Bool.self, .requirePhone) ?? false
    }
}

/// Eine Beitrittsfrage. index ist die Stelle in der Liste des Servers, id nur, wenn der Server eine schickt.
struct GVJoinQuestion: Hashable, Identifiable {
    let index: Int
    let id: String?
    let text: String
    let required: Bool

    var key: String { id ?? "q\(index)" }
}

private struct GVJoinRequestBody: Encodable { var answers: [String] }
private struct GVJoinRequestResult: Decodable { var status: String? }

/// Ziel im Tab „Bereiche“: die Seite der aktiven Community oder direkt ein Kanal-Feed darin.
enum GVAreaRoute: Hashable {
    case community
    case channel(String)
}

/// Ziel nach einem Wechsel: gilt nur, wenn danach genau diese Community aktiv (und geladen) ist.
struct GVPendingAreaRoute {
    let communityId: String
    let route: GVAreaRoute
}
