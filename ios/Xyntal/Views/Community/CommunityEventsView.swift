import CoreImage.CIFilterBuiltins
import MapKit
import SwiftUI

/// Events einer Community: anstehende Treffen, Zusage, Tickets (bezahlte über Stripe im Browser),
/// QR-Ticket für den Eingang und Route in Apple Karten. Moderatoren und Admins legen Events an.
struct CommunityEventsView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    let canManage: Bool

    @State private var events: [CommunityEvent] = []
    @State private var showPast = false
    @State private var loaded = false
    @State private var errorText: String?
    @State private var creating = false

    var body: some View {
        List {
            Picker("Zeitraum", selection: $showPast) {
                Text("Anstehend").tag(false)
                Text("Vergangen").tag(true)
            }
            .pickerStyle(.segmented)
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))

            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            if loaded && events.isEmpty {
                Section {
                    Text(showPast ? "Noch keine vergangenen Events." : "Gerade sind keine Events geplant.")
                        .foregroundStyle(Theme.muted)
                }
            }
            ForEach(events) { event in
                NavigationLink {
                    CommunityEventDetailView(eventId: event.id) { Task { await load() } }
                } label: {
                    EventRow(event: event)
                }
            }
        }
        .navigationTitle("Events")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if canManage {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { creating = true } label: { Image(systemName: "plus") }
                        .accessibilityLabel("Event anlegen")
                }
            }
        }
        .sheet(isPresented: $creating) {
            NavigationStack {
                CreateEventSheet(communityId: communityId) { Task { await load() } }
            }
        }
        .refreshable { await load() }
        .task(id: showPast) { await load() }
    }

    private func load() async {
        do {
            events = try await session.withAccess { token in
                try await session.api.communityEvents(communityId: communityId, past: showPast, token: token)
            }
            errorText = nil
        } catch {
            errorText = AppError.displayText(for: error)
        }
        loaded = true
    }
}

private struct EventRow: View {
    let event: CommunityEvent

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            DateBadge(date: event.start)
            VStack(alignment: .leading, spacing: 4) {
                Text(event.title)
                    .font(.body.weight(.semibold))
                    .strikethrough(event.cancelled)
                Text(EventFormat.when(event.start))
                    .font(.subheadline)
                    .foregroundStyle(Theme.muted)
                Text(event.location.isOnline ? "Online" : (event.location.address ?? ""))
                    .font(.subheadline)
                    .foregroundStyle(Theme.muted)
                    .lineLimit(1)
                HStack(spacing: 8) {
                    if event.cancelled {
                        Tag(text: "Abgesagt", color: .red)
                    } else if event.me.ticket?.isPending == false {
                        Tag(text: "Ticket", color: Theme.accent)
                    } else if event.me.rsvp == "going" {
                        Tag(text: "Dabei", color: Theme.accent)
                    }
                    Text("\(event.attending) dabei")
                        .font(.caption)
                        .foregroundStyle(Theme.muted)
                    if let left = event.spotsLeft {
                        Text(left == 0 ? "Ausgebucht" : "noch \(left) Plätze")
                            .font(.caption)
                            .foregroundStyle(left == 0 ? .orange : Theme.muted)
                    }
                }
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}

private struct DateBadge: View {
    let date: Date?

    var body: some View {
        VStack(spacing: 0) {
            Text(date?.formatted(.dateTime.month(.abbreviated).locale(Locale(identifier: "de_DE"))).uppercased() ?? "–")
                .font(.caption2.weight(.bold))
                .foregroundStyle(Theme.accent)
            Text(date?.formatted(.dateTime.day()) ?? "")
                .font(.title2.weight(.bold))
        }
        .frame(width: 48, height: 52)
        .background(Theme.accent.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
    }
}

private struct Tag: View {
    let text: String
    let color: Color

    var body: some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 8)
            .padding(.vertical, 2)
            .background(color.opacity(0.15), in: Capsule())
            .foregroundStyle(color)
    }
}

// MARK: - Detail

