import Foundation

/// Admin-Übersicht: Kennzahlen einer Community (bei einer Marke: aller Communitys, in denen du Admin bist).
/// Die Route ist neu; bei 404 (älterer Server) oder 403 liefert der Aufruf nil, die App zeigt dann einen ruhigen leeren Zustand.
extension APIClient {
    /// GET /communities/:id/insights?days=7|30|90.
    func goVitalInsights(communityId: String, days: Int, token: String) async throws -> GVInsights? {
        let id = try Self.validatedPathId(communityId)
        let range = [7, 30, 90].contains(days) ? days : 30
        return try await Self.nilOnMissingRoute {
            try await send("communities/\(id)/insights", token: token,
                           query: [URLQueryItem(name: "days", value: String(range))],
                           as: GVInsights.self,
                           mapFailure: { status, code, message in
                               // 404 (älterer Server) und 403 (keine Admin-Rechte): ruhig ausblenden statt Fehler.
                               if status == 403 || status == 404 { return .stale(APIClient.goVitalMissingRouteMarker) }
                               return Self.serverTextFailure(status: status, code: code, message: message)
                           },
                           timeout: 30, maxBytes: APIClient.maxListResponseBytes)
        }
    }
}

struct GVInsights: Decodable {
    struct Members: Hashable {
        var total: Int
        var new: Int
        var active: Int
    }

    struct TopPost: Decodable, Hashable, Identifiable {
        let id: String
        var communityId: String
        var areaName: String
        var authorName: String
        var excerpt: String
        var reactions: Int
        var comments: Int

        private enum CodingKeys: String, CodingKey { case id, communityId, areaName, authorName, excerpt, reactions, comments }

        init(id: String, communityId: String = "", areaName: String, authorName: String, excerpt: String, reactions: Int, comments: Int) {
            self.id = id
            self.communityId = communityId
            self.areaName = areaName
            self.authorName = authorName
            self.excerpt = excerpt
            self.reactions = reactions
            self.comments = comments
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = try c.decodeIdentifier(forKey: .id)
            communityId = (try? c.decodeIdentifier(forKey: .communityId)) ?? ""
            areaName = c.lenient(String.self, .areaName) ?? ""
            authorName = c.lenient(String.self, .authorName).nonEmptyText ?? "Mitglied"
            excerpt = c.lenient(String.self, .excerpt) ?? ""
            reactions = c.lenient(Int.self, .reactions) ?? 0
            comments = c.lenient(Int.self, .comments) ?? 0
        }
    }

    struct TopArea: Decodable, Hashable, Identifiable {
        let id: String
        var communityId: String
        var name: String
        var posts: Int

        private enum CodingKeys: String, CodingKey { case id, communityId, name, posts }

        init(id: String, communityId: String = "", name: String, posts: Int) {
            self.id = id
            self.communityId = communityId
            self.name = name
            self.posts = posts
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = try c.decodeIdentifier(forKey: .id)
            communityId = (try? c.decodeIdentifier(forKey: .communityId)) ?? ""
            name = c.lenient(String.self, .name).nonEmptyText ?? "Bereich"
            posts = c.lenient(Int.self, .posts) ?? 0
        }
    }

    struct Tickets: Hashable {
        var revenueCents: Int
        var currency: String
        var sold: Int
    }

    struct Bookings: Hashable {
        var total: Int
        var confirmed: Int
        var pending: Int
        var cancelled: Int
        /// 0…1 oder nil, wenn Termine nicht aktiv sind.
        var utilization: Double?
    }

    struct GrowthPoint: Decodable, Hashable, Identifiable {
        var date: String
        var members: Int
        var newMembers: Int
        var posts: Int
        var id: String { date }

        /// Mittag des Tages, damit die Zeitzone den Punkt nicht auf den Vortag schiebt.
        var day: Date? { GVBookingFormat.date(fromDay: "\(date)", hour: 12) }

        private enum CodingKeys: String, CodingKey { case date, members, newMembers, posts }

        init(date: String, members: Int, newMembers: Int, posts: Int) {
            self.date = date
            self.members = members
            self.newMembers = newMembers
            self.posts = posts
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            date = try c.decode(String.self, forKey: .date)
            members = c.lenient(Int.self, .members) ?? 0
            newMembers = c.lenient(Int.self, .newMembers) ?? 0
            posts = c.lenient(Int.self, .posts) ?? 0
        }
    }

