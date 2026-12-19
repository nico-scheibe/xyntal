import Foundation

/// Termine buchen (Mitglieder) und Termine verwalten (Admins). Die Routen sind neu; kennt ein älterer Server sie nicht (404),
/// liefern die Lese-Aufrufe nil und die App blendet die Funktion aus, statt einen Fehler zu zeigen.
extension APIClient {
    /// Text für 409 SLOT_UNAVAILABLE. Die Ansicht erkennt ihn über isGoVitalSlotUnavailable und lädt die Zeiten neu.
    static let goVitalSlotUnavailableText = "Diese Zeit hat sich gerade jemand anderes geschnappt. Such dir eine andere aus – die Liste ist aktualisiert."
    /// 429 beim Buchen oder Verschieben.
    static let goVitalTooManyAttemptsText = "Kurz durchatmen: zu viele Versuche auf einmal. Probier's in ein paar Minuten nochmal."
    /// Offline beim Laden der freien Zeiten.
    static let goVitalOfflineText = "Keine Verbindung. Prüf dein Internet und versuch's nochmal."
    /// 409 CONFLICT beim Buchen: schon drei offene künftige Termine.
    static let goVitalTooManyOpenText = "Du hast schon 3 offene Termine. Sag einen ab, um neu zu buchen."
    /// 403 TOO_LATE (ältere Server: FORBIDDEN) beim Absagen oder Verschieben (Frist vorbei). Die Ansicht ergänzt die Stunden, wenn sie sie kennt.
    static let goVitalCancelTooLateMarker = "govital.cancel-too-late"
    /// 409 CONFLICT beim Bestätigen/Ablehnen/Absagen durch Admins: Status hat sich geändert.
    static let goVitalBookingChangedText = "Diese Buchung wurde inzwischen geändert. Die Liste ist aktualisiert."
    /// 409 RESCHEDULE_LIMIT beim Verschieben. Nicht direkt anzeigen, siehe AppError.goVitalRescheduleLimitText.
    static let goVitalRescheduleLimitMarker = "govital.reschedule-limit"
    /// 409 NOT_MOVABLE beim Verschieben.
    static let goVitalNotMovableText = "Diesen Termin kannst du nicht mehr verschieben. Sag ihn ab und buch einen neuen."
    /// 409 ALREADY_CLOSED beim Verschieben. Die Ansicht lädt danach die Liste neu.
    static let goVitalAlreadyClosedText = "Dieser Termin ist schon abgesagt oder abgelehnt."
    /// 409 CHANGED (und unbekannte 409) beim Verschieben. Die Ansicht lädt danach die Liste neu.
    static let goVitalRescheduleChangedText = "Der Termin wurde inzwischen geändert. Die Liste ist aktualisiert."

    // MARK: Mitglieder

    /// GET /communities/:id/booking. nil: der Server kennt die Route noch nicht.
    func goVitalBookingInfo(communityId: String, token: String) async throws -> GVBookingInfo? {
        let id = try Self.validatedPathId(communityId)
        return try await Self.nilOnMissingRoute {
            try await send("communities/\(id)/booking", token: token, as: GVBookingInfo.self,
                           mapFailure: Self.bookingFailure, maxBytes: APIClient.maxListResponseBytes)
        }
    }

    /// GET /communities/:id/booking/slots?typeId=&from=YYYY-MM-DD&days= (höchstens 14 Tage).
    func goVitalBookingSlots(communityId: String, typeId: String, from day: String, days: Int, token: String) async throws -> [GVBookingDay] {
        let id = try Self.validatedPathId(communityId)
        let type = try Self.validatedPathId(typeId)
        let query = [URLQueryItem(name: "typeId", value: type),
                     URLQueryItem(name: "from", value: day),
                     URLQueryItem(name: "days", value: String(min(max(days, 1), 14)))]
        return try await send("communities/\(id)/booking/slots", token: token, query: query,
                              as: GVBookingSlotsResult.self, mapFailure: Self.serverTextFailure).days
    }

    /// GET /communities/:id/booking/days?typeId=&month=YYYY-MM → freie Tage des Monats.
    /// nil: der Server kennt die Route noch nicht (dann fragt die App die Zeiten des Monats über /slots ab).
    func goVitalBookingDays(communityId: String, typeId: String, month: String, token: String) async throws -> GVBookingMonth? {
        let id = try Self.validatedPathId(communityId)
        let type = try Self.validatedPathId(typeId)
        let query = [URLQueryItem(name: "typeId", value: type), URLQueryItem(name: "month", value: month)]
        return try await Self.nilOnMissingRoute {
            try await send("communities/\(id)/booking/days", token: token, query: query,
                           as: GVBookingMonth.self, mapFailure: Self.bookingFailure)
        }
    }

    /// POST /communities/:id/bookings { typeId, start, note?, phone?, answers?, timeZone? } → Buchung (pending oder confirmed).
    /// Ältere Server ignorieren phone, answers und timeZone.
    func goVitalCreateBooking(communityId: String, typeId: String, start: String, note: String?, phone: String? = nil,
                              answers: [String: String]? = nil, token: String) async throws -> GVBooking? {
        let id = try Self.validatedPathId(communityId)
        let body = GVCreateBookingBody(typeId: try Self.validatedPathId(typeId), start: start, note: note, phone: phone,
                                       answers: answers, timeZone: TimeZone.current.identifier)
        return try await send("communities/\(id)/bookings", method: "POST", token: token, body: body,
                              as: GVBookingEnvelope.self,
                              mapFailure: { status, code, message in
                                  if code == "SLOT_UNAVAILABLE" {
                                      return .stale(APIClient.goVitalSlotUnavailableText)
                                  }
                                  if status == 409 && code == "CONFLICT" {
                                      return .message(APIClient.goVitalTooManyOpenText)
                                  }
                                  if status == 409 {
                                      return .stale(APIClient.goVitalSlotUnavailableText)
                                  }
                                  if status == 429 {
                                      return .message(APIClient.goVitalTooManyAttemptsText)
                                  }
                                  return Self.serverTextFailure(status: status, code: code, message: message)
                              }).booking
    }

