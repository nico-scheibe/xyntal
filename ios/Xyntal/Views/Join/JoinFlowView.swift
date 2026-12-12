import SwiftUI

/// Beitritt über einen Einladungslink, von vorn bis hinten auf einem Bildschirm:
/// Community ansehen → (ohne Konto) Handynummer bestätigen → Fragen beantworten → warten oder gleich drin.
///
/// RootView zeigt ihn, solange InviteStore einen Code hält. Schließen bricht den Beitritt ab.
struct JoinFlowView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.scenePhase) private var scenePhase

    let code: String
    /// Beitritt fertig oder abgebrochen. Mit Community-ID, wenn man direkt hinein soll.
    let onFinish: (_ openCommunityId: String?) -> Void

    @State private var preview: JoinPreview?
    @State private var loadError: String?
    @State private var answers: [String] = []
    @State private var isSending = false
    @State private var sendError: String?

    var body: some View {
        NavigationStack {
            content
                .navigationTitle(preview?.community.displayName ?? "Einladung")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button(preview?.state == "pending" ? "Schließen" : "Abbrechen") { onFinish(nil) }
                    }
                }
        }
        .tint(Theme.accentText)
        // Angemeldet oder zurück im Vordergrund: Stand neu laden (z. B. inzwischen freigegeben).
        .task(id: "\(session.state == .signedIn)-\(scenePhase == .active)") {
            guard scenePhase == .active else { return }
            await load()
        }
    }

    @ViewBuilder
    private var content: some View {
        if let preview {
            Form {
                JoinCommunityHeader(community: preview.community)
                stateSections(preview)
            }
            .refreshable { await load() }
        } else if let loadError {
            ContentUnavailableView {
                Label("Einladung nicht geladen", systemImage: "link.badge.plus")
            } description: {
                Text(loadError)
            } actions: {
                Button("Erneut versuchen") { Task { await load() } }
            }
        } else {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    @ViewBuilder
    private func stateSections(_ preview: JoinPreview) -> some View {
        let community = preview.community
        if session.state != .signedIn {
            // Ohne Konto: erst die Nummer bestätigen. Danach lädt die Ansicht neu und zeigt die Fragen.
            PhoneSignInSections(inviteCode: code)
        } else {
            switch preview.state {
            case "member":
                Section {
                    Text("Du bist schon Mitglied.")
                    PrimaryButton(title: "Zur Community", isBusy: false) { onFinish(community.id) }
                }
            case "pending":
                JoinWaitingSections(community: community)
            case "declined":
                Section {
                    Text("Deine Anfrage wurde leider nicht angenommen.")
                }
            case "banned":
                Section {
                    Text("Du kannst dieser Community nicht mehr beitreten.")
                }
            default:
                if community.status == "paused" {
                    Section {
                        Text("Diese Community macht gerade eine Pause. Versuch es bitte später noch einmal.")
                    }
                } else if community.needsApproval {
                    questionSections(community)
                } else {
                    Section {
                        PrimaryButton(title: "Beitreten", isBusy: isSending) {
                            Task { await send(answers: []) }
                        }
                        .disabled(isSending)
                    }
                }
                if let sendError {
                    Section {
                        Text(sendError).foregroundStyle(.red)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func questionSections(_ community: JoinCommunity) -> some View {
        ForEach(Array(community.questions.enumerated()), id: \.offset) { index, question in
            Section(question) {
                TextField("Deine Antwort", text: answerBinding(index), axis: .vertical)
                    .lineLimit(1...4)
            }
        }
        Section {
            PrimaryButton(title: "Anfrage senden", isBusy: isSending) {
                Task { await send(answers: answers) }
            }
            .disabled(isSending || !allAnswered(community))
        } footer: {
            Text("Die Admins sehen deine Antworten und schalten dich frei. Deine Handynummer sehen sie nicht.")
        }
    }

    private func answerBinding(_ index: Int) -> Binding<String> {
        Binding(
            get: { index < answers.count ? answers[index] : "" },
            set: { value in
                while answers.count <= index { answers.append("") }
                answers[index] = String(value.prefix(500))
            }
        )
    }

    private func allAnswered(_ community: JoinCommunity) -> Bool {
        community.questions.indices.allSatisfy { index in
            index < answers.count && !answers[index].trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
    }

    private func load() async {
        loadError = nil
        do {
            if session.state == .signedIn {
                preview = try await session.withAccess { token in
                    try await session.api.joinPreview(code: code, token: token)
                }
            } else {
                preview = try await session.api.joinPreview(code: code, token: nil)
            }
            if let questions = preview?.community.questions, answers.count < questions.count {
                answers += Array(repeating: "", count: questions.count - answers.count)
            }
        } catch is CancellationError {
            return
        } catch {
            if preview == nil { loadError = AppError.displayText(for: error) }
        }
    }

    private func send(answers: [String]) async {
        guard !isSending else { return }
        isSending = true
        sendError = nil
        defer { isSending = false }
        do {
            let result = try await session.withAccess { token in
                try await session.api.join(code: code, answers: answers.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) },
                                           token: token)
            }
            if result.status == "member" {
                onFinish(result.communityId)
            } else {
                await load()
            }
        } catch {
            sendError = AppError.displayText(for: error)
        }
    }
}

/// Logo, Name und Willkommenstext oben im Beitritt.
struct JoinCommunityHeader: View {
    let community: JoinCommunity

    var body: some View {
        Section {
            VStack(spacing: 12) {
                AvatarView(name: community.name, avatar: community.avatar, size: 72, shape: .roundedSquare)
                Text(verbatim: community.name)
                    .font(.title2.weight(.semibold))
                    .multilineTextAlignment(.center)
                if !community.welcomeMessage.isEmpty {
                    Text(verbatim: community.welcomeMessage)
                        .font(.body)
                        .multilineTextAlignment(.center)
                        .foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 8)
        }
        .listRowBackground(Color.clear)
    }
}

/// Die Warteseite: Willkommen und Regeln, bis ein Admin freischaltet.
struct JoinWaitingSections: View {
    let community: JoinCommunity

    var body: some View {
        Section {
            Label {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Deine Anfrage ist da")
                        .font(.headline)
                    Text("Ein Admin schaut sie sich an. Wir sagen dir per Mitteilung Bescheid, sobald du dabei bist.")
                        .foregroundStyle(.secondary)
                }
            } icon: {
                Image(systemName: "hourglass")
                    .foregroundStyle(Theme.accent)
            }
            .padding(.vertical, 4)
        }
        // Damit die Freigabe ankommt: jetzt um Mitteilungen bitten, wo der Grund klar ist.
        .task { await PushManager.shared.requestAuthorizationIfNeeded() }
        if !community.rules.isEmpty {
            Section("Unsere Regeln") {
                Text(verbatim: community.rules)
            }
        }
    }
}

/// Die Warteseite nach einem Neustart der App: eine offene Anfrage, bis sie entschieden ist.
/// Verschwindet die Anfrage aus der Liste, wurde sie angenommen: dann geht es direkt in die Community.
struct PendingJoinView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.scenePhase) private var scenePhase

    let request: MyJoinRequest
    let onFinish: (_ openCommunityId: String?) -> Void

    @State private var current: MyJoinRequest?

    var body: some View {
        NavigationStack {
            Form {
                JoinCommunityHeader(community: (current ?? request).community)
                if (current ?? request).status == "declined" {
                    Section {
                        Text("Deine Anfrage wurde leider nicht angenommen.")
                    }
                } else {
                    JoinWaitingSections(community: (current ?? request).community)
                }
            }
            .refreshable { await reload() }
            .navigationTitle((current ?? request).community.displayName)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Später") { onFinish(nil) }
                }
            }
        }
        .tint(Theme.accentText)
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            await reload()
        }
    }

    private func reload() async {
        guard let requests = try? await session.withAccess({ token in try await session.api.myJoinRequests(token: token) }) else {
            return
        }
        if let fresh = requests.first(where: { $0.id == request.id }) {
            current = fresh
        } else {
            // Nicht mehr offen und nicht abgelehnt: freigegeben.
            onFinish(request.community.id)
        }
    }
}
