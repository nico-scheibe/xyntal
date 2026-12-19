import Foundation

/// Detaillisten der Admin-Übersicht (Server: communities/insightsLists.ts). Alle Listen blättern über einen
/// opaken Cursor und antworten mit { items, nextCursor, total }. total ist nur auf der ersten Seite verlässlich.
/// 404 auf eine Liste heißt: älterer Server ohne die Routen. 403: keine Admin-Rechte (mehr).
extension APIClient {
    /// 403 auf eine Detailliste: Zugriff weg. Die Ansicht zeigt dann einen ruhigen leeren Zustand.
    static let goVitalInsightsForbiddenMarker = "govital.insights-forbidden"
    /// 404 beim Mitglieds-Detail oder bei den Angemeldeten: Person bzw. Event nicht (mehr) im Umfang.
    static let goVitalInsightsGoneMarker = "govital.insights-gone"

    /// Prüft einmal, ob der Server die Detaillisten kennt (members mit limit=1).
    /// false bei 404 (älterer Server) und 403; andere Fehler zählen als „vorhanden“, die Liste zeigt dann ihren Fehler.
    func goVitalInsightsListsAvailable(communityId: String, token: String) async throws -> Bool {
        do {
            let _: GVInsightsPage<GVInsightsMember> = try await goVitalInsightsList(
                communityId: communityId, path: "members", days: 30, cursor: nil, limit: 1, extra: [], token: token)
            return true
        } catch let error as AppError where error.isGoVitalMissingRoute || error.isGoVitalInsightsForbidden {
            return false
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            return true
        }
    }

    /// GET /communities/:id/insights/members?filter&sort&q&days&limit&cursor.
    func goVitalInsightsMembers(communityId: String, days: Int, filter: GVInsightsMemberFilter, sort: GVInsightsMemberSort,
                                query: String, cursor: String?, token: String) async throws -> GVInsightsPage<GVInsightsMember> {
        var extra = [URLQueryItem(name: "filter", value: filter.rawValue), URLQueryItem(name: "sort", value: sort.rawValue)]
        let q = String(query.trimmingCharacters(in: .whitespacesAndNewlines).prefix(60))
        if !q.isEmpty { extra.append(URLQueryItem(name: "q", value: q)) }
        return try await goVitalInsightsList(communityId: communityId, path: "members", days: days, cursor: cursor,
                                             extra: extra, token: token)
    }

    /// GET /communities/:id/insights/members/:userId?days. 404: Person in keiner Community des Umfangs.
    func goVitalInsightsMember(communityId: String, userId: String, days: Int, token: String) async throws -> GVInsightsMemberDetail {
        let id = try Self.validatedPathId(communityId)
        let user = try Self.validatedPathId(userId)
        return try await send("communities/\(id)/insights/members/\(user)", token: token,
                              query: [URLQueryItem(name: "days", value: String(Self.insightsDays(days)))],
                              as: GVInsightsMemberDetail.self,
                              mapFailure: { status, code, message in
                                  if status == 404 { return .stale(APIClient.goVitalInsightsGoneMarker) }
                                  return Self.insightsListFailure(status: status, code: code, message: message)
                              },
                              timeout: 30, maxBytes: APIClient.maxListResponseBytes)
    }

    /// GET /communities/:id/insights/posts?sort=recent|top.
    func goVitalInsightsPosts(communityId: String, days: Int, top: Bool, cursor: String?, limit: Int = 30,
                              token: String) async throws -> GVInsightsPage<GVInsightsPostItem> {
        try await goVitalInsightsList(communityId: communityId, path: "posts", days: days, cursor: cursor, limit: limit,
                                      extra: [URLQueryItem(name: "sort", value: top ? "top" : "recent")], token: token)
    }

    /// GET /communities/:id/insights/comments.
    func goVitalInsightsComments(communityId: String, days: Int, cursor: String?,
                                 token: String) async throws -> GVInsightsPage<GVInsightsCommentItem> {
        try await goVitalInsightsList(communityId: communityId, path: "comments", days: days, cursor: cursor, extra: [], token: token)
    }

