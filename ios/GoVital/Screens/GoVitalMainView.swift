import SwiftUI
import UIKit

/// Die fünf Bereiche der GoVital-App.
enum GVTab: String, CaseIterable, Identifiable, Hashable {
    case start
    case areas
    case chat
    case events
    case profile

    var id: String { rawValue }

    var title: String {
        switch self {
        case .start: return "Start"
        case .areas: return "Bereiche"
        case .chat: return "Chat"
        case .events: return "Events"
        case .profile: return "Profil"
        }
    }

    var symbol: String {
        switch self {
        case .start: return "house.fill"
        case .areas: return "square.grid.2x2.fill"
        case .chat: return "bubble.left.and.bubble.right.fill"
        case .events: return "calendar"
        case .profile: return "person.crop.circle.fill"
        }
    }
}

/// Tabs mit schwebender Glas-Leiste über dem Inhalt. Die System-Tab-Leiste ist ausgeblendet;
/// der Zustand jedes Tabs (Navigation, Scrollposition) bleibt beim Wechseln erhalten.
struct GoVitalMainView: View {
    @Environment(ConversationsStore.self) private var conversations
    @Environment(PushManager.self) private var pushManager
    @Environment(CallStore.self) private var calls
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(SessionStore.self) private var session
    @Environment(GVInviteCenter.self) private var invite

    @State private var selection: GVTab = .start
    @State private var keyboardVisible = false
    /// Sichtbare Ansichten mit eigener Eingabeleiste unten (offenes Gespräch, Schreibzeile im Kanal).
    /// Solange eine da ist, ist die schwebende Leiste weg, sonst läge sie über dem Eingabefeld.
    @State private var composerScreens: Set<UUID> = []
    /// Einmal nach der Anmeldung mit E-Mail-Code („Passwort vergessen?“).
    @State private var showsPasswordHint = false
    /// Der Passwort-Hinweis steht an, wartet aber, bis die Einführung entschieden bzw. geschlossen ist.
    @State private var passwordHintWaiting = false
    /// Einführung und Tipp-Blasen (je Konto einmal), für alle Tabs über die Umgebung.
    @State private var onboarding = GVOnboardingStore()

    private var showsTabBar: Bool { !keyboardVisible && composerScreens.isEmpty }

    private var showsCallScreen: Binding<Bool> {
        Binding(
            get: { calls.active != nil && !calls.isMinimized },
            set: { shown in
                if !shown { calls.minimize() }
            }
        )
    }

    /// Die Einführung erscheint erst, wenn kein Einladungsablauf und keine Code-Eingabe mehr darüber liegen.
    private var showsTutorial: Binding<Bool> {
        Binding(
            get: { onboarding.showsTutorial && invite.active == nil && !invite.showsCodeEntry },
            set: { shown in
                if !shown && onboarding.showsTutorial { onboarding.finishTutorial() }
            }
        )
    }

