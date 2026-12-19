import SwiftUI

/// Tab „Bereiche“: die Communitys der Marke als große Glas-Karten. Bei Mitgliedschaft stehen die Unterbereiche
/// (Kanäle) direkt auf der Karte; sonst Beitreten, Anfragen oder „Nur mit Einladung“.
/// Ohne Markenliste (404 oder älterer Server) steht hier nur die eine Community.
struct GoVitalAreasView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    @State private var path: [GVAreaRoute] = []
    @State private var requesting: GVBrandCommunity?
    @State private var busyId: String?
    @State private var creating = false
    @State private var managing = false

    /// Karten der Übersicht. Ohne Markenliste: nur die aktive Community.
    private var items: [GVAreaCommunityItem] {
        if community.brandCommunities.isEmpty {
            return [GVAreaCommunityItem(active: community)]
        }
        return community.brandCommunities.map(GVAreaCommunityItem.init(card:))
    }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(alignment: .top, spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Bereiche")
                                .font(GVStyle.font(28, .bold, relativeTo: .largeTitle))
                                .foregroundStyle(GVStyle.text)
                            Text(community.brandName.map { "Die Communitys von \($0)" } ?? "Deine Communitys und ihre Unterbereiche")
                                .font(GVStyle.font(14, .medium))
                                .foregroundStyle(GVStyle.muted)
                        }
                        Spacer(minLength: 0)
                        if community.brandCanManage {
                            Button {
                                managing = true
                            } label: {
                                Label("Marke verwalten", systemImage: "slider.horizontal.3")
                                    .labelStyle(.iconOnly)
                                    .font(.system(size: 16, weight: .semibold))
                                    .foregroundStyle(GVStyle.gold)
                                    .frame(width: 44, height: 44)
                                    .background(GVStyle.gold.opacity(0.12), in: Circle())
                                    .overlay(Circle().strokeBorder(GVStyle.gold.opacity(0.4), lineWidth: 1))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Marke verwalten")
                        }
                    }
                    .padding(.top, 12)

                    GVTipBubble(tip: .areas)

                    ForEach(items) { item in
                        GVAreaCommunityCard(item: item,
                                            channels: community.channels(of: item.id),
                                            isActive: item.id.caseInsensitiveCompare(community.communityId) == .orderedSame,
                                            busy: busyId == item.id,
                                            showsOwnerBadges: community.brandCanManage,
                                            openCommunity: { open(item, route: .community) },
                                            openChannel: { channelId in open(item, route: .channel(channelId)) },
                                            join: { Task { await join(item) } },
                                            request: { if let card = item.card { requesting = card } })
                    }

                    if community.brandCanCreate {
                        Button {
                            creating = true
                        } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "plus")
                                    .font(.system(size: 18, weight: .bold))
                                    .foregroundStyle(GVStyle.onAccent)
                                    .frame(width: 44, height: 44)
                                    .background(GVStyle.mintGradient, in: RoundedRectangle(cornerRadius: 13, style: .continuous))
                                    .accessibilityHidden(true)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Community hinzufügen")
                                        .font(GVStyle.font(17, .bold, relativeTo: .headline))
                                        .foregroundStyle(GVStyle.text)
                                    Text("Neuer Bereich in deiner Marke")
                                        .font(GVStyle.font(13))
                                        .foregroundStyle(GVStyle.muted)
                                }
                                Spacer(minLength: 0)
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .gvGlassCard(cornerRadius: 26, padding: 16)
                    }
                }
                .padding(.horizontal, 18)
                .padding(.bottom, 24)
                .frame(maxWidth: 760)
                .frame(maxWidth: .infinity)
            }
            .reservesBottomBar()
            .background(GVBackground())
            .toolbar(.hidden, for: .navigationBar)
            .refreshable {
                await community.load(session: session)
                await community.loadOtherChannels(session: session, force: true)
            }
            .task {
                // Nach einem Wechsel der Community: dorthin, wo angetippt wurde.
                if let route = community.takePendingAreaRoute() {
                    path = [route]
                }
                if Date.now.timeIntervalSince(community.lastLoadedAt ?? .distantPast) > 60 {
                    await community.load(session: session)
                }
                await community.loadOtherChannels(session: session)
            }
            // Ziel aus dem Start-Tab für die aktive Community (ohne Wechsel, der Tab bleibt bestehen).
            .onChange(of: community.activeAreaRouteReady) { _, ready in
                if ready, let route = community.takePendingAreaRoute() {
                    path = [route]
                }
            }
            .navigationDestination(for: GVAreaRoute.self) { route in
                switch route {
                case .community:
                    GoVitalCommunityAreasView()
                case .channel(let channelId):
                    if let entry = community.community {
                        CommunityMemberView(community: entry, welcome: nil, initialChannelId: channelId)
                            .navigationBarTitleDisplayMode(.inline)
                            .gvScreenBackground()
                    }
                }
            }
            .sheet(item: $requesting) { card in
                NavigationStack {
                    GoVitalJoinRequestSheet(card: card)
                }
            }
            .sheet(isPresented: $creating) {
                NavigationStack {
                    GoVitalCommunityCreateView()
                }
            }
            .sheet(isPresented: $managing) {
                NavigationStack {
                    GoVitalBrandManageView { id in
                        managing = false
                        guard let item = items.first(where: { $0.id == id }) else { return }
                        open(item, route: .community)
                    }
                }
            }
        }
    }

    /// Aktive Community: direkt öffnen. Andere: erst aktiv setzen; der Tab baut sich dabei neu auf und öffnet das Ziel.
    private func open(_ item: GVAreaCommunityItem, route: GVAreaRoute) {
        if item.id.caseInsensitiveCompare(community.communityId) == .orderedSame {
            path = [route]
            return
        }
        Task { await community.select(communityId: item.id, openingArea: route, session: session) }
    }

    /// Offene Community: aktiv setzen und gleich beitreten (dieselbe Logik wie auf der Beitrittsseite).
    private func join(_ item: GVAreaCommunityItem) async {
        busyId = item.id
        defer { busyId = nil }
        // Ziel erst nach erfolgreichem Beitritt setzen; scheitert er, bleibt nichts Veraltetes stehen.
        community.lastTab = .areas
        await community.select(communityId: item.id, session: session)
        guard community.communityId.caseInsensitiveCompare(item.id) == .orderedSame else { return }
        if community.phase == .notMember {
            await community.join(session: session)
        }
    }
}

