import SwiftUI
import UIKit

/// Design-Tokens der GoVital-App, abgestimmt auf das Marken-Logo: nachtblau-schwarzer Grund,
/// dunkle Karten, Gold als Hauptakzent, Weiß für Text und das Blatt-Grün nur sparsam (Erfolg, Mitglied, online).
enum GVStyle {
    // Grund: Verlauf von oben (#0A0C11) nach unten (#141821).
    static let background = Color(hex: 0x0A0C11)
    static let backgroundBottom = Color(hex: 0x141821)
    // Karten: #1A1E28 mit sehr feiner heller Kante.
    static let card = Color(hex: 0x1A1E28)
    static let cardStroke = Color.white.opacity(0.06)

    // Hauptakzent Gold wie der Ring im Logo: hell #F4D58D, Mitte #DFB664, tief #C9963B.
    static let accentLight = Color(hex: 0xF4D58D)
    static let accent = Color(hex: 0xDFB664)
    static let accentDeep = Color(hex: 0xC9963B)
    static let accentGradient = LinearGradient(colors: [accentLight, accentDeep], startPoint: .topLeading, endPoint: .bottomTrailing)
    /// Schrift und Symbole auf Gold-Flächen (Kontrast auf #C9963B ca. 7:1, auf #F4D58D ca. 13:1).
    static let onAccent = Color(hex: 0x1A1407)

    /// Blatt-Grün aus dem Logo, nur für Erfolg, „Mitglied“ und online.
    static let leaf = Color(hex: 0x5DBB46)

    /// Admin, „Empfohlen“ und Plus: das helle Champagner-Gold, damit es sich vom Akzent abhebt.
    static let gold = accentLight

    // Alte Namen aus der Mint-Zeit, auf die neuen Werte abgebildet, damit alle Ansichten mitziehen.
    static let mint = accent
    static let mintDeep = accentDeep
    static let mintGradient = accentGradient

    static let text = Color.white
    static let muted = Color.white.opacity(0.62)
    static let hairline = Color.white.opacity(0.10)

    // MARK: Schrift (Plus Jakarta Sans, im Bundle, per UIAppFonts registriert)

    enum Weight: String {
        case regular = "PlusJakartaSans-Regular"
        case medium = "PlusJakartaSans-Medium"
        case semibold = "PlusJakartaSans-SemiBold"
        case bold = "PlusJakartaSans-Bold"
    }

    /// Skaliert mit der Dynamischen Schrift relativ zum angegebenen Textstil.
    static func font(_ size: CGFloat, _ weight: Weight = .regular, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom(weight.rawValue, size: size, relativeTo: style)
    }

    /// Navigationsleisten und Tab-freie Bereiche bekommen die Hausschrift, auch in den geteilten Ansichten.
    static func applyAppearance() {
        // Akzent und Modus der geteilten Ansichten: Orange liegt dem Gold am nächsten. Wirkt nur im GoVital-Sandbox.
        AppAppearance.shared.mode = .dark
        AppAppearance.shared.accent = .orange

        let nav = UINavigationBarAppearance()
        nav.configureWithTransparentBackground()
        nav.backgroundEffect = UIBlurEffect(style: .systemUltraThinMaterialDark)
        nav.backgroundColor = UIColor(hex: 0x0A0C11).withAlphaComponent(0.55)
        if let title = UIFont(name: Weight.semibold.rawValue, size: 17) {
            nav.titleTextAttributes = [.font: UIFontMetrics(forTextStyle: .headline).scaledFont(for: title),
                                       .foregroundColor: UIColor.white]
        }
        if let large = UIFont(name: Weight.bold.rawValue, size: 32) {
            nav.largeTitleTextAttributes = [.font: UIFontMetrics(forTextStyle: .largeTitle).scaledFont(for: large),
                                            .foregroundColor: UIColor.white]
        }
        UINavigationBar.appearance().standardAppearance = nav
        UINavigationBar.appearance().scrollEdgeAppearance = nav
        UINavigationBar.appearance().compactAppearance = nav
    }
}

// MARK: - Hintergrund und Glas

/// Der nachtblau-schwarze Grund mit einem leisen goldenen Schein oben.
struct GVBackground: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [GVStyle.background, GVStyle.backgroundBottom], startPoint: .top, endPoint: .bottom)
            RadialGradient(colors: [GVStyle.accentDeep.opacity(0.14), .clear],
                           center: .topTrailing, startRadius: 10, endRadius: 420)
            RadialGradient(colors: [GVStyle.accent.opacity(0.04), .clear],
                           center: .bottomLeading, startRadius: 10, endRadius: 380)
        }
        .ignoresSafeArea()
    }
}

