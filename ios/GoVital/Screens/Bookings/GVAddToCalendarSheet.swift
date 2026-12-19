import EventKit
import EventKitUI
import SwiftUI

/// Vorausgefüllter System-Dialog „Ereignis hinzufügen“. Seit iOS 17 läuft er außerhalb der App und braucht keinen
/// Kalenderzugriff; der Nutzer sieht den Eintrag und speichert ihn selbst.
struct GVAddToCalendarSheet: UIViewControllerRepresentable {
    let title: String
    let start: Date
    let end: Date
    var location: String?
    var notes: String?
    var onDone: () -> Void = {}

    func makeCoordinator() -> Coordinator { Coordinator(onDone: onDone) }

    func makeUIViewController(context: Context) -> EKEventEditViewController {
        let store = EKEventStore()
        let event = EKEvent(eventStore: store)
        event.title = title
        event.startDate = start
        event.endDate = end
        event.location = location
        event.notes = notes
        let controller = EKEventEditViewController()
        controller.eventStore = store
        controller.event = event
        controller.editViewDelegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ uiViewController: EKEventEditViewController, context: Context) {}

    final class Coordinator: NSObject, EKEventEditViewDelegate {
        let onDone: () -> Void

        init(onDone: @escaping () -> Void) { self.onDone = onDone }

        func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) {
            onDone()
        }
    }
}

extension GVAddToCalendarSheet {
    /// Eintrag für eine Buchung. nil, wenn Start oder Ende fehlen.
    init?(booking: GVBooking, onDone: @escaping () -> Void) {
        guard let start = booking.startDate, let end = booking.endDate else { return nil }
        let host = booking.host.map { " mit \($0.name)" } ?? ""
        self.init(title: "\(booking.type.title)\(host)",
                  start: start,
                  end: end,
                  location: booking.type.isOnline ? (booking.meetingLink?.absoluteString ?? "Online") : booking.place,
                  notes: booking.communityName.isEmpty ? nil : "Über \(booking.communityName) gebucht.",
                  onDone: onDone)
    }
}