    /// GET /communities/:id/insights/events.
    func goVitalInsightsEvents(communityId: String, days: Int, cursor: String?,
                               token: String) async throws -> GVInsightsPage<GVInsightsEventItem> {
        try await goVitalInsightsList(communityId: communityId, path: "events", days: days, cursor: cursor, extra: [], token: token)
    }

    /// GET /communities/:id/insights/events/:eventId/attendees. 404: Event nicht im Umfang.
    func goVitalInsightsAttendees(communityId: String, eventId: String, cursor: String?,
                                  token: String) async throws -> GVInsightsPage<GVInsightsAttendee> {
        let event = try Self.validatedPathId(eventId)
        return try await goVitalInsightsList(communityId: communityId, path: "events/\(event)/attendees", days: nil,
                                             cursor: cursor, extra: [], goneOn404: true, token: token)
    }

    // MARK: Hilfen

    private static func insightsDays(_ days: Int) -> Int { [7, 30, 90].contains(days) ? days : 30 }

    /// 404 → Route fehlt, 403 → Zugriff weg, sonst der Text des Servers (z. B. bei 429).
    private static func insightsListFailure(status: Int, code: String, message: String) -> AppError? {
        if status == 404 { return .stale(goVitalMissingRouteMarker) }
        if status == 403 { return .stale(goVitalInsightsForbiddenMarker) }
        return serverTextFailure(status: status, code: code, message: message)
    }

    private func goVitalInsightsList<T: Decodable>(communityId: String, path: String, days: Int?, cursor: String?,
                                                   limit: Int = 30, extra: [URLQueryItem], goneOn404: Bool = false,
                                                   token: String) async throws -> GVInsightsPage<T> {
        let id = try Self.validatedPathId(communityId)
        var query = extra
        query.append(URLQueryItem(name: "limit", value: String(min(max(limit, 1), 50))))
        if let days { query.append(URLQueryItem(name: "days", value: String(Self.insightsDays(days)))) }
        // Der Cursor ist opak (base64url); unerwartet lange Werte werden nicht mitgeschickt.
        if let cursor = cursor.nonEmptyText, cursor.count <= 512 {
            query.append(URLQueryItem(name: "cursor", value: cursor))
        }
        return try await send("communities/\(id)/insights/\(path)", token: token, query: query,
                              as: GVInsightsPage<T>.self,
                              mapFailure: { status, code, message in
                                  if goneOn404, status == 404 { return .stale(APIClient.goVitalInsightsGoneMarker) }
                                  return Self.insightsListFailure(status: status, code: code, message: message)
                              },
                              timeout: 30, maxBytes: APIClient.maxListResponseBytes)
    }
}

extension AppError {
    var isGoVitalInsightsForbidden: Bool {
        if case .stale(let marker) = self { return marker == APIClient.goVitalInsightsForbiddenMarker }
        return false
    }

    var isGoVitalInsightsGone: Bool {
        if case .stale(let marker) = self { return marker == APIClient.goVitalInsightsGoneMarker }
        return false
    }
}

enum GVInsightsMemberFilter: String, CaseIterable, Hashable {
    case all, new, active
}

/// sort=recent heißt „nach Beitritt“.
enum GVInsightsMemberSort: String, CaseIterable, Hashable {
    case recent, name, activity

    var title: String {
        switch self {
        case .recent: return "Neueste zuerst"
        case .name: return "Name A–Z"
        case .activity: return "Aktivste zuerst"
        }
    }
}

// MARK: - Antwortformen

/// Eine Seite einer Detailliste. total nur auf der ersten Seite verlässlich (sonst ggf. nil).
struct GVInsightsPage<Item: Decodable>: Decodable {
    var items: [Item]
    var nextCursor: String?
    var total: Int?

    private enum CodingKeys: String, CodingKey { case items, nextCursor, total }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        items = c.lenient(LossyArray<Item>.self, .items)?.elements ?? []
        nextCursor = c.lenient(String.self, .nextCursor).nonEmptyText
        total = c.lenient(Int.self, .total)
    }
}

/// Person in den Listen (ohne E-Mail oder Telefonnummer).
struct GVInsightsUser: Decodable, Hashable {
    let id: String
    var name: String
    var handle: String?
    var avatar: String?