struct CommunityEventDetailView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase

    let eventId: String
    /// Nach Zusage, Ticket oder Absage: die Liste lädt neu.
    let onChange: () -> Void

    @State private var event: CommunityEvent?
    @State private var canManage = false
    @State private var attendees: [EventAttendee] = []
    @State private var busy = false
    @State private var errorText: String?
    @State private var noticeText: String?
    @State private var showTicket = false
    @State private var askCancel = false
    /// Ein Ticket, dessen Zahlung im Browser läuft; beim Zurückkommen wird es geprüft.
    @State private var awaitingTicketId: String?

    var body: some View {
        List {
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            if let noticeText {
                Section { Text(noticeText).foregroundStyle(Theme.accent) }
            }
            if let event {
                header(event)
                locationSection(event)
                if let agenda = event.agenda, !agenda.isEmpty {
                    Section("Ablauf") {
                        ForEach(agenda, id: \.self) { item in
                            HStack(alignment: .firstTextBaseline) {
                                Text(item.time).font(.system(.subheadline, design: .monospaced)).foregroundStyle(Theme.muted)
                                Text(item.title)
                            }
                        }
                    }
                }
                if !event.cancelled { participation(event) }
                if canManage && !attendees.isEmpty {
                    Section("Gästeliste (\(attendees.count))") {
                        ForEach(attendees) { person in
                            HStack {
                                Text(person.displayName)
                                Spacer()
                                Text(attendeeState(person))
                                    .font(.caption)
                                    .foregroundStyle(Theme.muted)
                            }
                        }
                    }
                }
                if canManage && !event.cancelled {
                    Section {
                        Button("Event absagen", role: .destructive) { askCancel = true }
                            .disabled(busy)
                    } footer: {
                        Text("Alle, die zugesagt oder ein Ticket haben, bekommen eine Mitteilung. Bezahlte Tickets erstattest du im Stripe-Dashboard.")
                    }
                }
            } else if errorText == nil {
                Section { ProgressView().frame(maxWidth: .infinity) }
            }
        }
        .navigationTitle("Event")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showTicket) {
            if let event, let ticket = event.me.ticket {
                TicketSheet(event: event, ticket: ticket)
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

    // MARK: Teile

    private func header(_ event: CommunityEvent) -> some View {
        Section {
            VStack(alignment: .leading, spacing: 8) {
                if event.cancelled {
                    Tag(text: "Abgesagt", color: .red)
                }
                Text(event.title).font(.title2.weight(.bold))
                Label(whenText(event), systemImage: "calendar")
                    .font(.subheadline)
                    .foregroundStyle(Theme.muted)
                Label("\(event.attending) dabei" + (event.spotsLeft.map { " · noch \($0) Plätze" } ?? ""), systemImage: "person.2")
                    .font(.subheadline)
                    .foregroundStyle(Theme.muted)
                if !event.description.isEmpty {
                    Text(event.description).padding(.top, 4)
                }
            }
            .padding(.vertical, 4)
        }
    }

    @ViewBuilder
    private func locationSection(_ event: CommunityEvent) -> some View {
        Section("Ort") {
            if event.location.isOnline {
                Label("Online", systemImage: "video")
                if let link = event.location.url.flatMap(Self.webURL) {
                    Button { openURL(link) } label: { Label("Online-Raum öffnen", systemImage: "arrow.up.right.square") }
                }
            } else {
                if let lat = event.location.lat, let lng = event.location.lng {
                    let point = CLLocationCoordinate2D(latitude: lat, longitude: lng)
                    Map(initialPosition: .region(MKCoordinateRegion(center: point, latitudinalMeters: 800, longitudinalMeters: 800)),
                        interactionModes: []) {
                        Marker(event.title, coordinate: point)
                    }
                    .frame(height: 160)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
                    .accessibilityHidden(true)
                }
                if let address = event.location.address, !address.isEmpty {
                    Label(address, systemImage: "mappin.and.ellipse")
                }
                if let route = event.location.directionsUrl.flatMap(Self.webURL) {
                    Button { openURL(route) } label: { Label("Route in Apple Karten", systemImage: "arrow.triangle.turn.up.right.diamond") }
                }
            }
        }
    }

    @ViewBuilder
    private func participation(_ event: CommunityEvent) -> some View {
        if let ticket = event.me.ticket {
            Section("Dein Ticket") {
                if ticket.isPending {
                    HStack {
                        Text("Die Zahlung ist noch offen.")
                        Spacer()
                        Button("Prüfen") {
                            awaitingTicketId = ticket.id
                            Task { await confirmPayment() }
                        }
                        .disabled(busy)
                    }
                } else {
                    Button {
                        showTicket = true
                    } label: {
                        Label("\(ticket.ticketTypeName ?? "Ticket") · QR-Code zeigen", systemImage: "qrcode")
                            .font(.body.weight(.semibold))
                    }
                }
            }
        } else if event.hasTickets {
            Section {
                ForEach(event.ticketTypes) { type in
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(type.name).font(.body.weight(.medium))
                            Text(EventFormat.euros(type.priceCents) + (type.left.map { " · noch \($0)" } ?? ""))
                                .font(.caption)
                                .foregroundStyle(Theme.muted)
                        }
                        Spacer()
                        Button(type.soldOut ? "Ausverkauft" : (type.isFree ? "Holen" : "Kaufen")) {
                            Task { await take(type) }
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(Theme.accent)
                        .disabled(busy || type.soldOut)
                    }
                }
            } header: {
                Text("Tickets")
            } footer: {
                if event.ticketTypes.contains(where: { !$0.isFree }) {
                    Text("Bezahlt wird sicher über Stripe im Browser. Danach erscheint dein Ticket hier.")
                }
            }
        } else {
            Section("Bist du dabei?") {
                Picker("Antwort", selection: Binding(
                    get: { event.me.rsvp ?? "" },
                    set: { value in if let choice = EventAnswer(rawValue: value) { Task { await answer(choice) } } }
                )) {
                    Text("Dabei").tag("going")
                    Text("Vielleicht").tag("maybe")
                    Text("Nein").tag("declined")
                }
                .pickerStyle(.segmented)
                .disabled(busy)
            }
        }
    }

    private func whenText(_ event: CommunityEvent) -> String {
        let start = EventFormat.when(event.start)
        guard let end = event.end else { return start }
        let sameDay = event.start.map { Calendar.current.isDate($0, inSameDayAs: end) } ?? false
        return start + " – " + (sameDay ? end.formatted(date: .omitted, time: .shortened) : EventFormat.when(end))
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

    private static func webURL(_ text: String) -> URL? {
        guard let url = URL(string: text), url.scheme == "https" || url.scheme == "http" else { return nil }
        return url
    }

    // MARK: Aktionen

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
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func answer(_ answer: EventAnswer) async {
        busy = true
        defer { busy = false }
        do {
            event = try await session.withAccess { token in
                try await session.api.answerCommunityEvent(eventId: eventId, status: answer, token: token)
            }
            errorText = nil
            onChange()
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
            if let checkout = result.checkoutUrl.flatMap(Self.webURL) {
                awaitingTicketId = result.ticket.id
                noticeText = "Schließe die Zahlung im Browser ab und komm dann hierher zurück."
                openURL(checkout)
            } else {
                noticeText = "Dein Ticket ist da."
                await load()
                showTicket = event?.me.ticket != nil
            }
            onChange()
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
                onChange()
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
            onChange()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - QR-Ticket

private struct TicketSheet: View {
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
                        .background(Color.white, in: RoundedRectangle(cornerRadius: 20))
                        .accessibilityLabel("QR-Code deines Tickets")
                } else {
                    Text("Der QR-Code erscheint, sobald das Ticket bezahlt ist.")
                        .foregroundStyle(Theme.muted)
                }
                VStack(spacing: 6) {
                    Text(event.title).font(.title3.weight(.bold)).multilineTextAlignment(.center)
                    Text(EventFormat.when(event.start)).foregroundStyle(Theme.muted)
                    Text((ticket.ticketTypeName ?? "Ticket") + " · " + EventFormat.euros(ticket.priceCents))
                        .font(.subheadline)
                        .foregroundStyle(Theme.muted)
                    if ticket.status == "used" {
                        Text("Bereits eingelassen").font(.subheadline.weight(.semibold)).foregroundStyle(.orange)
                    }
                }
                Spacer()
                Text("Zeig den Code am Eingang. Stell die Helligkeit hoch, wenn er schlecht gelesen wird.")
                    .font(.footnote)
                    .foregroundStyle(Theme.muted)
                    .multilineTextAlignment(.center)
            }
            .padding()
            .navigationTitle("Ticket")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            }
        }
        .presentationDetents([.large])
    }
}

