import SwiftUI

/// Ablauf „Termin buchen“ als Blatt: Terminart → Monatskalender mit Uhrzeiten → Formular → Bestätigung.
/// Bei nur einer Terminart beginnt er direkt beim Kalender.
struct GoVitalBookingFlowView: View {
    @Environment(\.dismiss) private var dismiss

    let communityId: String
    let info: GVBookingInfo
    /// Nach erfolgreicher Buchung (und nach Verschieben/Absagen in der Bestätigung). nil, wenn die Antwort keine
    /// lesbare Buchung enthielt (dann „Meine Termine“ neu laden).
    var onBooked: (GVBooking?) -> Void = { _ in }

    enum Step: Hashable {
        case time(GVBookingType)
        case form(GVBookingType, GVBookingSlot, TimeZone)
        /// nil: gebucht, aber die Antwort war nicht lesbar. Dann ohne Detailkarte.
        case done(GVBooking?, TimeZone)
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
                case .form(let type, let slot, let shownZone):
                    GVBookingFormStep(communityId: communityId, type: type, slot: slot, host: info.host,
                                      needsApproval: info.needsApproval(type), cancelHours: info.cancelHours,
                                      zone: shownZone) { result in
                        switch result {
                        case .booked(let booking):
                            onBooked(booking)
                            path.append(.done(booking, shownZone))
                        case .slotTaken(let text):
                            slotNotice = text
                            reloadToken += 1
                            if !path.isEmpty { path.removeLast() }
                        }
                    }
                case .done(let booking, let shownZone):
                    GVBookingSuccessStep(booking: booking, communityId: communityId, info: info, zone: shownZone,
                                         onChanged: { onBooked($0) }) { dismiss() }
                }
            }
        }
        .tint(GVStyle.accent)
    }

    private func timeStep(_ type: GVBookingType) -> some View {
        GVBookingCalendarStep(communityId: communityId, type: type, hostZone: zone, hostFirstName: info.host?.firstName,
                              notice: $slotNotice, reloadToken: reloadToken) { slot, shownZone in
            slotNotice = nil
            path.append(.form(type, slot, shownZone))
        }
    }
}

