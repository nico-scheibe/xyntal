import SwiftUI

/// „Meine Termine“: kommende und vergangene eigene Buchungen über alle Communitys, mit Status und Absagen.
struct GoVitalMyBookingsView: View {
    @Environment(SessionStore.self) private var session

    @State private var upcoming = true
    @State private var bookings: [GVBooking] = []
    @State private var loaded = false
    @State private var missingRoute = false
    @State private var busyId: String?
    @State private var errorText: String?
    @State private var loadGeneration = 0

    var body: some View {
        ScrollView {
            GVMyBookingsContent(upcoming: $upcoming, bookings: bookings, loaded: loaded, missingRoute: missingRoute,
                                busyId: busyId, errorText: errorText) { booking in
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
            let text = AppError.goVitalCancelTooLateText(hours: (info ?? nil)?.cancelHours)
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
    let onCancel: (GVBooking) -> Void

    @State private var confirmCancel: GVBooking?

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
    }
}

/// Eine Buchung als Zeile: Terminart, Zeit, Ort, Gegenüber und Status.
struct GVBookingRow: View {
    let booking: GVBooking
    var showsCommunity = false
    /// Admins sehen das Mitglied statt des Gastgebers.
    var showsMember = false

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
            if showsMember, let member = booking.member {
                HStack(spacing: 8) {
                    AvatarView(name: member.name, avatar: member.avatar, size: 26)
                    Text(member.name)
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.text)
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