    var body: some View {
        TabView(selection: $selection) {
            GoVitalHomeView(selection: $selection)
                .gvTabPage(.start, reservesTabBar: showsTabBar)
            areas
                .gvTabPage(.areas, reservesTabBar: showsTabBar)
            ConversationsListView()
                .gvScreenBackground()
                .gvTabPage(.chat, reservesTabBar: showsTabBar)
            GoVitalEventsView()
                .gvTabPage(.events, reservesTabBar: showsTabBar)
            GoVitalProfileView()
                .gvTabPage(.profile, reservesTabBar: showsTabBar)
        }
        .environment(\.bottomComposerReporter, BottomComposerReporter { id, visible in
            if visible {
                composerScreens.insert(id)
            } else {
                composerScreens.remove(id)
            }
        })
        // Die Leiste schwebt als Overlay; den Platz dafür reserviert jede Tab-Seite selbst (gvTabPage),
        // weil ein Inset an der TabView nicht zuverlässig in die Seiten durchgereicht wird.
        .overlay(alignment: .bottom) {
            if showsTabBar {
                GVFloatingTabBar(selection: $selection, chatBadge: conversations.unreadTotal)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.snappy(duration: 0.25), value: showsTabBar)
        .environment(onboarding)
        .onAppear {
            if GVPasswordHint.pending {
                GVPasswordHint.pending = false
                passwordHintWaiting = true
                showPasswordHintIfReady()
            }
        }
        .task {
            await onboarding.start(session: session)
            showPasswordHintIfReady()
        }
        .fullScreenCover(isPresented: showsTutorial, onDismiss: showPasswordHintIfReady) {
            GVOnboardingTutorialView(showsAdminPage: community.isAdmin || community.isOwnerOrAdmin) {
                onboarding.finishTutorial()
            }
        }
        .alert("Du bist angemeldet", isPresented: $showsPasswordHint) {
            Button("Zum Profil") { selection = .profile }
            Button("Später", role: .cancel) {}
        } message: {
            Text("Setz dir im Profil ein neues Passwort.")
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
            keyboardVisible = true
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in
            keyboardVisible = false
        }
        // Push auf ein Gespräch: Chat-Tab, die Liste öffnet das Gespräch selbst.
        .onChange(of: pushManager.pendingConversationId, initial: true) { _, conversationId in
            if conversationId != nil {
                community.lastTab = .chat
                selection = .chat
            }
        }
        // Push auf eine Community: Bereiche.
        // Gehört die Mitteilung zu einer anderen Community der Marke, wird dorthin gewechselt.
        .onChange(of: pushManager.pendingCommunityId, initial: true) { _, communityId in
            guard let communityId else { return }
            community.lastTab = .areas
            selection = .areas
            pushManager.pendingCommunityId = nil
            if communityId.caseInsensitiveCompare(community.communityId) != .orderedSame,
               community.brandCommunities.contains(where: { $0.id.caseInsensitiveCompare(communityId) == .orderedSame }) {
                Task { await community.select(communityId: communityId, session: session) }
            }
        }
        // Gemerkten Tab nur übernehmen, wenn keine Mitteilung gerade einen Tab vorgibt (die setzt lastTab selbst).
        .onAppear {
            if pushManager.pendingConversationId == nil {
                selection = community.lastTab
            } else {
                community.lastTab = .chat
                selection = .chat
            }
        }
        .onChange(of: selection) { _, tab in community.lastTab = tab }
        .safeAreaInset(edge: .top, spacing: 0) {
            CallMinimizedBar()
        }
        .overlay(alignment: .top) {
            IncomingCallCard()
        }
        .animation(.snappy, value: calls.incoming)
        .fullScreenCover(isPresented: showsCallScreen) {
            CallScreenView()
        }
    }

    /// Passwort-Hinweis erst nach der Einführung (oder sofort, wenn keine kommt).
    private func showPasswordHintIfReady() {
        guard passwordHintWaiting, onboarding.resolved, !onboarding.showsTutorial else { return }
        passwordHintWaiting = false
        showsPasswordHint = true
    }

    /// Kanäle als Bereiche; ein Bereich öffnet den vorhandenen Kanal-Feed.
    @ViewBuilder
    private var areas: some View {
        if community.community != nil {
            GoVitalAreasView()
        } else {
            ProgressView()
        }
    }
}

private extension View {
    /// `reservesTabBar`: unten Platz für die schwebende Leiste, damit der letzte Eintrag jeder Liste
    /// über ihr bleibt. Entfällt, solange die Leiste weg ist (Tastatur, Eingabeleiste), sonst rutscht der Composer hoch.
    func gvTabPage(_ tab: GVTab, reservesTabBar: Bool) -> some View {
        environment(\.bottomBarInset, reservesTabBar ? GVFloatingTabBar.reservedHeight : 0)
            .tag(tab)
            .toolbar(.hidden, for: .tabBar)
    }
}

/// Die schwebende Leiste: Glas, abgerundet, mit Abstand zum Rand.
struct GVFloatingTabBar: View {
    @Binding var selection: GVTab
    var chatBadge: Int = 0

    /// Höhe über dem unteren Sicherheitsbereich: Knöpfe (50) + Innenabstand (2 × 6) + Abstand unten (4) + Luft.
    static let reservedHeight: CGFloat = 74

    var body: some View {
        HStack(spacing: 2) {
            ForEach(GVTab.allCases) { tab in
                let selected = tab == selection
                Button {
                    if selection != tab {
                        selection = tab
                        UISelectionFeedbackGenerator().selectionChanged()
                    }
                } label: {
                    VStack(spacing: 3) {
                        Image(systemName: tab.symbol)
                            .font(.system(size: 18, weight: .semibold))
                            .frame(height: 22)
                            .overlay(alignment: .topTrailing) {
                                if tab == .chat && chatBadge > 0 {
                                    Text(chatBadge > 99 ? "99+" : "\(chatBadge)")
                                        .font(GVStyle.font(10, .bold, relativeTo: .caption2))
                                        .foregroundStyle(GVStyle.onAccent)
                                        .padding(.horizontal, 5)
                                        .frame(minWidth: 17, minHeight: 17)
                                        .background(GVStyle.accent, in: Capsule())
                                        .offset(x: 12, y: -6)
                                }
                            }
                        Text(tab.title)
                            .font(GVStyle.font(10.5, .semibold, relativeTo: .caption2))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(selected ? AnyShapeStyle(GVStyle.accentGradient) : AnyShapeStyle(Color.white.opacity(0.55)))
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .background {
                        if selected {
                            RoundedRectangle(cornerRadius: 20, style: .continuous)
                                .fill(Color.white.opacity(0.08))
                        }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab == .chat && chatBadge > 0 ? "\(tab.title), \(chatBadge) ungelesen" : tab.title)
                .accessibilityAddTraits(selected ? [.isSelected] : [])
            }
        }
        .padding(6)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).strokeBorder(Color.white.opacity(0.12), lineWidth: 1))
        .shadow(color: .black.opacity(0.45), radius: 20, y: 10)
        .padding(.horizontal, 14)
        .padding(.bottom, 4)
        .animation(.snappy(duration: 0.2), value: selection)
    }
}