    /// POST /bookings/:id/reschedule { start, timeZone } → Buchung mit neuer Zeit (Status nach requiresApproval).
    func goVitalRescheduleBooking(bookingId: String, start: String, token: String) async throws -> GVBooking? {
        let id = try Self.validatedPathId(bookingId)
        let body = GVRescheduleBody(start: start, timeZone: TimeZone.current.identifier)
        return try await send("bookings/\(id)/reschedule", method: "POST", token: token, body: body,
                              as: GVBookingEnvelope.self,
                              mapFailure: { status, code, message in
                                  if code == "SLOT_UNAVAILABLE" { return .stale(APIClient.goVitalSlotUnavailableText) }
                                  if status == 403 && (code == "FORBIDDEN" || code == "TOO_LATE") { return .stale(APIClient.goVitalCancelTooLateMarker) }
                                  if status == 409 {
                                      switch code {
                                      case "RESCHEDULE_LIMIT": return .stale(APIClient.goVitalRescheduleLimitMarker)
                                      case "NOT_MOVABLE": return .stale(APIClient.goVitalNotMovableText)
                                      case "ALREADY_CLOSED": return .stale(APIClient.goVitalAlreadyClosedText)
                                      default: return .stale(APIClient.goVitalRescheduleChangedText)
                                      }
                                  }
                                  if status == 429 { return .message(APIClient.goVitalTooManyAttemptsText) }
                                  return Self.serverTextFailure(status: status, code: code, message: message)
                              }).booking
    }

    /// GET /me/bookings?scope=upcoming|past. nil: der Server kennt die Route noch nicht.
    func goVitalMyBookings(upcoming: Bool, token: String) async throws -> [GVBooking]? {
        let query = [URLQueryItem(name: "scope", value: upcoming ? "upcoming" : "past")]
        return try await Self.nilOnMissingRoute {
            try await send("me/bookings", token: token, query: query, as: GVBookingList.self,
                           mapFailure: Self.bookingFailure, maxBytes: APIClient.maxListResponseBytes).bookings
        }
    }

    /// POST /bookings/:id/cancel { reason? }.
    func goVitalCancelBooking(bookingId: String, reason: String? = nil, token: String) async throws -> GVBooking? {
        let id = try Self.validatedPathId(bookingId)
        return try await send("bookings/\(id)/cancel", method: "POST", token: token, body: GVReasonBody(reason: reason),
                              as: GVBookingEnvelope.self,
                              mapFailure: { status, code, message in
                                  if status == 403 && (code == "FORBIDDEN" || code == "TOO_LATE") { return .stale(APIClient.goVitalCancelTooLateMarker) }
                                  return Self.bookingChangeFailure(status: status, code: code, message: message)
                              }).booking
    }

    // MARK: Admins

    /// GET /communities/:id/booking/admin. nil: der Server kennt die Route noch nicht.
    func goVitalBookingAdmin(communityId: String, token: String) async throws -> GVBookingAdmin? {
        let id = try Self.validatedPathId(communityId)
        return try await Self.nilOnMissingRoute {
            try await send("communities/\(id)/booking/admin", token: token, as: GVBookingAdmin.self,
                           mapFailure: Self.bookingFailure, maxBytes: APIClient.maxListResponseBytes)
        }
    }

