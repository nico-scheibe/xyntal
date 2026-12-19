import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Communitys der Marke, in denen das Konto Gründer ist (Auswahl beim Erstellen und auf der Warteliste).
/// Leer oder ohne Marke: nur die aktive.
@MainActor
private func gvAdminCommunities(_ community: GoVitalCommunityStore) -> [(id: String, name: String)] {
    let owned = community.brandCommunities
        .filter { $0.myStatus == "member" && $0.role == "owner" && !$0.archived }
        .map { (id: $0.id, name: $0.name.isEmpty ? GoVitalConfig.displayName : $0.name) }
    if owned.contains(where: { $0.id.caseInsensitiveCompare(community.communityId) == .orderedSame }) {
        return owned
    }
    return [(id: community.communityId, name: community.name)] + owned
}

/// Status einer Einladung als Abzeichen: Aktiv (Blatt-Grün), Abgelaufen/Aufgebraucht/Pausiert (gedämpft), Widerrufen (rot).
struct GVInviteStatusBadge: View {
    let status: String

    var body: some View {
        switch status {
        case "active": GVBadge(text: "Aktiv", color: GVStyle.leaf)
        case "expired": GVBadge(text: "Abgelaufen", color: GVStyle.muted)
        case "usedUp": GVBadge(text: "Aufgebraucht", color: GVStyle.muted)
        case "paused": GVBadge(text: "Pausiert", color: GVStyle.muted)
        case "revoked": GVBadge(text: "Widerrufen", color: Color(hex: 0xE58A85))
        default: GVBadge(text: status, color: GVStyle.muted)
        }
    }
}

/// Zeile einer Einladung (Admin-Liste und „Deine Einladungen“).
struct GVInviteRow: View {
    let link: GVInviteLink

    private var title: String {
        if let label = link.label { return label }
        switch link.kind {
        case "personal": return link.emailHint ?? "Persönliche Einladung"
        case "member": return link.createdByName.map { "Von \($0)" } ?? "Mitglieder-Einladung"
        default: return "Einladungslink"
        }
    }

    private var usage: String {
        let uses = link.maxUses.map { "\(link.uses) von \($0) genutzt" } ?? "\(link.uses) genutzt"
        let expiry = link.expiresAt.map { "bis \(GVInviteFormat.shortDate($0))" } ?? "ohne Ablauf"
        return "\(uses) · \(expiry)"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(title)
                    .font(GVStyle.font(16, .semibold))
                    .foregroundStyle(GVStyle.text)
                    .lineLimit(1)
                Spacer(minLength: 8)
                GVInviteStatusBadge(status: link.status)
            }
            Text(usage)
                .font(GVStyle.font(13))
                .foregroundStyle(GVStyle.muted)
            if link.role == "moderator" || link.autoAdmit {
                HStack(spacing: 6) {
                    if link.role == "moderator" { GVBadge(text: "Moderator", color: GVStyle.leaf) }
                    if link.autoAdmit { GVBadge(text: "Direkt aufnehmen") }
                }
            }
        }
        .gvGlassCard(cornerRadius: 18, padding: 14)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Einladungen (Admin)

