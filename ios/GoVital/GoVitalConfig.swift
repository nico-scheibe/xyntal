import Foundation

/// Feste Einstellungen der GoVital-App. Die Standard-Community-ID kommt aus dem Build-Setting GOVITAL_COMMUNITY_ID
/// (über Info.plist, Schlüssel "GoVitalCommunityID"). Hier stehen keine Zugangsdaten.
enum GoVitalConfig {
    static let communityId: String = {
        let raw = Bundle.main.object(forInfoDictionaryKey: "GoVitalCommunityID") as? String ?? ""
        return raw.trimmingCharacters(in: .whitespacesAndNewlines)
    }()

    /// Marke (GOVITAL_BRAND_ID, Schlüssel "GoVitalBrandID"): alle Communitys dieser Marke stehen im Wechsler.
    /// Leer oder vom Server unbekannt: nur die Community von oben.
    static let brandId: String = {
        let raw = Bundle.main.object(forInfoDictionaryKey: "GoVitalBrandID") as? String ?? ""
        return raw.trimmingCharacters(in: .whitespacesAndNewlines)
    }()

    /// Anzeigename, solange der Server noch keinen Namen geliefert hat.
    static let displayName = "GoVital"
}
