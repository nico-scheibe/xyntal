import SwiftUI

// MARK: - Gemeinsam

/// Ziele aus der Übersicht. Die Listen teilen den Zeitraum mit der Übersicht.
enum GVInsightsRoute: Hashable, Identifiable {
    case members(GVInsightsMemberFilter)
    case posts
    case comments
    case events
    case bookings
    case post(GVInsightsPostTarget)

    var id: Self { self }
}

/// Person, deren Detail geöffnet werden soll.
struct GVInsightsMemberRef: Hashable, Identifiable {
    let userId: String
    let name: String
    var id: String { userId }
}

/// Element mit Community-Bezug: Gibt es mehrere Communitys in der Liste, nennt jede Zeile ihre.
protocol GVInsightsScoped {
    var scopeCommunityId: String { get }
}

extension GVInsightsMember: GVInsightsScoped { var scopeCommunityId: String { communityId } }
extension GVInsightsPostItem: GVInsightsScoped { var scopeCommunityId: String { communityId } }
extension GVInsightsCommentItem: GVInsightsScoped { var scopeCommunityId: String { communityId } }
extension GVInsightsEventItem: GVInsightsScoped { var scopeCommunityId: String { communityId } }
extension GVInsightsAttendee: GVInsightsScoped { var scopeCommunityId: String { "" } }

/// Zeitangaben der Listen: relativ („vor 2 Std.“, „gestern“), ab 7 Tagen als Datum („12. Dez.“).
enum GVInsightsFormat {
    static let locale = GVBookingFormat.locale

    /// datePrefix steht nur vor dem Datum (z. B. „am “ in „aktiv am 12. Dez.“).
    static func relative(_ date: Date?, datePrefix: String = "") -> String {
        guard let date else { return "" }
        let age = Date.now.timeIntervalSince(date)
        if abs(age) >= 7 * 86_400 { return datePrefix + dayMonth(date, short: true) }
        if abs(age) < 60 { return "gerade eben" }
        let formatter = RelativeDateTimeFormatter()
        formatter.locale = locale
        formatter.unitsStyle = .short
        formatter.dateTimeStyle = .named
        return formatter.localizedString(for: date, relativeTo: .now)
    }

    /// „12. Dez.“ bzw. „3. März“; aus einem anderen Jahr mit Jahreszahl.
    static func dayMonth(_ date: Date, short: Bool = false) -> String {
        let sameYear = Calendar.current.isDate(date, equalTo: .now, toGranularity: .year)
        var style = Date.FormatStyle.dateTime.day().month(short ? .abbreviated : .wide).locale(locale)
        if !sameYear { style = style.year() }
        return date.formatted(style)
    }

    static func dayMonthYear(_ date: Date) -> String {
        date.formatted(.dateTime.day().month(.wide).year().locale(locale))
    }

    /// „Do., 18:00“.
    static func weekdayTime(_ date: Date) -> String {
        date.formatted(.dateTime.weekday(.abbreviated).hour().minute().locale(locale))
    }
}

/// Zeitraum 7/30/90 Tage, an die Übersicht gebunden.
struct GVInsightsRangePicker: View {
    @Binding var days: Int

    var body: some View {
        Picker("Zeitraum", selection: $days) {
            Text("7 Tage").tag(7)
            Text("30 Tage").tag(30)
            Text("90 Tage").tag(90)
        }
        .pickerStyle(.segmented)
    }
}