    /// PUT /communities/:id/booking/settings.
    func goVitalSaveBookingSettings(communityId: String, settings: GVBookingSettings, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)/booking/settings", method: "PUT", token: token, body: settings,
                           as: GVBookingAck.self, mapFailure: Self.serverTextFailure)
    }

    /// PUT /communities/:id/booking/blocked-days { days } (ersetzt die Liste).
    func goVitalSaveBlockedDays(communityId: String, days: [String], token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)/booking/blocked-days", method: "PUT", token: token,
                           body: GVBlockedDaysBody(days: days), as: GVBookingAck.self, mapFailure: Self.serverTextFailure)
    }

    /// POST /communities/:id/booking/types.
    func goVitalCreateBookingType(communityId: String, input: GVBookingTypeInput, token: String) async throws {
        let id = try Self.validatedPathId(communityId)
        _ = try await send("communities/\(id)/booking/types", method: "POST", token: token, body: input,
                           as: GVBookingAck.self, mapFailure: Self.serverTextFailure)
    }

    /// PATCH /booking-types/:id.
    func goVitalUpdateBookingType(typeId: String, input: GVBookingTypeInput, token: String) async throws {
        let id = try Self.validatedPathId(typeId)
        _ = try await send("booking-types/\(id)", method: "PATCH", token: token, body: input,
                           as: GVBookingAck.self, mapFailure: Self.serverTextFailure)
    }

    /// DELETE /booking-types/:id (gibt es schon Buchungen, wird die Art nur deaktiviert).
    func goVitalDeleteBookingType(typeId: String, token: String) async throws {
        let id = try Self.validatedPathId(typeId)
        _ = try await send("booking-types/\(id)", method: "DELETE", token: token,
                           as: GVBookingAck.self, mapFailure: Self.serverTextFailure)
    }

    /// GET /communities/:id/bookings?status=&from=&to= (Tage als YYYY-MM-DD).
    func goVitalCommunityBookings(communityId: String, status: String?, from: String?, to: String?, token: String) async throws -> [GVBooking] {
        let id = try Self.validatedPathId(communityId)
        var query: [URLQueryItem] = []
        if let status { query.append(URLQueryItem(name: "status", value: status)) }
        if let from { query.append(URLQueryItem(name: "from", value: from)) }
        if let to { query.append(URLQueryItem(name: "to", value: to)) }
        return try await send("communities/\(id)/bookings", token: token, query: query.isEmpty ? nil : query,
                              as: GVBookingList.self, mapFailure: Self.serverTextFailure,
                              maxBytes: APIClient.maxListResponseBytes).bookings
    }

    /// POST /bookings/:id/confirm.
    func goVitalConfirmBooking(bookingId: String, token: String) async throws -> GVBooking? {
        let id = try Self.validatedPathId(bookingId)
        return try await send("bookings/\(id)/confirm", method: "POST", token: token, body: GVReasonBody(reason: nil),
                              as: GVBookingEnvelope.self, mapFailure: Self.bookingChangeFailure).booking
    }

    /// POST /bookings/:id/decline { reason? }.
    func goVitalDeclineBooking(bookingId: String, reason: String? = nil, token: String) async throws -> GVBooking? {
        let id = try Self.validatedPathId(bookingId)
        return try await send("bookings/\(id)/decline", method: "POST", token: token, body: GVReasonBody(reason: reason),
                              as: GVBookingEnvelope.self, mapFailure: Self.bookingChangeFailure).booking
    }

    // MARK: Hilfen

    /// Für Lese-Aufrufe: 404 → AppError.stale(goVitalMissingRouteMarker) (älterer Server), sonst der Text des Servers.
    /// Schreib-Aufrufe zeigen bei 404 den Servertext („Das wurde nicht gefunden.“), weil dann meist die Buchung fehlt.
    static func bookingFailure(status: Int, code: String, message: String) -> AppError? {
        if status == 404 { return .stale(goVitalMissingRouteMarker) }
        return serverTextFailure(status: status, code: code, message: message)
    }

    /// 409 CONFLICT bei Statuswechseln: freundlicher Text, die Ansicht lädt danach neu.
    static func bookingChangeFailure(status: Int, code: String, message: String) -> AppError? {
        if status == 409 { return .stale(goVitalBookingChangedText) }
        return serverTextFailure(status: status, code: code, message: message)
    }

    /// Führt den Aufruf aus und macht aus „Route fehlt“ ein nil.
    static func nilOnMissingRoute<T>(_ call: () async throws -> T) async throws -> T? {
        do {
            return try await call()
        } catch let error as AppError where error.isGoVitalMissingRoute {
            return nil
        }
    }
}

extension AppError {
    /// true für 403 FORBIDDEN beim Absagen (Absagefrist vorbei). Nicht direkt anzeigen, siehe cancelTooLateText.
    var isGoVitalCancelTooLate: Bool {
        if case .stale(let text) = self { return text == APIClient.goVitalCancelTooLateMarker }
        return false
    }

    /// „Frist vorbei“ beim Absagen oder Verschieben durch das Mitglied.
    static func goVitalTooLateText(hours: Int?, hostName: String?) -> String {
        let host = hostName ?? "dem Gastgeber"
        guard let hours, hours > 0 else { return "Dafür ist es leider zu spät. Schreib \(host) direkt, dann findet ihr eine Lösung." }
        return "Dafür ist es leider zu spät – bis \(hours) Std vorher geht's online. Schreib \(host) direkt, dann findet ihr eine Lösung."
    }

    static func goVitalCancelTooLateText(hours: Int?) -> String {
        guard let hours, hours > 0 else { return "Die Absagefrist ist vorbei. Melde dich bitte direkt beim Gastgeber." }
        return "Absagen geht nur bis \(hours) Std. vorher."
    }

    /// true für 409 RESCHEDULE_LIMIT beim Verschieben. Nicht direkt anzeigen, siehe goVitalRescheduleLimitText.
    var isGoVitalRescheduleLimit: Bool {
        if case .stale(let text) = self { return text == APIClient.goVitalRescheduleLimitMarker }
        return false
    }

    /// true für 409 NOT_MOVABLE beim Verschieben.
    var isGoVitalNotMovable: Bool {
        if case .stale(let text) = self { return text == APIClient.goVitalNotMovableText }
        return false
    }

    /// true für 409 ALREADY_CLOSED, CHANGED oder unbekannte 409 beim Verschieben: Liste neu laden.
    var isGoVitalRescheduleStale: Bool {
        if case .stale(let text) = self {
            return text == APIClient.goVitalAlreadyClosedText || text == APIClient.goVitalRescheduleChangedText
        }
        return false
    }

    static func goVitalRescheduleLimitText(hostName: String?) -> String {
        "Du hast diesen Termin schon dreimal verschoben. Schreib \(hostName ?? "dem Gastgeber") direkt, dann findet ihr eine Lösung."
    }

