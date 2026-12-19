import SwiftUI

// MARK: - Beitrag öffnen

/// Beitrag aus der Übersicht. Es gibt keinen Abruf eines einzelnen Beitrags; die App lädt den Kanal
/// (GET /channels/:id/posts, wie der Kanal-Feed) und zeigt den Beitrag in der bestehenden Beitragsansicht.
struct GVInsightsPostTarget: Hashable {
    let postId: String
    var channelId: String?
    var channelName: String
    var communityName: String
    /// Vom Kommentar aus: die Kommentare öffnen sich gleich mit.
    var openComments: Bool
    /// Top-Beiträge der Übersicht liefern keinen Kanal. Er wird dann über die Beitragsliste (sort=top) nachgeschlagen.
    var lookupCommunityId: String?
    var lookupDays: Int = 30

    init(post: GVInsightsPostItem) {
        postId = post.id
        channelId = Optional(post.channelId).nonEmptyText
        channelName = post.channelName
        communityName = post.communityName
        openComments = false
    }

    init(comment: GVInsightsCommentItem) {
        postId = comment.postId
        channelId = Optional(comment.channelId).nonEmptyText
        channelName = comment.channelName
        communityName = comment.communityName
        openComments = true
    }

    init(topPost: GVInsights.TopPost, communityId: String, days: Int) {
        postId = topPost.id
        channelId = nil
        channelName = topPost.areaName
        communityName = ""
        openComments = false
        lookupCommunityId = communityId
        lookupDays = days
    }
}

struct GVInsightsPostView: View {
    @Environment(SessionStore.self) private var session

    let target: GVInsightsPostTarget

