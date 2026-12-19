import SwiftUI

/// Ein zusammenhängender Zeitraum gesperrter Tage (YYYY-MM-DD in der Zeitzone der Buchung).
struct GVAbsenceRange: Identifiable, Hashable {
    let first: String
    let last: String
    let label: String
    var id: String { first }

    /// Alle Tage von from bis to (einschließlich).
    static func days(from: String, to: String, zone: TimeZone) -> [String] {
        let calendar = GVBookingFormat.calendar(zone)
        guard var date = GVBookingFormat.date(fromDay: from, hour: 12, in: zone), from <= to else { return [] }
        var result: [String] = []
        while result.count < 400 {
            let key = GVBookingFormat.dayString(date, in: zone)
            if key > to { break }
            result.append(key)
            guard let next = calendar.date(byAdding: .day, value: 1, to: date) else { break }
            date = next
        }
        return result
    }

    /// Fasst sortierte Tage zu Zeiträumen zusammen (Tag für Tag lückenlos).
    static func group(_ sortedDays: [String], zone: TimeZone) -> [GVAbsenceRange] {
        let calendar = GVBookingFormat.calendar(zone)
        var ranges: [GVAbsenceRange] = []
        var start: String?
        var previous: String?
        func close() {
            if let start, let previous {
                ranges.append(GVAbsenceRange(first: start, last: previous, label: label(from: start, to: previous, zone: zone)))
            }
        }
        for day in sortedDays {
            if let prev = previous, let date = GVBookingFormat.date(fromDay: prev, hour: 12, in: zone),
               let next = calendar.date(byAdding: .day, value: 1, to: date),
               GVBookingFormat.dayString(next, in: zone) == day {
                previous = day
            } else {
                close()
                start = day
                previous = day
            }
        }
        close()
        return ranges
    }

    /// „22. Dez – 6. Jan“ bzw. „22. Dez“.
    static func label(from: String, to: String, zone: TimeZone) -> String {
        func short(_ day: String) -> String {
            guard let date = GVBookingFormat.date(fromDay: day, hour: 12, in: zone) else { return day }
            let style = Date.FormatStyle(locale: GVBookingFormat.locale, calendar: GVBookingFormat.calendar(zone), timeZone: zone)
            let month = date.formatted(style.month(.abbreviated)).replacingOccurrences(of: ".", with: "")
            let number = GVBookingFormat.calendar(zone).component(.day, from: date)
            let year = GVBookingFormat.calendar(zone).component(.year, from: date)
            let thisYear = GVBookingFormat.calendar(zone).component(.year, from: .now)
            return year == thisYear ? "\(number). \(month)" : "\(number). \(month) \(year)"
        }
        return from == to ? short(from) : "\(short(from)) – \(short(to))"
    }

    /// Offene Buchungen, die in den Zeitraum fallen.
    static func bookingCount(_ bookings: [GVBooking], from: String, to: String, zone: TimeZone) -> Int {
        bookings.filter { booking in
            guard booking.isOpen, let start = booking.startDate else { return false }
            let day = GVBookingFormat.dayString(start, in: zone)
            return day >= from && day <= to
        }.count
    }
}

/// Blatt „Abwesenheit eintragen“: Von/Bis und „Zeitraum sperren“, mit Hinweis auf bestehende Termine.
struct GVAbsenceSheet: View {
    @Environment(\.dismiss) private var dismiss

    let zone: TimeZone
    let bookings: [GVBooking]
    /// Schon gesperrte Tage (für die Obergrenze von 366).
    let alreadyBlocked: Int
    let onAdd: (String, String) -> Void

    @State private var from = Date.now
    @State private var to = Date.now

    private var today: Date { GVBookingFormat.calendar(zone).startOfDay(for: .now) }
    private var fromKey: String { GVBookingFormat.dayString(from, in: zone) }
    private var toKey: String { GVBookingFormat.dayString(max(from, to), in: zone) }
    private var dayCount: Int { GVAbsenceRange.days(from: fromKey, to: toKey, zone: zone).count }
    private var bookingCount: Int { GVAbsenceRange.bookingCount(bookings, from: fromKey, to: toKey, zone: zone) }
    private var tooMany: Bool { alreadyBlocked + dayCount > GVBookingAdminEditor.maxBlockedDays }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(spacing: 4) {
                        DatePicker("Von", selection: $from, in: today..., displayedComponents: .date)
                        Divider().overlay(GVStyle.hairline)
                        DatePicker("Bis", selection: $to, in: from..., displayedComponents: .date)
                    }
                    .font(GVStyle.font(16, .medium))
                    .foregroundStyle(GVStyle.text)
                    .environment(\.timeZone, zone)
                    .environment(\.calendar, GVBookingFormat.calendar(zone))
                    .environment(\.locale, GVBookingFormat.locale)
                    .tint(GVStyle.accent)
                    .gvGlassCard(cornerRadius: 20)

                    if bookingCount > 0 {
                        Label(bookingCount == 1
                              ? "In diesem Zeitraum hast du 1 Termin. Der bleibt bestehen – sag ihn bei Bedarf einzeln ab."
                              : "In diesem Zeitraum hast du \(bookingCount) Termine. Die bleiben bestehen – sag sie bei Bedarf einzeln ab.",
                              systemImage: "info.circle")
                            .font(GVStyle.font(14, .medium))
                            .foregroundStyle(GVStyle.accentLight)
                            .gvGlassCard(cornerRadius: 16, padding: 14)
                    }
                    if tooMany {
                        GVErrorCard(text: "Du kannst höchstens \(GVBookingAdminEditor.maxBlockedDays) Tage sperren.")
                    }

                    Button("Zeitraum sperren") {
                        onAdd(fromKey, toKey)
                        dismiss()
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(tooMany)

                    Text("Übernommen wird mit „Speichern“.")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                }
                .padding(18)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .background(GVBackground())
            .navigationTitle("Abwesenheit eintragen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
            .onChange(of: from) { _, value in
                if to < value { to = value }
            }
        }
        .tint(GVStyle.accent)
    }
}
