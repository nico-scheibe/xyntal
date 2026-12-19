import SwiftUI

/// Tab „Start“: nächstes Event mit Countdown, neue Beiträge und ein hervorgehobener Partner – über alle Communitys
/// der Marke, in denen du Mitglied bist. Jede Karte trägt oben ein Label mit Community und Unterbereich.
/// Alle Daten kommen aus den vorhandenen API-Aufrufen (Events, Kanal-Beiträge, Partner), je Community geladen
/// (höchstens drei gleichzeitig).
struct GoVitalHomeView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    @Binding var selection: GVTab

    /// Kommende und laufende Events (ohne abgesagte) aller Communitys. Welches davon oben steht, entscheidet die Uhrzeit beim Anzeigen.
    @State private var events: [HomeEvent] = []
    @State private var posts: [HomePost] = []
    @State private var partner: HomePartner?
    @State private var loaded = false
    @State private var errorText: String?
    @State private var userName: String?
    /// Eigene Konto-Id: Der Gastgeber sieht die Termin-Karte nicht (bei sich selbst buchen lehnt der Server mit 400 ab).
    @State private var myUserId: String?
    @State private var creatingEvent = false
    /// Zeitpunkt der letzten vollständigen Ladung; beim erneuten Erscheinen wird nach 30 s neu geladen.
    @State private var lastLoad: Date?
    @State private var path: [HomeRoute] = []
    /// Erhöht sich bei jedem Laden. Antworten eines älteren Durchlaufs werden verworfen.
    @State private var loadGeneration = 0
    @State private var eventsGeneration = 0
    /// Termin-Buchung der aktiven Community (nil: aus oder Server kennt die Route noch nicht).
    @State private var bookingInfo: GVBookingInfo?
    @State private var nextBooking: GVBooking?
    /// Kennzahlen der letzten 7 Tage, nur für Admins.
    @State private var adminInsights: GVInsights?
    @State private var bookingFlow = false

    static let reloadAfter: TimeInterval = 30
    /// Höchstens so viele Communitys werden gleichzeitig geladen.
    static let parallelCommunities = 3
    static let channelsPerCommunity = 4
    static let postsPerChannel = 5

    /// Eine Community, aus der der Start-Tab Inhalte zeigt.
    struct Source: Hashable, Identifiable {
        let id: String
        let name: String
        let logo: String?
        /// #RRGGBB oder nil.
        let color: String?
    }

    struct HomePost: Identifiable {
        let post: ChannelPost
        let channelId: String
        let channelName: String
        let source: Source
        var id: String { "\(source.id)|\(post.id)" }
        var date: Date? { ISODate.parse(post.createdAt) }
    }

    struct HomeEvent: Identifiable {
        let event: CommunityEvent
        let source: Source
        var id: String { event.id }
    }

    struct HomePartner {
        let partner: GVPartner
        let source: Source
    }

    enum HomeRoute: Hashable {
        case event(String)
        case myBookings
        case insights
    }

    /// Was eine Community geliefert hat. nil heißt: der Aufruf ist gescheitert (Text in …Error).
    private struct Batch {
        let source: Source
        var events: [CommunityEvent]?
        var eventsError: String?
        var posts: [HomePost] = []
        var partners: [GVPartner]?
        var partnersError: String?
    }

    private struct Job {
        let source: Source
        let channels: [(id: String, name: String)]
    }

    /// Communitys der Marke, in denen du Mitglied bist (nicht archiviert). Ohne Markenliste: die aktive.
    private var sources: [Source] {
        var list = community.brandCommunities
            .filter { $0.myStatus == "member" && !$0.archived }
            .map { Source(id: $0.id, name: $0.name.isEmpty ? "Community" : $0.name, logo: $0.logo, color: $0.color) }
        if community.phase == .member, !list.contains(where: { isActive($0.id) }) {
            list.insert(Source(id: community.communityId, name: community.name, logo: community.logo,
                               color: community.activeCard?.color), at: 0)
        }
        return list
    }

    private var multipleSources: Bool { sources.count > 1 }

    private var unreadTotal: Int {
        sources.reduce(0) { total, source in
            total + (community.channels(of: source.id) ?? []).reduce(0) { $0 + $1.unread }
        }
    }

    private func isActive(_ id: String) -> Bool {
        id.caseInsensitiveCompare(community.communityId) == .orderedSame
    }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    header

                    if let errorText {
                        Label(errorText, systemImage: "wifi.exclamationmark")
                            .font(GVStyle.font(14, .medium))
                            .foregroundStyle(.red)
                            .gvGlassCard(cornerRadius: 16, padding: 14)
                    }

                    if let adminInsights {
                        Button { path.append(.insights) } label: {
                            GVInsightsHomeCard(insights: adminInsights)
                        }
                        .buttonStyle(.plain)
                    }

                    if let bookingInfo, bookingInfo.isBookable, !isHost(bookingInfo) {
                        GVTipBubble(tip: .booking)
                        GVBookingHomeCard(info: bookingInfo, next: nextBooking,
                                          onBook: { bookingFlow = true },
                                          onOpenNext: { path.append(.myBookings) })
                    }

                    GVTipBubble(tip: .start)
                    eventSection
                    postsSection
                    partnerSection
                }
                .padding(.horizontal, 18)
                .padding(.top, 8)
                .padding(.bottom, 24)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .reservesBottomBar()
            .background(GVBackground())
            .refreshable { await load() }
            .task {
                if !loaded || lastLoad.map({ Date.now.timeIntervalSince($0) > Self.reloadAfter }) ?? true {
                    await load()
                }
            }
            // Angelegt, bearbeitet, abgesagt, Zusage oder Ticket – egal in welchem Tab: nur die Events neu laden.
            .onReceive(NotificationCenter.default.publisher(for: .gvEventsChanged)) { note in
                let ids = sources.map(\.id).filter { GVEventSignals.concerns(note, communityId: $0) }
                guard !ids.isEmpty else { return }
                Task { await loadEvents(of: Set(ids.map { $0.lowercased() })) }
            }
            // Nach einem Wechsel der Community aus diesem Tab: das angetippte Event öffnen.
            .onChange(of: community.pendingHomeEventReady, initial: true) { _, ready in
                if ready, let id = community.takePendingHomeEventId() {
                    path = [.event(id)]
                }
            }
            // Abgemeldet: nichts von der alten Anmeldung bleibt stehen.
            .onChange(of: community.sessionGeneration) { _, _ in
                clear()
            }
            .navigationDestination(for: HomeRoute.self) { route in
                switch route {
                case .event(let id):
                    GoVitalEventDetailView(eventId: id) {}
                case .myBookings:
                    GoVitalMyBookingsView()
                case .insights:
                    GoVitalInsightsView()
                }
            }
            .toolbar(.hidden, for: .navigationBar)
            .sheet(isPresented: $bookingFlow, onDismiss: { Task { await loadBookingExtras() } }) {
                if let bookingInfo {
                    GoVitalBookingFlowView(communityId: community.communityId, info: bookingInfo)
                }
            }
            .sheet(isPresented: $creatingEvent) {
                NavigationStack {
                    // Das Formular sendet nach dem Speichern GVEventSignals; darauf lädt onReceive die Events.
                    GoVitalEventFormView(mode: .create) { _ in }
                }
            }
        }
    }

    // MARK: Kopf

    private var header: some View {
        HStack(alignment: .center, spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Text(greeting)
                    .font(GVStyle.font(15, .medium))
                    .foregroundStyle(GVStyle.muted)
                GVCommunitySwitcherButton()
            }
            Spacer(minLength: 0)
        }
        .padding(.top, 12)
    }

    private var greeting: String {
        let hour = Calendar.current.component(.hour, from: .now)
        let base: String
        switch hour {
        case 5..<11: base = "Guten Morgen"
        case 11..<17: base = "Hallo"
        case 17..<22: base = "Guten Abend"
        default: base = "Schön, dass du da bist"
        }
        if let first = userName?.split(separator: " ").first {
            return "\(base), \(first)"
        }
        return base
    }

    // MARK: Nächstes Event

    @ViewBuilder
    private var eventSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVSectionTitle(title: "Nächstes Event", action: ("Alle", { selection = .events }))
            // Jede Minute neu bewertet: beendete Events verschwinden, das nächste rückt nach.
            TimelineView(.periodic(from: .now, by: 60)) { context in
                if let item = Self.nextEvent(in: events, at: context.date) {
                    NextEventCard(event: item.event,
                                  tag: tag(for: item.source, area: areaName(channelId: item.event.channelId, in: item.source)))
                        .contentShape(Rectangle())
                        .onTapGesture { openEvent(item) }
                        .accessibilityElement(children: .contain)
                        .accessibilityAction(named: "Event öffnen") { openEvent(item) }
                } else {
                    placeholder(loaded ? "Gerade ist kein Event geplant." : "Events werden geladen …", symbol: "calendar")
                }
            }
            if community.canManageEvents {
                Button {
                    creatingEvent = true
                } label: {
                    Label("Event anlegen", systemImage: "plus")
                }
                .buttonStyle(GVGlassButtonStyle())
            }
        }
    }

    /// Events ohne Endzeit gelten so lange nach Beginn noch als laufend.
    static let assumedEventDuration: TimeInterval = 3 * 3_600

    /// Ende eines Events; ohne Endzeit Beginn plus angenommene Dauer.
    static func effectiveEnd(of event: CommunityEvent) -> Date? {
        event.end ?? event.start.map { $0.addingTimeInterval(assumedEventDuration) }
    }

    /// Das erste noch nicht beendete Event (laufend oder kommend) über alle Communitys, früheste Startzeit zuerst.
    static func nextEvent(in events: [HomeEvent], at now: Date) -> HomeEvent? {
        events
            .filter { !$0.event.cancelled && (effectiveEnd(of: $0.event) ?? .distantPast) >= now }
            .min { ($0.event.start ?? .distantFuture) < ($1.event.start ?? .distantFuture) }
    }

    // MARK: Beiträge

    @ViewBuilder
    private var postsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                GVSectionTitle(title: "Neue Beiträge", action: ("Bereiche", { selection = .areas }))
            }
            if unreadTotal > 0 {
                Text(unreadTotal == 1 ? "1 ungelesener Beitrag" : "\(unreadTotal) ungelesene Beiträge")
                    .font(GVStyle.font(13, .semibold))
                    .foregroundStyle(GVStyle.mint)
            }
            if posts.isEmpty {
                placeholder(loaded ? "Noch keine Beiträge." : "Beiträge werden geladen …", symbol: "text.bubble")
            } else {
                VStack(spacing: 10) {
                    ForEach(posts) { item in
                        PostTeaser(item: item, tag: tag(for: item.source, area: "#\(item.channelName)"))
                            .contentShape(Rectangle())
                            .onTapGesture { openPost(item) }
                            .accessibilityElement(children: .contain)
                            .accessibilityAction(named: "Beitrag öffnen") { openPost(item) }
                    }
                }
            }
        }
    }

    // MARK: Partner

    @ViewBuilder
    private var partnerSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                GVSectionTitle(title: "Partner im Fokus")
                NavigationLink("Alle") { GoVitalPartnersView() }
                    .font(GVStyle.font(14, .semibold, relativeTo: .subheadline))
                    .foregroundStyle(GVStyle.mint)
            }
            if let partner {
                VStack(alignment: .leading, spacing: 8) {
                    tag(for: partner.source, area: Optional(partner.partner.categoryLabel).nonEmptyText)
                    NavigationLink {
                        // Verwalten nur in der aktiven Community (Bearbeiten lädt Logos in die aktive hoch).
                        GoVitalPartnerDetailView(partner: partner.partner,
                                                 canManage: isActive(partner.source.id) && community.isAdmin,
                                                 categories: GVPartnerCategory.fallback) { Task { await load() } }
                    } label: {
                        GVPartnerCard(partner: partner.partner)
                    }
                    .buttonStyle(.plain)
                }
            } else {
                placeholder(loaded ? "Noch keine Partner eingetragen." : "Partner werden geladen …", symbol: "storefront")
            }
        }
    }

    private func placeholder(_ text: String, symbol: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: symbol)
                .foregroundStyle(GVStyle.mint)
                .accessibilityHidden(true)
            Text(text)
                .font(GVStyle.font(15))
                .foregroundStyle(GVStyle.muted)
        }
        .gvGlassCard()
    }

    // MARK: Label und Navigation

    private func tag(for source: Source, area: String?) -> GVHomeCommunityTag {
        GVHomeCommunityTag(name: source.name, logo: source.logo, color: source.color, area: area) {
            openCommunity(source)
        }
    }

    private func areaName(channelId: String?, in source: Source) -> String? {
        guard let channelId,
              let channel = community.channels(of: source.id)?.first(where: { $0.id == channelId }) else { return nil }
        return "#\(channel.name)"
    }

    /// Community-Seite im Tab „Bereiche“. Andere Community: erst wechseln (der Tab baut sich dabei neu auf).
    private func openCommunity(_ source: Source) {
        open(source, route: .community)
    }

    /// In die Community wechseln (falls nötig) und den Kanal des Beitrags öffnen.
    private func openPost(_ item: HomePost) {
        open(item.source, route: .channel(item.channelId))
    }

    private func open(_ source: Source, route: GVAreaRoute) {
        if isActive(source.id) {
            community.openArea(route)
            selection = .areas
        } else {
            Task { await community.select(communityId: source.id, openingArea: route, session: session) }
        }
    }

    /// Event-Detail. Andere Community: erst wechseln; der neu aufgebaute Start-Tab öffnet das Event dann.
    private func openEvent(_ item: HomeEvent) {
        if isActive(item.source.id) {
            path.append(.event(item.event.id))
        } else {
            Task { await community.select(communityId: item.source.id, openingEvent: item.event.id, session: session) }
        }
    }

    // MARK: Laden

    private func clear() {
        loadGeneration += 1
        eventsGeneration += 1
        events = []
        posts = []
        partner = nil
        bookingInfo = nil
        nextBooking = nil
        adminInsights = nil
        bookingFlow = false
        userName = nil
        myUserId = nil
        errorText = nil
        loaded = false
        lastLoad = nil
        path = []
    }

    private func load() async {
        loadGeneration += 1
        let current = loadGeneration
        let session0 = community.sessionGeneration
        func stale() -> Bool { current != loadGeneration || session0 != community.sessionGeneration }

        await community.load(session: session)
        guard !stale() else { return }
        // Kanäle der anderen Mitglieds-Communitys (zwischengespeichert, höchstens einmal pro Minute).
        await community.loadOtherChannels(session: session)
        guard !stale() else { return }

        if let me = try? await session.withAccess({ token in try await session.api.me(token: token) }) {
            guard !stale() else { return }
            userName = me.displayName
            myUserId = me.id
        }

        let jobs = sources.map { source in
            Job(source: source,
                channels: (community.channels(of: source.id) ?? []).prefix(Self.channelsPerCommunity).map { ($0.id, $0.name) })
        }
        eventsGeneration += 1
        let eventsCurrent = eventsGeneration
        let api = session
        let batches = await Self.runLimited(jobs, limit: Self.parallelCommunities) { job in
            await Self.fetch(job, session: api)
        }
        // Hat die Ansicht abgebrochen, lädt das nächste Erscheinen neu (loaded bleibt false).
        if Task.isCancelled { return }
        guard !stale() else { return }

        if eventsCurrent == eventsGeneration {
            events = batches.flatMap { batch in
                (batch.events ?? []).filter { !$0.cancelled }.map { HomeEvent(event: $0, source: batch.source) }
            }
        }
        let postLimit = jobs.count > 1 ? 5 : 3
        posts = Array(batches.flatMap(\.posts)
            .sorted { ($0.date ?? .distantPast) > ($1.date ?? .distantPast) }
            .prefix(postLimit))
        partner = choosePartner(from: batches)

        // Fehler nur zeigen, wenn alle Communitys gescheitert sind (bei einer Community: wie bisher).
        let eventsFailed = !batches.isEmpty && batches.allSatisfy { $0.events == nil }
        let partnersFailed = !batches.isEmpty && batches.allSatisfy { $0.partners == nil }
        errorText = (eventsFailed ? batches.compactMap(\.eventsError).first : nil)
            ?? (partnersFailed ? batches.compactMap(\.partnersError).first : nil)
        loaded = true
        lastLoad = .now
        await loadBookingExtras()
    }

    private func isHost(_ info: GVBookingInfo) -> Bool {
        guard let hostId = info.host?.id, !hostId.isEmpty, let myUserId else { return false }
        return hostId.caseInsensitiveCompare(myUserId) == .orderedSame
    }

    /// Termin-Karte, nächster eigener Termin und (für Admins) Kennzahlen. Fehler und 404 blenden die Karten nur aus.
    /// Nach jedem await: Anmeldung und Community müssen noch dieselben sein, sonst wird das Ergebnis verworfen.
    private func loadBookingExtras() async {
        let id = community.communityId
        let session0 = community.sessionGeneration
        let admin = community.isOwnerOrAdmin
        let info = try? await session.withAccess { token in
            try await session.api.goVitalBookingInfo(communityId: id, token: token)
        }
        guard session0 == community.sessionGeneration, id == community.communityId else { return }
        bookingInfo = info ?? nil
        if let current = bookingInfo, current.isBookable, !isHost(current) {
            let mine = try? await session.withAccess { token in
                try await session.api.goVitalMyBookings(upcoming: true, token: token)
            }
            guard session0 == community.sessionGeneration, id == community.communityId else { return }
            nextBooking = (mine ?? nil)?
                .filter { $0.isOpen && ($0.communityId.isEmpty || $0.communityId.caseInsensitiveCompare(id) == .orderedSame) }
                .filter { ($0.endDate ?? .distantFuture) > .now }
                .min { ($0.startDate ?? .distantFuture) < ($1.startDate ?? .distantFuture) }
        } else {
            nextBooking = nil
        }
        if admin {
            let insights = try? await session.withAccess { token in
                try await session.api.goVitalInsights(communityId: id, days: 7, token: token)
            }
            guard session0 == community.sessionGeneration, id == community.communityId else { return }
            adminInsights = insights ?? nil
        } else {
            adminInsights = nil
        }
    }

    /// Hervorgehoben vor freigegeben; die aktive Community zuerst.
    private func choosePartner(from batches: [Batch]) -> HomePartner? {
        let ordered = batches.sorted { isActive($0.source.id) && !isActive($1.source.id) }
        var candidates: [HomePartner] = []
        for batch in ordered {
            candidates += (batch.partners ?? []).map { HomePartner(partner: $0, source: batch.source) }
        }
        let approved = candidates.filter(\.partner.isApproved)
        return approved.first { $0.partner.featured } ?? approved.first ?? candidates.first
    }

    /// Nur die Events der betroffenen Communitys neu laden (nach GVEventSignals). ids klein geschrieben.
    private func loadEvents(of ids: Set<String>) async {
        eventsGeneration += 1
        let current = eventsGeneration
        let session0 = community.sessionGeneration
        let targets = sources.filter { ids.contains($0.id.lowercased()) }
        guard !targets.isEmpty else { return }
        let api = session
        let results = await Self.runLimited(targets, limit: Self.parallelCommunities) { source in
            (source, await Self.fetchEvents(communityId: source.id, session: api))
        }
        guard current == eventsGeneration, session0 == community.sessionGeneration else { return }
        var updated = events.filter { !ids.contains($0.source.id.lowercased()) }
        for (source, result) in results {
            switch result {
            case .success(let list):
                updated += list.filter { !$0.cancelled }.map { HomeEvent(event: $0, source: source) }
            case .failure(let error):
                if error is CancellationError { return }
                // Gescheitert: die bisherigen Events dieser Community bleiben stehen.
                updated += events.filter { $0.source.id == source.id }
                errorText = AppError.displayText(for: error)
            }
        }
        events = updated
    }

    // MARK: Laden je Community

    /// Führt body für alle Eingaben aus, höchstens limit gleichzeitig. Bricht die Ansicht ab, enden auch die Aufgaben.
    private static func runLimited<Input, Output>(_ inputs: [Input], limit: Int,
                                                  _ body: @escaping (Input) async -> Output) async -> [Output] {
        await withTaskGroup(of: Output.self) { group in
            var iterator = inputs.makeIterator()
            for _ in 0..<max(limit, 1) {
                guard let next = iterator.next() else { break }
                group.addTask { await body(next) }
            }
            var results: [Output] = []
            while let result = await group.next() {
                results.append(result)
                if let next = iterator.next() {
                    group.addTask { await body(next) }
                }
            }
            return results
        }
    }

    private static func fetchEvents(communityId: String, session: SessionStore) async -> Result<[CommunityEvent], Error> {
        do {
            let list = try await session.withAccess { token in
                try await session.api.communityEvents(communityId: communityId, past: false, token: token)
            }
            return .success(list)
        } catch {
            return .failure(error)
        }
    }

    /// Events, Beiträge (erste Kanäle, je fünf) und Partner einer Community.
    private static func fetch(_ job: Job, session: SessionStore) async -> Batch {
        var batch = Batch(source: job.source)
        switch await fetchEvents(communityId: job.source.id, session: session) {
        case .success(let list):
            batch.events = list
        case .failure(let error):
            if !(error is CancellationError) { batch.eventsError = AppError.displayText(for: error) }
        }
        for channel in job.channels {
            if Task.isCancelled { break }
            if let list = try? await session.withAccess({ token in
                try await session.api.channelPosts(channelId: channel.id, token: token)
            }) {
                batch.posts += list.prefix(postsPerChannel).map {
                    HomePost(post: $0, channelId: channel.id, channelName: channel.name, source: job.source)
                }
            }
        }
        do {
            let list = try await session.withAccess { token in
                try await session.api.goVitalPartners(communityId: job.source.id, token: token)
            }
            batch.partners = list.partners
        } catch is CancellationError {
        } catch {
            batch.partnersError = AppError.displayText(for: error)
        }
        return batch
    }
}

