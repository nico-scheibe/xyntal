import Foundation

// Modelle für eine Community, in der du Mitglied bist: GET /communities/:id (deine Rechte und Kanäle)
// und GET /channels/:id/posts (Beiträge). Felder außer den IDs werden tolerant gelesen (siehe Messaging.swift).

/// Antwort von GET /communities/:id für Mitglieder: ob du moderieren darfst und die Kanäle, die du lesen darfst.
struct MemberCommunity: Decodable {
    /// Ein Kanal ohne „#“. canPost gilt nur für diesen Kanal, nicht für die ganze Community.
    struct Channel: Decodable, Identifiable, Hashable {
        let id: String
        var name: String
        var canPost: Bool
        /// Wer lesen und wer schreiben darf: "member", "moderator" oder "owner".
        /// nil, wenn der Server die Rolle nicht mitgeschickt hat. Dann wird sie beim Bearbeiten nicht überschrieben.
        var readRole: String?
        var postRole: String?
        /// Feine Rechte: Schlüssel (comment, attach, openFiles, links, polls, vote, react) → niedrigste Rolle.
        var permissions: [String: String]
        /// Schlüssel, die der Kanal selbst setzt. Der Rest folgt den Standard-Rechten der Community.
        var overrides: [String]
        /// Neue Beiträge anderer seit deinem letzten Besuch (höchstens 99).
        var unread: Int
        /// Was du hier darfst, gleiche Schlüssel. Fehlt ein Schlüssel (älterer Server), gilt er als erlaubt.
        var abilities: [String: Bool]
        /// Darstellung als Bereich (GoVital): Farbe als #RRGGBB, SF-Symbol und kurze Beschreibung.
        /// Ältere Server schicken sie nicht; dann nil bzw. leer.
        var color: String?
        var icon: String?
        var description: String

        func can(_ key: String) -> Bool { abilities[key] ?? true }

        private enum CodingKeys: String, CodingKey {
            case id, name, canPost, readRole, postRole, permissions, can, overrides, unread, color, icon, description
        }

