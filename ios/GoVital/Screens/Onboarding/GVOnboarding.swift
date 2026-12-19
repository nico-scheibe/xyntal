import SwiftUI
import UserNotifications

// MARK: - Zustand

/// Die einmaligen Tipp-Blasen nach der Einführung.
enum GVTip: String, CaseIterable {
    /// Start-Tab, über „Nächstes Event“.
    case start
    /// Bereiche-Tab, unter dem Kopf.
    case areas
    /// Start-Tab, über der Karte „Termin buchen“.
    case booking

    var text: String {
        switch self {
        case .start:
            return "Hier siehst du dein nächstes Event. Antippen öffnet Details und Anmeldung."
        case .areas:
            return "Tippe auf eine Community, um ihre Unterbereiche und Beiträge zu sehen."
        case .booking:
            return "Hier buchst du einen persönlichen Termin. Deine Termine findest du später im Profil."
        }
    }
}

/// Einführung und Tipps: ob sie schon gesehen wurden, steht lokal in UserDefaults, je Konto-Id
/// (Schlüssel „govital.onboarding.<id>.…“, sonst keine Daten). Gehört zur Tab-Ansicht (GoVitalMainView).
@MainActor
@Observable
final class GVOnboardingStore {
    /// Die Einführung liegt gerade als Vollbild über den Tabs.
    var showsTutorial = false
    /// Die Entscheidung ist gefallen (Konto-Id geholt oder gescheitert). Erst dann darf der Passwort-Hinweis kommen.
    private(set) var resolved = false
    /// Bis zur Entscheidung true, damit keine Tipps vor der Einführung erscheinen.
    private(set) var tutorialSeen = true
    private var dismissedTips: Set<String> = []
    private var userId: String?

    /// Konto-Id dieser Anmeldung, damit ein Wechsel der Community (neue Tab-Ansicht) nicht erneut /auth/me fragt.
    private static var cachedUser: (session: UUID, id: String)?
    #if DEBUG
    /// Launch-Argument „-GVForceOnboarding YES“ zeigt die Einführung einmal je App-Start.
    private static var forcedThisLaunch = false
    #endif

    private var tutorialKey: String? { userId.map { "govital.onboarding.\($0).tutorialSeen" } }
    private var tipsKey: String? { userId.map { "govital.onboarding.\($0).tips" } }

    /// Holt die Konto-Id und zeigt die Einführung, wenn dieses Konto sie noch nicht gesehen hat.
    func start(session: SessionStore) async {
        guard GoVitalFeatures.onboardingTutorial else {
            resolved = true
            return
        }
        guard !resolved else { return }
        let sessionId = session.sessionId
        var id: String?
        if let cached = Self.cachedUser, cached.session == sessionId {
            id = cached.id
        } else {
            id = try? await session.withAccess { token in try await session.api.me(token: token) }.id
            // Inzwischen abgemeldet oder neu angemeldet: die Id gehört zum alten Konto.
            guard sessionId == session.sessionId else { return }
            if let id { Self.cachedUser = (sessionId, id) }
        }
        userId = id

        var forced = false
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "GVForceOnboarding") && !Self.forcedThisLaunch {
            Self.forcedThisLaunch = true
            forced = true
        }
        #endif

        if let tutorialKey, let tipsKey {
            tutorialSeen = UserDefaults.standard.bool(forKey: tutorialKey)
            dismissedTips = Set(UserDefaults.standard.stringArray(forKey: tipsKey) ?? [])
        }
        if forced {
            dismissedTips = []
            persistTips()
            showsTutorial = true
        } else if userId != nil && !tutorialSeen {
            showsTutorial = true
        }
        resolved = true
    }

    /// „Los geht's“ oder „Überspringen“.
    func finishTutorial() {
        showsTutorial = false
        tutorialSeen = true
        if let tutorialKey {
            UserDefaults.standard.set(true, forKey: tutorialKey)
        }
    }

    /// Profil → „Einführung erneut ansehen“: Einführung zeigen und alle Tipps zurücksetzen.
    func replay() {
        dismissedTips = []
        persistTips()
        showsTutorial = true
    }

    /// Eine Blase erscheint erst nach der Einführung und nur einmal. Die Termin-Blase wartet auf die Start-Blase,
    /// damit im Start-Tab nie zwei gleichzeitig stehen.
    func showsTip(_ tip: GVTip) -> Bool {
        guard GoVitalFeatures.onboardingTutorial, resolved, userId != nil, tutorialSeen, !showsTutorial else { return false }
        if dismissedTips.contains(tip.rawValue) { return false }
        if tip == .booking && !dismissedTips.contains(GVTip.start.rawValue) { return false }
        return true
    }

    func dismiss(_ tip: GVTip) {
        dismissedTips.insert(tip.rawValue)
        persistTips()
    }

    private func persistTips() {
        guard let tipsKey else { return }
        UserDefaults.standard.set(dismissedTips.sorted(), forKey: tipsKey)
    }
}

