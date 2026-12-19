import SwiftUI
import UIKit

/// Farben und Symbole für Bereiche (Kanäle) und die Arten von Events.
enum GVAreaPalette {
    /// Die Vorgaben zum Auswählen, passend zum Logo: Gold, Champagner, Bronze, Nachtblau, Blattgrün, Weinrot, Stahlgrau.
    /// Früher gespeicherte Farben außerhalb der Liste bleiben gültig und werden weiter angezeigt.
    static let colors: [String] = [
        "#DFB664", "#F1DDB0", "#B07A3B", "#7C9BD6",
        "#5DBB46", "#C9677A", "#8A93A6"
    ]

    /// Ersatz in den Markenfarben (Gold-Töne und gedämpftes Blatt-Grün), stabil je Kanal-Id.
    /// Gilt nur für Kanäle ohne eigene Farbe; von Admins gewählte Farben bleiben unverändert.
    private static let fallbackColors: [String] = ["#DFB664", "#C9963B", "#F4D58D", "#8FB57A"]

    /// Passende SF Symbols für eine Gesundheits-Community.
    static let icons: [String] = [
        "leaf.fill", "heart.fill", "figure.run", "figure.mind.and.body",
        "fork.knife", "drop.fill", "bed.double.fill", "brain.head.profile",
        "dumbbell.fill", "sun.max.fill", "bubble.left.and.bubble.right.fill", "megaphone.fill",
        "calendar", "star.fill", "lightbulb.fill", "trophy.fill"
    ]

    static func color(for channel: MemberCommunity.Channel) -> Color {
        if let hex = channel.color, let color = Color(gvHex: hex) { return color }
        return Color(gvHex: fallbackColors[stableIndex(channel.id, count: fallbackColors.count)]) ?? GVStyle.mint
    }

    /// Schrift/Symbol auf einer Fläche dieser Farbe: dunkel auf hellen Tönen, Weiß auf dunklen (Nachtblau, Weinrot).
    /// Gewählt wird, was den höheren WCAG-Kontrast hat.
    static func contentColor(onHex hex: String) -> Color {
        var raw = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if raw.hasPrefix("#") { raw.removeFirst() }
        guard raw.count == 6, let value = UInt32(raw, radix: 16) else { return GVStyle.onAccent }
        let dark = AccentContrast.contrast(0x1A1407, value)
        let white = AccentContrast.contrast(0xFFFFFF, value)
        return dark >= white ? GVStyle.onAccent : .white
    }

    static func icon(for channel: MemberCommunity.Channel) -> String {
        if let icon = channel.icon, UIImage(systemName: icon) != nil { return icon }
        return "number"
    }

    private static func stableIndex(_ text: String, count: Int) -> Int {
        // Nicht hashValue: der ändert sich von Start zu Start.
        let sum = text.unicodeScalars.reduce(0) { ($0 &* 31 &+ Int($1.value)) & 0x7FFF_FFFF }
        return sum % max(count, 1)
    }
}

extension Color {
    /// #RRGGBB oder RRGGBB. nil bei allem anderen.
    init?(gvHex text: String) {
        var raw = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if raw.hasPrefix("#") { raw.removeFirst() }
        guard raw.count == 6, let value = UInt32(raw, radix: 16) else { return nil }
        self.init(red: Double((value >> 16) & 0xFF) / 255,
                  green: Double((value >> 8) & 0xFF) / 255,
                  blue: Double(value & 0xFF) / 255)
    }
}

/// Art eines Events. Der Server kennt dieselben Schlüssel; ohne Angabe gilt „meetup“.
enum GVEventKind: String, CaseIterable, Identifiable {
    case liveCall = "live_call"
    case workshop
    case meetup
    case challenge
    case hybrid

    var id: String { rawValue }

    init?(serverValue: String?) {
        guard let serverValue, let kind = GVEventKind(rawValue: serverValue) else { return nil }
        self = kind
    }

    var title: String {
        switch self {
        case .liveCall: return "Live-Call"
        case .workshop: return "Workshop"
        case .meetup: return "Präsenz"
        case .challenge: return "Challenge"
        case .hybrid: return "Hybrid"
        }
    }