    /// true für 409 SLOT_UNAVAILABLE beim Buchen.
    var isGoVitalSlotUnavailable: Bool {
        if case .stale(let text) = self { return text == APIClient.goVitalSlotUnavailableText }
        return false
    }
}

// MARK: - Modelle

/// Eine eigene Frage der Terminart. kind: short (≤ 200 Zeichen), long (≤ 500) oder choice (2–6 Optionen).
struct GVBookingQuestion: Codable, Hashable, Identifiable {
    var id: String
    var label: String
    var kind: String
    var options: [String]
    var required: Bool

    static let maxCount = 10
    static let kinds = ["short", "long", "choice"]

    var limit: Int { kind == "long" ? 500 : 200 }

    static func kindLabel(_ kind: String) -> String {
        switch kind {
        case "long": return "Langer Text"
        case "choice": return "Auswahl"
        default: return "Kurzer Text"
        }
    }

    private enum CodingKeys: String, CodingKey { case id, label, kind, options, required }

    init(id: String = GVBookingQuestion.newId(), label: String, kind: String = "short", options: [String] = [], required: Bool = false) {
        self.id = id
        self.label = label
        self.kind = kind
        self.options = options
        self.required = required
    }

    /// Kurze zufällige Kennung für neue Fragen (der Server übernimmt sie).
    static func newId() -> String {
        "q" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(10).lowercased()
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        label = c.lenient(String.self, .label).nonEmptyText ?? "Frage"
        let raw = c.lenient(String.self, .kind) ?? "short"
        kind = Self.kinds.contains(raw) ? raw : "short"
        options = (c.lenient(LossyArray<String>.self, .options)?.elements ?? []).filter { !$0.isEmpty }
        required = c.lenientFlag(.required) ?? false
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id)
        try c.encode(label, forKey: .label)
        try c.encode(kind, forKey: .kind)
        if kind == "choice" { try c.encode(options, forKey: .options) }
        try c.encode(required, forKey: .required)
    }
}

/// Eine Terminart, z. B. „Erstgespräch, 30 Min, online“.
/// Die Calendly-Felder fehlen bei älteren Servern; requiresApproval == nil heißt dann „alter Server“.
struct GVBookingType: Decodable, Hashable, Identifiable {
    let id: String
    var title: String
    var description: String
    var durationMin: Int
    /// online oder onsite.
    var mode: String
    var location: String?
    var priceCents: Int?
    var currency: String
    var active: Bool
    var slotStepMin: Int = 30
    var bufferBeforeMin: Int = 0
    var bufferAfterMin: Int = 0
    /// nil: der Server kennt die Bestätigung pro Terminart noch nicht (dann gilt autoConfirm der Einstellungen).
    var requiresApproval: Bool?
    /// off, optional oder required.
    var askPhone: String = "off"
    var questions: [GVBookingQuestion] = []
    var publicLink: Bool?
    var slug: String?
    /// Nur für Admins.
    var meetingUrl: String?
    /// Nur für Admins und nur bei eingeschaltetem öffentlichen Link.
    var publicUrl: String?

    var isOnline: Bool { mode != "onsite" }
    /// true, wenn der Server die neuen Felder (Stufe 2) liefert.
    var hasCalendlyFields: Bool { requiresApproval != nil }

    static let durations = [15, 30, 45, 60, 90]
    static let slotSteps = [15, 30, 60]
    static let buffers = [0, 5, 10, 15, 30]

    private enum CodingKeys: String, CodingKey {
        case id, title, description, durationMin, mode, location, priceCents, currency, active
        case slotStepMin, bufferBeforeMin, bufferAfterMin, requiresApproval, askPhone, questions, publicLink, slug, meetingUrl, publicUrl
    }

    init(id: String, title: String, description: String = "", durationMin: Int, mode: String = "online",
         location: String? = nil, priceCents: Int? = nil, currency: String = "EUR", active: Bool = true,
         requiresApproval: Bool? = nil, askPhone: String = "off", questions: [GVBookingQuestion] = []) {
        self.id = id
        self.title = title
        self.description = description
        self.durationMin = durationMin
        self.mode = mode
        self.location = location
        self.priceCents = priceCents
        self.currency = currency
        self.active = active
        self.requiresApproval = requiresApproval
        self.askPhone = askPhone
        self.questions = questions
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        title = c.lenient(String.self, .title).nonEmptyText ?? "Termin"
        description = c.lenient(String.self, .description) ?? ""
        durationMin = c.lenient(Int.self, .durationMin) ?? 30
        mode = c.lenient(String.self, .mode) == "onsite" ? "onsite" : "online"
        location = c.lenient(String.self, .location).nonEmptyText
        priceCents = c.lenient(Int.self, .priceCents).flatMap { $0 > 0 ? $0 : nil }
        currency = c.lenient(String.self, .currency).nonEmptyText ?? "EUR"
        active = c.lenientFlag(.active) ?? true
        slotStepMin = c.lenient(Int.self, .slotStepMin).flatMap { Self.slotSteps.contains($0) ? $0 : nil } ?? 30
        bufferBeforeMin = min(max(c.lenient(Int.self, .bufferBeforeMin) ?? 0, 0), 120)
        bufferAfterMin = min(max(c.lenient(Int.self, .bufferAfterMin) ?? 0, 0), 120)
        requiresApproval = c.lenientFlag(.requiresApproval)
        let phone = c.lenient(String.self, .askPhone) ?? "off"
        askPhone = ["off", "optional", "required"].contains(phone) ? phone : "off"
        questions = Array((c.lenient(LossyArray<GVBookingQuestion>.self, .questions)?.elements ?? []).prefix(GVBookingQuestion.maxCount))
        publicLink = c.lenientFlag(.publicLink)
        slug = c.lenient(String.self, .slug).nonEmptyText
        meetingUrl = c.lenient(String.self, .meetingUrl).nonEmptyText
        publicUrl = c.lenient(String.self, .publicUrl).nonEmptyText.flatMap { $0.lowercased().hasPrefix("https://") ? $0 : nil }
    }
}

