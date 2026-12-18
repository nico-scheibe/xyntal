import Foundation

/// App-weites Signal: ein Event einer Community wurde angelegt, geändert, dupliziert, abgesagt
/// oder die eigene Teilnahme (Zusage, Ticket) hat sich geändert. Start- und Events-Tab laden daraufhin ihre Liste neu.
extension Notification.Name {
    static let gvEventsChanged = Notification.Name("GoVital.eventsChanged")
}

enum GVEventSignals {
    /// Schlüssel in userInfo: die Community-Id des geänderten Events.
    static let communityIdKey = "communityId"

    @MainActor
    static func postChanged(communityId: String) {
        NotificationCenter.default.post(name: .gvEventsChanged, object: nil,
                                        userInfo: [communityIdKey: communityId])
    }

    /// Betrifft das Signal die angegebene Community? Ohne Id im Signal: ja (lieber einmal zu viel laden).
    static func concerns(_ notification: Notification, communityId: String) -> Bool {
        guard let id = notification.userInfo?[communityIdKey] as? String else { return true }
        return id.caseInsensitiveCompare(communityId) == .orderedSame
    }
}
