import SwiftUI

/// Ablauf „Termin buchen“ als Blatt: Terminart → Tag und Uhrzeit → Notiz und Zusammenfassung → Erfolg.
/// Bei nur einer Terminart beginnt er direkt bei der Uhrzeit.
struct GoVitalBookingFlowView: View {
    @Environment(\.dismiss) private var dismiss

    let communityId: String
    let info: GVBookingInfo
    /// Nach erfolgreicher Buchung. nil, wenn die Antwort keine lesbare Buchung enthielt (dann „Meine Termine“ neu laden).
    var onBooked: (GVBooking?) -> Void = { _ in }

    enum Step: Hashable {
        case time(GVBookingType)
        case confirm(GVBookingType, GVBookingSlot)
        /// nil: gebucht, aber die Antwort war nicht lesbar. Dann ohne Detailkarte.
        case done(GVBooking?)
    }

    @State private var path: [Step] = []
    /// Hinweis oben auf der Zeit-Auswahl (z. B. nach 409 SLOT_UNAVAILABLE).
    @State private var slotNotice: String?
    /// Erhöht sich, wenn die Zeiten neu geladen werden müssen.
    @State private var reloadToken = 0

    private var zone: TimeZone { GVBookingFormat.timeZone(info.timeZone) }
    private var hostName: String { info.host?.firstName ?? "uns" }

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                if info.types.count == 1, let only = info.types.first {
                    timeStep(only)
                } else {
                    GVBookingTypeStep(types: info.types, hostName: hostName) { type in
                        path.append(.time(type))
                    }
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
            .navigationDestination(for: Step.self) { step in
                switch step {
                case .time(let type):
                    timeStep(type)
                case .confirm(let type, let slot):
                    GVBookingConfirmStep(communityId: communityId, type: type, slot: slot, host: info.host,
                                         autoConfirm: info.autoConfirm, cancelHours: info.cancelHours, zone: zone) { result in
                        switch result {
                        case .booked(let booking):
                            onBooked(booking)
                            path.append(.done(booking))
                        case .slotTaken(let text):
                            slotNotice = text
                            reloadToken += 1
                            if !path.isEmpty { path.removeLast() }
                        }
                    }
                case .done(let booking):
                    GVBookingSuccessStep(booking: booking, hostName: info.host?.firstName, zone: zone) { dismiss() }
                }
            }
        }
        .tint(GVStyle.accent)
    }

    private func timeStep(_ type: GVBookingType) -> some View {
        GVBookingTimeStep(communityId: communityId, type: type, zone: zone, notice: $slotNotice, reloadToken: reloadToken) { slot in
            slotNotice = nil
            path.append(.confirm(type, slot))
        }
    }
}

// MARK: - Schritt 1: Terminart

