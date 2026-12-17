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

    @State private var selection: GVTab = .start
    @State private var keyboardVisible = false

    private var showsCallScreen: Binding<Bool> {
        Binding(
            get: { calls.active != nil && !calls.isMinimized },
            set: { shown in
                if !shown { calls.minimize() }
            }
        )
    }

    var body: some View {
        TabView(selection: $selection) {
            GoVitalHomeView(selection: $selection)
                .gvTabPage(.start)
            areas
                .gvTabPage(.areas)
            ConversationsListView()
                .gvScreenBackground()
                .gvTabPage(.chat)
            NavigationStack {
                CommunityEventsView(communityId: community.communityId, canManage: community.canManageEvents)
                    .gvScreenBackground()
            }
            .gvTabPage(.events)
            GoVitalProfileView()
                .gvTabPage(.profile)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !keyboardVisible {
                GVFloatingTabBar(selection: $selection, chatBadge: conversations.unreadTotal)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.snappy(duration: 0.25), value: keyboardVisible)
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
            keyboardVisible = true
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in
            keyboardVisible = false
        }
        // Push auf ein Gespräch: Chat-Tab, die Liste öffnet das Gespräch selbst.
        .onChange(of: pushManager.pendingConversationId, initial: true) { _, conversationId in
            if conversationId != nil { selection = .chat }
        }
        // Push auf die Community: Bereiche. Andere Communitys gibt es in dieser App nicht.
        .onChange(of: pushManager.pendingCommunityId, initial: true) { _, communityId in
            guard communityId != nil else { return }
            selection = .areas
            pushManager.pendingCommunityId = nil
        }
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

    /// Kanäle und Beiträge der Community: die vorhandene Mitglieder-Ansicht.
    @ViewBuilder
    private var areas: some View {
        NavigationStack {
            if let entry = community.community {
                CommunityMemberView(community: entry, welcome: nil)
                    .navigationTitle(community.name)
                    .navigationBarTitleDisplayMode(.inline)
                    .gvScreenBackground()
            } else {
                ProgressView()
            }
        }
    }
}

private extension View {
    func gvTabPage(_ tab: GVTab) -> some View {
        tag(tab)
            .toolbar(.hidden, for: .tabBar)
    }
}

/// Die schwebende Leiste: Glas, abgerundet, mit Abstand zum Rand.
struct GVFloatingTabBar: View {
    @Binding var selection: GVTab
    var chatBadge: Int = 0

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
                                        .foregroundStyle(GVStyle.background)
                                        .padding(.horizontal, 5)
                                        .frame(minWidth: 17, minHeight: 17)
                                        .background(GVStyle.mint, in: Capsule())
                                        .offset(x: 12, y: -6)
                                }
                            }
                        Text(tab.title)
                            .font(GVStyle.font(10.5, .semibold, relativeTo: .caption2))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(selected ? AnyShapeStyle(GVStyle.mintGradient) : AnyShapeStyle(Color.white.opacity(0.55)))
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