/// Was eine Karte der Übersicht braucht, aus der Markenliste oder (ohne Marke) aus der aktiven Community.
struct GVAreaCommunityItem: Identifiable {
    let id: String
    let name: String
    let description: String?
    let logo: String?
    let memberCount: Int?
    /// member, pending oder none.
    let myStatus: String
    let role: String?
    let needsApproval: Bool
    let canRequest: Bool
    let card: GVBrandCommunity?
    /// Akzentfarbe #RRGGBB, Titelbild (data-URL) und Status für den Inhaber. Ohne Markenliste leer.
    let color: String?
    let banner: String?
    let hidden: Bool
    let archived: Bool

    init(card: GVBrandCommunity) {
        id = card.id
        name = card.name.isEmpty ? "Community" : card.name
        description = card.description
        logo = card.logo
        memberCount = card.memberCount
        myStatus = card.myStatus
        role = card.role
        needsApproval = card.needsApproval
        canRequest = card.canRequest
        self.card = card
        color = card.color
        banner = card.banner
        hidden = card.hidden
        archived = card.archived
    }

    @MainActor
    init(active store: GoVitalCommunityStore) {
        id = store.communityId
        name = store.name
        description = (store.detail?.settings.description).nonEmptyText ?? store.community?.description.nonEmptyText
        logo = store.logo
        memberCount = store.community?.memberCount
        myStatus = store.phase == .member ? "member" : "none"
        role = store.role
        needsApproval = store.detail?.settings.joinPolicy == "approval"
        canRequest = false
        card = nil
        color = nil
        banner = nil
        hidden = false
        archived = false
    }

