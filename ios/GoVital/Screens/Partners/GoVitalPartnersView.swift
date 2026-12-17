import SwiftUI

/// Partner-Verzeichnis im Glas-Stil: Suche, Filter nach Kategorie und Stadt, Karten mit Logo und Mitglieder-Vorteil.
/// Admins sehen offene Vorschläge (freigeben/ablehnen) und legen Partner direkt an; Mitglieder schlagen vor.
struct GoVitalPartnersView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    @State private var list: GVPartnerList?
    @State private var pending: [GVPartner] = []
    @State private var query = ""
    @State private var category: String?
    @State private var city: String?
    @State private var loaded = false
    @State private var busy = false
    @State private var errorText: String?
    @State private var form: GVPartnerFormMode?
    /// Zählt jedes Laden. Antworten zu einem älteren Filter werden verworfen.
    @State private var loadGeneration = 0

    private var isAdmin: Bool { list?.canManage ?? community.isAdmin }
    private var categories: [GVPartnerCategory] { list?.categoryOptions ?? GVPartnerCategory.fallback }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                searchField
                filters

                if let errorText {
                    Text(errorText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                        .gvGlassCard(cornerRadius: 16, padding: 14)
                }

                if isAdmin && !pending.isEmpty { pendingSection }
                if let mine = list?.mySuggestions, !mine.isEmpty { mySuggestions(mine) }

                if let partners = list?.partners {
                    if partners.isEmpty {
                        Label(hasFilter ? "Keine Partner für diese Auswahl." : "Noch keine Partner eingetragen.", systemImage: "storefront")
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.muted)
                            .gvGlassCard()
                    }
                    LazyVStack(spacing: 12) {
                        ForEach(partners) { partner in
                            NavigationLink {
                                GoVitalPartnerDetailView(partner: partner, canManage: isAdmin, categories: categories) {
                                    Task { await load() }
                                }
                            } label: {
                                GVPartnerCard(partner: partner)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                } else if !loaded {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
                }
            }
            .padding(18)
            .padding(.bottom, 12)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle("Partner")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { form = .create(suggest: !isAdmin) } label: {
                    Label(isAdmin ? "Partner anlegen" : "Partner vorschlagen", systemImage: "plus")
                }
            }
        }
        .sheet(item: $form) { mode in
            NavigationStack {
                GoVitalPartnerFormView(mode: mode, categories: categories) { _ in Task { await load() } }
            }
        }
        .refreshable { await load() }
        // Suche und Filter: kurz warten, dann laden.
        .task(id: "\(query)|\(category ?? "")|\(city ?? "")") {
            if loaded {
                try? await Task.sleep(for: .milliseconds(300))
                if Task.isCancelled { return }
            }
            await load()
        }
    }

    private var hasFilter: Bool {
        category != nil || city != nil || !query.trimmingCharacters(in: .whitespaces).isEmpty
    }

    private var searchField: some View {
        HStack {
            Image(systemName: "magnifyingglass").foregroundStyle(GVStyle.muted)
            TextField("Partner suchen", text: $query)
                .submitLabel(.search)
                .autocorrectionDisabled()
            if !query.isEmpty {
                Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(GVStyle.muted) }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Suche leeren")
            }
        }
        .gvField()
    }

    private var filters: some View {
        VStack(alignment: .leading, spacing: 8) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    GVChip(title: "Alle", selected: category == nil) { category = nil }
                    ForEach(categories) { option in
                        GVChip(title: option.label, symbol: GVPartnerCategory.symbol(for: option.key),
                               selected: category == option.key) {
                            category = category == option.key ? nil : option.key
                        }
                    }
                }
            }
            if let cities = list?.cities, !cities.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        GVChip(title: "Alle Städte", symbol: "mappin", selected: city == nil) { city = nil }
                        ForEach(cities, id: \.self) { name in
                            GVChip(title: name, selected: city == name) { city = city == name ? nil : name }
                        }
                    }
                }
            }
        }
    }

    private var pendingSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                GVFieldLabel(text: "Warten auf deine Entscheidung", symbol: "checkmark.seal.fill")
                Spacer()
                GVBadge(text: "\(pending.count)")
            }
            ForEach(pending) { partner in
                VStack(alignment: .leading, spacing: 10) {
                    NavigationLink {
                        GoVitalPartnerDetailView(partner: partner, canManage: true, categories: categories) {
                            Task { await load() }
                        }
                    } label: {
                        GVPartnerCard(partner: partner)
                    }
                    .buttonStyle(.plain)
                    HStack(spacing: 10) {
                        Button("Aufnehmen") { Task { await decide(partner, approve: true) } }
                            .buttonStyle(GVPrimaryButtonStyle())
                        Button("Ablehnen") { Task { await decide(partner, approve: false) } }
                            .buttonStyle(GVGlassButtonStyle())
                    }
                    .disabled(busy)
                }
            }
        }
        .gvGlassCard()
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(GVStyle.gold.opacity(0.35), lineWidth: 1))
    }

    private func mySuggestions(_ mine: [GVPartner]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            GVFieldLabel(text: "Deine Vorschläge", symbol: "paperplane.fill")
            ForEach(mine) { partner in
                HStack {
                    Text(partner.name)
                        .font(GVStyle.font(15, .semibold))
                        .foregroundStyle(GVStyle.text)
                    Spacer()
                    GVBadge(text: partner.status == "declined" ? "Nicht aufgenommen" : "Wartet auf Freigabe",
                            color: partner.status == "declined" ? GVStyle.muted : GVStyle.gold)
                }
            }
        }
        .gvGlassCard()
    }

    private func load() async {
        loadGeneration += 1
        let current = loadGeneration
        let id = community.communityId
        let filter = (category: category, city: city, query: query)
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalPartners(communityId: id, category: filter.category, city: filter.city,
                                                      query: filter.query, token: token)
            }
            guard current == loadGeneration else { return }
            list = result
            errorText = nil
            if result.canManage {
                let open = (try? await session.withAccess { token in
                    try await session.api.goVitalPartners(communityId: id, pending: true, token: token)
                })?.partners ?? []
                guard current == loadGeneration else { return }
                pending = open
            } else {
                pending = []
            }
        } catch is CancellationError {
            return
        } catch {
            guard current == loadGeneration else { return }
            errorText = AppError.displayText(for: error)
        }
        loaded = true
    }

    private func decide(_ partner: GVPartner, approve: Bool) async {
        busy = true
        defer { busy = false }
        do {
            try await session.withAccess { token in
                try await session.api.decideCommunityPartner(partnerId: partner.id, approve: approve, token: token)
            }
            await load()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Karte

/// Karte im Verzeichnis und als Vorschau im Formular.
struct GVPartnerCard: View {
    var name: String
    var categoryKey: String
    var categoryLabel: String
    var city: String
    var perk: String
    var logoUrl: String?
    var localLogo: UIImage?
    var featured: Bool

    init(partner: GVPartner) {
        name = partner.name
        categoryKey = partner.category
        categoryLabel = partner.categoryLabel
        city = partner.city
        perk = partner.perk
        logoUrl = partner.logoUrl
        localLogo = nil
        featured = partner.featured
    }

    init(name: String, categoryKey: String, categoryLabel: String, city: String, perk: String,
         logoUrl: String?, localLogo: UIImage?, featured: Bool) {
        self.name = name
        self.categoryKey = categoryKey
        self.categoryLabel = categoryLabel
        self.city = city
        self.perk = perk
        self.logoUrl = logoUrl
        self.localLogo = localLogo
        self.featured = featured
    }

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            GVPartnerLogo(logoUrl: logoUrl, localLogo: localLogo, categoryKey: categoryKey, size: 56)
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 6) {
                    Text(name)
                        .font(GVStyle.font(17, .bold, relativeTo: .headline))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                    if featured { GVBadge(text: "Empfohlen") }
                }
                Text([categoryLabel, city].filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(GVStyle.font(13, .medium))
                    .foregroundStyle(GVStyle.muted)
                    .lineLimit(1)
                if !perk.isEmpty {
                    Label(perk, systemImage: "gift.fill")
                        .font(GVStyle.font(13, .bold, relativeTo: .caption))
                        .foregroundStyle(featured ? GVStyle.gold : GVStyle.mint)
                        .lineLimit(2)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background((featured ? GVStyle.gold : GVStyle.mint).opacity(0.12), in: Capsule())
                        .overlay(Capsule().strokeBorder((featured ? GVStyle.gold : GVStyle.mint).opacity(0.35), lineWidth: 1))
                }
            }
            Spacer(minLength: 0)
            Image(systemName: "chevron.right")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(GVStyle.muted)
                .accessibilityHidden(true)
        }
        .gvGlassCard(cornerRadius: 22, padding: 14)
        .accessibilityElement(children: .combine)
    }
}

/// Logo eines Partners (mit Token geladen) oder ein Symbol der Kategorie.
struct GVPartnerLogo: View {
    var logoUrl: String?
    var localLogo: UIImage?
    var categoryKey: String
    var size: CGFloat = 56

    var body: some View {
        Group {
            if localLogo != nil || GVCover.url(logoUrl) != nil {
                GVCoverImage(urlString: logoUrl, localImage: localLogo, symbol: GVPartnerCategory.symbol(for: categoryKey), height: size)
                    .background(Color.white)
            } else {
                Image(systemName: GVPartnerCategory.symbol(for: categoryKey))
                    .font(.system(size: size * 0.38, weight: .semibold))
                    .foregroundStyle(GVStyle.background)
                    .frame(width: size, height: size)
                    .background(GVStyle.mintGradient)
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: size * 0.28, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
        .accessibilityHidden(true)
    }
}
