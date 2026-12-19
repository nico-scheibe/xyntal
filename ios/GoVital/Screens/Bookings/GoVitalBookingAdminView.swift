import SwiftUI

/// „Termine verwalten“ (Admins): Buchungen an/aus, Gastgeber, Wochenplan, Regeln, blockierte Tage, Terminarten
/// und der Weg zur Buchungsliste. Gespeichert wird gesammelt über „Speichern“.
struct GoVitalBookingAdminView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String

    @State private var admin: GVBookingAdmin?
    @State private var draft = GVBookingSettings.defaults
    @State private var blocked: Set<DateComponents> = []
    @State private var loaded = false
    @State private var missingRoute = false
    @State private var saving = false
    @State private var errorText: String?
    @State private var savedNote: String?
    @State private var confirmHostChange = false
    @State private var confirmReconsent = false
    /// Kommende offene Buchungen, für den Hinweis bei Abwesenheiten.
    @State private var upcomingBookings: [GVBooking] = []

    private var zone: TimeZone { GVBookingFormat.timeZone(draft.timeZone) }

    private var blockedDays: [String] {
        let today = GVBookingFormat.dayString(.now, in: zone)
        return Set(blocked.compactMap(Self.dayString(from:))).filter { $0 >= today }.sorted()
    }

    private var savedBlockedDays: [String] {
        let today = GVBookingFormat.dayString(.now, in: zone)
        return Set(admin?.blockedDays ?? []).filter { $0 >= today }.sorted()
    }

    private var isDirty: Bool {
        guard let admin else { return false }
        return draft != admin.settings || blockedDays != savedBlockedDays
    }

    /// true, wenn ein Admin, der nicht Gastgeber ist, bei eingeschalteten Terminen Regeln ändert. Der Server nimmt
    /// dann die Zustimmung zurück (enabled=false), und der Gastgeber muss neu einschalten.
    private var needsReconsent: Bool {
        guard let admin, !admin.canEnable, admin.settings.enabled, draft.enabled else { return false }
        let old = admin.settings
        var oldRules = old
        oldRules.enabled = draft.enabled
        oldRules.hostUserId = draft.hostUserId
        oldRules.timeZone = draft.timeZone
        // Vergleich nur über Wochenplan, Puffer, Vorlauf, max/Tag, Horizont, Absagefrist und Auto-Bestätigen.
        return oldRules != draft
    }

    /// Name des neuen Gastgebers, wenn der Entwurf den Gastgeber auf eine andere Person wechselt; sonst nil.
    private var newHostName: String? {
        guard let admin, let newId = admin.hostId(for: draft), newId != admin.hostId(for: admin.settings) else { return nil }
        return admin.hostName(for: draft)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if let errorText { GVErrorCard(text: errorText) }
                if let savedNote {
                    Label(savedNote, systemImage: "checkmark.circle.fill")
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.leaf)
                        .gvGlassCard(cornerRadius: 16, padding: 14)
                }

                if missingRoute {
                    GVEmptyState(text: "Termine kommen mit dem nächsten Server-Update.", symbol: "calendar.badge.clock")
                } else if let admin {
                    GVBookingAdminEditor(settings: $draft, blocked: $blocked, types: admin.types,
                                         hostCandidates: admin.hostCandidates, communityId: communityId,
                                         saved: admin.settings, canEnable: admin.canEnable,
                                         upcomingBookings: upcomingBookings) {
                        Task { await load() }
                    }
                    Button {
                        requestSave()
                    } label: {
                        if saving { ProgressView().tint(GVStyle.onAccent) } else { Text("Speichern") }
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(!isDirty || saving)
                } else if !loaded {
                    ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity).padding(.top, 40)
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .reservesBottomBar()
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle("Termine verwalten")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if admin != nil {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Speichern") { requestSave() }
                        .disabled(!isDirty || saving)
                }
            }
        }
        .alert("Zustimmung neu nötig", isPresented: $confirmReconsent) {
            Button("Abbrechen", role: .cancel) {}
            Button("Speichern") { Task { await save() } }
        } message: {
            Text("Danach muss \(admin.map { $0.hostName(for: $0.settings) } ?? "der Gastgeber") Termine neu einschalten.")
        }
        .alert("Gastgeber wechseln?", isPresented: $confirmHostChange) {
            Button("Abbrechen", role: .cancel) {}
            Button("Speichern") { Task { await save() } }
        } message: {
            Text("\(newHostName ?? "Der neue Gastgeber") muss Termine danach selbst einschalten.")
        }
        .refreshable { await load() }
        .task { if !loaded { await load() } }
    }

    static func dayString(from components: DateComponents) -> String? {
        guard let year = components.year, let month = components.month, let day = components.day else { return nil }
        return String(format: "%04d-%02d-%02d", year, month, day)
    }

    static func components(fromDay day: String) -> DateComponents? {
        let parts = day.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return DateComponents(calendar: GVBookingFormat.calendar(), year: parts[0], month: parts[1], day: parts[2])
    }

    private func load() async {
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalBookingAdmin(communityId: communityId, token: token)
            }
            missingRoute = result == nil
            if let result {
                // Ungespeicherte Änderungen an den Einstellungen bleiben beim Neuladen (z. B. nach neuer Terminart) stehen.
                let keepDraft = isDirty
                admin = result
                if !keepDraft {
                    draft = result.settings
                    blocked = Set(result.blockedDays.compactMap(Self.components(fromDay:)))
                }
            }
            errorText = nil
            loaded = true
            if result != nil { await loadUpcomingBookings() }
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
            loaded = true
        }
    }

    /// Fehler blenden nur den Hinweis aus.
    private func loadUpcomingBookings() async {
        let today = GVBookingFormat.dayString(.now, in: zone)
        let list = try? await session.withAccess { token in
            try await session.api.goVitalCommunityBookings(communityId: communityId, status: nil, from: today, to: nil, token: token)
        }
        upcomingBookings = (list ?? []).filter(\.isOpen)
    }

    /// Bei einem Gastgeberwechsel erst nachfragen, sonst direkt speichern.
    private func requestSave() {
        guard !saving else { return }
        if newHostName != nil {
            confirmHostChange = true
        } else if needsReconsent {
            confirmReconsent = true
        } else {
            Task { await save() }
        }
    }

    private func save() async {
        // Wechselt der Gastgeber, schaltet der Server Buchungen aus; der neue Gastgeber schaltet selbst wieder ein.
        if newHostName != nil { draft.enabled = false }
        if let problem = GVBookingAdminEditor.validate(draft) {
            errorText = problem
            savedNote = nil
            return
        }
        saving = true
        defer { saving = false }
        let settings = draft
        let days = blockedDays
        let settingsChanged = settings != admin?.settings
        let daysChanged = days != savedBlockedDays
        do {
            try await session.withAccess { token in
                if settingsChanged {
                    try await session.api.goVitalSaveBookingSettings(communityId: communityId, settings: settings, token: token)
                }
                if daysChanged {
                    try await session.api.goVitalSaveBlockedDays(communityId: communityId, days: Array(days.prefix(GVBookingAdminEditor.maxBlockedDays)), token: token)
                }
            }
            admin?.settings = settings
            admin?.blockedDays = days
            errorText = nil
            // Neu laden, damit Zustimmung des Gastgebers und canEnable dem Server entsprechen.
            await load()
            let live = admin.map { $0.settings.enabled && $0.settings.hostConsented } ?? false
            savedNote = live ? "Gespeichert. Mitglieder können jetzt buchen." : "Gespeichert."
        } catch is CancellationError {
            return
        } catch {
            savedNote = nil
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Der Editor ohne Laden und Speichern, damit er sich in der Vorschau prüfen lässt.
struct GVBookingAdminEditor: View {
    @Binding var settings: GVBookingSettings
    @Binding var blocked: Set<DateComponents>
    let types: [GVBookingType]
    let hostCandidates: [GVBookingPerson]
    let communityId: String
    /// Gespeicherter Stand für die Status-Zeile; nil zeigt den Entwurf.
    var saved: GVBookingSettings? = nil
    /// false: Nur der Gastgeber selbst darf den Schalter bedienen.
    var canEnable: Bool = true
    /// Kommende offene Buchungen (für den Hinweis bei Abwesenheiten).
    var upcomingBookings: [GVBooking] = []
    var onTypesChanged: () -> Void = {}

    static let maxBlockedDays = 366

    @State private var addsAbsence = false
    @ScaledMetric(relativeTo: .body) private var absenceRowHeight: CGFloat = 58

    /// Der Server liefert „Manuell bestätigen“ pro Terminart; dann entfällt der globale Schalter.
    private var perTypeApproval: Bool { types.contains { $0.hasCalendlyFields } }

    private var zone: TimeZone { GVBookingFormat.timeZone(settings.timeZone) }

    private func hostId(_ s: GVBookingSettings) -> String? { s.hostUserId ?? hostCandidates.first?.id }

    private func hostName(_ s: GVBookingSettings) -> String {
        let id = hostId(s)
        return hostCandidates.first { $0.id == id }?.name ?? "der Gastgeber"
    }

    /// Der Entwurf wechselt den Gastgeber auf eine andere Person als gespeichert.
    private var hostChanged: Bool {
        guard let saved, let newId = hostId(settings) else { return false }
        return newId != hostId(saved)
    }

    /// Ohne canEnable nur ausschalten (und vor dem Speichern zurück auf den gespeicherten Stand).
    private var toggleEnabled: Bool {
        guard !hostChanged else { return false }
        return canEnable || settings.enabled || saved?.enabled == true
    }

    private var enabledBinding: Binding<Bool> {
        Binding(get: { settings.enabled },
                set: { value in
                    if value && !canEnable && saved?.enabled != true { return }
                    settings.enabled = value
                })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            statusSection
            bookingsLink
            section("Wochenplan", symbol: "calendar.day.timeline.left") {
                GVWeeklyEditor(windows: $settings.weekly, zone: zone)
            }
            rulesSection
            blockedSection
            typesSection
        }
    }

    // MARK: Status und Gastgeber

    private var statusSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            statusRow
            Divider().overlay(GVStyle.hairline)
            Toggle(isOn: enabledBinding) {
                VStack(alignment: .leading, spacing: 3) {
                    Text("Buchungen aktiv")
                        .font(GVStyle.font(17, .semibold, relativeTo: .headline))
                        .foregroundStyle(GVStyle.text)
                    Text(settings.enabled ? "Mitglieder sehen die Karte auf dem Start-Tab." : "Nur du siehst die Einstellungen.")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                }
            }
            .tint(GVStyle.accent)
            .disabled(!toggleEnabled)

            if !canEnable && !hostChanged {
                hint("Nur \(hostName(saved ?? settings)) kann Termine für den eigenen Kalender einschalten.",
                     symbol: "lock.fill")
            }

            if !hostCandidates.isEmpty {
                Divider().overlay(GVStyle.hairline)
                Picker(selection: Binding(get: { settings.hostUserId ?? hostCandidates.first?.id ?? "" },
                                          set: { settings.hostUserId = $0 })) {
                    ForEach(hostCandidates) { person in
                        Text(person.name).tag(person.id)
                    }
                } label: {
                    Text("Gastgeber")
                        .font(GVStyle.font(16, .medium))
                        .foregroundStyle(GVStyle.text)
                }
                .tint(GVStyle.accent)
                if hostChanged {
                    hint("\(hostName(settings)) muss Termine danach selbst einschalten.", symbol: "person.badge.clock")
                }
            }
        }
        .gvGlassCard(cornerRadius: 20)
    }

    /// „Aktiv“ / „Aus“ / „Wartet auf Zustimmung von …“ nach dem gespeicherten Stand.
    private var statusRow: some View {
        let state = saved ?? settings
        let text: String
        let color: Color
        let symbol: String
        if state.enabled && state.hostConsented {
            (text, color, symbol) = ("Aktiv", GVStyle.gold, "checkmark.circle.fill")
        } else if state.enabled {
            (text, color, symbol) = ("Wartet auf Zustimmung von \(hostName(state))", GVStyle.muted, "hourglass")
        } else {
            (text, color, symbol) = ("Aus", GVStyle.muted, "pause.circle")
        }
        return HStack(spacing: 8) {
            Text("Status")
                .font(GVStyle.font(14, .medium))
                .foregroundStyle(GVStyle.muted)
            Spacer(minLength: 8)
            Label(text, systemImage: symbol)
                .font(GVStyle.font(14, .semibold))
                .foregroundStyle(color)
                .multilineTextAlignment(.trailing)
        }
        .accessibilityElement(children: .combine)
    }

    private func hint(_ text: String, symbol: String) -> some View {
        Label(text, systemImage: symbol)
            .font(GVStyle.font(13))
            .foregroundStyle(GVStyle.muted)
            .fixedSize(horizontal: false, vertical: true)
    }

    private var bookingsLink: some View {
        NavigationLink {
            GoVitalBookingAdminListView(communityId: communityId, zone: zone, types: types)
        } label: {
            HStack(spacing: 14) {
                Image(systemName: "list.bullet.rectangle.portrait.fill")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(GVStyle.gold)
                    .frame(width: 34, height: 34)
                    .background(GVStyle.gold.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Buchungen")
                        .font(GVStyle.font(16, .semibold))
                        .foregroundStyle(GVStyle.text)
                    Text("Anfragen bestätigen, ablehnen oder absagen")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(GVStyle.muted)
                    .accessibilityHidden(true)
            }
            .gvGlassCard(cornerRadius: 20, padding: 12)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    // MARK: Regeln

    private var rulesSection: some View {
        section("Regeln", symbol: "slider.horizontal.3") {
            VStack(spacing: 4) {
                stepper("Puffer zwischen Terminen", value: $settings.bufferMin, range: 0...120, step: 5) { "\($0) Min" }
                stepper("Mindestvorlauf", value: $settings.leadHours, range: 0...168, step: 1) { "\($0) Std" }
                stepper("Höchstens pro Tag", value: $settings.maxPerDay, range: 1...20, step: 1) { "\($0)" }
                stepper("Buchbar im Voraus", value: $settings.horizonDays, range: 1...90, step: 1) { "\($0) Tage" }
                stepper("Absagen bis", value: $settings.cancelHours, range: 0...168, step: 1) { $0 == 0 ? "jederzeit" : "\($0) Std vorher" }
                if !perTypeApproval {
                    Divider().overlay(GVStyle.hairline).padding(.vertical, 4)
                    Toggle(isOn: $settings.autoConfirm) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Automatisch bestätigen")
                                .font(GVStyle.font(15, .medium))
                                .foregroundStyle(GVStyle.text)
                            Text(settings.autoConfirm ? "Buchungen stehen sofort fest." : "Du bestätigst jede Anfrage selbst.")
                                .font(GVStyle.font(13))
                                .foregroundStyle(GVStyle.muted)
                        }
                    }
                    .tint(GVStyle.accent)
                }
            }
        }
    }

    private func stepper(_ title: String, value: Binding<Int>, range: ClosedRange<Int>, step: Int,
                         format: @escaping (Int) -> String) -> some View {
        Stepper(value: value, in: range, step: step) {
            HStack {
                Text(title)
                    .font(GVStyle.font(15, .medium))
                    .foregroundStyle(GVStyle.text)
                Spacer(minLength: 8)
                Text(format(value.wrappedValue))
                    .font(GVStyle.font(15, .semibold))
                    .monospacedDigit()
                    .foregroundStyle(GVStyle.accent)
            }
        }
        .accessibilityValue(format(value.wrappedValue))
        .padding(.vertical, 2)
    }

    // MARK: Abwesenheiten

    /// Gesperrte Tage ab heute als zusammenhängende Zeiträume.
    private var absences: [GVAbsenceRange] {
        let today = GVBookingFormat.dayString(.now, in: zone)
        let days = Set(blocked.compactMap(GoVitalBookingAdminView.dayString(from:))).filter { $0 >= today }.sorted()
        return GVAbsenceRange.group(days, zone: zone)
    }

    private var blockedSection: some View {
        section("Abwesenheiten", symbol: "calendar.badge.minus") {
            VStack(alignment: .leading, spacing: 10) {
                Text("Urlaub, Messe, freier Tag: In diesen Zeiträumen kann niemand buchen.")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
                let ranges = absences
                if !ranges.isEmpty {
                    List {
                        ForEach(ranges) { range in
                            absenceRow(range)
                                .frame(minHeight: absenceRowHeight - 12)
                                .listRowBackground(Color.clear)
                                .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                                .listRowSeparatorTint(GVStyle.hairline)
                                .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                    Button("Löschen", role: .destructive) { remove(range) }
                                }
                        }
                    }
                    .listStyle(.plain)
                    .scrollContentBackground(.hidden)
                    .scrollDisabled(true)
                    .frame(height: absenceRowHeight * CGFloat(ranges.count))
                }
                Button {
                    addsAbsence = true
                } label: {
                    Label("Abwesenheit eintragen", systemImage: "plus")
                        .font(GVStyle.font(15, .semibold))
                        .foregroundStyle(GVStyle.accent)
                        .frame(minHeight: 36)
                }
                .buttonStyle(.plain)
            }
        }
        .sheet(isPresented: $addsAbsence) {
            GVAbsenceSheet(zone: zone, bookings: upcomingBookings, alreadyBlocked: blocked.count) { from, to in
                add(from: from, to: to)
            }
        }
    }

    private func absenceRow(_ range: GVAbsenceRange) -> some View {
        let count = GVAbsenceRange.bookingCount(upcomingBookings, from: range.first, to: range.last, zone: zone)
        return HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text(range.label)
                    .font(GVStyle.font(15, .semibold))
                    .foregroundStyle(GVStyle.text)
                    .lineLimit(1)
                if count > 0 {
                    Text(count == 1 ? "1 Termin in diesem Zeitraum" : "\(count) Termine in diesem Zeitraum")
                        .font(GVStyle.font(12, relativeTo: .caption))
                        .foregroundStyle(GVStyle.accent)
                        .lineLimit(1)
                }
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint("Zum Löschen nach links wischen")
    }

    private func add(from: String, to: String) {
        for day in GVAbsenceRange.days(from: from, to: to, zone: zone) {
            if let components = GoVitalBookingAdminView.components(fromDay: day) { blocked.insert(components) }
        }
    }

    private func remove(_ range: GVAbsenceRange) {
        let days = Set(GVAbsenceRange.days(from: range.first, to: range.last, zone: zone))
        blocked = blocked.filter { components in
            guard let day = GoVitalBookingAdminView.dayString(from: components) else { return false }
            return !days.contains(day)
        }
    }

    // MARK: Terminarten

    private var typesSection: some View {
        section("Terminarten", symbol: "square.stack.3d.up.fill") {
            VStack(alignment: .leading, spacing: 10) {
                if types.isEmpty {
                    Text("Leg mindestens eine Terminart an, z. B. „Kennenlernen, 15 Min, online“.")
                        .font(GVStyle.font(14))
                        .foregroundStyle(GVStyle.muted)
                }
                ForEach(types) { type in
                    NavigationLink {
                        GoVitalBookingTypeFormView(communityId: communityId, editing: type, onSaved: onTypesChanged)
                    } label: {
                        HStack(alignment: .top) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(type.title)
                                    .font(GVStyle.font(16, .semibold))
                                    .foregroundStyle(type.active ? GVStyle.text : GVStyle.muted)
                                GVBookingMetaRow(durationMin: type.durationMin, online: type.isOnline, location: type.location)
                                if let cents = type.priceCents {
                                    Text(GVBookingFormat.price(cents, currency: type.currency))
                                        .font(GVStyle.font(13, .semibold))
                                        .foregroundStyle(GVStyle.accent)
                                }
                            }
                            Spacer()
                            if !type.active { GVBadge(text: "Inaktiv", color: GVStyle.muted) }
                            Image(systemName: "chevron.right")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(GVStyle.muted)
                                .accessibilityHidden(true)
                        }
                        .padding(.vertical, 6)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    Divider().overlay(GVStyle.hairline)
                }
                NavigationLink {
                    GoVitalBookingTypeFormView(communityId: communityId, editing: nil,
                                               supportsCalendly: types.isEmpty || perTypeApproval, onSaved: onTypesChanged)
                } label: {
                    Label("Terminart anlegen", systemImage: "plus")
                        .font(GVStyle.font(15, .semibold))
                        .foregroundStyle(GVStyle.accent)
                        .frame(minHeight: 36)
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func section<Content: View>(_ title: String, symbol: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            GVFieldLabel(text: title, symbol: symbol)
                .padding(.leading, 4)
            content()
                .gvGlassCard(cornerRadius: 20)
        }
    }

    /// Prüft den Wochenplan wie der Server: Beginn vor Ende, keine Überschneidung am selben Tag.
    static func validate(_ settings: GVBookingSettings) -> String? {
        for weekday in 1...7 {
            let windows = settings.weekly.filter { $0.weekday == weekday }.sorted { $0.startMin < $1.startMin }
            let name = GVBookingFormat.weekdayNames[weekday - 1]
            if windows.contains(where: { $0.startMin >= $0.endMin }) {
                return "\(name): Ein Zeitfenster endet vor seinem Beginn."
            }
            for (a, b) in zip(windows, windows.dropFirst()) where b.startMin < a.endMin {
                return "\(name): Zwei Zeitfenster überschneiden sich."
            }
        }
        if settings.enabled && settings.weekly.isEmpty {
            return "Leg im Wochenplan mindestens ein Zeitfenster an, damit jemand buchen kann."
        }
        return nil
    }
}

/// Wochenplan: pro Wochentag Zeitfenster mit Uhrzeit-Auswahl hinzufügen und entfernen.
struct GVWeeklyEditor: View {
    @Binding var windows: [GVWeeklyWindow]
    let zone: TimeZone

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(1...7, id: \.self) { weekday in
                dayRow(weekday)
                if weekday < 7 { Divider().overlay(GVStyle.hairline) }
            }
        }
    }

    private func dayRow(_ weekday: Int) -> some View {
        let dayWindows = windows.filter { $0.weekday == weekday }.sorted { $0.startMin < $1.startMin }
        let name = GVBookingFormat.weekdayNames[weekday - 1]
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(name)
                    .font(GVStyle.font(15, .semibold))
                    .foregroundStyle(dayWindows.isEmpty ? GVStyle.muted : GVStyle.text)
                Spacer()
                if dayWindows.isEmpty {
                    Text("frei")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                }
                Button {
                    add(to: weekday)
                } label: {
                    Image(systemName: "plus.circle.fill")
                        .font(.system(size: 22))
                        .foregroundStyle(GVStyle.accent)
                        .frame(minWidth: 44, minHeight: 36)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Zeitfenster am \(name) hinzufügen")
            }
            ForEach(dayWindows) { window in
                HStack(spacing: 8) {
                    timePicker("Beginn", minutes: binding(window.id, \.startMin))
                    Text("–").foregroundStyle(GVStyle.muted).accessibilityHidden(true)
                    timePicker("Ende", minutes: binding(window.id, \.endMin))
                    Spacer(minLength: 0)
                    Button {
                        windows.removeAll { $0.id == window.id }
                    } label: {
                        Image(systemName: "minus.circle.fill")
                            .font(.system(size: 20))
                            .foregroundStyle(Color(hex: 0xD9706B))
                            .frame(minWidth: 44, minHeight: 36)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Zeitfenster \(GVBookingFormat.clock(window.startMin)) bis \(GVBookingFormat.clock(window.endMin)) entfernen")
                }
            }
        }
        .padding(.vertical, 8)
    }

    private func timePicker(_ label: String, minutes: Binding<Int>) -> some View {
        let calendar = GVBookingFormat.calendar(zone)
        let base = calendar.startOfDay(for: Date(timeIntervalSince1970: 86_400 * 10))
        let date = Binding<Date>(
            get: { base.addingTimeInterval(TimeInterval(min(minutes.wrappedValue, 1439) * 60)) },
            set: { value in
                let parts = calendar.dateComponents([.hour, .minute], from: value)
                minutes.wrappedValue = (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
            })
        return DatePicker(label, selection: date, displayedComponents: .hourAndMinute)
            .labelsHidden()
            .environment(\.timeZone, zone)
            .environment(\.locale, GVBookingFormat.locale)
            .tint(GVStyle.accent)
            .accessibilityLabel(label)
    }

    private func binding(_ id: UUID, _ key: WritableKeyPath<GVWeeklyWindow, Int>) -> Binding<Int> {
        Binding(get: { windows.first { $0.id == id }?[keyPath: key] ?? 0 },
                set: { value in
                    if let index = windows.firstIndex(where: { $0.id == id }) { windows[index][keyPath: key] = value }
                })
    }

    private func add(to weekday: Int) {
        let last = windows.filter { $0.weekday == weekday }.map(\.endMin).max()
        if let last {
            let start = min(last + 60, 1380)
            windows.append(GVWeeklyWindow(weekday: weekday, startMin: start, endMin: min(start + 120, 1439)))
        } else {
            windows.append(GVWeeklyWindow(weekday: weekday, startMin: 9 * 60, endMin: 17 * 60))
        }
    }
}