/// Liste mit Erstladen, Endlos-Scrollen, Pull-to-refresh und den Fehlerzuständen der Vorgabe.
/// reloadKey: Ändert er sich (Zeitraum, Filter, Suche, Sortierung), lädt die Liste von vorn.
struct GVInsightsPagedList<Item: Decodable & Identifiable & GVInsightsScoped, Header: View, Row: View>: View where Item.ID == String {
    let reloadKey: String
    let emptyText: String
    var emptySymbol = "tray"
    /// Ordnet die geladenen Einträge für die Anzeige (z. B. kommende Events zuerst).
    var arrange: (([Item]) -> [Item])?
    /// Abschnittstitel je Eintrag; ein neuer Titel beginnt einen Abschnitt. Bekommt alle angezeigten Einträge mit.
    var sectionTitle: ((Item, [Item]) -> String?)?
    let fetch: (String?) async throws -> GVInsightsPage<Item>
    @ViewBuilder let header: () -> Header
    /// Eintrag und ob die Liste mehrere Communitys enthält.
    @ViewBuilder let row: (Item, Bool) -> Row

    private enum Phase { case loading, loaded, failed, forbidden }

    @State private var items: [Item] = []
    @State private var nextCursor: String?
    @State private var phase: Phase = .loading
    @State private var refreshError: String?
    @State private var moreFailed = false
    @State private var loadingMore = false
    @State private var generation = 0
    /// Schlüssel des letzten erfolgreichen Ladens. Zurück aus einem Detail lädt dann nicht neu.
    @State private var loadedKey: String?

    var body: some View {
        let shown = arrange?(items) ?? items
        let multi = Set(items.map(\.scopeCommunityId).filter { !$0.isEmpty }).count > 1
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                header()
                if let refreshError, !items.isEmpty { GVErrorCard(text: refreshError) }
                switch phase {
                case .loading:
                    ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity).padding(.top, 40)
                case .forbidden:
                    GVEmptyState(text: "Du hast keinen Zugriff mehr auf diese Übersicht.", symbol: "lock.fill")
                case .failed:
                    VStack(spacing: 12) {
                        GVErrorCard(text: "Die Liste konnte nicht geladen werden. Zieh nach unten oder tippe auf „Erneut versuchen“.")
                        Button("Erneut versuchen") { Task { await reload(clearing: true) } }
                            .buttonStyle(GVGlassButtonStyle())
                    }
                case .loaded:
                    if shown.isEmpty {
                        GVEmptyState(text: emptyText, symbol: emptySymbol)
                    } else {
                        LazyVStack(alignment: .leading, spacing: 10) {
                            ForEach(Array(shown.enumerated()), id: \.element.id) { index, item in
                                if let sectionTitle, let title = sectionTitle(item, shown),
                                   index == 0 || sectionTitle(shown[index - 1], shown) != title {
                                    GVSectionTitle(title: title)
                                        .padding(.top, index == 0 ? 0 : 12)
                                }
                                row(item, multi)
                            }
                            footer
                        }
                    }
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .reservesBottomBar()
        .background(GVBackground())
        .refreshable { await reload(clearing: false) }
        .task(id: reloadKey) {
            guard loadedKey != reloadKey || phase != .loaded else { return }
            await reload(clearing: true)
        }
    }