struct GVBookingTypeStep: View {
    let types: [GVBookingType]
    let hostName: String
    let onSelect: (GVBookingType) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Worüber möchtest du mit \(hostName) sprechen?")
                    .font(GVStyle.font(22, .bold, relativeTo: .title2))
                    .foregroundStyle(GVStyle.text)
                Text("Wähl die Terminart, die zu dir passt.")
                    .font(GVStyle.font(15))
                    .foregroundStyle(GVStyle.muted)
                    .padding(.bottom, 4)
                ForEach(types) { type in
                    Button { onSelect(type) } label: {
                        GVBookingTypeCard(type: type, chevron: true)
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint("Weiter zur Zeitauswahl")
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle("Termin buchen")
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Karte einer Terminart: Titel, Beschreibung, Dauer, Online/Vor Ort und Preis als Hinweis.
struct GVBookingTypeCard: View {
    let type: GVBookingType
    var chevron = false

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 8) {
                Text(type.title)
                    .font(GVStyle.font(17, .bold, relativeTo: .headline))
                    .foregroundStyle(GVStyle.text)
                    .multilineTextAlignment(.leading)
                if !type.description.isEmpty {
                    Text(type.description)
                        .font(GVStyle.font(14))
                        .foregroundStyle(GVStyle.muted)
                        .multilineTextAlignment(.leading)
                        .lineLimit(4)
                }
                GVBookingMetaRow(durationMin: type.durationMin, online: type.isOnline, location: type.location)
                if let cents = type.priceCents {
                    GVPriceHint(cents: cents, currency: type.currency)
                }
            }
            Spacer(minLength: 0)
            if chevron {
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(GVStyle.muted)
                    .padding(.top, 4)
                    .accessibilityHidden(true)
            }
        }
        .gvGlassCard(cornerRadius: 20)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

struct GVBookingMetaRow: View {
    let durationMin: Int
    let online: Bool
    var location: String?

    var body: some View {
        HStack(spacing: 14) {
            Label(GVBookingFormat.duration(durationMin), systemImage: "clock")
            Label(online ? "Online" : (location ?? "Vor Ort"), systemImage: GVBookingFormat.modeSymbol(online: online))
                .lineLimit(1)
        }
        .font(GVStyle.font(13, .medium, relativeTo: .footnote))
        .foregroundStyle(GVStyle.muted)
    }
}

/// „Preis: 49 €, Bezahlung folgt“ – nur ein Hinweis, bezahlt wird noch nicht in der App.
struct GVPriceHint: View {
    let cents: Int
    var currency = "EUR"

    var body: some View {
        Label("Preis: \(GVBookingFormat.price(cents, currency: currency)), Bezahlung folgt", systemImage: "eurosign.circle")
            .font(GVStyle.font(13, .semibold, relativeTo: .footnote))
            .foregroundStyle(GVStyle.accent)
    }
}

// MARK: - Schritt 2: Tag und Uhrzeit

struct GVBookingTimeStep: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    let type: GVBookingType
    let zone: TimeZone
    @Binding var notice: String?
    let reloadToken: Int
    let onPick: (GVBookingSlot) -> Void

    static let dayCount = 14

    @State private var days: [GVBookingDay] = []
    @State private var selectedDay: String?
    @State private var loading = true
    @State private var errorText: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                GVBookingTypeCard(type: type)
                if let notice {
                    Label(notice, systemImage: "arrow.triangle.2.circlepath")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(GVStyle.accentLight)
                        .gvGlassCard(cornerRadius: 16, padding: 14)
                }
                if let errorText {
                    GVErrorCard(text: errorText)
                    Button("Nochmal versuchen") { Task { await load() } }
                        .buttonStyle(GVGlassButtonStyle())
                }
                GVSlotPicker(days: days, zone: zone, loading: loading, selectedDay: $selectedDay, onPick: onPick)
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle("Zeit wählen")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: reloadToken) { await load() }
    }

    private func load() async {
        loading = true
        defer { loading = false }
        let from = GVBookingFormat.dayString(.now, in: zone)
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalBookingSlots(communityId: communityId, typeId: type.id, from: from,
                                                          days: Self.dayCount, token: token)
            }
            days = result
            errorText = nil
            // Gewählter Tag ohne freie Zeit mehr: zum ersten Tag mit Zeiten springen.
            if let selectedDay, result.first(where: { $0.date == selectedDay })?.slots.isEmpty == false { return }
            selectedDay = result.first { !$0.slots.isEmpty }?.date
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Tagesleiste (14 Tage, Tage ohne freie Zeit ausgegraut) und darunter das Raster der freien Uhrzeiten.
struct GVSlotPicker: View {
    let days: [GVBookingDay]
    let zone: TimeZone
    var loading = false
    @Binding var selectedDay: String?
    let onPick: (GVBookingSlot) -> Void

    @Environment(\.dynamicTypeSize) private var typeSize

    /// Die nächsten 14 Tage ab heute, ergänzt um die Zeiten vom Server.
    private var strip: [(day: String, date: Date, slots: [GVBookingSlot])] {
        let calendar = GVBookingFormat.calendar(zone)
        let today = calendar.startOfDay(for: .now)
        let byDay = Dictionary(days.map { ($0.date, $0.slots) }, uniquingKeysWith: { a, _ in a })
        return (0..<GVBookingTimeStep.dayCount).compactMap { offset in
            guard let date = calendar.date(byAdding: .day, value: offset, to: today) else { return nil }
            let key = GVBookingFormat.dayString(date, in: zone)
            return (key, date, byDay[key] ?? [])
        }
    }

