import Foundation

/// Kommentare, Meldungen an das Team der Community und Mitteilungen pro Themenbereich
/// (Server: communities/comments.ts, communities/notify.ts).
extension APIClient {
    // MARK: Kommentare

    func comments(postId: String, token: String) async throws -> [PostComment] {
        let id = try Self.validatedPathId(postId)
        return try await send("posts/\(id)/comments", token: token, as: CommentsResult.self).comments
    }

    /// Neuer Kommentar. Mit `parentId` eine Antwort auf einen Kommentar.
    func addComment(postId: String, body: String, parentId: String?, token: String) async throws -> PostComment {
        let id = try Self.validatedPathId(postId)
        return try await send("posts/\(id)/comments", method: "POST", token: token,
                              body: CommentCreate(body: body, parentId: parentId),
                              as: CommentResult.self, mapFailure: Self.serverTextFailure).comment
    }

    func deleteComment(id: String, token: String) async throws {
        let id = try Self.validatedPathId(id)
        _ = try await send("comments/\(id)", method: "DELETE", token: token, as: ContentAck.self)
    }

    // MARK: Melden (geht an Admins und Moderatoren der Community)

    func reportCommunityContent(_ target: CommunityReportTarget, reason: CommunityReportReason, details: String,
                                token: String) async throws {
        let path: String
        switch target {
        case .post(let id): path = "posts/\(try Self.validatedPathId(id))/report"
        case .comment(let id): path = "comments/\(try Self.validatedPathId(id))/report"
        }
        _ = try await send(path, method: "POST", token: token, body: ReportBody(reason: reason.rawValue, details: details),
                           as: ContentAck.self, mapFailure: Self.serverTextFailure)
    }

    /// Offene Meldungen einer Community (Admins und Moderatoren).
    func communityReports(communityId: String, token: String) async throws -> [CommunityReportEntry] {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/reports", token: token, as: ReportsResult.self,
                              mapFailure: Self.serverTextFailure).reports
    }

    /// Meldung erledigen: Inhalt entfernen oder Meldung verwerfen.
    func resolveCommunityReport(id: String, remove: Bool, token: String) async throws {
        let id = try Self.validatedPathId(id)
        _ = try await send("community-reports/\(id)/resolve", method: "POST", token: token,
                           body: ResolveBody(action: remove ? "remove" : "dismiss"),
                           as: ContentAck.self, mapFailure: Self.serverTextFailure)
    }

    // MARK: Mitteilungen pro Themenbereich

    func communityNotificationSettings(communityId: String, token: String) async throws -> CommunityNotificationSettings {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/notification-settings", token: token, as: CommunityNotificationSettings.self)
    }

    func setCommunityNotificationLevel(communityId: String, channelId: String, level: NotificationLevel,
                                       token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)/notification-settings", method: "PUT", token: token,
                           body: LevelBody(channelId: channelId, level: level.rawValue),
                           as: ContentAck.self, mapFailure: Self.serverTextFailure)
    }
}

enum CommunityReportTarget {
    case post(String)
    case comment(String)
}

/// Gründe, wie der Server sie annimmt (comments.ts, REPORT_REASONS).
enum CommunityReportReason: String, CaseIterable, Identifiable {
    case spam
    case harassment
    case inappropriate
    case misinformation
    case other

    var id: String { rawValue }

    var title: String {
        switch self {
        case .spam: return "Spam oder Werbung"
        case .harassment: return "Beleidigung oder Belästigung"
        case .inappropriate: return "Unangemessener Inhalt"
        case .misinformation: return "Falsche Informationen"
        case .other: return "Etwas anderes"
        }
    }
}

struct PostComment: Decodable, Identifiable, Equatable {
    let id: String
    var parentId: String?
    var authorId: String?
    var author: String
    var authorRole: String
    var body: String
    var createdAt: String?
    var mine: Bool
    var canDelete: Bool

    var date: Date? { ISODate.parse(createdAt) }

    /// „Admin“ oder „Moderator“ neben dem Namen, sonst nil.
    var roleBadge: String? {
        switch authorRole {
        case "owner": return "Admin"
        case "moderator": return "Moderator"
        default: return nil
        }
    }

    private enum CodingKeys: String, CodingKey {
        case id, parentId, authorId, author, authorRole, body, createdAt, mine, canDelete
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIdentifier(forKey: .id)
        parentId = container.lenient(String.self, .parentId)
        authorId = container.lenient(String.self, .authorId)
        author = container.lenient(String.self, .author).nonEmptyText ?? "Mitglied"
        authorRole = container.lenient(String.self, .authorRole) ?? "member"
        body = container.lenient(String.self, .body) ?? ""
        createdAt = container.lenient(String.self, .createdAt)
        mine = container.lenient(Bool.self, .mine) ?? false
        canDelete = container.lenient(Bool.self, .canDelete) ?? false
    }
}

struct CommunityReportEntry: Decodable, Identifiable, Equatable {
    let id: String
    var targetType: String
    var reason: String
    var details: String
    var reporter: String
    var author: String
    var body: String
    var createdAt: String?

    var reasonTitle: String { CommunityReportReason(rawValue: reason)?.title ?? reason }

    private enum CodingKeys: String, CodingKey {
        case id, targetType, reason, details, reporter, author, body, createdAt
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIdentifier(forKey: .id)
        targetType = container.lenient(String.self, .targetType) ?? "post"
        reason = container.lenient(String.self, .reason) ?? ""
        details = container.lenient(String.self, .details) ?? ""
        reporter = container.lenient(String.self, .reporter) ?? ""
        author = container.lenient(String.self, .author) ?? ""
        body = container.lenient(String.self, .body) ?? ""
        createdAt = container.lenient(String.self, .createdAt)
    }
}

enum NotificationLevel: String, CaseIterable, Identifiable {
    case all
    case mentions
    case none

    var id: String { rawValue }

    var title: String {
        switch self {
        case .all: return "Alles"
        case .mentions: return "Nur Erwähnungen und Antworten"
        case .none: return "Nichts"
        }
    }
}

struct CommunityNotificationSettings: Decodable {
    struct Channel: Decodable, Identifiable {
        let channelId: String
        var name: String
        var level: String
        var id: String { channelId }
    }

    /// Admins hören alles; die App zeigt die Einstellung dann nur zur Info.
    let everything: Bool
    var channels: [Channel]

    private enum CodingKeys: String, CodingKey { case everything, channels }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        everything = container.lenient(Bool.self, .everything) ?? false
        channels = container.lenient(LossyArray<Channel>.self, .channels)?.elements ?? []
    }
}

private struct CommentsResult: Decodable {
    let comments: [PostComment]

    private enum CodingKeys: String, CodingKey { case comments }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        comments = container.lenient(LossyArray<PostComment>.self, .comments)?.elements ?? []
    }
}

private struct CommentResult: Decodable {
    let comment: PostComment
}

private struct ReportsResult: Decodable {
    let reports: [CommunityReportEntry]

    private enum CodingKeys: String, CodingKey { case reports }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        reports = container.lenient(LossyArray<CommunityReportEntry>.self, .reports)?.elements ?? []
    }
}

private struct CommentCreate: Encodable {
    let body: String
    let parentId: String?
}

private struct ReportBody: Encodable {
    let reason: String
    let details: String
}

private struct ResolveBody: Encodable {
    let action: String
}

private struct LevelBody: Encodable {
    let channelId: String
    let level: String
}

private struct ContentAck: Decodable {}
