import SwiftUI

/// „Meine Termine“: kommende und vergangene eigene Buchungen über alle Communitys, mit Status, Meeting-Link,
/// Verschieben und Absagen.
struct GoVitalMyBookingsView: View {
    /// Ziel für das Verschieben-Blatt (Buchung plus Buchungs-Info ihrer Community).
    struct RescheduleTarget: Identifiable {
        let booking: GVBooking
        let info: GVBookingInfo
        var id: String { booking.id }
    }

    @Environment(SessionStore.self) private var session

    @State private var upcoming = true
    @State private var bookings: [GVBooking] = []
    @State private var loaded = false
    @State private var missingRoute = false
    @State private var busyId: String?
    @State private var errorText: String?
    @State private var loadGeneration = 0
    @State private var rescheduling: RescheduleTarget?

    var body: some View {
        ScrollView {
            GVMyBookingsContent(upcoming: $upcoming, bookings: bookings, loaded: loaded, missingRoute: missingRoute,
                                busyId: busyId, errorText: errorText,
                                onReschedule: { booking in Task { await openReschedule(booking) } }) { booking in
                Task { await cancel(booking) }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .reservesBottomBar()
        .background(GVBackground())
        .navigationTitle("Meine Termine")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: upcoming) { await load() }
        .sheet(item: $rescheduling) { target in
            GVBookingRescheduleFlow(communityId: target.booking.communityId, info: target.info, booking: target.booking,
                                    onMoved: { _ in Task { await load() } },
                                    onStale: { text in
                                        Task {
                                            await load()
                                            errorText = text
                                        }
                                    })
        }
    }

    /// Lädt die Buchungs-Info der Community (Terminart, Zeitzone, Frist) und öffnet dann das Verschieben.
    private func openReschedule(_ booking: GVBooking) async {
        let id = booking.communityId
        guard !id.isEmpty else { return }
        busyId = booking.id
        defer { busyId = nil }
        do {
            let info = try await session.withAccess { token in
                try await session.api.goVitalBookingInfo(communityId: id, token: token)
            }
            guard let info else {
                errorText = AppError.genericMessage
                return
            }
            errorText = nil
            rescheduling = RescheduleTarget(booking: booking, info: info)
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func load() async {
        loadGeneration += 1
        let current = loadGeneration
        let scope = upcoming
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalMyBookings(upcoming: scope, token: token)
            }
            guard current == loadGeneration else { return }
            missingRoute = result == nil
            bookings = (result ?? []).sorted {
                scope ? ($0.startDate ?? .distantFuture) < ($1.startDate ?? .distantFuture)
                      : ($0.startDate ?? .distantPast) > ($1.startDate ?? .distantPast)
            }
            errorText = nil
            loaded = true
        } catch is CancellationError {
            return
        } catch {
            guard current == loadGeneration else { return }
            errorText = AppError.displayText(for: error)
            loaded = true
        }
    }

    private func cancel(_ booking: GVBooking) async {
        busyId = booking.id
        defer { busyId = nil }
        do {
            _ = try await session.withAccess { token in
                try await session.api.goVitalCancelBooking(bookingId: booking.id, token: token)
            }
            errorText = nil
            await load()
        } catch is CancellationError {
            return
        } catch let error as AppError where error.isGoVitalCancelTooLate {
            // Die Frist steht in der Buchungs-Info der Community.
            let id = booking.communityId
            let info = id.isEmpty ? nil : try? await session.withAccess { token in
                try await session.api.goVitalBookingInfo(communityId: id, token: token)
            }
            let text = AppError.goVitalTooLateText(hours: (info ?? nil)?.cancelHours, hostName: booking.host?.firstName)
            await load()
            errorText = text
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Inhalt von „Meine Termine“ ohne Laden, damit er sich auch in der Vorschau prüfen lässt.
struct GVMyBookingsContent: View {
    @Binding var upcoming: Bool
    let bookings: [GVBooking]
    let loaded: Bool
    var missingRoute = false
    var busyId: String?
    var errorText: String?
    var onReschedule: (GVBooking) -> Void = { _ in }
    let onCancel: (GVBooking) -> Void

    @State private var confirmCancel: GVBooking?
    @State private var toast: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Picker("Zeitraum", selection: $upcoming) {
                Text("Kommend").tag(true)
                Text("Vergangen").tag(false)
            }
            .pickerStyle(.segmented)

            if let errorText { GVErrorCard(text: errorText) }

            if missingRoute {
                GVEmptyState(text: "Termine kommen bald.", symbol: "calendar.badge.clock",
                             detail: "Sobald du hier Termine buchen kannst, siehst du sie an dieser Stelle.")
            } else if !loaded {
                ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity).padding(.top, 40)
            } else if bookings.isEmpty {
                GVEmptyState(text: upcoming ? "Du hast gerade keine Termine geplant." : "Noch keine vergangenen Termine.",
                             symbol: "calendar",
                             detail: upcoming ? "Auf dem Start-Tab kannst du einen Termin buchen." : nil)
            } else {
                LazyVStack(spacing: 12) {
                    ForEach(bookings) { booking in
                        VStack(alignment: .leading, spacing: 12) {
                            GVBookingRow(booking: booking, showsCommunity: true)
                            if booking.status == "confirmed", booking.type.isOnline, let url = booking.meetingLink,
                               (booking.endDate ?? .distantFuture) > .now {
                                GVMeetingLinkRow(url: url, toast: $toast)
                            }
                            if booking.isOpen, let canReschedule = booking.canReschedule,
                               (booking.startDate ?? .distantPast) > .now {
                                Button {
                                    onReschedule(booking)
                                } label: {
                                    Label("Termin verschieben", systemImage: "calendar.badge.clock")
                                }
                                .buttonStyle(GVGlassButtonStyle())
                                .disabled(!canReschedule || busyId != nil)
                                if !canReschedule {
                                    Text(AppError.goVitalTooLateText(hours: nil, hostName: booking.host?.firstName))
                                        .font(GVStyle.font(13))
                                        .foregroundStyle(Color(hex: 0xE58A85))
                                }
                            }
                            if booking.canCancel && booking.isOpen {
                                Button(role: .destructive) {
                                    confirmCancel = booking
                                } label: {
                                    if busyId == booking.id {
                                        ProgressView()
                                    } else {
                                        Text(booking.status == "pending" ? "Anfrage zurückziehen" : "Termin absagen")
                                    }
                                }
                                .font(GVStyle.font(15, .semibold))
                                .foregroundStyle(Color(hex: 0xE58A85))
                                .frame(maxWidth: .infinity, minHeight: 40)
                                .disabled(busyId != nil)
                            }
                        }
                        .gvGlassCard(cornerRadius: 20)
                    }
                }
            }
        }
        .confirmationDialog(confirmCancel?.status == "pending" ? "Anfrage zurückziehen?" : "Termin absagen?",
                            isPresented: Binding(get: { confirmCancel != nil }, set: { if !$0 { confirmCancel = nil } }),
                            titleVisibility: .visible,
                            presenting: confirmCancel) { booking in
            Button(booking.status == "pending" ? "Zurückziehen" : "Absagen", role: .destructive) { onCancel(booking) }
            Button("Behalten", role: .cancel) {}
        } message: { booking in
            Text("\(booking.type.title), \(GVBookingFormat.range(booking.startDate, booking.endDate))")
        }
        .gvToast($toast)
    }
}

/// Eine Buchung als Zeile: Terminart, Zeit, Ort, Gegenüber und Status.
struct GVBookingRow: View {
    let booking: GVBooking
    var showsCommunity = false
    /// Admins sehen das Mitglied (bzw. den Gast) statt des Gastgebers, dazu Quelle, Telefon und Antworten.
    var showsMember = false
    /// Fragetexte je Frage-ID, falls der Server zu den Antworten keine Texte mitschickt.
    var questionLabels: [String: String] = [:]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(booking.type.title)
                        .font(GVStyle.font(17, .bold, relativeTo: .headline))
                        .foregroundStyle(booking.isOpen ? GVStyle.text : GVStyle.muted)
                    if showsCommunity, !booking.communityName.isEmpty {
                        Text(booking.communityName)
                            .font(GVStyle.font(12, .bold, relativeTo: .caption))
                            .foregroundStyle(GVStyle.accent)
                    }
                }
                Spacer(minLength: 8)
                GVBookingStatusBadge(status: booking.status)
            }
            Label(GVBookingFormat.range(booking.startDate, booking.endDate), systemImage: "calendar")
                .font(GVStyle.font(15, .medium))
                .foregroundStyle(GVStyle.text)
            GVBookingMetaRow(durationMin: booking.type.durationMin, online: booking.type.isOnline, location: booking.type.location)
            if showsMember, let name = booking.bookerName {
                HStack(spacing: 8) {
                    AvatarView(name: name, avatar: booking.member?.avatar, size: 26)
                    Text(name)
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                    if booking.member == nil && booking.guest != nil {
                        GVBadge(text: "Gast", color: GVStyle.muted)
                    }
                    if let source = booking.source {
                        GVBadge(text: source == "link" ? "Link" : "App", color: source == "link" ? GVStyle.accent : GVStyle.muted)
                            .accessibilityLabel(source == "link" ? "Über den Link gebucht" : "In der App gebucht")
                    }
                }
                if let email = booking.guest?.email {
                    Label(email, systemImage: "envelope")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                        .lineLimit(1)
                        .textSelection(.enabled)
                }
                if let phone = booking.phone ?? booking.guest?.phone {
                    Label(phone, systemImage: "phone")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                        .textSelection(.enabled)
                }
            } else if let host = booking.host {
                Text("mit \(host.name)")
                    .font(GVStyle.font(14))
                    .foregroundStyle(GVStyle.muted)
            }
            if showsMember, let note = booking.note {
                Text("„\(note)“")
                    .font(GVStyle.font(14))
                    .foregroundStyle(GVStyle.text.opacity(0.85))
                    .lineLimit(4)
            }
            if showsMember, !booking.answers.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(booking.answers, id: \.questionId) { answer in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(answer.label ?? questionLabels[answer.questionId] ?? "Antwort")
                                .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                                .foregroundStyle(GVStyle.muted)
                            Text(answer.value)
                                .font(GVStyle.font(14))
                                .foregroundStyle(GVStyle.text.opacity(0.9))
                                .lineLimit(6)
                        }
                    }
                }
                .padding(.top, 2)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

#Preview("Meine Termine") {
    struct Demo: View {
        @State private var upcoming = true
        var body: some View {
            NavigationStack {
                ScrollView {
                    GVMyBookingsContent(upcoming: $upcoming, bookings: GVBookingPreviewData.bookings, loaded: true) { _ in }
                        .padding(18)
                }
                .background(GVBackground())
                .navigationTitle("Meine Termine")
                .navigationBarTitleDisplayMode(.inline)
            }
        }
    }
    return Demo().preferredColorScheme(.dark)
}

#Preview("Meine Termine – leer") {
    GVMyBookingsContent(upcoming: .constant(true), bookings: [], loaded: true) { _ in }
        .padding(18)
        .background(GVBackground())
        .preferredColorScheme(.dark)
}