    private var selectedSlots: [GVBookingSlot] {
        guard let selectedDay else { return [] }
        return days.first { $0.date == selectedDay }?.slots ?? []
    }

    private var hasAnySlot: Bool { days.contains { !$0.slots.isEmpty } }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            GVFieldLabel(text: "Tag", symbol: "calendar")
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(strip, id: \.day) { item in
                            dayButton(item.day, date: item.date, available: !item.slots.isEmpty)
                                .id(item.day)
                        }
                    }
                    .padding(.vertical, 2)
                }
                .onChange(of: selectedDay) { _, day in
                    if let day { withAnimation { proxy.scrollTo(day, anchor: .center) } }
                }
            }

            if loading && days.isEmpty {
                ProgressView("Freie Zeiten werden geladen …")
                    .tint(GVStyle.accent)
                    .font(GVStyle.font(14))
                    .foregroundStyle(GVStyle.muted)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 24)
            } else if !hasAnySlot {
                GVEmptyState(text: "In den nächsten zwei Wochen ist alles belegt.",
                             symbol: "calendar.badge.clock",
                             detail: "Schau in ein paar Tagen wieder rein – neue Zeiten kommen laufend dazu.")
            } else if let selectedDay {
                GVFieldLabel(text: GVBookingFormat.longDay(GVBookingFormat.date(fromDay: selectedDay, hour: 12, in: zone), in: zone),
                             symbol: "clock")
                if selectedSlots.isEmpty {
                    Text("An diesem Tag ist nichts mehr frei.")
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.muted)
                } else {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: typeSize.isAccessibilitySize ? 130 : 84), spacing: 10)],
                              spacing: 10) {
                        ForEach(selectedSlots) { slot in
                            Button { onPick(slot) } label: {
                                Text(GVBookingFormat.time(slot.startDate, in: zone))
                                    .font(GVStyle.font(16, .semibold, relativeTo: .body))
                                    .monospacedDigit()
                                    .foregroundStyle(GVStyle.text)
                                    .frame(maxWidth: .infinity, minHeight: 46)
                                    .background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous)
                                        .strokeBorder(GVStyle.accent.opacity(0.35), lineWidth: 1))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("\(GVBookingFormat.time(slot.startDate, in: zone)) Uhr")
                            .accessibilityHint("Termin zu dieser Uhrzeit wählen")
                        }
                    }
                }
            }
        }
    }

    private func dayButton(_ day: String, date: Date, available: Bool) -> some View {
        let selected = day == selectedDay
        let weekday = date.formatted(Date.FormatStyle(locale: GVBookingFormat.locale, calendar: GVBookingFormat.calendar(zone),
                                                      timeZone: zone).weekday(.abbreviated))
        let number = date.formatted(Date.FormatStyle(locale: GVBookingFormat.locale, calendar: GVBookingFormat.calendar(zone),
                                                     timeZone: zone).day())
        return Button {
            selectedDay = day
        } label: {
            VStack(spacing: 4) {
                Text(weekday.replacingOccurrences(of: ".", with: ""))
                    .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                Text(number)
                    .font(GVStyle.font(19, .bold, relativeTo: .title3))
                    .monospacedDigit()
                Circle()
                    .fill(available ? (selected ? GVStyle.onAccent : GVStyle.accent) : Color.clear)
                    .frame(width: 5, height: 5)
            }
            .foregroundStyle(selected ? GVStyle.onAccent : (available ? GVStyle.text : GVStyle.muted.opacity(0.5)))
            .frame(minWidth: 52, minHeight: 72)
            .padding(.horizontal, 2)
            .background {
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(selected ? AnyShapeStyle(GVStyle.accentGradient) : AnyShapeStyle(Color.white.opacity(available ? 0.07 : 0.03)))
            }
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(selected ? Color.clear : GVStyle.hairline, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .disabled(!available)
        .accessibilityLabel(GVBookingFormat.longDay(date, in: zone))
        .accessibilityValue(available ? "Freie Zeiten" : "Nichts frei")
        .accessibilityAddTraits(selected ? [.isSelected] : [])
    }
}

// MARK: - Schritt 3: Notiz und Zusammenfassung

struct GVBookingConfirmStep: View {
    @Environment(SessionStore.self) private var session

    enum Result {
        case booked(GVBooking?)
        case slotTaken(String)
    }

    let communityId: String
    let type: GVBookingType
    let slot: GVBookingSlot
    let host: GVBookingPerson?
    let autoConfirm: Bool
    let cancelHours: Int
    let zone: TimeZone
    let onResult: (Result) -> Void

    static let noteLimit = 500

    @State private var note = ""
    @State private var sending = false
    @State private var errorText: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                GVBookingSummaryCard(type: type, start: slot.startDate, end: slot.endDate, host: host, zone: zone)

                VStack(alignment: .leading, spacing: 8) {
                    GVFieldLabel(text: "Notiz (optional)", symbol: "text.bubble")
                    TextField("Worum soll es gehen? So kann sich \(host?.firstName ?? "dein Gegenüber") vorbereiten.",
                              text: $note, axis: .vertical)
                        .lineLimit(3...8)
                        .gvField()
                        .onChange(of: note) { _, value in
                            if value.count > Self.noteLimit { note = String(value.prefix(Self.noteLimit)) }
                        }
                    Text("\(note.count)/\(Self.noteLimit)")
                        .font(GVStyle.font(12, relativeTo: .caption))
                        .foregroundStyle(GVStyle.muted)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                        .accessibilityLabel("\(note.count) von \(Self.noteLimit) Zeichen")
                }

                if let errorText { GVErrorCard(text: errorText) }

                Button {
                    Task { await book() }
                } label: {
                    if sending {
                        ProgressView().tint(GVStyle.onAccent)
                    } else {
                        Text(autoConfirm ? "Termin buchen" : "Termin anfragen")
                    }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(sending)

                Text(footnote)
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle("Zusammenfassung")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var footnote: String {
        let cancel = cancelHours > 0 ? "Absagen kannst du bis \(cancelHours) Std vorher unter „Meine Termine“." : "Absagen kannst du jederzeit unter „Meine Termine“."
        return autoConfirm ? cancel : "\(host?.firstName ?? "Der Gastgeber") bestätigt deine Anfrage, dann steht der Termin. \(cancel)"
    }

    private func book() async {
        sending = true
        defer { sending = false }
        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
        do {
            let booking = try await session.withAccess { token in
                try await session.api.goVitalCreateBooking(communityId: communityId, typeId: type.id, start: slot.start,
                                                           note: text.isEmpty ? nil : text, token: token)
            }
            errorText = nil
            // Keine Ersatz-Buchung erfinden: ohne lesbare Antwort zeigt der Erfolg nur einen Hinweis auf „Meine Termine“.
            onResult(.booked(booking))
        } catch is CancellationError {
            return
        } catch let error as AppError where error.isGoVitalSlotUnavailable {
            onResult(.slotTaken(AppError.displayText(for: error)))
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Zusammenfassung: Gastgeber, Terminart, Tag, Uhrzeit, Ort und Preis-Hinweis.
struct GVBookingSummaryCard: View {
    let type: GVBookingType
    let start: Date?
    let end: Date?
    let host: GVBookingPerson?
    let zone: TimeZone

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let host {
                HStack(spacing: 12) {
                    AvatarView(name: host.name, avatar: host.avatar, size: 44)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Termin mit")
                            .font(GVStyle.font(13))
                            .foregroundStyle(GVStyle.muted)
                        Text(host.name)
                            .font(GVStyle.font(17, .bold, relativeTo: .headline))
                            .foregroundStyle(GVStyle.text)
                    }
                }
                Divider().overlay(GVStyle.hairline)
            }
            summaryRow("sparkles", type.title)
            summaryRow("calendar", GVBookingFormat.longDay(start, in: zone))
            summaryRow("clock", "\(GVBookingFormat.time(start, in: zone))–\(GVBookingFormat.time(end, in: zone)) Uhr · \(GVBookingFormat.duration(type.durationMin))")
            summaryRow(GVBookingFormat.modeSymbol(online: type.isOnline),
                       type.isOnline ? "Online – den Link bekommst du vorher" : (type.location ?? "Vor Ort"))
            if let cents = type.priceCents {
                GVPriceHint(cents: cents, currency: type.currency)
            }
        }
        .gvGlassCard(cornerRadius: 22, padding: 18)
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(GVStyle.accent.opacity(0.3), lineWidth: 1))
        .accessibilityElement(children: .combine)
    }

    private func summaryRow(_ symbol: String, _ text: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Image(systemName: symbol)
                .foregroundStyle(GVStyle.accent)
                .frame(width: 20)
                .accessibilityHidden(true)
            Text(text)
                .font(GVStyle.font(15, .medium))
                .foregroundStyle(GVStyle.text)
        }
    }
}

