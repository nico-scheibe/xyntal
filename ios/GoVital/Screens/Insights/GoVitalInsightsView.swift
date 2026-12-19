import Charts
import SwiftUI

/// Admin-Übersicht: Kennzahlen für 7, 30 oder 90 Tage, Wachstum als Diagramm, Top-Beiträge, Top-Bereiche
/// und offene Aufgaben mit Sprung in die vorhandenen Ansichten.
struct GoVitalInsightsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    @State private var days = 30
    @State private var insights: GVInsights?
    @State private var loaded = false
    @State private var missingRoute = false
    @State private var errorText: String?
    @State private var task: GVInsightsTask?
    @State private var loadGeneration = 0
    @State private var route: GVInsightsRoute?
    /// Kennt der Server die Detaillisten? nil: noch nicht geprüft (einmal je Community, members mit limit=1).
    @State private var listsAvailable: Bool?
    @State private var listsCheckedFor: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Picker("Zeitraum", selection: $days) {
                    Text("7 Tage").tag(7)
                    Text("30 Tage").tag(30)
                    Text("90 Tage").tag(90)
                }
                .pickerStyle(.segmented)

                if let errorText { GVErrorCard(text: errorText) }

                if missingRoute {
                    GVEmptyState(text: "Die Übersicht ist bald verfügbar.", symbol: "chart.xyaxis.line")
                } else if let insights {
                    GVInsightsContent(insights: insights, listsAvailable: listsAvailable == true,
                                      onOpenTask: { task = $0 },
                                      onOpenList: { route = $0 })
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
        .navigationTitle("Übersicht")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: days) { await load() }
        .navigationDestination(item: $task) { task in
            switch task {
            case .joinRequests:
                JoinRequestsView(communityId: community.communityId) {
                    Task { await community.load(session: session) }
                }
                .gvScreenBackground()
            case .reports:
                CommunityReportsView(communityId: community.communityId)
                    .gvScreenBackground()
            case .partners:
                GoVitalPartnersView()
            }
        }
        .navigationDestination(item: $route) { route in
            switch route {
            case .members(let filter):
                GVInsightsMembersView(communityId: community.communityId, days: $days,
                                      counts: insights?.members, filter: filter)
            case .posts:
                GVInsightsPostsView(communityId: community.communityId, days: $days)
            case .comments:
                GVInsightsCommentsView(communityId: community.communityId, days: $days)
            case .events:
                GVInsightsEventsView(communityId: community.communityId, days: $days)
            case .bookings:
                GVInsightsBookingsView(communityId: community.communityId)
            case .post(let target):
                GVInsightsPostView(target: target)
            }
        }
    }

    /// Einmal je Community prüfen, ob die Detaillisten da sind. 404 (älterer Server) → Kacheln bleiben ohne Chevron.
    private func checkLists() async {
        guard GoVitalFeatures.insightsDrilldown else { return }
        let id = community.communityId
        guard listsCheckedFor != id else { return }
        do {
            let available = try await session.withAccess { token in
                try await session.api.goVitalInsightsListsAvailable(communityId: id, token: token)
            }
            guard id == community.communityId else { return }
            listsAvailable = available
            listsCheckedFor = id
        } catch {
            return
        }
    }

    private func load() async {
        loadGeneration += 1
        let current = loadGeneration
        let range = days
        let id = community.communityId
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalInsights(communityId: id, days: range, token: token)
            }
            guard current == loadGeneration else { return }
            missingRoute = result == nil
            insights = result
            errorText = nil
            loaded = true
            if result != nil { await checkLists() }
        } catch is CancellationError {
            return
        } catch {
            guard current == loadGeneration else { return }
            errorText = AppError.displayText(for: error)
            loaded = true
        }
    }
}

enum GVInsightsTask: Hashable, Identifiable {
    case joinRequests, reports, partners
    var id: Self { self }
}

/// Inhalt der Übersicht ohne Laden (auch für die Vorschau).
struct GVInsightsContent: View {
    let insights: GVInsights
    /// true: Der Server kennt die Detaillisten, die Kacheln sind antippbar.
    var listsAvailable = false
    let onOpenTask: (GVInsightsTask) -> Void
    var onOpenList: (GVInsightsRoute) -> Void = { _ in }

    @Environment(\.dynamicTypeSize) private var typeSize

