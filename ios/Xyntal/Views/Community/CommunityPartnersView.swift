import SwiftUI

/// Partner-Verzeichnis einer Community: Betriebe, die die Community empfiehlt. Mitglieder schlagen vor,
/// Admins tragen direkt ein, geben Vorschläge frei und heben Partner hervor.
struct CommunityPartnersView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.openURL) private var openURL

    let communityId: String

    @State private var list: CommunityPartnerList?
    @State private var pending: [CommunityPartner] = []
    @State private var category: String?
    @State private var search = ""
    @State private var errorText: String?
    @State private var adding = false
    @State private var busy = false

    private var isAdmin: Bool { list?.canManage ?? false }

    private var shown: [CommunityPartner] {
        let query = search.trimmingCharacters(in: .whitespaces).lowercased()
        return (list?.partners ?? []).filter { partner in
            (category == nil || partner.category == category)
                && (query.isEmpty || "\(partner.name) \(partner.category) \(partner.city) \(partner.description)".lowercased().contains(query))
        }
    }

    var body: some View {
        List {
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            if let categories = list?.categories, categories.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        chip("Alle", selected: category == nil) { category = nil }
                        ForEach(categories, id: \.self) { name in
                            chip(name, selected: category == name) { category = category == name ? nil : name }
                        }
                    }
                }
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
            }
            if isAdmin && !pending.isEmpty {
                Section("Warten auf deine Entscheidung") {
                    ForEach(pending) { partner in
                        VStack(alignment: .leading, spacing: 6) {
                            PartnerText(partner: partner)
                            HStack {
                                Button("Ablehnen", role: .destructive) { Task { await decide(partner, approve: false) } }
                                    .buttonStyle(.bordered)
                                Spacer()
                                Button("Freigeben") { Task { await decide(partner, approve: true) } }
                                    .buttonStyle(.borderedProminent)
                                    .tint(Theme.accent)
                            }
                            .disabled(busy)
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
            if let mine = list?.mySuggestions, !mine.isEmpty {
                Section {
                    ForEach(mine) { partner in
                        Text("„\(partner.name)“ wartet auf die Admins.")
                            .font(.subheadline)
                            .foregroundStyle(Theme.muted)
                    }
                }
            }
            Section {
                if list != nil && shown.isEmpty {
                    Text(list?.partners.isEmpty == true ? "Noch keine Partner." : "Nichts gefunden.")
                        .foregroundStyle(Theme.muted)
                }
                ForEach(shown) { partner in
                    VStack(alignment: .leading, spacing: 8) {
                        PartnerText(partner: partner)
                        if let site = partner.website.flatMap(Self.webURL) {
                            Button { openURL(site) } label: {
                                Label(site.host() ?? "Website", systemImage: "safari")
                                    .font(.subheadline)
                            }
                            .buttonStyle(.borderless)
                        }
                    }
                    .padding(.vertical, 4)
                    .swipeActions(edge: .trailing) {
                        if isAdmin {
                            Button("Entfernen", role: .destructive) { Task { await remove(partner) } }
                            Button(partner.featured ? "Nicht hervorheben" : "Hervorheben") { Task { await feature(partner) } }
                                .tint(.orange)
                        }
                    }
                }
            } footer: {
                if isAdmin {
                    Text("Wische nach links, um einen Partner hervorzuheben oder zu entfernen.")
                }
            }
        }
        .searchable(text: $search, prompt: "Partner suchen")
        .navigationTitle("Partner")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { adding = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel(isAdmin ? "Partner hinzufügen" : "Partner vorschlagen")
            }
        }
        .sheet(isPresented: $adding) {
            NavigationStack {
                PartnerFormSheet(communityId: communityId, isAdmin: isAdmin) { Task { await load() } }
            }
        }
        .refreshable { await load() }
        .task { await load() }
    }

    private func chip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.subheadline.weight(.medium))
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(selected ? Theme.accent : Color.secondary.opacity(0.15), in: Capsule())
                .foregroundStyle(selected ? Theme.accentText : Color.primary)
        }
        .buttonStyle(.plain)
    }

    private static func webURL(_ text: String) -> URL? {
        guard let url = URL(string: text), url.scheme == "https" || url.scheme == "http" else { return nil }
        return url
    }

    private func load() async {
        do {
            let result = try await session.withAccess { token in
                try await session.api.communityPartners(communityId: communityId, token: token)
            }
            list = result
            errorText = nil
            if result.canManage {
                pending = (try? await session.withAccess { token in
                    try await session.api.communityPartners(communityId: communityId, pending: true, token: token)
                })?.partners ?? []
            }
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func run(_ action: @escaping (String) async throws -> Void) async {
        busy = true
        defer { busy = false }
        do {
            try await session.withAccess { token in try await action(token) }
            await load()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func decide(_ partner: CommunityPartner, approve: Bool) async {
        await run { token in try await session.api.decideCommunityPartner(partnerId: partner.id, approve: approve, token: token) }
    }

    private func feature(_ partner: CommunityPartner) async {
        await run { token in try await session.api.featureCommunityPartner(partnerId: partner.id, featured: !partner.featured, token: token) }
    }

    private func remove(_ partner: CommunityPartner) async {
        await run { token in try await session.api.removeCommunityPartner(partnerId: partner.id, token: token) }
    }
}

private struct PartnerText: View {
    let partner: CommunityPartner

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 6) {
                Text(partner.name).font(.body.weight(.semibold))
                if partner.featured {
                    Image(systemName: "star.fill")
                        .font(.caption)
                        .foregroundStyle(.orange)
                        .accessibilityLabel("Hervorgehoben")
                }
            }
            let meta = [partner.category, partner.city].filter { !$0.isEmpty }.joined(separator: " · ")
            if !meta.isEmpty {
                Text(meta).font(.subheadline).foregroundStyle(Theme.muted)
            }
            if !partner.description.isEmpty {
                Text(partner.description).font(.subheadline)
            }
        }
    }
}

