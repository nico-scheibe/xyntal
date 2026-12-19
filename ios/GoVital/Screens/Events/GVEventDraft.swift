import CoreLocation
import Foundation
import MapKit
import Observation

/// Wie das Formular geöffnet wurde.
enum GVEventFormMode: Identifiable {
    case create
    case edit(CommunityEvent)
    case duplicate(CommunityEvent)

    var id: String {
        switch self {
        case .create: return "create"
        case .edit(let event): return "edit-\(event.id)"
        case .duplicate(let event): return "duplicate-\(event.id)"
        }
    }

    var isEdit: Bool {
        if case .edit = self { return true }
        return false
    }
}

/// Dauer-Chips. Daraus ergibt sich das Ende (ends_at).
enum GVEventDuration: String, CaseIterable, Identifiable {
    case thirty, oneHour, twoHours, allDay, custom

    var id: String { rawValue }

    var title: String {
        switch self {
        case .thirty: return "30 min"
        case .oneHour: return "1 h"
        case .twoHours: return "2 h"
        case .allDay: return "Ganztägig"
        case .custom: return "Eigene"
        }
    }

    var seconds: TimeInterval? {
        switch self {
        case .thirty: return 1_800
        case .oneHour: return 3_600
        case .twoHours: return 7_200
        case .allDay, .custom: return nil
        }
    }
}

struct GVTicketDraft: Identifiable, Equatable {
    let id = UUID()
    /// Id der Ticketart auf dem Server; nur beim Bearbeiten, damit verkaufte Tickets ihre Art behalten.
    var serverId: String?
    var name: String
    var priceText: String
    var quantityText: String

    var priceCents: Int? {
        let raw = priceText.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
        guard let value = Double(raw), value.isFinite else { return nil }
        return Int((value * 100).rounded())
    }

    var quantity: Int? {
        Int(quantityText.trimmingCharacters(in: .whitespaces))
    }
}

struct GVAgendaDraft: Identifiable, Equatable {
    let id = UUID()
    var time: Date
    var title: String
}

/// Alles, was das Event-Formular bearbeitet. Wird zu GVEventInput (Server) und zu CommunityEvent (Vorschau).
struct GVEventDraft {
    /// Zeile in der Beschreibung, die bei Hybrid den Online-Link trägt (der Server kennt nur Link ODER Ort).
    static let hybridLinkPrefix = "Online dabei: "
    /// Höchstlänge der Beschreibung auf dem Server, einschließlich Hybrid-Link.
    static let descriptionLimit = 5_000

    var title = ""
    var about = ""
    var kind: GVEventKind = .meetup
    /// Nur für Workshop und Challenge: online statt vor Ort.
    var online = false
    var channelId: String?
    var start: Date
    var duration: GVEventDuration = .oneHour
    var customEnd: Date
    var onlineUrl = ""
    var address = ""
    var lat: Double?
    var lng: Double?
    var limitCapacity = false
    var capacity = 20
    var paid = false
    var tickets: [GVTicketDraft] = []
    var agenda: [GVAgendaDraft] = []
    var coverUrl: String?

    init() {
        let base = Calendar.current.date(byAdding: .day, value: 7, to: .now) ?? .now
        let start = Calendar.current.date(bySettingHour: 18, minute: 0, second: 0, of: base) ?? base
        self.start = start
        self.customEnd = start.addingTimeInterval(7_200)
    }

    /// Vorbefüllt aus einem Event. duplicate: ohne Server-Ids, eine Woche später (und sicher in der Zukunft).
    init(event: CommunityEvent, duplicate: Bool) {
        self.init()
        title = event.title
        kind = GVEventKind(serverValue: event.kind) ?? (event.location.isOnline ? .liveCall : .meetup)
        online = event.location.isOnline
        channelId = event.channelId
        coverUrl = event.coverUrl

        var description = event.description
        if kind == .hybrid {
            var lines = description.components(separatedBy: "\n")
            if let index = lines.lastIndex(where: { $0.hasPrefix(Self.hybridLinkPrefix) }) {
                onlineUrl = String(lines[index].dropFirst(Self.hybridLinkPrefix.count)).trimmingCharacters(in: .whitespaces)
                lines.remove(at: index)
                description = lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            }
        }
        about = description
        if event.location.isOnline {
            onlineUrl = event.location.url ?? ""
        } else {
            address = event.location.address ?? ""
            lat = event.location.lat
            lng = event.location.lng
        }

        var eventStart = event.start ?? start
        var eventEnd = event.end
        if duplicate {
            var shift: TimeInterval = 7 * 86_400
            while eventStart.addingTimeInterval(shift) < .now { shift += 7 * 86_400 }
            eventStart = eventStart.addingTimeInterval(shift)
            eventEnd = eventEnd?.addingTimeInterval(shift)
        }
        start = eventStart
        if let eventEnd {
            let length = eventEnd.timeIntervalSince(eventStart)
            let calendar = Calendar.current
            if let match = GVEventDuration.allCases.first(where: { $0.seconds == length }) {
                duration = match
            } else if calendar.startOfDay(for: eventStart) == eventStart,
                      calendar.isDate(eventEnd, inSameDayAs: eventStart),
                      length >= 86_000 {
                duration = .allDay
            } else {
                duration = .custom
            }
            customEnd = eventEnd
        } else {
            duration = .custom
            customEnd = eventStart.addingTimeInterval(3_600)
        }

        if let places = event.capacity {
            limitCapacity = true
            capacity = places
        }
        paid = event.ticketTypes.contains { !$0.isFree }
        if !event.ticketTypes.isEmpty {
            tickets = event.ticketTypes.map { type in
                GVTicketDraft(serverId: duplicate ? nil : type.id,
                              name: type.name,
                              priceText: type.priceCents > 0 ? Self.priceText(type.priceCents) : "0",
                              quantityText: type.quantity.map(String.init) ?? "")
            }
            paid = true
        }

        agenda = (event.agenda ?? []).map { item in
            GVAgendaDraft(time: Self.time(item.time, on: eventStart), title: item.title)
        }
    }