    @ViewBuilder
    private var footer: some View {
        if let nextCursor {
            if moreFailed {
                VStack(spacing: 6) {
                    Text("Weitere Einträge konnten nicht geladen werden.")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                    Button("Erneut versuchen") {
                        moreFailed = false
                    }
                    .font(GVStyle.font(14, .semibold))
                    .foregroundStyle(GVStyle.accent)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
            } else {
                ProgressView()
                    .tint(GVStyle.accent)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    // Neuer Cursor → neue Ansicht → lädt die nächste Seite, sobald sie sichtbar ist.
                    .id(nextCursor)
                    .task { await loadMore() }
            }
        }
    }

    private func reload(clearing: Bool) async {
        generation += 1
        let current = generation
        let key = reloadKey
        if clearing {
            items = []
            nextCursor = nil
            phase = .loading
            moreFailed = false
            refreshError = nil
        }
        do {
            let page = try await fetch(nil)
            guard current == generation else { return }
            items = Self.unique(page.items)
            nextCursor = page.nextCursor
            phase = .loaded
            moreFailed = false
            refreshError = nil
            loadedKey = key
        } catch is CancellationError {
            return
        } catch let error as AppError where error.isGoVitalInsightsForbidden {
            guard current == generation else { return }
            items = []
            nextCursor = nil
            phase = .forbidden
            loadedKey = nil
        } catch {
            guard current == generation else { return }
            if items.isEmpty {
                phase = .failed
                loadedKey = nil
            } else {
                refreshError = AppError.displayText(for: error)
            }
        }
    }

    private func loadMore() async {
        guard let cursor = nextCursor, !loadingMore, phase == .loaded else { return }
        loadingMore = true
        defer { loadingMore = false }
        let current = generation
        do {
            let page = try await fetch(cursor)
            guard current == generation, nextCursor == cursor else { return }
            let known = Set(items.map(\.id))
            items += Self.unique(page.items).filter { !known.contains($0.id) }
            nextCursor = page.nextCursor
        } catch is CancellationError {
            return
        } catch {
            guard current == generation else { return }
            moreFailed = true
        }
    }

    private static func unique(_ list: [Item]) -> [Item] {
        var seen = Set<String>()
        return list.filter { seen.insert($0.id).inserted }
    }
}

/// Kleine Zahl mit Symbol für den Fuß der Zeilen.
private struct GVInsightsCount: View {
    let value: Int
    let symbol: String
    let label: String

    var body: some View {
        Label("\(value)", systemImage: symbol)
            .accessibilityLabel("\(value) \(label)")
    }
}

private struct GVInsightsChevron: View {
    var body: some View {
        Image(systemName: "chevron.right")
            .font(.system(size: 13, weight: .semibold))
            .foregroundStyle(GVStyle.muted)
            .accessibilityHidden(true)
    }
}

// MARK: - Zeilen

struct GVInsightsMemberRow: View {
    let member: GVInsightsMember

    private var secondLine: String {
        var parts: [String] = []
        if let handle = member.user.handle { parts.append("@\(handle)") }
        if !member.communityName.isEmpty { parts.append(member.communityName) }
        if member.communities.count > 1 { parts.append("+\(member.communities.count - 1)") }
        return parts.joined(separator: " · ")
    }

    private var thirdLine: String {
        var parts: [String] = []
        if let joined = ISODate.parse(member.joinedAt) { parts.append("Dabei seit \(GVInsightsFormat.dayMonth(joined))") }
        if let active = ISODate.parse(member.lastActiveAt) {
            parts.append("aktiv \(GVInsightsFormat.relative(active, datePrefix: "am "))")
        } else {
            parts.append("noch nicht aktiv")
        }
        return parts.joined(separator: " · ")
    }

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            AvatarView(name: member.user.name, avatar: member.user.avatar, size: 40)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(member.user.name)
                        .font(GVStyle.font(16, .semibold))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                    GVInsightsRoleBadge(role: member.role, showsMember: false)
                }
                if !secondLine.isEmpty {
                    Text(secondLine)
                        .font(GVStyle.font(13, relativeTo: .footnote))
                        .foregroundStyle(GVStyle.muted)
                        .lineLimit(1)
                }
                Text(thirdLine)
                    .font(GVStyle.font(13, relativeTo: .footnote))
                    .foregroundStyle(GVStyle.muted)
                    .lineLimit(2)
            }
            Spacer(minLength: 0)
            HStack(spacing: 10) {
                GVInsightsCount(value: member.posts, symbol: "text.bubble", label: "Beiträge")
                GVInsightsCount(value: member.comments, symbol: "bubble.left", label: "Kommentare")
            }
            .font(GVStyle.font(12, .semibold, relativeTo: .caption))
            .foregroundStyle(GVStyle.muted)
            GVInsightsChevron()
        }
        .gvGlassCard(cornerRadius: 18, padding: 14)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// „Admin“ (gold) bzw. „Moderator“ (leaf); Mitglieder nur auf Wunsch.
struct GVInsightsRoleBadge: View {
    let role: String
    var showsMember = true

