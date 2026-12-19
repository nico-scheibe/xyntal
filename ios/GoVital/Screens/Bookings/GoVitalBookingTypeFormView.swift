import SwiftUI

/// Terminart anlegen oder bearbeiten: Titel, Beschreibung, Dauer, Online/Vor Ort, Ort, Meeting-Link, Startzeiten-Raster,
/// Puffer, manuelle Bestätigung, Telefon, eigene Fragen, öffentlicher Link, Preis (nur Hinweis), aktiv.
/// Löschen deaktiviert die Art, wenn es schon Buchungen gibt (macht der Server).
struct GoVitalBookingTypeFormView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let communityId: String
    let editing: GVBookingType?
    /// false: der Server kennt die neuen Felder sicher nicht (dann bleiben sie ausgeblendet).
    var supportsCalendly = true
    var onSaved: () -> Void = {}

    @State private var title = ""
    @State private var details = ""
    @State private var duration = 30
    @State private var online = true
    @State private var location = ""
    @State private var price = ""
    @State private var active = true
    @State private var saving = false
    @State private var errorText: String?
    @State private var confirmsDelete = false
    @State private var prepared = false
    @State private var meetingUrl = ""
    @State private var meetingError: String?
    @State private var slotStep = 30
    @State private var bufferBefore = 0
    @State private var bufferAfter = 0
    @State private var requiresApproval = false
    @State private var askPhone = "off"
    @State private var questions: [GVBookingQuestion] = []
    @State private var publicLink = false
    @State private var editingQuestion: GVQuestionDraft?
    @State private var questionsEditMode: EditMode = .inactive
    @State private var toast: String?
    @ScaledMetric(relativeTo: .body) private var questionRowHeight: CGFloat = 64

    /// Neue Felder zeigen: bei bestehender Art nur, wenn der Server sie liefert.
    private var showsCalendly: Bool { editing.map(\.hasCalendlyFields) ?? supportsCalendly }

    private var trimmedTitle: String { title.trimmingCharacters(in: .whitespacesAndNewlines) }

    /// Preis in Cent aus „49“ oder „49,90“. nil bei leerem Feld, .some(-1) bei ungültiger Eingabe.
    private var priceCents: Int?? {
        let text = price.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "€", with: "")
            .replacingOccurrences(of: " ", with: "").replacingOccurrences(of: ",", with: ".")
        if text.isEmpty { return .some(nil) }
        guard let value = Double(text), value >= 0, value <= 100_000 else { return nil }
        let cents = Int((value * 100).rounded())
        return .some(cents == 0 ? nil : cents)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let editing, editing.publicLink == true, let raw = editing.publicUrl, let url = URL(string: raw) {
                    GVBookingShareCard(url: url, title: editing.title, toast: $toast)
                }
                field("Titel", symbol: "textformat") {
                    TextField("z. B. Kennenlerngespräch", text: $title)
                        .gvField()
                        .onChange(of: title) { _, value in if value.count > 80 { title = String(value.prefix(80)) } }
                }
                field("Beschreibung", symbol: "text.alignleft") {
                    TextField("Was passiert in dem Termin?", text: $details, axis: .vertical)
                        .lineLimit(3...6)
                        .gvField()
                        .onChange(of: details) { _, value in if value.count > 500 { details = String(value.prefix(500)) } }
                }
                field("Dauer", symbol: "clock") {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(GVBookingType.durations, id: \.self) { minutes in
                                GVChip(title: GVBookingFormat.duration(minutes), selected: duration == minutes) { duration = minutes }
                            }
                        }
                    }
                }
                field("Wo?", symbol: "mappin.and.ellipse") {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(spacing: 8) {
                            GVChip(title: "Online", symbol: "video.fill", selected: online) { online = true }
                            GVChip(title: "Vor Ort", symbol: "mappin.and.ellipse", selected: !online) { online = false }
                        }
                        if !online {
                            TextField("Adresse oder Ort", text: $location)
                                .textContentType(.fullStreetAddress)
                                .gvField()
                                .onChange(of: location) { _, value in if value.count > 200 { location = String(value.prefix(200)) } }
                        }
                    }
                }
                if showsCalendly { calendlyFields }
                field("Preis (optional)", symbol: "eurosign.circle") {
                    VStack(alignment: .leading, spacing: 6) {
                        TextField("z. B. 49", text: $price)
                            .keyboardType(.decimalPad)
                            .gvField()
                        Text("Wird Mitgliedern nur als Hinweis gezeigt – bezahlt wird noch nicht in der App.")
                            .font(GVStyle.font(13))
                            .foregroundStyle(GVStyle.muted)
                    }
                }
                if editing != nil {
                    Toggle(isOn: $active) {
                        Text("Buchbar")
                            .font(GVStyle.font(16, .medium))
                            .foregroundStyle(GVStyle.text)
                    }
                    .tint(GVStyle.accent)
                    .gvGlassCard(cornerRadius: 18, padding: 14)
                }

                if let errorText { GVErrorCard(text: errorText) }

                Button {
                    Task { await save() }
                } label: {
                    if saving { ProgressView().tint(GVStyle.onAccent) } else { Text(editing == nil ? "Terminart anlegen" : "Speichern") }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(trimmedTitle.isEmpty || saving)

                if editing != nil {
                    Button("Terminart löschen", role: .destructive) { confirmsDelete = true }
                        .font(GVStyle.font(15, .semibold))
                        .foregroundStyle(Color(hex: 0xE58A85))
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .disabled(saving)
                        .confirmationDialog("Terminart löschen?", isPresented: $confirmsDelete, titleVisibility: .visible) {
                            Button("Löschen", role: .destructive) { Task { await delete() } }
                        } message: {
                            Text("Gibt es schon Buchungen, wird sie nur deaktiviert. Bestehende Termine bleiben.")
                        }
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .reservesBottomBar()
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle(editing == nil ? "Neue Terminart" : "Terminart")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear(perform: prepare)
        .gvToast($toast)
        .sheet(item: $editingQuestion) { draft in
            GVQuestionSheet(question: draft.question) { saved in
                if let index = questions.firstIndex(where: { $0.id == saved.id }) {
                    questions[index] = saved
                } else if questions.count < GVBookingQuestion.maxCount {
                    questions.append(saved)
                }
            }
        }
    }

    // MARK: Neue Felder (Stufe 2)

    @ViewBuilder
    private var calendlyFields: some View {
        if online {
            field("Meeting-Link", symbol: "link") {
                VStack(alignment: .leading, spacing: 6) {
                    TextField("https://zoom.us/j/…", text: $meetingUrl)
                        .keyboardType(.URL)
                        .textContentType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .gvField()
                        .onChange(of: meetingUrl) { _, value in
                            if value.count > 500 { meetingUrl = String(value.prefix(500)) }
                            meetingError = nil
                        }
                    if let meetingError {
                        Label(meetingError, systemImage: "exclamationmark.circle.fill")
                            .font(GVStyle.font(13, .medium, relativeTo: .footnote))
                            .foregroundStyle(Color(hex: 0xE58A85))
                    }
                    Text("Gäste sehen den Link erst nach der Buchung.")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                }
            }
        }
        field("Startzeiten alle", symbol: "clock.arrow.2.circlepath") {
            HStack(spacing: 8) {
                ForEach(GVBookingType.slotSteps, id: \.self) { minutes in
                    GVChip(title: "\(minutes) Min", selected: slotStep == minutes) { slotStep = minutes }
                }
            }
        }
        field("Puffer", symbol: "hourglass") {
            VStack(alignment: .leading, spacing: 10) {
                bufferRow("Vorher", value: $bufferBefore)
                bufferRow("Nachher", value: $bufferAfter)
                Text("Zeit zum Durchatmen zwischen zwei Terminen.")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
            }
        }
        Toggle(isOn: $requiresApproval) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Manuell bestätigen")
                    .font(GVStyle.font(16, .medium))
                    .foregroundStyle(GVStyle.text)
                Text("An: Du bestätigst jede Buchung selbst. Aus: Termine stehen sofort.")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
            }
        }
        .tint(GVStyle.accent)
        .gvGlassCard(cornerRadius: 18, padding: 14)
        field("Telefon abfragen", symbol: "phone") {
            HStack(spacing: 8) {
                GVChip(title: "Aus", selected: askPhone == "off") { askPhone = "off" }
                GVChip(title: "Optional", selected: askPhone == "optional") { askPhone = "optional" }
                GVChip(title: "Pflicht", selected: askPhone == "required") { askPhone = "required" }
            }
        }
        questionsSection
        Toggle(isOn: $publicLink) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Öffentlicher Link")
                    .font(GVStyle.font(16, .medium))
                    .foregroundStyle(GVStyle.text)
                Text(publicLink ? "Auch Gäste ohne Konto können über den Link buchen." : "Nur Mitglieder können in der App buchen.")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
            }
        }
        .tint(GVStyle.accent)
        .gvGlassCard(cornerRadius: 18, padding: 14)
    }

    private func bufferRow(_ title: String, value: Binding<Int>) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(GVStyle.font(14, .medium))
                .foregroundStyle(GVStyle.text)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(GVBookingType.buffers, id: \.self) { minutes in
                        GVChip(title: "\(minutes) Min", selected: value.wrappedValue == minutes) { value.wrappedValue = minutes }
                    }
                }
            }
        }
    }

    private var questionsSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                GVFieldLabel(text: "Eigene Fragen", symbol: "questionmark.bubble")
                Spacer()
                if questions.count > 1 {
                    Button(questionsEditMode.isEditing ? "Fertig" : "Sortieren") {
                        withAnimation { questionsEditMode = questionsEditMode.isEditing ? .inactive : .active }
                    }
                    .font(GVStyle.font(14, .semibold))
                    .foregroundStyle(GVStyle.accent)
                }
            }
            VStack(alignment: .leading, spacing: 8) {
                if questions.isEmpty {
                    Text("Noch keine Fragen. Frag vorab, was dir hilft, dich vorzubereiten.")
                        .font(GVStyle.font(14))
                        .foregroundStyle(GVStyle.muted)
                } else {
                    List {
                        ForEach(questions) { question in
                            questionRow(question)
                                .frame(minHeight: questionRowHeight - 12)
                                .listRowBackground(Color.clear)
                                .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                                .listRowSeparatorTint(GVStyle.hairline)
                        }
                        .onMove { from, to in questions.move(fromOffsets: from, toOffset: to) }
                        .onDelete { offsets in questions.remove(atOffsets: offsets) }
                    }
                    .listStyle(.plain)
                    .scrollContentBackground(.hidden)
                    .scrollDisabled(true)
                    .environment(\.editMode, $questionsEditMode)
                    .frame(height: questionRowHeight * CGFloat(questions.count))
                }
                if questions.count < GVBookingQuestion.maxCount {
                    Button {
                        editingQuestion = GVQuestionDraft(question: nil)
                    } label: {
                        Label("Frage hinzufügen", systemImage: "plus")
                            .font(GVStyle.font(15, .semibold))
                            .foregroundStyle(GVStyle.accent)
                            .frame(minHeight: 36)
                    }
                    .buttonStyle(.plain)
                } else {
                    Text("Höchstens \(GVBookingQuestion.maxCount) Fragen.")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                }
            }
            .gvGlassCard(cornerRadius: 18, padding: 14)
        }
    }

    private func questionRow(_ question: GVBookingQuestion) -> some View {
        Button {
            editingQuestion = GVQuestionDraft(question: question)
        } label: {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(question.label)
                        .font(GVStyle.font(15, .semibold))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                    Text(GVBookingQuestion.kindLabel(question.kind) + (question.required ? " · Pflicht" : ""))
                        .font(GVStyle.font(12, relativeTo: .caption))
                        .foregroundStyle(GVStyle.muted)
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
                if !questionsEditMode.isEditing {
                    Image(systemName: "chevron.right")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(GVStyle.muted)
                        .accessibilityHidden(true)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Bearbeiten. Zum Löschen nach links wischen.")
    }

    /// Leer oder https-Link mit Host.
    static func isValidMeetingURL(_ text: String) -> Bool {
        guard !text.isEmpty else { return true }
        guard text.lowercased().hasPrefix("https://"), text.count <= 500, !text.contains(" "),
              let url = URL(string: text), let host = url.host, host.contains(".") else { return false }
        return true
    }

    private func field<Content: View>(_ label: String, symbol: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            GVFieldLabel(text: label, symbol: symbol)
            content()
        }
    }

    private func prepare() {
        guard !prepared else { return }
        prepared = true
        guard let editing else { return }
        title = editing.title
        details = editing.description
        duration = GVBookingType.durations.contains(editing.durationMin) ? editing.durationMin : 30
        online = editing.isOnline
        location = editing.location ?? ""
        price = editing.priceCents.map { cents in
            cents % 100 == 0 ? String(cents / 100) : String(format: "%.2f", Double(cents) / 100).replacingOccurrences(of: ".", with: ",")
        } ?? ""
        active = editing.active
        meetingUrl = editing.meetingUrl ?? ""
        slotStep = editing.slotStepMin
        bufferBefore = GVBookingType.buffers.contains(editing.bufferBeforeMin) ? editing.bufferBeforeMin : 0
        bufferAfter = GVBookingType.buffers.contains(editing.bufferAfterMin) ? editing.bufferAfterMin : 0
        requiresApproval = editing.requiresApproval ?? false
        askPhone = editing.askPhone
        questions = editing.questions
        publicLink = editing.publicLink ?? false
    }

    private func save() async {
        guard let cents = priceCents else {
            errorText = "Gib den Preis als Zahl ein, z. B. 49 oder 49,90."
            return
        }
        let place = location.trimmingCharacters(in: .whitespacesAndNewlines)
        if !online && place.isEmpty {
            errorText = "Wo findet der Termin statt? Trag einen Ort ein."
            return
        }
        let link = meetingUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        if showsCalendly && online && !Self.isValidMeetingURL(link) {
            meetingError = "Das sieht nicht nach einem Link aus. Er muss mit https:// beginnen."
            return
        }
        var input = GVBookingTypeInput(title: trimmedTitle,
                                       description: details.trimmingCharacters(in: .whitespacesAndNewlines),
                                       durationMin: duration,
                                       mode: online ? "online" : "onsite",
                                       location: online ? nil : place,
                                       priceCents: cents,
                                       active: active)
        // Bei bestehenden Arten eines älteren Servers die Standardwerte senden (die er ohnehin ignoriert).
        input.meetingUrl = online && !link.isEmpty ? link : nil
        input.slotStepMin = slotStep
        input.bufferBeforeMin = bufferBefore
        input.bufferAfterMin = bufferAfter
        input.requiresApproval = requiresApproval
        input.askPhone = askPhone
        input.questions = questions
        input.publicLink = publicLink
        saving = true
        defer { saving = false }
        do {
            try await session.withAccess { token in
                if let editing {
                    try await session.api.goVitalUpdateBookingType(typeId: editing.id, input: input, token: token)
                } else {
                    try await session.api.goVitalCreateBookingType(communityId: communityId, input: input, token: token)
                }
            }
            onSaved()
            dismiss()
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func delete() async {
        guard let editing else { return }
        saving = true
        defer { saving = false }
        do {
            try await session.withAccess { token in
                try await session.api.goVitalDeleteBookingType(typeId: editing.id, token: token)
            }
            onSaved()
            dismiss()
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Für das Fragen-Blatt: nil = neue Frage.
struct GVQuestionDraft: Identifiable {
    let question: GVBookingQuestion?
    let id = UUID()
}

/// Blatt „Frage hinzufügen“ / „Frage bearbeiten“.
struct GVQuestionSheet: View {
    @Environment(\.dismiss) private var dismiss

    let question: GVBookingQuestion?
    let onSave: (GVBookingQuestion) -> Void

    static let maxOptions = 6
    static let optionLimit = 60

    @State private var label = ""
    @State private var kind = "short"
    @State private var options: [String] = ["", ""]
    @State private var required = false
    @State private var prepared = false

    private var trimmedLabel: String { label.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var cleanOptions: [String] {
        var seen = Set<String>()
        return options.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty && seen.insert($0).inserted }
    }
    private var canSave: Bool { !trimmedLabel.isEmpty && (kind != "choice" || cleanOptions.count >= 2) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 8) {
                        GVFieldLabel(text: "Frage", symbol: "questionmark.bubble")
                        TextField("z. B. Woran arbeitest du gerade?", text: $label, axis: .vertical)
                            .lineLimit(1...3)
                            .gvField()
                            .onChange(of: label) { _, value in if value.count > 200 { label = String(value.prefix(200)) } }
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        GVFieldLabel(text: "Typ", symbol: "list.bullet")
                        GVFlowLayout(spacing: 8) {
                            ForEach(GVBookingQuestion.kinds, id: \.self) { value in
                                GVChip(title: GVBookingQuestion.kindLabel(value), selected: kind == value) { kind = value }
                            }
                        }
                    }
                    if kind == "choice" {
                        VStack(alignment: .leading, spacing: 8) {
                            GVFieldLabel(text: "Optionen", symbol: "checklist")
                            ForEach(options.indices, id: \.self) { index in
                                HStack(spacing: 8) {
                                    TextField("Option \(index + 1)", text: optionBinding(index))
                                        .gvField()
                                    if options.count > 2 {
                                        Button {
                                            options.remove(at: index)
                                        } label: {
                                            Image(systemName: "minus.circle.fill")
                                                .font(.system(size: 20))
                                                .foregroundStyle(Color(hex: 0xD9706B))
                                                .frame(minWidth: 44, minHeight: 44)
                                        }
                                        .buttonStyle(.plain)
                                        .accessibilityLabel("Option \(index + 1) entfernen")
                                    }
                                }
                            }
                            if options.count < Self.maxOptions {
                                Button {
                                    options.append("")
                                } label: {
                                    Label("Option", systemImage: "plus")
                                        .font(GVStyle.font(15, .semibold))
                                        .foregroundStyle(GVStyle.accent)
                                        .frame(minHeight: 36)
                                }
                                .buttonStyle(.plain)
                            }
                            Text("Mindestens 2, höchstens \(Self.maxOptions) Optionen.")
                                .font(GVStyle.font(13))
                                .foregroundStyle(GVStyle.muted)
                        }
                    }
                    Toggle(isOn: $required) {
                        Text("Pflichtfeld")
                            .font(GVStyle.font(16, .medium))
                            .foregroundStyle(GVStyle.text)
                    }
                    .tint(GVStyle.accent)
                    .gvGlassCard(cornerRadius: 18, padding: 14)

                    Button("Frage speichern") {
                        onSave(GVBookingQuestion(id: question?.id ?? GVBookingQuestion.newId(), label: trimmedLabel, kind: kind,
                                                 options: kind == "choice" ? cleanOptions : [], required: required))
                        dismiss()
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(!canSave)
                }
                .padding(18)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(GVBackground())
            .navigationTitle(question == nil ? "Frage hinzufügen" : "Frage bearbeiten")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
            .onAppear {
                guard !prepared else { return }
                prepared = true
                guard let question else { return }
                label = question.label
                kind = question.kind
                options = question.options.count >= 2 ? question.options : question.options + Array(repeating: "", count: 2 - question.options.count)
                required = question.required
            }
        }
        .tint(GVStyle.accent)
    }

    private func optionBinding(_ index: Int) -> Binding<String> {
        Binding(get: { options.indices.contains(index) ? options[index] : "" },
                set: { value in
                    if options.indices.contains(index) { options[index] = String(value.prefix(Self.optionLimit)) }
                })
    }
}
