import SwiftUI

/// „Termin verschieben“ als Blatt: gleicher Kalender wie beim Buchen (bisheriger Termin markiert) → Zusammenfassung
/// alt/neu → „Termin verschoben“. Das Formular wird nicht noch einmal abgefragt.
struct GVBookingRescheduleFlow: View {
    @Environment(\.dismiss) private var dismiss

    let communityId: String
    let info: GVBookingInfo
    let booking: GVBooking
    /// Nach erfolgreichem Verschieben mit der neuen Buchung.
    let onMoved: (GVBooking) -> Void
    /// 409 ALREADY_CLOSED/CHANGED: das Blatt schließt sich, der Aufrufer zeigt den Text und lädt neu.
    var onStale: (String) -> Void = { _ in }

    enum Step: Hashable {
        case summary(GVBookingSlot, TimeZone)
        case done(GVBooking, TimeZone)
    }

    @State private var path: [Step] = []
    @State private var notice: String?
    @State private var reloadToken = 0

    private var hostZone: TimeZone { GVBookingFormat.timeZone(info.timeZone) }

    /// Terminart aus der Buchungs-Info; ist sie nicht mehr aktiv, reicht der Verweis in der Buchung.
    private var type: GVBookingType {
        info.types.first { $0.id == booking.type.id }
            ?? GVBookingType(id: booking.type.id, title: booking.type.title, durationMin: booking.type.durationMin,
                             mode: booking.type.mode, location: booking.type.location)
    }

    var body: some View {
        NavigationStack(path: $path) {
            GVBookingCalendarStep(communityId: communityId, type: type, hostZone: hostZone,
                                  hostFirstName: info.host?.firstName, notice: $notice, reloadToken: reloadToken,
                                  current: booking,
                                  banner: "Bisher: \(GVBookingFormat.range(booking.startDate, booking.endDate, in: .current))",
                                  title: "Termin verschieben") { slot, shownZone in
                notice = nil
                path.append(.summary(slot, shownZone))
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
            .navigationDestination(for: Step.self) { step in
                switch step {
                case .summary(let slot, let shownZone):
                    GVBookingRescheduleSummary(booking: booking, slot: slot, type: type, zone: shownZone,
                                               needsApproval: info.needsApproval(type), cancelHours: info.cancelHours,
                                               hostFirstName: booking.host?.firstName ?? info.host?.firstName) { result in
                        switch result {
                        case .moved(let moved):
                            onMoved(moved)
                            path.append(.done(moved, shownZone))
                        case .slotTaken(let text):
                            notice = text
                            reloadToken += 1
                            if !path.isEmpty { path.removeLast() }
                        case .stale(let text):
                            onStale(text)
                            dismiss()
                        }
                    }
                case .done(let moved, let shownZone):
                    GVBookingSuccessStep(booking: moved, communityId: communityId, info: info, zone: shownZone,
                                         headline: "Termin verschoben", showsActions: false) { dismiss() }
                }
            }
        }
        .tint(GVStyle.accent)
    }
}

/// Zusammenfassung beim Verschieben: alt durchgestrichen, neu fett darunter.
struct GVBookingRescheduleSummary: View {
    @Environment(SessionStore.self) private var session

    enum Result {
        case moved(GVBooking)
        case slotTaken(String)
        /// Termin abgesagt/abgelehnt oder inzwischen geändert: Liste neu laden.
        case stale(String)
    }

    let booking: GVBooking
    let slot: GVBookingSlot
    let type: GVBookingType
    let zone: TimeZone
    let needsApproval: Bool
    let cancelHours: Int
    let hostFirstName: String?
    let onResult: (Result) -> Void

    @State private var sending = false
    @State private var errorText: String?
    @State private var tooLate = false
    /// Verschieben geht für diesen Termin nicht mehr (Limit erreicht oder nicht verschiebbar).
    @State private var blocked = false

    private var late: Bool { tooLate || GVBookingSuccessStep.pastDeadline(booking, cancelHours: cancelHours) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 12) {
                    Text(type.title)
                        .font(GVStyle.font(17, .bold, relativeTo: .headline))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(2)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Bisher")
                            .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                            .foregroundStyle(GVStyle.muted)
                        Text(GVBookingFormat.range(booking.startDate, booking.endDate, in: zone))
                            .font(GVStyle.font(15))
                            .strikethrough()
                            .foregroundStyle(GVStyle.muted)
                    }
                    .accessibilityElement(children: .combine)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Neu")
                            .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                            .foregroundStyle(GVStyle.accent)
                        Text(GVBookingFormat.range(slot.startDate, slot.endDate, in: zone))
                            .font(GVStyle.font(17, .bold, relativeTo: .headline))
                            .foregroundStyle(GVStyle.text)
                    }
                    .accessibilityElement(children: .combine)
                    Label("Zeiten in: \(GVBookingFormat.zoneLabel(zone, at: slot.startDate ?? .now))", systemImage: "globe")
                        .font(GVStyle.font(13, .medium, relativeTo: .footnote))
                        .foregroundStyle(GVStyle.muted)
                }
                .gvGlassCard(cornerRadius: 22, padding: 18)
                .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(GVStyle.accent.opacity(0.3), lineWidth: 1))

                if let errorText, !late { GVErrorCard(text: errorText) }

                Button {
                    Task { await move() }
                } label: {
                    if sending {
                        ProgressView().tint(GVStyle.onAccent)
                    } else {
                        Text(needsApproval ? "Neue Zeit anfragen" : "Auf neue Zeit verschieben")
                    }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(sending || late || blocked)

                if late {
                    Text(AppError.goVitalTooLateText(hours: cancelHours, hostName: hostFirstName))
                        .font(GVStyle.font(13, .medium))
                        .foregroundStyle(Color(hex: 0xE58A85))
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle("Neue Zeit")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func move() async {
        sending = true
        defer { sending = false }
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalRescheduleBooking(bookingId: booking.id, start: slot.start, token: token)
            }
            errorText = nil
            var moved = result ?? booking
            if result == nil {
                moved.start = slot.start
                moved.end = slot.end
                moved.status = needsApproval ? "pending" : "confirmed"
            }
            onResult(.moved(moved))
        } catch is CancellationError {
            return
        } catch let error as AppError where error.isGoVitalSlotUnavailable {
            onResult(.slotTaken(AppError.displayText(for: error)))
        } catch let error as AppError where error.isGoVitalCancelTooLate {
            tooLate = true
        } catch let error as AppError where error.isGoVitalRescheduleLimit {
            blocked = true
            errorText = AppError.goVitalRescheduleLimitText(hostName: hostFirstName)
        } catch let error as AppError where error.isGoVitalNotMovable {
            blocked = true
            errorText = AppError.displayText(for: error)
        } catch let error as AppError where error.isGoVitalRescheduleStale {
            onResult(.stale(AppError.displayText(for: error)))
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}
