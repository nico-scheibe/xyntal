import Foundation

/// Werkzeuge für Admins und Moderatoren einer Community: Einstellungen, Pause, Mitglieder entfernen
/// (Server: communities/routes.ts, communities/members.ts).
extension APIClient {
    /// PATCH /communities/:id mit den Feldern, die sich ändern. nil bleibt, wie es ist.
    func updateCommunitySettings(communityId: String, changes: CommunitySettingsChange, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)", method: "PATCH", token: token, body: changes,
                           as: AdminAck.self, mapFailure: Self.serverTextFailure)
    }

    /// POST /communities/:id/pause mit Grund (nur Admins sehen ihn) oder /resume.
    func setCommunityPaused(communityId: String, paused: Bool, reason: String, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)/\(paused ? "pause" : "resume")", method: "POST", token: token,
                           body: PauseBody(reason: reason), as: AdminAck.self, mapFailure: Self.serverTextFailure)
    }

    /// GET /communities/:id/members: Admins und Moderatoren sehen alle Mitglieder.
    func communityMembers(communityId: String, token: String) async throws -> [CommunityMemberEntry] {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/members", token: token, as: MembersResult.self,
                              maxBytes: APIClient.maxListResponseBytes).members
    }

    /// DELETE /communities/:id/members/:userId. Mit `ban` kommt die Person nicht wieder herein.
    func removeCommunityMember(communityId: String, userId: String, ban: Bool, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        let user = try Self.validatedPathId(userId)
        _ = try await send("communities/\(id)/members/\(user)", method: "DELETE", token: token,
                           body: RemoveBody(ban: ban), as: AdminAck.self, mapFailure: Self.serverTextFailure)
    }

    /// PATCH /communities/:id/members/:userId: Rolle setzen (nur Admins).
    func setCommunityRole(communityId: String, userId: String, role: String, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        let user = try Self.validatedPathId(userId)
        _ = try await send("communities/\(id)/members/\(user)", method: "PATCH", token: token,
                           body: RoleBody(role: role), as: AdminAck.self, mapFailure: Self.serverTextFailure)
    }
}

/// Felder für PATCH /communities/:id. Nur gesetzte werden gesendet.
struct CommunitySettingsChange: Encodable {
    var name: String?
    var description: String?
    var category: String?
    var tags: [String]?
    /// Standard-Rechte der Rolle „Mitglied“, nur geänderte Schlüssel.
    var defaultPermissions: [String: String]?
    var welcomeMessage: String?
    var rules: String?
    var joinPolicy: String?
    var joinQuestions: [String]?
    var linksAdminsOnly: Bool?
    var noMemberDms: Bool?
}

struct CommunityMemberEntry: Decodable, Identifiable, Equatable {
    let id: String
    var name: String
    var avatar: String?
    var role: String

    var roleTitle: String {
        switch role {
        case "owner": return "Admin"
        case "moderator": return "Moderator"
        default: return "Mitglied"
        }
    }

    private enum CodingKeys: String, CodingKey { case id, name, avatar, role }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        name = c.lenient(String.self, .name) ?? ""
        avatar = c.lenient(String.self, .avatar)
        role = c.lenient(String.self, .role) ?? "member"
    }
}

private struct MembersResult: Decodable {
    let members: [CommunityMemberEntry]

    private enum CodingKeys: String, CodingKey { case members }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        members = c.lenient(LossyArray<CommunityMemberEntry>.self, .members)?.elements ?? []
    }
}

private struct PauseBody: Encodable { let reason: String }
private struct RemoveBody: Encodable { let ban: Bool }
private struct RoleBody: Encodable { let role: String }
private struct AdminAck: Decodable {}

// MARK: - Tarif und Verbrauch

extension APIClient {
    /// GET /communities/:id/usage: Tarif der Community und wie weit jede Grenze genutzt ist (nur Admins).
    func communityUsage(communityId: String, token: String) async throws -> CommunityUsage {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/usage", token: token, as: CommunityUsage.self,
                              mapFailure: Self.serverTextFailure)
    }
}

/// Antwort von GET /communities/:id/usage (Server: communities/plans.ts usageReport).
struct CommunityUsage: Decodable, Equatable {
    struct Line: Decodable, Equatable, Identifiable {
        /// "members", "verificationsPerMonth" oder "storageBytes".
        var kind: String
        var used: Int
        var limit: Int
        var warning: Bool
        var reached: Bool
        var id: String { kind }

        /// Anteil für den Balken, 0 bis 1.
        var fraction: Double {
            guard limit > 0 else { return used > 0 ? 1 : 0 }
            return min(1, max(0, Double(used) / Double(limit)))
        }

        private enum CodingKeys: String, CodingKey { case kind, used, limit, warning, reached }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            kind = c.lenient(String.self, .kind) ?? ""
            used = max(0, c.lenient(Int.self, .used) ?? 0)
            limit = max(0, c.lenient(Int.self, .limit) ?? 0)
            warning = c.lenient(Bool.self, .warning) ?? false
            reached = c.lenient(Bool.self, .reached) ?? false
        }
    }

    /// Angezeigter Tarifname (Starter, Growth, Scale, Max).
    var planName: String
    var usage: [Line]

    private enum CodingKeys: String, CodingKey { case plan, usage }
    private enum PlanKeys: String, CodingKey { case id, name }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let plan = try? c.nestedContainer(keyedBy: PlanKeys.self, forKey: .plan)
        guard let name = plan?.lenient(String.self, .name) ?? plan?.lenient(String.self, .id) else {
            throw DecodingError.dataCorrupted(.init(codingPath: [CodingKeys.plan], debugDescription: "Tarif fehlt"))
        }
        planName = name
        usage = c.lenient(LossyArray<Line>.self, .usage)?.elements ?? []
    }
}

