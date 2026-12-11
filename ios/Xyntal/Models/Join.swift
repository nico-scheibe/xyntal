import Foundation

// Beitritt über einen Einladungslink (Server: communities/joinLinks.ts). Felder außer den IDs werden tolerant gelesen.

/// Die Community hinter einem Einladungslink, wie sie jeder sehen darf (auch ohne Konto).
struct JoinCommunity: Decodable, Equatable {
    let id: String
    var name: String
    var avatar: String?
    var banner: String?
    var welcomeMessage: String
    var rules: String
    /// "open": sofort drin. "approval": Fragen beantworten, dann warten.
    var joinPolicy: String
    /// "active", "paused" oder "locked".
    var status: String
    var questions: [String]

    var needsApproval: Bool { joinPolicy == "approval" }
    /// Name für Titel; leer wird „Community“.
    var displayName: String { name.isEmpty ? "Community" : name }

    private enum CodingKeys: String, CodingKey {
        case id, name, avatar, banner, welcomeMessage, rules, joinPolicy, status, questions
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIdentifier(forKey: .id)
        name = container.lenient(String.self, .name) ?? ""
        avatar = container.lenient(String.self, .avatar)
        banner = container.lenient(String.self, .banner)
        welcomeMessage = container.lenient(String.self, .welcomeMessage) ?? ""
        rules = container.lenient(String.self, .rules) ?? ""
        joinPolicy = container.lenient(String.self, .joinPolicy) ?? "open"
        status = container.lenient(String.self, .status) ?? "active"
        questions = container.lenient(LossyArray<String>.self, .questions)?.elements ?? []
    }
}

/// GET /join/:code. `state`: none, member, pending, declined oder banned (ohne Anmeldung immer none).
struct JoinPreview: Decodable {
    let community: JoinCommunity
    let state: String
}

/// POST /join/:code. `status`: member (sofort drin) oder pending (wartet auf Freigabe).
struct JoinResult: Decodable {
    let status: String
    let communityId: String
}

/// Eine eigene offene oder abgelehnte Beitrittsanfrage (GET /me/community-requests), für die Warteseite.
struct MyJoinRequest: Decodable, Identifiable {
    let id: String
    let status: String
    let community: JoinCommunity
}

/// Eine Beitrittsanfrage aus Sicht der Admins und Moderatoren (GET /communities/:id/join-requests).
/// Nur der Name, nie Nummer oder E-Mail.
struct JoinRequestEntry: Decodable, Identifiable, Equatable {
    struct Answer: Decodable, Equatable {
        let question: String
        let answer: String
    }

    let id: String
    var name: String
    var avatar: String?
    var answers: [Answer]
    var createdAt: String?
    var linkLabel: String

    private enum CodingKeys: String, CodingKey {
        case id, name, avatar, answers, createdAt, linkLabel
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIdentifier(forKey: .id)
        name = container.lenient(String.self, .name) ?? ""
        avatar = container.lenient(String.self, .avatar)
        answers = container.lenient(LossyArray<Answer>.self, .answers)?.elements ?? []
        createdAt = container.lenient(String.self, .createdAt)
        linkLabel = container.lenient(String.self, .linkLabel) ?? ""
    }
}

/// Ein Einladungslink einer Community (nur Admins).
struct InviteLink: Decodable, Identifiable, Equatable {
    let id: String
    let code: String
    var label: String
    var uses: Int
    var active: Bool

    /// Der Link zum Teilen. Öffnet die App oder, ohne App, die Seite mit dem Store-Link.
    var url: URL { InviteLinks.url(for: code) }

    private enum CodingKeys: String, CodingKey {
        case id, code, label, uses, active
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIdentifier(forKey: .id)
        code = try container.decode(String.self, forKey: .code)
        label = container.lenient(String.self, .label) ?? ""
        uses = clampedCount(container.lenient(Int.self, .uses))
        active = container.lenient(Bool.self, .active) ?? false
    }
}

/// Form und Erkennung der Einladungslinks: https://xyntal.com/j/<code> und xyntal://j/<code>.
enum InviteLinks {
    static let host = "xyntal.com"

    static func url(for code: String) -> URL {
        URL(string: "https://\(host)/j/\(code)") ?? URL(string: "https://\(host)")!
    }

    /// Codes sind 10 Zeichen aus Kleinbuchstaben und Ziffern ohne verwechselbare Zeichen (Server: joinLinks.ts).
    static func isCode(_ text: String) -> Bool {
        let allowed = CharacterSet(charactersIn: "abcdefghjkmnpqrstuvwxyz23456789")
        return (6...32).contains(text.count) && text.unicodeScalars.allSatisfy { allowed.contains($0) }
    }

    /// Liest den Code aus einem Link oder aus Text, der einen Link oder nur den Code enthält. nil, wenn keiner drin ist.
    static func code(in text: String) -> String? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if let url = URL(string: trimmed), let code = code(from: url) {
            return code
        }
        // Ein Link mitten im Text (z. B. aus einer WhatsApp-Nachricht kopiert).
        for word in trimmed.split(whereSeparator: { $0.isWhitespace }) {
            if let url = URL(string: String(word)), let code = code(from: url) {
                return code
            }
        }
        let lower = trimmed.lowercased()
        return isCode(lower) ? lower : nil
    }

    static func code(from url: URL) -> String? {
        let parts = url.pathComponents.filter { $0 != "/" }
        let candidate: String?
        switch url.scheme?.lowercased() {
        case "https", "http":
            guard let host = url.host?.lowercased(), host == Self.host || host == "www.\(Self.host)" else { return nil }
            candidate = parts.count == 2 && parts[0] == "j" ? parts[1] : nil
        case "xyntal":
            // xyntal://j/<code>: "j" ist der Host.
            candidate = url.host?.lowercased() == "j" ? parts.first : nil
        default:
            candidate = nil
        }
        guard let lower = candidate?.lowercased(), isCode(lower) else { return nil }
        return lower
    }
}
