import MapKit
import PhotosUI
import SwiftUI

/// Event anlegen, bearbeiten oder duplizieren: eine lange Glas-Seite, danach die Vorschau mit „Veröffentlichen“.
struct GoVitalEventFormView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(\.dismiss) private var dismiss

    let mode: GVEventFormMode
    /// Nach dem Speichern: das gespeicherte Event (Liste und Detail laden neu).
    let onSaved: (CommunityEvent) -> Void

    @State private var draft = GVEventDraft()
    @State private var didFill = false

    // Titelbild
    @State private var photoItem: PhotosPickerItem?
    @State private var localCover: UIImage?
    @State private var uploadingCover = false
    @State private var coverError: String?
    /// Der Server kennt den Upload noch nicht: Bereich ausblenden, das Event geht ohne Bild.
    @State private var coverUnavailable = false
    /// Nur das zuletzt gewählte Bild zählt; Entfernen oder eine neue Auswahl macht ältere Uploads ungültig.
    @State private var coverPick = UUID()

    @State private var showPreview = false
    @State private var showProblem = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                coverSection
                basicsSection
                kindSection
                if !community.channels.isEmpty { areaSection }
                timeSection
                placeSection
                capacitySection
                ticketSection
                agendaSection
                reminderNote

                if showProblem, let problem = draft.problem {
                    Label(problem, systemImage: "exclamationmark.circle.fill")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.orange)
                }

                Button {
                    if draft.problem == nil {
                        showPreview = true
                    } else {
                        showProblem = true
                    }
                } label: {
                    Label("Weiter zur Vorschau", systemImage: "eye")
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(uploadingCover)
            }
            .padding(18)
            .padding(.bottom, 12)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Abbrechen") { dismiss() }
            }
        }
        .navigationDestination(isPresented: $showPreview) {
            GoVitalEventPreviewView(draft: draft, mode: mode, localCover: localCover) { saved in
                onSaved(saved)
                dismiss()
            }
        }
        .onChange(of: photoItem) { _, item in
            guard let item else { return }
            Task { await pickCover(item) }
        }
        .onAppear(perform: fill)
    }

    private var title: String {
        switch mode {
        case .create: return "Neues Event"
        case .edit: return "Event bearbeiten"
        case .duplicate: return "Event duplizieren"
        }
    }

    private func fill() {
        guard !didFill else { return }
        didFill = true
        switch mode {
        case .create:
            draft = GVEventDraft()
        case .edit(let event):
            draft = GVEventDraft(event: event, duplicate: false)
        case .duplicate(let event):
            draft = GVEventDraft(event: event, duplicate: true)
        }
    }

    // MARK: Titelbild

    @ViewBuilder
    private var coverSection: some View {
        if coverUnavailable {
            Label("Titelbilder kommen in Kürze. Dein Event kannst du schon jetzt ohne Bild veröffentlichen.", systemImage: "photo")
                .font(GVStyle.font(13))
                .foregroundStyle(GVStyle.muted)
                .gvGlassCard(cornerRadius: 18, padding: 14)
        } else {
            VStack(alignment: .leading, spacing: 10) {
                ZStack {
                    GVCoverImage(urlString: draft.coverUrl, localImage: localCover, symbol: draft.kind.symbol, height: 170)
                    if uploadingCover {
                        Color.black.opacity(0.35)
                        ProgressView().tint(.white)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(alignment: .bottomTrailing) {
                    HStack(spacing: 8) {
                        if draft.coverUrl != nil || localCover != nil {
                            Button {
                                coverPick = UUID()
                                uploadingCover = false
                                draft.coverUrl = nil
                                localCover = nil
                                photoItem = nil
                                coverError = nil
                            } label: {
                                Image(systemName: "trash")
                                    .font(.system(size: 14, weight: .semibold))
                                    .foregroundStyle(.white)
                                    .frame(width: 38, height: 38)
                                    .background(.ultraThinMaterial, in: Circle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Titelbild entfernen")
                        }
                        PhotosPicker(selection: $photoItem, matching: .images) {
                            Label(draft.coverUrl == nil && localCover == nil ? "Titelbild wählen" : "Ändern", systemImage: "photo.on.rectangle")
                                .font(GVStyle.font(14, .bold, relativeTo: .subheadline))
                                .foregroundStyle(GVStyle.background)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 38)
                                .background(GVStyle.mintGradient, in: Capsule())
                        }
                        .disabled(uploadingCover)
                    }
                    .padding(12)
                }
                if let coverError {
                    Text(coverError)
                        .font(GVStyle.font(13, .medium))
                        .foregroundStyle(.orange)
                }
            }
        }
    }

    private func pickCover(_ item: PhotosPickerItem) async {
        let pick = UUID()
        coverPick = pick
        coverError = nil
        uploadingCover = true
        defer { if pick == coverPick { uploadingCover = false } }
        guard let data = try? await item.loadTransferable(type: Data.self),
              let image = UIImage(data: data),
              let jpeg = GVImageEncoding.jpeg(from: image, maxSide: 1600, maxBytes: 4 * 1024 * 1024) else {
            if pick == coverPick { coverError = "Dieses Bild lässt sich nicht verwenden. Versuch ein anderes." }
            return
        }
        guard pick == coverPick else { return }
        localCover = UIImage(data: jpeg) ?? image
        do {
            let url = try await session.withAccess { token in
                try await session.api.goVitalUploadEventCover(communityId: community.communityId, jpeg: jpeg, token: token)
            }
            // Inzwischen entfernt oder ein anderes Bild gewählt: dieses Ergebnis verwerfen.
            guard pick == coverPick else { return }
            draft.coverUrl = url
        } catch let error as AppError where error.isGoVitalMissingRoute {
            guard pick == coverPick else { return }
            localCover = nil
            draft.coverUrl = nil
            coverUnavailable = true
        } catch is CancellationError {
            if pick == coverPick { localCover = nil }
        } catch {
            guard pick == coverPick else { return }
            localCover = nil
            coverError = AppError.displayText(for: error) + " Das Event geht auch ohne Bild."
        }
    }

    // MARK: Grunddaten

    private var basicsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            GVFieldLabel(text: "Titel")
            TextField("z. B. Morgenroutine Live", text: $draft.title)
                .gvField()
            GVFieldLabel(text: "Beschreibung")
            TextField("Was erwartet die Teilnehmenden?", text: $draft.about, axis: .vertical)
                .lineLimit(3...10)
                .gvField()
                .onChange(of: draft.about) { _, value in
                    if value.count > GVEventDraft.descriptionLimit {
                        draft.about = String(value.prefix(GVEventDraft.descriptionLimit))
                    }
                }
            HStack {
                Spacer()
                Text("\(draft.fullDescription.count) / \(GVEventDraft.descriptionLimit)")
                    .font(GVStyle.font(12, .medium))
                    .monospacedDigit()
                    .foregroundStyle(draft.fullDescription.count > GVEventDraft.descriptionLimit ? .orange : GVStyle.muted)
                    .accessibilityLabel("\(draft.fullDescription.count) von \(GVEventDraft.descriptionLimit) Zeichen")
            }
        }
        .gvGlassCard()
    }

    private var kindSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Art des Events", symbol: "sparkles")
            GVFlowChips(items: GVEventKind.allCases.map { ($0.rawValue, $0.title, $0.symbol) },
                        selected: draft.kind.rawValue) { key in
                if let kind = GVEventKind(rawValue: key) {
                    draft.kind = kind
                    if kind == .challenge { draft.online = true }
                    if kind == .workshop { draft.online = false }
                }
            }
            if draft.kind == .workshop || draft.kind == .challenge {
                Picker("Ort", selection: $draft.online) {
                    Text("Vor Ort").tag(false)
                    Text("Online").tag(true)
                }
                .pickerStyle(.segmented)
            }
        }
        .gvGlassCard()
    }

    private var areaSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Bereich", symbol: "square.grid.2x2.fill")
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    GVChip(title: "Kein Bereich", selected: draft.channelId == nil) { draft.channelId = nil }
                    ForEach(community.channels) { channel in
                        GVChip(title: channel.name, symbol: GVAreaPalette.icon(for: channel),
                               selected: draft.channelId == channel.id) { draft.channelId = channel.id }
                    }
                }
            }
        }
        .gvGlassCard()
    }

    // MARK: Zeit

    private var timeSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Wann", symbol: "calendar")
            DatePicker("Datum", selection: $draft.start, in: minimumDate..., displayedComponents: draft.duration == .allDay ? [.date] : [.date, .hourAndMinute])
                .font(GVStyle.font(16))
                .foregroundStyle(GVStyle.text)
                .tint(GVStyle.mint)
            GVFieldLabel(text: "Dauer")
            GVFlowChips(items: GVEventDuration.allCases.map { ($0.rawValue, $0.title, nil) },
                        selected: draft.duration.rawValue) { key in
                if let duration = GVEventDuration(rawValue: key) {
                    draft.duration = duration
                    if duration == .custom, draft.customEnd <= draft.start {
                        draft.customEnd = draft.start.addingTimeInterval(7_200)
                    }
                }
            }
            if draft.duration == .custom {
                DatePicker("Ende", selection: $draft.customEnd, in: draft.start...)
                    .font(GVStyle.font(16))
                    .foregroundStyle(GVStyle.text)
                    .tint(GVStyle.mint)
            }
            Text(whenSummary)
                .font(GVStyle.font(13, .medium))
                .foregroundStyle(GVStyle.mint)
        }
        .gvGlassCard()
    }

    /// Beim Bearbeiten darf ein vergangener Beginn stehen bleiben.
    private var minimumDate: Date {
        mode.isEdit ? min(draft.start, .now) : .now
    }

    private var whenSummary: String {
        let start = draft.effectiveStart
        let end = draft.effectiveEnd
        let day = start.formatted(.dateTime.weekday(.wide).day().month(.wide).locale(Locale(identifier: "de_DE")))
        if draft.duration == .allDay { return "\(day), ganztägig" }
        let from = start.formatted(date: .omitted, time: .shortened)
        let sameDay = Calendar.current.isDate(start, inSameDayAs: end)
        let to = sameDay ? end.formatted(date: .omitted, time: .shortened) : EventFormat.when(end)
        return "\(day), \(from) – \(to)"
    }

    // MARK: Ort

    private var placeSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: draft.place == .both ? "Ort und Online-Link" : (draft.place == .online ? "Online-Link" : "Ort"),
                         symbol: draft.place == .online ? "video.fill" : "mappin.and.ellipse")
            if draft.needsLink {
                TextField("https://…", text: $draft.onlineUrl)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .gvField()
            }
            if draft.needsAddress {
                GVAddressSearchField(address: $draft.address, lat: $draft.lat, lng: $draft.lng,
                                     markerTitle: draft.title.isEmpty ? "Event" : draft.title)
            }
            if draft.place == .both {
                Text("Bei Hybrid steht der Online-Link in der Beschreibung, die Karte zeigt den Ort.")
                    .font(GVStyle.font(12))
                    .foregroundStyle(GVStyle.muted)
            }
        }
        .gvGlassCard()
    }

    // MARK: Plätze und Tickets

    private var capacitySection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Plätze", symbol: "person.2.fill")
            Toggle("Plätze begrenzen", isOn: $draft.limitCapacity)
                .font(GVStyle.font(16))
                .foregroundStyle(GVStyle.text)
                .tint(GVStyle.mintDeep)
            if draft.limitCapacity {
                Stepper(value: $draft.capacity, in: 1...10_000, step: draft.capacity >= 50 ? 10 : 1) {
                    Text("\(draft.capacity) Plätze")
                        .font(GVStyle.font(16, .semibold))
                        .foregroundStyle(GVStyle.text)
                }
            }
        }
        .gvGlassCard()
    }

    private var ticketSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Teilnahme", symbol: "ticket.fill")
            HStack(spacing: 8) {
                GVChip(title: "Kostenlos mit Zusage", selected: !draft.paid) { draft.paid = false }
                GVChip(title: "Mit Tickets", selected: draft.paid) {
                    draft.paid = true
                    if draft.tickets.isEmpty {
                        draft.tickets = [GVTicketDraft(serverId: nil, name: "Standard", priceText: "", quantityText: "")]
                    }
                }
            }
            if draft.paid {
                ForEach($draft.tickets) { $ticket in
                    VStack(spacing: 8) {
                        HStack {
                            TextField("Name, z. B. Early Bird", text: $ticket.name)
                                .gvField()
                            Button {
                                draft.tickets.removeAll { $0.id == ticket.id }
                            } label: {
                                Image(systemName: "minus.circle.fill")
                                    .font(.system(size: 22))
                                    .foregroundStyle(.red.opacity(0.85))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Ticketart entfernen")
                        }
                        HStack(spacing: 8) {
                            HStack(spacing: 4) {
                                TextField("Preis (0 = gratis)", text: $ticket.priceText)
                                    .keyboardType(.decimalPad)
                                Text("€").foregroundStyle(GVStyle.muted)
                            }
                            .gvField()
                            TextField("Menge (leer = offen)", text: $ticket.quantityText)
                                .keyboardType(.numberPad)
                                .gvField()
                        }
                    }
                    .padding(10)
                    .background(Color.white.opacity(0.03), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                if draft.tickets.count < 10 {
                    Button {
                        draft.tickets.append(GVTicketDraft(serverId: nil, name: "", priceText: "", quantityText: ""))
                    } label: {
                        Label("Ticketart hinzufügen", systemImage: "plus.circle.fill")
                            .font(GVStyle.font(15, .semibold))
                            .foregroundStyle(GVStyle.mint)
                    }
                    .buttonStyle(.plain)
                }
                Text("Bezahlt wird sicher über Stripe. Bezahlte Tickets gehen erst, wenn ein Admin unter „Events & Partner → Auszahlungen“ Stripe verbunden hat.")
                    .font(GVStyle.font(12))
                    .foregroundStyle(GVStyle.muted)
            } else {
                Text("Mitglieder sagen mit einem Tipp zu. Ohne Tickets und ohne Kosten.")
                    .font(GVStyle.font(12))
                    .foregroundStyle(GVStyle.muted)
            }
        }
        .gvGlassCard()
    }

    // MARK: Ablauf

    private var agendaSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Ablauf", symbol: "list.bullet")
            ForEach($draft.agenda) { $item in
                let index = draft.agenda.firstIndex { $0.id == item.id } ?? 0
                HStack(spacing: 8) {
                    DatePicker("Uhrzeit", selection: $item.time, displayedComponents: .hourAndMinute)
                        .labelsHidden()
                        .tint(GVStyle.mint)
                    TextField("Programmpunkt", text: $item.title)
                        .gvField()
                    VStack(spacing: 2) {
                        Button { move(index, by: -1) } label: { Image(systemName: "chevron.up") }
                            .disabled(index == 0)
                            .accessibilityLabel("Nach oben")
                        Button { move(index, by: 1) } label: { Image(systemName: "chevron.down") }
                            .disabled(index == draft.agenda.count - 1)
                            .accessibilityLabel("Nach unten")
                    }
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(GVStyle.muted)
                    .buttonStyle(.plain)
                    Button {
                        draft.agenda.removeAll { $0.id == item.id }
                    } label: {
                        Image(systemName: "minus.circle.fill")
                            .font(.system(size: 20))
                            .foregroundStyle(.red.opacity(0.85))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Punkt entfernen")
                }
            }
            if draft.agenda.count < 30 {
                Button {
                    let last = draft.agenda.last?.time ?? draft.effectiveStart.addingTimeInterval(-1_800)
                    draft.agenda.append(GVAgendaDraft(time: last.addingTimeInterval(1_800), title: ""))
                } label: {
                    Label("Punkt hinzufügen", systemImage: "plus.circle.fill")
                        .font(GVStyle.font(15, .semibold))
                        .foregroundStyle(GVStyle.mint)
                }
                .buttonStyle(.plain)
            }
        }
        .gvGlassCard()
    }

    private func move(_ index: Int, by offset: Int) {
        let target = index + offset
        guard draft.agenda.indices.contains(index), draft.agenda.indices.contains(target) else { return }
        draft.agenda.swapAt(index, target)
    }

    private var reminderNote: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "bell.badge.fill")
                .foregroundStyle(GVStyle.mint)
                .accessibilityHidden(true)
            Text("Alle, die zugesagt oder ein Ticket haben, werden automatisch 24 Stunden und 1 Stunde vorher erinnert.")
                .font(GVStyle.font(13))
                .foregroundStyle(GVStyle.muted)
        }
        .gvGlassCard(cornerRadius: 18, padding: 14)
    }
}

