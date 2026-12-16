import SwiftUI

/// Einstellungen einer Community für Admins, im Aufbau wie die Systemeinstellungen:
/// Banner und Logo, Tarif, Allgemein, Kanäle, automatische News, Mitglieder, Beitritt, Regeln,
/// Pause, Export und Gefahrenzone. „Sichern“ speichert alles auf einmal, Kanäle sofort.
struct CommunitySettingsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let store: MemberCommunityStore
    let settings: MemberCommunity.Settings
    let onSaved: () -> Void
    /// Die Community ist gelöscht: die Innenansicht schließt sich.
    var onDeleted: () -> Void = {}

    private var communityId: String { store.id }

    @State private var name = ""
    @State private var about = ""
    @State private var category = ""
    @State private var tags: [String] = []
    @State private var newTag = ""
    @State private var askTag = false
    @State private var usage: CommunityUsage?
    @State private var news: CommunityNewsSetup?
    @State private var newsDraft: CommunityNewsSetup.News?
    @State private var adminCount: Int?
    @State private var welcome = ""
    @State private var rules = ""
    @State private var approval = true
    @State private var questions: [String] = []
    @State private var linksAdminsOnly = false
    @State private var noMemberDms = false
    @State private var pauseReason = ""
    @State private var isSaving = false
    @State private var isExporting = false
    @State private var exportURL: URL?
    @State private var errorText: String?
    @State private var askDelete = false
    @State private var isDeleting = false
    /// Die Felder werden nur beim ersten Öffnen gefüllt, sonst überschreibt die Rückkehr aus einer Unteransicht die Eingaben.
    @State private var didFill = false

    var body: some View {
        Form {
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            brandSection
            if let usage {
                Section("Tarif und Limits") { CommunityPlanCard(usage: usage) }
            }
            generalSection
            channelSection
            if let news, news.available, newsDraft != nil {
                newsSection(news)
            }
            memberSection
            welcomeSection
            rulesSection
            pauseSection
            exportSection
            if settings.canDelete {
                dangerSection
            }
        }
        .navigationTitle("Einstellungen")
        .navigationBarBackButtonHidden(true)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Abbrechen") { dismiss() }
                    .disabled(isSaving)
            }
            ToolbarItem(placement: .confirmationAction) {
                if isSaving {
                    ProgressView()
                } else {
                    Button("Sichern") { Task { await save() } }
                        .fontWeight(.semibold)
                        .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .alert("Thema hinzufügen", isPresented: $askTag) {
            TextField("z. B. launch", text: $newTag)
                .textInputAutocapitalization(.never)
            Button("Hinzufügen") { addTag() }
            Button("Abbrechen", role: .cancel) { newTag = "" }
        }
        .confirmationDialog("Community wirklich löschen?", isPresented: $askDelete, titleVisibility: .visible) {
            Button("Sofort endgültig löschen", role: .destructive) { Task { await deleteCommunity(permanent: true) } }
            Button("In den Papierkorb (30 Tage)") { Task { await deleteCommunity(permanent: false) } }
            Button("Abbrechen", role: .cancel) {}
        } message: {
            Text("Sie verschwindet in beiden Fällen sofort für alle. „Sofort endgültig löschen“ entfernt sie mit allen Beiträgen, das lässt sich nicht rückgängig machen. Im Papierkorb kannst du sie 30 Tage lang noch wiederherstellen oder herunterladen.")
        }
        .task { await loadExtras() }
        .onAppear {
            guard !didFill else { return }
            didFill = true
            fill()
        }
    }

    // MARK: - Abschnitte

    private var brandSection: some View {
        Section {
            CommunityBrandCard(store: store, name: displayName)
                .listRowInsets(EdgeInsets())
                .listRowBackground(Color.clear)
        } header: {
            Text(displayName)
                .font(.system(.footnote, design: .monospaced))
                .textCase(nil)
        } footer: {
            Text("Banner wird auf 1500 × 500 px zugeschnitten, das Logo auf 256 × 256 px.")
        }
    }

    private var generalSection: some View {
        Section("Allgemein") {
            labeledField("Name") {
                TextField("Name der Community", text: $name)
            }
            labeledField("Beschreibung") {
                TextField("Worum geht es?", text: $about, axis: .vertical).lineLimit(2...6)
            }
            SettingsIconRow(symbol: "tag.fill", tint: .yellow, title: "Kategorie") {
                TextField("z. B. Business", text: $category)
                    .multilineTextAlignment(.trailing)
                    .foregroundStyle(Theme.muted)
            }
            VStack(alignment: .leading, spacing: 10) {
                SettingsIconRow(symbol: "number", tint: .blue, title: "Themen") { EmptyView() }
                TagFlowLayout(spacing: 8) {
                    ForEach(tags, id: \.self) { tag in
                        HStack(spacing: 6) {
                            Text("#\(tag)").font(.footnote.weight(.medium))
                            Button {
                                tags.removeAll { $0 == tag }
                            } label: {
                                Image(systemName: "xmark").font(.caption2.weight(.bold))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Thema \(tag) entfernen")
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(Color.primary.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                    }
                    if tags.count < 12 {
                        Button("Thema hinzufügen") { askTag = true }
                            .font(.footnote)
                            .buttonStyle(.plain)
                            .foregroundStyle(Theme.muted)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .overlay(RoundedRectangle(cornerRadius: 8)
                                .strokeBorder(style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
                                .foregroundStyle(Theme.muted.opacity(0.6)))
                    }
                }
                .padding(.leading, 40)
            }
        }
    }

    private var channelSection: some View {
        Section {
            ForEach(Array(store.channels.enumerated()), id: \.element.id) { index, channel in
                NavigationLink {
                    ChannelEditView(store: store, channel: channel, newsChannel: isNewsChannel(channel))
                } label: {
                    SettingsIconRow(symbol: "number", tint: Self.channelTints[index % Self.channelTints.count],
                                    title: channel.name, subtitle: accessText(channel)) { EmptyView() }
                }
            }
            NavigationLink {
                ChannelEditView(store: store, channel: nil, newsChannel: false)
            } label: {
                SettingsIconRow(symbol: "plus", tint: .blue, title: "Kanal hinzufügen") { EmptyView() }
            }
        } header: {
            Text("Kanäle")
        } footer: {
            Text("Pro Kanal legst du fest, wer lesen und wer schreiben darf. Der letzte Kanal bleibt bestehen.")
        }
    }

    private func newsSection(_ setup: CommunityNewsSetup) -> some View {
        let draft = Binding<CommunityNewsSetup.News>(
            get: { newsDraft ?? setup.news },
            set: { newsDraft = $0 })
        return Section {
            SettingsIconRow(symbol: "newspaper.fill", tint: .orange, title: "News automatisch posten",
                            subtitle: "Neue Beiträge aus deinen Themen") {
                Toggle("News automatisch posten", isOn: draft.enabled).labelsHidden().tint(.green)
            }
            if draft.wrappedValue.enabled {
                SettingsIconRow(symbol: "number", tint: .blue, title: "Kanal") {
                    Picker("Kanal", selection: Binding(get: { draft.wrappedValue.channelId ?? "" },
                                                        set: { draft.wrappedValue.channelId = $0.isEmpty ? nil : $0 })) {
                        Text("Wählen").tag("")
                        ForEach(store.channels) { Text("# \($0.name)").tag($0.id) }
                    }
                    .labelsHidden()
                }
                NavigationLink {
                    NewsTopicsView(topics: setup.topics, selected: draft.topics)
                } label: {
                    SettingsIconRow(symbol: "sparkles", tint: .purple, title: "Themen der News",
                                    value: "\(draft.wrappedValue.topics.count) gewählt") { EmptyView() }
                }
                SettingsIconRow(symbol: "globe", tint: .green, title: "Sprache") {
                    Picker("Sprache", selection: draft.language) {
                        Text("Deutsch").tag("de")
                        Text("Englisch").tag("en")
                    }
                    .labelsHidden()
                }
                SettingsIconRow(symbol: "calendar", tint: .purple, title: "Beiträge pro Tag") {
                    CountStepper(value: draft.postsPerDay, range: 1...5)
                }
                NavigationLink {
                    NewsFeedsView(feeds: draft.feeds)
                } label: {
                    SettingsIconRow(symbol: "dot.radiowaves.up.forward", tint: .orange, title: "Eigene Feeds",
                                    value: draft.wrappedValue.feeds.isEmpty ? "Optional" : "\(draft.wrappedValue.feeds.count)") {
                        EmptyView()
                    }
                }
            }
        } header: {
            Text("Automatische News")
        }
    }

    private var memberSection: some View {
        Section {
            NavigationLink {
                InviteLinksView(communityId: communityId)
            } label: {
                SettingsIconRow(symbol: "person.badge.plus", tint: .green, title: "Mitglieder einladen") { EmptyView() }
            }
            NavigationLink {
                DefaultPermissionsView(store: store)
            } label: {
                SettingsIconRow(symbol: "person.fill.checkmark", tint: .blue, title: "Standard-Rechte für Mitglieder",
                                subtitle: "Gelten beim Beitritt in allen Kanälen") { EmptyView() }
            }
            NavigationLink {
                CommunityMembersManageView(communityId: communityId, isAdmin: true)
            } label: {
                SettingsIconRow(symbol: "shield.fill", tint: .indigo, title: "Rollen und Admins",
                                value: adminCount.map { $0 == 1 ? "1 Admin" : "\($0) Admins" }) { EmptyView() }
            }
            SettingsIconRow(symbol: "lock.fill", tint: .yellow, title: "Beitrittsanfragen prüfen") {
                Toggle("Beitrittsanfragen prüfen", isOn: $approval).labelsHidden().tint(.green)
            }
            if approval {
                ForEach(questions.indices, id: \.self) { index in
                    TextField("Frage \(index + 1)", text: $questions[index])
                }
                .onDelete { offsets in
                    // Mindestens eine Frage bleibt, das verlangt der Server.
                    if questions.count > offsets.count { questions.remove(atOffsets: offsets) }
                }
                .deleteDisabled(questions.count <= 1)
                if questions.count < 5 {
                    Button("Frage hinzufügen") { questions.append("") }
                }
            }
        } header: {
            Text("Mitglieder")
        } footer: {
            Text(approval
                 ? "Neue Leute beantworten erst deine Fragen. Du oder ein Moderator schaltet sie dann frei."
                 : "Wer einen Einladungslink hat, ist sofort dabei.")
        }
    }

    private var welcomeSection: some View {
        Section {
            TextField("Willkommensnachricht", text: $welcome, axis: .vertical).lineLimit(2...6)
            TextField("Unsere Regeln", text: $rules, axis: .vertical).lineLimit(3...10)
        } header: {
            Text("Willkommen und Regeln")
        } footer: {
            Text("Sehen alle, die eingeladen werden, schon vor dem Beitritt.")
        }
    }

    private var rulesSection: some View {
        Section {
            SettingsIconRow(symbol: "link", tint: .blue, title: "Links nur von Admins") {
                Toggle("Links nur von Admins", isOn: $linksAdminsOnly).labelsHidden().tint(.green)
            }
            SettingsIconRow(symbol: "bubble.left.and.bubble.right.fill", tint: .pink, title: "Keine Privatnachrichten",
                            subtitle: "zwischen Mitgliedern") {
                Toggle("Keine Privatnachrichten zwischen Mitgliedern", isOn: $noMemberDms).labelsHidden().tint(.green)
            }
        } header: {
            Text("Regeln in der App")
        } footer: {
            Text("Admins und Moderatoren können Mitglieder immer anschreiben, und Mitglieder können antworten.")
        }
    }

    private var pauseSection: some View {
        Section {
            if settings.isPaused {
                if !settings.statusReason.isEmpty {
                    Text("Pausiert: \(settings.statusReason)")
                }
                Button("Pause beenden") { Task { await setPaused(false) } }
            } else {
                TextField("Grund (sehen nur Admins)", text: $pauseReason)
                Button("Community pausieren", role: .destructive) { Task { await setPaused(true) } }
            }
        } header: {
            Text("Pause")
        } footer: {
            Text("In der Pause kann nur noch gelesen werden. Mitglieder sehen einen neutralen Hinweis.")
        }
    }

    private var exportSection: some View {
        Section {
            Button {
                Task { await export() }
            } label: {
                SettingsIconRow(symbol: "arrow.down.doc.fill", tint: .teal, title: "Inhalte herunterladen") {
                    if isExporting { ProgressView() }
                }
            }
            .buttonStyle(.plain)
            .disabled(isExporting)
            if let exportURL {
                ShareLink(item: exportURL) { Label("ZIP sichern oder teilen", systemImage: "square.and.arrow.up") }
            }
        } header: {
            Text("Export")
        } footer: {
            Text("Beiträge, Kommentare, Bilder und Videos und die Namen der Mitglieder. Ohne Handynummern und Kontodaten.")
        }
    }

    private var dangerSection: some View {
        Section {
            Button {
                askDelete = true
            } label: {
                SettingsIconRow(symbol: "trash.fill", tint: .red, title: "Community löschen", titleColor: .red) {
                    if isDeleting { ProgressView() }
                }
            }
            .buttonStyle(.plain)
            .disabled(isDeleting)
        } header: {
            Text("Gefahrenzone")
        } footer: {
            Text("Die Community verschwindet sofort für alle. Du wählst, ob sie gleich endgültig gelöscht wird oder 30 Tage im Papierkorb bleibt, wo du sie wiederherstellen und herunterladen kannst.")
        }
    }

    // MARK: - Hilfen

    private static let channelTints: [Color] = [.blue, .yellow, .green, .pink, .purple, .orange]

    private var displayName: String {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? settings.name : trimmed
    }

    private func isNewsChannel(_ channel: MemberCommunity.Channel) -> Bool {
        guard let current = news?.news, current.enabled else { return false }
        return current.channelId == channel.id
    }

    private func accessText(_ channel: MemberCommunity.Channel) -> String {
        let write = isNewsChannel(channel) ? "Automatisch" : ChannelRole.label(channel.postRole ?? "member")
        return "Lesen \(ChannelRole.label(channel.readRole ?? "member")) · Schreiben \(write)"
    }

    private func labeledField<Content: View>(_ label: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.caption).foregroundStyle(Theme.muted)
            content().font(.body.weight(.medium))
        }
    }

    private func addTag() {
        let tag = newTag.trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: "#"))
            .prefix(40)
        newTag = ""
        guard !tag.isEmpty, !tags.contains(where: { $0.caseInsensitiveCompare(String(tag)) == .orderedSame }), tags.count < 12 else { return }
        tags.append(String(tag))
    }

    private func fill() {
        name = settings.name
        about = settings.description
        category = settings.category
        tags = settings.tags
        welcome = settings.welcomeMessage
        rules = settings.rules
        approval = settings.joinPolicy == "approval"
        questions = settings.joinQuestions.isEmpty ? ["Name", "Wie bist du zur Einladung gekommen?"] : settings.joinQuestions
        linksAdminsOnly = settings.linksAdminsOnly
        noMemberDms = settings.noMemberDms
    }

    /// Tarif, News und Zahl der Admins. Was nicht lädt, bleibt einfach weg.
    private func loadExtras() async {
        usage = try? await session.withAccess { token in
            try await session.api.communityUsage(communityId: communityId, token: token)
        }
        news = try? await session.withAccess { token in
            try await session.api.communityNews(communityId: communityId, token: token)
        }
        if newsDraft == nil { newsDraft = news?.news }
        if let members = try? await session.withAccess({ token in
            try await session.api.communityMembers(communityId: communityId, token: token)
        }) {
            adminCount = members.filter { $0.role == "owner" }.count
        }
    }

    // MARK: - Aktionen

    private func save() async {
        isSaving = true
        defer { isSaving = false }
        let cleanQuestions = questions.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanAbout = about.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanCategory = category.trimmingCharacters(in: .whitespacesAndNewlines)
        var change = CommunitySettingsChange(
            name: cleanName == settings.name ? nil : cleanName,
            description: cleanAbout == settings.description ? nil : cleanAbout,
            category: cleanCategory == settings.category ? nil : cleanCategory,
            tags: tags == settings.tags ? nil : tags,
            welcomeMessage: welcome.trimmingCharacters(in: .whitespacesAndNewlines),
            rules: rules.trimmingCharacters(in: .whitespacesAndNewlines),
            joinPolicy: approval ? "approval" : "open",
            linksAdminsOnly: linksAdminsOnly,
            noMemberDms: noMemberDms)
        if approval && !cleanQuestions.isEmpty { change.joinQuestions = cleanQuestions }
        if let draft = newsDraft, draft.enabled, draft.channelId == nil {
            errorText = "Wähle einen Kanal für die News."
            return
        }
        do {
            try await session.withAccess { token in
                try await session.api.updateCommunitySettings(communityId: communityId, changes: change, token: token)
            }
            if let draft = newsDraft, draft != news?.news {
                try await session.withAccess { token in
                    try await session.api.saveCommunityNews(communityId: communityId, settings: draft, token: token)
                }
            }
            errorText = nil
            onSaved()
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func setPaused(_ paused: Bool) async {
        do {
            try await session.withAccess { token in
                try await session.api.setCommunityPaused(communityId: communityId, paused: paused,
                                                         reason: pauseReason.trimmingCharacters(in: .whitespacesAndNewlines),
                                                         token: token)
            }
            onSaved()
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func export() async {
        isExporting = true
        defer { isExporting = false }
        do {
            exportURL = try await session.withAccess { token in
                try await session.api.downloadCommunityExport(communityId: communityId, token: token)
            }
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func deleteCommunity(permanent: Bool) async {
        guard !isDeleting else { return }
        isDeleting = true
        defer { isDeleting = false }
        do {
            try await session.withAccess { token in
                try await session.api.deleteCommunity(communityId: communityId, permanent: permanent, token: token)
            }
            dismiss()
            onDeleted()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Rollen eines Kanals in Worten.
enum ChannelRole {
    static let all = ["member", "moderator", "owner"]

    static func label(_ role: String) -> String {
        switch role {
        case "owner": return "Admins"
        case "moderator": return "Moderatoren"
        default: return "Alle"
        }
    }
}

/// Zeile wie in den Systemeinstellungen: farbiges Symbol, Titel, optional Untertitel und Wert, rechts eigener Inhalt.
struct SettingsIconRow<Trailing: View>: View {
    let symbol: String
    let tint: Color
    let title: String
    var subtitle: String?
    var value: String?
    var titleColor: Color = .primary
    @ViewBuilder var trailing: () -> Trailing

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 28, height: 28)
                .background(tint, in: RoundedRectangle(cornerRadius: 7))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.body.weight(.medium)).foregroundStyle(titleColor)
                if let subtitle {
                    Text(subtitle)
                        .font(.system(.caption, design: .monospaced))
                        .foregroundStyle(Theme.muted)
                }
            }
            Spacer(minLength: 8)
            if let value {
                Text(value).foregroundStyle(Theme.muted)
            }
            trailing()
        }
        .contentShape(Rectangle())
    }
}

/// „−  3  +“ in einer Kapsel.
struct CountStepper: View {
    @Binding var value: Int
    let range: ClosedRange<Int>

    var body: some View {
        HStack(spacing: 14) {
            Button { value = max(range.lowerBound, value - 1) } label: { Image(systemName: "minus") }
                .disabled(value <= range.lowerBound)
                .accessibilityLabel("Weniger")
            Text("\(value)").font(.body.monospacedDigit().weight(.semibold)).frame(minWidth: 16)
            Button { value = min(range.upperBound, value + 1) } label: { Image(systemName: "plus") }
                .disabled(value >= range.upperBound)
                .accessibilityLabel("Mehr")
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .background(Color.primary.opacity(0.08), in: Capsule())
        .accessibilityElement(children: .contain)
    }
}

/// Bricht Kapseln wie Wörter in Zeilen um.
private struct TagFlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(width: proposal.width ?? .infinity, subviews: subviews)
        let height = rows.last.map { $0.y + $0.height } ?? 0
        let width = rows.map(\.width).max() ?? 0
        return CGSize(width: proposal.width ?? width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for row in arrange(width: bounds.width, subviews: subviews) {
            var x = bounds.minX
            for index in row.items {
                let size = subviews[index].sizeThatFits(.unspecified)
                subviews[index].place(at: CGPoint(x: x, y: bounds.minY + row.y), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
        }
    }

    private struct Row { var items: [Int] = []; var y: CGFloat = 0; var width: CGFloat = 0; var height: CGFloat = 0 }

    private func arrange(width: CGFloat, subviews: Subviews) -> [Row] {
        var rows: [Row] = []
        var current = Row()
        for index in subviews.indices {
            let size = subviews[index].sizeThatFits(.unspecified)
            let needed = current.items.isEmpty ? size.width : current.width + spacing + size.width
            if needed > width, !current.items.isEmpty {
                rows.append(current)
                current = Row(y: current.y + current.height + spacing)
            }
            current.width = current.items.isEmpty ? size.width : current.width + spacing + size.width
            current.height = max(current.height, size.height)
            current.items.append(index)
        }
        if !current.items.isEmpty { rows.append(current) }
        return rows
    }
}