/// Label oben auf einer Karte im Start-Tab: kleines Logo (sonst Farbpunkt), Name der Community und Unterbereich,
/// z. B. „Finance · #Business“. Antippen öffnet die Community-Seite im Tab „Bereiche“.
struct GVHomeCommunityTag: View {
    let name: String
    let logo: String?
    let color: String?
    let area: String?
    let action: () -> Void

    private var tint: Color { color.flatMap { Color(gvHex: $0) } ?? GVStyle.mint }

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if logo != nil {
                    GVCommunityLogo(name: name, logo: logo, size: 18)
                        .overlay(RoundedRectangle(cornerRadius: 18 * 0.28, style: .continuous)
                            .strokeBorder(color == nil ? Color.clear : tint.opacity(0.8), lineWidth: 1))
                } else {
                    Circle()
                        .fill(tint)
                        .frame(width: 8, height: 8)
                }
                Text(name)
                    .font(GVStyle.font(12, .bold, relativeTo: .caption))
                    .foregroundStyle(tint)
                    .lineLimit(1)
                if let area {
                    Text("· \(area)")
                        .font(GVStyle.font(12, .medium, relativeTo: .caption))
                        .foregroundStyle(GVStyle.muted)
                        .lineLimit(1)
                }
            }
            .padding(.vertical, 4)
            .padding(.trailing, 6)
            .frame(minHeight: 28)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(area.map { "\(name), \($0). Community öffnen" } ?? "\(name). Community öffnen")
    }
}