/// Profil → Admin → „Einladungen“: Liste, Neue Einladung, Warteliste, Schalter „Mitglieder dürfen einladen“.
struct GoVitalInvitesView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    let communityId: String
    /// Offene Anfragen auf der Warteliste (für den Badge im Profil).
    var onWaitlistCount: (Int) -> Void = { _ in }

    private enum Tab: Hashable { case invites, waitlist }

    @State private var tab: Tab = .invites
    @State private var links: [GVInviteLink] = []
    @State private var linksLoaded = false
    @State private var loadError: String?
    @State private var showsEnded = false
    @State private var membersCanInvite: Bool?
    @State private var settingsError: String?
    @State private var savingSetting = false
    @State private var requests: [GVAccessRequest] = []
    @State private var requestsTotal = 0
    @State private var nextOffset: Int?
    @State private var waitlistLoaded = false
    @State private var waitlistError: String?
    @State private var loadingMore = false
    @State private var showsNew = false
    @State private var opened: GVInviteDetailTarget?
    @State private var invitingRequest: GVAccessRequest?
    @State private var decliningRequest: GVAccessRequest?
    @State private var toast: String?

    private var activeLinks: [GVInviteLink] { links.filter(\.isActive) }
    private var endedLinks: [GVInviteLink] { links.filter { !$0.isActive } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Picker("Ansicht", selection: $tab) {
                    Text("Einladungen").tag(Tab.invites)
                    Text(requestsTotal > 0 ? "Warteliste (\(requestsTotal))" : "Warteliste").tag(Tab.waitlist)
                }
                .pickerStyle(.segmented)

                switch tab {
                case .invites: invitesTab
                case .waitlist: waitlistTab
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle("Einladungen")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { showsNew = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel("Neue Einladung")
            }
        }
        .refreshable { await loadAll() }
        .task { await loadAll() }
        .sheet(isPresented: $showsNew) {
            GVNewInviteSheet(defaultCommunityId: communityId,
                             communities: gvAdminCommunities(community)) { created, communityName in
                if created.communityId.caseInsensitiveCompare(communityId) == .orderedSame {
                    links.insert(created.link, at: 0)
                }
                if created.mailSent == true {
                    toast = "Einladung an \(created.link.emailHint ?? "die Adresse") geschickt"
                } else {
                    toast = "Einladung erstellt"
                }
                opened = GVInviteDetailTarget(link: created.link, communityName: communityName)
            }
        }
        .sheet(item: $invitingRequest) { request in
            GVWaitlistInviteSheet(request: request, defaultCommunityId: communityId,
                                  communities: gvAdminCommunities(community)) {
                removeRequest(request)
                toast = "Einladung verschickt"
            }
        }
        .confirmationDialog(decliningRequest.map { "Anfrage von \($0.name) ablehnen?" } ?? "",
                            isPresented: Binding(get: { decliningRequest != nil }, set: { if !$0 { decliningRequest = nil } }),
                            titleVisibility: .visible, presenting: decliningRequest) { request in
            Button("Ablehnen", role: .destructive) {
                Task { await decline(request) }
            }
        } message: { request in
            Text("\(request.name) bekommt keine Nachricht.")
        }
        .navigationDestination(item: $opened) { target in
            GVInviteDetailView(link: target.link, communityName: target.communityName, canRevoke: true) { changed in
                if let index = links.firstIndex(where: { $0.id == changed.id }) { links[index] = changed }
            }
        }
        .gvToast($toast)
    }

    // MARK: Tab Einladungen

    @ViewBuilder
    private var invitesTab: some View {
        if let loadError, links.isEmpty {
            GVErrorCard(text: loadError)
            Button("Erneut versuchen") { Task { await loadLinks() } }
                .buttonStyle(GVGlassButtonStyle())
        } else if !linksLoaded {
            ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity).padding(.top, 40)
        } else if links.isEmpty {
            GVEmptyState(text: "Noch keine Einladungen.", symbol: "envelope.badge.person.crop",
                         detail: "Erstelle einen Link oder lade jemanden persönlich ein.")
            Button("Einladung erstellen") { showsNew = true }
                .buttonStyle(GVPrimaryButtonStyle())
        } else {
            if !activeLinks.isEmpty {
                GVSectionTitle(title: "Aktiv")
                ForEach(activeLinks) { link in
                    Button { open(link) } label: { GVInviteRow(link: link) }
                        .buttonStyle(.plain)
                }
            }
            if !endedLinks.isEmpty {
                GVSectionTitle(title: "Beendet")
                    .padding(.top, 6)
                if showsEnded {
                    ForEach(endedLinks) { link in
                        Button { open(link) } label: { GVInviteRow(link: link) }
                            .buttonStyle(.plain)
                    }
                    Button("Beendete ausblenden") { showsEnded = false }
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.accent)
                        .frame(minHeight: 44)
                } else {
                    Button("Beendete anzeigen (\(endedLinks.count))") { showsEnded = true }
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.accent)
                        .frame(minHeight: 44)
                }
            }
        }

        if let membersCanInvite {
            VStack(alignment: .leading, spacing: 8) {
                Toggle(isOn: Binding(get: { membersCanInvite }, set: { value in Task { await saveSetting(value) } })) {
                    Text("Mitglieder dürfen einladen")
                        .font(GVStyle.font(16, .semibold))
                        .foregroundStyle(GVStyle.text)
                }
                .tint(GVStyle.accent)
                .disabled(savingSetting)
                Text("Mitglieder können dann bis zu 5 Links erstellen (je 3 Personen, 14 Tage). Du gibst jede Anfrage frei.")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
                if let settingsError {
                    Text(settingsError)
                        .font(GVStyle.font(13, .medium))
                        .foregroundStyle(.red)
                }
            }
            .gvGlassCard(cornerRadius: 18, padding: 14)
            .padding(.top, 8)
        }
    }

    // MARK: Tab Warteliste

    @ViewBuilder
    private var waitlistTab: some View {
        if let waitlistError, requests.isEmpty {
            GVErrorCard(text: waitlistError)
            Button("Erneut versuchen") { Task { await loadWaitlist() } }
                .buttonStyle(GVGlassButtonStyle())
        } else if !waitlistLoaded {
            ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity).padding(.top, 40)
        } else if requests.isEmpty {
            GVEmptyState(text: "Keine offenen Anfragen.", symbol: "tray",
                         detail: "Anfragen über „Zugang anfragen“ landen hier.")
        } else {
            ForEach(requests) { request in
                GVWaitlistCard(request: request) {
                    invitingRequest = request
                } onDecline: {
                    decliningRequest = request
                }
                .onAppear {
                    if request.id == requests.last?.id { Task { await loadMoreWaitlist() } }
                }
            }
            if loadingMore {
                ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity)
            }
            if let waitlistError {
                Text(waitlistError)
                    .font(GVStyle.font(13, .medium))
                    .foregroundStyle(.red)
            }
        }
    }

    // MARK: Laden und Aktionen

    private func open(_ link: GVInviteLink) {
        opened = GVInviteDetailTarget(link: link, communityName: community.name)
    }

    private func loadAll() async {
        async let a: Void = loadLinks()
        async let b: Void = loadSettings()
        async let c: Void = loadWaitlist()
        _ = await (a, b, c)
    }

    private func loadLinks() async {
        do {
            let loaded = try await session.withAccess { token in
                try await session.api.goVitalInviteLinks(communityId: communityId, token: token)
            }
            links = loaded.sorted { ($0.createdAt ?? .distantPast) > ($1.createdAt ?? .distantPast) }
            loadError = nil
            linksLoaded = true
        } catch is CancellationError {
            return
        } catch {
            loadError = AppError.displayText(for: error)
            linksLoaded = true
        }
    }

    private func loadSettings() async {
        guard !GoVitalConfig.brandId.isEmpty else { return }
        do {
            let settings = try await session.withAccess { token in
                try await session.api.goVitalBrandSettings(brandId: GoVitalConfig.brandId, token: token)
            }
            membersCanInvite = settings?.membersCanInvite
        } catch is CancellationError {
            return
        } catch {}
    }

    private func saveSetting(_ value: Bool) async {
        guard !savingSetting else { return }
        let previous = membersCanInvite
        membersCanInvite = value
        savingSetting = true
        settingsError = nil
        defer { savingSetting = false }
        do {
            let saved = try await session.withAccess { token in
                try await session.api.goVitalUpdateBrandSettings(brandId: GoVitalConfig.brandId, membersCanInvite: value, token: token)
            }
            if let confirmed = saved?.membersCanInvite { membersCanInvite = confirmed }
        } catch is CancellationError {
            membersCanInvite = previous
        } catch {
            membersCanInvite = previous
            settingsError = AppError.displayText(for: error)
        }
    }

    private func loadWaitlist() async {
        guard !GoVitalConfig.brandId.isEmpty else {
            waitlistLoaded = true
            return
        }
        do {
            let page = try await session.withAccess { token in
                try await session.api.goVitalAccessRequests(brandId: GoVitalConfig.brandId, token: token)
            }
            requests = page.requests
            requestsTotal = page.total ?? page.requests.count
            nextOffset = page.nextOffset
            waitlistError = nil
            waitlistLoaded = true
            onWaitlistCount(requestsTotal)
        } catch is CancellationError {
            return
        } catch {
            waitlistError = AppError.displayText(for: error)
            waitlistLoaded = true
        }
    }

    private func loadMoreWaitlist() async {
        guard let offset = nextOffset, !loadingMore else { return }
        loadingMore = true
        defer { loadingMore = false }
        do {
            let page = try await session.withAccess { token in
                try await session.api.goVitalAccessRequests(brandId: GoVitalConfig.brandId, offset: offset, token: token)
            }
            let known = Set(requests.map(\.id))
            requests += page.requests.filter { !known.contains($0.id) }
            nextOffset = page.nextOffset
            waitlistError = nil
        } catch is CancellationError {
            return
        } catch {
            waitlistError = "Weitere Einträge konnten nicht geladen werden."
        }
    }

    private func removeRequest(_ request: GVAccessRequest) {
        requests.removeAll { $0.id == request.id }
        requestsTotal = max(0, requestsTotal - 1)
        onWaitlistCount(requestsTotal)
    }

    private func decline(_ request: GVAccessRequest) async {
        do {
            try await session.withAccess { token in
                try await session.api.goVitalDeclineAccessRequest(id: request.id, token: token)
            }
            removeRequest(request)
            toast = "Anfrage abgelehnt"
        } catch is CancellationError {
            return
        } catch AppError.stale {
            // Schon entschieden (z. B. von einem anderen Admin): aus der Liste nehmen.
            removeRequest(request)
        } catch {
            waitlistError = AppError.displayText(for: error)
        }
    }
}