// MARK: - Schritt A: Terminart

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
                    // Kein Button um die Karte, damit „Mehr“ in der Karte eigenständig tippbar bleibt.
                    GVBookingTypeCard(type: type, chevron: true, expandable: true)
                        .onTapGesture { onSelect(type) }
                        .accessibilityAddTraits(.isButton)
                        .accessibilityHint("Weiter zur Zeitauswahl")
                        .accessibilityAction { onSelect(type) }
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
    /// Lange Beschreibungen nach 4 Zeilen kürzen, „Mehr“ klappt sie auf.
    var expandable = false

    @State private var expanded = false

    /// Grobe Schätzung, ob die Beschreibung länger als 4 Zeilen ist.
    private var isLong: Bool {
        type.description.count > 180 || type.description.filter { $0 == "\n" }.count >= 4
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 8) {
                Text(type.title)
                    .font(GVStyle.font(17, .bold, relativeTo: .headline))
                    .foregroundStyle(GVStyle.text)
                    .multilineTextAlignment(.leading)
                    .lineLimit(2)
                    .truncationMode(.tail)
                if !type.description.isEmpty {
                    Text(type.description)
                        .font(GVStyle.font(14))
                        .foregroundStyle(GVStyle.muted)
                        .multilineTextAlignment(.leading)
                        .lineLimit(expanded ? nil : 4)
                    if expandable && isLong {
                        Button(expanded ? "Weniger" : "Mehr") {
                            withAnimation(.easeOut(duration: 0.2)) { expanded.toggle() }
                        }
                        .font(GVStyle.font(13, .semibold, relativeTo: .footnote))
                        .foregroundStyle(GVStyle.accent)
                        .buttonStyle(.plain)
                    }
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

// MARK: - Schritt D: Formular

struct GVBookingFormStep: View {
    @Environment(SessionStore.self) private var session

    enum Result {
        case booked(GVBooking?)
        case slotTaken(String)
    }

    let communityId: String
    let type: GVBookingType
    let slot: GVBookingSlot
    let host: GVBookingPerson?
    let needsApproval: Bool
    let cancelHours: Int
    let zone: TimeZone
    let onResult: (Result) -> Void

    static let noteLimit = 500
    static let phoneField = "phone"

    @State private var me: CurrentUser?
    @State private var phone = ""
    @State private var answers: [String: String] = [:]
    @State private var note = ""
    @State private var fieldErrors: [String: String] = [:]
    @State private var sending = false
    @State private var errorText: String?

    /// Ältere Server kennen keine Fragen: dann bleibt die freie Notiz wie bisher.
    private var legacy: Bool { !type.hasCalendlyFields }
    private var hostFirst: String { host?.firstName ?? "Der Gastgeber" }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    GVBookingSummaryCard(type: type, start: slot.startDate, end: slot.endDate, host: host, zone: zone)

                    lockedField("Name", value: me?.displayName)
                    lockedField("E-Mail", value: me.flatMap { $0.email.isEmpty ? nil : $0.email })

                    if type.askPhone != "off" {
                        fieldBlock(id: Self.phoneField, title: "Telefon", required: type.askPhone == "required") {
                            TextField("+49 …", text: $phone)
                                .keyboardType(.phonePad)
                                .textContentType(.telephoneNumber)
                                .gvField()
                                .onChange(of: phone) { _, value in
                                    if value.count > 20 { phone = String(value.prefix(20)) }
                                    fieldErrors[Self.phoneField] = nil
                                }
                        }
                    }

                    ForEach(type.questions) { question in
                        fieldBlock(id: question.id, title: question.label, required: question.required) {
                            questionInput(question)
                        }
                    }

                    if legacy { legacyNote }

                    Text("\(hostFirst) sieht: Name, E-Mail, Telefon (falls angegeben) und deine Antworten.")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)

                    if let errorText { GVErrorCard(text: errorText) }

                    Button {
                        Task { await book(proxy: proxy) }
                    } label: {
                        if sending {
                            ProgressView().tint(GVStyle.onAccent)
                        } else {
                            Text(needsApproval ? "Termin anfragen" : "Termin buchen")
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
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle("Deine Angaben")
        .navigationBarTitleDisplayMode(.inline)
        .task { await loadMe() }
    }

    private func fieldTitle(_ title: String, required: Bool) -> some View {
        Text(required ? "\(title) *" : "\(title) (optional)")
            .font(GVStyle.font(15, .semibold))
            .foregroundStyle(GVStyle.text)
            .accessibilityAddTraits(.isHeader)
    }

    private func lockedField(_ title: String, value: String?) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(GVStyle.font(15, .semibold))
                .foregroundStyle(GVStyle.text)
            HStack(spacing: 8) {
                Text(value ?? "–")
                    .foregroundStyle(GVStyle.text.opacity(0.7))
                    .lineLimit(1)
                    .truncationMode(.middle)
                Spacer(minLength: 0)
                Image(systemName: "lock.fill")
                    .font(.system(size: 13))
                    .foregroundStyle(GVStyle.muted)
                    .accessibilityHidden(true)
            }
            .gvField()
            Text("Aus deinem Konto")
                .font(GVStyle.font(12, relativeTo: .caption))
                .foregroundStyle(GVStyle.muted)
        }
        .accessibilityElement(children: .combine)
    }

    private func fieldBlock<Content: View>(id: String, title: String, required: Bool,
                                           @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            fieldTitle(title, required: required)
            content()
            if let error = fieldErrors[id] {
                Label(error, systemImage: "exclamationmark.circle.fill")
                    .font(GVStyle.font(13, .medium, relativeTo: .footnote))
                    .foregroundStyle(Color(hex: 0xE58A85))
            }
        }
        .id(id)
    }

    @ViewBuilder
    private func questionInput(_ question: GVBookingQuestion) -> some View {
        let binding = Binding<String>(
            get: { answers[question.id] ?? "" },
            set: { value in
                answers[question.id] = String(value.prefix(question.limit))
                fieldErrors[question.id] = nil
            })
        switch question.kind {
        case "long":
            VStack(alignment: .trailing, spacing: 4) {
                TextField("", text: binding, axis: .vertical)
                    .lineLimit(3...8)
                    .gvField()
                let count = binding.wrappedValue.count
                Text("\(count)/\(question.limit)")
                    .font(GVStyle.font(12, relativeTo: .caption))
                    .foregroundStyle(GVStyle.muted)
                    .accessibilityLabel("\(count) von \(question.limit) Zeichen")
            }
        case "choice":
            GVFlowLayout(spacing: 8) {
                ForEach(question.options, id: \.self) { option in
                    GVChip(title: option, selected: binding.wrappedValue == option) {
                        binding.wrappedValue = binding.wrappedValue == option && !question.required ? "" : option
                    }
                }
            }
        default:
            TextField("", text: binding)
                .gvField()
        }
    }

    private var legacyNote: some View {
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
    }

    private var footnote: String {
        let cancel = cancelHours > 0 ? "Absagen kannst du bis \(cancelHours) Std vorher unter „Meine Termine“." : "Absagen kannst du jederzeit unter „Meine Termine“."
        return needsApproval ? "\(hostFirst) bestätigt deine Anfrage, dann steht der Termin. \(cancel)" : cancel
    }

    /// Telefon wie der Server: 6–20 Zeichen aus + 0-9 Leerzeichen ( ) - /.
    static func isValidPhone(_ text: String) -> Bool {
        let allowed = Set("+0123456789 ()-/")
        return (6...20).contains(text.count) && text.allSatisfy { allowed.contains($0) } && text.contains { $0.isNumber }
    }

    /// Prüft Pflichtfelder und Telefon. Gibt die Fehler in Reihenfolge der Felder zurück.
    private func validate() -> [(String, String)] {
        var errors: [(String, String)] = []
        let trimmedPhone = phone.trimmingCharacters(in: .whitespaces)
        if type.askPhone == "required" && trimmedPhone.isEmpty {
            errors.append((Self.phoneField, "Bitte gib deine Telefonnummer an."))
        } else if type.askPhone != "off" && !trimmedPhone.isEmpty && !Self.isValidPhone(trimmedPhone) {
            errors.append((Self.phoneField, "Check bitte deine Telefonnummer – da stimmt was nicht."))
        }
        for question in type.questions where question.required {
            let value = (answers[question.id] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if value.isEmpty {
                errors.append((question.id, question.kind == "choice" ? "Bitte wähl eine Antwort." : "Bitte beantworte die Frage."))
            }
        }
        return errors
    }

    private func loadMe() async {
        guard me == nil else { return }
        me = try? await session.withAccess { token in try await session.api.me(token: token) }
    }

    private func book(proxy: ScrollViewProxy) async {
        let errors = validate()
        fieldErrors = Dictionary(errors, uniquingKeysWith: { a, _ in a })
        if let first = errors.first {
            withAnimation { proxy.scrollTo(first.0, anchor: .top) }
            return
        }
        sending = true
        defer { sending = false }
        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let trimmedPhone = phone.trimmingCharacters(in: .whitespaces)
        var cleanAnswers: [String: String] = [:]
        for question in type.questions {
            let value = (answers[question.id] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if !value.isEmpty { cleanAnswers[question.id] = value }
        }
        do {
            let booking = try await session.withAccess { token in
                try await session.api.goVitalCreateBooking(communityId: communityId, typeId: type.id, start: slot.start,
                                                           note: legacy && !text.isEmpty ? text : nil,
                                                           phone: trimmedPhone.isEmpty ? nil : trimmedPhone,
                                                           answers: cleanAnswers.isEmpty ? nil : cleanAnswers, token: token)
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
            summaryRow("clock", "\(GVBookingFormat.time(start, in: zone))–\(GVBookingFormat.time(end, in: zone)) Uhr (\(GVBookingFormat.zoneAbbreviation(zone, at: start ?? .now))) · \(GVBookingFormat.duration(type.durationMin))")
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

// MARK: - Schritt F: Bestätigung

struct GVBookingSuccessStep: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.openURL) private var openURL

    let booking: GVBooking?
    var communityId: String = ""
    /// Für Verschieben (Terminart, Zeitzone, Gastgeber) und die Absagefrist. nil: ohne Verschieben.
    var info: GVBookingInfo?
    let zone: TimeZone
    /// Eigener Titel, z. B. „Termin verschoben“.
    var headline: String?
    /// false: ohne „Termin verschieben“ und „Termin absagen“ (z. B. direkt nach dem Verschieben).
    var showsActions = true
    var onChanged: (GVBooking) -> Void = { _ in }
    let onDone: () -> Void

    static let reasonLimit = 200

    @State private var updated: GVBooking?
    @State private var addsToCalendar = false
    @State private var reschedules = false
    @State private var confirmsCancel = false
    @State private var reason = ""
    @State private var cancelling = false
    @State private var errorText: String?
    @State private var toast: String?

    private var current: GVBooking? { updated ?? booking }
    private var pending: Bool { current?.status != "confirmed" }
    private var hostFirst: String { current?.host?.firstName ?? info?.host?.firstName ?? "der Gastgeber" }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                Image(systemName: icon)
                    .font(.system(size: 64))
                    .foregroundStyle(GVStyle.accentGradient)
                    .padding(.top, 24)
                    .accessibilityHidden(true)
                Text(title)
                    .font(GVStyle.font(26, .bold, relativeTo: .title))
                    .foregroundStyle(GVStyle.text)
                    .multilineTextAlignment(.center)
                if current == nil {
                    Text("Deine Anfrage ist raus. Du findest sie unter „Meine Termine“.")
                        .font(GVStyle.font(16))
                        .foregroundStyle(GVStyle.muted)
                        .multilineTextAlignment(.center)
                }

                if let current {
                    detailCard(current)
                    if let errorText { GVErrorCard(text: errorText) }
                    if current.isOpen {
                        Button {
                            addsToCalendar = true
                        } label: {
                            Label("Zum Kalender hinzufügen", systemImage: "calendar.badge.plus")
                        }
                        .buttonStyle(GVGlassButtonStyle())
                        .disabled(current.startDate == nil || current.endDate == nil)
                    }
                    if showsActions && current.isOpen && current.canReschedule != nil && info != nil {
                        let late = Self.pastDeadline(current, cancelHours: info?.cancelHours)
                        VStack(spacing: 6) {
                            Button {
                                reschedules = true
                            } label: {
                                Label("Termin verschieben", systemImage: "calendar.badge.clock")
                            }
                            .buttonStyle(GVGlassButtonStyle())
                            .disabled(late || cancelling)
                            if late {
                                Text(AppError.goVitalTooLateText(hours: info?.cancelHours, hostName: hostFirst))
                                    .font(GVStyle.font(13))
                                    .foregroundStyle(Color(hex: 0xE58A85))
                                    .multilineTextAlignment(.center)
                            }
                        }
                    }
                }

                Button("Fertig", action: onDone)
                    .buttonStyle(GVPrimaryButtonStyle())

                if let current, showsActions, current.isOpen, current.canCancel {
                    Button(role: .destructive) {
                        reason = ""
                        confirmsCancel = true
                    } label: {
                        if cancelling { ProgressView() } else { Text("Termin absagen") }
                    }
                    .font(GVStyle.font(15, .semibold))
                    .foregroundStyle(Color(hex: 0xE58A85))
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .disabled(cancelling)
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationBarBackButtonHidden(true)
        .navigationTitle(navigationTitle)
        .navigationBarTitleDisplayMode(.inline)
        .gvToast($toast)
        .sheet(isPresented: $addsToCalendar) {
            if let current, let sheet = GVAddToCalendarSheet(booking: current, onDone: { addsToCalendar = false }) {
                sheet.ignoresSafeArea()
            }
        }
        .sheet(isPresented: $reschedules) {
            if let current, let info {
                GVBookingRescheduleFlow(communityId: communityId.isEmpty ? current.communityId : communityId,
                                        info: info, booking: current,
                                        onMoved: { moved in
                                            updated = moved
                                            errorText = nil
                                            onChanged(moved)
                                        },
                                        onStale: { text in errorText = text })
            }
        }
        .alert("Termin absagen?", isPresented: $confirmsCancel) {
            TextField("Grund (optional, sieht nur \(hostFirst))", text: $reason)
                .onChange(of: reason) { _, value in
                    if value.count > Self.reasonLimit { reason = String(value.prefix(Self.reasonLimit)) }
                }
            Button("Absagen", role: .destructive) { Task { await cancel() } }
            Button("Behalten", role: .cancel) {}
        }
    }

    private var icon: String {
        if current?.isOpen == false { return "xmark.circle.fill" }
        if headline != nil { return "calendar.badge.checkmark" }
        return pending ? "paperplane.circle.fill" : "checkmark.circle.fill"
    }

    private var title: String {
        if current?.isOpen == false { return "Termin abgesagt" }
        if let headline { return headline }
        return pending ? "Anfrage ist raus" : "Dein Termin steht"
    }

    private var navigationTitle: String {
        if current?.isOpen == false { return "Abgesagt" }
        if headline != nil { return "Verschoben" }
        return pending ? "Angefragt" : "Gebucht"
    }

    private func detailCard(_ booking: GVBooking) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                Text(booking.type.title)
                    .font(GVStyle.font(17, .bold, relativeTo: .headline))
                    .foregroundStyle(GVStyle.text)
                    .lineLimit(2)
                Spacer()
                GVBookingStatusBadge(status: booking.status)
            }
            row("calendar", GVBookingFormat.longDay(booking.startDate, in: zone))
            row("clock", "\(GVBookingFormat.time(booking.startDate, in: zone))–\(GVBookingFormat.time(booking.endDate, in: zone)) Uhr (\(GVBookingFormat.zoneAbbreviation(zone, at: booking.startDate ?? .now))) · \(GVBookingFormat.duration(booking.type.durationMin))")
            if let host = booking.host ?? info?.host {
                row("person.fill", "mit \(host.name)")
            }
            if booking.type.isOnline {
                if booking.status == "confirmed", let url = booking.meetingLink {
                    GVMeetingLinkRow(url: url, toast: $toast)
                } else if booking.status == "pending" {
                    row("video.fill", "Den Link bekommst du, sobald \(hostFirst) bestätigt")
                } else {
                    row("video.fill", "Online")
                }
            } else if let place = booking.place {
                Button {
                    if let url = GVBookingFormat.mapsURL(for: place) { openURL(url) }
                } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Image(systemName: "mappin.and.ellipse")
                            .foregroundStyle(GVStyle.accent)
                            .frame(width: 20)
                            .accessibilityHidden(true)
                        Text(place)
                            .font(GVStyle.font(15, .medium))
                            .foregroundStyle(GVStyle.accentLight)
                            .underline()
                            .multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                        Image(systemName: "arrow.up.right.square")
                            .foregroundStyle(GVStyle.muted)
                            .accessibilityHidden(true)
                    }
                }
                .buttonStyle(.plain)
                .accessibilityHint("Öffnet die Adresse in Karten")
            } else {
                row("mappin.and.ellipse", "Vor Ort")
            }
        }
        .gvGlassCard()
    }

    private func row(_ symbol: String, _ text: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Image(systemName: symbol)
                .foregroundStyle(GVStyle.accent)
                .frame(width: 20)
                .accessibilityHidden(true)
            Text(text)
                .font(GVStyle.font(15, .medium))
                .foregroundStyle(GVStyle.text)
                .multilineTextAlignment(.leading)
        }
    }

    /// Frist für Absagen und Verschieben vorbei (Server sagt es über canReschedule, sonst über cancelHours).
    static func pastDeadline(_ booking: GVBooking, cancelHours: Int?) -> Bool {
        if booking.canReschedule == false { return true }
        guard let hours = cancelHours, hours > 0, let start = booking.startDate else { return false }
        return start.addingTimeInterval(-Double(hours) * 3600) < .now
    }

    private func cancel() async {
        guard let current else { return }
        cancelling = true
        defer { cancelling = false }
        let text = String(reason.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Self.reasonLimit))
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalCancelBooking(bookingId: current.id, reason: text.isEmpty ? nil : text, token: token)
            }
            var cancelled = result ?? current
            if result == nil { cancelled.status = "cancelled" }
            updated = cancelled
            errorText = nil
            onChanged(cancelled)
        } catch is CancellationError {
            return
        } catch let error as AppError where error.isGoVitalCancelTooLate {
            errorText = AppError.goVitalTooLateText(hours: info?.cancelHours, hostName: hostFirst)
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Meeting-Link als Zeile mit „Link kopieren“.
struct GVMeetingLinkRow: View {
    let url: URL
    @Binding var toast: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Image(systemName: "video.fill")
                    .foregroundStyle(GVStyle.accent)
                    .frame(width: 20)
                    .accessibilityHidden(true)
                Link(destination: url) {
                    Text(url.absoluteString)
                        .font(GVStyle.font(15, .medium))
                        .foregroundStyle(GVStyle.accentLight)
                        .underline()
                        .lineLimit(2)
                        .truncationMode(.middle)
                        .multilineTextAlignment(.leading)
                }
                .accessibilityLabel("Meeting-Link öffnen")
            }
            Button {
                UIPasteboard.general.url = url
                toast = "Link kopiert"
            } label: {
                Label("Link kopieren", systemImage: "doc.on.doc")
                    .font(GVStyle.font(14, .semibold))
                    .foregroundStyle(GVStyle.accent)
                    .frame(minHeight: 36)
            }
            .buttonStyle(.plain)
            .padding(.leading, 30)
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

    static let typeWithQuestions = GVBookingType(
        id: "t3", title: "Mentoring", description: "Wir schauen auf dein Projekt.", durationMin: 30,
        requiresApproval: false, askPhone: "optional",
        questions: [GVBookingQuestion(id: "q1", label: "Woran arbeitest du gerade?", kind: "long", required: true),
                    GVBookingQuestion(id: "q2", label: "Wie hast du von uns gehört?", kind: "choice",
                                      options: ["Instagram", "Freunde", "Event"])])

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

#Preview("Termin – Formular") {
    NavigationStack {
        GVBookingFormStep(communityId: "preview", type: GVBookingPreviewData.typeWithQuestions,
                          slot: GVBookingSlot(start: GVBookingPreviewData.iso(2, 10), end: GVBookingPreviewData.iso(2, 10, 30)),
                          host: GVBookingPreviewData.host, needsApproval: false, cancelHours: 24,
                          zone: GVBookingFormat.defaultTimeZone) { _ in }
    }
    .environment(SessionStore())
    .preferredColorScheme(.dark)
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
        GVBookingSuccessStep(booking: GVBookingPreviewData.bookings[1], info: GVBookingPreviewData.info,
                             zone: GVBookingFormat.defaultTimeZone) {}
    }
    .environment(SessionStore())
    .preferredColorScheme(.dark)
}
