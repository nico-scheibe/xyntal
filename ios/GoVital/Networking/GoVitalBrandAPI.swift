import Foundation

/// Aufrufe für die Marke: Communitys anlegen, sortieren, verstecken, färben und archivieren.
/// Die Routen sind neu; kennt ein älterer Server sie nicht (404), zeigt die App einen freundlichen Hinweis.
extension APIClient {
    static let goVitalBrandUpdateText = "Diese Funktion kommt mit dem nächsten Server-Update."

    /// POST /brands/:id/communities → 201 { community }. nil, falls die Antwort keine lesbare Karte enthält.
    func goVitalCreateBrandCommunity(brandId: String, input: GVNewCommunityInput, token: String) async throws -> GVBrandCommunity? {
        let id = try Self.validatedPathId(brandId)
        let result = try await send("brands/\(id)/communities", method: "POST", token: token, body: input,
                                    as: GVBrandCommunityEnvelope.self,
                                    mapFailure: { status, code, message in
                                        switch (status, code) {
                                        case (403, "DNA_REQUIRED"):
                                            return .assessmentRequired("Bevor du eine Community anlegst, machst du den Arbeitsstil-Test. Danach kannst du sie speichern.")
                                        case (404, _):
                                            return .message(APIClient.goVitalBrandUpdateText)
                                        case (413, _):
                                            return .message("Die Bilder sind zu groß. Wähle kleinere Bilder.")
                                        case (403, _):
                                            return Self.serverTextFailure(status: status, code: code, message: message)
                                                ?? .message("Du darfst in dieser Marke keine Community anlegen.")
                                        default:
                                            return Self.serverTextFailure(status: status, code: code, message: message)
                                        }
                                    },
                                    timeout: 60)
        return result.community
    }

    /// PUT /brands/:id/communities/order { ids } (nur Inhaber). ids: alle nicht gelöschten Communitys inkl. archivierter.
    func goVitalReorderBrandCommunities(brandId: String, ids: [String], token: String) async throws {
        let id = try Self.validatedPathId(brandId)
        let checked = try ids.map { try Self.validatedPathId($0) }
        _ = try await send("brands/\(id)/communities/order", method: "PUT", token: token,
                           body: GVBrandOrderBody(ids: checked), as: GVBrandAck.self,
                           mapFailure: Self.brandManageFailure)
    }

    /// PATCH /brands/:id/communities/:communityId { archived?, hidden?, color? } (nur Inhaber).
    func goVitalUpdateBrandCommunity(brandId: String, communityId: String, change: GVBrandCommunityChange, token: String) async throws {
        let brand = try Self.validatedPathId(brandId)
        let community = try Self.validatedPathId(communityId)
        _ = try await send("brands/\(brand)/communities/\(community)", method: "PATCH", token: token,
                           body: change, as: GVBrandAck.self,
                           mapFailure: Self.brandManageFailure)
    }

    private static func brandManageFailure(status: Int, code: String, message: String) -> AppError? {
        switch status {
        case 404:
            return .message(goVitalBrandUpdateText)
        case 403:
            return serverTextFailure(status: status, code: code, message: message)
                ?? .message("Nur der Inhaber der Marke kann das ändern.")
        default:
            return serverTextFailure(status: status, code: code, message: message)
        }
    }
}

/// Körper für POST /brands/:id/communities. Leere optionale Felder werden weggelassen.
struct GVNewCommunityInput: Encodable {
    struct Channel: Encodable {
        var name: String
        var color: String?
        var icon: String?
        var description: String?
    }

    var name: String
    /// JPEG-data-URL, höchstens 200 KB.
    var avatar: String
    /// JPEG-data-URL, höchstens 600 KB.
    var banner: String?
    var description: String?
    var color: String?
    /// open oder approval.
    var joinPolicy: String
    var hidden: Bool
    var questions: [String]
    var welcome: String?
    var rules: String?
    var channels: [Channel]

    private enum CodingKeys: String, CodingKey {
        case name, avatar, banner, description, color, joinPolicy, hidden, questions, welcome, rules, channels
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(name, forKey: .name)
        try c.encode(avatar, forKey: .avatar)
        try c.encodeIfPresent(banner, forKey: .banner)
        try c.encodeIfPresent(description, forKey: .description)
        try c.encodeIfPresent(color, forKey: .color)
        try c.encode(joinPolicy, forKey: .joinPolicy)
        try c.encode(hidden, forKey: .hidden)
        // Der Server lehnt eine leere Liste ab ("Ask at least one question."). Ohne Fragen nimmt er seine Standardfragen.
        if joinPolicy == "approval", !questions.isEmpty { try c.encode(questions, forKey: .questions) }
        try c.encodeIfPresent(welcome, forKey: .welcome)
        try c.encodeIfPresent(rules, forKey: .rules)
        try c.encode(channels, forKey: .channels)
    }
}

/// Körper für PATCH. nil: Feld bleibt unverändert. color = .some(nil) entfernt die Farbe (null).
struct GVBrandCommunityChange: Encodable {
    var archived: Bool?
    var hidden: Bool?
    var color: String??

    private enum CodingKeys: String, CodingKey { case archived, hidden, color }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encodeIfPresent(archived, forKey: .archived)
        try c.encodeIfPresent(hidden, forKey: .hidden)
        if let color {
            if let color { try c.encode(color, forKey: .color) } else { try c.encodeNil(forKey: .color) }
        }
    }
}

private struct GVBrandCommunityEnvelope: Decodable {
    var community: GVBrandCommunity?

    private enum CodingKeys: String, CodingKey { case community }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        community = c.lenient(GVBrandCommunity.self, .community)
    }
}

private struct GVBrandOrderBody: Encodable { var ids: [String] }
private struct GVBrandAck: Decodable {}