    private var columns: [GridItem] {
        Array(repeating: GridItem(.flexible(), spacing: 12), count: typeSize.isAccessibilitySize ? 1 : 2)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            tasksSection
            tiles
            growthChart
            postsChart
            topPostsSection
            topAreasSection
        }
    }

    // MARK: Offene Aufgaben

    private var tasksSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            GVSectionTitle(title: "Offene Aufgaben")
            if insights.openTasks == 0 {
                GVEmptyState(text: "Alles erledigt.", symbol: "checkmark.seal.fill",
                             detail: "Keine offenen Anfragen, Meldungen oder Partner-Vorschläge.")
            } else {
                VStack(spacing: 0) {
                    taskRow("Beitrittsanfragen", symbol: "person.badge.plus", count: insights.joinRequestsOpen, task: .joinRequests)
                    Divider().overlay(GVStyle.hairline)
                    taskRow("Meldungen", symbol: "flag.fill", count: insights.reportsOpen, task: .reports)
                    Divider().overlay(GVStyle.hairline)
                    taskRow("Partner-Freigaben", symbol: "checkmark.seal.fill", count: insights.partnersPending, task: .partners)
                }
                .gvGlassCard(cornerRadius: 20, padding: 6)
            }
        }
    }

    private func taskRow(_ title: String, symbol: String, count: Int, task: GVInsightsTask) -> some View {
        Button { onOpenTask(task) } label: {
            HStack(spacing: 14) {
                Image(systemName: symbol)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(GVStyle.gold)
                    .frame(width: 34, height: 34)
                    .background(GVStyle.gold.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .accessibilityHidden(true)
                Text(title)
                    .font(GVStyle.font(16, .medium))
                    .foregroundStyle(GVStyle.text)
                Spacer()
                Text("\(count)")
                    .font(GVStyle.font(13, .bold, relativeTo: .caption))
                    .foregroundStyle(count > 0 ? GVStyle.onAccent : GVStyle.muted)
                    .padding(.horizontal, 8)
                    .frame(minHeight: 22)
                    .background(count > 0 ? GVStyle.gold : Color.white.opacity(0.08), in: Capsule())
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(GVStyle.muted)
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 9)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(title): \(count) offen")
    }

    // MARK: Kacheln

    private var tiles: some View {
        VStack(alignment: .leading, spacing: 10) {
            GVSectionTitle(title: "Letzte \(insights.days) Tage")
            LazyVGrid(columns: columns, spacing: 12) {
                tile(.members(.all), listsAvailable) {
                    GVStatTile(title: "Mitglieder", value: "\(insights.members.total)",
                               detail: insights.members.new > 0 ? "+\(insights.members.new) neu" : "keine neuen",
                               symbol: "person.3.fill", highlight: insights.members.new > 0, tappable: listsAvailable)
                }
                tile(.members(.active), listsAvailable) {
                    GVStatTile(title: "Aktiv", value: "\(insights.members.active)",
                               detail: activeShare, symbol: "bolt.heart.fill", tappable: listsAvailable)
                }
                tile(.posts, listsAvailable) {
                    GVStatTile(title: "Beiträge", value: "\(insights.postCount)", detail: nil, symbol: "text.bubble.fill",
                               tappable: listsAvailable)
                }
                tile(.comments, listsAvailable) {
                    GVStatTile(title: "Kommentare", value: "\(insights.commentCount)", detail: nil,
                               symbol: "bubble.left.and.bubble.right.fill", tappable: listsAvailable)
                }
                tile(.events, listsAvailable) {
                    GVStatTile(title: "Event-Anmeldungen", value: "\(insights.eventRegistrations)",
                               detail: insights.eventsUpcoming == 1 ? "1 Event geplant" : "\(insights.eventsUpcoming) Events geplant",
                               symbol: "calendar", tappable: listsAvailable)
                }
                if let bookings = insights.bookings {
                    // Termine nutzen die bestehende Buchungsliste, nicht die neuen Routen.
                    tile(.bookings, GoVitalFeatures.insightsDrilldown) {
                        GVStatTile(title: "Termine", value: "\(bookings.total)",
                                   detail: bookingDetail(bookings), symbol: "calendar.badge.clock",
                                   tappable: GoVitalFeatures.insightsDrilldown)
                    }
                }
                if let tickets = insights.tickets, tickets.revenueCents > 0 || tickets.sold > 0 {
                    tile(.events, listsAvailable) {
                        GVStatTile(title: "Ticket-Umsatz", value: GVBookingFormat.price(tickets.revenueCents, currency: tickets.currency),
                                   detail: tickets.sold == 1 ? "1 Ticket" : "\(tickets.sold) Tickets", symbol: "ticket.fill",
                                   tappable: listsAvailable)
                    }
                }
            }
        }
    }

    /// Antippbare Kachel als Knopf, sonst nur die Kachel.
    @ViewBuilder
    private func tile<Tile: View>(_ route: GVInsightsRoute, _ enabled: Bool, @ViewBuilder _ content: () -> Tile) -> some View {
        if enabled {
            Button { onOpenList(route) } label: { content() }
                .buttonStyle(.plain)
        } else {
            content()
        }
    }

    private var activeShare: String? {
        guard insights.members.total > 0 else { return nil }
        let share = Double(insights.members.active) / Double(insights.members.total)
        return share.formatted(.percent.precision(.fractionLength(0)).locale(GVBookingFormat.locale)) + " der Mitglieder"
    }

    private func bookingDetail(_ bookings: GVInsights.Bookings) -> String {
        var parts: [String] = []
        if let utilization = bookings.utilization {
            parts.append(utilization.formatted(.percent.precision(.fractionLength(0)).locale(GVBookingFormat.locale)) + " ausgelastet")
        }
        if bookings.pending > 0 { parts.append("\(bookings.pending) offen") }
        return parts.isEmpty ? "\(bookings.confirmed) bestätigt" : parts.joined(separator: " · ")
    }

    // MARK: Diagramme

    private var growthPoints: [(date: Date, point: GVInsights.GrowthPoint)] {
        insights.growth.compactMap { point in point.day.map { ($0, point) } }
    }

    @ViewBuilder
    private var growthChart: some View {
        VStack(alignment: .leading, spacing: 10) {
            GVSectionTitle(title: "Wachstum")
            if growthPoints.count < 2 {
                GVEmptyState(text: "Noch zu wenig Daten für ein Diagramm.", symbol: "chart.xyaxis.line")
            } else {
                let values = growthPoints.map(\.point.members)
                let low = values.min() ?? 0
                let high = values.max() ?? 0
                let pad = max(1, (high - low) / 5)
                Chart(growthPoints, id: \.point.date) { item in
                    AreaMark(x: .value("Tag", item.date, unit: .day),
                             yStart: .value("Basis", max(0, low - pad)),
                             yEnd: .value("Mitglieder", item.point.members))
                        .foregroundStyle(LinearGradient(colors: [GVStyle.accent.opacity(0.35), GVStyle.accent.opacity(0.02)],
                                                        startPoint: .top, endPoint: .bottom))
                        .interpolationMethod(.monotone)
                    LineMark(x: .value("Tag", item.date, unit: .day), y: .value("Mitglieder", item.point.members))
                        .foregroundStyle(GVStyle.accent)
                        .lineStyle(StrokeStyle(lineWidth: 2.5, lineCap: .round))
                        .interpolationMethod(.monotone)
                }
                .chartYScale(domain: max(0, low - pad)...(high + pad))
                .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { _ in
                    AxisGridLine().foregroundStyle(GVStyle.hairline)
                    AxisValueLabel(format: .dateTime.day().month(.abbreviated).locale(GVBookingFormat.locale))
                        .foregroundStyle(GVStyle.muted)
                } }
                .chartYAxis { AxisMarks(position: .leading) { _ in
                    AxisGridLine().foregroundStyle(GVStyle.hairline)
                    AxisValueLabel().foregroundStyle(GVStyle.muted)
                } }
                .frame(height: 190)
                .gvGlassCard(cornerRadius: 20)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Mitglieder von \(values.first ?? 0) auf \(values.last ?? 0)")
            }
        }
    }

    @ViewBuilder
    private var postsChart: some View {
        if growthPoints.count >= 2 {
            VStack(alignment: .leading, spacing: 10) {
                GVSectionTitle(title: "Neue Beiträge pro Tag")
                Chart(growthPoints, id: \.point.date) { item in
                    BarMark(x: .value("Tag", item.date, unit: .day), y: .value("Beiträge", item.point.posts))
                        .foregroundStyle(GVStyle.accentGradient)
                        .cornerRadius(3)
                }
                .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { _ in
                    AxisValueLabel(format: .dateTime.day().month(.abbreviated).locale(GVBookingFormat.locale))
                        .foregroundStyle(GVStyle.muted)
                } }
                .chartYAxis { AxisMarks(position: .leading) { _ in
                    AxisGridLine().foregroundStyle(GVStyle.hairline)
                    AxisValueLabel().foregroundStyle(GVStyle.muted)
                } }
                .frame(height: 150)
                .gvGlassCard(cornerRadius: 20)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(growthPoints.reduce(0) { $0 + $1.point.posts }) neue Beiträge im Zeitraum")
            }
        }
    }

    // MARK: Top-Listen

    private var topPostsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            GVSectionTitle(title: "Top-Beiträge")
            if insights.topPosts.isEmpty {
                GVEmptyState(text: "In diesem Zeitraum gab es noch keine Beiträge.", symbol: "text.bubble")
            } else {
                VStack(spacing: 10) {
                    ForEach(Array(insights.topPosts.enumerated()), id: \.element.id) { index, post in
                        topPostCard(index: index, post: post)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func topPostCard(index: Int, post: GVInsights.TopPost) -> some View {
        let card = topPostRow(index: index, post: post)
        if listsAvailable {
            Button {
                onOpenList(.post(GVInsightsPostTarget(topPost: post, communityId: post.communityId, days: insights.days)))
            } label: { card }
                .buttonStyle(.plain)
                .accessibilityHint("Öffnet den Beitrag")
        } else {
            card
        }
    }

    private func topPostRow(index: Int, post: GVInsights.TopPost) -> some View {
                        HStack(alignment: .top, spacing: 12) {
                            Text("\(index + 1)")
                                .font(GVStyle.font(15, .bold))
                                .foregroundStyle(GVStyle.accent)
                                .frame(width: 22)
                            VStack(alignment: .leading, spacing: 5) {
                                Text(post.areaName.isEmpty ? post.authorName : "\(post.authorName) · #\(post.areaName)")
                                    .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                                    .foregroundStyle(GVStyle.muted)
                                    .lineLimit(1)
                                Text(post.excerpt.isEmpty ? "Beitrag ohne Text" : post.excerpt)
                                    .font(GVStyle.font(14))
                                    .foregroundStyle(GVStyle.text)
                                    .lineLimit(3)
                                HStack(spacing: 14) {
                                    Label("\(post.reactions)", systemImage: "heart.fill")
                                        .accessibilityLabel("\(post.reactions) Reaktionen")
                                    Label("\(post.comments)", systemImage: "bubble.left.fill")
                                        .accessibilityLabel("\(post.comments) Kommentare")
                                }
                                .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                                .foregroundStyle(GVStyle.muted)
                            }
                            Spacer(minLength: 0)
                            if listsAvailable {
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundStyle(GVStyle.muted)
                                    .accessibilityHidden(true)
                            }
                        }
                        .gvGlassCard(cornerRadius: 18, padding: 14)
                        .contentShape(Rectangle())
                        .accessibilityElement(children: .combine)
    }

    private var topAreasSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            GVSectionTitle(title: "Aktivste Bereiche")
            if insights.topAreas.isEmpty {
                GVEmptyState(text: "Noch keine Aktivität in den Bereichen.", symbol: "square.grid.2x2")
            } else {
                let top = max(insights.topAreas.map(\.posts).max() ?? 1, 1)
                VStack(spacing: 12) {
                    ForEach(insights.topAreas) { area in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text("#\(area.name)")
                                    .font(GVStyle.font(15, .semibold))
                                    .foregroundStyle(GVStyle.text)
                                    .lineLimit(1)
                                Spacer()
                                Text(area.posts == 1 ? "1 Beitrag" : "\(area.posts) Beiträge")
                                    .font(GVStyle.font(13, .medium))
                                    .foregroundStyle(GVStyle.muted)
                            }
                            GeometryReader { proxy in
                                Capsule().fill(Color.white.opacity(0.06))
                                    .overlay(alignment: .leading) {
                                        Capsule().fill(GVStyle.accentGradient)
                                            .frame(width: max(6, proxy.size.width * CGFloat(area.posts) / CGFloat(top)))
                                    }
                            }
                            .frame(height: 6)
                            .accessibilityHidden(true)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .gvGlassCard(cornerRadius: 20)
            }
        }
    }
}

/// Kennzahl-Kachel: Symbol, großer Wert, Titel und optional eine Zusatzzeile.
struct GVStatTile: View {
    let title: String
    let value: String
    let detail: String?
    let symbol: String
    var highlight = false
    /// Antippbar: kleiner Chevron rechts oben und Hinweis für VoiceOver.
    var tappable = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Image(systemName: symbol)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(GVStyle.accent)
                    .accessibilityHidden(true)
                Spacer(minLength: 0)
                if tappable {
                    Image(systemName: "chevron.right")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(GVStyle.muted)
                        .accessibilityHidden(true)
                }
            }
            Text(value)
                .font(GVStyle.font(26, .bold, relativeTo: .title))
                .monospacedDigit()
                .foregroundStyle(GVStyle.text)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text(title)
                .font(GVStyle.font(13, .semibold, relativeTo: .footnote))
                .foregroundStyle(GVStyle.muted)
            if let detail {
                Text(detail)
                    .font(GVStyle.font(12, .medium, relativeTo: .caption))
                    .foregroundStyle(highlight ? GVStyle.leaf : GVStyle.muted)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 112, alignment: .topLeading)
        .gvGlassCard(cornerRadius: 18, padding: 14)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityHint(tappable ? "Öffnet die Liste" : "")
    }
}

