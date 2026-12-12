import SwiftUI

/// Kommentare unter einem Beitrag, mit Antworten eine Ebene tief. Unten die Schreibzeile.
/// Jeder Kommentar lässt sich melden, eigene löschen; Admins und Moderatoren löschen jeden.
struct PostCommentsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let post: ChannelPost
    /// Ohne das Kanal-Recht „Kommentieren“ fehlt das Eingabefeld.
    var canComment = true
    /// Neue Anzahl für den Beitrag, wenn sich etwas geändert hat.
    var onCountChanged: (Int) -> Void = { _ in }

    @State private var comments: [PostComment] = []
    @State private var hasLoaded = false
    @State private var loadError: String?
    @State private var draft = ""
    @State private var replyTo: PostComment?
    @State private var isSending = false
    @State private var sendError: String?
    @State private var reporting: PostComment?
    @State private var deleting: PostComment?
    @FocusState private var composerFocused: Bool

    private struct CommentThread: Identifiable {
        let parent: PostComment
        let answers: [PostComment]
        var id: String { parent.id }
    }

    /// Oberste Kommentare in Reihenfolge, jeweils mit ihren Antworten.
    private var threads: [CommentThread] {
        comments.filter { $0.parentId == nil }.map { parent in
            CommentThread(parent: parent, answers: comments.filter { $0.parentId == parent.id })
        }
    }

    var body: some View {
        NavigationStack {
            List {
                if !hasLoaded {
                    ProgressView().frame(maxWidth: .infinity)
                        .listRowSeparator(.hidden)
                } else if let loadError, comments.isEmpty {
                    ContentUnavailableView {
                        Label("Kommentare nicht geladen", systemImage: "wifi.exclamationmark")
                    } description: {
                        Text(loadError)
                    } actions: {
                        Button("Erneut versuchen") { Task { await load() } }
                    }
                } else if comments.isEmpty {
                    Text("Noch keine Kommentare. Schreib den ersten!")
                        .foregroundStyle(Theme.muted)
                        .listRowSeparator(.hidden)
                } else {
                    ForEach(threads) { thread in
                        commentRow(thread.parent, isAnswer: false)
                        ForEach(thread.answers) { answer in
                            commentRow(answer, isAnswer: true)
                        }
                    }
                }
            }
            .listStyle(.plain)
            .refreshable { await load() }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if canComment { composer }
            }
            .navigationTitle("Kommentare")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fertig") { dismiss() }
                }
            }
            .sheet(item: $reporting) { comment in
                CommunityReportSheet(target: .comment(comment.id), authorId: comment.authorId, authorName: comment.author)
            }
            .alert("Kommentar löschen?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } })) {
                Button("Löschen", role: .destructive) {
                    if let deleting { Task { await delete(deleting) } }
                }
                Button("Abbrechen", role: .cancel) {}
            } message: {
                Text("Antworten darauf werden mit gelöscht.")
            }
        }
        .tint(Theme.accentText)
        .task { await load() }
    }

    @ViewBuilder
    private func commentRow(_ comment: PostComment, isAnswer: Bool) -> some View {
        HStack(alignment: .top, spacing: 10) {
            AvatarView(name: comment.author, avatar: nil, size: isAnswer ? 26 : 32, tone: .calm)
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(verbatim: comment.author)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                    if let badge = comment.roleBadge {
                        Text(badge)
                            .font(.caption.weight(.medium))
                            .foregroundStyle(Theme.muted)
                            .padding(.horizontal, 6)
                            .overlay(Capsule().stroke(Theme.muted.opacity(0.5), lineWidth: 1))
                    }
                    if let date = comment.date {
                        Text(MemberTimeFormat.text(for: date))
                            .font(.caption)
                            .foregroundStyle(Theme.muted)
                    }
                }
                Text(verbatim: comment.body)
                    .font(.body)
                    .textSelection(.enabled)
                if canComment {
                    Button("Antworten") {
                        // Antworten auf Antworten hängen am obersten Kommentar (eine Ebene).
                        replyTo = comment.parentId.flatMap { id in comments.first { $0.id == id } } ?? comment
                        composerFocused = true
                    }
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(Theme.muted)
                    .buttonStyle(.plain)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.leading, isAnswer ? 36 : 0)
        .padding(.vertical, 4)
        .contextMenu {
            if !comment.mine {
                Button("Melden", systemImage: "flag") { reporting = comment }
            }
            if comment.canDelete {
                Button("Löschen", systemImage: "trash", role: .destructive) { deleting = comment }
            }
        }
        .swipeActions {
            if comment.canDelete {
                Button("Löschen", role: .destructive) { deleting = comment }
            }
            if !comment.mine {
                Button("Melden") { reporting = comment }
                    .tint(.orange)
            }
        }
    }

    private var composer: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let replyTo {
                HStack {
                    Text("Antwort an \(replyTo.author)")
                        .font(.caption)
                        .foregroundStyle(Theme.muted)
                    Spacer()
                    Button {
                        self.replyTo = nil
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(Theme.muted)
                    }
                    .accessibilityLabel("Antwort abbrechen")
                }
            }
            if let sendError {
                Text(sendError)
                    .font(.footnote)
                    .foregroundStyle(.red)
            }
            HStack(alignment: .bottom, spacing: 8) {
                TextField("Kommentar schreiben", text: $draft, axis: .vertical)
                    .lineLimit(1...5)
                    .textFieldStyle(.roundedBorder)
                    .focused($composerFocused)
                Button {
                    Task { await send() }
                } label: {
                    if isSending {
                        ProgressView()
                    } else {
                        Image(systemName: "arrow.up.circle.fill")
                            .font(.title2)
                    }
                }
                .frame(width: 44, height: 44)
                .disabled(isSending || draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .accessibilityLabel("Senden")
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .background(.bar)
    }

    private func load() async {
        do {
            comments = try await session.withAccess { token in
                try await session.api.comments(postId: post.id, token: token)
            }
            loadError = nil
            onCountChanged(comments.count)
        } catch is CancellationError {
            return
        } catch {
            loadError = AppError.displayText(for: error)
        }
        hasLoaded = true
    }

    private func send() async {
        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !isSending else { return }
        isSending = true
        sendError = nil
        defer { isSending = false }
        do {
            let created = try await session.withAccess { token in
                try await session.api.addComment(postId: post.id, body: text, parentId: replyTo?.id, token: token)
            }
            comments.append(created)
            draft = ""
            replyTo = nil
            onCountChanged(comments.count)
        } catch {
            // Hinweis zur Link-Regel oder Pause kommt vom Server, freundlich formuliert. Der Text bleibt stehen.
            sendError = AppError.displayText(for: error)
        }
    }

    private func delete(_ comment: PostComment) async {
        deleting = nil
        do {
            try await session.withAccess { token in
                try await session.api.deleteComment(id: comment.id, token: token)
            }
            comments.removeAll { $0.id == comment.id || $0.parentId == comment.id }
            onCountChanged(comments.count)
        } catch {
            sendError = AppError.displayText(for: error)
        }
    }
}