        init(from decoder: Decoder) throws {
            let container = try decoder.container(keyedBy: CodingKeys.self)
            id = try container.decodeIdentifier(forKey: .id)
            name = (container.lenient(String.self, .name) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            canPost = container.lenient(Bool.self, .canPost) ?? false
            readRole = container.lenient(String.self, .readRole)
            postRole = container.lenient(String.self, .postRole)
            permissions = container.lenient([String: String].self, .permissions) ?? [:]
            abilities = container.lenient([String: Bool].self, .can) ?? [:]
            overrides = container.lenient(LossyArray<String>.self, .overrides)?.elements ?? []
            unread = clampedCount(container.lenient(Int.self, .unread))
            color = container.lenient(String.self, .color).nonEmptyText
            icon = container.lenient(String.self, .icon).nonEmptyText
            description = (container.lenient(String.self, .description) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        }
    }

    /// Moderatoren und Eigentümer: dürfen fremde Beiträge löschen und Umfragen schließen.
    var canManage: Bool
    /// Darf Umfragen starten. Ein eigenes Recht, auch wenn der Server es heute gleich canManage setzt.
    var canPoll: Bool
    /// Kanäle in der Reihenfolge des Servers. Leere Namen fallen weg.
    var channels: [Channel]
    /// Logo als data:image-Base64-String, oder leer. Die Innenansicht zeigt damit das aktuelle Logo.
    var avatar: String?
    /// Banner als data:image-Base64-String, oder leer. Nur in dieser Antwort, das Verzeichnis liefert keines.
    var banner: String?
    /// true nur für den Eigentümer. Steuert das „…“-Menü für Logo und Banner. Der Server prüft es bei jeder Änderung noch einmal.
    var canEdit: Bool
    /// Rolle, Regeln und Einstellungen der Community (geschlossene Communitys wie GoVital).
    var settings: Settings

    /// Was die App über Rolle und Regeln wissen muss. Admins bekommen mehr Felder als Mitglieder; fehlende bleiben leer.
    struct Settings: Decodable, Equatable {
        /// "owner" (Admin), "moderator" oder "member".
        var role: String
        var name: String
        var description: String
        var category: String
        var tags: [String]
        /// Darf die Community löschen (Gründer oder Xyntal-Team).
        var canDelete: Bool
        /// Standard-Rechte der Rolle „Mitglied“ (nur Admins bekommen sie).
        var defaultPermissions: [String: String]
        /// Deine Beiträge in dieser Community.
        var myPostCount: Int
        var welcomeMessage: String
        var rules: String
        var joinPolicy: String
        var status: String
        var statusReason: String
        var linksAdminsOnly: Bool
        var noMemberDms: Bool
        var joinQuestions: [String]
        var pendingRequests: Int
        var canApprove: Bool
        var canRemoveMembers: Bool
        var founder: Bool

        /// Ohne lesbare Angaben: einfaches Mitglied, keine Regeln.
        static let empty: Settings = {
            // swiftlint:disable:next force_try
            try! JSONDecoder().decode(Settings.self, from: Data("{}".utf8))
        }()

        var isAdmin: Bool { role == "owner" }
        var isPaused: Bool { status == "paused" }

        private enum CodingKeys: String, CodingKey {
            case role, name, description, category, tags, canDelete, defaultPermissions, myPostCount, welcomeMessage, rules, joinPolicy, status, statusReason, linksAdminsOnly, noMemberDms,
                 joinQuestions, pendingRequests, canApprove, canRemoveMembers, founder
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            role = c.lenient(String.self, .role) ?? "member"
            name = c.lenient(String.self, .name) ?? ""
            description = c.lenient(String.self, .description) ?? ""
            category = c.lenient(String.self, .category) ?? ""
            tags = c.lenient(LossyArray<String>.self, .tags)?.elements ?? []
            canDelete = c.lenient(Bool.self, .canDelete) ?? false
            defaultPermissions = c.lenient([String: String].self, .defaultPermissions) ?? [:]
            myPostCount = clampedCount(c.lenient(Int.self, .myPostCount))
            welcomeMessage = c.lenient(String.self, .welcomeMessage) ?? ""
            rules = c.lenient(String.self, .rules) ?? ""
            joinPolicy = c.lenient(String.self, .joinPolicy) ?? "open"
            status = c.lenient(String.self, .status) ?? "active"
            statusReason = c.lenient(String.self, .statusReason) ?? ""
            linksAdminsOnly = c.lenient(Bool.self, .linksAdminsOnly) ?? false
            noMemberDms = c.lenient(Bool.self, .noMemberDms) ?? false
            joinQuestions = c.lenient(LossyArray<String>.self, .joinQuestions)?.elements ?? []
            pendingRequests = clampedCount(c.lenient(Int.self, .pendingRequests))
            canApprove = c.lenient(Bool.self, .canApprove) ?? false
            canRemoveMembers = c.lenient(Bool.self, .canRemoveMembers) ?? false
            founder = c.lenient(Bool.self, .founder) ?? false
        }
    }

    private enum CodingKeys: String, CodingKey {
        case community, channels
    }

    private struct Info: Decodable {
        let canManage: Bool?
        let canPoll: Bool?
        let avatar: String?
        let banner: String?
        let canEdit: Bool?

        private enum CodingKeys: String, CodingKey {
            case canManage, canPoll, avatar, banner, canEdit
        }

        // Jedes Feld einzeln tolerant: Ein unlesbares Feld kostet nicht die anderen.
        init(from decoder: Decoder) throws {
            let container = try decoder.container(keyedBy: CodingKeys.self)
            canManage = container.lenient(Bool.self, .canManage)
            canPoll = container.lenient(Bool.self, .canPoll)
            avatar = container.lenient(String.self, .avatar)
            banner = container.lenient(String.self, .banner)
            canEdit = container.lenient(Bool.self, .canEdit)
        }
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let info = container.lenient(Info.self, .community)
        canManage = info?.canManage ?? false
        canPoll = info?.canPoll ?? false
        avatar = info?.avatar
        banner = info?.banner
        canEdit = info?.canEdit ?? false
        settings = container.lenient(Settings.self, .community) ?? .empty
        channels = (container.lenient(LossyArray<Channel>.self, .channels)?.elements ?? [])
            .filter { !$0.name.isEmpty }
    }
}

/// Reaktion unter einem Beitrag. mine: ob du sie gesetzt hast. names: bis zu 12 Namen in der Reihenfolge der Reaktionen.
struct ChannelReaction: Decodable, Hashable {
    var emoji: String
    var count: Int
    var mine: Bool
    var names: [String]

