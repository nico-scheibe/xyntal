import Foundation

enum AppConfig {
    /// Vorschlag für die Bundle-ID. Auch als PRODUCT_BUNDLE_IDENTIFIER im Xcode-Projekt gesetzt.
    /// Bitte bei Bedarf in Xcode unter Target > Signing & Capabilities ändern (und hier anpassen).
    static let bundleIdentifier = "de.xyntal.app"

    /// Eigener Server (derselbe, den auch die Desktop-App nutzt). Hier keine Zugangsdaten eintragen.
    static let apiBaseURL = URL(string: "https://api.xyntal.de")!

    /// App Group für App und Widget (Aufgaben-Zwischenspeicher). Platzhalter: muss in Xcode unter
    /// Signing & Capabilities > App Groups für beide Targets eingerichtet werden (siehe ios/XyntalWidgets/README.md).
    /// Solange sie fehlt, liegt der Zwischenspeicher in Application Support und das Widget bleibt leer.
    static let appGroupIdentifier = "group.com.xyntal.app"
}