    var symbol: String {
        switch self {
        case .liveCall: return "video.fill"
        case .workshop: return "hammer.fill"
        case .meetup: return "person.3.fill"
        case .challenge: return "flame.fill"
        case .hybrid: return "rectangle.2.swap"
        }
    }

    /// Wo das Event stattfindet: online, vor Ort oder beides.
    var place: GVEventPlace {
        switch self {
        case .liveCall: return .online
        case .meetup, .workshop: return .place
        case .challenge: return .online
        case .hybrid: return .both
        }
    }
}

enum GVEventPlace {
    case online, place, both
}

/// Adresse eines Titelbildes. Relative Pfade (/event-covers/<id>) gelten gegenüber dem API-Server. Nur https.
enum GVCover {
    static func url(_ text: String?) -> URL? {
        guard let text = text.nonEmptyText else { return nil }
        let resolved = URL(string: text, relativeTo: AppConfig.apiBaseURL)?.absoluteURL
        guard let resolved, resolved.scheme?.lowercased() == "https", isAPIHost(resolved) else { return nil }
        return resolved
    }

    /// Nur Bilder vom API-Server (gleiches Schema, gleicher Host, gleicher Port). Fremde Adressen werden nicht geladen.
    static func isAPIHost(_ url: URL) -> Bool {
        let api = AppConfig.apiBaseURL
        guard let host = url.host?.lowercased(), let apiHost = api.host?.lowercased(),
              let scheme = url.scheme?.lowercased(), let apiScheme = api.scheme?.lowercased() else { return false }
        return host == apiHost && scheme == apiScheme && (url.port ?? 443) == (api.port ?? 443)
    }
}

/// Lädt Titelbilder und Logos vom API-Server mit Anmeldung (Bearer-Token). Fremde Adressen lädt er nicht.
/// Zwischenspeicher nur im Speicher (höchstens ~60 MB dekodiert), beim Abmelden geleert. Ohne Weiterleitungen.
@MainActor
final class GVCoverLoader {
    static let shared = GVCoverLoader()

    private let urlSession = APIClient.makeSession()
    private let cache: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        cache.countLimit = 80
        cache.totalCostLimit = 60 * 1024 * 1024
        return cache
    }()
    private static let maxBytes = 6 * 1024 * 1024

    func cached(_ url: URL) -> UIImage? {
        cache.object(forKey: url.absoluteString as NSString)
    }

    func clear() {
        cache.removeAllObjects()
    }

    func image(for url: URL, session: SessionStore) async -> UIImage? {
        guard GVCover.isAPIHost(url) else { return nil }
        if let hit = cached(url) { return hit }
        do {
            let data = try await session.withAccess { token in try await self.fetch(url, token: token) }
            guard let image = UIImage(data: data) else { return nil }
            let pixels = Int(image.size.width * image.scale * image.size.height * image.scale)
            cache.setObject(image, forKey: url.absoluteString as NSString, cost: max(pixels, 1) * 4)
            return image
        } catch {
            return nil
        }
    }

    /// Lädt gestreamt und bricht ab, sobald mehr als 6 MB kommen (auch wenn Content-Length fehlt oder lügt).
    private func fetch(_ url: URL, token: String) async throws -> Data {
        var request = URLRequest(url: url)
        request.timeoutInterval = 30
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let (bytes, response) = try await urlSession.bytes(for: request)
        guard let http = response as? HTTPURLResponse else { throw AppError.network }
        if http.statusCode == 401 { throw AppError.unauthorized }
        guard (200..<300).contains(http.statusCode), http.expectedContentLength <= Int64(Self.maxBytes) else {
            bytes.task.cancel()
            throw AppError.network
        }
        var data = Data()
        if http.expectedContentLength > 0 { data.reserveCapacity(Int(http.expectedContentLength)) }
        for try await byte in bytes {
            data.append(byte)
            if data.count > Self.maxBytes {
                bytes.task.cancel()
                throw AppError.network
            }
        }
        return data
    }
}