/// Kleiner Personen-Verweis (Gastgeber, Mitglied, Kandidat).
struct GVBookingPerson: Decodable, Hashable, Identifiable {
    let id: String
    var name: String
    var avatar: String?

    var firstName: String { name.split(separator: " ").first.map(String.init) ?? name }

    private enum CodingKeys: String, CodingKey { case id, name, avatar }

    init(id: String, name: String, avatar: String? = nil) {
        self.id = id
        self.name = name
        self.avatar = avatar
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = (try? c.decodeIdentifier(forKey: .id)) ?? ""
        name = c.lenient(String.self, .name).nonEmptyText ?? "Mitglied"
        avatar = c.lenient(String.self, .avatar).nonEmptyText
    }
}

/// Antwort von GET /communities/:id/booking.
struct GVBookingInfo: Decodable {
    var enabled: Bool
    var host: GVBookingPerson?
    var timeZone: String
    var cancelHours: Int
    /// Nur falls der Server es mitschickt; dann heißt der Knopf „Termin buchen“ statt „Termin anfragen“.
    var autoConfirm: Bool
    var types: [GVBookingType]

    var isBookable: Bool { enabled && !types.isEmpty }

    /// Muss diese Terminart bestätigt werden? Neue Server liefern es pro Art, ältere nur global (autoConfirm).
    func needsApproval(_ type: GVBookingType) -> Bool {
        type.requiresApproval ?? !autoConfirm
    }

    private enum CodingKeys: String, CodingKey { case enabled, host, timeZone, cancelHours, autoConfirm, types }

    init(enabled: Bool, host: GVBookingPerson?, timeZone: String = "Europe/Berlin", cancelHours: Int = 24,
         autoConfirm: Bool = false, types: [GVBookingType]) {
        self.enabled = enabled
        self.host = host
        self.timeZone = timeZone
        self.cancelHours = cancelHours
        self.autoConfirm = autoConfirm
        self.types = types
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        enabled = c.lenient(Bool.self, .enabled) ?? false
        host = c.lenient(GVBookingPerson.self, .host)
        timeZone = c.lenient(String.self, .timeZone).nonEmptyText ?? "Europe/Berlin"
        cancelHours = c.lenient(Int.self, .cancelHours) ?? 24
        autoConfirm = c.lenient(Bool.self, .autoConfirm) ?? false
        types = (c.lenient(LossyArray<GVBookingType>.self, .types)?.elements ?? []).filter(\.active)
    }
}

struct GVBookingSlot: Decodable, Hashable, Identifiable {
    /// ISO-8601 (UTC), wird beim Buchen unverändert zurückgeschickt.
    var start: String
    var end: String
    var id: String { start }
    var startDate: Date? { ISODate.parse(start) }
    var endDate: Date? { ISODate.parse(end) }
}

struct GVBookingDay: Decodable, Hashable, Identifiable {
    /// YYYY-MM-DD in der Zeitzone des Gastgebers.
    var date: String
    var slots: [GVBookingSlot]
    var id: String { date }

    private enum CodingKeys: String, CodingKey { case date, slots }

    init(date: String, slots: [GVBookingSlot]) {
        self.date = date
        self.slots = slots
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        date = try c.decode(String.self, forKey: .date)
        slots = c.lenient(LossyArray<GVBookingSlot>.self, .slots)?.elements ?? []
    }
}

/// Antwort von GET /communities/:id/booking/days.
struct GVBookingMonth: Decodable {
    struct Day: Decodable, Hashable {
        var date: String
        var available: Bool

        private enum CodingKeys: String, CodingKey { case date, available }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            date = try c.decode(String.self, forKey: .date)
            available = c.lenientFlag(.available) ?? false
        }
    }

    var month: String
    var timeZone: String?
    var days: [Day]

    private enum CodingKeys: String, CodingKey { case month, timeZone, days }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        month = c.lenient(String.self, .month) ?? ""
        timeZone = c.lenient(String.self, .timeZone).nonEmptyText
        days = c.lenient(LossyArray<Day>.self, .days)?.elements ?? []
    }
}

/// Antwortwert als Text (Server schickt Text, zur Sicherheit auch Zahl/Bool).
private struct GVAnswerValue: Decodable {
    var text: String?

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let s = try? c.decode(String.self) { text = s }
        else if let n = try? c.decode(Double.self) { text = n.formatted() }
        else if let b = try? c.decode(Bool.self) { text = b ? "Ja" : "Nein" }
        else { text = nil }
    }
}

/// Eine Buchung, wie sie Mitglied und Admin sehen.
struct GVBooking: Decodable, Hashable, Identifiable {
    struct TypeRef: Decodable, Hashable {
        var id: String
        var title: String
        var durationMin: Int
        var mode: String
        var location: String?

        var isOnline: Bool { mode != "onsite" }

        private enum CodingKeys: String, CodingKey { case id, title, durationMin, mode, location }

