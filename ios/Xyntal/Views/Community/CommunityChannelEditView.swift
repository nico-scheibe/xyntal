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
    /// Feine Rechte, die dieser Kanal selbst setzt. Die anderen folgen den Standard-Rechten.
    @State private var overrides: Set<String> = []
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
                PermissionToggles(permissions: ChannelPermission.all, roles: $roles, tab: $tab,
                                  standardKeys: Set(ChannelPermission.fineKeys).subtracting(overrides)) { key in
                    if ChannelPermission.fineKeys.contains(key) { overrides.insert(key) }
                }
                if !overrides.isEmpty {
                    Button("Auf Standard-Rechte zurücksetzen") { resetToStandard() }
                }
            } header: {
                Text("Berechtigungen")
            } footer: {
                Text(newsChannel
                     ? "Admins dürfen immer alles. Hier postet auch die automatische News."
                     : "„Standard“ folgt den Standard-Rechten der Community. Admins dürfen immer alles, und was Mitglieder dürfen, dürfen Moderatoren auch.")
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
            roles = startRoles
            overrides = Set(channel?.overrides ?? [])
        }
    }

    /// Standard-Rechte der Community, sonst die festen Vorgaben.
    private var standard: [String: String] {
        var out = ChannelPermission.defaults
        for (key, value) in store.settings?.defaultPermissions ?? [:] where ChannelRole.all.contains(value) { out[key] = value }
        return out
    }

    private var startRoles: [String: String] {
        var out = standard
        out["read"] = channel?.readRole ?? "member"
        out["post"] = channel?.postRole ?? "member"
        for (key, value) in channel?.permissions ?? [:] where ChannelRole.all.contains(value) { out[key] = value }
        return out
    }

    private func resetToStandard() {
        for key in overrides { roles[key] = standard[key] }
        overrides.removeAll()
    }

    // MARK: - Speichern

    private func save() async {
        guard !isSaving else { return }
        isSaving = true
        defer { isSaving = false }
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        let start = startRoles
        let before = Set(channel?.overrides ?? [])
        var fine: [String: String?] = [:]
        for key in ChannelPermission.fineKeys {
            if overrides.contains(key) {
                let value = PermissionToggles.effective(key, in: roles)
                if channel == nil || !before.contains(key) || value != start[key] { fine[key] = .some(value) }
            } else if before.contains(key) {
                fine[key] = .some(nil)
            }
        }
        let read = PermissionToggles.effective("read", in: roles)
        let post = PermissionToggles.effective("post", in: roles)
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
                                                        change: ChannelChange(name: cleanName, readRole: read, postRole: post,
                                                                              permissions: fine.isEmpty ? nil : fine),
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

/// Standard-Rechte der Rolle „Mitglied“ für die ganze Community. Kanäle können einzelne Rechte überschreiben.
struct DefaultPermissionsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let store: MemberCommunityStore

    @State private var roles: [String: String] = [:]
    @State private var start: [String: String] = [:]
    @State private var tab = "member"
    @State private var didFill = false
    @State private var isSaving = false
    @State private var errorText: String?

    private var fine: [ChannelPermission] {
        ChannelPermission.all.filter { ChannelPermission.fineKeys.contains($0.key) }
    }

    var body: some View {
        Form {
            Section {
                PermissionToggles(permissions: fine, roles: $roles, tab: $tab, standardKeys: []) { _ in }
            } footer: {
                Text("Diese Rechte bekommt jede und jeder beim Beitritt, in allen Kanälen. In einem Kanal kannst du einzelne Rechte anders einstellen. Admins dürfen immer alles.")
            }
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
        }
        .navigationTitle("Standard-Rechte")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                if isSaving {
                    ProgressView()
                } else {
                    Button("Sichern") { Task { await save() } }.fontWeight(.semibold)
                }
            }
        }
        .onAppear {
            guard !didFill else { return }
            didFill = true
            var out = ChannelPermission.defaults
            for (key, value) in store.settings?.defaultPermissions ?? [:] where ChannelRole.all.contains(value) { out[key] = value }
            roles = out
            start = out
        }
    }

    private func save() async {
        guard !isSaving else { return }
        isSaving = true
        defer { isSaving = false }
        var changed: [String: String] = [:]
        for key in ChannelPermission.fineKeys where roles[key] != start[key] { changed[key] = roles[key] }
        guard !changed.isEmpty else { dismiss(); return }
        do {
            try await session.withAccess { token in
                try await session.api.updateCommunitySettings(communityId: store.id,
                                                              changes: CommunitySettingsChange(defaultPermissions: changed),
                                                              token: token)
            }
            await store.load()
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Reiter „Mitglieder | Moderatoren“ und je Recht ein Schalter, wie die Rollen-Rechte in einem Chat-Server.
/// Gespeichert wird je Recht die niedrigste Rolle, die es hat.
struct PermissionToggles: View {
    let permissions: [ChannelPermission]
    @Binding var roles: [String: String]
    @Binding var tab: String
    /// Rechte, die (noch) dem Standard folgen. Sie tragen den Hinweis „Standard“.
    let standardKeys: Set<String>
    /// Ein Recht wurde von Hand geändert.
    let onChange: (String) -> Void

    var body: some View {
        Picker("Rolle", selection: $tab) {
            Text("Mitglieder").tag("member")
            Text("Moderatoren").tag("moderator")
        }
        .pickerStyle(.segmented)
        .listRowBackground(Color.clear)
        .listRowInsets(EdgeInsets())
        ForEach(permissions) { permission in
            row(permission)
        }
    }

    /// Die Rolle eines Rechts, nie unter der Lese-Rolle (wie der Server).
    static func effective(_ key: String, in roles: [String: String]) -> String {
        let value = roles[key] ?? "member"
        let read = roles["read"] ?? "member"
        if key != "read", rank(value) < rank(read) { return read }
        return value
    }

    private static func rank(_ role: String) -> Int {
        ChannelRole.all.firstIndex(of: role) ?? 0
    }

    private func row(_ permission: ChannelPermission) -> some View {
        let needed = Self.effective(permission.key, in: roles)
        let allowed = Self.rank(tab) >= Self.rank(needed)
        let inherited = tab == "moderator" && needed == "member"
        let blockedByRead = permission.key != "read" && roles["read"] != nil
            && Self.rank(tab) < Self.rank(roles["read"] ?? "member")
        let subtitle: String = inherited ? "über Mitglieder erlaubt"
            : blockedByRead ? "Kanal nicht sichtbar"
            : standardKeys.contains(permission.key) ? "Standard · \(permission.detail)"
            : permission.detail
        return SettingsIconRow(symbol: permission.symbol, tint: permission.tint, title: permission.title, subtitle: subtitle) {
            Toggle(permission.title, isOn: Binding(
                get: { allowed && !blockedByRead },
                set: { set(permission.key, allowed: $0) }))
                .labelsHidden()
                .tint(.green)
                .disabled(inherited || blockedByRead)
        }
    }

    private func set(_ key: String, allowed: Bool) {
        if allowed {
            roles[key] = tab
            if key != "read", let read = roles["read"], Self.rank(read) > Self.rank(tab) { roles["read"] = tab }
        } else {
            roles[key] = tab == "member" ? "moderator" : "owner"
        }
        onChange(key)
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