    private enum CodingKeys: String, CodingKey { case id, name, handle, avatar }

    init(id: String, name: String, handle: String? = nil, avatar: String? = nil) {
        self.id = id
        self.name = name
        self.handle = handle
        self.avatar = avatar
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        name = c.lenient(String.self, .name).nonEmptyText ?? "Mitglied"
        handle = c.lenient(String.self, .handle).nonEmptyText
        avatar = c.lenient(String.self, .avatar).nonEmptyText
    }
}

/// Mitgliedschaft einer Person in einer Community des Umfangs. role: owner, moderator oder member.
struct GVInsightsMembership: Decodable, Hashable, Identifiable {
    let id: String
    var name: String
    var role: String
    var joinedAt: String?
    var founder: Bool

    var joinedDate: Date? { ISODate.parse(joinedAt) }

    private enum CodingKeys: String, CodingKey { case id, name, role, joinedAt, founder }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        name = c.lenient(String.self, .name).nonEmptyText ?? "Community"
        role = GVInsightsRole.normalized(c.lenient(String.self, .role))
        joinedAt = c.lenient(String.self, .joinedAt)
        founder = c.lenient(Bool.self, .founder) ?? false
    }
}

enum GVInsightsRole {
    static func normalized(_ role: String?) -> String {
        switch role {
        case "owner", "admin": return "owner"
        case "moderator": return "moderator"
        default: return "member"
        }
    }

    static func title(_ role: String) -> String {
        switch role {
        case "owner": return "Admin"
        case "moderator": return "Moderator"
        default: return "Mitglied"
        }
    }
}

struct GVInsightsMember: Decodable, Hashable, Identifiable {
    var user: GVInsightsUser
    var role: String
    var communityId: String
    var communityName: String
    var joinedAt: String?
    var lastActiveAt: String?
    var posts: Int
    var comments: Int
    var communities: [GVInsightsMembership]

    var id: String { user.id }

    private enum CodingKeys: String, CodingKey { case user, role, communityId, communityName, joinedAt, lastActiveAt, posts, comments, communities }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        user = try c.decode(GVInsightsUser.self, forKey: .user)
        role = GVInsightsRole.normalized(c.lenient(String.self, .role))
        communityId = (try? c.decodeIdentifier(forKey: .communityId)) ?? ""
        communityName = c.lenient(String.self, .communityName) ?? ""
        joinedAt = c.lenient(String.self, .joinedAt)
        lastActiveAt = c.lenient(String.self, .lastActiveAt)
        posts = max(0, c.lenient(Int.self, .posts) ?? 0)
        comments = max(0, c.lenient(Int.self, .comments) ?? 0)
        communities = c.lenient(LossyArray<GVInsightsMembership>.self, .communities)?.elements ?? []
    }
}

struct GVInsightsPostItem: Decodable, Hashable, Identifiable {
    let id: String
    var communityId: String
    var communityName: String
    var channelId: String
    var channelName: String
    var author: GVInsightsUser
    var excerpt: String
    var hasMedia: Bool
    var createdAt: String?
    var likes: Int
    var comments: Int

    private enum CodingKeys: String, CodingKey {
        case id, communityId, communityName, channelId, channelName, author, excerpt, hasMedia, createdAt, likes, comments
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        communityId = (try? c.decodeIdentifier(forKey: .communityId)) ?? ""
        communityName = c.lenient(String.self, .communityName) ?? ""
        channelId = (try? c.decodeIdentifier(forKey: .channelId)) ?? ""
        channelName = c.lenient(String.self, .channelName) ?? ""
        author = c.lenient(GVInsightsUser.self, .author) ?? GVInsightsUser(id: "", name: "Mitglied")
        excerpt = c.lenient(String.self, .excerpt) ?? ""
        hasMedia = c.lenient(Bool.self, .hasMedia) ?? false
        createdAt = c.lenient(String.self, .createdAt)
        likes = max(0, c.lenient(Int.self, .likes) ?? 0)
        comments = max(0, c.lenient(Int.self, .comments) ?? 0)
    }
}

struct GVInsightsCommentItem: Decodable, Hashable, Identifiable {
    let id: String
    var postId: String
    var communityId: String
    var communityName: String
    var channelId: String
    var channelName: String
    var author: GVInsightsUser
    var excerpt: String
    var createdAt: String?
    var postExcerpt: String