// MARK: - Karten

/// Großes Event mit Countdown, Ort und Teilnehmern.
private struct NextEventCard: View {
    let event: CommunityEvent
    let tag: GVHomeCommunityTag

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            tag
            if GVCover.url(event.coverUrl) != nil {
                GVCoverImage(urlString: event.coverUrl, height: 120)
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            HStack {
                GVBadge(text: event.me.ticket != nil ? "Ticket vorhanden" : (event.me.rsvp == "going" ? "Zugesagt" : "Bald"),
                        color: GVStyle.mint)
                if let kind = GVEventKind(serverValue: event.kind) {
                    GVKindBadge(kind: kind)
                }
                Spacer()
                Text(EventFormat.when(event.start))
                    .font(GVStyle.font(13, .medium))
                    .foregroundStyle(GVStyle.muted)
            }
            Text(event.title)
                .font(GVStyle.font(22, .bold, relativeTo: .title2))
                .foregroundStyle(GVStyle.text)
                .multilineTextAlignment(.leading)

            if let start = event.start {
                CountdownRow(target: start, end: GoVitalHomeView.effectiveEnd(of: event))
            }

            HStack(spacing: 16) {
                Label(event.location.isOnline ? "Online" : (event.location.address ?? "Ort folgt"),
                      systemImage: event.location.isOnline ? "video.fill" : "mappin.and.ellipse")
                    .lineLimit(1)
                Spacer(minLength: 4)
                Label("\(event.attending)", systemImage: "person.2.fill")
                    .accessibilityLabel("\(event.attending) Teilnehmende")
            }
            .font(GVStyle.font(13, .medium))
            .foregroundStyle(GVStyle.muted)
        }
        .gvGlassCard(cornerRadius: 26, padding: 18)
        .overlay(alignment: .topTrailing) {
            Circle()
                .fill(GVStyle.mintDeep.opacity(0.25))
                .frame(width: 140, height: 140)
                .blur(radius: 50)
                .offset(x: 30, y: -40)
                .allowsHitTesting(false)
        }
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
}