        init(id: String, title: String, durationMin: Int, mode: String, location: String? = nil) {
            self.id = id
            self.title = title
            self.durationMin = durationMin
            self.mode = mode
            self.location = location
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = (try? c.decodeIdentifier(forKey: .id)) ?? ""
            title = c.lenient(String.self, .title).nonEmptyText ?? "Termin"
            durationMin = c.lenient(Int.self, .durationMin) ?? 30
            mode = c.lenient(String.self, .mode) == "onsite" ? "onsite" : "online"
            location = c.lenient(String.self, .location).nonEmptyText
        }
    }

    /// Gast ohne Konto (über den öffentlichen Link). Nur für Admins.
    struct Guest: Decodable, Hashable {
        var name: String
        var email: String?
        var phone: String?

        private enum CodingKeys: String, CodingKey { case name, email, phone }

        init(name: String, email: String? = nil, phone: String? = nil) {
            self.name = name
            self.email = email
            self.phone = phone
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            name = c.lenient(String.self, .name).nonEmptyText ?? "Gast"
            email = c.lenient(String.self, .email).nonEmptyText
            phone = c.lenient(String.self, .phone).nonEmptyText
        }
    }

    /// Eine Antwort auf eine eigene Frage. label fehlt, wenn der Server nur {questionId: value} schickt.
    struct Answer: Decodable, Hashable {
        var questionId: String
        var label: String?
        var value: String

        private enum CodingKeys: String, CodingKey { case questionId, id, label, value }

        init(questionId: String, label: String? = nil, value: String) {
            self.questionId = questionId
            self.label = label
            self.value = value
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            questionId = (try? c.decodeIdentifier(forKey: .questionId)) ?? (try? c.decodeIdentifier(forKey: .id)) ?? ""
            label = c.lenient(String.self, .label).nonEmptyText
            value = c.lenient(String.self, .value) ?? ""
        }
    }

    let id: String
    var communityId: String
    var communityName: String
    var type: TypeRef
    var host: GVBookingPerson?
    var member: GVBookingPerson?
    var start: String
    var end: String
    /// pending, confirmed, cancelled oder declined.
    var status: String
    var note: String?
    var canCancel: Bool
    var createdAt: String?
    /// Nur bei bestätigten Online-Terminen.
    var meetingUrl: String?
    var location: String?
    var answers: [Answer] = []
    var phone: String?
    var timeZone: String?
    /// nil: der Server kennt Verschieben noch nicht.
    var canReschedule: Bool?
    var guest: Guest?
    /// app oder link.
    var source: String?

    var startDate: Date? { ISODate.parse(start) }
    var endDate: Date? { ISODate.parse(end) }
    var isOpen: Bool { status == "pending" || status == "confirmed" }
    /// Name des Buchenden für Admins: Mitglied oder Gast.
    var bookerName: String? { member?.name ?? guest?.name }
    /// Ort für Vor-Ort-Termine (eigene Angabe der Buchung, sonst die der Terminart).
    var place: String? { location ?? type.location }
    /// Link nur, wenn er sicher (https) ist.
    var meetingLink: URL? {
        guard let meetingUrl, meetingUrl.lowercased().hasPrefix("https://"), let url = URL(string: meetingUrl) else { return nil }
        return url
    }

    private enum CodingKeys: String, CodingKey {
        case id, communityId, communityName, type, host, member, start, end, status, note, canCancel, createdAt
        case meetingUrl, location, answers, phone, timeZone, canReschedule, guest, source
    }

    init(id: String, communityId: String = "", communityName: String = "", type: TypeRef, host: GVBookingPerson?,
         member: GVBookingPerson?, start: String, end: String, status: String, note: String? = nil,
         canCancel: Bool = false, createdAt: String? = nil) {
        self.id = id
        self.communityId = communityId
        self.communityName = communityName
        self.type = type
        self.host = host
        self.member = member
        self.start = start
        self.end = end
        self.status = status
        self.note = note
        self.canCancel = canCancel
        self.createdAt = createdAt
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        communityId = (try? c.decodeIdentifier(forKey: .communityId)) ?? ""
        communityName = c.lenient(String.self, .communityName) ?? ""
        type = c.lenient(TypeRef.self, .type) ?? TypeRef(id: "", title: "Termin", durationMin: 30, mode: "online")
        host = c.lenient(GVBookingPerson.self, .host)
        member = c.lenient(GVBookingPerson.self, .member)
        start = c.lenient(String.self, .start) ?? ""
        end = c.lenient(String.self, .end) ?? ""
        status = c.lenient(String.self, .status).nonEmptyText ?? "pending"
        note = c.lenient(String.self, .note).nonEmptyText
        canCancel = c.lenient(Bool.self, .canCancel) ?? false
        createdAt = c.lenient(String.self, .createdAt)
        meetingUrl = c.lenient(String.self, .meetingUrl).nonEmptyText
        location = c.lenient(String.self, .location).nonEmptyText
        if let list = c.lenient(LossyArray<Answer>.self, .answers)?.elements {
            answers = list.filter { !$0.value.isEmpty }
        } else if let map = c.lenient([String: GVAnswerValue].self, .answers) {
            answers = map.compactMap { key, value in value.text.map { Answer(questionId: key, value: $0) } }
                .filter { !$0.value.isEmpty }
                .sorted { $0.questionId < $1.questionId }
        }
        phone = c.lenient(String.self, .phone).nonEmptyText
        timeZone = c.lenient(String.self, .timeZone).nonEmptyText
        canReschedule = c.lenientFlag(.canReschedule)
        guest = c.lenient(Guest.self, .guest)
        source = c.lenient(String.self, .source).nonEmptyText
    }
}

