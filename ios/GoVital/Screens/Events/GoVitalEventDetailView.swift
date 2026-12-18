import MapKit
import SwiftUI

/// Event-Detail im GoVital-Stil: Titelbild, Art, Ort mit Karte und Route, Ablauf, Zusage oder Tickets mit QR-Code.
/// Gleiche Abläufe wie CommunityEventDetailView (dieselben API-Aufrufe, Stripe im Browser, QRCode),
/// dazu Bearbeiten und Duplizieren für Moderatoren und Admins.
struct GoVitalEventDetailView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase

    let eventId: String
    /// Nach Zusage, Ticket, Änderung oder Absage: die Liste lädt neu.
    let onChange: () -> Void

    @State private var event: CommunityEvent?
    @State private var canManage = false
    @State private var attendees: [EventAttendee] = []
    @State private var busy = false
    @State private var errorText: String?
    @State private var noticeText: String?
    @State private var showTicket = false
    @State private var askCancel = false
    @State private var form: GVEventFormMode?
    /// Ein Ticket, dessen Zahlung im Browser läuft; beim Zurückkommen wird es geprüft.
    @State private var awaitingTicketId: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let errorText {
                    Text(errorText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                        .gvGlassCard(cornerRadius: 16, padding: 14)
                }
                if let noticeText {
                    Text(noticeText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(GVStyle.mint)
                        .gvGlassCard(cornerRadius: 16, padding: 14)
                }
                if let event {
                    GVEventSummary(event: event, localCover: nil)
                    if !event.cancelled { participation(event) }
                    if canManage { manageSection(event) }
                } else if errorText == nil {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding(.top, 60)
                }
            }
            .padding(18)
            .padding(.bottom, 12)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle("Event")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if canManage, let event, !event.cancelled {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button { form = .edit(event) } label: { Label("Bearbeiten", systemImage: "pencil") }
                        Button { form = .duplicate(event) } label: { Label("Duplizieren", systemImage: "plus.square.on.square") }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                    .accessibilityLabel("Event verwalten")
                }
            }
        }
        .sheet(isPresented: $showTicket) {
            if let event, let ticket = event.me.ticket {
                GVTicketSheet(event: event, ticket: ticket)
            }
        }
        .sheet(item: $form) { mode in
            NavigationStack {
                GoVitalEventFormView(mode: mode) { _ in
                    if case .duplicate = mode {
                        noticeText = "Die Kopie ist veröffentlicht."
                    }
                    Task { await load() }
                    // Anlegen/Bearbeiten/Duplizieren meldet das Formular selbst (GVEventSignals).
                    onChange()
                }
            }
        }
        .confirmationDialog("Event wirklich absagen?", isPresented: $askCancel, titleVisibility: .visible) {
            Button("Absagen", role: .destructive) { Task { await cancelEvent() } }
        }
        .refreshable { await load() }
        .task { await load() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active, awaitingTicketId != nil { Task { await confirmPayment() } }
        }
    }

    // MARK: Teilnahme

    @ViewBuilder
    private func participation(_ event: CommunityEvent) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if let ticket = event.me.ticket {
                GVFieldLabel(text: "Dein Ticket", symbol: "ticket.fill")
                if ticket.isPending {
                    HStack {
                        Text("Die Zahlung ist noch offen.")
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.text)
                        Spacer()
                        Button("Prüfen") {
                            awaitingTicketId = ticket.id
                            Task { await confirmPayment() }
                        }
                        .font(GVStyle.font(15, .bold))
                        .foregroundStyle(GVStyle.mint)
                        .disabled(busy)
                    }
                } else {
                    Button {
                        showTicket = true
                    } label: {
                        Label("\(ticket.ticketTypeName ?? "Ticket") · QR-Code zeigen", systemImage: "qrcode")
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                }
            } else if event.hasTickets {
                GVFieldLabel(text: "Tickets", symbol: "ticket.fill")
                ForEach(event.ticketTypes) { type in
                    GVTicketTypeRow(type: type, busy: busy) { Task { await take(type) } }
                }
                if event.ticketTypes.contains(where: { !$0.isFree }) {
                    Text("Bezahlt wird sicher über Stripe im Browser. Danach erscheint dein Ticket hier.")
                        .font(GVStyle.font(12))
                        .foregroundStyle(GVStyle.muted)
                }
            } else {
                GVFieldLabel(text: "Bist du dabei?", symbol: "hand.raised.fill")
                HStack(spacing: 8) {
                    GVChip(title: "Dabei", selected: event.me.rsvp == "going") { Task { await answer(.going) } }
                    GVChip(title: "Vielleicht", selected: event.me.rsvp == "maybe") { Task { await answer(.maybe) } }
                    GVChip(title: "Nein", selected: event.me.rsvp == "declined") { Task { await answer(.declined) } }
                }
                .disabled(busy)
            }
        }
        .gvGlassCard()
    }

    @ViewBuilder
    private func manageSection(_ event: CommunityEvent) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                GVFieldLabel(text: "Verwalten", symbol: "crown.fill")
                Spacer()
                GVBadge(text: "Team")
            }
            if !event.cancelled {
                HStack(spacing: 10) {
                    Button { form = .edit(event) } label: { Label("Bearbeiten", systemImage: "pencil") }
                        .buttonStyle(GVGlassButtonStyle())
                    Button { form = .duplicate(event) } label: { Label("Duplizieren", systemImage: "plus.square.on.square") }
                        .buttonStyle(GVGlassButtonStyle())
                }
            }
            if !attendees.isEmpty {
                Text("Gästeliste (\(attendees.count))")
                    .font(GVStyle.font(15, .bold))
                    .foregroundStyle(GVStyle.text)
                ForEach(attendees) { person in
                    HStack {
                        Text(person.displayName)
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.text)
                        Spacer()
                        Text(attendeeState(person))
                            .font(GVStyle.font(12, .medium))
                            .foregroundStyle(GVStyle.muted)
                    }
                    Divider().overlay(GVStyle.hairline)
                }
            }
            if !event.cancelled {
                Button("Event absagen", role: .destructive) { askCancel = true }
                    .font(GVStyle.font(15, .semibold))
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .disabled(busy)
                Text("Alle, die zugesagt oder ein Ticket haben, bekommen eine Mitteilung. Bezahlte Tickets erstattest du im Stripe-Dashboard.")
                    .font(GVStyle.font(12))
                    .foregroundStyle(GVStyle.muted)
            }
        }
        .gvGlassCard()
    }

    private func attendeeState(_ person: EventAttendee) -> String {
        if let type = person.ticketType {
            return person.checkedInAt != nil ? "\(type) · eingelassen" : type
        }
        switch person.rsvp {
        case "going": return "dabei"
        case "maybe": return "vielleicht"
        default: return "kann nicht"
        }
    }

    // MARK: Aktionen (wie CommunityEventDetailView)

    /// Nach Zusage, Ticket oder Absage: Rückruf an die öffnende Liste und app-weites Signal (Start- und Events-Tab).
    private func changed() {
        onChange()
        if let id = event?.communityId { GVEventSignals.postChanged(communityId: id) }
    }

    private func load() async {
        do {
            let detail = try await session.withAccess { token in
                try await session.api.communityEvent(eventId: eventId, token: token)
            }
            event = detail.event
            canManage = detail.canManage
            errorText = nil
            if detail.canManage {
                attendees = (try? await session.withAccess { token in
                    try await session.api.eventAttendees(eventId: eventId, token: token)
                }) ?? []
            }
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func answer(_ answer: EventAnswer) async {
        busy = true
        defer { busy = false }
        do {
            let updated = try await session.withAccess { token in
                try await session.api.answerCommunityEvent(eventId: eventId, status: answer, token: token)
            }
            // Die Antwort ist die kurze Listenform (ohne Ablauf, Beschreibung gekürzt): nur Antwort und Zahlen übernehmen.
            event?.me = updated.me
            event?.counts = updated.counts
            event?.spotsLeft = updated.spotsLeft
            errorText = nil
            changed()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func take(_ type: EventTicketType) async {
        busy = true
        defer { busy = false }
        do {
            let result = try await session.withAccess { token in
                try await session.api.takeEventTicket(eventId: eventId, ticketTypeId: type.id, token: token)
            }
            errorText = nil
            if let checkout = result.checkoutUrl.flatMap(GVLinks.web) {
                awaitingTicketId = result.ticket.id
                noticeText = "Schließe die Zahlung im Browser ab und komm dann hierher zurück."
                openURL(checkout)
            } else {
                noticeText = "Dein Ticket ist da."
                await load()
                showTicket = event?.me.ticket != nil
            }
            changed()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func confirmPayment() async {
        guard let ticketId = awaitingTicketId else { return }
        do {
            let ticket = try await session.withAccess { token in
                try await session.api.eventTicket(ticketId: ticketId, token: token)
            }
            switch ticket.status {
            case "valid", "used":
                awaitingTicketId = nil
                noticeText = "Bezahlt. Dein Ticket ist da."
                await load()
                showTicket = true
                changed()
            case "cancelled":
                awaitingTicketId = nil
                noticeText = nil
                errorText = "Die Zahlung wurde abgebrochen. Du kannst es noch einmal versuchen."
                await load()
            default:
                noticeText = "Die Zahlung ist noch nicht bestätigt. Tippe gleich noch einmal auf „Prüfen“."
                await load()
            }
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func cancelEvent() async {
        busy = true
        defer { busy = false }
        do {
            try await session.withAccess { token in
                try await session.api.cancelCommunityEvent(eventId: eventId, token: token)
            }
            await load()
            changed()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

enum GVLinks {
    /// Nur Web-Adressen werden geöffnet, und immer über https (http wird umgeschrieben).
    static func web(_ text: String) -> URL? {
        guard var components = URLComponents(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
              let scheme = components.scheme?.lowercased(), scheme == "https" || scheme == "http",
              components.host?.isEmpty == false else { return nil }
        components.scheme = "https"
        return components.url
    }
}

// MARK: - Bausteine (auch für die Vorschau)

/// Kopf, Ort, Ablauf: alles, was nicht von der eigenen Teilnahme abhängt.
struct GVEventSummary: View {
    @Environment(\.openURL) private var openURL
    @Environment(GoVitalCommunityStore.self) private var community

    let event: CommunityEvent
    let localCover: UIImage?

    private var kind: GVEventKind? { GVEventKind(serverValue: event.kind) }
    private var channel: MemberCommunity.Channel? {
        community.channels.first { $0.id == event.channelId }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            header
            locationCard
            if let agenda = event.agenda, !agenda.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    GVFieldLabel(text: "Ablauf", symbol: "list.bullet")
                    ForEach(Array(agenda.enumerated()), id: \.offset) { _, item in
                        HStack(alignment: .firstTextBaseline, spacing: 12) {
                            Text(item.time)
                                .font(GVStyle.font(14, .bold))
                                .monospacedDigit()
                                .foregroundStyle(GVStyle.mint)
                                .frame(minWidth: 48, alignment: .leading)
                            Text(item.title)
                                .font(GVStyle.font(15))
                                .foregroundStyle(GVStyle.text)
                        }
                    }
                }
                .gvGlassCard()
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 0) {
            GVCoverImage(urlString: event.coverUrl, localImage: localCover, symbol: kind?.symbol ?? "calendar", height: 190)
                .overlay(alignment: .topLeading) {
                    HStack(spacing: 6) {
                        if let kind { GVKindBadge(kind: kind) }
                        if event.cancelled { GVBadge(text: "Abgesagt", color: .red) }
                    }
                    .padding(12)
                }
            VStack(alignment: .leading, spacing: 10) {
                Text(event.title)
                    .font(GVStyle.font(24, .bold, relativeTo: .title2))
                    .foregroundStyle(GVStyle.text)
                    .strikethrough(event.cancelled)
                Label(GVEventText.when(event), systemImage: "calendar")
                Label("\(event.attending) dabei" + (event.spotsLeft.map { $0 == 0 ? " · ausgebucht" : " · noch \($0) Plätze" } ?? ""),
                      systemImage: "person.2.fill")
                if let channel {
                    Label(channel.name, systemImage: GVAreaPalette.icon(for: channel))
                        .foregroundStyle(GVAreaPalette.color(for: channel))
                }
                if !event.description.isEmpty {
                    Text(event.description)
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.text.opacity(0.9))
                        .padding(.top, 4)
                        .textSelection(.enabled)
                }
            }
            .font(GVStyle.font(14, .medium))
            .foregroundStyle(GVStyle.muted)
            .padding(16)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
    }

    private var locationCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Ort", symbol: event.location.isOnline ? "video.fill" : "mappin.and.ellipse")
            if event.location.isOnline {
                Text("Online")
                    .font(GVStyle.font(15, .semibold))
                    .foregroundStyle(GVStyle.text)
                if let link = event.location.url.flatMap(GVLinks.web) {
                    Button { openURL(link) } label: { Label("Online-Raum öffnen", systemImage: "arrow.up.right.square") }
                        .buttonStyle(GVGlassButtonStyle())
                }
            } else {
                if let lat = event.location.lat, let lng = event.location.lng {
                    let point = CLLocationCoordinate2D(latitude: lat, longitude: lng)
                    Map(initialPosition: .region(MKCoordinateRegion(center: point, latitudinalMeters: 800, longitudinalMeters: 800)),
                        interactionModes: []) {
                        Marker(event.title, coordinate: point)
                            .tint(GVStyle.mintDeep)
                    }
                    .id("\(lat),\(lng)")
                    .frame(height: 170)
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .accessibilityHidden(true)
                }
                if let address = event.location.address, !address.isEmpty {
                    Label(address, systemImage: "mappin")
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.text)
                }
                if let route = event.location.directionsUrl.flatMap(GVLinks.web) {
                    Button { openURL(route) } label: {
                        Label("Route in Apple Karten", systemImage: "arrow.triangle.turn.up.right.diamond.fill")
                    }
                    .buttonStyle(GVGlassButtonStyle())
                }
            }
        }
        .gvGlassCard()
    }
}

/// Eine Ticketart mit Preis und Knopf.
struct GVTicketTypeRow: View {
    let type: EventTicketType
    let busy: Bool
    let action: () -> Void

    var body: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(type.name)
                    .font(GVStyle.font(16, .semibold))
                    .foregroundStyle(GVStyle.text)
                Text(EventFormat.euros(type.priceCents) + (type.left.map { " · noch \($0)" } ?? ""))
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
            }
            Spacer()
            Button(action: action) {
                Text(type.soldOut ? "Ausverkauft" : (type.isFree ? "Holen" : "Kaufen"))
                    .font(GVStyle.font(14, .bold))
                    .foregroundStyle(GVStyle.background)
                    .padding(.horizontal, 16)
                    .frame(minHeight: 38)
                    .background(GVStyle.mintGradient, in: Capsule())
            }
            .buttonStyle(.plain)
            .disabled(busy || type.soldOut)
            .opacity(busy || type.soldOut ? 0.5 : 1)
        }
        .padding(12)
        .background(Color.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

/// Abzeichen für die Event-Art.
struct GVKindBadge: View {
    let kind: GVEventKind

    var body: some View {
        Label(kind.title, systemImage: kind.symbol)
            .font(GVStyle.font(12, .bold, relativeTo: .caption))
            .foregroundStyle(GVStyle.background)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(GVStyle.mintGradient, in: Capsule())
    }
}

enum GVEventText {
    static func when(_ event: CommunityEvent) -> String {
        let start = EventFormat.when(event.start)
        guard let end = event.end else { return start }
        let sameDay = event.start.map { Calendar.current.isDate($0, inSameDayAs: end) } ?? false
        return start + " – " + (sameDay ? end.formatted(date: .omitted, time: .shortened) : EventFormat.when(end))
    }
}

// MARK: - QR-Ticket

/// Ticket mit QR-Code für den Eingang (QRCode aus der Xyntal-Ansicht).
struct GVTicketSheet: View {
    @Environment(\.dismiss) private var dismiss

    let event: CommunityEvent
    let ticket: EventTicket

    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                Spacer()
                if let qr = ticket.qrToken, let image = QRCode.image(for: qr) {
                    Image(uiImage: image)
                        .interpolation(.none)
                        .resizable()
                        .scaledToFit()
                        .frame(maxWidth: 260)
                        .padding(20)
                        .background(Color.white, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                        .shadow(color: GVStyle.mintDeep.opacity(0.4), radius: 24, y: 8)
                        .accessibilityLabel("QR-Code deines Tickets")
                } else {
                    Text("Der QR-Code erscheint, sobald das Ticket bezahlt ist.")
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.muted)
                }
                VStack(spacing: 6) {
                    Text(event.title)
                        .font(GVStyle.font(20, .bold, relativeTo: .title3))
                        .foregroundStyle(GVStyle.text)
                        .multilineTextAlignment(.center)
                    Text(EventFormat.when(event.start))
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.muted)
                    Text((ticket.ticketTypeName ?? "Ticket") + " · " + EventFormat.euros(ticket.priceCents))
                        .font(GVStyle.font(14))
                        .foregroundStyle(GVStyle.muted)
                    if ticket.status == "used" {
                        Text("Bereits eingelassen")
                            .font(GVStyle.font(14, .semibold))
                            .foregroundStyle(.orange)
                    }
                }
                Spacer()
                Text("Zeig den Code am Eingang. Stell die Helligkeit hoch, wenn er schlecht gelesen wird.")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
                    .multilineTextAlignment(.center)
            }
            .padding()
            .frame(maxWidth: .infinity)
            .background(GVBackground())
            .navigationTitle("Ticket")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            }
        }
        .presentationDetents([.large])
    }
}