    var days: Int
    var members: Members
    var joinRequestsOpen: Int
    var reportsOpen: Int
    var partnersPending: Int
    var postCount: Int
    var commentCount: Int
    var topPosts: [TopPost]
    var topAreas: [TopArea]
    var eventsUpcoming: Int
    var eventRegistrations: Int
    var tickets: Tickets?
    var bookings: Bookings?
    var growth: [GrowthPoint]

    var openTasks: Int { joinRequestsOpen + reportsOpen + partnersPending }

    init(days: Int, members: Members, joinRequestsOpen: Int, reportsOpen: Int, partnersPending: Int, postCount: Int,
         commentCount: Int, topPosts: [TopPost], topAreas: [TopArea], eventsUpcoming: Int, eventRegistrations: Int,
         tickets: Tickets?, bookings: Bookings?, growth: [GrowthPoint]) {
        self.days = days
        self.members = members
        self.joinRequestsOpen = joinRequestsOpen
        self.reportsOpen = reportsOpen
        self.partnersPending = partnersPending
        self.postCount = postCount
        self.commentCount = commentCount
        self.topPosts = topPosts
        self.topAreas = topAreas
        self.eventsUpcoming = eventsUpcoming
        self.eventRegistrations = eventRegistrations
        self.tickets = tickets
        self.bookings = bookings
        self.growth = growth
    }

    private enum CodingKeys: String, CodingKey {
        case range, members, joinRequestsOpen, reportsOpen, partnersPending, posts, topPosts, topAreas, events, tickets, bookings, growth
    }

    private enum RangeKeys: String, CodingKey { case days }
    private enum MemberKeys: String, CodingKey { case total, new, active }
    private enum PostKeys: String, CodingKey { case count, comments }
    private enum EventKeys: String, CodingKey { case upcoming, registrations }
    private enum TicketKeys: String, CodingKey { case revenueCents, currency, sold }
    private enum BookingKeys: String, CodingKey { case total, confirmed, pending, cancelled, utilization }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let range = try? c.nestedContainer(keyedBy: RangeKeys.self, forKey: .range)
        days = range?.lenient(Int.self, .days) ?? 30

        let m = try? c.nestedContainer(keyedBy: MemberKeys.self, forKey: .members)
        members = Members(total: m?.lenient(Int.self, .total) ?? 0,
                          new: m?.lenient(Int.self, .new) ?? 0,
                          active: m?.lenient(Int.self, .active) ?? 0)
        joinRequestsOpen = c.lenient(Int.self, .joinRequestsOpen) ?? 0
        reportsOpen = c.lenient(Int.self, .reportsOpen) ?? 0
        partnersPending = c.lenient(Int.self, .partnersPending) ?? 0

        let p = try? c.nestedContainer(keyedBy: PostKeys.self, forKey: .posts)
        postCount = p?.lenient(Int.self, .count) ?? 0
        commentCount = p?.lenient(Int.self, .comments) ?? 0
        topPosts = Array((c.lenient(LossyArray<TopPost>.self, .topPosts)?.elements ?? []).prefix(5))
        topAreas = Array((c.lenient(LossyArray<TopArea>.self, .topAreas)?.elements ?? []).prefix(5))

        let e = try? c.nestedContainer(keyedBy: EventKeys.self, forKey: .events)
        eventsUpcoming = e?.lenient(Int.self, .upcoming) ?? 0
        eventRegistrations = e?.lenient(Int.self, .registrations) ?? 0

        if let t = try? c.nestedContainer(keyedBy: TicketKeys.self, forKey: .tickets) {
            tickets = Tickets(revenueCents: t.lenient(Int.self, .revenueCents) ?? 0,
                              currency: t.lenient(String.self, .currency).nonEmptyText ?? "EUR",
                              sold: t.lenient(Int.self, .sold) ?? 0)
        } else {
            tickets = nil
        }

        if let b = try? c.nestedContainer(keyedBy: BookingKeys.self, forKey: .bookings) {
            bookings = Bookings(total: b.lenient(Int.self, .total) ?? 0,
                                confirmed: b.lenient(Int.self, .confirmed) ?? 0,
                                pending: b.lenient(Int.self, .pending) ?? 0,
                                cancelled: b.lenient(Int.self, .cancelled) ?? 0,
                                utilization: b.lenient(Double.self, .utilization).map { min(max($0, 0), 1) })
        } else {
            bookings = nil
        }

        growth = (c.lenient(LossyArray<GrowthPoint>.self, .growth)?.elements ?? []).sorted { $0.date < $1.date }
    }
}