/// Ziel der Detailseite (Einladung und Name der Community, zu der sie gehört).
struct GVInviteDetailTarget: Hashable, Identifiable {
    let link: GVInviteLink
    let communityName: String

    var id: String { link.id }
}

/// Karte einer Anfrage auf der Warteliste.
private struct GVWaitlistCard: View {
    let request: GVAccessRequest
    let onInvite: () -> Void
    let onDecline: () -> Void

    @State private var expanded = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(request.name)
                    .font(GVStyle.font(16, .semibold))
                    .foregroundStyle(GVStyle.text)
                    .lineLimit(1)
                Spacer(minLength: 8)
                if let createdAt = request.createdAt {
                    Text(GVInsightsFormat.relative(createdAt))
                        .font(GVStyle.font(12))
                        .foregroundStyle(GVStyle.muted)
                }
            }
            Text(request.email)
                .font(GVStyle.font(13))
                .foregroundStyle(GVStyle.muted)
                .textSelection(.enabled)
            if let reason = request.reason {
                Text(reason)
                    .font(GVStyle.font(14))
                    .foregroundStyle(GVStyle.text.opacity(0.9))
                    .lineLimit(expanded ? nil : 3)
                if reason.count > 120 {
                    Button(expanded ? "Weniger anzeigen" : "Mehr anzeigen") { expanded.toggle() }
                        .font(GVStyle.font(13, .semibold))
                        .foregroundStyle(GVStyle.accent)
                }
            }
            HStack(spacing: 10) {
                Button("Einladen", action: onInvite)
                    .font(GVStyle.font(14, .bold))
                    .foregroundStyle(GVStyle.onAccent)
                    .padding(.horizontal, 16)
                    .frame(minHeight: 38)
                    .background(GVStyle.accentGradient, in: Capsule())
                    .buttonStyle(.plain)
                Button("Ablehnen", action: onDecline)
                    .font(GVStyle.font(14, .semibold))
                    .foregroundStyle(GVStyle.text)
                    .padding(.horizontal, 16)
                    .frame(minHeight: 38)
                    .background(GVStyle.card, in: Capsule())
                    .overlay(Capsule().strokeBorder(GVStyle.hairline, lineWidth: 1))
                    .buttonStyle(.plain)
            }
            .padding(.top, 4)
        }
        .gvGlassCard(cornerRadius: 18, padding: 14)
    }
}

