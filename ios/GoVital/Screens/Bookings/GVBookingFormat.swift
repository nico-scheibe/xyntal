import SwiftUI

/// Datums-, Zeit- und Preisformate für Termine. Angezeigt wird in der Zeitzone des Gastgebers (Standard Europe/Berlin),
/// damit „14:00“ für alle dasselbe heißt.
enum GVBookingFormat {
    static let defaultTimeZone = TimeZone(identifier: "Europe/Berlin") ?? .current
    static let locale = Locale(identifier: "de_DE")

    static func timeZone(_ identifier: String?) -> TimeZone {
        identifier.flatMap(TimeZone.init(identifier:)) ?? defaultTimeZone
    }

    static func calendar(_ zone: TimeZone = defaultTimeZone) -> Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        calendar.locale = locale
        calendar.firstWeekday = 2
        return calendar
    }

    /// YYYY-MM-DD in der Zeitzone.
    static func dayString(_ date: Date, in zone: TimeZone = defaultTimeZone) -> String {
        let parts = calendar(zone).dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    /// Datum aus YYYY-MM-DD zur angegebenen Stunde in der Zeitzone.
    static func date(fromDay day: String, hour: Int = 0, in zone: TimeZone = defaultTimeZone) -> Date? {
        let parts = day.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar(zone).date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: hour))
    }

    private static func style(_ zone: TimeZone) -> Date.FormatStyle {
        var style = Date.FormatStyle(locale: locale, calendar: calendar(zone), timeZone: zone)
        style.timeZone = zone
        return style
    }

    /// „14:30“
    static func time(_ date: Date?, in zone: TimeZone = defaultTimeZone) -> String {
        guard let date else { return "" }
        return date.formatted(style(zone).hour(.twoDigits(amPM: .omitted)).minute(.twoDigits))
    }

    /// „Mo., 22. Dez.“
    static func shortDay(_ date: Date?, in zone: TimeZone = defaultTimeZone) -> String {
        guard let date else { return "" }
        return date.formatted(style(zone).weekday(.abbreviated).day().month(.abbreviated))
    }

    /// „Montag, 22. Dezember“
    static func longDay(_ date: Date?, in zone: TimeZone = defaultTimeZone) -> String {
        guard let date else { return "" }
        return date.formatted(style(zone).weekday(.wide).day().month(.wide))
    }

    /// „Mo., 22. Dez. · 14:30–15:00“
    static func range(_ start: Date?, _ end: Date?, in zone: TimeZone = defaultTimeZone) -> String {
        guard let start else { return "Zeit folgt" }
        let head = "\(shortDay(start, in: zone)) · \(time(start, in: zone))"
        guard let end else { return head }
        return "\(head)–\(time(end, in: zone))"
    }

    /// „49 €“
    static func price(_ cents: Int, currency: String = "EUR") -> String {
        (Double(cents) / 100).formatted(.currency(code: currency).locale(locale).precision(.fractionLength(cents % 100 == 0 ? 0 : 2)))
    }

    /// „30 Min“, „1 Std“, „1,5 Std“
    static func duration(_ minutes: Int) -> String {
        if minutes < 60 { return "\(minutes) Min" }
        if minutes % 60 == 0 { return "\(minutes / 60) Std" }
        return (Double(minutes) / 60).formatted(.number.precision(.fractionLength(1)).locale(locale)) + " Std"
    }

    /// Minuten ab Mitternacht als „09:00“.
    static func clock(_ minutes: Int) -> String {
        String(format: "%02d:%02d", minutes / 60, minutes % 60)
    }

    /// „Berlin“ aus „Europe/Berlin“.
    static func zoneCity(_ zone: TimeZone) -> String {
        let last = zone.identifier.split(separator: "/").last.map(String.init) ?? zone.identifier
        return last.replacingOccurrences(of: "_", with: " ")
    }

    /// „MEZ“ / „MESZ“ bzw. „GMT+1“, je nach Datum.
    static func zoneAbbreviation(_ zone: TimeZone, at date: Date = .now) -> String {
        let style: TimeZone.NameStyle = zone.isDaylightSavingTime(for: date) ? .shortDaylightSaving : .shortStandard
        return zone.localizedName(for: style, locale: locale) ?? zone.abbreviation(for: date) ?? zone.identifier
    }

    /// „Berlin (MEZ)“
    static func zoneLabel(_ zone: TimeZone, at date: Date = .now) -> String {
        "\(zoneCity(zone)) (\(zoneAbbreviation(zone, at: date)))"
    }

    /// true, wenn beide Zonen gerade (und zum Datum) dieselbe Uhrzeit zeigen.
    static func sameClock(_ a: TimeZone, _ b: TimeZone, at date: Date = .now) -> Bool {
        a.identifier == b.identifier || a.secondsFromGMT(for: date) == b.secondsFromGMT(for: date)
    }

    /// „Dezember 2026“
    static func monthTitle(_ date: Date, in zone: TimeZone = defaultTimeZone) -> String {
        date.formatted(style(zone).month(.wide).year())
    }

    /// „2026-12“
    static func monthString(_ date: Date, in zone: TimeZone = defaultTimeZone) -> String {
        let parts = calendar(zone).dateComponents([.year, .month], from: date)
        return String(format: "%04d-%02d", parts.year ?? 0, parts.month ?? 0)
    }

    /// Apple-Karten mit der Adresse als Suche.
    static func mapsURL(for address: String) -> URL? {
        var parts = URLComponents(string: "https://maps.apple.com/")
        parts?.queryItems = [URLQueryItem(name: "q", value: address)]
        return parts?.url
    }

    static func modeLabel(online: Bool) -> String { online ? "Online" : "Vor Ort" }
    static func modeSymbol(online: Bool) -> String { online ? "video.fill" : "mappin.and.ellipse" }

    static let weekdayNames = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]
}