    var body: some View {
        switch role {
        case "owner": GVBadge(text: "Admin")
        case "moderator": GVBadge(text: "Moderator", color: GVStyle.leaf)
        default:
            if showsMember { GVBadge(text: "Mitglied", color: GVStyle.muted) }
        }
    }
}

struct GVInsightsPostRow: View {
    let post: GVInsightsPostItem
    var showsCommunity = false

    private var head: String {
        var parts = [post.author.name]
        if !post.channelName.isEmpty { parts.append("#\(post.channelName)") }
        if showsCommunity, !post.communityName.isEmpty { parts.append(post.communityName) }
        let time = GVInsightsFormat.relative(ISODate.parse(post.createdAt))
        if !time.isEmpty { parts.append(time) }
        return parts.joined(separator: " · ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(head)
                .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                .foregroundStyle(GVStyle.muted)
                .lineLimit(1)
            Text(post.excerpt.isEmpty ? "Beitrag ohne Text" : post.excerpt)
                .font(GVStyle.font(14))
                .foregroundStyle(GVStyle.text)
                .lineLimit(3)
                .frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 14) {
                GVInsightsCount(value: post.likes, symbol: "heart.fill", label: "Reaktionen")
                GVInsightsCount(value: post.comments, symbol: "bubble.left.fill", label: "Kommentare")
                if post.hasMedia {
                    Image(systemName: "photo")
                        .accessibilityLabel("mit Bild oder Video")
                }
                Spacer(minLength: 0)
                GVInsightsChevron()
            }
            .font(GVStyle.font(12, .semibold, relativeTo: .caption))
            .foregroundStyle(GVStyle.muted)
        }
        .gvGlassCard(cornerRadius: 18, padding: 14)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

struct GVInsightsCommentRow: View {
    let comment: GVInsightsCommentItem
    var showsCommunity = false

    private var head: String {
        var parts = [comment.author.name]
        if !comment.channelName.isEmpty { parts.append("#\(comment.channelName)") }
        if showsCommunity, !comment.communityName.isEmpty { parts.append(comment.communityName) }
        let time = GVInsightsFormat.relative(ISODate.parse(comment.createdAt))
        if !time.isEmpty { parts.append(time) }
        return parts.joined(separator: " · ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(head)
                .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                .foregroundStyle(GVStyle.muted)
                .lineLimit(1)
            Text(comment.excerpt.isEmpty ? "Kommentar ohne Text" : comment.excerpt)
                .font(GVStyle.font(14))
                .foregroundStyle(GVStyle.text)
                .lineLimit(3)
                .frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 8) {
                Text(comment.postExcerpt.isEmpty ? "zu einem Beitrag ohne Text" : "zu „\(comment.postExcerpt)“")
                    .lineLimit(1)
                Spacer(minLength: 0)
                GVInsightsChevron()
            }
            .font(GVStyle.font(12, relativeTo: .caption))
            .foregroundStyle(GVStyle.muted)
        }
        .gvGlassCard(cornerRadius: 18, padding: 14)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Mitglieder

struct GVInsightsMembersView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    @Binding var days: Int
    /// Zahlen für die Chips, aus der Übersicht.
    let counts: GVInsights.Members?

    @State private var filter: GVInsightsMemberFilter
    @State private var sort: GVInsightsMemberSort = .recent
    @State private var search = ""
    @State private var query = ""
    @State private var member: GVInsightsMemberRef?

    init(communityId: String, days: Binding<Int>, counts: GVInsights.Members?, filter: GVInsightsMemberFilter) {
        self.communityId = communityId
        _days = days
        self.counts = counts
        _filter = State(initialValue: filter)
    }

    private var emptyText: String {
        if !query.isEmpty { return "Niemand gefunden für „\(query)“." }
        switch filter {
        case .all: return "Noch keine Mitglieder."
        case .new: return "In diesem Zeitraum ist niemand neu dazugekommen."
        case .active: return "In diesem Zeitraum war niemand aktiv."
        }
    }

