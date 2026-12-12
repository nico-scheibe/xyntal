import SwiftUI

// Werkzeuge rund um eine Community: Mitteilungen (alle), Freigaben, Meldungen und Mitglieder (Moderatoren und Admins),
// Einladungslinks und Einstellungen (nur Admins). Der Server prüft jede Aktion selbst noch einmal.

// MARK: - Mitteilungen pro Themenbereich

struct CommunityNotificationSettingsView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String

    @State private var settings: CommunityNotificationSettings?
    @State private var errorText: String?

    var body: some View {
        Form {
            if let settings {
                if settings.everything {
                    Section {
                        Text("Als Admin bekommst du jede Mitteilung aus allen Bereichen.")
                    }
                } else {
                    Section {
                        ForEach(settings.channels) { channel in
                            Picker(selection: binding(for: channel)) {
                                ForEach(NotificationLevel.allCases) { level in
                                    Text(level.title).tag(level)
                                }
                            } label: {
                                Text(verbatim: channel.name)
                            }
                        }
                    } footer: {
                        Text("Wähle pro Bereich, wann dein Handy sich meldet.")
                    }
                }
            } else if errorText == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
        }
        .navigationTitle("Mitteilungen")
        .task { await load() }
    }

    private func binding(for channel: CommunityNotificationSettings.Channel) -> Binding<NotificationLevel> {
        Binding(
            get: { NotificationLevel(rawValue: channel.level) ?? .all },
            set: { level in Task { await set(level, for: channel) } }
        )
    }

    private func load() async {
        do {
            settings = try await session.withAccess { token in
                try await session.api.communityNotificationSettings(communityId: communityId, token: token)
            }
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func set(_ level: NotificationLevel, for channel: CommunityNotificationSettings.Channel) async {
        guard var current = settings, let index = current.channels.firstIndex(where: { $0.id == channel.id }) else { return }
        let previous = current.channels[index].level
        current.channels[index].level = level.rawValue
        settings = current
        do {
            try await session.withAccess { token in
                try await session.api.setCommunityNotificationLevel(communityId: communityId, channelId: channel.channelId,
                                                                    level: level, token: token)
            }
            errorText = nil
        } catch {
            settings?.channels[index].level = previous
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Freigaben

struct JoinRequestsView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    var onChange: () -> Void = {}

    @State private var requests: [JoinRequestEntry] = []
    @State private var hasLoaded = false
    @State private var busy: Set<String> = []
    @State private var errorText: String?

    var body: some View {
        List {
            if let errorText {
                Text(errorText).foregroundStyle(.red)
            }
            if hasLoaded && requests.isEmpty {
                ContentUnavailableView("Keine offenen Anfragen", systemImage: "checkmark.circle",
                                       description: Text("Neue Anfragen erscheinen hier. Du bekommst dazu eine Mitteilung."))
            }
            ForEach(requests) { request in
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 10) {
                        AvatarView(name: request.name, avatar: request.avatar, size: 36, tone: .calm)
                        VStack(alignment: .leading) {
                            Text(verbatim: request.name).font(.headline)
                            if !request.linkLabel.isEmpty {
                                Text("über „\(request.linkLabel)“").font(.caption).foregroundStyle(Theme.muted)
                            }
                        }
                    }
                    ForEach(Array(request.answers.enumerated()), id: \.offset) { _, answer in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(verbatim: answer.question).font(.caption).foregroundStyle(Theme.muted)
                            Text(verbatim: answer.answer)
                        }
                    }
                    HStack {
                        Button("Ablehnen", role: .destructive) { Task { await decide(request, approve: false) } }
                            .buttonStyle(.bordered)
                        Spacer()
                        Button("Freigeben") { Task { await decide(request, approve: true) } }
                            .buttonStyle(.borderedProminent)
                    }
                    .disabled(busy.contains(request.id))
                }
                .padding(.vertical, 6)
            }
        }
        .navigationTitle("Anfragen")
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        do {
            requests = try await session.withAccess { token in
                try await session.api.joinRequests(communityId: communityId, token: token)
            }
            errorText = nil
        } catch {
            errorText = AppError.displayText(for: error)
        }
        hasLoaded = true
    }

    private func decide(_ request: JoinRequestEntry, approve: Bool) async {
        busy.insert(request.id)
        defer { busy.remove(request.id) }
        do {
            try await session.withAccess { token in
                try await session.api.decideJoinRequest(id: request.id, approve: approve, token: token)
            }
            requests.removeAll { $0.id == request.id }
            onChange()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Meldungen

struct CommunityReportsView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String

    @State private var reports: [CommunityReportEntry] = []
    @State private var hasLoaded = false
    @State private var errorText: String?

    var body: some View {
        List {
            if let errorText {
                Text(errorText).foregroundStyle(.red)
            }
            if hasLoaded && reports.isEmpty {
                ContentUnavailableView("Keine offenen Meldungen", systemImage: "flag")
            }
            ForEach(reports) { report in
                VStack(alignment: .leading, spacing: 6) {
                    Text("\(report.targetType == "comment" ? "Kommentar" : "Beitrag") von \(report.author)")
                        .font(.headline)
                    Text(verbatim: report.body).lineLimit(6)
                    Text("Grund: \(report.reasonTitle)").font(.subheadline)
                    if !report.details.isEmpty {
                        Text(verbatim: report.details).font(.subheadline).foregroundStyle(Theme.muted)
                    }
                    Text("Gemeldet von \(report.reporter)").font(.caption).foregroundStyle(Theme.muted)
                    HStack {
                        Button("Behalten") { Task { await resolve(report, remove: false) } }
                            .buttonStyle(.bordered)
                        Spacer()
                        Button("Entfernen", role: .destructive) { Task { await resolve(report, remove: true) } }
                            .buttonStyle(.borderedProminent)
                    }
                }
                .padding(.vertical, 6)
            }
        }
        .navigationTitle("Meldungen")
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        do {
            reports = try await session.withAccess { token in
                try await session.api.communityReports(communityId: communityId, token: token)
            }
            errorText = nil
        } catch {
            errorText = AppError.displayText(for: error)
        }
        hasLoaded = true
    }

    private func resolve(_ report: CommunityReportEntry, remove: Bool) async {
        do {
            try await session.withAccess { token in
                try await session.api.resolveCommunityReport(id: report.id, remove: remove, token: token)
            }
            reports.removeAll { $0.id == report.id }
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Mitglieder

struct CommunityMembersManageView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    let isAdmin: Bool

    @State private var members: [CommunityMemberEntry] = []
    @State private var query = ""
    @State private var removing: CommunityMemberEntry?
    @State private var errorText: String?

    private var shown: [CommunityMemberEntry] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        return q.isEmpty ? members : members.filter { $0.name.localizedCaseInsensitiveContains(q) }
    }

    var body: some View {
        List {
            if let errorText {
                Text(errorText).foregroundStyle(.red)
            }
            ForEach(shown) { member in
                HStack(spacing: 10) {
                    AvatarView(name: member.name, avatar: member.avatar, size: 32, tone: .calm)
                    Text(verbatim: member.name)
                    Spacer()
                    Text(member.roleTitle).font(.caption).foregroundStyle(Theme.muted)
                }
                .swipeActions {
                    // Moderatoren entfernen nur Mitglieder; Admins auch Moderatoren und andere Admins.
                    if member.role == "member" || isAdmin {
                        Button("Entfernen", role: .destructive) { removing = member }
                    }
                }
                .contextMenu {
                    if isAdmin {
                        if member.role != "member" {
                            Button("Zum Mitglied machen") { Task { await setRole(member, role: "member") } }
                        }
                        if member.role != "moderator" {
                            Button("Zum Moderator machen") { Task { await setRole(member, role: "moderator") } }
                        }
                        if member.role != "owner" {
                            Button("Zum Admin machen") { Task { await setRole(member, role: "owner") } }
                        }
                    }
                    if member.role == "member" || isAdmin {
                        Button("Entfernen", systemImage: "person.badge.minus", role: .destructive) { removing = member }
                    }
                }
            }
        }
        .searchable(text: $query, prompt: "Mitglied suchen")
        .navigationTitle("Mitglieder")
        .refreshable { await load() }
        .task { await load() }
        .confirmationDialog("\(removing?.name ?? "") entfernen?",
                            isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }),
                            titleVisibility: .visible) {
            Button("Entfernen", role: .destructive) {
                if let removing { Task { await remove(removing, ban: false) } }
            }
            Button("Entfernen und nicht wieder hereinlassen", role: .destructive) {
                if let removing { Task { await remove(removing, ban: true) } }
            }
            Button("Abbrechen", role: .cancel) {}
        }
    }

    private func load() async {
        do {
            members = try await session.withAccess { token in
                try await session.api.communityMembers(communityId: communityId, token: token)
            }
            errorText = nil
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func remove(_ member: CommunityMemberEntry, ban: Bool) async {
        removing = nil
        do {
            try await session.withAccess { token in
                try await session.api.removeCommunityMember(communityId: communityId, userId: member.id, ban: ban, token: token)
            }
            members.removeAll { $0.id == member.id }
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func setRole(_ member: CommunityMemberEntry, role: String) async {
        do {
            try await session.withAccess { token in
                try await session.api.setCommunityRole(communityId: communityId, userId: member.id, role: role, token: token)
            }
            await load()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Einladungslinks

struct InviteLinksView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String

    @State private var links: [InviteLink] = []
    @State private var newLabel = ""
    @State private var isCreating = false
    @State private var copiedId: String?
    @State private var errorText: String?

    var body: some View {
        List {
            Section {
                TextField("Name, z. B. „WhatsApp-Gruppe“", text: $newLabel)
                Button {
                    Task { await create() }
                } label: {
                    Label("Neuen Link erstellen", systemImage: "link.badge.plus")
                }
                .disabled(isCreating)
            } footer: {
                Text("Wer den Link öffnet, kann die App laden und beitreten. Der Name hilft dir zu sehen, woher jemand kommt.")
            }
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            Section("Deine Links") {
                ForEach(links) { link in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(verbatim: link.label.isEmpty ? "Einladungslink" : link.label).font(.headline)
                            Spacer()
                            Text(link.uses == 1 ? "1× genutzt" : "\(link.uses)× genutzt")
                                .font(.caption).foregroundStyle(Theme.muted)
                        }
                        Text(verbatim: link.url.absoluteString)
                            .font(.footnote.monospaced())
                            .foregroundStyle(link.active ? Color.primary : Theme.muted)
                            .strikethrough(!link.active)
                        if link.active {
                            HStack(spacing: 16) {
                                ShareLink(item: link.url) { Label("Teilen", systemImage: "square.and.arrow.up") }
                                Button {
                                    UIPasteboard.general.url = link.url
                                    copiedId = link.id
                                } label: {
                                    Label(copiedId == link.id ? "Kopiert" : "Kopieren", systemImage: "doc.on.doc")
                                }
                                Spacer()
                                Button("Abschalten", role: .destructive) { Task { await set(link, active: false) } }
                            }
                            .buttonStyle(.borderless)
                        } else {
                            Button("Wieder einschalten") { Task { await set(link, active: true) } }
                                .buttonStyle(.borderless)
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
        }
        .navigationTitle("Einladungslinks")
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        do {
            links = try await session.withAccess { token in
                try await session.api.inviteLinks(communityId: communityId, token: token)
            }
            errorText = nil
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func create() async {
        isCreating = true
        defer { isCreating = false }
        do {
            let link = try await session.withAccess { token in
                try await session.api.createInviteLink(communityId: communityId,
                                                       label: newLabel.trimmingCharacters(in: .whitespacesAndNewlines),
                                                       token: token)
            }
            links.insert(link, at: 0)
            newLabel = ""
            errorText = nil
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func set(_ link: InviteLink, active: Bool) async {
        do {
            let fresh = try await session.withAccess { token in
                try await session.api.setInviteLink(id: link.id, active: active, token: token)
            }
            if let index = links.firstIndex(where: { $0.id == link.id }) { links[index] = fresh }
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Einstellungen (Admins)

struct CommunitySettingsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let store: MemberCommunityStore
    let settings: MemberCommunity.Settings
    let onSaved: () -> Void

    private var communityId: String { store.id }

    @State private var name = ""
    @State private var about = ""
    @State private var usage: CommunityUsage?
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

    var body: some View {
        Form {
            Section {
                VStack(alignment: .leading, spacing: 8) {
                    Text(name.isEmpty ? settings.name : name)
                        .font(.system(.footnote, design: .monospaced))
                        .foregroundStyle(Theme.muted)
                    CommunityBrandCard(store: store, name: name.isEmpty ? settings.name : name)
                }
                .listRowInsets(EdgeInsets())
                .listRowBackground(Color.clear)
            } footer: {
                Text("Banner wird auf 1500 × 500 px zugeschnitten, das Logo auf 256 × 256 px.")
            }
            if let usage {
                Section("Tarif und Limits") {
                    CommunityPlanCard(usage: usage)
                }
            }
            Section("Allgemein") {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Name").font(.caption).foregroundStyle(Theme.muted)
                    TextField("Name der Community", text: $name)
                        .font(.body.weight(.medium))
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("Beschreibung").font(.caption).foregroundStyle(Theme.muted)
                    TextField("Worum geht es?", text: $about, axis: .vertical)
                        .lineLimit(2...6)
                        .font(.body.weight(.medium))
                }
            }
            Section {
                TextField("Willkommensnachricht", text: $welcome, axis: .vertical).lineLimit(2...6)
            } header: {
                Text("Willkommen")
            } footer: {
                Text("Sehen alle, die eingeladen werden, schon vor dem Beitritt.")
            }
            Section("Regeln") {
                TextField("Unsere Regeln", text: $rules, axis: .vertical).lineLimit(3...10)
            }
            Section {
                Toggle("Neue Mitglieder freigeben", isOn: $approval)
                if approval {
                    ForEach(questions.indices, id: \.self) { index in
                        TextField("Frage \(index + 1)", text: $questions[index])
                    }
                    .onDelete { questions.remove(atOffsets: $0) }
                    if questions.count < 5 {
                        Button("Frage hinzufügen") { questions.append("") }
                    }
                }
            } header: {
                Text("Beitritt")
            } footer: {
                Text("Mit Freigabe beantworten neue Leute erst deine Fragen. Du oder ein Moderator schaltet sie dann frei.")
            }
            Section {
                Toggle("Links nur von Admins", isOn: $linksAdminsOnly)
                Toggle("Keine Privatnachrichten zwischen Mitgliedern", isOn: $noMemberDms)
            } header: {
                Text("Regeln in der App")
            } footer: {
                Text("Admins und Moderatoren können Mitglieder immer anschreiben, und Mitglieder können antworten.")
            }
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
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
            Section {
                Button {
                    Task { await export() }
                } label: {
                    HStack {
                        Label("Inhalte herunterladen", systemImage: "arrow.down.doc")
                        if isExporting { Spacer(); ProgressView() }
                    }
                }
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
        .task {
            usage = try? await session.withAccess { token in
                try await session.api.communityUsage(communityId: communityId, token: token)
            }
        }
        .onAppear {
            name = settings.name
            about = settings.description
            welcome = settings.welcomeMessage
            rules = settings.rules
            approval = settings.joinPolicy == "approval"
            questions = settings.joinQuestions.isEmpty ? ["Name", "Wie bist du zur Einladung gekommen?"] : settings.joinQuestions
            linksAdminsOnly = settings.linksAdminsOnly
            noMemberDms = settings.noMemberDms
        }
    }

    private func save() async {
        isSaving = true
        defer { isSaving = false }
        let cleanQuestions = questions.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanAbout = about.trimmingCharacters(in: .whitespacesAndNewlines)
        var change = CommunitySettingsChange(
            name: cleanName == settings.name ? nil : cleanName,
            description: cleanAbout == settings.description ? nil : cleanAbout,
            welcomeMessage: welcome.trimmingCharacters(in: .whitespacesAndNewlines),
            rules: rules.trimmingCharacters(in: .whitespacesAndNewlines),
            joinPolicy: approval ? "approval" : "open",
            linksAdminsOnly: linksAdminsOnly,
            noMemberDms: noMemberDms)
        if approval && !cleanQuestions.isEmpty { change.joinQuestions = cleanQuestions }
        do {
            try await session.withAccess { token in
                try await session.api.updateCommunitySettings(communityId: communityId, changes: change, token: token)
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
}