/// Ein Zeitfenster im Wochenplan. weekday 1 = Montag … 7 = Sonntag, Minuten ab Mitternacht.
struct GVWeeklyWindow: Codable, Hashable, Identifiable {
    var weekday: Int
    var startMin: Int
    var endMin: Int
    /// Nur für die Liste in der App, wird nicht gesendet.
    var id = UUID()

    private enum CodingKeys: String, CodingKey { case weekday, startMin, endMin }

    init(weekday: Int, startMin: Int, endMin: Int) {
        self.weekday = weekday
        self.startMin = startMin
        self.endMin = endMin
    }
}

/// Einstellungen der Buchung (GET admin / PUT settings).
struct GVBookingSettings: Codable, Equatable {
    var enabled: Bool
    var hostUserId: String?
    var timeZone: String
    var weekly: [GVWeeklyWindow]
    var bufferMin: Int
    var leadHours: Int
    var maxPerDay: Int
    var horizonDays: Int
    var cancelHours: Int
    var autoConfirm: Bool
    /// Nur lesen (GET admin): Der Gastgeber hat selbst eingeschaltet. Fehlt bei älteren Servern → true.
    /// Wird nicht gesendet und zählt nicht beim Vergleich auf Änderungen.
    var hostConsented: Bool = true

    static let defaults = GVBookingSettings(enabled: false, hostUserId: nil, timeZone: "Europe/Berlin", weekly: [],
                                            bufferMin: 15, leadHours: 12, maxPerDay: 6, horizonDays: 30,
                                            cancelHours: 24, autoConfirm: false)

    private enum CodingKeys: String, CodingKey {
        case enabled, hostUserId, timeZone, weekly, bufferMin, leadHours, maxPerDay, horizonDays, cancelHours, autoConfirm
        case hostConsented
    }

    init(enabled: Bool, hostUserId: String?, timeZone: String, weekly: [GVWeeklyWindow], bufferMin: Int, leadHours: Int,
         maxPerDay: Int, horizonDays: Int, cancelHours: Int, autoConfirm: Bool, hostConsented: Bool = true) {
        self.enabled = enabled
        self.hostUserId = hostUserId
        self.timeZone = timeZone
        self.weekly = weekly
        self.bufferMin = bufferMin
        self.leadHours = leadHours
        self.maxPerDay = maxPerDay
        self.horizonDays = horizonDays
        self.cancelHours = cancelHours
        self.autoConfirm = autoConfirm
        self.hostConsented = hostConsented
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = GVBookingSettings.defaults
        enabled = c.lenient(Bool.self, .enabled) ?? (c.lenient(Int.self, .enabled).map { $0 != 0 } ?? d.enabled)
        hostUserId = (try? c.decodeIdentifier(forKey: .hostUserId))
        timeZone = c.lenient(String.self, .timeZone).nonEmptyText ?? d.timeZone
        weekly = (c.lenient(LossyArray<GVWeeklyWindow>.self, .weekly)?.elements ?? [])
            .filter { (1...7).contains($0.weekday) && $0.startMin < $0.endMin }
        bufferMin = c.lenient(Int.self, .bufferMin) ?? d.bufferMin
        leadHours = c.lenient(Int.self, .leadHours) ?? d.leadHours
        maxPerDay = c.lenient(Int.self, .maxPerDay) ?? d.maxPerDay
        horizonDays = c.lenient(Int.self, .horizonDays) ?? d.horizonDays
        cancelHours = c.lenient(Int.self, .cancelHours) ?? d.cancelHours
        autoConfirm = c.lenient(Bool.self, .autoConfirm) ?? (c.lenient(Int.self, .autoConfirm).map { $0 != 0 } ?? d.autoConfirm)
        hostConsented = c.lenient(Bool.self, .hostConsented) ?? (c.lenient(Int.self, .hostConsented).map { $0 != 0 } ?? true)
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(enabled, forKey: .enabled)
        try c.encodeIfPresent(hostUserId, forKey: .hostUserId)
        try c.encode(timeZone, forKey: .timeZone)
        try c.encode(weekly.sorted { ($0.weekday, $0.startMin) < ($1.weekday, $1.startMin) }, forKey: .weekly)
        try c.encode(bufferMin, forKey: .bufferMin)
        try c.encode(leadHours, forKey: .leadHours)
        try c.encode(maxPerDay, forKey: .maxPerDay)
        try c.encode(horizonDays, forKey: .horizonDays)
        try c.encode(cancelHours, forKey: .cancelHours)
        try c.encode(autoConfirm, forKey: .autoConfirm)
    }

    static func == (lhs: GVBookingSettings, rhs: GVBookingSettings) -> Bool {
        func key(_ w: [GVWeeklyWindow]) -> [[Int]] {
            w.map { [$0.weekday, $0.startMin, $0.endMin] }.sorted { $0.lexicographicallyPrecedes($1) }
        }
        return lhs.enabled == rhs.enabled && lhs.hostUserId == rhs.hostUserId && lhs.timeZone == rhs.timeZone
            && key(lhs.weekly) == key(rhs.weekly) && lhs.bufferMin == rhs.bufferMin && lhs.leadHours == rhs.leadHours
            && lhs.maxPerDay == rhs.maxPerDay && lhs.horizonDays == rhs.horizonDays
            && lhs.cancelHours == rhs.cancelHours && lhs.autoConfirm == rhs.autoConfirm
    }
}

