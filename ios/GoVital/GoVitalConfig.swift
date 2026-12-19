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

    /// Websites von GoVital (Community-Seite und Profil, „Über GoVital“). Fest in der App, kein Server-Feld.
    /// Bewusst ohne Query-Parameter (kein Tracking); geöffnet im SFSafariViewController.
    static let websites: [GVWebsite] = [
        GVWebsite(title: "GoVital", host: "www.govital.care"),
        GVWebsite(title: "Sutiflor", host: "www.sutiflor.com")
    ]
}

/// Schalter für Funktionen der GoVital-App. Zum Wiedereinschalten den Wert hier ändern.
enum GoVitalFeatures {
    /// Anmeldung per Handynummer und SMS-Code auf dem Willkommensbildschirm. Aus: nur E-Mail-Anmeldung.
    static let phoneLogin = false
    /// Antippbare Kacheln in der Admin-Übersicht mit Detaillisten. Aus: Übersicht wie bisher.
    static let insightsDrilldown = true
    /// GoVital nur auf Einladung: Code-Eingabe und QR-Scanner auf dem Willkommensbildschirm, Links govital://j/<code>,
    /// „Zugang anfragen“, Einladungen im Profil (Admins) und „Jemanden einladen“ (Mitglieder).
    /// Aus: Willkommen und Beitritt wie bisher, Links werden ignoriert.
    static let inviteOnly = true
    /// Einführung beim ersten Öffnen der Tabs (je Konto einmal), einmalige Tipp-Blasen und im Profil
    /// „Einführung erneut ansehen“. Aus: nichts davon, der Passwort-Hinweis kommt wie bisher sofort.
    static let onboardingTutorial = true
}

/// Eine Website aus der App-Konfiguration. Die URL besteht nur aus https und Host, ohne Pfad und Parameter.
struct GVWebsite: Identifiable, Hashable {
    let title: String
    let host: String

    var id: String { host }

    var url: URL? {
        var components = URLComponents()
        components.scheme = "https"
        components.host = host
        return components.url
    }
}
