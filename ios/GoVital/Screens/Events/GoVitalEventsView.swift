import SwiftUI

/// Tab „Events“: anstehende und vergangene Events als Glas-Karten mit Titelbild und Art.
/// Moderatoren und Admins legen hier über das GoVital-Formular neue Events an.
struct GoVitalEventsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community

    @State private var events: [CommunityEvent] = []
    @State private var showPast = false
    @State private var loaded = false
    @State private var errorText: String?
    @State private var creating = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    header

                    if let errorText {
                        Label(errorText, systemImage: "wifi.exclamationmark")
                            .font(GVStyle.font(14, .medium))
                            .foregroundStyle(.red)
                            .gvGlassCard(cornerRadius: 16, padding: 14)
                    }

                    if loaded && events.isEmpty {
                        Label(showPast ? "Noch keine vergangenen Events." : "Gerade sind keine Events geplant.", systemImage: "calendar")
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.muted)
                            .gvGlassCard()
                    } else if !loaded {
                        ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
                    }

                    LazyVStack(spacing: 14) {
                        ForEach(events) { event in
                            NavigationLink {
                                // Änderungen im Detail kommen über GVEventSignals zurück (siehe onReceive).
                                GoVitalEventDetailView(eventId: event.id) {}
                            } label: {
                                GVEventCard(event: event)
                            }
                            .buttonStyle(.plain)
                        }
                    }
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
            .task(id: showPast) { await load() }
            .onReceive(NotificationCenter.default.publisher(for: .gvEventsChanged)) { note in
                guard GVEventSignals.concerns(note, communityId: community.communityId) else { return }
                Task { await load() }
            }
            .toolbar(.hidden, for: .navigationBar)
            .sheet(isPresented: $creating) {
                NavigationStack {
                    // Neu angelegt: sofort in die Liste, das Signal lädt danach den Serverstand.
                    GoVitalEventFormView(mode: .create) { saved in insertCreated(saved) }
                }
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVCommunitySwitcherButton(compact: true)
                .padding(.top, 12)
            HStack(alignment: .firstTextBaseline) {
                Text("Events")
                    .font(GVStyle.font(28, .bold, relativeTo: .largeTitle))
                    .foregroundStyle(GVStyle.text)
                Spacer()
                if community.canManageEvents {
                    Button {
                        creating = true
                    } label: {
                        Label("Event anlegen", systemImage: "plus")
                            .font(GVStyle.font(14, .bold, relativeTo: .subheadline))
                            .foregroundStyle(GVStyle.background)
                            .padding(.horizontal, 14)
                            .frame(minHeight: 40)
                            .background(GVStyle.mintGradient, in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
            HStack(spacing: 8) {
                GVChip(title: "Anstehend", selected: !showPast) { showPast = false }
                GVChip(title: "Vergangen", selected: showPast) { showPast = true }
            }
        }
    }

    /// Das gerade angelegte Event direkt anzeigen (nur in „Anstehend“), nach Beginn sortiert.
    private func insertCreated(_ event: CommunityEvent) {
        guard !showPast,
              event.communityId.caseInsensitiveCompare(community.communityId) == .orderedSame,
              !events.contains(where: { $0.id == event.id }) else { return }
        events.append(event)
        events.sort { ($0.start ?? .distantFuture) < ($1.start ?? .distantFuture) }
    }

    private func load() async {
        do {
            events = try await session.withAccess { token in
                try await session.api.communityEvents(communityId: community.communityId, past: showPast, token: token)
            }
            errorText = nil
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
        loaded = true
    }
}

/// Karte in der Liste: Titelbild mit Art und Datum, darunter Titel, Zeit, Ort und Teilnahme.
struct GVEventCard: View {
    let event: CommunityEvent

    private var kind: GVEventKind? { GVEventKind(serverValue: event.kind) }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            GVCoverImage(urlString: event.coverUrl, symbol: kind?.symbol ?? "calendar", height: 130)
                .overlay(alignment: .topLeading) {
                    HStack(spacing: 6) {
                        if let kind { GVKindBadge(kind: kind) }
                        if event.cancelled { GVBadge(text: "Abgesagt", color: .red) }
                    }
                    .padding(10)
                }
                .overlay(alignment: .topTrailing) {
                    dateBadge.padding(10)
                }
            VStack(alignment: .leading, spacing: 6) {
                Text(event.title)
                    .font(GVStyle.font(18, .bold, relativeTo: .headline))
                    .foregroundStyle(GVStyle.text)
                    .strikethrough(event.cancelled)
                    .multilineTextAlignment(.leading)
                Label(EventFormat.when(event.start), systemImage: "clock")
                Label(event.location.isOnline ? "Online" : (event.location.address ?? "Ort folgt"),
                      systemImage: event.location.isOnline ? "video.fill" : "mappin.and.ellipse")
                    .lineLimit(1)
                HStack(spacing: 8) {
                    if event.me.ticket?.isPending == false {
                        GVBadge(text: "Ticket", color: GVStyle.mint)
                    } else if event.me.rsvp == "going" {
                        GVBadge(text: "Dabei", color: GVStyle.mint)
                    }
                    Text("\(event.attending) dabei")
                    if let left = event.spotsLeft {
                        Text(left == 0 ? "Ausgebucht" : "noch \(left) Plätze")
                            .foregroundStyle(left == 0 ? .orange : GVStyle.muted)
                    }
                    Spacer(minLength: 0)
                    if event.hasTickets {
                        Text(priceLine)
                            .font(GVStyle.font(13, .bold))
                            .foregroundStyle(GVStyle.mint)
                    }
                }
            }
            .font(GVStyle.font(13, .medium))
            .foregroundStyle(GVStyle.muted)
            .padding(14)
        }
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
        .accessibilityElement(children: .combine)
    }

    private var priceLine: String {
        let lowest = event.ticketTypes.map(\.priceCents).min() ?? 0
        let text = EventFormat.euros(lowest)
        return event.ticketTypes.count > 1 && lowest > 0 ? "ab \(text)" : text
    }

    private var dateBadge: some View {
        VStack(spacing: 0) {
            Text(event.start?.formatted(.dateTime.month(.abbreviated).locale(Locale(identifier: "de_DE"))).uppercased() ?? "–")
                .font(GVStyle.font(11, .bold, relativeTo: .caption2))
                .foregroundStyle(GVStyle.mint)
            Text(event.start?.formatted(.dateTime.day()) ?? "")
                .font(GVStyle.font(20, .bold, relativeTo: .title3))
                .foregroundStyle(GVStyle.text)
        }
        .frame(width: 48, height: 50)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .accessibilityHidden(true)
    }
}
