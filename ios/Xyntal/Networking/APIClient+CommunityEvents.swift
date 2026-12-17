import Foundation

/// Events und Partner-Verzeichnis einer Community (Server: communities/events.ts, partners.ts).
/// Bezahlte Tickets laufen über Stripe Checkout im Browser; das Ticket wird danach per
/// GET /event-tickets/:id bestätigt.
extension APIClient {
    // MARK: Events

    /// GET /communities/:id/events?when=upcoming|past.
    func communityEvents(communityId: String, past: Bool = false, token: String) async throws -> [CommunityEvent] {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/events", token: token,
                              query: [URLQueryItem(name: "when", value: past ? "past" : "upcoming")],
                              as: CommunityEventsResult.self, mapFailure: Self.serverTextFailure,
                              maxBytes: APIClient.maxListResponseBytes).events
    }

    /// GET /events/:id: das ganze Event mit Ablauf und eigenem Ticket.
    func communityEvent(eventId: String, token: String) async throws -> CommunityEventDetail {
        let id = try Self.validatedPathId(eventId)
        return try await send("events/\(id)", token: token, as: CommunityEventDetail.self, mapFailure: Self.serverTextFailure)
    }

    /// POST /communities/:id/events (Moderatoren und Admins).
    func createCommunityEvent(communityId: String, input: NewCommunityEvent, token: String) async throws -> CommunityEvent {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/events", method: "POST", token: token, body: input,
                              as: CommunityEventEnvelope.self, mapFailure: Self.serverTextFailure).event
    }

    /// POST /events/:id/cancel.
    func cancelCommunityEvent(eventId: String, token: String) async throws {
        let id = try Self.validatedPathId(eventId)
        _ = try await send("events/\(id)/cancel", method: "POST", token: token, body: EventsEmptyBody(),
                           as: CommunityEventEnvelope.self, mapFailure: Self.serverTextFailure)
    }

    /// PUT /events/:id/rsvp { status: going|maybe|declined }.
    func answerCommunityEvent(eventId: String, status: EventAnswer, token: String) async throws -> CommunityEvent {
        let id = try Self.validatedPathId(eventId)
        return try await send("events/\(id)/rsvp", method: "PUT", token: token, body: EventAnswerBody(status: status.rawValue),
                              as: CommunityEventEnvelope.self, mapFailure: Self.serverTextFailure).event
    }

    /// POST /events/:id/tickets { ticketTypeId }: kostenlos sofort gültig, sonst mit checkoutUrl.
    func takeEventTicket(eventId: String, ticketTypeId: String, token: String) async throws -> EventTicketResult {
        let id = try Self.validatedPathId(eventId)
        return try await send("events/\(id)/tickets", method: "POST", token: token, body: TicketRequestBody(ticketTypeId: ticketTypeId),
                              as: EventTicketResult.self, mapFailure: Self.serverTextFailure)
    }

    /// GET /event-tickets/:id: fragt bei offenen Tickets Stripe ab und bestätigt sie.
    func eventTicket(ticketId: String, token: String) async throws -> EventTicket {
        let id = try Self.validatedPathId(ticketId)
        return try await send("event-tickets/\(id)", token: token, as: EventTicketEnvelope.self, mapFailure: Self.serverTextFailure).ticket
    }

    /// GET /me/event-tickets: alle eigenen Tickets.
    func myEventTickets(token: String) async throws -> [EventTicket] {
        try await send("me/event-tickets", token: token, as: EventTicketsResult.self,
                       mapFailure: Self.serverTextFailure, maxBytes: APIClient.maxListResponseBytes).tickets
    }

    /// GET /events/:id/attendees (Moderatoren und Admins).
    func eventAttendees(eventId: String, token: String) async throws -> [EventAttendee] {
        let id = try Self.validatedPathId(eventId)
        return try await send("events/\(id)/attendees", token: token, as: EventAttendeesResult.self,
                              mapFailure: Self.serverTextFailure, maxBytes: APIClient.maxListResponseBytes).attendees
    }

    /// POST /events/:id/check-in { qrToken } (Moderatoren und Admins am Eingang).
    func checkInEventTicket(eventId: String, qrToken: String, token: String) async throws -> EventCheckIn {
        let id = try Self.validatedPathId(eventId)
        return try await send("events/\(id)/check-in", method: "POST", token: token, body: CheckInBody(qrToken: qrToken),
                              as: EventCheckIn.self, mapFailure: Self.serverTextFailure)
    }

    // MARK: Partner

    /// GET /communities/:id/partners (Admins mit status=pending für offene Vorschläge).
    func communityPartners(communityId: String, pending: Bool = false, token: String) async throws -> CommunityPartnerList {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/partners", token: token,
                              query: pending ? [URLQueryItem(name: "status", value: "pending")] : nil,
                              as: CommunityPartnerList.self, mapFailure: Self.serverTextFailure,
                              maxBytes: APIClient.maxListResponseBytes)
    }

    /// POST /communities/:id/partners: Admins tragen direkt ein, Mitglieder schlagen vor.
    func addCommunityPartner(communityId: String, input: NewCommunityPartner, token: String) async throws -> CommunityPartner {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/partners", method: "POST", token: token, body: input,
                              as: CommunityPartnerEnvelope.self, mapFailure: Self.serverTextFailure).partner
    }

    /// POST /partners/:id/approve oder /decline (Admins).
    func decideCommunityPartner(partnerId: String, approve: Bool, token: String) async throws {
        let id = try Self.validatedPathId(partnerId)
        _ = try await send("partners/\(id)/\(approve ? "approve" : "decline")", method: "POST", token: token, body: EventsEmptyBody(),
                           as: EventsAck.self, mapFailure: Self.serverTextFailure)
    }

    /// PATCH /partners/:id { featured } (Admins).
    func featureCommunityPartner(partnerId: String, featured: Bool, token: String) async throws {
        let id = try Self.validatedPathId(partnerId)
        _ = try await send("partners/\(id)", method: "PATCH", token: token, body: FeatureBody(featured: featured),
                           as: EventsAck.self, mapFailure: Self.serverTextFailure)
    }

    /// DELETE /partners/:id.
    func removeCommunityPartner(partnerId: String, token: String) async throws {
        let id = try Self.validatedPathId(partnerId)
        _ = try await send("partners/\(id)", method: "DELETE", token: token, as: EventsAck.self, mapFailure: Self.serverTextFailure)
    }
}

