import SwiftUI

/// Info-Seite einer Community für alle Mitglieder: Logo, Name, Beschreibung, Mitteilungen, Einladen, Teilen,
/// Kanäle mit „neu“, Medien, Mitglieder, eigene Beiträge, Moderation, Einstellungen und Verlassen.
struct CommunityInfoView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let store: MemberCommunityStore
    let community: DiscoverCommunity
    /// Die Community wurde verlassen oder gelöscht: die Innenansicht schließt sich.
    let onGone: () -> Void

    @State private var members: [CommunityMemberEntry] = []
    @State private var askLeave = false
    @State private var isLeaving = false
    /// Fehler beim Verlassen. Erscheint als Hinweis, nicht dauerhaft auf der Seite.
    @State private var leaveError: String?

    private var settings: MemberCommunity.Settings { store.settings ?? .empty }
    /// Rolle und Rechte sind geladen. Vorher zeigt die Seite nichts an, das nur für Mitglieder gilt.
    private var hasSettings: Bool { store.settings != nil }
    private var name: String { settings.name.isEmpty ? (community.name.nonEmptyText ?? "Community") : settings.name }
    private var about: String { settings.description.isEmpty ? (community.description ?? "") : settings.description }
    private var canInvite: Bool { settings.isAdmin }

    var body: some View {
        List {
            header
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets(top: 8, leading: 0, bottom: 8, trailing: 0))
            if !hasSettings, let loadError = store.loadError {
                Section {
                    Text(loadError).foregroundStyle(.red)
                    Button("Erneut versuchen") { Task { await store.load() } }
                }
            }
            channelSection
            Section {
                NavigationLink {
                    CommunityMediaView(communityId: store.id)
                } label: {
                    infoRow("Medien, Links und Dateien")
                }
                NavigationLink {
                    if settings.canRemoveMembers {
                        CommunityMembersManageView(communityId: store.id, isAdmin: settings.isAdmin)
                    } else {
                        CommunityMemberListView(members: members)
                    }
                } label: {
                    HStack {
                        Text("Mitglieder").font(.body.weight(.medium))
                        Spacer()
                        AvatarStack(members: Array(members.prefix(4)))
                    }
                }
                NavigationLink {
                    MyCommunityPostsView(communityId: store.id)
                } label: {
                    infoRow("Meine Beiträge", value: "\(settings.myPostCount)")
                }
            }
            if settings.canApprove {
                Section("Moderation") {
                    NavigationLink {
                        JoinRequestsView(communityId: store.id) { Task { await store.load() } }
                    } label: {
                        infoRow("Beitrittsanfragen", value: settings.pendingRequests > 0 ? "\(settings.pendingRequests)" : nil)
                    }
                    NavigationLink {
                        CommunityReportsView(communityId: store.id)
                    } label: {
                        infoRow("Meldungen")
                    }
                }
            }
            Section {
                if !hasSettings {
                    HStack {
                        Label("Einstellungen", systemImage: "gearshape")
                            .font(.body.weight(.medium))
                        Spacer()
                        if store.loadError == nil { ProgressView() }
                    }
                    .foregroundStyle(Theme.muted)
                } else if settings.isAdmin {
                    NavigationLink {
                        CommunitySettingsView(store: store, settings: settings) {
                            Task { await store.load() }
                        } onDeleted: {
                            leaveScreen()
                        }
                    } label: {
                        Label("Einstellungen", systemImage: "gearshape")
                            .font(.body.weight(.medium))
                    }
                } else {
                    HStack {
                        Label("Einstellungen", systemImage: "gearshape")
                            .font(.body.weight(.medium))
                        Spacer()
                        Text("Nur Admins")
                            .font(.system(.caption, design: .monospaced))
                            .foregroundStyle(Theme.muted)
                    }
                    .foregroundStyle(Theme.muted)
                }
            }
            // Der Gründer kann nicht austreten (er kann die Community in den Einstellungen schließen), Admins auch nicht.
            if hasSettings && !settings.isAdmin && !settings.founder && !community.official {
                Section {
                    Button(role: .destructive) {
                        askLeave = true
                    } label: {
                        HStack {
                            Spacer()
                            if isLeaving { ProgressView() } else { Text("Community verlassen") }
                            Spacer()
                        }
                    }
                    .disabled(isLeaving)
                }
            }
        }
        .navigationTitle("Community")
        .navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("Community wirklich verlassen?", isPresented: $askLeave, titleVisibility: .visible) {
            Button("Verlassen", role: .destructive) { Task { await leave() } }
        } message: {
            Text("Du siehst die Beiträge dann nicht mehr. Wenn die Community geschlossen ist, brauchst du für die Rückkehr eine neue Einladung.")
        }
        .alert("Verlassen hat nicht geklappt", isPresented: Binding(get: { leaveError != nil }, set: { if !$0 { leaveError = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(leaveError ?? "")
        }
        .task {
            // Rolle und Kanäle fehlen noch (Laden lief nicht oder schlug fehl): hier nachladen.
            if store.settings == nil { await store.load() }
        }
        .task {
            members = (try? await session.withAccess { token in
                try await session.api.communityMembers(communityId: store.id, token: token)
            }) ?? []
        }
    }

    // MARK: - Teile

    private var header: some View {
        VStack(spacing: 10) {
            AvatarView(name: name, avatar: store.avatar, size: 72, shape: .roundedSquare)
            Text(name)
                .font(.title2.weight(.bold))
                .multilineTextAlignment(.center)
            if !about.isEmpty {
                Text(about)
                    .font(.subheadline)
                    .foregroundStyle(Theme.muted)
                    .multilineTextAlignment(.center)
            }
            HStack(spacing: 10) {
                NavigationLink {
                    CommunityNotificationSettingsView(communityId: store.id)
                } label: {
                    actionTile("Mitteilungen", symbol: "bell", tint: .yellow)
                }
                if canInvite {
                    NavigationLink {
                        InviteLinksView(communityId: store.id)
                    } label: {
                        actionTile("Einladen", symbol: "person.badge.plus", tint: .green)
                    }
                } else {
                    actionTile("Einladen", symbol: "person.badge.plus", tint: .green)
                        .opacity(0.45)
                        .accessibilityHint("Einladungslinks erstellen nur Admins")
                }
                ShareLink(item: shareText) {
                    actionTile("Teilen", symbol: "square.and.arrow.up", tint: .blue)
                }
            }
            .buttonStyle(.plain)
            .padding(.top, 6)
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 4)
    }

    private var channelSection: some View {
        Section("Kanäle") {
            ForEach(Array(store.channels.enumerated()), id: \.element.id) { index, channel in
                Button {
                    Task {
                        await store.select(channelId: channel.id)
                        dismiss()
                    }
                } label: {
                    HStack(spacing: 12) {
                        Circle()
                            .fill(Self.channelTints[index % Self.channelTints.count])
                            .frame(width: 8, height: 8)
                        Text(channel.name)
                            .font(.body.weight(.medium))
                            .foregroundStyle(.primary)
                        Spacer()
                        if channel.unread > 0 {
                            Text("\(channel.unread) neu")
                                .font(.system(.caption, design: .monospaced))
                                .foregroundStyle(Theme.accentText)
                        } else if !channel.canPost {
                            Image(systemName: "lock")
                                .font(.caption)
                                .foregroundStyle(Theme.muted)
                                .accessibilityLabel("Nur lesen")
                        }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func actionTile(_ title: String, symbol: String, tint: Color) -> some View {
        VStack(spacing: 6) {
            Image(systemName: symbol).font(.title3).foregroundStyle(tint)
            Text(title).font(.footnote.weight(.medium)).foregroundStyle(.primary)
        }
        .frame(maxWidth: .infinity, minHeight: 64)
        .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
    }

    private func infoRow(_ title: String, value: String? = nil) -> some View {
        HStack {
            Text(title).font(.body.weight(.medium))
            Spacer()
            if let value {
                Text(value).font(.system(.callout, design: .monospaced)).foregroundStyle(Theme.muted)
            }
        }
    }

    private static let channelTints: [Color] = [.blue, .yellow, .green, .orange, .purple, .pink]

    private var shareText: String {
        "Schau dir die Community „\(name)“ auf Xyntal an: https://xyntal.com"
    }

    // MARK: - Aktionen

    private func leave() async {
        isLeaving = true
        defer { isLeaving = false }
        do {
            try await session.withAccess { token in
                try await session.api.leaveCommunity(communityId: store.id, token: token)
            }
            leaveScreen()
        } catch {
            leaveError = AppError.displayText(for: error)
        }
    }

    private func leaveScreen() {
        dismiss()
        onGone()
    }
}

/// Bis zu vier Avatare, leicht überlappend.
private struct AvatarStack: View {
    let members: [CommunityMemberEntry]

    var body: some View {
        HStack(spacing: -8) {
            ForEach(members) { member in
                AvatarView(name: member.name, avatar: member.avatar, size: 26)
                    .overlay(Circle().stroke(Color(.systemBackground), lineWidth: 2))
            }
        }
        .accessibilityHidden(true)
    }
}

/// Mitgliederliste für normale Mitglieder: Name und Rolle, ohne Werkzeuge.
struct CommunityMemberListView: View {
    let members: [CommunityMemberEntry]

    var body: some View {
        List(members) { member in
            HStack(spacing: 10) {
                AvatarView(name: member.name, avatar: member.avatar, size: 36)
                Text(member.name)
                Spacer()
                if member.role != "member" {
                    Text(member.roleTitle).font(.caption).foregroundStyle(Theme.muted)
                }
            }
        }
        .navigationTitle("Mitglieder")
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Deine Beiträge in dieser Community, neueste zuerst.
struct MyCommunityPostsView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String

    @State private var posts: [MyCommunityPost] = []
    @State private var hasLoaded = false
    @State private var errorText: String?

    var body: some View {
        List {
            if let errorText {
                Text(errorText).foregroundStyle(.red)
            } else if hasLoaded && posts.isEmpty {
                Text("Du hast hier noch nichts gepostet.").foregroundStyle(Theme.muted)
            }
            ForEach(posts) { post in
                VStack(alignment: .leading, spacing: 4) {
                    Text(post.body.isEmpty ? (post.hasAttachments ? "📎 Anhang" : "Umfrage") : post.body)
                        .lineLimit(4)
                    if let date = post.date {
                        Text(date, format: .dateTime.day().month().year().hour().minute())
                            .font(.caption)
                            .foregroundStyle(Theme.muted)
                    }
                }
            }
        }
        .navigationTitle("Meine Beiträge")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            do {
                posts = try await session.withAccess { token in
                    try await session.api.myCommunityPosts(communityId: communityId, token: token)
                }
            } catch {
                errorText = AppError.displayText(for: error)
            }
            hasLoaded = true
        }
    }
}

/// „Medien, Links und Dateien“ wie in einem Chat: Bilder und Videos als Raster, Links und Dateien als Liste.
struct CommunityMediaView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.openURL) private var openURL

    let communityId: String

    @State private var kind: CommunityMediaKind = .media
    @State private var items: [CommunityMediaKind: [CommunityMediaItem]] = [:]
    @State private var errorText: String?
    @State private var viewer: ImageViewerRequest?

    private var current: [CommunityMediaItem]? { items[kind] }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Picker("Art", selection: $kind) {
                    ForEach(CommunityMediaKind.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)

                if let errorText {
                    Text(errorText).foregroundStyle(.red)
                } else if let current {
                    if current.isEmpty {
                        Text(emptyText)
                            .foregroundStyle(Theme.muted)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 40)
                    } else {
                        switch kind {
                        case .media: mediaGrid(current)
                        case .links: linkList(current)
                        case .files: PostFileList(files: current.compactMap(\.attachment))
                        }
                    }
                } else {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
                }
            }
            .padding(16)
        }
        .navigationTitle("Medien, Links und Dateien")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: kind) { await load(kind) }
        .fullScreenCover(item: $viewer) { request in
            ImageViewer(images: request.images, start: request.start)
        }
    }

    private var emptyText: String {
        switch kind {
        case .media: return "Noch keine Bilder oder Videos."
        case .links: return "Noch keine Links."
        case .files: return "Noch keine Dateien."
        }
    }

    private func mediaGrid(_ list: [CommunityMediaItem]) -> some View {
        let attachments = list.compactMap(\.attachment)
        let images = attachments.filter(\.isImage)
        let columns = Array(repeating: GridItem(.flexible(), spacing: 2), count: 3)
        return LazyVGrid(columns: columns, spacing: 2) {
            ForEach(attachments) { attachment in
                GeometryReader { proxy in
                    PhotoTile(attachment: attachment,
                              size: CGSize(width: proxy.size.width, height: proxy.size.width),
                              allowAutoLoad: !LowDataMonitor.shared.isConstrained,
                              isStranger: false,
                              remainder: nil) {
                        if let index = images.firstIndex(of: attachment) {
                            viewer = ImageViewerRequest(images: images, start: index)
                        }
                    }
                }
                .aspectRatio(1, contentMode: .fit)
                .clipped()
            }
        }
    }

    private func linkList(_ list: [CommunityMediaItem]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(list) { item in
                Button {
                    if let url = Self.url(item.url) { openURL(url) }
                } label: {
                    HStack(alignment: .top, spacing: 12) {
                        Image(systemName: "link")
                            .frame(width: 32, height: 32)
                            .background(Color.primary.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.url ?? "").foregroundStyle(Theme.accentText).lineLimit(2)
                            Text("\(item.author) · #\(item.channel)")
                                .font(.caption)
                                .foregroundStyle(Theme.muted)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.vertical, 8)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                Divider()
            }
        }
    }

    /// Nur http(s); eine Adresse ohne Schema bekommt https.
    private static func url(_ text: String?) -> URL? {
        guard let text, !text.isEmpty else { return nil }
        let full = text.lowercased().hasPrefix("http") ? text : "https://\(text)"
        guard let url = URL(string: full), let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http" else { return nil }
        return url
    }

    private func load(_ kind: CommunityMediaKind) async {
        guard items[kind] == nil else { return }
        do {
            let list = try await session.withAccess { token in
                try await session.api.communityMedia(communityId: communityId, kind: kind, token: token)
            }
            items[kind] = list
            errorText = nil
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}