enum QRCode {
    static func image(for text: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage?.transformed(by: CGAffineTransform(scaleX: 10, y: 10)),
              let cg = CIContext().createCGImage(output, from: output.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

// MARK: - Anlegen

private struct CreateEventSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let communityId: String
    let onCreated: () -> Void

    @State private var title = ""
    @State private var about = ""
    @State private var start = Calendar.current.date(byAdding: .day, value: 7, to: .now) ?? .now
    @State private var hasEnd = false
    @State private var end = Calendar.current.date(byAdding: .day, value: 7, to: .now.addingTimeInterval(7200)) ?? .now
    @State private var online = false
    @State private var place = ""
    @State private var capacityText = ""
    @State private var priceText = ""
    @State private var saving = false
    @State private var errorText: String?

    private var canSave: Bool {
        !title.trimmingCharacters(in: .whitespaces).isEmpty && !place.trimmingCharacters(in: .whitespaces).isEmpty && !saving
    }

    var body: some View {
        Form {
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            Section {
                TextField("Titel", text: $title)
                TextField("Was passiert? (optional)", text: $about, axis: .vertical)
                    .lineLimit(3...8)
            }
            Section("Wann") {
                DatePicker("Beginn", selection: $start, in: Date.now...)
                Toggle("Mit Ende", isOn: $hasEnd)
                if hasEnd {
                    DatePicker("Ende", selection: $end, in: start...)
                }
            }
            Section("Wo") {
                Picker("Art", selection: $online) {
                    Text("Vor Ort").tag(false)
                    Text("Online").tag(true)
                }
                .pickerStyle(.segmented)
                TextField(online ? "Link zum Online-Raum" : "Adresse", text: $place)
                    .textInputAutocapitalization(online ? .never : .words)
                    .keyboardType(online ? .URL : .default)
            }
            Section {
                TextField("Plätze (optional)", text: $capacityText)
                    .keyboardType(.numberPad)
                TextField("Ticketpreis in € (leer: kostenlos mit Zusage)", text: $priceText)
                    .keyboardType(.decimalPad)
            } footer: {
                Text("Bezahlte Tickets gehen erst, wenn ein Admin in der Desktop-App unter „Events & Partner → Auszahlungen“ Stripe verbunden hat.")
            }
        }
        .navigationTitle("Neues Event")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                if saving { ProgressView() } else { Button("Anlegen") { Task { await save() } }.disabled(!canSave) }
            }
        }
    }

