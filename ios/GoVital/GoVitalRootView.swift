import SwiftUI

/// Wählt zwischen Ladezustand, Willkommen/Anmeldung und der GoVital-Community.
/// Steuert wie in Xyntal das Live-Polling der Nachrichten: nur angemeldet und im Vordergrund.
struct GoVitalRootView: View {
    @Environment(SessionStore.self) private var session
    @Environment(ConversationsStore.self) private var conversations
    @Environment(OutgoingStore.self) private var outgoing
    @Environment(CallStore.self) private var calls
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(GVInviteCenter.self) private var invite
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        @Bindable var invite = invite
        ZStack {
            GVBackground()
            switch session.state {
            case .loading:
                GVLogo(size: 84)
                    .overlay(alignment: .bottom) {
                        ProgressView().offset(y: 64)
                    }
            case .signedOut:
                GoVitalWelcomeView()
            case .signedIn:
                GoVitalGateView()
            }
        }
        // Einladungsablauf über allem: bleibt offen, während die Anmeldung darunter vom Willkommen zur Community wechselt.
        .fullScreenCover(item: $invite.active) { start in
            GoVitalInviteFlowView(start: start)
        }
        .sheet(isPresented: $invite.showsCodeEntry, onDismiss: { invite.sheetDismissed() }) {
            GVInviteCodeEntrySheet()
        }
        .gvToast($invite.toast)
        .task { await session.restore() }
        .onChange(of: scenePhase, initial: true) { _, phase in
            conversations.update(isSceneActive: phase == .active)
        }
        .onChange(of: session.state) { _, state in
            conversations.update(isSceneActive: scenePhase == .active)
            if state != .signedIn {
                outgoing.clear()
                calls.sessionEnded(token: nil)
            }
        }
    }
}

/// Angemeldet: erst die Bindung an die Community prüfen, dann die Tabs.
private struct GoVitalGateView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    var body: some View {
        Group {
            switch community.phase {
            case .member:
                // Neue Community: alle Tabs neu aufbauen und laden.
                GoVitalMainView()
                    .id(community.communityId)
            case .notMember, .pendingApproval:
                if community.needsInvite {
                    // Marke nur auf Einladung, noch in keiner ihrer Communitys.
                    GoVitalInviteWaitingView()
                } else if community.phase == .notMember {
                    GoVitalJoinView()
                } else {
                    GoVitalPendingView()
                }
            case .misconfigured:
                GoVitalProblemView(title: "GoVital ist nicht eingerichtet",
                                   message: "In dieser App-Version fehlt die Community. Bitte installiere die aktuelle Version aus dem App Store.",
                                   canRetry: false)
            case .failed(let message):
                GoVitalProblemView(title: "GoVital konnte nicht geladen werden", message: message, canRetry: true)
            case .idle, .loading:
                VStack(spacing: 18) {
                    GVLogo(size: 72)
                    ProgressView()
                    Text("GoVital wird geladen …")
                        .font(GVStyle.font(15, .medium))
                        .foregroundStyle(GVStyle.muted)
                }
            }
        }
        .task(id: session.sessionId) {
            if community.phase == .idle {
                await community.load(session: session)
            }
        }
    }
}

/// Konto ist noch kein Mitglied: Beitritt anbieten. Fehlt der Arbeitsstil-Test, steht statt „Beitreten“ der Test.
private struct GoVitalJoinView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(GVInviteCenter.self) private var invite

    @State private var showsAssessment = false
    /// Der Test wurde im Blatt gespeichert. Nach dem Schließen tritt die App dann gleich erneut bei.
    @State private var assessmentDone = false
    /// Community mit Freigabe: Anfrage mit Beitrittsfragen statt direktem Beitritt.
    @State private var requesting: GVBrandCommunity?

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                GVLogo(size: 84)
                    .padding(.top, 60)
                if community.hasSwitcher {
                    GVCommunitySwitcherButton(compact: true)
                }
                Text("Fast geschafft")
                    .font(GVStyle.font(28, .bold, relativeTo: .title))
                    .foregroundStyle(GVStyle.text)
                Text("Tritt \(community.name) bei, um Beiträge, Events und Partner zu sehen.")
                    .font(GVStyle.font(16))
                    .foregroundStyle(GVStyle.muted)
                    .multilineTextAlignment(.center)

                if let description = community.community?.description?.trimmingCharacters(in: .whitespacesAndNewlines),
                   !description.isEmpty {
                    Text(description)
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.text)
                        .gvGlassCard()
                }

                if let joinError = community.joinError {
                    Text(joinError)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                        .multilineTextAlignment(.center)
                }

                if let card = community.activeCard, card.needsApproval {
                    if card.canRequest {
                        Button("Anfrage stellen") { requesting = card }
                            .buttonStyle(GVPrimaryButtonStyle())
                    } else {
                        Text("Für diese Community brauchst du eine Einladung.")
                            .font(GVStyle.font(15, .medium))
                            .foregroundStyle(GVStyle.muted)
                            .multilineTextAlignment(.center)
                    }
                } else if community.joinNeedsAssessment {
                    Button("Arbeitsstil-Test machen") {
                        assessmentDone = false
                        showsAssessment = true
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                } else {
                    Button {
                        Task { await community.join(session: session) }
                    } label: {
                        if community.isJoining {
                            ProgressView().tint(GVStyle.onAccent)
                        } else {
                            Text("Beitreten")
                        }
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(community.isJoining)
                }

                if GoVitalFeatures.inviteOnly {
                    Button("Einladungscode eingeben") { invite.showsCodeEntry = true }
                        .buttonStyle(GVGlassButtonStyle())
                }

                Button("Abmelden") {
                    Task { await session.signOut() }
                }
                .buttonStyle(GVGlassButtonStyle())
            }
            .padding(.horizontal, 24)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .sheet(item: $requesting) { card in
            NavigationStack {
                GoVitalJoinRequestSheet(card: card)
            }
        }
        .sheet(isPresented: $showsAssessment, onDismiss: {
            guard assessmentDone else { return }
            assessmentDone = false
            Task { await community.join(session: session) }
        }) {
            NavigationStack {
                // Der vorhandene Test aus Xyntal; „Fertig“ schließt das Blatt.
                WorkStyleTestView { _ in
                    assessmentDone = true
                    community.assessmentCompleted()
                }
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Schließen") { showsAssessment = false }
                    }
                }
            }
        }
    }
}