    private func chipTitle(_ value: GVInsightsMemberFilter) -> String {
        let name: String
        let count: Int?
        switch value {
        case .all: name = "Alle"; count = counts?.total
        case .new: name = "Neu"; count = counts?.new
        case .active: name = "Aktiv"; count = counts?.active
        }
        return count.map { "\(name) \($0)" } ?? name
    }

    var body: some View {
        GVInsightsPagedList(
            reloadKey: "\(communityId)|\(days)|\(filter.rawValue)|\(sort.rawValue)|\(query)",
            emptyText: emptyText,
            emptySymbol: "person.3",
            fetch: { [communityId, days, filter, sort, query] cursor in
                try await session.withAccess { token in
                    try await session.api.goVitalInsightsMembers(communityId: communityId, days: days, filter: filter,
                                                                 sort: sort, query: query, cursor: cursor, token: token)
                }
            },
            header: {
                GVInsightsRangePicker(days: $days)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(GVInsightsMemberFilter.allCases, id: \.self) { value in
                            GVChip(title: chipTitle(value), selected: filter == value) { filter = value }
                        }
                    }
                }
            },
            row: { item, _ in
                Button { member = GVInsightsMemberRef(userId: item.user.id, name: item.user.name) } label: {
                    GVInsightsMemberRow(member: item)
                }
                .buttonStyle(.plain)
            })
        .searchable(text: $search, prompt: "Name oder @handle")
        // Erst nach einer kurzen Pause suchen, damit das Rate-Limit reicht.
        .task(id: search) {
            let next = String(search.trimmingCharacters(in: .whitespacesAndNewlines).prefix(60))
            guard next != query else { return }
            try? await Task.sleep(for: .milliseconds(350))
            guard !Task.isCancelled else { return }
            query = next
        }
        .navigationTitle("Mitglieder")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Picker("Sortieren", selection: $sort) {
                        ForEach(GVInsightsMemberSort.allCases, id: \.self) { Text($0.title).tag($0) }
                    }
                } label: {
                    Label("Sortieren", systemImage: "arrow.up.arrow.down")
                }
            }
        }
        .navigationDestination(item: $member) { ref in
            GVInsightsMemberDetailView(communityId: communityId, member: ref, days: days)
        }
    }
}

// MARK: - Beiträge

struct GVInsightsPostsView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    @Binding var days: Int

    @State private var top = false
    @State private var target: GVInsightsPostTarget?

    var body: some View {
        GVInsightsPagedList(
            reloadKey: "\(communityId)|\(days)|\(top)",
            emptyText: "In diesem Zeitraum gab es noch keine Beiträge.",
            emptySymbol: "text.bubble",
            fetch: { [communityId, days, top] cursor in
                try await session.withAccess { token in
                    try await session.api.goVitalInsightsPosts(communityId: communityId, days: days, top: top,
                                                               cursor: cursor, token: token)
                }
            },
            header: { GVInsightsRangePicker(days: $days) },
            row: { item, multi in
                Button { target = GVInsightsPostTarget(post: item) } label: {
                    GVInsightsPostRow(post: item, showsCommunity: multi)
                }
                .buttonStyle(.plain)
            })
        .navigationTitle("Beiträge")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Picker("Sortieren", selection: $top) {
                        Text("Neueste").tag(false)
                        Text("Meiste Reaktionen").tag(true)
                    }
                } label: {
                    Label("Sortieren", systemImage: "arrow.up.arrow.down")
                }
            }
        }
        .navigationDestination(item: $target) { target in
            GVInsightsPostView(target: target)
        }
    }
}

// MARK: - Kommentare

