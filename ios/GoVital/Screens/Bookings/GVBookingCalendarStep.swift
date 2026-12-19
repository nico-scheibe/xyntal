import SwiftUI

/// Schritt B und C: Monatskalender mit freien Tagen, darunter die Uhrzeiten des gewählten Tags auf demselben Screen.
/// Tage kommen in der Zeitzone des Gastgebers; die Uhrzeiten zeigt die App in der Gerätezone (umschaltbar).
/// Kennt der Server GET …/booking/days nicht, fragt die App die Zeiten des Monats über …/booking/slots ab.
/// Beim Verschieben (current gesetzt) ist der bisherige Tag markiert und die bisherige Uhrzeit ausgegraut.
struct GVBookingCalendarStep: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    let type: GVBookingType
    /// Zeitzone des Gastgebers.
    let hostZone: TimeZone
    let hostFirstName: String?
    @Binding var notice: String?
    let reloadToken: Int
    /// Beim Verschieben: der bisherige Termin.
    var current: GVBooking? = nil
    /// Hinweisbalken oben, z. B. „Bisher: …“.
    var banner: String? = nil
    var title = "Zeit wählen"
    /// Gewählter Slot und die Zone, in der die Zeiten gezeigt wurden.
    let onPick: (GVBookingSlot, TimeZone) -> Void

    /// Wie weit der Kalender höchstens nach vorn blättert (Horizont ist serverseitig höchstens 90 Tage).
    static let maxMonthsAhead = 6

    @State private var month: Date?
    @State private var availability: [String: Bool] = [:]
    @State private var slots: [String: [GVBookingSlot]] = [:]
    @State private var selectedDay: String?
    @State private var loadingMonth = true
    @State private var loadingDay = false
    @State private var errorText: String?
    @State private var nothingFree = false
    @State private var useHostZone = false
    @State private var generation = 0

    private var calendar: Calendar { GVBookingFormat.calendar(hostZone) }
    private var deviceZone: TimeZone { .current }
    private var zonesDiffer: Bool { !GVBookingFormat.sameClock(deviceZone, hostZone) }
    private var displayZone: TimeZone { zonesDiffer && !useHostZone ? deviceZone : hostZone }
    private var todayKey: String { GVBookingFormat.dayString(.now, in: hostZone) }

    private var currentMonthStart: Date {
        calendar.dateInterval(of: .month, for: .now)?.start ?? calendar.startOfDay(for: .now)
    }

    private var shownMonth: Date { month ?? currentMonthStart }

    /// Der gezeigte Monat lädt noch und hat keine Daten: Skelett statt leerer Tage.
    private var monthLoading: Bool {
        let key = GVBookingFormat.monthString(shownMonth, in: hostZone)
        return loadingMonth && !availability.keys.contains { $0.hasPrefix(key) }
    }

    private var currentDayKey: String? {
        current?.startDate.map { GVBookingFormat.dayString($0, in: hostZone) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let banner {
                    Label(banner, systemImage: "clock.arrow.circlepath")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(GVStyle.accentLight)
                        .gvGlassCard(cornerRadius: 16, padding: 14)
                } else {
                    GVBookingTypeCard(type: type)
                }
                if let notice {
                    Label(notice, systemImage: "arrow.triangle.2.circlepath")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(GVStyle.accentLight)
                        .gvGlassCard(cornerRadius: 16, padding: 14)
                }
                if let errorText {
                    GVErrorCard(text: errorText)
                    Button("Nochmal versuchen") { Task { await reload() } }
                        .buttonStyle(GVGlassButtonStyle())
                }
                if nothingFree && !loadingMonth {
                    GVEmptyState(text: "Gerade ist alles ausgebucht. Neue Zeiten kommen laufend dazu.",
                                 symbol: "calendar.badge.clock")
                } else if errorText == nil || !availability.isEmpty {
                    monthCard
                    timesSection
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await reload() }
        .task(id: reloadToken) { await reload() }
    }

    // MARK: Monat

    private var monthCard: some View {
        VStack(spacing: 12) {
            HStack {
                Button {
                    step(-1)
                } label: {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 16, weight: .semibold))
                        .frame(width: 44, height: 44)
                }
                .disabled(shownMonth <= currentMonthStart || loadingMonth)
                .accessibilityLabel("Vorheriger Monat")
                Spacer()
                Text(GVBookingFormat.monthTitle(shownMonth, in: hostZone))
                    .font(GVStyle.font(17, .bold, relativeTo: .headline))
                    .foregroundStyle(GVStyle.text)
                    .accessibilityAddTraits(.isHeader)
                Spacer()
                Button {
                    step(1)
                } label: {
                    Image(systemName: "chevron.right")
                        .font(.system(size: 16, weight: .semibold))
                        .frame(width: 44, height: 44)
                }
                .disabled(!canGoForward || loadingMonth)
                .accessibilityLabel("Nächster Monat")
            }
            .foregroundStyle(GVStyle.accent)

            let columns = Array(repeating: GridItem(.flexible(), spacing: 6), count: 7)
            LazyVGrid(columns: columns, spacing: 6) {
                ForEach(Array(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].enumerated()), id: \.offset) { _, name in
                    Text(name)
                        .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                        .foregroundStyle(GVStyle.muted)
                        .frame(maxWidth: .infinity)
                        .accessibilityHidden(true)
                }
                ForEach(Array(gridCells.enumerated()), id: \.offset) { _, cell in
                    if let cell {
                        if monthLoading {
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .fill(Color.white.opacity(0.05))
                                .frame(minHeight: 44)
                                .accessibilityHidden(true)
                        } else {
                            dayCell(cell)
                        }
                    } else {
                        Color.clear.frame(minHeight: 44).accessibilityHidden(true)
                    }
                }
            }
            if monthLoading {
                Text("Freie Zeiten werden geladen …")
                    .font(GVStyle.font(14))
                    .foregroundStyle(GVStyle.muted)
                    .frame(maxWidth: .infinity)
            }
        }
        .gvGlassCard(cornerRadius: 20, padding: 12)
    }

    private var canGoForward: Bool {
        guard let limit = calendar.date(byAdding: .month, value: Self.maxMonthsAhead, to: currentMonthStart) else { return false }
        return shownMonth < limit
    }

    /// Tage des Monats mit Lücken vor dem ersten Tag (Woche beginnt Montag).
    private var gridCells: [Date?] {
        guard let interval = calendar.dateInterval(of: .month, for: shownMonth),
              let count = calendar.range(of: .day, in: .month, for: shownMonth)?.count else { return [] }
        let weekday = calendar.component(.weekday, from: interval.start)
        let leading = (weekday - 2 + 7) % 7
        let days: [Date?] = (0..<count).map { calendar.date(byAdding: .day, value: $0, to: interval.start) }
        return Array(repeating: nil, count: leading) + days
    }

    private func dayCell(_ date: Date) -> some View {
        let key = GVBookingFormat.dayString(date, in: hostZone)
        let available = availability[key] == true && key >= todayKey
        let selected = key == selectedDay
        let today = key == todayKey
        let isCurrent = key == currentDayKey
        let number = calendar.component(.day, from: date)
        return Button {
            select(key)
        } label: {
            VStack(spacing: 3) {
                Text("\(number)")
                    .font(GVStyle.font(16, available ? .bold : .regular, relativeTo: .body))
                    .monospacedDigit()
                Circle()
                    .fill(available ? (selected ? GVStyle.onAccent : GVStyle.accent) : Color.clear)
                    .frame(width: 4, height: 4)
            }
            .foregroundStyle(selected ? GVStyle.onAccent : (available ? GVStyle.text : GVStyle.muted.opacity(0.5)))
            .frame(maxWidth: .infinity, minHeight: 44)
            .background {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(selected ? AnyShapeStyle(GVStyle.accentGradient)
                          : AnyShapeStyle(available ? GVStyle.card : Color.clear))
            }
            .overlay {
                if isCurrent && !selected {
                    // Bisheriger Termin: gestrichelter Gold-Rahmen.
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(GVStyle.accent, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
                } else if available && !selected {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(GVStyle.accent.opacity(0.35), lineWidth: 1)
                } else if today && !selected {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(GVStyle.text.opacity(0.35), lineWidth: 1)
                }
            }
            .overlay {
                if today && !selected && available {
                    RoundedRectangle(cornerRadius: 9, style: .continuous)
                        .strokeBorder(GVStyle.text.opacity(0.45), lineWidth: 1)
                        .padding(3)
                }
            }
        }
        .buttonStyle(.plain)
        .disabled(!available && !isCurrent)
        .accessibilityLabel(GVBookingFormat.longDay(date, in: hostZone))
        .accessibilityValue([available ? "Freie Zeiten" : "Nichts frei", today ? "Heute" : nil,
                             isCurrent ? "Dein aktueller Termin" : nil].compactMap { $0 }.joined(separator: ", "))
        .accessibilityAddTraits(selected ? [.isSelected] : [])
    }

    // MARK: Uhrzeiten

    @ViewBuilder
    private var timesSection: some View {
        let monthHasFree = availability.contains { $0.key.hasPrefix(GVBookingFormat.monthString(shownMonth, in: hostZone)) && $0.value }
        if !loadingMonth && !monthHasFree && selectedDay == nil {
            GVEmptyState(text: "Diesen Monat ist alles belegt. Schau in den nächsten Monat – oder später nochmal rein.",
                         symbol: "calendar.badge.clock")
        } else if let selectedDay {
            VStack(alignment: .leading, spacing: 10) {
                GVFieldLabel(text: GVBookingFormat.longDay(GVBookingFormat.date(fromDay: selectedDay, hour: 12, in: hostZone),
                                                           in: hostZone),
                             symbol: "clock")
                zoneRow
                let rows = timeRows(for: selectedDay)
                if loadingDay && slots[selectedDay] == nil {
                    ProgressView()
                        .tint(GVStyle.accent)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 18)
                } else if rows.isEmpty {
                    Text("An diesem Tag ist nichts mehr frei.")
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.muted)
                } else {
                    LazyVStack(spacing: 8) {
                        ForEach(rows, id: \.slot.start) { row in
                            timeButton(row.slot, isCurrent: row.isCurrent)
                        }
                    }
                }
            }
        }
    }

    /// „Zeiten in: Berlin (MEZ)“ und – wenn die Gerätezone abweicht – der Umschalter.
    private var zoneRow: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("Zeiten in: \(GVBookingFormat.zoneLabel(displayZone))", systemImage: "globe")
                .font(GVStyle.font(13, .medium, relativeTo: .footnote))
                .foregroundStyle(GVStyle.muted)
            if zonesDiffer {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        GVChip(title: "Meine Zeit (\(GVBookingFormat.zoneCity(deviceZone)))", selected: !useHostZone) {
                            useHostZone = false
                        }
                        GVChip(title: "\(hostZoneOwner) (\(GVBookingFormat.zoneCity(hostZone)))", selected: useHostZone) {
                            useHostZone = true
                        }
                    }
                }
            }
        }
    }

    private var hostZoneOwner: String {
        guard let name = hostFirstName, !name.isEmpty else { return "Zeit des Gastgebers" }
        return name.hasSuffix("s") || name.hasSuffix("x") || name.hasSuffix("z") ? "\(name)’ Zeit" : "\(name)s Zeit"
    }

    private func timeRows(for day: String) -> [(slot: GVBookingSlot, isCurrent: Bool)] {
        var rows = (slots[day] ?? []).map { (slot: $0, isCurrent: false) }
        if let current, currentDayKey == day {
            if let index = rows.firstIndex(where: { $0.slot.startDate == current.startDate }) {
                rows[index].isCurrent = true
            } else {
                rows.append((GVBookingSlot(start: current.start, end: current.end), true))
            }
        }
        return rows.sorted { ($0.slot.startDate ?? .distantPast) < ($1.slot.startDate ?? .distantPast) }
    }

    private func timeButton(_ slot: GVBookingSlot, isCurrent: Bool) -> some View {
        let time = GVBookingFormat.time(slot.startDate, in: displayZone)
        // Fällt die Zeit in der Anzeigezone auf einen anderen Tag, steht der Tag dabei.
        let otherDay: String? = {
            guard let start = slot.startDate, let selectedDay,
                  GVBookingFormat.dayString(start, in: displayZone) != selectedDay else { return nil }
            return GVBookingFormat.shortDay(start, in: displayZone)
        }()
        return Button {
            onPick(slot, displayZone)
        } label: {
            HStack(spacing: 8) {
                Text(time)
                    .font(GVStyle.font(17, .semibold, relativeTo: .body))
                    .monospacedDigit()
                if let otherDay {
                    Text(otherDay)
                        .font(GVStyle.font(13, relativeTo: .footnote))
                        .foregroundStyle(GVStyle.muted)
                }
                if isCurrent {
                    Text("dein aktueller Termin")
                        .font(GVStyle.font(13, relativeTo: .footnote))
                }
            }
            .foregroundStyle(isCurrent ? GVStyle.muted : GVStyle.text)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Color.white.opacity(isCurrent ? 0.03 : 0.07), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(isCurrent ? GVStyle.hairline : GVStyle.accent.opacity(0.35), lineWidth: 1))
        }
        .buttonStyle(.plain)
        .disabled(isCurrent)
        .accessibilityLabel("\(time) Uhr\(isCurrent ? ", dein aktueller Termin" : "")")
        .accessibilityHint(isCurrent ? "" : "Termin zu dieser Uhrzeit wählen")
    }

    // MARK: Laden

    private func select(_ day: String) {
        selectedDay = day
        Task { await loadDay(day) }
    }

    private func step(_ delta: Int) {
        guard let next = calendar.date(byAdding: .month, value: delta, to: shownMonth) else { return }
        month = next
        selectedDay = nil
        Task { await loadMonth(next, autoAdvance: false) }
    }

    private func reload() async {
        availability = [:]
        slots = [:]
        nothingFree = false
        await loadMonth(month ?? currentMonthStart, autoAdvance: month == nil)
    }

    private func loadMonth(_ start: Date, autoAdvance: Bool) async {
        generation += 1
        let current = generation
        loadingMonth = true
        errorText = nil
        do {
            var target = start
            var result = try await monthAvailability(start)
            if autoAdvance && !result.free.values.contains(true) {
                var found = false
                var probe = start
                for _ in 0..<3 {
                    guard let next = calendar.date(byAdding: .month, value: 1, to: probe) else { break }
                    probe = next
                    let candidate = try await monthAvailability(next)
                    if candidate.free.values.contains(true) {
                        target = next
                        result = candidate
                        found = true
                        break
                    }
                }
                guard current == generation else { return }
                nothingFree = !found
            }
            guard current == generation else { return }
            month = target
            availability.merge(result.free) { _, new in new }
            slots.merge(result.slots) { _, new in new }
            loadingMonth = false
            let prefix = GVBookingFormat.monthString(target, in: hostZone)
            if let selectedDay, selectedDay.hasPrefix(prefix), availability[selectedDay] == true || selectedDay == currentDayKey {
                // Auswahl bleibt.
            } else {
                selectedDay = availability.filter { $0.value && $0.key.hasPrefix(prefix) && $0.key >= todayKey }.keys.min()
            }
            if let selectedDay { await loadDay(selectedDay) }
        } catch is CancellationError {
            return
        } catch {
            guard current == generation else { return }
            loadingMonth = false
            errorText = Self.loadErrorText(error)
        }
    }

    /// Freie Tage des Monats. Mit neuem Server über /days, sonst über /slots in Blöcken zu 14 Tagen (dann gleich mit Zeiten).
    private func monthAvailability(_ start: Date) async throws -> (free: [String: Bool], slots: [String: [GVBookingSlot]]) {
        let key = GVBookingFormat.monthString(start, in: hostZone)
        let typeId = type.id
        let days = try await session.withAccess { token in
            try await session.api.goVitalBookingDays(communityId: communityId, typeId: typeId, month: key, token: token)
        }
        if let days {
            var free: [String: Bool] = [:]
            for day in days.days where day.date.hasPrefix(key) { free[day.date] = day.available }
            return (free, [:])
        }
        guard let interval = calendar.dateInterval(of: .month, for: start) else { return ([:], [:]) }
        var from = max(interval.start, calendar.startOfDay(for: .now))
        var free: [String: Bool] = [:]
        var cache: [String: [GVBookingSlot]] = [:]
        var requests = 0
        while from < interval.end && requests < 3 {
            requests += 1
            let remaining = calendar.dateComponents([.day], from: from, to: interval.end).day ?? 1
            let count = min(14, max(remaining, 1))
            let fromKey = GVBookingFormat.dayString(from, in: hostZone)
            let result = try await session.withAccess { token in
                try await session.api.goVitalBookingSlots(communityId: communityId, typeId: typeId, from: fromKey,
                                                          days: count, token: token)
            }
            for day in result where day.date.hasPrefix(key) {
                free[day.date] = !day.slots.isEmpty
                cache[day.date] = day.slots
            }
            guard let next = calendar.date(byAdding: .day, value: count, to: from) else { break }
            from = next
        }
        return (free, cache)
    }

    private func loadDay(_ day: String) async {
        guard slots[day] == nil else { return }
        loadingDay = true
        defer { loadingDay = false }
        let typeId = type.id
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalBookingSlots(communityId: communityId, typeId: typeId, from: day, days: 1, token: token)
            }
            let list = result.first { $0.date == day }?.slots ?? []
            slots[day] = list
            if day != currentDayKey || !list.isEmpty { availability[day] = !list.isEmpty }
        } catch is CancellationError {
            return
        } catch {
            errorText = Self.loadErrorText(error)
        }
    }

    static func loadErrorText(_ error: Error) -> String {
        if case AppError.network = error { return APIClient.goVitalOfflineText }
        return AppError.displayText(for: error)
    }
}