// MARK: - Modelle

enum EventAnswer: String {
    case going, maybe, declined
}

struct EventLocation: Decodable, Hashable {
    var kind: String
    var url: String?
    var address: String?
    var lat: Double?
    var lng: Double?
    var appleMapsUrl: String?
    var directionsUrl: String?

    var isOnline: Bool { kind == "online" }
}

struct EventTicketType: Decodable, Hashable, Identifiable {
    let id: String
    var name: String
    var priceCents: Int
    var quantity: Int?
    var left: Int?

    var isFree: Bool { priceCents == 0 }
    var soldOut: Bool { left == 0 }
}

struct EventAgendaItem: Decodable, Hashable {
    var time: String
    var title: String
}

struct EventCounts: Decodable, Hashable {
    var going: Int
    var maybe: Int
    var tickets: Int
}

struct EventTicket: Decodable, Hashable, Identifiable {
    struct EventRef: Decodable, Hashable {
        let id: String
        var title: String
        var startsAt: String
        var communityId: String
        var cancelled: Bool
    }

    let id: String
    var eventId: String
    var ticketTypeId: String
    var ticketTypeName: String?
    /// pending (Zahlung offen), valid, used oder cancelled.
    var status: String
    var priceCents: Int
    /// Nur bei gültigen und benutzten Tickets gesetzt; der QR-Code trägt diesen Wert.
    var qrToken: String?
    var createdAt: String?
    var checkedInAt: String?
    /// Nur in GET /me/event-tickets.
    var event: EventRef?

    var isPending: Bool { status == "pending" }
}

struct EventMe: Decodable, Hashable {
    var rsvp: String?
    var ticket: EventTicket?
}

struct CommunityEvent: Decodable, Hashable, Identifiable {
    let id: String
    var communityId: String
    var channelId: String?
    var title: String
    var description: String
    var startsAt: String
    var endsAt: String?
    var location: EventLocation
    var capacity: Int?
    var spotsLeft: Int?
    var agenda: [EventAgendaItem]?
    var cancelled: Bool
    var counts: EventCounts
    var ticketTypes: [EventTicketType]
    var me: EventMe
    /// Titelbild und Art (live_call, workshop, meetup, challenge, hybrid). Ältere Server schicken beides nicht.
    var coverUrl: String?
    var kind: String?