    @State private var post: ChannelPost?
    @State private var channelName = ""
    @State private var loaded = false
    @State private var gone = false
    @State private var errorText: String?
    @State private var liking = false
    @State private var showComments = false
    @State private var commentsOpened = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let errorText { GVErrorCard(text: errorText) }
                if let post {
                    let place = [channelName.isEmpty ? nil : "#\(channelName)", Optional(target.communityName).nonEmptyText]
                        .compactMap { $0 }.joined(separator: " · ")
                    if !place.isEmpty {
                        Text(place)
                            .font(GVStyle.font(13, .semibold, relativeTo: .footnote))
                            .foregroundStyle(GVStyle.muted)
                            .lineLimit(1)
                    }
                    MemberPostView(post: post, canDelete: false, canClosePoll: false, pollBusy: liking,
                                   canReact: true, canComment: true, canVote: false,
                                   onToggleLike: { Task { await toggleLike() } },
                                   onDelete: {}, onVote: { _ in }, onClosePoll: {})
                        .padding(.horizontal, 16)
                        .background(GVStyle.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(GVStyle.cardStroke, lineWidth: 1))
                } else if gone {
                    GVEmptyState(text: "Diesen Beitrag gibt es nicht mehr.", symbol: "text.bubble",
                                 detail: "Er wurde gelöscht oder liegt in einem Bereich, den du nicht lesen kannst.")
                } else if !loaded {
                    ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity).padding(.top, 40)
                } else {
                    Button("Erneut versuchen") { Task { await load() } }
                        .buttonStyle(GVGlassButtonStyle())
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .reservesBottomBar()
        .background(GVBackground())
        .navigationTitle("Beitrag")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { if post == nil { await load() } }
        .sheet(isPresented: $showComments) {
            if let post { PostCommentsView(post: post) }
        }
    }

    private func load() async {
        errorText = nil
        do {
            var channelId = target.channelId
            var name = target.channelName
            if channelId == nil, let lookup = target.lookupCommunityId {
                let page = try await session.withAccess { token in
                    try await session.api.goVitalInsightsPosts(communityId: lookup, days: target.lookupDays, top: true,
                                                               cursor: nil, limit: 50, token: token)
                }
                if let match = page.items.first(where: { $0.id == target.postId }) {
                    channelId = Optional(match.channelId).nonEmptyText
                    if !match.channelName.isEmpty { name = match.channelName }
                }
            }
            guard let channelId else {
                gone = true
                loaded = true
                return
            }
            let posts = try await session.withAccess { token in
                try await session.api.channelPosts(channelId: channelId, token: token)
            }
            channelName = name
            post = posts.first { $0.id == target.postId }
            gone = post == nil
            loaded = true
            if post != nil, target.openComments, !commentsOpened {
                commentsOpened = true
                showComments = true
            }
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
            loaded = true
        }
    }

    private func toggleLike() async {
        guard let current = post, !liking else { return }
        liking = true
        defer { liking = false }
        do {
            let reactions = try await session.withAccess { token in
                try await session.api.toggleReaction(postId: current.id, emoji: ChannelPost.likeEmoji, token: token)
            }
            post?.reactions = reactions
            errorText = nil
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Termine

/// Bestehende Admin-Buchungsliste. Zeitzone und Terminarten kommen aus GET booking/admin; ohne sie gilt Europe/Berlin.
struct GVInsightsBookingsView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String

    @State private var admin: GVBookingAdmin?
    @State private var loaded = false

    var body: some View {
        if loaded {
            GoVitalBookingAdminListView(communityId: communityId,
                                        zone: GVBookingFormat.timeZone(admin?.settings.timeZone),
                                        types: admin?.types ?? [])
        } else {
            ProgressView()
                .tint(GVStyle.accent)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(GVBackground())
                .navigationTitle("Buchungen")
                .navigationBarTitleDisplayMode(.inline)
                .task {
                    admin = try? await session.withAccess { token in
                        try await session.api.goVitalBookingAdmin(communityId: communityId, token: token)
                    } ?? nil
                    loaded = true
                }
        }
    }
}

// MARK: - Mitglieds-Detail

struct GVInsightsMemberDetailView: View {
    @Environment(SessionStore.self) private var session
    @Environment(ConversationsStore.self) private var conversations

    let communityId: String
    let member: GVInsightsMemberRef
    let days: Int

    private struct RoleChange: Identifiable {
        let membership: GVInsightsMembership
        let role: String
        var id: String { membership.id + role }
    }

    @State private var detail: GVInsightsMemberDetail?
    @State private var loaded = false
    @State private var gone = false
    @State private var forbidden = false
    @State private var errorText: String?
    @State private var myId: String?

    @State private var startingChat = false
    @State private var actionError: String?
    @State private var openConversation: Conversation?

    @State private var choosingCommunity = false
    @State private var roleSheet: GVInsightsMembership?
    @State private var stagedChange: RoleChange?
    @State private var pendingChange: RoleChange?
    @State private var changingRole = false
    @State private var toast: String?
    @State private var postTarget: GVInsightsPostTarget?

    private var name: String { detail?.user.name ?? member.name }
    private var isSelf: Bool { myId != nil && myId == member.userId }

    private var changeable: [GVInsightsMembership] {
        (detail?.communities ?? []).filter { !$0.founder && $0.role != "owner" }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                if gone {
                    GVEmptyState(text: "\(member.name) ist kein Mitglied mehr.", symbol: "person.crop.circle.badge.xmark")
                } else if forbidden {
                    GVEmptyState(text: "Du hast keinen Zugriff mehr auf diese Übersicht.", symbol: "lock.fill")
                } else if let detail {
                    content(detail)
                } else if let errorText {
                    GVErrorCard(text: errorText)
                    Button("Erneut versuchen") { Task { await load() } }
                        .buttonStyle(GVGlassButtonStyle())
                } else if !loaded {
                    ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity).padding(.top, 40)
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .reservesBottomBar()
        .background(GVBackground())
        .navigationTitle(name)
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { if detail == nil { await load() } }
        .gvToast($toast)
        .navigationDestination(item: $openConversation) { conversation in
            ChatView(conversation: conversation)
        }
        .navigationDestination(item: $postTarget) { target in
            GVInsightsPostView(target: target)
        }
        .confirmationDialog("In welcher Community?", isPresented: $choosingCommunity, titleVisibility: .visible) {
            ForEach(changeable) { membership in
                Button("\(membership.name) (\(GVInsightsRole.title(membership.role)))") { roleSheet = membership }
            }
            Button("Abbrechen", role: .cancel) {}
        }
        .sheet(item: $roleSheet, onDismiss: {
            // Der Dialog erscheint erst, wenn das Blatt weg ist.
            if let stagedChange {
                pendingChange = stagedChange
                self.stagedChange = nil
            }
        }) { membership in
            GVInsightsRoleSheet(name: name, membership: membership) { role in
                stagedChange = RoleChange(membership: membership, role: role)
                roleSheet = nil
            }
        }
        .alert(Text("Rolle von \(name) ändern?"),
               isPresented: Binding(get: { pendingChange != nil }, set: { if !$0 { pendingChange = nil } }),
               presenting: pendingChange) { change in
            Button("Rolle ändern") { Task { await apply(change) } }
            Button("Abbrechen", role: .cancel) {}
        } message: { change in
            Text("\(name) ist in \(change.membership.name) dann \(GVInsightsRole.title(change.role)).")
        }
    }

    // MARK: Inhalt

    @ViewBuilder
    private func content(_ detail: GVInsightsMemberDetail) -> some View {
        header(detail)

        if let actionError { GVErrorCard(text: actionError) }

        if !isSelf {
            VStack(spacing: 10) {
                Button {
                    Task { await startChat() }
                } label: {
                    if startingChat {
                        ProgressView().tint(GVStyle.onAccent)
                    } else {
                        Label("Nachricht schreiben", systemImage: "bubble.left.fill")
                    }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(startingChat)

                if !changeable.isEmpty {
                    Button {
                        if changeable.count > 1 {
                            choosingCommunity = true
                        } else {
                            roleSheet = changeable.first
                        }
                    } label: {
                        if changingRole {
                            ProgressView().tint(GVStyle.text)
                        } else {
                            Label("Rolle ändern", systemImage: "person.badge.key.fill")
                        }
                    }
                    .buttonStyle(GVGlassButtonStyle())
                    .disabled(changingRole)
                } else {
                    Text(detail.communities.contains(where: \.founder) ? "Gründer – Rolle nicht änderbar" : "Admin – Rolle nicht änderbar")
                        .font(GVStyle.font(14))
                        .foregroundStyle(GVStyle.muted)
                        .frame(maxWidth: .infinity)
                }
            }
        }

        stats(detail)

        let multi = detail.communities.count > 1
        VStack(alignment: .leading, spacing: 10) {
            GVSectionTitle(title: "Letzte Beiträge")
            if detail.recentPosts.isEmpty {
                GVEmptyState(text: "Keine Beiträge in diesem Zeitraum.", symbol: "text.bubble")
            } else {
                ForEach(detail.recentPosts) { post in
                    Button { postTarget = GVInsightsPostTarget(post: post) } label: {
                        GVInsightsPostRow(post: post, showsCommunity: multi)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        VStack(alignment: .leading, spacing: 10) {
            GVSectionTitle(title: "Letzte Kommentare")
            if detail.recentComments.isEmpty {
                GVEmptyState(text: "Keine Kommentare in diesem Zeitraum.", symbol: "bubble.left")
            } else {
                ForEach(detail.recentComments) { comment in
                    Button { postTarget = GVInsightsPostTarget(comment: comment) } label: {
                        GVInsightsCommentRow(comment: comment, showsCommunity: multi)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private func header(_ detail: GVInsightsMemberDetail) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 14) {
                AvatarView(name: detail.user.name, avatar: detail.user.avatar, size: 80)
                VStack(alignment: .leading, spacing: 3) {
                    Text(detail.user.name)
                        .font(GVStyle.font(24, .bold, relativeTo: .title2))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(2)
                    if let handle = detail.user.handle {
                        Text("@\(handle)")
                            .font(GVStyle.font(14))
                            .foregroundStyle(GVStyle.muted)
                            .lineLimit(1)
                    }
                }
            }
            if !detail.communities.isEmpty {
                VStack(spacing: 0) {
                    ForEach(Array(detail.communities.enumerated()), id: \.element.id) { index, membership in
                        if index > 0 { Divider().overlay(GVStyle.hairline) }
                        HStack {
                            Text(membership.name)
                                .font(GVStyle.font(15, .medium))
                                .foregroundStyle(GVStyle.text)
                                .lineLimit(1)
                            Spacer()
                            GVInsightsRoleBadge(role: membership.role)
                        }
                        .padding(.vertical, 8)
                        .accessibilityElement(children: .combine)
                    }
                }
                .gvGlassCard(cornerRadius: 18, padding: 12)
            }
            VStack(alignment: .leading, spacing: 2) {
                if let joined = detail.communities.compactMap(\.joinedDate).min() {
                    Text("Dabei seit \(GVInsightsFormat.dayMonthYear(joined))")
                }
                if let active = ISODate.parse(detail.lastActiveAt) {
                    Text("Zuletzt aktiv \(GVInsightsFormat.relative(active, datePrefix: "am "))")
                } else {
                    Text("Noch nicht aktiv")
                }
            }
            .font(GVStyle.font(14))
            .foregroundStyle(GVStyle.muted)
        }
    }

    private func stats(_ detail: GVInsightsMemberDetail) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            GVSectionTitle(title: "Letzte \(days) Tage")
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 12)], spacing: 12) {
                GVStatTile(title: "Beiträge", value: "\(detail.counts.posts)", detail: nil, symbol: "text.bubble.fill")
                GVStatTile(title: "Kommentare", value: "\(detail.counts.comments)", detail: nil, symbol: "bubble.left.fill")
                GVStatTile(title: "Reaktionen", value: "\(detail.counts.reactions)", detail: nil, symbol: "heart.fill")
                GVStatTile(title: "Event-Zusagen", value: "\(detail.counts.eventsGoing)", detail: nil, symbol: "calendar")
                GVStatTile(title: "Termine", value: "\(detail.counts.bookings)", detail: nil, symbol: "calendar.badge.clock")
            }
        }
    }

    // MARK: Laden und Aktionen

    private func load() async {
        do {
            async let me = try? session.withAccess { token in try await session.api.me(token: token) }
            let result = try await session.withAccess { token in
                try await session.api.goVitalInsightsMember(communityId: communityId, userId: member.userId, days: days, token: token)
            }
            myId = await me?.id
            detail = result
            gone = false
            forbidden = false
            errorText = nil
            loaded = true
        } catch is CancellationError {
            return
        } catch let error as AppError where error.isGoVitalInsightsGone {
            detail = nil
            gone = true
            loaded = true
        } catch let error as AppError where error.isGoVitalInsightsForbidden {
            detail = nil
            forbidden = true
            loaded = true
        } catch {
            if detail == nil { errorText = AppError.displayText(for: error) } else { actionError = AppError.displayText(for: error) }
            loaded = true
        }
    }

    /// Wie in der Mitglieder-Ansicht von Xyntal: Direktnachricht anlegen (oder die bestehende holen) und den Chat öffnen.
    private func startChat() async {
        guard !startingChat else { return }
        startingChat = true
        actionError = nil
        defer { startingChat = false }
        do {
            var conversation = try await session.withAccess { token in
                try await session.api.createDirectConversation(userId: member.userId, token: token)
            }
            if !conversation.isDirect {
                conversation.kind = "dm"
                conversation.partnerId = member.userId
            }
            conversations.cache(Profile(id: member.userId, displayName: name, handle: detail?.user.handle,
                                        avatar: detail?.user.avatar))
            conversations.upsert(conversation)
            openConversation = conversation
        } catch is CancellationError {
            return
        } catch {
            actionError = AppError.displayText(for: error)
        }
    }

    private func apply(_ change: RoleChange) async {
        guard !changingRole else { return }
        changingRole = true
        actionError = nil
        defer { changingRole = false }
        do {
            try await session.withAccess { token in
                try await session.api.setCommunityRole(communityId: change.membership.id, userId: member.userId,
                                                       role: change.role, token: token)
            }
            if let index = detail?.communities.firstIndex(where: { $0.id == change.membership.id }) {
                detail?.communities[index].role = change.role
            }
            toast = "Rolle geändert"
        } catch is CancellationError {
            return
        } catch {
            actionError = AppError.displayText(for: error)
        }
    }
}

/// Blatt „Rolle ändern“: Mitglied oder Moderator, die aktuelle Rolle ist vorausgewählt.
private struct GVInsightsRoleSheet: View {
    @Environment(\.dismiss) private var dismiss

    let name: String
    let membership: GVInsightsMembership
    let onContinue: (String) -> Void

    @State private var role: String

    init(name: String, membership: GVInsightsMembership, onContinue: @escaping (String) -> Void) {
        self.name = name
        self.membership = membership
        self.onContinue = onContinue
        _role = State(initialValue: membership.role == "moderator" ? "moderator" : "member")
    }

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 18) {
                Text("Welche Rolle soll \(name) in \(membership.name) haben?")
                    .font(GVStyle.font(15))
                    .foregroundStyle(GVStyle.muted)
                HStack(spacing: 8) {
                    GVChip(title: "Mitglied", selected: role == "member") { role = "member" }
                    GVChip(title: "Moderator", selected: role == "moderator") { role = "moderator" }
                }
                Spacer(minLength: 0)
                Button("Weiter") { onContinue(role) }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(role == membership.role)
            }
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(GVBackground())
            .navigationTitle("Rolle ändern")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium])
    }
}