/// Kleine Kennzahlen-Karte für Admins auf dem Start-Tab, mit Link zur Übersicht.
struct GVInsightsHomeCard: View {
    let insights: GVInsights

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Deine Community diese Woche", systemImage: "chart.line.uptrend.xyaxis")
                    .font(GVStyle.font(14, .semibold))
                    .foregroundStyle(GVStyle.gold)
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(GVStyle.muted)
                    .accessibilityHidden(true)
            }
            HStack(spacing: 10) {
                metric("\(insights.members.total)", "Mitglieder", insights.members.new > 0 ? "+\(insights.members.new)" : nil)
                metric("\(insights.members.active)", "aktiv", nil)
                metric("\(insights.postCount)", "Beiträge", nil)
            }
            if insights.openTasks > 0 {
                Text(insights.openTasks == 1 ? "1 offene Aufgabe wartet auf dich" : "\(insights.openTasks) offene Aufgaben warten auf dich")
                    .font(GVStyle.font(13, .semibold))
                    .foregroundStyle(GVStyle.accentLight)
            }
        }
        .gvGlassCard(cornerRadius: 22)
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(GVStyle.gold.opacity(0.25), lineWidth: 1))
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityHint("Öffnet die Übersicht")
    }

    private func metric(_ value: String, _ label: String, _ delta: String?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(value)
                    .font(GVStyle.font(22, .bold, relativeTo: .title2))
                    .monospacedDigit()
                    .foregroundStyle(GVStyle.text)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                if let delta {
                    Text(delta)
                        .font(GVStyle.font(12, .bold, relativeTo: .caption))
                        .foregroundStyle(GVStyle.leaf)
                }
            }
            Text(label)
                .font(GVStyle.font(12, .medium, relativeTo: .caption))
                .foregroundStyle(GVStyle.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Vorschau

enum GVInsightsPreviewData {
    static var sample: GVInsights {
        let calendar = GVBookingFormat.calendar()
        let growth: [GVInsights.GrowthPoint] = (0..<30).compactMap { offset in
            guard let date = calendar.date(byAdding: .day, value: offset - 29, to: .now) else { return nil }
            return GVInsights.GrowthPoint(date: GVBookingFormat.dayString(date), members: 180 + offset * 2 + (offset % 4),
                                          newMembers: 2 + offset % 3, posts: (offset * 7) % 9 + 1)
        }
        return GVInsights(days: 30, members: .init(total: 241, new: 58, active: 97),
                          joinRequestsOpen: 3, reportsOpen: 1, partnersPending: 0, postCount: 146, commentCount: 412,
                          topPosts: [
                            .init(id: "p1", areaName: "Training", authorName: "Lena", excerpt: "Mein Plan für die nächsten 12 Wochen – Feedback willkommen!", reactions: 42, comments: 18),
                            .init(id: "p2", areaName: "Ernährung", authorName: "Tim", excerpt: "Meal-Prep für die Woche in 90 Minuten. So mache ich es.", reactions: 31, comments: 9)
                          ],
                          topAreas: [.init(id: "a1", name: "Training", posts: 58), .init(id: "a2", name: "Ernährung", posts: 41),
                                     .init(id: "a3", name: "Mindset", posts: 22)],
                          eventsUpcoming: 2, eventRegistrations: 64,
                          tickets: .init(revenueCents: 128_000, currency: "EUR", sold: 32),
                          bookings: .init(total: 18, confirmed: 14, pending: 3, cancelled: 1, utilization: 0.62),
                          growth: growth)
    }
}

#Preview("Übersicht") {
    NavigationStack {
        ScrollView {
            GVInsightsContent(insights: GVInsightsPreviewData.sample) { _ in }
                .padding(18)
        }
        .background(GVBackground())
        .navigationTitle("Übersicht")
        .navigationBarTitleDisplayMode(.inline)
    }
    .preferredColorScheme(.dark)
}

#Preview("Start – Kennzahlen") {
    GVInsightsHomeCard(insights: GVInsightsPreviewData.sample)
        .padding(18)
        .background(GVBackground())
        .preferredColorScheme(.dark)
}

extension GoVitalCommunityStore {
    /// owner oder admin. Nur für Übersicht, Termine verwalten und die Kennzahlen-Karte; der Server prüft selbst.
    /// Die bestehende isAdmin-Logik (nur owner) bleibt unverändert.
    var isOwnerOrAdmin: Bool { role == "owner" || role == "admin" }
}