    var start: Date? { ISODate.parse(startsAt) }
    var end: Date? { ISODate.parse(endsAt) }
    var hasTickets: Bool { !ticketTypes.isEmpty }
    var attending: Int { counts.going + counts.tickets }
}

struct CommunityEventDetail: Decodable {
    var event: CommunityEvent
    var canManage: Bool
}

struct EventTicketResult: Decodable {
    var ticket: EventTicket
    var checkoutUrl: String?
}

struct EventAttendee: Decodable, Hashable, Identifiable {
    var userId: String
    var displayName: String
    var rsvp: String?
    var ticketType: String?
    var ticketStatus: String?
    var checkedInAt: String?

    var id: String { userId }

    private enum CodingKeys: String, CodingKey { case userId, displayName, rsvp, ticketType, ticketStatus, checkedInAt }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        userId = c.lenient(String.self, .userId) ?? UUID().uuidString
        displayName = c.lenient(String.self, .displayName) ?? "Mitglied"
        rsvp = c.lenient(String.self, .rsvp)
        ticketType = c.lenient(String.self, .ticketType)
        ticketStatus = c.lenient(String.self, .ticketStatus)
        checkedInAt = c.lenient(String.self, .checkedInAt)
    }
}

struct EventCheckIn: Decodable {
    struct Holder: Decodable { var displayName: String? }
    /// checked_in oder already_used.
    var status: String
    var checkedInAt: String?
    var holder: Holder?
}

struct NewCommunityEvent: Encodable {
    struct TicketType: Encodable {
        var name: String
        var priceCents: Int
        var quantity: Int?
    }

    var title: String
    var description: String
    var startsAt: String
    var endsAt: String?
    var locationKind: String
    var onlineUrl: String?
    var address: String?
    var capacity: Int?
    var ticketTypes: [TicketType]?
}

struct CommunityPartner: Decodable, Hashable, Identifiable {
    let id: String
    var name: String
    var category: String
    var city: String
    var description: String
    var website: String?
    var featured: Bool
    /// approved, pending oder declined.
    var status: String
}

struct CommunityPartnerList: Decodable {
    var partners: [CommunityPartner]
    var categories: [String]
    var canManage: Bool
    var pendingCount: Int
    var mySuggestions: [CommunityPartner]

    private enum CodingKeys: String, CodingKey { case partners, categories, canManage, pendingCount, mySuggestions }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        partners = c.lenient([CommunityPartner].self, .partners) ?? []
        categories = c.lenient([String].self, .categories) ?? []
        canManage = c.lenient(Bool.self, .canManage) ?? false
        pendingCount = c.lenient(Int.self, .pendingCount) ?? 0
        mySuggestions = c.lenient([CommunityPartner].self, .mySuggestions) ?? []
    }
}

struct NewCommunityPartner: Encodable {
    var name: String
    var category: String
    var city: String
    var description: String
    var website: String?
}

private struct CommunityEventsResult: Decodable { var events: [CommunityEvent] }
private struct CommunityEventEnvelope: Decodable { var event: CommunityEvent }
private struct EventTicketEnvelope: Decodable { var ticket: EventTicket }
private struct EventTicketsResult: Decodable { var tickets: [EventTicket] }
private struct EventAttendeesResult: Decodable { var attendees: [EventAttendee] }
private struct CommunityPartnerEnvelope: Decodable { var partner: CommunityPartner }
private struct EventAnswerBody: Encodable { var status: String }
private struct TicketRequestBody: Encodable { var ticketTypeId: String }
private struct CheckInBody: Encodable { var qrToken: String }
private struct FeatureBody: Encodable { var featured: Bool }
private struct EventsEmptyBody: Encodable {}
private struct EventsAck: Decodable {}

enum EventFormat {
    static func euros(_ cents: Int) -> String {
        guard cents > 0 else { return "Kostenlos" }
        return (Double(cents) / 100).formatted(.currency(code: "EUR").locale(Locale(identifier: "de_DE")))
    }

    static func when(_ date: Date?) -> String {
        guard let date else { return "" }
        return date.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated).hour().minute().locale(Locale(identifier: "de_DE")))
    }
}