// MARK: - Kanäle, News, Löschen

extension APIClient {
    /// POST /communities/:id/channels (nur Admins).
    func createChannel(communityId: String, change: ChannelChange, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)/channels", method: "POST", token: token, body: change,
                           as: AdminAck.self, mapFailure: Self.serverTextFailure)
    }

    /// PATCH /channels/:id: Name, wer lesen und wer schreiben darf (nur Admins).
    func updateChannel(channelId: String, change: ChannelChange, token: String) async throws {
        let id = try Self.validatedPathId(channelId)
        _ = try await send("channels/\(id)", method: "PATCH", token: token, body: change,
                           as: AdminAck.self, mapFailure: Self.serverTextFailure)
    }

    /// DELETE /channels/:id. Der letzte Kanal bleibt, das prüft der Server.
    func deleteChannel(channelId: String, token: String) async throws {
        let id = try Self.validatedPathId(channelId)
        _ = try await send("channels/\(id)", method: "DELETE", token: token,
                           as: AdminAck.self, mapFailure: Self.serverTextFailure)
    }

    /// GET /communities/:id/news: Einstellungen der automatischen News (nur Admins).
    func communityNews(communityId: String, token: String) async throws -> CommunityNewsSetup {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/news", token: token, as: CommunityNewsSetup.self,
                              mapFailure: Self.serverTextFailure)
    }

    /// PUT /communities/:id/news. Nicht gesetzte Felder bleiben.
    func saveCommunityNews(communityId: String, settings: CommunityNewsSetup.News, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)/news", method: "PUT", token: token, body: settings,
                           as: AdminAck.self, mapFailure: Self.serverTextFailure)
    }

    /// DELETE /communities/:id: in den Papierkorb, nach 30 Tagen endgültig weg.
    func deleteCommunity(communityId: String, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)", method: "DELETE", token: token,
                           as: AdminAck.self, mapFailure: Self.serverTextFailure)
    }
}

/// Felder für einen Kanal. Rollen: "member" (Alle), "moderator", "owner" (Admins).
struct ChannelChange: Encodable {
    var name: String?
    var readRole: String?
    var postRole: String?
    /// Feine Rechte, nur die geänderten (Server: PATCH /channels/:id permissions).
    /// Ein Wert nil im Wörterbuch wird als null gesendet und setzt den Kanal auf den Standard zurück.
    var permissions: [String: String?]?
    /// Darstellung als Bereich (GoVital). nil wird nicht gesendet.
    var description: String?
    var color: String?
    var icon: String?

    private enum CodingKeys: String, CodingKey { case name, readRole, postRole, permissions, description, color, icon }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encodeIfPresent(name, forKey: .name)
        try c.encodeIfPresent(readRole, forKey: .readRole)
        try c.encodeIfPresent(postRole, forKey: .postRole)
        try c.encodeIfPresent(description, forKey: .description)
        try c.encodeIfPresent(color, forKey: .color)
        try c.encodeIfPresent(icon, forKey: .icon)
        if let permissions {
            var nested = c.nestedContainer(keyedBy: AnyKey.self, forKey: .permissions)
            for (key, value) in permissions {
                if let value { try nested.encode(value, forKey: AnyKey(key)) } else { try nested.encodeNil(forKey: AnyKey(key)) }
            }
        }
    }
}

private struct AnyKey: CodingKey {
    var stringValue: String
    var intValue: Int? { nil }
    init(_ string: String) { stringValue = string }
    init?(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { nil }
}

/// Antwort von GET /communities/:id/news (Server: communities/news.ts).
struct CommunityNewsSetup: Decodable, Equatable {
    struct News: Codable, Equatable {
        var enabled: Bool
        var channelId: String?
        var topics: [String]
        var feeds: [String]
        var language: String
        var postsPerDay: Int

        private enum CodingKeys: String, CodingKey { case enabled, channelId, topics, feeds, language, postsPerDay }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            enabled = c.lenient(Bool.self, .enabled) ?? false
            channelId = c.lenient(String.self, .channelId)
            topics = c.lenient(LossyArray<String>.self, .topics)?.elements ?? []
            feeds = c.lenient(LossyArray<String>.self, .feeds)?.elements ?? []
            language = c.lenient(String.self, .language) ?? "de"
            postsPerDay = min(5, max(1, c.lenient(Int.self, .postsPerDay) ?? 3))
        }

        func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: CodingKeys.self)
            try c.encode(enabled, forKey: .enabled)
            try c.encode(channelId ?? "", forKey: .channelId)
            try c.encode(topics, forKey: .topics)
            try c.encode(feeds, forKey: .feeds)
            try c.encode(language, forKey: .language)
            try c.encode(postsPerDay, forKey: .postsPerDay)
        }
    }

    struct Topic: Decodable, Equatable, Identifiable {
        var key: String
        var label: String
        var id: String { key }
    }

    var news: News
    var topics: [Topic]
    /// false, wenn die News auf diesem Server ausgeschaltet sind.
    var available: Bool

    private enum CodingKeys: String, CodingKey { case news, topics, available }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        news = try c.decode(News.self, forKey: .news)
        topics = c.lenient(LossyArray<Topic>.self, .topics)?.elements ?? []
        available = c.lenient(Bool.self, .available) ?? false
    }
}