/// Status einer Buchung als Abzeichen: Gold = bestätigt, Grau = angefragt, gedämpftes Rot = abgesagt/abgelehnt.
struct GVBookingStatusBadge: View {
    let status: String

    static func label(_ status: String) -> String {
        switch status {
        case "confirmed": return "Bestätigt"
        case "cancelled": return "Abgesagt"
        case "declined": return "Abgelehnt"
        default: return "Angefragt"
        }
    }

    static func color(_ status: String) -> Color {
        switch status {
        case "confirmed": return GVStyle.gold
        case "cancelled", "declined": return Color(hex: 0xD9706B)
        default: return Color.white.opacity(0.7)
        }
    }

    var body: some View {
        GVBadge(text: Self.label(status), color: Self.color(status))
            .accessibilityLabel("Status: \(Self.label(status))")
    }
}

/// Ein runder Hinweis-Kasten für leere Zustände.
struct GVEmptyState: View {
    let text: String
    var symbol: String = "calendar"
    var detail: String?

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol)
                .foregroundStyle(GVStyle.accent)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(text)
                    .font(GVStyle.font(15, .semibold))
                    .foregroundStyle(GVStyle.text)
                if let detail {
                    Text(detail)
                        .font(GVStyle.font(14))
                        .foregroundStyle(GVStyle.muted)
                }
            }
            Spacer(minLength: 0)
        }
        .gvGlassCard()
        .accessibilityElement(children: .combine)
    }
}

/// Rote Fehlerzeile im Karten-Stil, wie in den anderen GoVital-Ansichten.
struct GVErrorCard: View {
    let text: String

    var body: some View {
        Label(text, systemImage: "exclamationmark.triangle.fill")
            .font(GVStyle.font(14, .medium))
            .foregroundStyle(Color(hex: 0xE58A85))
            .gvGlassCard(cornerRadius: 16, padding: 14)
    }
}
