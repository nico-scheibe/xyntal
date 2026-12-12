import SwiftUI

/// Einen Kanal anlegen oder bearbeiten: Name, wer lesen und wer schreiben darf, löschen.
/// Speichert sofort und lädt danach die Community neu.
struct ChannelEditView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let store: MemberCommunityStore
    /// nil legt einen neuen Kanal an.
    let channel: MemberCommunity.Channel?
    /// In diesen Kanal schreibt die automatische News.
    let newsChannel: Bool

    @State private var name = ""
    @State private var readRole = "member"
    @State private var postRole = "member"
    @State private var isSaving = false
    @State private var askDelete = false
    @State private var errorText: String?

    var body: some View {
        Form {
            Section("Name") {
                TextField("z. B. allgemein", text: $name)
                    .textInputAutocapitalization(.never)
            }
            Section {
                Picker("Lesen", selection: $readRole) {
                    ForEach(ChannelRole.all, id: \.self) { Text(ChannelRole.label($0)).tag($0) }
                }
                Picker("Schreiben", selection: $postRole) {
                    // Schreiben nie weiter als Lesen.
                    ForEach(ChannelRole.all.filter { rank($0) >= rank(readRole) }, id: \.self) {
                        Text(ChannelRole.label($0)).tag($0)
                    }
                }
            } header: {
                Text("Rechte")
            } footer: {
                Text(newsChannel
                     ? "Hier postet auch die automatische News. Wer nicht lesen darf, darf auch nicht schreiben."
                     : "Wer nicht lesen darf, darf auch nicht schreiben. Ein Kanal nur für Ankündigungen: Schreiben auf Admins.")
            }
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            if channel != nil {
                Section {
                    Button("Kanal löschen", role: .destructive) { askDelete = true }
                } footer: {
                    Text("Alle Beiträge in diesem Kanal werden gelöscht.")
                }
            }
        }
        .navigationTitle(channel == nil ? "Neuer Kanal" : "# \(channel?.name ?? "")")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                if isSaving {
                    ProgressView()
                } else {
                    Button(channel == nil ? "Anlegen" : "Sichern") { Task { await save() } }
                        .fontWeight(.semibold)
                        .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .confirmationDialog("Kanal wirklich löschen?", isPresented: $askDelete, titleVisibility: .visible) {
            Button("Kanal löschen", role: .destructive) { Task { await delete() } }
        }
        .onAppear {
            name = channel?.name ?? ""
            readRole = channel?.readRole ?? "member"
            postRole = channel?.postRole ?? "member"
        }
        .onChange(of: readRole) { _, read in
            // Schreiben nie weiter als Lesen.
            if rank(postRole) < rank(read) { postRole = read }
        }
    }

    private func rank(_ role: String) -> Int {
        ChannelRole.all.firstIndex(of: role) ?? 0
    }

    private func save() async {
        guard !isSaving else { return }
        isSaving = true
        defer { isSaving = false }
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        do {
            try await session.withAccess { token in
                if let channel {
                    let change = ChannelChange(name: cleanName == channel.name ? nil : cleanName,
                                               readRole: readRole == (channel.readRole ?? "member") ? nil : readRole,
                                               postRole: postRole == (channel.postRole ?? "member") ? nil : postRole)
                    try await session.api.updateChannel(channelId: channel.id, change: change, token: token)
                } else {
                    try await session.api.createChannel(communityId: store.id,
                                                        change: ChannelChange(name: cleanName, readRole: readRole, postRole: postRole),
                                                        token: token)
                }
            }
            await store.load()
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func delete() async {
        guard let channel, !isSaving else { return }
        isSaving = true
        defer { isSaving = false }
        do {
            try await session.withAccess { token in
                try await session.api.deleteChannel(channelId: channel.id, token: token)
            }
            await store.load()
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Themen, aus denen die automatische News Beiträge sucht.
struct NewsTopicsView: View {
    let topics: [CommunityNewsSetup.Topic]
    @Binding var selected: [String]

    var body: some View {
        List(topics) { topic in
            Button {
                if let index = selected.firstIndex(of: topic.key) {
                    selected.remove(at: index)
                } else {
                    selected.append(topic.key)
                }
            } label: {
                HStack {
                    Text(topic.label).foregroundStyle(.primary)
                    Spacer()
                    if selected.contains(topic.key) {
                        Image(systemName: "checkmark").foregroundStyle(Theme.accentText)
                    }
                }
            }
        }
        .navigationTitle("Themen der News")
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Eigene RSS- oder Atom-Adressen für die automatische News.
struct NewsFeedsView: View {
    @Binding var feeds: [String]
    @State private var newFeed = ""

    var body: some View {
        Form {
            Section {
                ForEach(feeds, id: \.self) { feed in
                    Text(feed).font(.footnote).lineLimit(2)
                }
                .onDelete { feeds.remove(atOffsets: $0) }
                HStack {
                    TextField("https://example.com/feed", text: $newFeed)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Button("Hinzufügen") {
                        let feed = newFeed.trimmingCharacters(in: .whitespacesAndNewlines)
                        if feed.hasPrefix("https://") || feed.hasPrefix("http://"), !feeds.contains(feed) {
                            feeds.append(feed)
                        }
                        newFeed = ""
                    }
                    .disabled(newFeed.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            } footer: {
                Text("Optional. Die News liest diese Adressen zusätzlich zu deinen Themen. Gespeichert wird mit „Sichern“.")
            }
        }
        .navigationTitle("Eigene Feeds")
        .navigationBarTitleDisplayMode(.inline)
    }
}
