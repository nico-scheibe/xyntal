import Foundation

/// Partner-Verzeichnis für GoVital: eigenes, nachsichtiges Modell mit Vorteil, Code, Logo, Ort und Kontakt.
/// Freigeben, Ablehnen, Hervorheben und Entfernen nutzen die vorhandenen Aufrufe aus APIClient+CommunityEvents.swift.
extension APIClient {
    /// GET /communities/:id/partners mit Filtern (Kategorie-Schlüssel, Stadt, Suche). pending: offene Vorschläge (Admins).
    func goVitalPartners(communityId: String, pending: Bool = false, category: String? = nil, city: String? = nil,
                         query: String? = nil, token: String) async throws -> GVPartnerList {
        let id = try Self.validatedPathId(communityId)
        var items: [URLQueryItem] = []
        if pending { items.append(URLQueryItem(name: "status", value: "pending")) }
        if let category = category.nonEmptyText { items.append(URLQueryItem(name: "category", value: category)) }
        if let city = city.nonEmptyText { items.append(URLQueryItem(name: "city", value: city)) }
        if let q = query?.trimmingCharacters(in: .whitespacesAndNewlines), !q.isEmpty {
            items.append(URLQueryItem(name: "q", value: String(q.prefix(80))))
        }
        return try await send("communities/\(id)/partners", token: token, query: items.isEmpty ? nil : items,
                              as: GVPartnerList.self, mapFailure: Self.serverTextFailure,
                              maxBytes: APIClient.maxListResponseBytes)
    }

    /// POST /communities/:id/partners: Admins tragen direkt ein, Mitglieder schlagen vor.
    func goVitalCreatePartner(communityId: String, input: GVPartnerInput, token: String) async throws -> GVPartner? {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/partners", method: "POST", token: token, body: input,
                              as: GVPartnerEnvelope.self, mapFailure: Self.serverTextFailure).partner
    }

    /// PATCH /partners/:id (Admins). Leere Felder gehen als null und werden geleert.
    func goVitalUpdatePartner(partnerId: String, input: GVPartnerInput, token: String) async throws -> GVPartner? {
        let id = try Self.validatedPathId(partnerId)
        return try await send("partners/\(id)", method: "PATCH", token: token, body: input,
                              as: GVPartnerEnvelope.self, mapFailure: Self.serverTextFailure).partner
    }

    /// POST /communities/:id/partner-logos { image: data-URL } → "/partner-logos/<id>" (höchstens 2 MB, alle Mitglieder).
    func goVitalUploadPartnerLogo(communityId: String, jpeg: Data, token: String) async throws -> String {
        let id = try Self.validatedPathId(communityId)
        let result = try await send("communities/\(id)/partner-logos", method: "POST", token: token,
                                    body: GVImageBody(image: "data:image/jpeg;base64," + jpeg.base64EncodedString()),
                                    as: GVImageUploadResult.self,
                                    mapFailure: { status, code, message in
                                        if status == 404 { return .stale(APIClient.goVitalMissingRouteMarker) }
                                        if status == 429 { return .message("Du hast gerade viele Logos hochgeladen. Versuch es in ein paar Minuten noch einmal.") }
                                        if status == 413 { return .message("Das Logo ist zu groß (höchstens 2 MB).") }
                                        return Self.serverTextFailure(status: status, code: code, message: message)
                                    },
                                    timeout: 60)
        guard let url = result.url.nonEmptyText else {
            throw AppError.message("Das Logo konnte nicht hochgeladen werden.")
        }
        return url
    }
}

/// Feste Kategorien, falls der Server (noch) keine categoryOptions schickt. Gleich wie auf dem Server.
struct GVPartnerCategory: Decodable, Hashable, Identifiable {
    var key: String
    var label: String
    var id: String { key }

    static let fallback: [GVPartnerCategory] = [
        .init(key: "physio", label: "Physiotherapie"),
        .init(key: "fitness", label: "Fitness"),
        .init(key: "ernaehrung", label: "Ernährung"),
        .init(key: "mental", label: "Mentale Gesundheit"),
        .init(key: "beauty", label: "Beauty"),
        .init(key: "medizin", label: "Medizin"),
        .init(key: "coaching", label: "Coaching"),
        .init(key: "sonstiges", label: "Sonstiges")
    ]

    static func symbol(for key: String) -> String {
        switch key {
        case "physio": return "figure.cooldown"
        case "fitness": return "dumbbell.fill"
        case "ernaehrung": return "fork.knife"
        case "mental": return "brain.head.profile"
        case "beauty": return "sparkles"
        case "medizin": return "cross.case.fill"
        case "coaching": return "person.2.wave.2.fill"
        default: return "storefront.fill"
        }
    }

    private enum CodingKeys: String, CodingKey { case key, label }

    init(key: String, label: String) {
        self.key = key
        self.label = label
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        key = try c.decode(String.self, forKey: .key)
        label = c.lenient(String.self, .label).nonEmptyText ?? key
    }
}

