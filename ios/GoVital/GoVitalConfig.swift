import Foundation

/// Feste Einstellungen der GoVital-App. Die Community-ID kommt aus dem Build-Setting GOVITAL_COMMUNITY_ID
/// (über Info.plist, Schlüssel "GoVitalCommunityID"). Hier stehen keine Zugangsdaten.
enum GoVitalConfig {
    static let communityId: String = {
        let raw = Bundle.main.object(forInfoDictionaryKey: "GoVitalCommunityID") as? String ?? ""
        return raw.trimmingCharacters(in: .whitespacesAndNewlines)
    }()

    /// Anzeigename, solange der Server noch keinen Namen geliefert hat.
    static let displayName = "GoVital"
}