/// Community-Auswahl (nur bei mehreren verwalteten Communitys sichtbar).
private struct GVCommunityPicker: View {
    let communities: [(id: String, name: String)]
    @Binding var selection: String

    var body: some View {
        if communities.count > 1 {
            VStack(alignment: .leading, spacing: 8) {
                GVFieldLabel(text: "Community", symbol: "person.3.fill")
                Picker("Community", selection: $selection) {
                    ForEach(communities, id: \.id) { item in
                        Text(item.name).tag(item.id)
                    }
                }
                .pickerStyle(.menu)
                .tint(GVStyle.accent)
            }
            .gvGlassCard(cornerRadius: 18, padding: 14)
        }
    }
}

/// Sheet „Einladung schicken“ für eine Anfrage auf der Warteliste.
private struct GVWaitlistInviteSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let request: GVAccessRequest
    let defaultCommunityId: String
    let communities: [(id: String, name: String)]
    let onSent: () -> Void

    @State private var communityId = ""
    @State private var autoAdmit = false
    @State private var sending = false
    @State private var errorText: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("\(request.email) bekommt einen persönlichen Einladungscode per E-Mail.")
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.text)
                    GVCommunityPicker(communities: communities, selection: $communityId)
                    HStack(spacing: 8) {
                        GVChip(title: "Mit Freigabe", selected: !autoAdmit) { autoAdmit = false }
                        GVChip(title: "Direkt aufnehmen", selected: autoAdmit) { autoAdmit = true }
                    }
                    if let errorText { GVErrorCard(text: errorText) }
                    Button {
                        Task { await send() }
                    } label: {
                        if sending { ProgressView().tint(GVStyle.onAccent) } else { Text("Einladung schicken") }
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(sending || communityId.isEmpty)
                }
                .padding(18)
            }
            .background(GVBackground())
            .navigationTitle("Einladung schicken")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
        }
        .tint(GVStyle.accent)
        .presentationDetents([.medium, .large])
        .onAppear { if communityId.isEmpty { communityId = defaultCommunityId } }
    }

    private func send() async {
        sending = true
        errorText = nil
        defer { sending = false }
        do {
            try await session.withAccess { token in
                try await session.api.goVitalInviteAccessRequest(id: request.id, communityId: communityId,
                                                                 autoAdmit: autoAdmit, token: token)
            }
            dismiss()
            onSent()
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Neue Einladung

private struct GVNewInviteSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    struct Created {
        let link: GVInviteLink
        let mailSent: Bool?
        let communityId: String
    }

    let defaultCommunityId: String
    let communities: [(id: String, name: String)]
    let onCreated: (Created, String) -> Void

    @State private var personal = false
    @State private var label = ""
    @State private var maxUses: Int? = 25
    @State private var expiresInDays: Int? = 7
    @State private var email = ""
    @State private var sendEmail = true
    @State private var communityId = ""
    @State private var moderator = false
    @State private var autoAdmit = false
    @State private var creating = false
    @State private var errorText: String?

    private static let useOptions: [Int?] = [1, 5, 25, 100, nil]
    private static let dayOptions: [Int?] = [1, 7, 30, 90, nil]

    private var trimmedEmail: String { email.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var canCreate: Bool {
        !creating && !communityId.isEmpty && (!personal || GVInviteFormat.looksLikeEmail(trimmedEmail))
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 8) {
                        GVChip(title: "Link für mehrere", selected: !personal) { personal = false }
                        GVChip(title: "Persönlich per E-Mail", selected: personal) { personal = true }
                    }

                    if personal {
                        VStack(alignment: .leading, spacing: 10) {
                            TextField("E-Mail-Adresse", text: $email)
                                .textContentType(.emailAddress)
                                .keyboardType(.emailAddress)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .gvField()
                            Toggle("Einladung per E-Mail schicken", isOn: $sendEmail)
                                .font(GVStyle.font(15, .medium))
                                .foregroundStyle(GVStyle.text)
                                .tint(GVStyle.accent)
                            Text("Gilt nur für diese Adresse und nur einmal.")
                                .font(GVStyle.font(13))
                                .foregroundStyle(GVStyle.muted)
                        }
                        .gvGlassCard(cornerRadius: 18, padding: 14)
                    } else {
                        VStack(alignment: .leading, spacing: 12) {
                            TextField("Bezeichnung (optional), z. B. Meetup März", text: $label)
                                .gvField()
                                .onChange(of: label) { _, value in if value.count > 80 { label = String(value.prefix(80)) } }
                            GVFieldLabel(text: "Wie oft nutzbar?")
                            chips(Self.useOptions, selection: $maxUses) { $0.map(String.init) ?? "Unbegrenzt" }
                            GVFieldLabel(text: "Gültig für")
                            chips(Self.dayOptions, selection: $expiresInDays) { days in
                                guard let days else { return "Ohne Ablauf" }
                                return days == 1 ? "1 Tag" : "\(days) Tage"
                            }
                        }
                        .gvGlassCard(cornerRadius: 18, padding: 14)
                    }

                    GVCommunityPicker(communities: communities, selection: $communityId)

                    VStack(alignment: .leading, spacing: 12) {
                        GVFieldLabel(text: "Rolle")
                        HStack(spacing: 8) {
                            GVChip(title: "Mitglied", selected: !moderator) { moderator = false }
                            GVChip(title: "Moderator", selected: moderator) { moderator = true }
                        }
                        GVFieldLabel(text: "Aufnahme")
                        HStack(spacing: 8) {
                            GVChip(title: "Mit Freigabe", selected: !autoAdmit) { autoAdmit = false }
                            GVChip(title: "Direkt aufnehmen", selected: autoAdmit) { autoAdmit = true }
                        }
                        if autoAdmit {
                            Text("Wer den Code nutzt, ist sofort drin.")
                                .font(GVStyle.font(13))
                                .foregroundStyle(GVStyle.muted)
                        }
                    }
                    .gvGlassCard(cornerRadius: 18, padding: 14)

                    if let errorText { GVErrorCard(text: errorText) }
                }
                .padding(18)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(GVBackground())
            .navigationTitle("Neue Einladung")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    if creating {
                        ProgressView()
                    } else {
                        Button("Erstellen") { Task { await create() } }
                            .disabled(!canCreate)
                    }
                }
            }
        }
        .tint(GVStyle.accent)
        .onAppear { if communityId.isEmpty { communityId = defaultCommunityId } }
    }

    private func chips(_ options: [Int?], selection: Binding<Int?>, title: @escaping (Int?) -> String) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(options.indices, id: \.self) { index in
                    let option = options[index]
                    GVChip(title: title(option), selected: selection.wrappedValue == option) {
                        selection.wrappedValue = option
                    }
                }
            }
        }
    }

    private func create() async {
        guard canCreate else { return }
        creating = true
        errorText = nil
        defer { creating = false }
        let trimmedLabel = label.trimmingCharacters(in: .whitespacesAndNewlines)
        let input = GVNewInviteInput(label: personal || trimmedLabel.isEmpty ? nil : trimmedLabel,
                                     kind: personal ? "personal" : "link",
                                     maxUses: personal ? nil : maxUses,
                                     expiresInDays: personal ? nil : expiresInDays,
                                     role: moderator ? "moderator" : "member",
                                     autoAdmit: autoAdmit,
                                     email: personal ? trimmedEmail : nil,
                                     sendEmail: personal ? sendEmail : nil)
        let target = communityId
        do {
            let created = try await session.withAccess { token in
                try await session.api.goVitalCreateInviteLink(communityId: target, input: input, token: token)
            }
            let name = communities.first { $0.id == target }?.name ?? GoVitalConfig.displayName
            dismiss()
            onCreated(Created(link: created.link, mailSent: created.mailSent, communityId: target), name)
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Einladungs-Detail

/// Code groß, Teilen (Link, QR, System), Details, Nutzungen, Widerrufen.
struct GVInviteDetailView: View {
    @Environment(SessionStore.self) private var session

    @State var link: GVInviteLink
    let communityName: String
    let canRevoke: Bool
    var onChanged: (GVInviteLink) -> Void = { _ in }

    @State private var uses: [GVInviteUse] = []
    @State private var usesLoaded = false
    @State private var usesError: String?
    @State private var confirmsRevoke = false
    @State private var revoking = false
    @State private var errorText: String?
    @State private var toast: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .center, spacing: 12) {
                    Text(link.code)
                        .font(.system(size: 28, weight: .bold, design: .monospaced))
                        .foregroundStyle(GVStyle.accent)
                        .textSelection(.enabled)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                        .accessibilityLabel("Code \(link.code.map(String.init).joined(separator: " "))")
                    Spacer(minLength: 8)
                    Button {
                        // Code verfällt nach 10 Minuten aus der Zwischenablage.
                        UIPasteboard.general.setItems([[UTType.plainText.identifier: link.code]],
                                                      options: [.expirationDate: Date.now.addingTimeInterval(600)])
                        toast = "Code kopiert"
                    } label: {
                        Label("Code kopieren", systemImage: "doc.on.doc")
                            .font(GVStyle.font(14, .semibold))
                    }
                    .foregroundStyle(GVStyle.accent)
                }
                .gvGlassCard(cornerRadius: 20)

                if link.isActive, let url = link.shareURL {
                    GVBookingShareCard(url: url, title: "Einladung zu \(communityName)", toast: $toast)
                }

                VStack(alignment: .leading, spacing: 10) {
                    GVFieldLabel(text: "Details", symbol: "info.circle")
                    detailRow("Status") { GVInviteStatusBadge(status: link.status) }
                    detailRow("Nutzungen") {
                        Text(link.maxUses.map { "\(link.uses) von \($0)" } ?? "\(link.uses)")
                    }
                    detailRow("Ablauf") {
                        Text(link.expiresAt.map(GVInviteFormat.longDate) ?? "ohne Ablauf")
                    }
                    detailRow("Rolle") { Text(link.role == "moderator" ? "Moderator" : "Mitglied") }
                    detailRow("Aufnahme") { Text(link.autoAdmit ? "Direkt aufnehmen" : "Mit Freigabe") }
                    if let created = createdText {
                        Text(created)
                            .font(GVStyle.font(13))
                            .foregroundStyle(GVStyle.muted)
                    }
                }
                .gvGlassCard(cornerRadius: 20)

                GVSectionTitle(title: "Wer hat sie genutzt")
                if let usesError, uses.isEmpty {
                    GVErrorCard(text: usesError)
                } else if !usesLoaded {
                    ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity)
                } else if uses.isEmpty {
                    GVEmptyState(text: "Noch niemand.", symbol: "person.2")
                } else {
                    VStack(spacing: 0) {
                        ForEach(uses) { use in
                            HStack(spacing: 12) {
                                AvatarView(name: use.user?.name, avatar: use.user?.avatar, size: 36)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(use.user?.name ?? "Gelöschtes Konto")
                                        .font(GVStyle.font(15, .semibold))
                                        .foregroundStyle(GVStyle.text)
                                        .lineLimit(1)
                                    if let usedAt = use.usedAt {
                                        Text(GVInviteFormat.longDate(usedAt))
                                            .font(GVStyle.font(12))
                                            .foregroundStyle(GVStyle.muted)
                                    }
                                }
                                Spacer(minLength: 8)
                                if use.result == "pending" {
                                    GVBadge(text: "Wartet auf Freigabe")
                                } else {
                                    GVBadge(text: "Drin", color: GVStyle.leaf)
                                }
                            }
                            .padding(.vertical, 8)
                        }
                    }
                    .gvGlassCard(cornerRadius: 18, padding: 14)
                }

                if let errorText { GVErrorCard(text: errorText) }

                if canRevoke && link.isActive {
                    Button(role: .destructive) {
                        confirmsRevoke = true
                    } label: {
                        if revoking {
                            ProgressView()
                        } else {
                            Text("Einladung widerrufen")
                        }
                    }
                    .font(GVStyle.font(16, .semibold))
                    .foregroundStyle(Color(hex: 0xE58A85))
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .disabled(revoking)
                    .confirmationDialog("Einladung widerrufen?", isPresented: $confirmsRevoke, titleVisibility: .visible) {
                        Button("Widerrufen", role: .destructive) { Task { await revoke() } }
                    } message: {
                        Text("Link und Code funktionieren danach nicht mehr. Wer schon beigetreten ist, bleibt Mitglied.")
                    }
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle("Einladung")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await loadUses() }
        .task { await loadUses() }
        .gvToast($toast)
    }

    private var createdText: String? {
        guard let createdAt = link.createdAt else { return nil }
        let date = GVInviteFormat.longDate(createdAt)
        if let name = link.createdByName { return "Erstellt von \(name) am \(date)" }
        return "Erstellt am \(date)"
    }

    private func detailRow<Value: View>(_ title: String, @ViewBuilder value: () -> Value) -> some View {
        HStack {
            Text(title)
                .foregroundStyle(GVStyle.muted)
            Spacer()
            value()
                .foregroundStyle(GVStyle.text)
        }
        .font(GVStyle.font(14))
    }

    private func loadUses() async {
        do {
            uses = try await session.withAccess { token in
                try await session.api.goVitalInviteUses(id: link.id, token: token)
            }
            usesError = nil
            usesLoaded = true
        } catch is CancellationError {
            return
        } catch {
            usesError = AppError.displayText(for: error)
            usesLoaded = true
        }
    }

    private func revoke() async {
        revoking = true
        errorText = nil
        defer { revoking = false }
        do {
            let updated = try await session.withAccess { token in
                try await session.api.goVitalRevokeInviteLink(id: link.id, token: token)
            }
            if let updated {
                link = updated
            } else {
                link.status = "revoked"
            }
            onChanged(link)
            toast = "Einladung widerrufen"
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Mitglieder laden ein

/// Profil → „Jemanden einladen“: Link erstellen (14 Tage, bis 3 Personen), teilen, eigene Einladungen sehen.
struct GoVitalMemberInviteView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    let communityId: String

    @State private var links: [GVInviteLink] = []
    @State private var enabled = true
    @State private var loaded = false
    @State private var loadError: String?
    @State private var creating = false
    @State private var createError: String?
    @State private var created: GVInviteLink?
    @State private var toast: String?

    private var activeCount: Int { links.filter(\.isActive).count }
    private var limitReached: Bool { activeCount >= 5 }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Lade jemanden ein, der zu GoVital passt. Die Admins geben jede Anfrage frei.")
                    .font(GVStyle.font(15))
                    .foregroundStyle(GVStyle.text)

                if loaded && !enabled {
                    GVEmptyState(text: APIClient.goVitalMemberInvitePausedText, symbol: "pause.circle")
                } else {
                    Button {
                        Task { await create() }
                    } label: {
                        if creating { ProgressView().tint(GVStyle.onAccent) } else { Text("Einladungslink erstellen") }
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(creating || !loaded || limitReached)

                    Text(limitReached ? APIClient.goVitalMemberInviteLimitText : "Gilt 14 Tage, für bis zu 3 Personen.")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)

                    if let createError { GVErrorCard(text: createError) }

                    if let created, let url = created.shareURL {
                        GVBookingShareCard(url: url, title: "Einladung zu \(community.name)", toast: $toast)
                    }
                }

                if let loadError, links.isEmpty {
                    GVErrorCard(text: loadError)
                } else if !links.isEmpty {
                    GVSectionTitle(title: "Deine Einladungen")
                        .padding(.top, 6)
                    ForEach(links) { link in
                        NavigationLink {
                            GVInviteDetailView(link: link, communityName: community.name, canRevoke: false)
                        } label: {
                            GVInviteRow(link: link)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle("Jemanden einladen")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
        .gvToast($toast)
    }

    private func load() async {
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalMemberInvites(communityId: communityId, token: token)
            }
            links = (result?.links ?? []).sorted { ($0.createdAt ?? .distantPast) > ($1.createdAt ?? .distantPast) }
            enabled = result?.enabled ?? false
            loadError = nil
            loaded = true
        } catch is CancellationError {
            return
        } catch {
            loadError = AppError.displayText(for: error)
            loaded = true
        }
    }

    private func create() async {
        creating = true
        createError = nil
        defer { creating = false }
        do {
            let link = try await session.withAccess { token in
                try await session.api.goVitalCreateMemberInvite(communityId: communityId, token: token)
            }
            created = link
            links.insert(link, at: 0)
        } catch is CancellationError {
            return
        } catch {
            let text = AppError.displayText(for: error)
            if text == APIClient.goVitalMemberInvitePausedText {
                enabled = false
            } else {
                createError = text
            }
        }
    }
}
