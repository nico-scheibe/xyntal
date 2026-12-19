import SwiftUI

/// Buchungsliste für Admins: offene Anfragen bestätigen oder ablehnen, kommende Termine absagen.
struct GoVitalBookingAdminListView: View {
    @Environment(SessionStore.self) private var session

    let communityId: String
    let zone: TimeZone
    /// Für die Fragetexte zu den Antworten.
    var types: [GVBookingType] = []

    @State private var filter: GVBookingAdminFilter = .pending
    @State private var bookings: [GVBooking] = []
    @State private var loaded = false
    @State private var busyId: String?
    @State private var errorText: String?
    @State private var loadGeneration = 0

    var body: some View {
        ScrollView {
            GVBookingAdminListContent(filter: $filter, bookings: bookings, loaded: loaded, busyId: busyId,
                                      errorText: errorText, zone: zone,
                                      questionLabels: Self.questionLabels(types)) { booking, action, reason in
                Task { await run(action, on: booking, reason: reason) }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .reservesBottomBar()
        .background(GVBackground())
        .navigationTitle("Buchungen")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: filter) { await load() }
    }

    static func questionLabels(_ types: [GVBookingType]) -> [String: String] {
        var labels: [String: String] = [:]
        for type in types {
            for question in type.questions { labels[question.id] = question.label }
        }
        return labels
    }

    private func load() async {
        loadGeneration += 1
        let current = loadGeneration
        let today = GVBookingFormat.dayString(.now, in: zone)
        let query: (status: String?, from: String?, to: String?)
        switch filter {
        case .pending: query = ("pending", today, nil)
        case .upcoming: query = (nil, today, nil)
        case .past: query = (nil, nil, today)
        }
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalCommunityBookings(communityId: communityId, status: query.status,
                                                               from: query.from, to: query.to, token: token)
            }
            guard current == loadGeneration else { return }
            let now = Date.now
            let list: [GVBooking]
            switch filter {
            case .pending:
                list = result.filter { $0.status == "pending" }
            case .upcoming:
                list = result.filter { ($0.endDate ?? .distantFuture) >= now }
            case .past:
                list = result.filter { ($0.endDate ?? .distantPast) < now }
            }
            bookings = list.sorted {
                filter == .past ? ($0.startDate ?? .distantPast) > ($1.startDate ?? .distantPast)
                                : ($0.startDate ?? .distantFuture) < ($1.startDate ?? .distantFuture)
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

    private func run(_ action: GVBookingAdminAction, on booking: GVBooking, reason: String?) async {
        busyId = booking.id
        defer { busyId = nil }
        do {
            _ = try await session.withAccess { token in
                switch action {
                case .confirm: return try await session.api.goVitalConfirmBooking(bookingId: booking.id, token: token)
                case .decline: return try await session.api.goVitalDeclineBooking(bookingId: booking.id, reason: reason, token: token)
                case .cancel: return try await session.api.goVitalCancelBooking(bookingId: booking.id, reason: reason, token: token)
                }
            }
            errorText = nil
            await load()
        } catch is CancellationError {
            return
        } catch {
            let text = (error as? AppError)?.isGoVitalCancelTooLate == true
                ? AppError.goVitalCancelTooLateText(hours: nil)
                : AppError.displayText(for: error)
            // Erst neu laden (z. B. nach 409 CONFLICT), dann die Meldung setzen, sonst löscht das Laden sie.
            await load()
            errorText = text
        }
    }
}

enum GVBookingAdminFilter: String, CaseIterable, Hashable {
    case pending, upcoming, past

    var title: String {
        switch self {
        case .pending: return "Offen"
        case .upcoming: return "Kommend"
        case .past: return "Vergangen"
        }
    }
}

enum GVBookingAdminAction {
    case confirm, decline, cancel
}

/// Inhalt der Buchungsliste ohne Laden (auch für die Vorschau).
struct GVBookingAdminListContent: View {
    @Binding var filter: GVBookingAdminFilter
    let bookings: [GVBooking]
    let loaded: Bool
    var busyId: String?
    var errorText: String?
    let zone: TimeZone
    var questionLabels: [String: String] = [:]
    /// Buchung, Aktion und optionaler Grund (nur bei Ablehnen/Absagen, höchstens 200 Zeichen).
    let onAction: (GVBooking, GVBookingAdminAction, String?) -> Void

    static let reasonLimit = 200

    @State private var pendingAction: (booking: GVBooking, action: GVBookingAdminAction)?
    @State private var reason = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Picker("Filter", selection: $filter) {
                ForEach(GVBookingAdminFilter.allCases, id: \.self) { Text($0.title).tag($0) }
            }
            .pickerStyle(.segmented)

            if let errorText { GVErrorCard(text: errorText) }

            if !loaded {
                ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity).padding(.top, 40)
            } else if bookings.isEmpty {
                GVEmptyState(text: emptyText, symbol: filter == .pending ? "tray" : "calendar")
            } else {
                LazyVStack(spacing: 12) {
                    ForEach(bookings) { booking in
                        VStack(alignment: .leading, spacing: 12) {
                            GVBookingRow(booking: booking, showsMember: true, questionLabels: questionLabels)
                            actions(for: booking)
                        }
                        .gvGlassCard(cornerRadius: 20)
                    }
                }
            }
        }
        // Alert statt Bestätigungsdialog, weil nur ein Alert ein Textfeld für den Grund erlaubt.
        .alert(dialogTitle,
               isPresented: Binding(get: { pendingAction != nil }, set: { if !$0 { pendingAction = nil } })) {
            TextField("Grund (optional)", text: $reason)
                .onChange(of: reason) { _, value in
                    if value.count > Self.reasonLimit { reason = String(value.prefix(Self.reasonLimit)) }
                }
            if let pending = pendingAction {
                Button(pending.action == .decline ? "Ablehnen" : "Absagen", role: .destructive) {
                    let text = String(reason.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Self.reasonLimit))
                    onAction(pending.booking, pending.action, text.isEmpty ? nil : text)
                }
            }
            Button("Zurück", role: .cancel) {}
        } message: {
            Text("\(pendingAction?.booking.bookerName ?? "Das Mitglied") bekommt eine Benachrichtigung. Einen Grund kannst du dazuschreiben (höchstens \(Self.reasonLimit) Zeichen).")
        }
    }

    private var emptyText: String {
        switch filter {
        case .pending: return "Keine offenen Anfragen. Alles erledigt."
        case .upcoming: return "Keine kommenden Termine."
        case .past: return "Noch keine vergangenen Termine."
        }
    }

    private var dialogTitle: String {
        pendingAction?.action == .decline ? "Anfrage ablehnen?" : "Termin absagen?"
    }

    @ViewBuilder
    private func actions(for booking: GVBooking) -> some View {
        let busy = busyId == booking.id
        let future = (booking.startDate ?? .distantPast) > .now
        if busy {
            ProgressView().tint(GVStyle.accent).frame(maxWidth: .infinity, minHeight: 44)
        } else if booking.status == "pending" {
            HStack(spacing: 10) {
                Button("Bestätigen") { onAction(booking, .confirm, nil) }
                    .buttonStyle(GVPrimaryButtonStyle())
                Button("Ablehnen") { reason = ""; pendingAction = (booking, .decline) }
                    .buttonStyle(GVGlassButtonStyle())
            }
            .disabled(busyId != nil)
        } else if booking.status == "confirmed" && future {
            Button("Termin absagen", role: .destructive) { reason = ""; pendingAction = (booking, .cancel) }
                .font(GVStyle.font(15, .semibold))
                .foregroundStyle(Color(hex: 0xE58A85))
                .frame(maxWidth: .infinity, minHeight: 40)
                .disabled(busyId != nil)
        }
    }
}

#Preview("Buchungen (Admin)") {
    struct Demo: View {
        @State private var filter: GVBookingAdminFilter = .upcoming
        var body: some View {
            NavigationStack {
                ScrollView {
                    GVBookingAdminListContent(filter: $filter, bookings: GVBookingPreviewData.bookings, loaded: true,
                                              zone: GVBookingFormat.defaultTimeZone) { _, _, _ in }
                        .padding(18)
                }
                .background(GVBackground())
                .navigationTitle("Buchungen")
                .navigationBarTitleDisplayMode(.inline)
            }
        }
    }
    return Demo().preferredColorScheme(.dark)
}