/// Antwort von GET /communities/:id/booking/admin.
struct GVBookingAdmin: Decodable {
    var settings: GVBookingSettings
    var blockedDays: [String]
    var types: [GVBookingType]
    var hostCandidates: [GVBookingPerson]
    /// true, wenn der Aufrufer der Gastgeber ist und Buchungen einschalten darf. Fehlt bei älteren Servern → true.
    var canEnable: Bool

    private enum CodingKeys: String, CodingKey { case settings, blockedDays, types, hostCandidates, canEnable }

    init(settings: GVBookingSettings, blockedDays: [String], types: [GVBookingType], hostCandidates: [GVBookingPerson],
         canEnable: Bool = true) {
        self.settings = settings
        self.blockedDays = blockedDays
        self.types = types
        self.hostCandidates = hostCandidates
        self.canEnable = canEnable
    }

    /// Gastgeber laut gespeicherten Einstellungen (ohne Angabe der erste Kandidat, wie im Auswahlfeld).
    func hostId(for settings: GVBookingSettings) -> String? {
        settings.hostUserId ?? hostCandidates.first?.id
    }

    func hostName(for settings: GVBookingSettings) -> String {
        let id = hostId(for: settings)
        return hostCandidates.first { $0.id == id }?.name ?? "der Gastgeber"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        settings = c.lenient(GVBookingSettings.self, .settings) ?? .defaults
        blockedDays = c.lenient(LossyArray<String>.self, .blockedDays)?.elements ?? []
        types = c.lenient(LossyArray<GVBookingType>.self, .types)?.elements ?? []
        hostCandidates = (c.lenient(LossyArray<GVBookingPerson>.self, .hostCandidates)?.elements ?? []).filter { !$0.id.isEmpty }
        canEnable = c.lenient(Bool.self, .canEnable) ?? (c.lenient(Int.self, .canEnable).map { $0 != 0 } ?? true)
    }
}

/// Körper für Anlegen und Ändern einer Terminart. location und priceCents gehen leer als null.
struct GVBookingTypeInput: Encodable {
    var title: String
    var description: String
    var durationMin: Int
    var mode: String
    var location: String?
    var priceCents: Int?
    var currency = "EUR"
    var active: Bool
    /// Neue Felder (Stufe 2). Ältere Server ignorieren sie.
    var meetingUrl: String?
    var slotStepMin = 30
    var bufferBeforeMin = 0
    var bufferAfterMin = 0
    var requiresApproval = false
    var askPhone = "off"
    var questions: [GVBookingQuestion] = []
    var publicLink = false

    private enum CodingKeys: String, CodingKey {
        case title, description, durationMin, mode, location, priceCents, currency, active
        case meetingUrl, slotStepMin, bufferBeforeMin, bufferAfterMin, requiresApproval, askPhone, questions, publicLink
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(title, forKey: .title)
        try c.encode(description, forKey: .description)
        try c.encode(durationMin, forKey: .durationMin)
        try c.encode(mode, forKey: .mode)
        if let location { try c.encode(location, forKey: .location) } else { try c.encodeNil(forKey: .location) }
        if let priceCents { try c.encode(priceCents, forKey: .priceCents) } else { try c.encodeNil(forKey: .priceCents) }
        try c.encode(currency, forKey: .currency)
        try c.encode(active, forKey: .active)
        if let meetingUrl { try c.encode(meetingUrl, forKey: .meetingUrl) } else { try c.encodeNil(forKey: .meetingUrl) }
        try c.encode(slotStepMin, forKey: .slotStepMin)
        try c.encode(bufferBeforeMin, forKey: .bufferBeforeMin)
        try c.encode(bufferAfterMin, forKey: .bufferAfterMin)
        try c.encode(requiresApproval, forKey: .requiresApproval)
        try c.encode(askPhone, forKey: .askPhone)
        try c.encode(questions, forKey: .questions)
        try c.encode(publicLink, forKey: .publicLink)
    }
}

private struct GVBookingSlotsResult: Decodable {
    var days: [GVBookingDay]

    private enum CodingKeys: String, CodingKey { case days }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        days = c.lenient(LossyArray<GVBookingDay>.self, .days)?.elements ?? []
    }
}

private struct GVBookingList: Decodable {
    var bookings: [GVBooking]

    private enum CodingKeys: String, CodingKey { case bookings }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        bookings = c.lenient(LossyArray<GVBooking>.self, .bookings)?.elements ?? []
    }
}

private struct GVBookingEnvelope: Decodable {
    var booking: GVBooking?

    private enum CodingKeys: String, CodingKey { case booking }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        booking = c.lenient(GVBooking.self, .booking)
    }
}

private struct GVCreateBookingBody: Encodable {
    var typeId: String
    var start: String
    var note: String?
    var phone: String?
    var answers: [String: String]?
    var timeZone: String
}

private struct GVRescheduleBody: Encodable {
    var start: String
    var timeZone: String
}

extension KeyedDecodingContainer {
    /// Bool, auch als 0/1 geschickt.
    func lenientFlag(_ key: Key) -> Bool? {
        lenient(Bool.self, key) ?? lenient(Int.self, key).map { $0 != 0 }
    }
}

private struct GVReasonBody: Encodable { var reason: String? }
private struct GVBlockedDaysBody: Encodable { var days: [String] }
private struct GVBookingAck: Decodable {}