private struct PartnerFormSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let communityId: String
    let isAdmin: Bool
    let onSaved: () -> Void

    @State private var name = ""
    @State private var category = ""
    @State private var city = ""
    @State private var website = ""
    @State private var about = ""
    @State private var saving = false
    @State private var errorText: String?

    var body: some View {
        Form {
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            Section {
                TextField("Name", text: $name)
                TextField("Kategorie, z. B. Physiotherapie", text: $category)
                TextField("Stadt", text: $city)
                TextField("Website (optional)", text: $website)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
            }
            Section {
                TextField("Warum du ihn empfiehlst (optional)", text: $about, axis: .vertical)
                    .lineLimit(3...8)
            } footer: {
                Text(isAdmin ? "Der Partner erscheint sofort im Verzeichnis." : "Die Admins sehen deinen Vorschlag und entscheiden. Tracking-Parameter werden aus der Website entfernt.")
            }
        }
        .navigationTitle(isAdmin ? "Partner hinzufügen" : "Partner vorschlagen")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                if saving {
                    ProgressView()
                } else {
                    Button(isAdmin ? "Hinzufügen" : "Senden") { Task { await save() } }
                        .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }

    private func save() async {
        saving = true
        defer { saving = false }
        let site = website.trimmingCharacters(in: .whitespaces)
        let input = NewCommunityPartner(name: name.trimmingCharacters(in: .whitespaces),
                                        category: category.trimmingCharacters(in: .whitespaces),
                                        city: city.trimmingCharacters(in: .whitespaces),
                                        description: about.trimmingCharacters(in: .whitespacesAndNewlines),
                                        website: site.isEmpty ? nil : site)
        do {
            _ = try await session.withAccess { token in
                try await session.api.addCommunityPartner(communityId: communityId, input: input, token: token)
            }
            onSaved()
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}