    // MARK: Abgeleitet

    var place: GVEventPlace {
        switch kind {
        case .workshop, .challenge: return online ? .online : .place
        default: return kind.place
        }
    }

    var needsLink: Bool { place == .online || place == .both }
    var needsAddress: Bool { place == .place || place == .both }

    /// Beginn: bei „Ganztägig“ Mitternacht des gewählten Tages.
    var effectiveStart: Date {
        duration == .allDay ? Calendar.current.startOfDay(for: start) : start
    }

    var effectiveEnd: Date {
        switch duration {
        case .thirty, .oneHour, .twoHours:
            return start.addingTimeInterval(duration.seconds ?? 3_600)
        case .allDay:
            let day = Calendar.current.startOfDay(for: start)
            return Calendar.current.date(bySettingHour: 23, minute: 59, second: 0, of: day) ?? day.addingTimeInterval(86_340)
        case .custom:
            return customEnd
        }
    }

    /// Link mit https://, wenn der Nutzer das Schema weggelassen hat. nil, wenn leer.
    var normalizedLink: String? {
        let raw = onlineUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else { return nil }
        if raw.lowercased().hasPrefix("https://") { return raw }
        if raw.lowercased().hasPrefix("http://") { return "https://" + raw.dropFirst("http://".count) }
        return "https://" + raw
    }

    var cleanAgenda: [GVAgendaDraft] {
        agenda.filter { !$0.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    }

    /// Erster Fehler, der das Veröffentlichen verhindert. nil: alles in Ordnung.
    var problem: String? {
        if title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "Gib dem Event einen Titel." }
        if effectiveEnd <= effectiveStart { return "Das Ende muss nach dem Beginn liegen." }
        if fullDescription.count > Self.descriptionLimit {
            return "Die Beschreibung ist zu lang (höchstens \(Self.descriptionLimit) Zeichen, bei Hybrid einschließlich Link)."
        }
        if needsLink {
            guard let link = normalizedLink, let url = URL(string: link), url.host?.contains(".") == true else {
                return "Trag einen gültigen Online-Link ein (z. B. https://zoom.us/…)."
            }
        }
        if needsAddress && address.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && (lat == nil || lng == nil) {
            return "Such die Adresse für das Event heraus."
        }
        if paid {
            if tickets.isEmpty { return "Lege mindestens eine Ticketart an." }
            for ticket in tickets {
                if ticket.name.trimmingCharacters(in: .whitespaces).isEmpty { return "Jede Ticketart braucht einen Namen." }
                guard let cents = ticket.priceCents, cents == 0 || (50...1_000_000).contains(cents) else {
                    return "Ein Ticket kostet nichts oder zwischen 0,50 € und 10.000 €."
                }
                if !ticket.quantityText.trimmingCharacters(in: .whitespaces).isEmpty, (ticket.quantity ?? 0) < 1 {
                    return "Die Menge einer Ticketart ist eine ganze Zahl ab 1 (oder leer für unbegrenzt)."
                }
            }
        }
        return nil
    }

    // MARK: Umwandeln

    /// Beschreibung, wie sie gesendet wird (bei Hybrid mit der Link-Zeile).
    var fullDescription: String {
        var description = about.trimmingCharacters(in: .whitespacesAndNewlines)
        if place == .both, let link = normalizedLink {
            description += (description.isEmpty ? "" : "\n\n") + Self.hybridLinkPrefix + link
        }
        return description
    }

    func input(forUpdate: Bool) -> GVEventInput {
        let description = fullDescription
        let iso = ISO8601DateFormatter()
        let isOnline = place == .online
        let trimmedAddress = address.trimmingCharacters(in: .whitespacesAndNewlines)
        return GVEventInput(
            sendsNulls: forUpdate,
            title: title.trimmingCharacters(in: .whitespacesAndNewlines),
            description: description,
            startsAt: iso.string(from: effectiveStart),
            endsAt: iso.string(from: effectiveEnd),
            locationKind: isOnline ? "online" : "place",
            onlineUrl: isOnline ? normalizedLink : nil,
            address: isOnline || trimmedAddress.isEmpty ? nil : trimmedAddress,
            lat: isOnline ? nil : lat,
            lng: isOnline ? nil : lng,
            capacity: limitCapacity ? capacity : nil,
            channelId: channelId,
            agenda: cleanAgenda.map { GVEventInput.AgendaItem(time: Self.timeText($0.time), title: $0.title.trimmingCharacters(in: .whitespacesAndNewlines)) },
            ticketTypes: paid ? tickets.map {
                GVEventInput.TicketType(id: $0.serverId,
                                        name: $0.name.trimmingCharacters(in: .whitespaces),
                                        priceCents: $0.priceCents ?? 0,
                                        quantity: $0.quantity)
            } : [],
            coverUrl: coverUrl,
            kind: kind.rawValue
        )
    }