// MARK: - Schritt 4: Erfolg

struct GVBookingSuccessStep: View {
    let booking: GVBooking?
    let hostName: String?
    let zone: TimeZone
    let onDone: () -> Void

    @State private var addsToCalendar = false

    private var pending: Bool { booking?.status != "confirmed" }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                Image(systemName: pending ? "paperplane.circle.fill" : "checkmark.circle.fill")
                    .font(.system(size: 64))
                    .foregroundStyle(GVStyle.accentGradient)
                    .padding(.top, 24)
                    .accessibilityHidden(true)
                Text(pending ? "Anfrage ist raus" : "Dein Termin steht")
                    .font(GVStyle.font(26, .bold, relativeTo: .title))
                    .foregroundStyle(GVStyle.text)
                    .multilineTextAlignment(.center)
                Text(booking == nil
                     ? "Deine Anfrage ist raus. Du findest sie unter „Meine Termine“."
                     : pending
                     ? "Dein Termin wartet auf Bestätigung. \(hostName.map { "\($0) meldet sich" } ?? "Du bekommst Bescheid"), sobald er feststeht."
                     : "Trag ihn dir am besten gleich in den Kalender ein.")
                    .font(GVStyle.font(16))
                    .foregroundStyle(GVStyle.muted)
                    .multilineTextAlignment(.center)