/// Karte: dunkle Fläche #1A1E28, feine helle Kante, großer Radius.
struct GVGlassCard: ViewModifier {
    var cornerRadius: CGFloat = 22
    var padding: CGFloat = 16

    func body(content: Content) -> some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(GVStyle.card, in: RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .strokeBorder(GVStyle.cardStroke, lineWidth: 1)
            )
    }
}

extension View {
    func gvGlassCard(cornerRadius: CGFloat = 22, padding: CGFloat = 16) -> some View {
        modifier(GVGlassCard(cornerRadius: cornerRadius, padding: padding))
    }

    /// Für die geteilten Listen und Formulare: eigener Grund statt Systemgrau.
    func gvScreenBackground() -> some View {
        scrollContentBackground(.hidden)
            .background(GVBackground())
    }
}

// MARK: - Knöpfe

/// Volle Breite, Gold-Verlauf, dunkle Schrift.
struct GVPrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(GVStyle.font(16, .bold, relativeTo: .headline))
            .foregroundStyle(GVStyle.onAccent)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(GVStyle.accentGradient, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .shadow(color: GVStyle.accentDeep.opacity(0.30), radius: 16, y: 6)
            .opacity(isEnabled ? (configuration.isPressed ? 0.85 : 1) : 0.45)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
    }
}

/// Volle Breite, dunkle Karte, helle Schrift.
struct GVGlassButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(GVStyle.font(16, .semibold, relativeTo: .headline))
            .foregroundStyle(GVStyle.text)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(GVStyle.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(GVStyle.cardStroke, lineWidth: 1))
            .opacity(isEnabled ? (configuration.isPressed ? 0.8 : 1) : 0.45)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
    }
}

// MARK: - Marke

/// Das Blatt aus dem App-Icon als Form im Einheitsquadrat.
struct GVLeafShape: Shape {
    func path(in rect: CGRect) -> Path {
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            // Das Icon ist in CoreGraphics (y nach oben) gezeichnet, hier y nach unten.
            CGPoint(x: rect.minX + x * rect.width, y: rect.minY + (1 - y) * rect.height)
        }
        var path = Path()
        path.move(to: p(0.26, 0.24))
        path.addCurve(to: p(0.76, 0.78), control1: p(0.16, 0.66), control2: p(0.42, 0.86))
        path.addCurve(to: p(0.26, 0.24), control1: p(0.86, 0.46), control2: p(0.58, 0.16))
        path.closeSubpath()
        return path
    }
}

/// Logo: dunkle Kachel mit grünem Blatt, goldenem Schein und Schriftzug daneben (optional).
struct GVLogo: View {
    var size: CGFloat = 64
    var showsWordmark = false

    var body: some View {
        HStack(spacing: size * 0.22) {
            ZStack {
                RoundedRectangle(cornerRadius: size * 0.28, style: .continuous)
                    .fill(GVStyle.background)
                RoundedRectangle(cornerRadius: size * 0.28, style: .continuous)
                    .fill(RadialGradient(colors: [GVStyle.accentDeep.opacity(0.4), .clear],
                                         center: .center, startRadius: 0, endRadius: size * 0.6))
                GVLeafShape()
                    .fill(GVStyle.leaf)
                    .padding(size * 0.08)
            }
            .frame(width: size, height: size)
            .overlay(RoundedRectangle(cornerRadius: size * 0.28, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
            .shadow(color: GVStyle.accentDeep.opacity(0.30), radius: size * 0.25, y: size * 0.08)

            if showsWordmark {
                (Text("Go").foregroundStyle(GVStyle.text) + Text("Vital").foregroundStyle(GVStyle.accent))
                    .font(GVStyle.font(size * 0.45, .bold, relativeTo: .title))
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("GoVital")
    }
}

/// Kleines Abzeichen, z. B. „Admin“ in Gold.
struct GVBadge: View {
    let text: String
    var color: Color = GVStyle.gold

    var body: some View {
        Text(text)
            .font(GVStyle.font(11, .bold, relativeTo: .caption2))
            .foregroundStyle(color)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(color.opacity(0.14), in: Capsule())
            .overlay(Capsule().strokeBorder(color.opacity(0.4), lineWidth: 1))
    }
}

/// Abschnittstitel über Karten.
struct GVSectionTitle: View {
    let title: String
    var action: (title: String, run: () -> Void)? = nil

    var body: some View {
        HStack {
            Text(title)
                .font(GVStyle.font(18, .bold, relativeTo: .title3))
                .foregroundStyle(GVStyle.text)
            Spacer()
            if let action {
                Button(action.title, action: action.run)
                    .font(GVStyle.font(14, .semibold, relativeTo: .subheadline))
                    .foregroundStyle(GVStyle.accent)
            }
        }
        .accessibilityAddTraits(.isHeader)
    }
}