    var isMember: Bool { myStatus == "member" }
}

/// Große Glas-Karte einer Community mit Status und (bei Mitgliedschaft) den ersten Unterbereichen.
struct GVAreaCommunityCard: View {
    let item: GVAreaCommunityItem
    let channels: [MemberCommunity.Channel]?
    let isActive: Bool
    let busy: Bool
    /// Inhaber der Marke: „Versteckt“ und „Archiviert“ stehen auf der Karte.
    var showsOwnerBadges = false
    let openCommunity: () -> Void
    let openChannel: (String) -> Void
    let join: () -> Void
    let request: () -> Void

    private static let visibleChannels = 4

    @State private var bannerImage: UIImage?

    private var accent: Color? { item.color.flatMap { Color(gvHex: $0) } }

    private var borderColor: Color {
        if let accent { return accent.opacity(isActive ? 0.75 : 0.45) }
        return isActive ? GVStyle.mint.opacity(0.45) : Color.clear
    }

    var body: some View {
        ZStack(alignment: .top) {
            if let bannerImage {
                // Titelbild als Streifen hinter dem Kopf; der Verlauf hält Name und Status lesbar.
                Color.clear
                    .frame(height: 96)
                    .frame(maxWidth: .infinity)
                    .overlay {
                        Image(uiImage: bannerImage)
                            .resizable()
                            .scaledToFill()
                    }
                    .clipped()
                    .overlay(LinearGradient(colors: [GVStyle.background.opacity(0.15), GVStyle.background.opacity(0.85)],
                                            startPoint: .top, endPoint: .bottom))
                    .opacity(0.8)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            } else if let accent {
                LinearGradient(colors: [accent.opacity(0.22), .clear], startPoint: .top, endPoint: .bottom)
                    .frame(height: 80)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
            content
                .padding(16)
        }
        .gvGlassCard(cornerRadius: 26, padding: 0)
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 26, style: .continuous)
                .strokeBorder(borderColor, lineWidth: isActive ? 1.4 : 1.1)
        )
        .opacity(item.archived ? 0.7 : 1)
        .task(id: item.banner?.count ?? 0) {
            bannerImage = await Self.decodeBanner(item.banner)
        }
    }

    /// Titelbild über die vorhandene Banner-Dekodierung (nur JPEG/PNG, Pixelgrenze), außerhalb des Haupt-Threads.
    private static func decodeBanner(_ dataURL: String?) async -> UIImage? {
        guard let dataURL else { return nil }
        return await Task.detached(priority: .utility) {
            CommunityBannerImage.image(from: dataURL)
        }.value
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 14) {
            Button(action: item.isMember ? openCommunity : {}) {
                HStack(alignment: .top, spacing: 14) {
                    GVCommunityLogo(name: item.name, logo: item.logo, size: 56)
                    VStack(alignment: .leading, spacing: 5) {
                        HStack(spacing: 6) {
                            Text(item.name)
                                .font(GVStyle.font(19, .bold, relativeTo: .headline))
                                .foregroundStyle(GVStyle.text)
                                .lineLimit(1)
                            if item.needsApproval {
                                Image(systemName: "lock.fill")
                                    .font(.system(size: 12, weight: .bold))
                                    .foregroundStyle(GVStyle.gold)
                                    .accessibilityLabel("Geschlossene Community")
                            }
                        }
                        HStack(spacing: 8) {
                            statusBadge
                            if showsOwnerBadges && item.archived {
                                GVBadge(text: "Archiviert", color: GVStyle.muted)
                            } else if showsOwnerBadges && item.hidden {
                                GVBadge(text: "Versteckt", color: GVStyle.muted)
                            }
                            if let count = item.memberCount {
                                Text(count == 1 ? "1 Mitglied" : "\(count) Mitglieder")
                                    .font(GVStyle.font(12, .medium))
                                    .foregroundStyle(GVStyle.muted)
                            }
                        }
                        if let description = item.description {
                            Text(description)
                                .font(GVStyle.font(14))
                                .foregroundStyle(GVStyle.text.opacity(0.85))
                                .lineLimit(3)
                                .multilineTextAlignment(.leading)
                        }
                    }
                    Spacer(minLength: 0)
                    if item.isMember {
                        Image(systemName: "chevron.right")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(GVStyle.muted)
                            .accessibilityHidden(true)
                    }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!item.isMember)

            if item.isMember {
                subAreas
            } else {
                joinRow
            }
        }
    }

    @ViewBuilder
    private var statusBadge: some View {
        switch item.myStatus {
        case "member":
            GVBadge(text: item.role == "owner" ? "Admin" : "Mitglied", color: item.role == "owner" ? GVStyle.gold : GVStyle.leaf)
        case "pending":
            GVBadge(text: "Anfrage offen", color: GVStyle.muted)
        default:
            EmptyView()
        }
    }

    @ViewBuilder
    private var subAreas: some View {
        if let channels {
            if channels.isEmpty {
                Text("Noch keine Unterbereiche.")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
            } else {
                VStack(spacing: 6) {
                    ForEach(channels.prefix(Self.visibleChannels)) { channel in
                        Button { openChannel(channel.id) } label: { GVSubAreaRow(channel: channel) }
                            .buttonStyle(.plain)
                    }
                    if channels.count > Self.visibleChannels {
                        Button(action: openCommunity) {
                            Text("Alle \(channels.count) Unterbereiche")
                                .font(GVStyle.font(14, .semibold))
                                .foregroundStyle(GVStyle.mint)
                                .frame(maxWidth: .infinity, minHeight: 36)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        } else {
            HStack(spacing: 8) {
                ProgressView()
                Text("Unterbereiche werden geladen …")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
            }
        }
    }

    @ViewBuilder
    private var joinRow: some View {
        switch item.myStatus {
        case "pending":
            Label("Die Admins prüfen deine Anfrage.", systemImage: "hourglass")
                .font(GVStyle.font(13, .medium))
                .foregroundStyle(GVStyle.muted)
        default:
            if item.needsApproval {
                if item.canRequest && item.card != nil {
                    Button("Anfragen", action: request)
                        .buttonStyle(GVPrimaryButtonStyle())
                } else {
                    Label("Nur mit Einladung", systemImage: "envelope.badge.shield.half.filled")
                        .font(GVStyle.font(13, .medium))
                        .foregroundStyle(GVStyle.muted)
                }
            } else {
                Button(action: join) {
                    if busy { ProgressView().tint(GVStyle.onAccent) } else { Text("Beitreten") }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(busy)
            }
        }
    }
}

/// Kompakte Zeile eines Unterbereichs auf der Community-Karte.
struct GVSubAreaRow: View {
    let channel: MemberCommunity.Channel

    private var locked: Bool {
        (channel.readRole != nil && channel.readRole != "member") || channel.abilities["read"] == false
    }

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: GVAreaPalette.icon(for: channel))
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(GVStyle.onAccent)
                .frame(width: 30, height: 30)
                .background(GVAreaPalette.color(for: channel), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                .accessibilityHidden(true)
            Text(channel.name)
                .font(GVStyle.font(15, .semibold))
                .foregroundStyle(GVStyle.text)
                .lineLimit(1)
            if locked {
                Image(systemName: "lock.fill")
                    .font(.system(size: 10, weight: .bold))
                    .foregroundStyle(GVStyle.gold)
                    .accessibilityLabel("Nur für das Team")
            }
            Spacer(minLength: 0)
            if channel.unread > 0 {
                Text(channel.unread >= 99 ? "99+" : "\(channel.unread)")
                    .font(GVStyle.font(12, .bold, relativeTo: .caption))
                    .foregroundStyle(GVStyle.onAccent)
                    .padding(.horizontal, 7)
                    .frame(minHeight: 20)
                    .background(GVStyle.mint, in: Capsule())
                    .accessibilityLabel("\(channel.unread) ungelesen")
            }
            Image(systemName: "chevron.right")
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(GVStyle.muted)
                .accessibilityHidden(true)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .contentShape(Rectangle())
    }
}