                if let booking {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text(booking.type.title)
                            .font(GVStyle.font(17, .bold, relativeTo: .headline))
                            .foregroundStyle(GVStyle.text)
                        Spacer()
                        GVBookingStatusBadge(status: booking.status)
                    }
                    Label(GVBookingFormat.range(booking.startDate, booking.endDate, in: zone), systemImage: "calendar")
                        .font(GVStyle.font(15, .medium))
                        .foregroundStyle(GVStyle.text)
                    GVBookingMetaRow(durationMin: booking.type.durationMin, online: booking.type.isOnline, location: booking.type.location)
                }
                .gvGlassCard()

                Button {
                    addsToCalendar = true
                } label: {
                    Label("Zum Kalender hinzufügen", systemImage: "calendar.badge.plus")
                }
                .buttonStyle(GVGlassButtonStyle())
                .disabled(booking.startDate == nil || booking.endDate == nil)
                }

                Button("Fertig", action: onDone)
                    .buttonStyle(GVPrimaryButtonStyle())
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationBarBackButtonHidden(true)
        .navigationTitle(pending ? "Angefragt" : "Gebucht")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $addsToCalendar) {
            if let booking, let sheet = GVAddToCalendarSheet(booking: booking, onDone: { addsToCalendar = false }) {
                sheet.ignoresSafeArea()
            }
        }
    }
}

// MARK: - Vorschau

