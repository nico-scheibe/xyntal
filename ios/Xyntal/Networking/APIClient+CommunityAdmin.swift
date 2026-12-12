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
        planName = plan?.lenient(String.self, .name) ?? plan?.lenient(String.self, .id) ?? "Starter"
        usage = c.lenient(LossyArray<Line>.self, .usage)?.elements ?? []
    }
}