// MARK: - Einführung

/// Vollbild-Einführung mit wischbaren Seiten, Fortschrittspunkten, „Überspringen“ und „Weiter“ / „Los geht's“.
struct GVOnboardingTutorialView: View {
    /// Zusätzliche Seite „Für Admins“ vor der letzten Seite.
    let showsAdminPage: Bool
    let onFinish: () -> Void

    @Environment(PushManager.self) private var push
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var index = 0

    fileprivate struct Page: Identifiable {
        let id: String
        let symbol: String?
        let title: String
        let text: String
        var asksForNotifications = false
    }

    private var pages: [Page] {
        var list: [Page] = [
            Page(id: "welcome", symbol: nil, title: "Willkommen bei GoVital",
                 text: "Schön, dass du da bist. In 1 Minute zeigen wir dir das Wichtigste."),
            Page(id: "areas", symbol: "square.grid.2x2.fill", title: "Bereiche & Communitys",
                 text: "Oben wechselst du zwischen deinen Communitys. In jeder findest du Unterbereiche wie Finance oder Health."),
            Page(id: "posts", symbol: "text.bubble.fill", title: "Beiträge, Umfragen, Kommentare",
                 text: "Rede mit, stimm bei Umfragen ab und kommentiere. Teile auch Fotos und Videos."),
            Page(id: "events", symbol: "ticket.fill", title: "Events & Tickets",
                 text: "Sieh dir Events an und melde dich direkt an. Dein Ticket findest du dann im Profil unter „Meine Tickets“."),
            Page(id: "booking", symbol: "calendar.badge.clock", title: "Termin buchen",
                 text: "Wähl einen freien Termin, die Bestätigung kommt per E-Mail. Verschieben oder absagen kannst du später im Profil."),
            Page(id: "chat", symbol: "bubble.left.and.bubble.right.fill", title: "Chat & Mitteilungen",
                 text: "Schreib anderen Mitgliedern direkt im Chat. Mit Mitteilungen verpasst du keine Nachricht und kein Event.",
                 asksForNotifications: true)
        ]
        if showsAdminPage {
            list.append(Page(id: "admin", symbol: "checkmark.shield.fill", title: "Für Admins",
                             text: "Im Profil unter „Admin“ findest du Übersicht, Einladungen, Beitrittsanfragen und Termine verwalten. Dort steuerst du, wer dazukommt und was läuft."))
        }
        return list
    }

    private var isLast: Bool { index >= pages.count - 1 }

    var body: some View {
        let pages = pages
        ZStack {
            GVBackground()
            VStack(spacing: 0) {
                HStack {
                    Spacer()
                    if !isLast {
                        Button("Überspringen", action: onFinish)
                            .font(GVStyle.font(16, .semibold, relativeTo: .body))
                            .foregroundStyle(GVStyle.muted)
                            .frame(minHeight: 44)
                            .padding(.horizontal, 20)
                            .accessibilityHint("Schließt die Einführung")
                    }
                }
                .frame(minHeight: 52)

                TabView(selection: $index) {
                    ForEach(Array(pages.enumerated()), id: \.element.id) { offset, page in
                        GVOnboardingPageView(page: page, push: push)
                            .tag(offset)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))

                dots(count: pages.count)
                    .padding(.vertical, 16)

                Button(isLast ? "Los geht's" : "Weiter") {
                    if isLast {
                        onFinish()
                    } else {
                        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.3)) {
                            index += 1
                        }
                    }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .padding(.horizontal, 24)
                .padding(.bottom, 20)
                .frame(maxWidth: 520)
            }
        }
        .task { await push.registerIfAuthorized() }
    }

    private func dots(count: Int) -> some View {
        HStack(spacing: 8) {
            ForEach(0..<count, id: \.self) { dot in
                Capsule()
                    .fill(dot == index ? AnyShapeStyle(GVStyle.accentGradient) : AnyShapeStyle(Color.white.opacity(0.25)))
                    .frame(width: dot == index ? 22 : 8, height: 8)
            }
        }
        .animation(reduceMotion ? nil : .snappy(duration: 0.25), value: index)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Seite \(index + 1) von \(count)")
    }
}

/// Eine Seite der Einführung: großes Gold-Symbol (erste Seite: Logo), Titel, kurzer Text.
private struct GVOnboardingPageView: View {
    let page: GVOnboardingTutorialView.Page
    let push: PushManager

