import Foundation

/// Aufrufe nur für GoVital: Events mit Titelbild, Art, Kanal, Ablauf und Koordinaten anlegen und ändern,
/// Titelbilder hochladen und Kanäle sortieren. Steht hier statt in den Xyntal-Dateien, damit sich die Xyntal-App nicht ändert.
extension APIClient {
    /// Interner Platzhalter für 404 bei neuen Routen, die ein älterer Server noch nicht kennt.
    static let goVitalMissingRouteMarker = "govital.route-missing"

    /// POST /communities/:id/events mit allen Feldern des GoVital-Formulars.
    func goVitalCreateEvent(communityId: String, input: GVEventInput, token: String) async throws -> CommunityEvent {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/events", method: "POST", token: token, body: input,
                              as: GVEventEnvelope.self, mapFailure: Self.serverTextFailure).event
    }

    /// PATCH /events/:id. Sendet den ganzen Stand des Formulars; leere Felder als null.
    func goVitalUpdateEvent(eventId: String, input: GVEventInput, token: String) async throws -> CommunityEvent {
        let id = try Self.validatedPathId(eventId)
        return try await send("events/\(id)", method: "PATCH", token: token, body: input,
                              as: GVEventEnvelope.self, mapFailure: Self.serverTextFailure).event
    }

    /// POST /communities/:id/event-covers { image: data-URL } → Pfad des Bildes (z. B. /event-covers/<id>), höchstens 5 MB.
    /// Kennt der Server die Route noch nicht (404), wirft das AppError.stale(goVitalMissingRouteMarker).
    func goVitalUploadEventCover(communityId: String, jpeg: Data, token: String) async throws -> String {
        let id = try Self.validatedPathId(communityId)
        let body = GVCoverUploadBody(image: "data:image/jpeg;base64," + jpeg.base64EncodedString())
        let result = try await send("communities/\(id)/event-covers", method: "POST", token: token, body: body,
                                    as: GVCoverUploadResult.self,
                                    mapFailure: { status, code, message in
                                        if status == 404 { return .stale(APIClient.goVitalMissingRouteMarker) }
                                        if status == 429 { return .message("Du hast gerade viele Bilder hochgeladen. Versuch es in ein paar Minuten noch einmal.") }
                                        if status == 413 { return .message("Das Bild ist zu groß (höchstens 5 MB).") }
                                        return Self.serverTextFailure(status: status, code: code, message: message)
                                    },
                                    timeout: 60)
        guard let url = result.url.nonEmptyText else {
            throw AppError.message("Das Bild konnte nicht hochgeladen werden.")
        }
        return url
    }

    /// POST /communities/:id/channels wie createChannel, liefert aber die Id des neuen Kanals (nil, falls sie fehlt),
    /// damit Farbe, Symbol und Beschreibung gleich danach gesetzt werden können.
    func goVitalCreateChannel(communityId: String, change: ChannelChange, token: String) async throws -> String? {
        let id = try Self.validatedPathId(communityId)
        let result = try await send("communities/\(id)/channels", method: "POST", token: token, body: change,
                                    as: GVChannelEnvelope.self, mapFailure: Self.serverTextFailure)
        return result.channel?.id
    }

    /// PUT /communities/:id/channels/order { channelIds }. 404 eines älteren Servers wie beim Titelbild.
    func goVitalReorderChannels(communityId: String, channelIds: [String], token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        let ids = try channelIds.map { try Self.validatedPathId($0) }
        _ = try await send("communities/\(id)/channels/order", method: "PUT", token: token,
                           body: GVChannelOrderBody(channelIds: ids), as: GVAck.self,
                           mapFailure: { status, code, message in
                               if status == 404 { return .stale(APIClient.goVitalMissingRouteMarker) }
                               if status == 423 { return .message("Die Community ist gerade gesperrt. Bereiche lassen sich nicht ändern.") }
                               return Self.serverTextFailure(status: status, code: code, message: message)
                           })
    }
}

extension AppError {
    /// true für den Platzhalter „Route fehlt“ (älterer Server).
    var isGoVitalMissingRoute: Bool {
        if case .stale(let marker) = self { return marker == APIClient.goVitalMissingRouteMarker }
        return false
    }
}

/// Körper für Anlegen und Ändern eines Events. Optionale Felder werden beim Anlegen weggelassen,
/// beim Ändern (sendsNulls) als null gesendet, damit Entferntes auch auf dem Server verschwindet.
struct GVEventInput: Encodable {
    struct TicketType: Encodable {
        var id: String?
        var name: String
        var priceCents: Int
        var quantity: Int?

        func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: CodingKeys.self)
            try c.encodeIfPresent(id, forKey: .id)
            try c.encode(name, forKey: .name)
            try c.encode(priceCents, forKey: .priceCents)
            if let quantity { try c.encode(quantity, forKey: .quantity) } else { try c.encodeNil(forKey: .quantity) }
        }

        private enum CodingKeys: String, CodingKey { case id, name, priceCents, quantity }
    }

    struct AgendaItem: Encodable {
        var time: String
        var title: String
    }

    var sendsNulls: Bool
    var title: String
    var description: String
    var startsAt: String
    var endsAt: String?
    var locationKind: String
    var onlineUrl: String?
    var address: String?
    var lat: Double?
    var lng: Double?
    var capacity: Int?
    var channelId: String?
    var agenda: [AgendaItem]
    var ticketTypes: [TicketType]
    var coverUrl: String?
    var kind: String

    private enum CodingKeys: String, CodingKey {
        case title, description, startsAt, endsAt, locationKind, onlineUrl, address, lat, lng, capacity, channelId, agenda, ticketTypes, coverUrl, kind
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(title, forKey: .title)
        try c.encode(description, forKey: .description)
        try c.encode(startsAt, forKey: .startsAt)
        try c.encode(locationKind, forKey: .locationKind)
        try c.encode(agenda, forKey: .agenda)
        try c.encode(ticketTypes, forKey: .ticketTypes)
        try c.encode(kind, forKey: .kind)
        try optional(endsAt, .endsAt, &c)
        try optional(onlineUrl, .onlineUrl, &c)
        try optional(address, .address, &c)
        try optional(lat, .lat, &c)
        try optional(lng, .lng, &c)
        try optional(capacity, .capacity, &c)
        try optional(channelId, .channelId, &c)
        try optional(coverUrl, .coverUrl, &c)
    }

    private func optional<T: Encodable>(_ value: T?, _ key: CodingKeys, _ c: inout KeyedEncodingContainer<CodingKeys>) throws {
        if let value {
            try c.encode(value, forKey: key)
        } else if sendsNulls {
            try c.encodeNil(forKey: key)
        }
    }
}

private struct GVEventEnvelope: Decodable { var event: CommunityEvent }
private struct GVCoverUploadBody: Encodable { var image: String }
private struct GVCoverUploadResult: Decodable { var url: String? }
private struct GVChannelEnvelope: Decodable {
    struct Ref: Decodable { var id: String? }
    var channel: Ref?
}
private struct GVChannelOrderBody: Encodable { var channelIds: [String] }
private struct GVAck: Decodable {}