/// Meldet einen Beitrag oder Kommentar an die Admins und Moderatoren der Community. Auf Wunsch wird die Person
/// zusätzlich blockiert: Ihre Beiträge und Kommentare verschwinden dann für dich (App Store 1.2).
struct CommunityReportSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let target: CommunityReportTarget
    let authorId: String?
    let authorName: String

    @State private var reason: CommunityReportReason?
    @State private var details = ""
    @State private var alsoBlock = false
    @State private var isSending = false
    @State private var didSend = false
    @State private var sendError: String?

    var body: some View {
        NavigationStack {
            Form {
                if didSend {
                    Section {
                        Text("Danke. Die Admins der Community schauen sich das an.")
                        if alsoBlock {
                            Text("\(authorName) ist blockiert. Du siehst nichts mehr von dieser Person.")
                        }
                    }
                } else {
                    Section("Was ist los?") {
                        ForEach(CommunityReportReason.allCases) { option in
                            Button {
                                reason = option
                            } label: {
                                HStack {
                                    Text(option.title)
                                    Spacer()
                                    if reason == option {
                                        Image(systemName: "checkmark").foregroundStyle(.tint)
                                    }
                                }
                            }
                            .foregroundStyle(.primary)
                            .accessibilityAddTraits(reason == option ? .isSelected : [])
                        }
                    }
                    Section("Möchtest du noch etwas sagen? (freiwillig)") {
                        TextField("Kurz beschreiben", text: $details, axis: .vertical)
                            .lineLimit(2...5)
                    }
                    if authorId != nil {
                        Section {
                            Toggle("\(authorName) blockieren", isOn: $alsoBlock)
                        } footer: {
                            Text("Dann siehst du keine Beiträge und Kommentare mehr von dieser Person.")
                        }
                    }
                    if let sendError {
                        Section { Text(sendError).foregroundStyle(.red) }
                    }
                }
            }
            .navigationTitle("Melden")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(didSend ? "Fertig" : "Abbrechen") { dismiss() }
                }
                if !didSend {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Senden") { Task { await send() } }
                            .disabled(reason == nil || isSending)
                    }
                }
            }
        }
        .tint(Theme.accentText)
    }

    private func send() async {
        guard let reason, !isSending else { return }
        isSending = true
        sendError = nil
        defer { isSending = false }
        do {
            try await session.withAccess { token in
                try await session.api.reportCommunityContent(target, reason: reason,
                                                             details: details.trimmingCharacters(in: .whitespacesAndNewlines),
                                                             token: token)
                if alsoBlock, let authorId {
                    try await session.api.blockUser(id: authorId, token: token)
                }
            }
            didSend = true
        } catch {
            sendError = AppError.displayText(for: error)
        }
    }
}