struct GVPartner: Decodable, Hashable, Identifiable {
    let id: String
    var name: String
    /// Schlüssel (physio, fitness …). Angezeigt wird categoryLabel.
    var category: String
    var categoryLabel: String
    var city: String
    var description: String
    var website: String?
    var perk: String
    var perkCode: String?
    var logoUrl: String?
    var address: String?
    var lat: Double?
    var lng: Double?
    var phone: String?
    var email: String?
    var instagram: String?
    var openingHours: String?
    var featured: Bool
    /// approved, pending oder declined.
    var status: String

    var isApproved: Bool { status == "approved" || status.isEmpty }

    private enum CodingKeys: String, CodingKey {
        case id, name, category, categoryLabel, city, description, website, perk, perkCode, logoUrl, address, lat, lng,
             phone, email, instagram, openingHours, featured, status
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func text(_ key: CodingKeys) -> String? {
            let value = c.lenient(String.self, key)?.trimmingCharacters(in: .whitespacesAndNewlines)
            return value.nonEmptyText
        }
        id = try c.decodeIdentifier(forKey: .id)
        name = text(.name) ?? "Partner"
        let key = text(.category) ?? "sonstiges"
        category = key
        // Älterer Server: category ist freier Text und zugleich die Anzeige.
        categoryLabel = text(.categoryLabel)
            ?? GVPartnerCategory.fallback.first { $0.key == key }?.label
            ?? key
        city = text(.city) ?? ""
        description = text(.description) ?? ""
        website = text(.website)
        perk = text(.perk) ?? ""
        perkCode = text(.perkCode)
        logoUrl = text(.logoUrl)
        address = text(.address)
        lat = c.lenient(Double.self, .lat)
        lng = c.lenient(Double.self, .lng)
        phone = text(.phone)
        email = text(.email)
        instagram = text(.instagram).map { $0.hasPrefix("@") ? String($0.dropFirst()) : $0 }
        openingHours = text(.openingHours)
        featured = c.lenient(Bool.self, .featured) ?? false
        status = text(.status) ?? "approved"
    }
}

struct GVPartnerList: Decodable {
    var partners: [GVPartner]
    var categoryOptions: [GVPartnerCategory]
    var cities: [String]
    var canManage: Bool
    var pendingCount: Int
    var mySuggestions: [GVPartner]

    private enum CodingKeys: String, CodingKey { case partners, categoryOptions, cities, canManage, pendingCount, mySuggestions }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        partners = c.lenient(LossyArray<GVPartner>.self, .partners)?.elements ?? []
        let options = c.lenient(LossyArray<GVPartnerCategory>.self, .categoryOptions)?.elements ?? []
        categoryOptions = options.isEmpty ? GVPartnerCategory.fallback : options
        let listed = c.lenient(LossyArray<String>.self, .cities)?.elements ?? []
        cities = listed.isEmpty ? Array(Set(partners.map(\.city).filter { !$0.isEmpty })).sorted() : listed
        canManage = c.lenient(Bool.self, .canManage) ?? false
        pendingCount = c.lenient(Int.self, .pendingCount) ?? 0
        mySuggestions = c.lenient(LossyArray<GVPartner>.self, .mySuggestions)?.elements ?? []
    }
}

/// Körper für Anlegen und Ändern. Optionale Felder: beim Anlegen weggelassen, beim Ändern als null (leert sie).
struct GVPartnerInput: Encodable {
    var sendsNulls: Bool
    var name: String
    var category: String
    var city: String
    var description: String
    var perk: String
    var website: String?
    var perkCode: String?
    var logoUrl: String?
    var address: String?
    var lat: Double?
    var lng: Double?
    var phone: String?
    var email: String?
    var instagram: String?
    var openingHours: String?

    private enum CodingKeys: String, CodingKey {
        case name, category, city, description, perk, website, perkCode, logoUrl, address, lat, lng, phone, email, instagram, openingHours
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(name, forKey: .name)
        try c.encode(category, forKey: .category)
        try c.encode(city, forKey: .city)
        try c.encode(description, forKey: .description)
        try c.encode(perk, forKey: .perk)
        for (value, key) in [(website, CodingKeys.website), (perkCode, .perkCode), (logoUrl, .logoUrl), (address, .address),
                             (phone, .phone), (email, .email), (instagram, .instagram), (openingHours, .openingHours)] {
            if let value { try c.encode(value, forKey: key) } else if sendsNulls { try c.encodeNil(forKey: key) }
        }
        for (value, key) in [(lat, CodingKeys.lat), (lng, .lng)] {
            if let value { try c.encode(value, forKey: key) } else if sendsNulls { try c.encodeNil(forKey: key) }
        }
    }
}

private struct GVPartnerEnvelope: Decodable {
    var partner: GVPartner?

    private enum CodingKeys: String, CodingKey { case partner }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        partner = c.lenient(GVPartner.self, .partner)
    }
}

private struct GVImageBody: Encodable { var image: String }
private struct GVImageUploadResult: Decodable { var url: String? }