struct GVInsightsCommentsView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    @Binding var days: Int

    @State private var target: GVInsightsPostTarget?

    var body: some View {
        GVInsightsPagedList(
            reloadKey: "\(communityId)|\(days)",
            emptyText: "In diesem Zeitraum gab es noch keine Kommentare.",
            emptySymbol: "bubble.left.and.bubble.right",
            fetch: { [communityId, days] cursor in
                try await session.withAccess { token in
                    try await session.api.goVitalInsightsComments(communityId: communityId, days: days, cursor: cursor, token: token)
                }
            },
            header: { GVInsightsRangePicker(days: $days) },
            row: { item, multi in
                Button { target = GVInsightsPostTarget(comment: item) } label: {
                    GVInsightsCommentRow(comment: item, showsCommunity: multi)
                }
                .buttonStyle(.plain)
            })
        .navigationTitle("Kommentare")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(item: $target) { target in
            GVInsightsPostView(target: target)
        }
    }
}

// MARK: - Events

struct GVInsightsEventsView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    @Binding var days: Int

    @State private var event: GVInsightsEventItem?

    private static func isUpcoming(_ event: GVInsightsEventItem) -> Bool {
        (event.startDate ?? .distantFuture) >= .now
    }

    /// Kommende zuerst (nach Start), danach vergangene (neueste zuerst).
    private static func arrange(_ list: [GVInsightsEventItem]) -> [GVInsightsEventItem] {
        let upcoming = list.filter(isUpcoming).sorted { ($0.startDate ?? .distantFuture) < ($1.startDate ?? .distantFuture) }
        let past = list.filter { !isUpcoming($0) }.sorted { ($0.startDate ?? .distantPast) > ($1.startDate ?? .distantPast) }
        return upcoming + past
    }

    var body: some View {
        GVInsightsPagedList(
            reloadKey: "\(communityId)|\(days)",
            emptyText: "Keine Events in diesem Zeitraum.",
            emptySymbol: "calendar",
            arrange: Self.arrange,
            sectionTitle: { item, _ in Self.isUpcoming(item) ? "Kommend" : "Vergangen" },
            fetch: { [communityId, days] cursor in
                try await session.withAccess { token in
                    try await session.api.goVitalInsightsEvents(communityId: communityId, days: days, cursor: cursor, token: token)
                }
            },
            header: { GVInsightsRangePicker(days: $days) },
            row: { item, _ in
                Button { event = item } label: { GVInsightsEventRow(event: item) }
                    .buttonStyle(.plain)
            })
        .navigationTitle("Events")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(item: $event) { event in
            GVInsightsAttendeesView(communityId: communityId, event: event, days: days)
        }
    }
}

struct GVInsightsEventRow: View {
    let event: GVInsightsEventItem

    private var subline: String {
        var parts: [String] = []
        if let date = event.startDate { parts.append(GVInsightsFormat.weekdayTime(date)) }
        if !event.communityName.isEmpty { parts.append(event.communityName) }
        return parts.joined(separator: " · ")
    }

    private var extras: String? {
        var parts: [String] = []
        if event.maybe > 0 { parts.append("\(event.maybe) vielleicht") }
        if event.tickets > 0 { parts.append(event.tickets == 1 ? "1 Ticket" : "\(event.tickets) Tickets") }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(spacing: 0) {
                Text(event.startDate.map { $0.formatted(.dateTime.day().locale(GVInsightsFormat.locale)) } ?? "–")
                    .font(GVStyle.font(20, .bold, relativeTo: .title3))
                    .foregroundStyle(GVStyle.accent)
                Text(event.startDate.map { $0.formatted(.dateTime.month(.abbreviated).locale(GVInsightsFormat.locale)) } ?? "")
                    .font(GVStyle.font(11, .semibold, relativeTo: .caption2))
                    .foregroundStyle(GVStyle.muted)
            }
            .frame(width: 46)
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(event.title)
                    .font(GVStyle.font(15, .semibold))
                    .foregroundStyle(GVStyle.text)
                    .lineLimit(2)
                if !subline.isEmpty {
                    Text(subline)
                        .font(GVStyle.font(13, relativeTo: .footnote))
                        .foregroundStyle(GVStyle.muted)
                        .lineLimit(1)
                }
                if let extras {
                    Text(extras)
                        .font(GVStyle.font(12, .medium, relativeTo: .caption))
                        .foregroundStyle(GVStyle.muted)
                }
            }
            Spacer(minLength: 0)
            Text("\(event.going) dabei")
                .font(GVStyle.font(13, .semibold, relativeTo: .footnote))
                .foregroundStyle(GVStyle.text)
            GVInsightsChevron()
        }
        .gvGlassCard(cornerRadius: 18, padding: 14)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityLabel([event.title, event.startDate.map { GVBookingFormat.longDay($0) } ?? "", "\(event.going) dabei", extras ?? ""]
            .filter { !$0.isEmpty }.joined(separator: ", "))
    }
}

