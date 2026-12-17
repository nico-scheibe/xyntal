import SwiftUI

/// Tab „Start“: nächstes Event mit Countdown, neue Beiträge und ein hervorgehobener Partner.
/// Alle Daten kommen aus den vorhandenen API-Aufrufen (Events, Kanal-Beiträge, Partner).
struct GoVitalHomeView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    @Binding var selection: GVTab

    /// Kommende und laufende Events (ohne abgesagte). Welches davon oben steht, entscheidet die Uhrzeit beim Anzeigen.
    @State private var events: [CommunityEvent] = []
    @State private var posts: [HomePost] = []
    @State private var partner: CommunityPartner?
    @State private var loaded = false
    @State private var errorText: String?
    @State private var userName: String?

    struct HomePost: Identifiable {
        let post: ChannelPost
        let channelName: String
        var id: String { post.id }
        var date: Date? { ISODate.parse(post.createdAt) }
    }

    private var unreadTotal: Int {
        community.channels.reduce(0) { $0 + $1.unread }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    header

                    if let errorText {
                        Label(errorText, systemImage: "wifi.exclamationmark")
                            .font(GVStyle.font(14, .medium))
                            .foregroundStyle(.red)
                            .gvGlassCard(cornerRadius: 16, padding: 14)
                    }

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
            .background(GVBackground())
            .refreshable { await load() }
            .task { if !loaded { await load() } }
            .toolbar(.hidden, for: .navigationBar)
        }
    }

    // MARK: Kopf

    private var header: some View {
        HStack(alignment: .center, spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Text(greeting)
                    .font(GVStyle.font(15, .medium))
                    .foregroundStyle(GVStyle.muted)
                Text(community.name)
                    .font(GVStyle.font(28, .bold, relativeTo: .largeTitle))
                    .foregroundStyle(GVStyle.text)
                    .lineLimit(2)
            }
            Spacer()
            GVLogo(size: 46)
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
                if let event = Self.nextEvent(in: events, at: context.date) {
                    NavigationLink {
                        CommunityEventDetailView(eventId: event.id) { Task { await load() } }
                            .gvScreenBackground()
                    } label: {
                        NextEventCard(event: event)
                    }
                    .buttonStyle(.plain)
                } else {
                    placeholder(loaded ? "Gerade ist kein Event geplant." : "Events werden geladen …", symbol: "calendar")
                }
            }
        }
    }

    /// Events ohne Endzeit gelten so lange nach Beginn noch als laufend.
    static let assumedEventDuration: TimeInterval = 3 * 3_600

    /// Ende eines Events; ohne Endzeit Beginn plus angenommene Dauer.
    static func effectiveEnd(of event: CommunityEvent) -> Date? {
        event.end ?? event.start.map { $0.addingTimeInterval(assumedEventDuration) }
    }

    /// Das erste noch nicht beendete Event (laufend oder kommend), früheste Startzeit zuerst.
    static func nextEvent(in events: [CommunityEvent], at now: Date) -> CommunityEvent? {
        events
            .filter { !$0.cancelled && (effectiveEnd(of: $0) ?? .distantPast) >= now }
            .min { ($0.start ?? .distantFuture) < ($1.start ?? .distantFuture) }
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
                        Button { selection = .areas } label: {
                            PostTeaser(item: item)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    // MARK: Partner

    @ViewBuilder
    private var partnerSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVSectionTitle(title: "Partner im Fokus")
            if let partner {
                NavigationLink {
                    CommunityPartnersView(communityId: community.communityId)
                        .gvScreenBackground()
                } label: {
                    PartnerCard(partner: partner)
                }
                .buttonStyle(.plain)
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

    // MARK: Laden

    private func load() async {
        let id = community.communityId
        var firstError: String?

        await community.load(session: session)
        let channels = Array(community.channels.prefix(4))

        do {
            let me = try await session.withAccess { token in try await session.api.me(token: token) }
            userName = me.displayName
        } catch {}

        do {
            let list = try await session.withAccess { token in
                try await session.api.communityEvents(communityId: id, past: false, token: token)
            }
            events = list.filter { !$0.cancelled }
        } catch is CancellationError {
            // Hat die Ansicht abgebrochen, lädt das nächste Erscheinen neu (loaded bleibt false).
            // Sonst weiter, damit der Tab nicht ewig „wird geladen“ zeigt.
            if Task.isCancelled { return }
        } catch {
            firstError = AppError.displayText(for: error)
        }

        var collected: [HomePost] = []
        for channel in channels {
            if let list = try? await session.withAccess({ token in
                try await session.api.channelPosts(channelId: channel.id, token: token)
            }) {
                collected += list.prefix(5).map { HomePost(post: $0, channelName: channel.name) }
            }
        }
        posts = Array(collected.sorted { ($0.date ?? .distantPast) > ($1.date ?? .distantPast) }.prefix(3))

        do {
            let list = try await session.withAccess { token in
                try await session.api.communityPartners(communityId: id, token: token)
            }
            let approved = list.partners.filter { $0.status == "approved" || $0.status.isEmpty }
            partner = approved.first { $0.featured } ?? approved.first ?? list.partners.first
        } catch is CancellationError {
            if Task.isCancelled { return }
        } catch {
            firstError = firstError ?? AppError.displayText(for: error)
        }

        errorText = firstError
        loaded = true
    }
}

// MARK: - Karten

/// Großes Event mit Countdown, Ort und Teilnehmern.
private struct NextEventCard: View {
    let event: CommunityEvent

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                GVBadge(text: event.me.ticket != nil ? "Ticket vorhanden" : (event.me.rsvp == "going" ? "Zugesagt" : "Bald"),
                        color: GVStyle.mint)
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

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            AvatarView(name: item.post.author, avatar: nil, size: 38)
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(item.post.author ?? "Mitglied")
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                    Text("· #\(item.channelName)")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.mint.opacity(0.9))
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
        .gvGlassCard(cornerRadius: 18, padding: 14)
    }
}

private struct PartnerCard: View {
    let partner: CommunityPartner

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: "storefront.fill")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(GVStyle.background)
                .frame(width: 48, height: 48)
                .background(GVStyle.mintGradient, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    Text(partner.name)
                        .font(GVStyle.font(17, .bold, relativeTo: .headline))
                        .foregroundStyle(GVStyle.text)
                    if partner.featured {
                        GVBadge(text: "Empfohlen")
                    }
                }
                Text([partner.category, partner.city].filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(GVStyle.font(13, .medium))
                    .foregroundStyle(GVStyle.muted)
                if !partner.description.isEmpty {
                    Text(partner.description)
                        .font(GVStyle.font(14))
                        .foregroundStyle(GVStyle.text.opacity(0.85))
                        .lineLimit(3)
                        .multilineTextAlignment(.leading)
                }
            }
            Spacer(minLength: 0)
            Image(systemName: "chevron.right")
                .foregroundStyle(GVStyle.muted)
                .accessibilityHidden(true)
        }
        .gvGlassCard(cornerRadius: 22, padding: 16)
    }
}