    private enum CodingKeys: String, CodingKey {
        case id, postId, communityId, communityName, channelId, channelName, author, excerpt, createdAt, postExcerpt
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        postId = (try? c.decodeIdentifier(forKey: .postId)) ?? ""
        communityId = (try? c.decodeIdentifier(forKey: .communityId)) ?? ""
        communityName = c.lenient(String.self, .communityName) ?? ""
        channelId = (try? c.decodeIdentifier(forKey: .channelId)) ?? ""
        channelName = c.lenient(String.self, .channelName) ?? ""
        author = c.lenient(GVInsightsUser.self, .author) ?? GVInsightsUser(id: "", name: "Mitglied")
        excerpt = c.lenient(String.self, .excerpt) ?? ""
        createdAt = c.lenient(String.self, .createdAt)
        postExcerpt = c.lenient(String.self, .postExcerpt) ?? ""
    }
}

struct GVInsightsEventItem: Decodable, Hashable, Identifiable {
    let id: String
    var communityId: String
    var communityName: String
    var title: String
    var startsAt: String?
    var going: Int
    var maybe: Int
    var tickets: Int

    var startDate: Date? { ISODate.parse(startsAt) }

    private enum CodingKeys: String, CodingKey { case id, communityId, communityName, title, startsAt, going, maybe, tickets }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        communityId = (try? c.decodeIdentifier(forKey: .communityId)) ?? ""
        communityName = c.lenient(String.self, .communityName) ?? ""
        title = c.lenient(String.self, .title).nonEmptyText ?? "Event"
        startsAt = c.lenient(String.self, .startsAt)
        going = max(0, c.lenient(Int.self, .going) ?? 0)
        maybe = max(0, c.lenient(Int.self, .maybe) ?? 0)
        tickets = max(0, c.lenient(Int.self, .tickets) ?? 0)
    }
}

/// Angemeldete Person. status: going, maybe oder ticket.
struct GVInsightsAttendee: Decodable, Hashable, Identifiable {
    var user: GVInsightsUser
    var status: String
    var at: String?

    var id: String { "\(user.id)|\(status)" }

    private enum CodingKeys: String, CodingKey { case user, status, at }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        user = try c.decode(GVInsightsUser.self, forKey: .user)
        status = c.lenient(String.self, .status) ?? "going"
        at = c.lenient(String.self, .at)
    }
}

struct GVInsightsMemberDetail: Decodable {
    struct Counts: Hashable {
        var posts = 0
        var comments = 0
        var reactions = 0
        var eventsGoing = 0
        var bookings = 0
    }

    var user: GVInsightsUser
    var communities: [GVInsightsMembership]
    var lastActiveAt: String?
    var counts: Counts
    var recentPosts: [GVInsightsPostItem]
    var recentComments: [GVInsightsCommentItem]

    private enum CodingKeys: String, CodingKey { case user, communities, lastActiveAt, counts, recentPosts, recentComments }
    private enum CountKeys: String, CodingKey { case posts, comments, reactions, eventsGoing, bookings }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        user = try c.decode(GVInsightsUser.self, forKey: .user)
        communities = c.lenient(LossyArray<GVInsightsMembership>.self, .communities)?.elements ?? []
        lastActiveAt = c.lenient(String.self, .lastActiveAt)
        if let n = try? c.nestedContainer(keyedBy: CountKeys.self, forKey: .counts) {
            counts = Counts(posts: n.lenient(Int.self, .posts) ?? 0, comments: n.lenient(Int.self, .comments) ?? 0,
                            reactions: n.lenient(Int.self, .reactions) ?? 0, eventsGoing: n.lenient(Int.self, .eventsGoing) ?? 0,
                            bookings: n.lenient(Int.self, .bookings) ?? 0)
        } else {
            counts = Counts()
        }
        recentPosts = c.lenient(LossyArray<GVInsightsPostItem>.self, .recentPosts)?.elements ?? []
        recentComments = c.lenient(LossyArray<GVInsightsCommentItem>.self, .recentComments)?.elements ?? []
    }
}
