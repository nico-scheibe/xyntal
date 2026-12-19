import SwiftUI

/// Tab „Profil“: eigenes Konto, Partner-Verzeichnis, Meine Tickets, Mitteilungen, „Über GoVital“ (Websites) und –
/// nur für Admins – die Freigaben. Die Unterseiten sind die vorhandenen Community-Ansichten.
struct GoVitalProfileView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    /// Einführung der Tab-Ansicht; fehlt außerhalb der Tabs.
    @Environment(GVOnboardingStore.self) private var onboarding: GVOnboardingStore?

    @State private var me: CurrentUser?
    @State private var loadError: String?
    @State private var showsDelete = false
    @State private var showsChangePassword = false
    @State private var toast: String?
    @State private var confirmsSignOut = false
    /// Der Server kennt die Termin-Routen (sonst bleiben „Meine Termine“ und „Termine verwalten“ ausgeblendet).
    @State private var bookingsAvailable = false
    /// Der Server kennt die Einladungen der Marke (GET /brands/:id/settings; 404/403 → „Einladungen“ ausgeblendet).
    @State private var invitesAvailable = false
    /// Offene Anfragen auf der Warteliste (Badge an „Einladungen“).
    @State private var waitlistCount = 0
    /// Mitglieder dürfen einladen (GET /communities/:id/member-invites → enabled).
    @State private var memberInvitesEnabled = false

    /// Die neuen Admin-Zeilen (Übersicht, Termine verwalten) gibt es auch für die Rolle admin.
    private var showsNewAdminRows: Bool {
        community.isOwnerOrAdmin
    }

    private var roleTitle: String {
        switch community.role {
        case "owner": return "Admin"
        case "moderator": return "Moderator"
        default: return "Mitglied"
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    profileCard

                    group(title: "Community") {
                        row("Partner-Verzeichnis", symbol: "storefront.fill") {
                            GoVitalPartnersView()
                        }
                        if bookingsAvailable {
                            row("Meine Termine", symbol: "calendar.badge.clock") {
                                GoVitalMyBookingsView()
                            }
                        }
                        if GoVitalFeatures.inviteOnly && !community.isAdmin && memberInvitesEnabled {
                            row("Jemanden einladen", symbol: "person.badge.plus") {
                                GoVitalMemberInviteView(communityId: community.communityId)
                            }
                        }
                        row("Meine Tickets", symbol: "ticket.fill") {
                            MyEventTicketsView()
                                .gvScreenBackground()
                        }
                        row("Mitteilungen", symbol: "bell.badge.fill") {
                            CommunityNotificationSettingsView(communityId: community.communityId)
                                .gvScreenBackground()
                        }
                    }

                    if community.isAdmin || community.canApprove || showsNewAdminRows {
                        group(title: "Admin", tint: GVStyle.gold) {
                            // Immer für owner/admin; geladen wird erst beim Öffnen (404/403 → freundlicher leerer Zustand).
                            if community.isOwnerOrAdmin {
                                row("Übersicht", symbol: "chart.line.uptrend.xyaxis", tint: GVStyle.gold) {
                                    GoVitalInsightsView()
                                }
                            }
                            if community.isAdmin || community.canApprove {
                            row("Beitrittsanfragen", symbol: "person.badge.plus", tint: GVStyle.gold,
                                badge: community.pendingRequests) {
                                JoinRequestsView(communityId: community.communityId) {
                                    Task { await community.load(session: session) }
                                }
                                .gvScreenBackground()
                            }
                            row("Partner freigeben", symbol: "checkmark.seal.fill", tint: GVStyle.gold) {
                                GoVitalPartnersView()
                            }
                            row("Meldungen", symbol: "flag.fill", tint: GVStyle.gold) {
                                CommunityReportsView(communityId: community.communityId)
                                    .gvScreenBackground()
                            }
                            }
                            // Nur Gründer (owner), nicht die Rolle admin.
                            if GoVitalFeatures.inviteOnly && community.isAdmin && invitesAvailable {
                                row("Einladungen", symbol: "envelope.badge.person.crop", tint: GVStyle.gold,
                                    badge: waitlistCount) {
                                    GoVitalInvitesView(communityId: community.communityId) { count in
                                        waitlistCount = count
                                    }
                                }
                            }
                            if community.isOwnerOrAdmin && bookingsAvailable {
                                row("Termine verwalten", symbol: "calendar.badge.plus", tint: GVStyle.gold) {
                                    GoVitalBookingAdminView(communityId: community.communityId)
                                }
                            }
                        }
                    }

                    group(title: "Über GoVital") {
                        Text("Websites")
                            .font(GVStyle.font(13, .semibold))
                            .foregroundStyle(GVStyle.muted)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 10)
                            .padding(.top, 6)
                            .accessibilityAddTraits(.isHeader)
                        GVWebsitesSection()
                    }

                    group(title: "Konto") {
                        Button {
                            showsChangePassword = true
                        } label: {
                            rowLabel("Passwort ändern", symbol: "key.fill", tint: GVStyle.mint)
                        }
                        .buttonStyle(.plain)
                        .disabled(me == nil)
                        if GoVitalFeatures.onboardingTutorial, let onboarding {
                            Divider().overlay(GVStyle.hairline)
                            Button {
                                onboarding.replay()
                            } label: {
                                rowLabel("Einführung erneut ansehen", symbol: "sparkles", tint: GVStyle.mint)
                            }
                            .buttonStyle(.plain)
                            .accessibilityHint("Zeigt die Einführung und alle Tipps noch einmal")
                        }
                        Divider().overlay(GVStyle.hairline)
                        Button {
                            confirmsSignOut = true
                        } label: {
                            rowLabel("Abmelden", symbol: "rectangle.portrait.and.arrow.right", tint: GVStyle.mint)
                        }
                        .buttonStyle(.plain)
                        // Direkt am Knopf, damit der Popover (iOS 26+/iPad/Mac) dort ankert statt oben am Kopf.
                        .confirmationDialog("Abmelden?", isPresented: $confirmsSignOut, titleVisibility: .visible) {
                            Button("Abmelden", role: .destructive) {
                                Task { await session.signOut() }
                            }
                        }
                        Divider().overlay(GVStyle.hairline)
                        Button {
                            showsDelete = true
                        } label: {
                            rowLabel("Konto löschen", symbol: "trash.fill", tint: .red)
                        }
                        .buttonStyle(.plain)
                        .disabled(me == nil)
                    }
                }
                .padding(.horizontal, 18)
                .padding(.top, 8)
                .padding(.bottom, 24)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .reservesBottomBar()
            .background(GVBackground())
            .navigationTitle("Profil")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    GVCommunitySwitcherButton(compact: true)
                }
            }
            .refreshable { await load() }
            .task { await load() }
            .sheet(isPresented: $showsDelete) {
                if let me {
                    DeleteAccountSheet(email: me.email)
                }
            }
            .sheet(isPresented: $showsChangePassword) {
                if let me {
                    GVChangePasswordSheet(email: me.email, name: me.displayName) {
                        toast = "Passwort geändert"
                    }
                }
            }
            .gvToast($toast)
        }
    }

    private var profileCard: some View {
        HStack(spacing: 16) {
            AvatarView(name: me?.displayName, avatar: nil, size: 64)
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 8) {
                    Text(me?.displayName ?? (loadError == nil ? "…" : "Konto"))
                        .font(GVStyle.font(20, .bold, relativeTo: .title3))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                    GVBadge(text: roleTitle, color: community.isAdmin ? GVStyle.gold : GVStyle.leaf)
                }
                if let me {
                    Text("@\(me.handle)")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(GVStyle.muted)
                    if !me.email.isEmpty {
                        Text(me.email)
                            .font(GVStyle.font(13))
                            .foregroundStyle(GVStyle.muted)
                            .lineLimit(1)
                    }
                } else if let loadError {
                    Text(loadError)
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                }
                Text(community.name)
                    .font(GVStyle.font(13, .semibold))
                    .foregroundStyle(GVStyle.mint)
            }
            Spacer(minLength: 0)
        }
        .gvGlassCard(cornerRadius: 26, padding: 18)
    }

    private func group<Content: View>(title: String, tint: Color = GVStyle.muted,
                                      @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title.uppercased())
                .font(GVStyle.font(12, .bold, relativeTo: .caption))
                .foregroundStyle(tint)
                .kerning(0.8)
                .padding(.leading, 4)
                .accessibilityAddTraits(.isHeader)
            VStack(spacing: 0) {
                content()
            }
            .gvGlassCard(cornerRadius: 20, padding: 6)
        }
    }

    private func row<Destination: View>(_ title: String, symbol: String, tint: Color = GVStyle.mint, badge: Int = 0,
                                        @ViewBuilder destination: @escaping () -> Destination) -> some View {
        NavigationLink {
            destination()
        } label: {
            rowLabel(title, symbol: symbol, tint: tint, badge: badge, chevron: true)
        }
        .buttonStyle(.plain)
    }

    private func rowLabel(_ title: String, symbol: String, tint: Color, badge: Int = 0, chevron: Bool = false) -> some View {
        HStack(spacing: 14) {
            Image(systemName: symbol)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(tint)
                .frame(width: 34, height: 34)
                .background(tint.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .accessibilityHidden(true)
            Text(title)
                .font(GVStyle.font(16, .medium))
                .foregroundStyle(GVStyle.text)
            Spacer()
            if badge > 0 {
                Text("\(badge)")
                    .font(GVStyle.font(12, .bold, relativeTo: .caption))
                    .foregroundStyle(GVStyle.onAccent)
                    .padding(.horizontal, 7)
                    .frame(minHeight: 20)
                    .background(tint, in: Capsule())
            }
            if chevron {
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(GVStyle.muted)
                    .accessibilityHidden(true)
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 9)
        .contentShape(Rectangle())
    }

    private func load() async {
        await probeFeatures()
        await probeInvites()
        do {
            me = try await session.withAccess { token in try await session.api.me(token: token) }
            loadError = nil
        } catch is CancellationError {
            return
        } catch {
            loadError = AppError.displayText(for: error)
        }
    }

    /// Einladungen: Gründer fragen die Marken-Einstellungen ab (404/403 → ausblenden) und zählen die Warteliste;
    /// Mitglieder fragen ab, ob sie einladen dürfen. Andere Fehler ändern nichts.
    private func probeInvites() async {
        guard GoVitalFeatures.inviteOnly, !GoVitalConfig.brandId.isEmpty else { return }
        let id = community.communityId
        do {
            if community.isAdmin {
                let settings = try await session.withAccess { token in
                    try await session.api.goVitalBrandSettings(brandId: GoVitalConfig.brandId, token: token)
                }
                invitesAvailable = settings != nil
                guard settings != nil else { return }
                let page = try await session.withAccess { token in
                    try await session.api.goVitalAccessRequests(brandId: GoVitalConfig.brandId, limit: 1, token: token)
                }
                waitlistCount = page.total ?? page.requests.count
            } else {
                let invites = try await session.withAccess { token in
                    try await session.api.goVitalMemberInvites(communityId: id, token: token)
                }
                memberInvitesEnabled = invites?.enabled ?? false
            }
        } catch is CancellationError {
            return
        } catch {}
    }

    /// Fragt über die leichte Route GET /communities/:id/booking ab, ob der Server Termine schon kennt (404 → ausblenden).
    /// Andere Fehler ändern nichts.
    private func probeFeatures() async {
        let id = community.communityId
        do {
            let info = try await session.withAccess { token in
                try await session.api.goVitalBookingInfo(communityId: id, token: token)
            }
            bookingsAvailable = info != nil
        } catch is CancellationError {
            return
        } catch {}
    }
}