    private func save() async {
        saving = true
        defer { saving = false }
        let iso = ISO8601DateFormatter()
        let where_ = place.trimmingCharacters(in: .whitespaces)
        var input = NewCommunityEvent(title: title.trimmingCharacters(in: .whitespaces),
                                      description: about.trimmingCharacters(in: .whitespacesAndNewlines),
                                      startsAt: iso.string(from: start),
                                      endsAt: hasEnd ? iso.string(from: end) : nil,
                                      locationKind: online ? "online" : "place",
                                      onlineUrl: online ? where_ : nil,
                                      address: online ? nil : where_)
        if let places = Int(capacityText), places > 0 { input.capacity = places }
        let price = Double(priceText.replacingOccurrences(of: ",", with: ".")) ?? 0
        if price > 0 {
            input.ticketTypes = [.init(name: "Ticket", priceCents: Int((price * 100).rounded()), quantity: input.capacity)]
        }
        do {
            _ = try await session.withAccess { token in
                try await session.api.createCommunityEvent(communityId: communityId, input: input, token: token)
            }
            onCreated()
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

// MARK: - Meine Tickets

/// Alle eigenen Tickets über alle Communities; ein Tipp öffnet das Event mit dem QR-Code.
struct MyEventTicketsView: View {
    @Environment(SessionStore.self) private var session

    @State private var tickets: [EventTicket] = []
    @State private var loaded = false
    @State private var errorText: String?

    var body: some View {
        List {
            if let errorText {
                Section { Text(errorText).foregroundStyle(.red) }
            }
            if loaded && tickets.isEmpty {
                Text("Du hast noch keine Tickets.").foregroundStyle(Theme.muted)
            }
            ForEach(tickets) { ticket in
                NavigationLink {
                    CommunityEventDetailView(eventId: ticket.eventId) {}
                } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(ticket.event?.title ?? "Event").font(.body.weight(.semibold))
                        Text(EventFormat.when(ISODate.parse(ticket.event?.startsAt)))
                            .font(.subheadline)
                            .foregroundStyle(Theme.muted)
                        Text(ticketLine(ticket))
                            .font(.caption)
                            .foregroundStyle(ticket.event?.cancelled == true ? .red : Theme.muted)
                    }
                    .padding(.vertical, 2)
                }
            }
        }
        .navigationTitle("Meine Tickets")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
    }

    private func ticketLine(_ ticket: EventTicket) -> String {
        if ticket.event?.cancelled == true { return "Event abgesagt" }
        let name = ticket.ticketTypeName ?? "Ticket"
        switch ticket.status {
        case "pending": return "\(name) · Zahlung offen"
        case "used": return "\(name) · eingelassen"
        default: return "\(name) · \(EventFormat.euros(ticket.priceCents))"
        }
    }

    private func load() async {
        do {
            tickets = try await session.withAccess { token in try await session.api.myEventTickets(token: token) }
            errorText = nil
        } catch {
            errorText = AppError.displayText(for: error)
        }
        loaded = true
    }
}