    private enum CodingKeys: String, CodingKey {
        case emoji, count, mine, names
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        emoji = container.lenient(String.self, .emoji) ?? ""
        count = max(0, container.lenient(Int.self, .count) ?? 0)
        mine = container.lenient(Bool.self, .mine) ?? false
        names = container.lenient(LossyArray<String>.self, .names)?.elements ?? []
    }
}

/// Ein Beitrag in einem Kanal. poll ist nil, wenn der Beitrag keine Umfrage hat.
struct ChannelPost: Decodable, Identifiable, Equatable {
    /// Die einzige Reaktion, die die App anbietet.
    static let likeEmoji = "👍"

    let id: String
    var author: String?
    /// Id des Autors. Ohne sie gibt es keine Meldung (die geht an den Autor).
    var authorId: String?
    /// true, wenn der Autor zum Xyntal-Team gehört. Das Abzeichen „Team“ hängt daran.
    var authorIsTeam: Bool
    /// true, wenn du der Autor bist.
    var mine: Bool
    var body: String
    var createdAt: String?
    var reactions: [ChannelReaction]
    var attachments: [Attachment]
    var poll: CommunityPoll?
    /// Kommentare unter dem Beitrag (Server: commentCount).
    var commentCount: Int
    /// Anhänge, die du ohne das Recht „Anhänge öffnen“ nicht siehst.
    var hiddenAttachments: Int

    private enum CodingKeys: String, CodingKey {
        case id, author, authorId, authorIsTeam, mine, body, createdAt, reactions, attachments, poll, commentCount, hiddenAttachments
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIdentifier(forKey: .id)
        author = container.lenient(String.self, .author)
        authorId = container.lenient(String.self, .authorId)
        authorIsTeam = container.lenient(Bool.self, .authorIsTeam) ?? false
        mine = container.lenient(Bool.self, .mine) ?? false
        body = container.lenient(String.self, .body) ?? ""
        createdAt = container.lenient(String.self, .createdAt)
        reactions = container.lenient(LossyArray<ChannelReaction>.self, .reactions)?.elements ?? []
        attachments = container.lenient(LossyArray<Attachment>.self, .attachments)?.elements ?? []
        poll = container.lenient(CommunityPoll.self, .poll)
        commentCount = clampedCount(container.lenient(Int.self, .commentCount))
        hiddenAttachments = clampedCount(container.lenient(Int.self, .hiddenAttachments))
    }

    var authorName: String { author.nonEmptyText ?? "Mitglied" }
    var date: Date? { ISODate.parse(createdAt) }
    var images: [Attachment] { attachments.filter(\.isImage) }

    /// Alle Anhänge, die keine Bilder sind (Videos, Audio, PDFs). Videos stehen vorn, sonst in der Reihenfolge des Servers.
    var files: [Attachment] {
        let isVideo: (Attachment) -> Bool = { $0.mimeType?.lowercased().hasPrefix("video/") == true }
        let others = attachments.filter { !$0.isImage }
        return others.filter(isVideo) + others.filter { !isVideo($0) }
    }

    private var like: ChannelReaction? {
        reactions.first { $0.emoji == Self.likeEmoji && $0.count > 0 }
    }

    /// true, wenn du „Gefällt mir“ gesetzt hast.
    var likedByMe: Bool { like?.mine ?? false }

    /// Zeile unter dem Knopf, nur bei vorhandenen Reaktionen: „Gefällt Anna und 3 anderen“, „Gefällt dir und 2 anderen“.
    /// Ohne Reaktionen oder wenn nur du gefällt, nil. Die Zahl steht nie am Knopf, und es gibt keine Rangliste.
    var likeCaption: String? {
        guard let like else { return nil }
        if like.mine {
            let others = like.count - 1
            switch others {
            case ..<1: return nil
            case 1: return "Gefällt dir und einem anderen"
            default: return "Gefällt dir und \(others) anderen"
            }
        }
        let first = like.names.first ?? "Jemand"
        switch like.count {
        case 1: return "Gefällt \(first)"
        case 2: return "Gefällt \(first) und einem anderen"
        default: return "Gefällt \(first) und \(like.count - 1) anderen"
        }
    }
}

/// Antwort von GET /channels/:id/posts: { posts: [...] }.
struct ChannelPostsResult: Decodable {
    let posts: [ChannelPost]

    private enum CodingKeys: String, CodingKey {
        case posts
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        posts = container.lenient(LossyArray<ChannelPost>.self, .posts)?.elements ?? []
    }
}