    @ScaledMetric(relativeTo: .largeTitle) private var symbolSize: CGFloat = 72
    @ScaledMetric(relativeTo: .largeTitle) private var logoSize: CGFloat = 132

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                Spacer(minLength: 24)
                if let symbol = page.symbol {
                    Image(systemName: symbol)
                        .font(.system(size: symbolSize, weight: .semibold))
                        .foregroundStyle(GVStyle.accentGradient)
                        .frame(width: symbolSize * 1.8, height: symbolSize * 1.8)
                        .background(GVStyle.accent.opacity(0.10), in: Circle())
                        .overlay(Circle().strokeBorder(GVStyle.accent.opacity(0.35), lineWidth: 1))
                        .accessibilityHidden(true)
                } else {
                    // Logo wie auf dem Willkommensbildschirm.
                    Image("GVFinanceLogo")
                        .resizable()
                        .scaledToFill()
                        .frame(width: logoSize, height: logoSize)
                        .clipShape(Circle())
                        .shadow(color: GVStyle.accentDeep.opacity(0.45), radius: 18)
                        .accessibilityHidden(true)
                }

                VStack(spacing: 12) {
                    Text(page.title)
                        .font(GVStyle.font(30, .bold, relativeTo: .largeTitle))
                        .foregroundStyle(GVStyle.text)
                        .multilineTextAlignment(.center)
                        .accessibilityAddTraits(.isHeader)
                    Text(page.text)
                        .font(GVStyle.font(19, .regular, relativeTo: .title3))
                        .foregroundStyle(GVStyle.muted)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .accessibilityElement(children: .combine)

                if page.asksForNotifications {
                    notificationsControl
                        .padding(.top, 6)
                }
                Spacer(minLength: 24)
            }
            .padding(.horizontal, 28)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .scrollBounceBehavior(.basedOnSize)
    }

    /// Nutzt den vorhandenen Weg der App (PushManager): fragt nur, wenn noch nie gefragt wurde, und registriert bei APNs.
    @ViewBuilder
    private var notificationsControl: some View {
        switch push.authorizationStatus {
        case .authorized, .provisional, .ephemeral:
            Label("Mitteilungen sind an", systemImage: "checkmark.circle.fill")
                .font(GVStyle.font(16, .semibold, relativeTo: .body))
                .foregroundStyle(GVStyle.leaf)
        case .denied:
            Text("Mitteilungen sind aus. Du kannst sie in den iPhone-Einstellungen einschalten.")
                .font(GVStyle.font(15, .medium, relativeTo: .callout))
                .foregroundStyle(GVStyle.muted)
                .multilineTextAlignment(.center)
        default:
            Button {
                Task { await push.requestAuthorizationIfNeeded() }
            } label: {
                Label("Mitteilungen erlauben", systemImage: "bell.badge.fill")
            }
            .buttonStyle(GVGlassButtonStyle())
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(GVStyle.accent.opacity(0.6), lineWidth: 1))
        }
    }
}

// MARK: - Tipp-Blase

/// Kleine Gold-umrandete Blase mit „Tipp“, Text und „Verstanden“. Steht direkt über dem Element, auf das sie zeigt.
/// Ohne Einführungs-Store (außerhalb der Tabs) oder schon gesehen: nichts.
struct GVTipBubble: View {
    let tip: GVTip

    @Environment(GVOnboardingStore.self) private var onboarding: GVOnboardingStore?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        if let onboarding, onboarding.showsTip(tip) {
            VStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 8) {
                    Label("Tipp", systemImage: "lightbulb.fill")
                        .font(GVStyle.font(13, .bold, relativeTo: .caption))
                        .foregroundStyle(GVStyle.accent)
                    Text(tip.text)
                        .font(GVStyle.font(15, .medium, relativeTo: .callout))
                        .foregroundStyle(GVStyle.text)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack {
                        Spacer()
                        Button("Verstanden") { close(onboarding) }
                            .font(GVStyle.font(15, .bold, relativeTo: .callout))
                            .foregroundStyle(GVStyle.accent)
                            .frame(minHeight: 44)
                    }
                }
                .padding(.horizontal, 14)
                .padding(.top, 12)
                .padding(.bottom, 2)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(GVStyle.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(GVStyle.accent, lineWidth: 1.5))

                GVTipArrow()
                    .fill(GVStyle.accent)
                    .frame(width: 16, height: 8)
                    .padding(.leading, 28)
                    .accessibilityHidden(true)
            }
            .contentShape(Rectangle())
            .onTapGesture { close(onboarding) }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("Tipp: \(tip.text)")
            .accessibilityHint("Doppeltippen schließt den Tipp")
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { close(onboarding) }
            .transition(reduceMotion ? .opacity : .scale(scale: 0.95, anchor: .bottomLeading).combined(with: .opacity))
        }
    }

    private func close(_ onboarding: GVOnboardingStore) {
        withAnimation(reduceMotion ? nil : .snappy(duration: 0.25)) {
            onboarding.dismiss(tip)
        }
    }
}

/// Kleines Dreieck unter der Blase, zeigt nach unten auf das Element.
private struct GVTipArrow: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.midX, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}