/// Chips, die umbrechen, wenn die Zeile voll ist.
struct GVFlowChips: View {
    let items: [(key: String, title: String, symbol: String?)]
    let selected: String
    let onSelect: (String) -> Void

    var body: some View {
        GVFlowLayout(spacing: 8) {
            ForEach(items, id: \.key) { item in
                GVChip(title: item.title, symbol: item.symbol, selected: item.key == selected) { onSelect(item.key) }
            }
        }
    }
}

/// Einfaches Fließ-Layout: Elemente nebeneinander, Umbruch bei voller Breite.
struct GVFlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0
        var maxX: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > 0, x + size.width > width {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            x += size.width + spacing
            maxX = max(maxX, x - spacing)
            rowHeight = max(rowHeight, size.height)
        }
        return CGSize(width: proposal.width ?? maxX, height: y + rowHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX
        var y = bounds.minY
        var rowHeight: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > bounds.minX, x + size.width > bounds.maxX {
                x = bounds.minX
                y += rowHeight + spacing
                rowHeight = 0
            }
            view.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
        }
    }
}

// MARK: - Vorschau

/// Die Detailseite, wie Mitglieder sie sehen, mit „Veröffentlichen“ bzw. „Änderungen speichern“.
struct GoVitalEventPreviewView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    let draft: GVEventDraft
    let mode: GVEventFormMode
    let localCover: UIImage?
    let onSaved: (CommunityEvent) -> Void

    @State private var saving = false
    @State private var errorText: String?

    private var event: CommunityEvent {
        if case .edit(let original) = mode {
            var preview = draft.previewEvent(communityId: community.communityId, id: original.id)
            preview.counts = original.counts
            return preview
        }
        return draft.previewEvent(communityId: community.communityId, id: "preview")
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Label("Vorschau – so sehen Mitglieder dein Event", systemImage: "eye")
                    .font(GVStyle.font(13, .semibold))
                    .foregroundStyle(GVStyle.gold)

                GVEventSummary(event: event, localCover: localCover)
                GVParticipationPreview(event: event)

                if let errorText {
                    Text(errorText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                }

                Button {
                    Task { await save() }
                } label: {
                    if saving {
                        ProgressView().tint(GVStyle.background)
                    } else {
                        Text(mode.isEdit ? "Änderungen speichern" : "Veröffentlichen")
                    }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(saving)
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle("Vorschau")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func save() async {
        guard !saving else { return }
        saving = true
        defer { saving = false }
        do {
            let saved: CommunityEvent = try await session.withAccess { token in
                if case .edit(let original) = mode {
                    return try await session.api.goVitalUpdateEvent(eventId: original.id, input: draft.input(forUpdate: true), token: token)
                }
                return try await session.api.goVitalCreateEvent(communityId: community.communityId,
                                                                input: draft.input(forUpdate: false), token: token)
            }
            onSaved(saved)
            GVEventSignals.postChanged(communityId: saved.communityId)
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Teilnahme in der Vorschau: zeigt Zusage oder Tickets, ohne etwas auszulösen.
struct GVParticipationPreview: View {
    let event: CommunityEvent

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if event.hasTickets {
                GVFieldLabel(text: "Tickets", symbol: "ticket.fill")
                ForEach(event.ticketTypes) { type in
                    GVTicketTypeRow(type: type, busy: true) {}
                }
            } else {
                GVFieldLabel(text: "Bist du dabei?", symbol: "hand.raised.fill")
                HStack(spacing: 8) {
                    GVChip(title: "Dabei", selected: false) {}
                    GVChip(title: "Vielleicht", selected: false) {}
                    GVChip(title: "Nein", selected: false) {}
                }
                .allowsHitTesting(false)
            }
        }
        .gvGlassCard()
    }
}
