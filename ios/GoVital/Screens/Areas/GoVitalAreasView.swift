import SwiftUI

/// Seite einer Community (der aktiven): Kopf mit Logo, Name, Beschreibung, Banner, Begrüßung und Regeln,
/// darunter je Unterbereich (Kanal) eine Glas-Karte mit Farbe, Symbol, Beschreibung und ungelesenen Beiträgen.
/// Antippen öffnet den vorhandenen Kanal-Feed. Admins legen Unterbereiche an, bearbeiten und sortieren sie.
struct GoVitalCommunityAreasView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    @State private var editing: AreaEditTarget?
    @State private var sorting = false

    private let columns = [GridItem(.adaptive(minimum: 158), spacing: 12)]

    var body: some View {
        Group {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header

                    if community.channels.isEmpty {
                        Label(community.isRefreshing ? "Bereiche werden geladen …" : "Noch keine Bereiche.",
                              systemImage: "square.grid.2x2")
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.muted)
                            .gvGlassCard()
                    } else {
                        LazyVGrid(columns: columns, spacing: 12) {
                            ForEach(community.channels) { channel in
                                card(channel)
                            }
                        }
                    }
                }
                .padding(.horizontal, 18)
                .padding(.top, 8)
                .padding(.bottom, 24)
                .frame(maxWidth: 760)
                .frame(maxWidth: .infinity)
            }
            .background(GVBackground())
            .refreshable { await community.load(session: session) }
            .navigationTitle(community.name)
            .navigationBarTitleDisplayMode(.inline)
            // Zurück aus einem Kanal: ungelesene Zahlen frisch holen, aber höchstens einmal pro Minute.
            .onAppear {
                if Date.now.timeIntervalSince(community.lastLoadedAt ?? .distantPast) > 60 {
                    Task { await community.load(session: session) }
                }
            }
            .sheet(item: $editing) { target in
                NavigationStack {
                    GoVitalAreaEditView(channel: target.channel)
                }
            }
            .sheet(isPresented: $sorting) {
                NavigationStack {
                    GoVitalAreaSortView()
                }
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVCommunityHeader()
                .padding(.top, 8)
            HStack {
                Text("Unterbereiche")
                    .font(GVStyle.font(18, .bold, relativeTo: .title3))
                    .foregroundStyle(GVStyle.text)
                Spacer()
                if community.isAdmin {
                    GVBadge(text: "Admin")
                }
            }

            if community.isAdmin {
                HStack(spacing: 10) {
                    Button {
                        editing = AreaEditTarget(channel: nil)
                    } label: {
                        Label("Unterbereich anlegen", systemImage: "plus")
                            .font(GVStyle.font(14, .bold, relativeTo: .subheadline))
                            .foregroundStyle(GVStyle.onAccent)
                            .padding(.horizontal, 14)
                            .frame(minHeight: 40)
                            .background(GVStyle.mintGradient, in: Capsule())
                    }
                    .buttonStyle(.plain)
                    if community.channels.count > 1 {
                        Button {
                            sorting = true
                        } label: {
                            Label("Sortieren", systemImage: "arrow.up.arrow.down")
                                .font(GVStyle.font(14, .semibold, relativeTo: .subheadline))
                                .foregroundStyle(GVStyle.gold)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 40)
                                .background(GVStyle.gold.opacity(0.12), in: Capsule())
                                .overlay(Capsule().strokeBorder(GVStyle.gold.opacity(0.4), lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func card(_ channel: MemberCommunity.Channel) -> some View {
        if let entry = community.community {
            NavigationLink {
                CommunityMemberView(community: entry, welcome: nil, initialChannelId: channel.id)
                    .navigationBarTitleDisplayMode(.inline)
                    .gvScreenBackground()
            } label: {
                GVAreaCard(channel: channel)
            }
            .buttonStyle(.plain)
            .contextMenu {
                if community.isAdmin {
                    Button {
                        editing = AreaEditTarget(channel: channel)
                    } label: {
                        Label("Bearbeiten", systemImage: "pencil")
                    }
                }
            }
            .overlay(alignment: .topTrailing) {
                if community.isAdmin {
                    Button {
                        editing = AreaEditTarget(channel: channel)
                    } label: {
                        Image(systemName: "pencil")
                            .font(.system(size: 12, weight: .bold))
                            .foregroundStyle(GVStyle.gold)
                            .frame(width: 30, height: 30)
                            .background(.ultraThinMaterial, in: Circle())
                            .overlay(Circle().strokeBorder(GVStyle.gold.opacity(0.35), lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .padding(8)
                    .accessibilityLabel("\(channel.name) bearbeiten")
                }
            }
        } else {
            GVAreaCard(channel: channel)
        }
    }
}

/// Ein Bereich zum Bearbeiten. channel nil legt einen neuen an.
struct AreaEditTarget: Identifiable {
    let channel: MemberCommunity.Channel?
    var id: String { channel?.id ?? "new" }
}

/// Wer einen Bereich sieht oder darin schreibt. Gleiche Stufen wie read_role/post_role auf dem Server.
enum GVAreaAccess {
    static let options: [(role: String, title: String)] = [
        ("member", "Alle Mitglieder"),
        ("moderator", "Moderatoren"),
        ("owner", "Nur Admins")
    ]

    static func title(_ role: String?) -> String {
        options.first { $0.role == role }?.title ?? "Alle Mitglieder"
    }
}

/// Die Karte im Raster.
struct GVAreaCard: View {
    let channel: MemberCommunity.Channel
    var colorOverride: Color?
    var iconOverride: String?

    private var tint: Color { colorOverride ?? GVAreaPalette.color(for: channel) }
    private var icon: String { iconOverride ?? GVAreaPalette.icon(for: channel) }
    /// Nur für Moderatoren oder Admins sichtbar, oder der Server meldet ausdrücklich kein Leserecht.
    private var locked: Bool {
        (channel.readRole != nil && channel.readRole != "member") || channel.abilities["read"] == false
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                Image(systemName: icon)
                    .font(.system(size: 20, weight: .semibold))
                    .foregroundStyle(GVStyle.onAccent)
                    .frame(width: 46, height: 46)
                    .background(
                        LinearGradient(colors: [tint, tint.opacity(0.7)], startPoint: .topLeading, endPoint: .bottomTrailing),
                        in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                    )
                    .shadow(color: tint.opacity(0.35), radius: 10, y: 4)
                    .accessibilityHidden(true)
                Spacer(minLength: 0)
            }
            HStack(spacing: 6) {
                Text(channel.name)
                    .font(GVStyle.font(16, .bold, relativeTo: .headline))
                    .foregroundStyle(GVStyle.text)
                    .lineLimit(1)
                if locked {
                    Image(systemName: "lock.fill")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(GVStyle.gold)
                        .accessibilityLabel("Nur für das Team sichtbar")
                }
            }
            Text(channel.description.isEmpty ? (channel.canPost ? "Teile etwas mit den anderen." : "Hier liest du mit.") : channel.description)
                .font(GVStyle.font(13))
                .foregroundStyle(GVStyle.muted)
                .lineLimit(2, reservesSpace: true)
                .multilineTextAlignment(.leading)
            HStack(spacing: 6) {
                if channel.unread > 0 {
                    Text(channel.unread >= 99 ? "99+ neu" : "\(channel.unread) neu")
                        .font(GVStyle.font(12, .bold, relativeTo: .caption))
                        .foregroundStyle(GVStyle.onAccent)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(GVStyle.mint, in: Capsule())
                } else {
                    Text("Alles gelesen")
                        .font(GVStyle.font(12, .medium, relativeTo: .caption))
                        .foregroundStyle(GVStyle.muted)
                }
                Spacer(minLength: 0)
                if !channel.canPost {
                    Image(systemName: "eye")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(GVStyle.muted)
                        .accessibilityLabel("Nur lesen")
                }
            }
        }
        .gvGlassCard(cornerRadius: 22, padding: 14)
        .overlay(alignment: .topTrailing) {
            Circle()
                .fill(tint.opacity(0.22))
                .frame(width: 110, height: 110)
                .blur(radius: 40)
                .offset(x: 30, y: -40)
                .allowsHitTesting(false)
        }
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .accessibilityElement(children: .combine)
        .accessibilityHint(channel.unread > 0 ? "\(channel.unread) ungelesene Beiträge" : "")
    }
}

// MARK: - Bearbeiten

/// Bereich anlegen oder bearbeiten: Name, Beschreibung, Farbe, Symbol, wer liest und wer schreibt, löschen.
/// Nutzt die vorhandenen Kanal-Aufrufe; Farbe, Symbol und Beschreibung sind zusätzliche Felder.
struct GoVitalAreaEditView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(\.dismiss) private var dismiss

    let channel: MemberCommunity.Channel?

    @State private var name = ""
    @State private var about = ""
    @State private var color = GVAreaPalette.colors[0]
    @State private var icon = GVAreaPalette.icons[0]
    @State private var readRole = "member"
    @State private var postRole = "member"
    @State private var didFill = false
    @State private var saving = false
    @State private var askDelete = false
    @State private var errorText: String?
    /// Hinweis nach dem Anlegen, wenn Farbe/Symbol/Beschreibung nicht gespeichert wurden. OK schließt das Blatt.
    @State private var followUpWarning: String?

    private static let nameLimit = 40
    private static let aboutLimit = 500

    private var cleanName: String {
        name.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "#"))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                previewCard

                VStack(alignment: .leading, spacing: 10) {
                    GVFieldLabel(text: "Name")
                    TextField("z. B. Ernährung", text: $name)
                        .gvField()
                        .onChange(of: name) { _, value in
                            if value.count > Self.nameLimit { name = String(value.prefix(Self.nameLimit)) }
                        }
                    GVFieldLabel(text: "Beschreibung")
                    TextField("Worum geht es hier?", text: $about, axis: .vertical)
                        .lineLimit(2...5)
                        .gvField()
                        .onChange(of: about) { _, value in
                            if value.count > Self.aboutLimit { about = String(value.prefix(Self.aboutLimit)) }
                        }
                }
                .gvGlassCard()

                VStack(alignment: .leading, spacing: 12) {
                    GVFieldLabel(text: "Farbe")
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 8), spacing: 10) {
                        ForEach(GVAreaPalette.colors, id: \.self) { hex in
                            let selected = hex == color
                            Button { color = hex } label: {
                                Circle()
                                    .fill(Color(gvHex: hex) ?? GVStyle.mint)
                                    .frame(width: 30, height: 30)
                                    .overlay(Circle().strokeBorder(Color.white, lineWidth: selected ? 3 : 0))
                                    .overlay {
                                        if selected {
                                            Image(systemName: "checkmark").font(.system(size: 11, weight: .heavy)).foregroundStyle(GVAreaPalette.contentColor(onHex: hex))
                                        }
                                    }
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Farbe \(hex)")
                            .accessibilityAddTraits(selected ? [.isSelected] : [])
                        }
                    }
                    GVFieldLabel(text: "Symbol")
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 4), spacing: 10) {
                        ForEach(GVAreaPalette.icons, id: \.self) { symbol in
                            let selected = symbol == icon
                            Button { icon = symbol } label: {
                                Image(systemName: symbol)
                                    .font(.system(size: 18, weight: .semibold))
                                    .foregroundStyle(selected ? GVStyle.onAccent : GVStyle.text)
                                    .frame(maxWidth: .infinity, minHeight: 48)
                                    .background {
                                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                                            .fill(selected ? AnyShapeStyle(Color(gvHex: color) ?? GVStyle.mint) : AnyShapeStyle(Color.white.opacity(0.06)))
                                    }
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(symbol)
                            .accessibilityAddTraits(selected ? [.isSelected] : [])
                        }
                    }
                }
                .gvGlassCard()

                VStack(alignment: .leading, spacing: 12) {
                    GVFieldLabel(text: "Wer sieht den Bereich?", symbol: "eye.fill")
                    roleChips(selection: readRole) { role in
                        readRole = role
                        postRole = PermissionToggles.effective("post", in: ["read": role, "post": postRole])
                    }
                    GVFieldLabel(text: "Wer schreibt Beiträge?", symbol: "square.and.pencil")
                    roleChips(selection: postRole) { role in
                        postRole = PermissionToggles.effective("post", in: ["read": readRole, "post": role])
                    }
                    Text("Wer nicht sehen darf, kann auch nicht schreiben. Admins dürfen immer alles.")
                        .font(GVStyle.font(12))
                        .foregroundStyle(GVStyle.muted)
                }
                .gvGlassCard()

                if let errorText {
                    Text(errorText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                }

                Button {
                    Task { await save() }
                } label: {
                    if saving { ProgressView().tint(GVStyle.onAccent) } else { Text(channel == nil ? "Bereich anlegen" : "Speichern") }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(cleanName.isEmpty || saving)

                if channel != nil {
                    Button("Bereich löschen", role: .destructive) { askDelete = true }
                        .font(GVStyle.font(15, .semibold))
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .disabled(saving)
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .reservesBottomBar()
        .background(GVBackground())
        .navigationTitle(channel == nil ? "Neuer Bereich" : "Bereich bearbeiten")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Abbrechen") { dismiss() }
            }
        }
        .confirmationDialog("Bereich wirklich löschen?", isPresented: $askDelete, titleVisibility: .visible) {
            Button("Löschen", role: .destructive) { Task { await delete() } }
        } message: {
            Text("Alle Beiträge in diesem Bereich werden gelöscht.")
        }
        .onAppear(perform: fill)
        .alert("Fast fertig", isPresented: Binding(get: { followUpWarning != nil }, set: { if !$0 { followUpWarning = nil } })) {
            Button("OK") {
                followUpWarning = nil
                dismiss()
            }
        } message: {
            Text(followUpWarning ?? "")
        }
    }

    private var previewCard: some View {
        Group {
            if let channel {
                GVAreaCard(channel: previewChannel(from: channel), colorOverride: Color(gvHex: color), iconOverride: icon)
            } else {
                HStack(spacing: 14) {
                    Image(systemName: icon)
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(GVStyle.onAccent)
                        .frame(width: 46, height: 46)
                        .background(Color(gvHex: color) ?? GVStyle.mint, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    VStack(alignment: .leading, spacing: 3) {
                        Text(cleanName.isEmpty ? "Neuer Bereich" : cleanName)
                            .font(GVStyle.font(16, .bold, relativeTo: .headline))
                            .foregroundStyle(GVStyle.text)
                        Text(about.isEmpty ? "Beschreibung" : about)
                            .font(GVStyle.font(13))
                            .foregroundStyle(GVStyle.muted)
                            .lineLimit(2)
                    }
                    Spacer(minLength: 0)
                }
                .gvGlassCard()
            }
        }
        .accessibilityHidden(true)
    }

    private func previewChannel(from channel: MemberCommunity.Channel) -> MemberCommunity.Channel {
        var copy = channel
        copy.name = cleanName.isEmpty ? channel.name : cleanName
        copy.description = about.trimmingCharacters(in: .whitespacesAndNewlines)
        copy.readRole = readRole
        return copy
    }

    private func roleChips(selection: String, onSelect: @escaping (String) -> Void) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(GVAreaAccess.options, id: \.role) { option in
                    GVChip(title: option.title, selected: option.role == selection) { onSelect(option.role) }
                }
            }
        }
    }

    private func fill() {
        guard !didFill else { return }
        didFill = true
        guard let channel else { return }
        name = channel.name
        about = channel.description
        if let hex = channel.color?.uppercased(), GVAreaPalette.colors.contains(hex) {
            color = hex
        } else if let hex = channel.color, Color(gvHex: hex) != nil {
            color = hex.hasPrefix("#") ? hex.uppercased() : "#" + hex.uppercased()
        }
        icon = GVAreaPalette.icon(for: channel) == "number" ? GVAreaPalette.icons[0] : GVAreaPalette.icon(for: channel)
        readRole = channel.readRole ?? "member"
        postRole = channel.postRole ?? "member"
    }

    private func save() async {
        guard !saving, !cleanName.isEmpty else { return }
        saving = true
        defer { saving = false }
        let description = about.trimmingCharacters(in: .whitespacesAndNewlines)
        let read = readRole
        let post = PermissionToggles.effective("post", in: ["read": readRole, "post": postRole])
        do {
            var styleError: String?
            try await session.withAccess { token in
                if let channel {
                    let change = ChannelChange(name: cleanName == channel.name ? nil : cleanName,
                                               readRole: read == (channel.readRole ?? "member") ? nil : read,
                                               postRole: post == (channel.postRole ?? "member") ? nil : post,
                                               permissions: nil,
                                               description: description,
                                               color: color,
                                               icon: icon)
                    try await session.api.updateChannel(channelId: channel.id, change: change, token: token)
                } else {
                    let createdId = try await session.api.goVitalCreateChannel(
                        communityId: community.communityId,
                        change: ChannelChange(name: cleanName, readRole: read, postRole: post, permissions: nil),
                        token: token)
                    // Der Server nimmt Farbe, Symbol und Beschreibung beim Anlegen nicht an, nur beim Bearbeiten.
                    // Scheitert dieser zweite Schritt, ist der Bereich trotzdem angelegt; das sagt der Hinweis.
                    if let createdId {
                        do {
                            try await session.api.updateChannel(channelId: createdId,
                                                                change: ChannelChange(description: description, color: color, icon: icon),
                                                                token: token)
                        } catch is CancellationError {
                            throw CancellationError()
                        } catch AppError.unauthorized {
                            throw AppError.unauthorized
                        } catch {
                            styleError = AppError.displayText(for: error)
                        }
                    } else {
                        styleError = "Der Server hat den neuen Bereich nicht genannt."
                    }
                }
            }
            await community.load(session: session)
            if let styleError {
                followUpWarning = "Der Bereich ist angelegt, aber Farbe, Symbol und Beschreibung wurden nicht gespeichert (\(styleError)). Du kannst sie über „Bearbeiten“ nachtragen."
            } else {
                dismiss()
            }
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func delete() async {
        guard let channel, !saving else { return }
        saving = true
        defer { saving = false }
        do {
            try await session.withAccess { token in
                try await session.api.deleteChannel(channelId: channel.id, token: token)
            }
            await community.load(session: session)
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Sortieren

/// Bereiche per Ziehen sortieren. Speichern schickt die ganze Reihenfolge an den Server.
struct GoVitalAreaSortView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(\.dismiss) private var dismiss

    @State private var order: [MemberCommunity.Channel] = []
    @State private var saving = false
    @State private var errorText: String?

    var body: some View {
        List {
            Section {
                ForEach(order) { channel in
                    HStack(spacing: 12) {
                        Image(systemName: GVAreaPalette.icon(for: channel))
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(GVStyle.onAccent)
                            .frame(width: 34, height: 34)
                            .background(GVAreaPalette.color(for: channel), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .accessibilityHidden(true)
                        Text(channel.name)
                            .font(GVStyle.font(16, .semibold))
                            .foregroundStyle(GVStyle.text)
                    }
                    .listRowBackground(Color.white.opacity(0.05))
                }
                .onMove { from, to in order.move(fromOffsets: from, toOffset: to) }
            } footer: {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Halte die Griffe rechts und ziehe die Bereiche in die gewünschte Reihenfolge.")
                    if let errorText {
                        Text(errorText).foregroundStyle(.red)
                    }
                }
                .font(GVStyle.font(13))
            }
        }
        .environment(\.editMode, .constant(.active))
        .gvScreenBackground()
        .navigationTitle("Bereiche sortieren")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Abbrechen") { dismiss() }
            }
            ToolbarItem(placement: .confirmationAction) {
                if saving {
                    ProgressView()
                } else {
                    Button("Sichern") { Task { await save() } }
                        .fontWeight(.semibold)
                        .disabled(order.map(\.id) == community.channels.map(\.id))
                }
            }
        }
        .onAppear {
            if order.isEmpty { order = community.channels }
        }
    }

    private func save() async {
        guard !saving else { return }
        saving = true
        defer { saving = false }
        let ids = order.map(\.id)
        do {
            try await session.withAccess { token in
                try await session.api.goVitalReorderChannels(communityId: community.communityId, channelIds: ids, token: token)
            }
            await community.load(session: session)
            dismiss()
        } catch let error as AppError where error.isGoVitalMissingRoute {
            errorText = "Sortieren geht noch nicht – der Server bekommt die Funktion gerade. Versuch es später noch einmal."
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Kopf der Community-Seite: nur Felder, die das vorhandene Community-JSON liefert (Banner, Logo, Name,
/// Beschreibung, Begrüßung, Regeln), dazu die festen Websites aus GoVitalConfig.
struct GVCommunityHeader: View {
    @Environment(GoVitalCommunityStore.self) private var community

    @State private var banner: UIImage?
    @State private var showsRules = false

    private var settings: MemberCommunity.Settings? { community.detail?.settings }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let banner {
                // Das Bild füllt die Fläche, bestimmt aber nicht die Breite (sonst ragt die Karte über den Rand).
                Color.clear
                    .frame(height: 130)
                    .frame(maxWidth: .infinity)
                    .overlay {
                        Image(uiImage: banner)
                            .resizable()
                            .scaledToFill()
                    }
                    .clipped()
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 14) {
                    GVCommunityLogo(name: community.name, logo: community.logo, size: 60)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(community.name)
                            .font(GVStyle.font(22, .bold, relativeTo: .title2))
                            .foregroundStyle(GVStyle.text)
                        if let count = community.activeCard?.memberCount {
                            Text(count == 1 ? "1 Mitglied" : "\(count) Mitglieder")
                                .font(GVStyle.font(13))
                                .foregroundStyle(GVStyle.muted)
                        }
                    }
                }
                if let about = (settings?.description).nonEmptyText ?? community.activeCard?.description {
                    Text(about)
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.text.opacity(0.9))
                }
                if let welcome = (settings?.welcomeMessage.trimmingCharacters(in: .whitespacesAndNewlines)).nonEmptyText {
                    Label(welcome, systemImage: "hand.wave.fill")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(GVStyle.mint)
                }
                if let rules = (settings?.rules.trimmingCharacters(in: .whitespacesAndNewlines)).nonEmptyText {
                    Button {
                        withAnimation(.snappy) { showsRules.toggle() }
                    } label: {
                        Label(showsRules ? "Regeln ausblenden" : "Regeln lesen", systemImage: "list.bullet.rectangle")
                            .font(GVStyle.font(14, .semibold))
                            .foregroundStyle(GVStyle.gold)
                    }
                    .buttonStyle(.plain)
                    if showsRules {
                        Text(rules)
                            .font(GVStyle.font(14))
                            .foregroundStyle(GVStyle.text.opacity(0.85))
                    }
                }
                GVWebsitesSection(compact: true)
            }
            .padding(16)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
        .task(id: community.detail?.banner?.count ?? 0) {
            banner = await Self.decode(community.detail?.banner)
        }
    }

    /// Banner als data-URL über die vorhandene Banner-Dekodierung (nur JPEG/PNG, Pixelgrenze, Thumbnail per ImageIO),
    /// außerhalb des Haupt-Threads.
    private static func decode(_ dataURL: String?) async -> UIImage? {
        guard let dataURL else { return nil }
        return await Task.detached(priority: .utility) {
            CommunityBannerImage.image(from: dataURL)
        }.value
    }
}