#Preview("Termine verwalten") {
    struct Demo: View {
        @State private var settings = GVBookingSettings(
            enabled: true, hostUserId: "u1", timeZone: "Europe/Berlin",
            weekly: [GVWeeklyWindow(weekday: 1, startMin: 540, endMin: 720), GVWeeklyWindow(weekday: 1, startMin: 840, endMin: 1020),
                     GVWeeklyWindow(weekday: 3, startMin: 600, endMin: 960)],
            bufferMin: 15, leadHours: 12, maxPerDay: 6, horizonDays: 30, cancelHours: 24, autoConfirm: false)
        @State private var blocked: Set<DateComponents> = []
        var body: some View {
            NavigationStack {
                ScrollView {
                    GVBookingAdminEditor(settings: $settings, blocked: $blocked,
                                         types: GVBookingPreviewData.types + [GVBookingType(id: "t3", title: "Alte Beratung",
                                                                                             durationMin: 45, active: false)],
                                         hostCandidates: [GVBookingPreviewData.host, GVBookingPerson(id: "u2", name: "Nico")],
                                         communityId: "preview")
                        .padding(18)
                }
                .background(GVBackground())
                .navigationTitle("Termine verwalten")
                .navigationBarTitleDisplayMode(.inline)
            }
        }
    }
    return Demo().preferredColorScheme(.dark)
}