enum GVBookingPreviewData {
    static let host = GVBookingPerson(id: "u1", name: "Eddy Krass")
    static let types = [
        GVBookingType(id: "t1", title: "Kennenlerngespräch", description: "15 Minuten, um zu schauen, ob wir zusammenpassen.",
                      durationMin: 15),
        GVBookingType(id: "t2", title: "Coaching-Session", description: "Wir gehen deine Ziele durch und machen einen Plan.",
                      durationMin: 60, mode: "onsite", location: "Studio Düsseldorf", priceCents: 4900)
    ]
    static let info = GVBookingInfo(enabled: true, host: host, types: types)

    static func iso(_ dayOffset: Int, _ hour: Int, _ minute: Int = 0) -> String {
        let calendar = GVBookingFormat.calendar()
        let day = calendar.date(byAdding: .day, value: dayOffset, to: calendar.startOfDay(for: .now)) ?? .now
        let date = calendar.date(bySettingHour: hour, minute: minute, second: 0, of: day) ?? day
        return ISO8601DateFormatter().string(from: date)
    }

    static var days: [GVBookingDay] {
        let calendar = GVBookingFormat.calendar()
        return (0..<10).compactMap { offset in
            guard let date = calendar.date(byAdding: .day, value: offset, to: .now) else { return nil }
            let slots = offset % 3 == 2 ? [] : [9, 10, 11, 14, 15, 16].map {
                GVBookingSlot(start: iso(offset, $0), end: iso(offset, $0, 30))
            }
            return GVBookingDay(date: GVBookingFormat.dayString(date), slots: slots)
        }
    }

    static let bookings: [GVBooking] = [
        GVBooking(id: "b1", communityName: "GoVital", type: .init(id: "t2", title: "Coaching-Session", durationMin: 60, mode: "onsite",
                                                               location: "Studio Düsseldorf"),
                  host: host, member: GVBookingPerson(id: "m1", name: "Lena Schuster"), start: iso(2, 10), end: iso(2, 11),
                  status: "confirmed", note: "Ich möchte über meinen Trainingsplan sprechen.", canCancel: true),
        GVBooking(id: "b2", communityName: "GoVital", type: .init(id: "t1", title: "Kennenlerngespräch", durationMin: 15, mode: "online"),
                  host: host, member: GVBookingPerson(id: "m2", name: "Tim Berger"), start: iso(4, 14), end: iso(4, 14, 15),
                  status: "pending", canCancel: true),
        GVBooking(id: "b3", communityName: "GoVital", type: .init(id: "t1", title: "Kennenlerngespräch", durationMin: 15, mode: "online"),
                  host: host, member: GVBookingPerson(id: "m3", name: "Sara Ilić"), start: iso(6, 9), end: iso(6, 9, 15),
                  status: "cancelled")
    ]
}

#Preview("Termin – Terminart") {
    NavigationStack {
        GVBookingTypeStep(types: GVBookingPreviewData.types, hostName: "Eddy") { _ in }
    }
    .preferredColorScheme(.dark)
}

#Preview("Termin – Zeit") {
    struct Demo: View {
        @State private var day: String? = GVBookingPreviewData.days.first?.date
        var body: some View {
            ScrollView {
                GVSlotPicker(days: GVBookingPreviewData.days, zone: GVBookingFormat.defaultTimeZone, selectedDay: $day) { _ in }
                    .padding(18)
            }
            .background(GVBackground())
        }
    }
    return Demo().preferredColorScheme(.dark)
}

#Preview("Termin – Zusammenfassung") {
    ScrollView {
        GVBookingSummaryCard(type: GVBookingPreviewData.types[1], start: ISODate.parse(GVBookingPreviewData.iso(2, 10)),
                             end: ISODate.parse(GVBookingPreviewData.iso(2, 11)), host: GVBookingPreviewData.host,
                             zone: GVBookingFormat.defaultTimeZone)
            .padding(18)
    }
    .background(GVBackground())
    .preferredColorScheme(.dark)
}

#Preview("Termin – Erfolg") {
    NavigationStack {
        GVBookingSuccessStep(booking: GVBookingPreviewData.bookings[1], hostName: "Eddy",
                             zone: GVBookingFormat.defaultTimeZone) {}
    }
    .preferredColorScheme(.dark)
}