/// Titelbild: lokales Bild (Vorschau), sonst aus dem Netz, sonst ein Verlauf mit Symbol.
struct GVCoverImage: View {
    @Environment(SessionStore.self) private var session

    var urlString: String?
    var localImage: UIImage?
    var symbol: String = "calendar"
    var height: CGFloat = 160

    @State private var loaded: UIImage?

    var body: some View {
        Color.clear
            .frame(height: height)
            .frame(maxWidth: .infinity)
            .background {
                if let image = localImage ?? loaded {
                    Image(uiImage: image).resizable().scaledToFill()
                } else {
                    placeholder
                }
            }
            .clipped()
            .accessibilityHidden(true)
            .task(id: urlString) {
                guard localImage == nil, let url = GVCover.url(urlString), GVCover.isAPIHost(url) else {
                    loaded = nil
                    return
                }
                loaded = GVCoverLoader.shared.cached(url)
                if loaded == nil {
                    loaded = await GVCoverLoader.shared.image(for: url, session: session)
                }
            }
    }

    private var placeholder: some View {
        ZStack {
            LinearGradient(colors: [GVStyle.mintDeep.opacity(0.55), GVStyle.background],
                           startPoint: .topLeading, endPoint: .bottomTrailing)
            Image(systemName: symbol)
                .font(.system(size: height * 0.28, weight: .semibold))
                .foregroundStyle(GVStyle.mint.opacity(0.65))
        }
    }
}

/// Auswahl-Chip (Event-Art, Dauer, Farbe …).
struct GVChip: View {
    let title: String
    var symbol: String?
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if let symbol { Image(systemName: symbol).font(.system(size: 13, weight: .semibold)) }
                Text(title).font(GVStyle.font(14, .semibold, relativeTo: .subheadline))
            }
            .foregroundStyle(selected ? GVStyle.onAccent : GVStyle.text)
            .padding(.horizontal, 14)
            .frame(minHeight: 38)
            .background {
                if selected {
                    Capsule().fill(GVStyle.mintGradient)
                } else {
                    Capsule().fill(Color.white.opacity(0.07))
                }
            }
            .overlay(Capsule().strokeBorder(selected ? Color.clear : GVStyle.hairline, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
    }
}

/// Eingabefeld im Formular (auch mehrzeilig), Glas-Stil.
struct GVFormFieldStyle: ViewModifier {
    func body(content: Content) -> some View {
        content
            .font(GVStyle.font(16))
            .foregroundStyle(GVStyle.text)
            .tint(GVStyle.mint)
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
    }
}

extension View {
    func gvField() -> some View { modifier(GVFormFieldStyle()) }
}

/// Kleine Überschrift innerhalb einer Glas-Karte.
struct GVFieldLabel: View {
    let text: String
    var symbol: String?

    var body: some View {
        HStack(spacing: 6) {
            if let symbol {
                Image(systemName: symbol).foregroundStyle(GVStyle.mint).accessibilityHidden(true)
            }
            Text(text)
        }
        .font(GVStyle.font(13, .bold, relativeTo: .footnote))
        .foregroundStyle(GVStyle.muted)
        .textCase(.uppercase)
        .accessibilityAddTraits(.isHeader)
    }
}

/// Bilder vor dem Hochladen verkleinern und als JPEG kodieren.
enum GVImageEncoding {
    /// Längste Seite höchstens maxSide, Größe höchstens maxBytes. nil, wenn es nicht passt.
    static func jpeg(from image: UIImage, maxSide: CGFloat, maxBytes: Int) -> Data? {
        let size = image.size
        guard size.width > 0, size.height > 0 else { return nil }
        let scale = min(1, maxSide / max(size.width, size.height))
        let target = CGSize(width: (size.width * scale).rounded(), height: (size.height * scale).rounded())
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        let resized = UIGraphicsImageRenderer(size: target, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: target))
        }
        for quality in [0.82, 0.7, 0.55, 0.4] {
            if let data = resized.jpegData(compressionQuality: quality), data.count <= maxBytes {
                return data
            }
        }
        return nil
    }
}