/// Tage, Stunden, Minuten, Sekunden bis zum Start. Läuft jede Sekunde neu.
/// Nach dem Start „Läuft gerade“, nach dem Ende „Beendet“ (bis die Karte beim nächsten Takt verschwindet).
private struct CountdownRow: View {
    let target: Date
    let end: Date?

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let remaining = max(0, Int(target.timeIntervalSince(context.date)))
            if remaining == 0, let end, context.date > end {
                Text("Beendet")
                    .font(GVStyle.font(15, .bold))
                    .foregroundStyle(GVStyle.muted)
            } else if remaining == 0 {
                Text("Läuft gerade")
                    .font(GVStyle.font(15, .bold))
                    .foregroundStyle(GVStyle.mint)
            } else {
                let days = remaining / 86_400
                let hours = (remaining % 86_400) / 3_600
                let minutes = (remaining % 3_600) / 60
                let seconds = remaining % 60
                HStack(spacing: 8) {
                    unit(days, "Tage")
                    unit(hours, "Std")
                    unit(minutes, "Min")
                    unit(seconds, "Sek")
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Beginnt in \(days) Tagen, \(hours) Stunden und \(minutes) Minuten")
            }
        }
    }

    private func unit(_ value: Int, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(String(format: "%02d", value))
                .font(GVStyle.font(24, .bold, relativeTo: .title2))
                .monospacedDigit()
                .foregroundStyle(GVStyle.mintGradient)
            Text(label)
                .font(GVStyle.font(11, .medium, relativeTo: .caption2))
                .foregroundStyle(GVStyle.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

private struct PostTeaser: View {
    let item: GoVitalHomeView.HomePost
    let tag: GVHomeCommunityTag

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            tag
            teaser
        }
        .gvGlassCard(cornerRadius: 18, padding: 14)
    }

    private var teaser: some View {
        HStack(alignment: .top, spacing: 12) {
            AvatarView(name: item.post.author, avatar: nil, size: 38)
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(item.post.author ?? "Mitglied")
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                    Spacer(minLength: 0)
                    if let date = item.date {
                        Text(date, style: .relative)
                            .font(GVStyle.font(12))
                            .foregroundStyle(GVStyle.muted)
                            .lineLimit(1)
                    }
                }
                Text(item.post.body.isEmpty ? (item.post.poll != nil ? "Umfrage" : "Anhang") : item.post.body)
                    .font(GVStyle.font(14))
                    .foregroundStyle(GVStyle.text.opacity(0.85))
                    .lineLimit(3)
                    .multilineTextAlignment(.leading)
            }
        }
    }
}