// MARK: - Angemeldete

struct GVInsightsAttendeesView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    let event: GVInsightsEventItem
    /// Zeitraum für das Mitglieds-Detail.
    let days: Int

    @State private var member: GVInsightsMemberRef?
    @State private var openEvent = false

    private static func isGoing(_ attendee: GVInsightsAttendee) -> Bool { attendee.status != "maybe" }

    var body: some View {
        GVInsightsPagedList(
            reloadKey: "\(communityId)|\(event.id)",
            emptyText: "Noch niemand angemeldet.",
            emptySymbol: "person.2",
            arrange: { list in list.filter(Self.isGoing) + list.filter { !Self.isGoing($0) } },
            sectionTitle: { [event] item, all in
                if Self.isGoing(item) {
                    return "Dabei (\(max(all.filter(Self.isGoing).count, event.going)))"
                }
                return "Vielleicht (\(max(all.filter { !Self.isGoing($0) }.count, event.maybe)))"
            },
            fetch: { [communityId, event] cursor in
                try await session.withAccess { token in
                    try await session.api.goVitalInsightsAttendees(communityId: communityId, eventId: event.id,
                                                                   cursor: cursor, token: token)
                }
            },
            header: { eventHeader },
            row: { item, _ in
                Button { member = GVInsightsMemberRef(userId: item.user.id, name: item.user.name) } label: {
                    attendeeRow(item)
                }
                .buttonStyle(.plain)
            })
        .navigationTitle("Angemeldete")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(item: $member) { ref in
            GVInsightsMemberDetailView(communityId: communityId, member: ref, days: days)
        }
        .navigationDestination(isPresented: $openEvent) {
            GoVitalEventDetailView(eventId: event.id) {}
        }
    }

    private var eventHeader: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(event.title)
                .font(GVStyle.font(20, .bold, relativeTo: .title3))
                .foregroundStyle(GVStyle.text)
                .lineLimit(3)
            if let date = event.startDate {
                Text(GVBookingFormat.longDay(date) + ", " + GVBookingFormat.time(date))
                    .font(GVStyle.font(14))
                    .foregroundStyle(GVStyle.muted)
            }
            Button("Event öffnen") { openEvent = true }
                .font(GVStyle.font(15, .semibold))
                .foregroundStyle(GVStyle.accent)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func attendeeRow(_ item: GVInsightsAttendee) -> some View {
        HStack(spacing: 12) {
            AvatarView(name: item.user.name, avatar: item.user.avatar, size: 40)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(item.user.name)
                        .font(GVStyle.font(16, .semibold))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                    if item.status == "ticket" { GVBadge(text: "Ticket") }
                }
                if let at = ISODate.parse(item.at) {
                    Text("angemeldet \(GVInsightsFormat.relative(at, datePrefix: "am "))")
                        .font(GVStyle.font(13, relativeTo: .footnote))
                        .foregroundStyle(GVStyle.muted)
                        .lineLimit(1)
                }
            }
            Spacer(minLength: 0)
            GVInsightsChevron()
        }
        .gvGlassCard(cornerRadius: 18, padding: 14)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}
