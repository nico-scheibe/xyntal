import Foundation

/// Beitritt per Einladungslink, Warteseite und Freigabe (Server: communities/joinLinks.ts).
extension APIClient {
    /// GET /join/:code. Ohne Token sieht man die Community, mit Token auch den eigenen Stand.
    func joinPreview(code: String, token: String?) async throws -> JoinPreview {
        let code = try Self.validatedPathId(code)
        return try await send("join/\(code)", token: token, as: JoinPreview.self, mapFailure: Self.joinFailure)
    }

    /// POST /join/:code mit den Antworten in der Reihenfolge der Fragen.
    func join(code: String, answers: [String], token: String) async throws -> JoinResult {
        let code = try Self.validatedPathId(code)
        return try await send("join/\(code)", method: "POST", token: token, body: JoinRequestBody(answers: answers),
                              as: JoinResult.self, mapFailure: Self.joinFailure)
    }

    /// GET /me/community-requests: eigene offene und abgelehnte Anfragen.
    func myJoinRequests(token: String) async throws -> [MyJoinRequest] {
        try await send("me/community-requests", token: token, as: MyJoinRequestsResult.self).requests
    }

    /// GET /communities/:id/join-requests (Admins und Moderatoren): offene Anfragen.
    func joinRequests(communityId: String, token: String) async throws -> [JoinRequestEntry] {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/join-requests", token: token, as: JoinRequestsResult.self,
                              mapFailure: Self.serverTextFailure).requests
    }

    /// POST /join-requests/:id/approve oder /decline.
    func decideJoinRequest(id: String, approve: Bool, token: String) async throws {
        let id = try Self.validatedPathId(id)
        _ = try await send("join-requests/\(id)/\(approve ? "approve" : "decline")", method: "POST", token: token,
                           as: JoinAck.self, mapFailure: Self.serverTextFailure)
    }

    // MARK: Einladungslinks (nur Admins)

    func inviteLinks(communityId: String, token: String) async throws -> [InviteLink] {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/invite-links", token: token, as: InviteLinksResult.self,
                              mapFailure: Self.serverTextFailure).links
    }

    func createInviteLink(communityId: String, label: String, token: String) async throws -> InviteLink {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/invite-links", method: "POST", token: token,
                              body: InviteLinkCreate(label: label), as: InviteLinkResult.self,
                              mapFailure: Self.serverTextFailure).link
    }

    func setInviteLink(id: String, active: Bool, token: String) async throws -> InviteLink {
        let id = try Self.validatedPathId(id)
        return try await send("invite-links/\(id)", method: "PATCH", token: token,
                              body: InviteLinkPatch(active: active), as: InviteLinkResult.self,
                              mapFailure: Self.serverTextFailure).link
    }

    private static func joinFailure(status: Int, code: String, message: String) -> AppError? {
        if status == 404 {
            return .message("Dieser Einladungslink gilt nicht mehr. Bitte frag nach einem neuen.")
        }
        return serverTextFailure(status: status, code: code, message: message)
    }
}

private struct JoinRequestBody: Encodable {
    let answers: [String]
}

private struct MyJoinRequestsResult: Decodable {
    let requests: [MyJoinRequest]

    private enum CodingKeys: String, CodingKey { case requests }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        requests = container.lenient(LossyArray<MyJoinRequest>.self, .requests)?.elements ?? []
    }
}

private struct JoinRequestsResult: Decodable {
    let requests: [JoinRequestEntry]

    private enum CodingKeys: String, CodingKey { case requests }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        requests = container.lenient(LossyArray<JoinRequestEntry>.self, .requests)?.elements ?? []
    }
}

private struct InviteLinksResult: Decodable {
    let links: [InviteLink]

    private enum CodingKeys: String, CodingKey { case links }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        links = container.lenient(LossyArray<InviteLink>.self, .links)?.elements ?? []
    }
}

private struct InviteLinkResult: Decodable {
    let link: InviteLink
}

private struct InviteLinkCreate: Encodable {
    let label: String
}

private struct InviteLinkPatch: Encodable {
    let active: Bool
}

private struct JoinAck: Decodable {}
