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
    /// Niedrigste Rolle je Recht, "read" und "post" eingeschlossen.
    @State private var roles: [String: String] = [:]
    /// Die Rolle, deren Rechte gerade gezeigt werden: "member" oder "moderator".
    @State private var tab = "member"
    @State private var didFill = false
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
                Picker("Rolle", selection: $tab) {
                    Text("Mitglieder").tag("member")
                    Text("Moderatoren").tag("moderator")
                }
                .pickerStyle(.segmented)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())
                ForEach(ChannelPermission.all) { permission in
                    permissionRow(permission)
                }
            } header: {
                Text("Berechtigungen")
            } footer: {
                Text(newsChannel
                     ? "Admins dürfen immer alles. Hier postet auch die automatische News."
                     : "Admins dürfen immer alles. Was Mitglieder dürfen, dürfen Moderatoren auch. Wer den Kanal nicht sieht, kann darin nichts tun.")
            }
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            if channel != nil {
                Section {
                    Button("Kanal löschen", role: .destructive) { askDelete = true }
                        .disabled(isSaving)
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
            guard !didFill else { return }
            didFill = true
            name = channel?.name ?? ""
            roles = Self.startRoles(for: channel)
        }
    }

    // MARK: - Rechte

    private func permissionRow(_ permission: ChannelPermission) -> some View {
        let needed = role(for: permission.key)
        let allowed = rank(tab) >= rank(needed)
        // Moderatoren erben, was Mitglieder dürfen; ohne Sicht auf den Kanal geht nichts.
        let inherited = tab == "moderator" && needed == "member"
        let blockedByRead = permission.key != "read" && rank(tab) < rank(role(for: "read"))
        return SettingsIconRow(symbol: permission.symbol, tint: permission.tint, title: permission.title,
                               subtitle: inherited ? "über Mitglieder erlaubt" : blockedByRead ? "Kanal nicht sichtbar" : permission.detail) {
            Toggle(permission.title, isOn: Binding(
                get: { allowed && !blockedByRead },
                set: { set(permission.key, allowed: $0) }))
                .labelsHidden()
                .tint(.green)
                .disabled(inherited || blockedByRead)
        }
    }

    private func role(for key: String) -> String {
        let value = roles[key] ?? "member"
        // Kein Recht unter der Lese-Rolle (wie der Server).
        if key != "read", rank(value) < rank(roles["read"] ?? "member") { return roles["read"] ?? "member" }
        return value
    }

    private func set(_ key: String, allowed: Bool) {
        if allowed {
            roles[key] = tab
            if key != "read", rank(roles["read"] ?? "member") > rank(tab) { roles["read"] = tab }
        } else {
            roles[key] = tab == "member" ? "moderator" : "owner"
        }
    }

    private func rank(_ role: String) -> Int {
        ChannelRole.all.firstIndex(of: role) ?? 0
    }

    private static func startRoles(for channel: MemberCommunity.Channel?) -> [String: String] {
        var out = ChannelPermission.defaults
        out["read"] = channel?.readRole ?? "member"
        out["post"] = channel?.postRole ?? "member"
        for (key, value) in channel?.permissions ?? [:] where ChannelRole.all.contains(value) {
            out[key] = value
        }
        return out
    }

    // MARK: - Speichern

    private func save() async {
        guard !isSaving else { return }
        isSaving = true
        defer { isSaving = false }
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        let start = Self.startRoles(for: channel)
        var fine: [String: String] = [:]
        for key in ChannelPermission.fineKeys where channel == nil || role(for: key) != start[key] {
            fine[key] = role(for: key)
        }
        let read = role(for: "read")
        let post = role(for: "post")
        do {
            try await session.withAccess { token in
                if let channel {
                    let change = ChannelChange(name: cleanName == channel.name ? nil : cleanName,
                                               readRole: read == start["read"] ? nil : read,
                                               postRole: post == start["post"] ? nil : post,
                                               permissions: fine.isEmpty ? nil : fine)
                    try await session.api.updateChannel(channelId: channel.id, change: change, token: token)
                } else {
                    try await session.api.createChannel(communityId: store.id,
                                                        change: ChannelChange(name: cleanName, readRole: read, postRole: post, permissions: fine),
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

/// Ein Recht in einem Kanal, wie bei Rollen in einem Chat-Server.
struct ChannelPermission: Identifiable {
    let key: String
    let title: String
    let detail: String
    let symbol: String
    let tint: Color
    var id: String { key }

    static let all: [ChannelPermission] = [
        .init(key: "read", title: "Kanal sehen", detail: "Beiträge lesen", symbol: "eye.fill", tint: .blue),
        .init(key: "post", title: "Beiträge schreiben", detail: "Neue Beiträge im Kanal", symbol: "square.and.pencil", tint: .green),
        .init(key: "comment", title: "Kommentieren", detail: "Unter Beiträgen antworten", symbol: "bubble.left.fill", tint: .teal),
        .init(key: "attach", title: "Anhänge teilen", detail: "Bilder, Videos und Dateien", symbol: "paperclip", tint: .orange),
        .init(key: "openFiles", title: "Anhänge öffnen", detail: "Bilder und Dateien ansehen", symbol: "photo.fill", tint: .yellow),
        .init(key: "links", title: "Links posten", detail: "Links in Beiträgen und Kommentaren", symbol: "link", tint: .indigo),
        .init(key: "polls", title: "Umfragen starten", detail: "Eigene Abstimmungen", symbol: "chart.bar.fill", tint: .purple),
        .init(key: "vote", title: "Abstimmen", detail: "Bei Umfragen mitmachen", symbol: "checkmark.circle.fill", tint: .mint),
        .init(key: "react", title: "Reagieren", detail: "Gefällt mir", symbol: "hand.thumbsup.fill", tint: .pink),
    ]

    static let fineKeys = ["comment", "attach", "openFiles", "links", "polls", "vote", "react"]

    /// Wie der Server (communities/access.ts PERMISSION_DEFAULTS).
    static let defaults: [String: String] = [
        "comment": "member", "attach": "member", "openFiles": "member", "links": "member",
        "polls": "moderator", "vote": "member", "react": "member",
    ]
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
