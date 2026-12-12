import Foundation

/// Community-Info für alle Mitglieder: verlassen, eigene Beiträge, Medien, Links und Dateien
/// (Server: communities/members.ts, routes.ts /me/posts, communities/media.ts).
extension APIClient {
    /// POST /communities/:id/leave.
    func leaveCommunity(communityId: String, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)/leave", method: "POST", token: token, body: EmptyInfoBody(),
                           as: InfoAck.self, mapFailure: Self.serverTextFailure)
    }

    /// GET /me/posts?communityId=…: deine Beiträge in dieser Community, neueste zuerst (eine Seite).
    func myCommunityPosts(communityId: String, token: String) async throws -> [MyCommunityPost] {
        let id = try Self.validatedPathId(communityId)
        return try await send("me/posts", token: token,
                              query: [URLQueryItem(name: "communityId", value: id), URLQueryItem(name: "limit", value: "50")],
                              as: MyCommunityPostsResult.self, maxBytes: APIClient.maxListResponseBytes).posts
    }

    /// GET /communities/:id/media?kind=media|files|links.
    func communityMedia(communityId: String, kind: CommunityMediaKind, token: String) async throws -> [CommunityMediaItem] {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/media", token: token,
                              query: [URLQueryItem(name: "kind", value: kind.rawValue)],
                              as: CommunityMediaResult.self, mapFailure: Self.serverTextFailure,
                              maxBytes: APIClient.maxListResponseBytes).items
    }
}

enum CommunityMediaKind: String, CaseIterable, Identifiable {
    case media, links, files
    var id: String { rawValue }
    var title: String {
        switch self {
        case .media: return "Medien"
        case .links: return "Links"
        case .files: return "Dateien"
        }
    }
}

/// Ein Eintrag der Übersicht: ein Bild, Video oder eine Datei (fileId) oder ein Link (url).
struct CommunityMediaItem: Decodable, Identifiable, Hashable {
    var fileId: String?
    var name: String?
    var mimeType: String?
    var size: Int?
    var url: String?
    var postId: String
    var channel: String
    var author: String
    var createdAt: String?
    /// Links können mehrfach im selben Beitrag stehen, darum mit Position.
    var position = 0

    var id: String { "\(fileId ?? url ?? "")|\(postId)|\(position)" }
    var date: Date? { ISODate.parse(createdAt) }
    var attachment: Attachment? {
        fileId.map { Attachment(id: $0, name: name, mimeType: mimeType, size: size) }
    }

    private enum CodingKeys: String, CodingKey { case fileId, name, mimeType, size, url, postId, channel, author, createdAt }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        fileId = c.lenient(String.self, .fileId)
        name = c.lenient(String.self, .name)
        mimeType = c.lenient(String.self, .mimeType)
        size = c.lenient(Int.self, .size)
        url = c.lenient(String.self, .url)
        postId = c.lenient(String.self, .postId) ?? ""
        channel = c.lenient(String.self, .channel) ?? ""
        author = c.lenient(String.self, .author) ?? ""
        createdAt = c.lenient(String.self, .createdAt)
    }
}

struct MyCommunityPost: Decodable, Identifiable, Hashable {
    let id: String
    var body: String
    var createdAt: String?
    var hasAttachments: Bool
    var date: Date? { ISODate.parse(createdAt) }

    private enum CodingKeys: String, CodingKey { case id, body, createdAt, hasAttachments }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        body = c.lenient(String.self, .body) ?? ""
        createdAt = c.lenient(String.self, .createdAt)
        hasAttachments = c.lenient(Bool.self, .hasAttachments) ?? false
    }
}

private struct CommunityMediaResult: Decodable {
    let items: [CommunityMediaItem]

    private enum CodingKeys: String, CodingKey { case items }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        var list = c.lenient(LossyArray<CommunityMediaItem>.self, .items)?.elements ?? []
        for index in list.indices { list[index].position = index }
        items = list
    }
}

private struct MyCommunityPostsResult: Decodable {
    let posts: [MyCommunityPost]

    private enum CodingKeys: String, CodingKey { case posts }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        posts = c.lenient(LossyArray<MyCommunityPost>.self, .posts)?.elements ?? []
    }
}

private struct EmptyInfoBody: Encodable {}
private struct InfoAck: Decodable {}