/// Beitritt angefragt: wartet auf Freigabe durch die Community. Neu laden zeigt, ob sie schon erteilt ist.
private struct GoVitalPendingView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(GVInviteCenter.self) private var invite

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                GVLogo(size: 84)
                    .padding(.top, 60)
                if community.hasSwitcher {
                    GVCommunitySwitcherButton(compact: true)
                }
                Text("Anfrage gesendet")
                    .font(GVStyle.font(28, .bold, relativeTo: .title))
                    .foregroundStyle(GVStyle.text)
                Text("\(community.name) prüft deine Anfrage. Sobald sie freigegeben ist, kannst du loslegen.")
                    .font(GVStyle.font(16))
                    .foregroundStyle(GVStyle.muted)
                    .multilineTextAlignment(.center)

                Button {
                    Task { await community.load(session: session) }
                } label: {
                    if community.isRefreshing {
                        ProgressView().tint(GVStyle.onAccent)
                    } else {
                        Text("Neu laden")
                    }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(community.isRefreshing)

                if GoVitalFeatures.inviteOnly {
                    Button("Einladungscode eingeben") { invite.showsCodeEntry = true }
                        .buttonStyle(GVGlassButtonStyle())
                }

                Button("Abmelden") {
                    Task { await session.signOut() }
                }
                .buttonStyle(GVGlassButtonStyle())
            }
            .padding(.horizontal, 24)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .refreshable { await community.load(session: session) }
    }
}

/// Angemeldet, aber in keiner Community der Marke (nur auf Einladung): „Fast geschafft“ mit Code-Eingabe.
/// Ziehen zum Aktualisieren zeigt, ob eine offene Anfrage inzwischen freigegeben ist.
private struct GoVitalInviteWaitingView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(GVInviteCenter.self) private var invite

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                GVLogo(size: 84)
                    .padding(.top, 60)
                Text("Fast geschafft")
                    .font(GVStyle.font(28, .bold, relativeTo: .title))
                    .foregroundStyle(GVStyle.text)
                Text(community.hasPendingRequest ? "Deine Anfrage wird geprüft." : "Du bist noch in keiner GoVital-Community.")
                    .font(GVStyle.font(16))
                    .foregroundStyle(GVStyle.muted)
                    .multilineTextAlignment(.center)

                if community.isRefreshing {
                    ProgressView().tint(GVStyle.accent)
                }

                Button("Einladungscode eingeben") { invite.showsCodeEntry = true }
                    .buttonStyle(GVGlassButtonStyle())

                Button("Abmelden") {
                    Task { await session.signOut() }
                }
                .font(GVStyle.font(15, .semibold))
                .foregroundStyle(GVStyle.accent)
                .frame(minHeight: 44)
            }
            .padding(.horizontal, 24)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .refreshable { await community.load(session: session) }
    }
}

/// Laden gescheitert: Hinweis, erneut versuchen (nur wenn es etwas bringt), abmelden.
private struct GoVitalProblemView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    let title: String
    let message: String
    let canRetry: Bool

    var body: some View {
        VStack(spacing: 18) {
            Spacer()
            GVLogo(size: 72)
            Text(title)
                .font(GVStyle.font(20, .bold, relativeTo: .title3))
                .foregroundStyle(GVStyle.text)
                .multilineTextAlignment(.center)
            Text(message)
                .font(GVStyle.font(15))
                .foregroundStyle(GVStyle.muted)
                .multilineTextAlignment(.center)
            if canRetry {
                Button("Erneut versuchen") {
                    Task { await community.load(session: session) }
                }
                .buttonStyle(GVPrimaryButtonStyle())
            }
            Button("Abmelden") {
                Task { await session.signOut() }
            }
            .buttonStyle(GVGlassButtonStyle())
            Spacer()
        }
        .padding(.horizontal, 24)
        .frame(maxWidth: 520)
    }
}