    /// Das Event, wie Mitglieder es sehen würden (für die Vorschau).
    func previewEvent(communityId: String, id: String) -> CommunityEvent {
        let input = input(forUpdate: false)
        let isOnline = place == .online
        let location = EventLocation(kind: isOnline ? "online" : "place",
                                     url: isOnline ? normalizedLink : nil,
                                     address: input.address,
                                     lat: input.lat,
                                     lng: input.lng,
                                     appleMapsUrl: nil,
                                     directionsUrl: Self.directionsLink(address: input.address, lat: input.lat, lng: input.lng))
        let types = input.ticketTypes.enumerated().map { index, type in
            EventTicketType(id: type.id ?? "preview-\(index)", name: type.name, priceCents: type.priceCents,
                            quantity: type.quantity, left: type.quantity)
        }
        return CommunityEvent(id: id,
                              communityId: communityId,
                              channelId: channelId,
                              title: input.title,
                              description: input.description,
                              startsAt: input.startsAt,
                              endsAt: input.endsAt,
                              location: location,
                              capacity: input.capacity,
                              spotsLeft: input.capacity,
                              agenda: input.agenda.map { EventAgendaItem(time: $0.time, title: $0.title) },
                              cancelled: false,
                              counts: EventCounts(going: 0, maybe: 0, tickets: 0),
                              ticketTypes: types,
                              me: EventMe(rsvp: nil, ticket: nil),
                              coverUrl: coverUrl,
                              kind: kind.rawValue)
    }

    // MARK: Hilfen

    private static func priceText(_ cents: Int) -> String {
        cents % 100 == 0 ? String(cents / 100) : String(format: "%.2f", Double(cents) / 100).replacingOccurrences(of: ".", with: ",")
    }

    static func timeText(_ date: Date) -> String {
        let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
        return String(format: "%02d:%02d", parts.hour ?? 0, parts.minute ?? 0)
    }

    /// „18:30“ am Tag des Events. Unlesbares fällt auf den Beginn zurück.
    private static func time(_ text: String, on day: Date) -> Date {
        let parts = text.split(separator: ":").compactMap { Int($0.trimmingCharacters(in: .whitespaces)) }
        guard parts.count >= 2, (0..<24).contains(parts[0]), (0..<60).contains(parts[1]) else { return day }
        return Calendar.current.date(bySettingHour: parts[0], minute: parts[1], second: 0, of: day) ?? day
    }

    private static func directionsLink(address: String?, lat: Double?, lng: Double?) -> String? {
        if let lat, let lng {
            return String(format: "https://maps.apple.com/?daddr=%.5f,%.5f&dirflg=d", lat, lng)
        }
        guard let address, !address.isEmpty,
              let encoded = address.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return nil }
        return "https://maps.apple.com/?daddr=\(encoded)&dirflg=d"
    }
}

// MARK: - Adresssuche

/// Vorschläge während des Tippens (MKLocalSearchCompleter), danach die genaue Stelle (MKLocalSearch).
@Observable
final class GVPlaceSearch: NSObject, MKLocalSearchCompleterDelegate {
    private(set) var suggestions: [MKLocalSearchCompletion] = []
    private let completer = MKLocalSearchCompleter()

    override init() {
        super.init()
        completer.delegate = self
        completer.resultTypes = [.address, .pointOfInterest]
    }

    func update(query: String) {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.count < 3 {
            suggestions = []
            completer.cancel()
        } else {
            completer.queryFragment = trimmed
        }
    }

    func clear() {
        suggestions = []
        completer.cancel()
    }

    /// Adresse als Text, Koordinate und Ort (Stadt) des gewählten Vorschlags. nil, wenn nichts gefunden wurde.
    func resolve(_ completion: MKLocalSearchCompletion) async -> (address: String, coordinate: CLLocationCoordinate2D, city: String?)? {
        let request = MKLocalSearch.Request(completion: completion)
        guard let item = try? await MKLocalSearch(request: request).start().mapItems.first else { return nil }
        let subtitle = completion.subtitle.trimmingCharacters(in: .whitespaces)
        let text = subtitle.isEmpty ? completion.title : "\(completion.title), \(subtitle)"
        return (text, item.placemark.coordinate, item.placemark.locality)
    }

    func completerDidUpdateResults(_ completer: MKLocalSearchCompleter) {
        suggestions = Array(completer.results.prefix(5))
    }

    func completer(_ completer: MKLocalSearchCompleter, didFailWithError error: Error) {
        suggestions = []
    }
}
