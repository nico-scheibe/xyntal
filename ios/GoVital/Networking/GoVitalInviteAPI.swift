import Foundation

/// „Nur auf Einladung“ (Server: communities/joinLinks.ts, communities/inviteOnly.ts, auth/emailCodeRoutes.ts).
/// Alle Antworten stecken in { data, error }. 404 auf die neuen Verwaltungsrouten heißt: älterer Server.
extension APIClient {
    static let goVitalInviteInvalidText = "Dieser Code funktioniert nicht. Prüf die Schreibweise oder frag nach einem neuen Code."
    static let goVitalInviteRateText = "Zu viele Versuche. Warte bitte 15 Minuten und versuch es dann noch mal."
    static let goVitalInviteOfflineText = "Keine Verbindung. Prüf dein Internet und versuch es noch mal."
    static let goVitalInviteRequiredText = "Für diese Community brauchst du eine Einladung."
    static let goVitalInviteOtherEmailText = "Diese Einladung gehört zu einer anderen E-Mail-Adresse. Melde dich mit dieser Adresse an oder frag nach einer neuen Einladung."
    static let goVitalInviteMailLimitText = "Du hast heute schon 20 Einladungen per E-Mail verschickt. Teile den Code direkt oder versuch es morgen wieder."
    static let goVitalInviteEmailText = "Diese E-Mail-Adresse sieht nicht vollständig aus."
    static let goVitalUnderageText = "GoVital ist ab 16 Jahren. Komm gern wieder, wenn es so weit ist."
    static let goVitalSignupCodeWrongText = "Der Code stimmt nicht. Prüf die E-Mail oder lass dir einen neuen schicken."
    static let goVitalMemberInviteLimitText = "Du hast 5 aktive Einladungen. Sobald eine abläuft oder aufgebraucht ist, kannst du eine neue erstellen."
    static let goVitalMemberInvitePausedText = "Einladungen durch Mitglieder sind gerade pausiert."

    /// Interne Platzhalter, nie angezeigt.
    static let goVitalInviteInvalidMarker = "govital.invite-invalid"
    static let goVitalInviteRateMarker = "govital.invite-rate"
    static let goVitalInviteAnswersMarker = "govital.invite-answers"

    // MARK: Code prüfen und einlösen

    /// GET /join/:code (öffentlich; mit Token zusätzlich state). Ungültig: .stale(goVitalInviteInvalidMarker), 429: .stale(goVitalInviteRateMarker).
    func goVitalInvitePreview(code: String, token: String?) async throws -> GVInvitePreview {
        let checked = try Self.validatedPathId(code)
        return try await send("join/\(checked)", token: token, as: GVInvitePreview.self,
                              mapFailure: { status, _, _ in
                                  switch status {
                                  case 404, 400: return .stale(APIClient.goVitalInviteInvalidMarker)
                                  case 429: return .stale(APIClient.goVitalInviteRateMarker)
                                  default: return nil
                                  }
                              },
                              maxBytes: APIClient.maxListResponseBytes)
    }

    /// POST /join/:code { answers? } → member oder pending. 400 ohne Antworten: .stale(goVitalInviteAnswersMarker).
    func goVitalRedeemInvite(code: String, answers: [String]?, token: String) async throws -> GVInviteRedeemResult {
        let checked = try Self.validatedPathId(code)
        return try await send("join/\(checked)", method: "POST", token: token,
                              body: GVInviteRedeemBody(answers: answers), as: GVInviteRedeemResult.self,
                              mapFailure: { status, code, message in
                                  switch (status, code) {
                                  case (404, _): return .stale(APIClient.goVitalInviteInvalidMarker)
                                  case (400, _) where answers == nil: return .stale(APIClient.goVitalInviteAnswersMarker)
                                  case (400, _): return .message("Bitte beantworte alle Pflichtfragen.")
                                  case (403, "FORBIDDEN"): return .message("Du kannst dieser Community nicht beitreten.")
                                  default: return Self.serverTextFailure(status: status, code: code, message: message)
                                  }
                              })
    }

    /// POST /auth/email-code/verify mit inviteCode, name und birthDate. Liefert Token und das Ergebnis des Einlösens.
    /// 2FA: AppError.twoFactor. Ungültige Einladung (404/403 bei geschlossener Registrierung): .stale(goVitalInviteInvalidMarker).
    func goVitalVerifyEmailCodeWithInvite(email: String, code: String, totpCode: String?, inviteCode: String,
                                          name: String, birthDate: String) async throws -> GVInviteSignupResult {
        let body = GVInviteVerifyBody(email: email, code: code, totpCode: totpCode, deviceName: "GoVital iOS-App",
                                      inviteCode: inviteCode, name: name, birthDate: birthDate)
        let result = try await send("auth/email-code/verify", method: "POST", body: body, as: GVInviteSignupResult.self,
                                    mapFailure: { status, code, message in
                                        switch (status, code) {
                                        case (401, "INVALID_CREDENTIALS"):
                                            return .message(APIClient.goVitalSignupCodeWrongText)
                                        case (403, "UNDERAGE"):
                                            return .underage(APIClient.goVitalUnderageText)
                                        case (404, _), (403, "FORBIDDEN"), (403, "INVITE_INVALID"):
                                            return .stale(APIClient.goVitalInviteInvalidMarker)
                                        case (400, _), (403, _), (429, _):
                                            return Self.serverTextFailure(status: status, code: code, message: message)
                                        default:
                                            return nil
                                        }
                                    })
        guard result.token.nonEmptyText != nil else { throw AppError.message(AppError.genericMessage) }
        return result
    }

    // MARK: Zugang anfragen

    /// POST /brands/:id/access-requests { name, email, reason, website } → 201 { status: received }.
    /// website ist das unsichtbare Honeypot-Feld und bleibt immer leer.
    func goVitalRequestAccess(brandId: String, name: String, email: String, reason: String) async throws {
        let id = try Self.validatedPathId(brandId)
        _ = try await send("brands/\(id)/access-requests", method: "POST",
                           body: GVAccessRequestBody(name: name, email: email, reason: reason, website: ""),
                           as: GVInviteAck.self,
                           mapFailure: { status, code, message in
                               switch status {
                               case 400:
                                   if message.lowercased().contains("mail") {
                                       return .message(APIClient.goVitalInviteEmailText)
                                   }
                                   return Self.serverTextFailure(status: status, code: code, message: message)
                               case 404:
                                   return .stale(APIClient.goVitalMissingRouteMarker)
                               default:
                                   return Self.serverTextFailure(status: status, code: code, message: message)
                               }
                           })
    }

    // MARK: Marke (Admins)

    /// GET /brands/:id/settings. nil bei 404 (älterer Server) und 403 (kein Admin der Marke).
    func goVitalBrandSettings(brandId: String, token: String) async throws -> GVBrandSettings? {
        let id = try Self.validatedPathId(brandId)
        do {
            return try await send("brands/\(id)/settings", token: token, as: GVBrandSettingsEnvelope.self,
                                  mapFailure: { status, _, _ in
                                      (status == 404 || status == 403) ? .stale(APIClient.goVitalMissingRouteMarker) : nil
                                  }).settings
        } catch let error as AppError where error.isGoVitalMissingRoute {
            return nil
        }
    }

    /// PATCH /brands/:id/settings { membersCanInvite }.
    func goVitalUpdateBrandSettings(brandId: String, membersCanInvite: Bool, token: String) async throws -> GVBrandSettings? {
        let id = try Self.validatedPathId(brandId)
        return try await send("brands/\(id)/settings", method: "PATCH", token: token,
                              body: GVBrandSettingsPatch(membersCanInvite: membersCanInvite),
                              as: GVBrandSettingsEnvelope.self,
                              mapFailure: Self.inviteAdminFailure).settings
    }

    // MARK: Einladungen verwalten (Admins)

    /// GET /communities/:id/invite-links → { links }.
    func goVitalInviteLinks(communityId: String, token: String) async throws -> [GVInviteLink] {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/invite-links", token: token, as: GVInviteLinksEnvelope.self,
                              mapFailure: Self.inviteAdminFailure,
                              maxBytes: APIClient.maxListResponseBytes).links
    }

    /// POST /communities/:id/invite-links → { link, mailSent? }.
    func goVitalCreateInviteLink(communityId: String, input: GVNewInviteInput, token: String) async throws -> GVCreatedInvite {
        let id = try Self.validatedPathId(communityId)
        return try await send("communities/\(id)/invite-links", method: "POST", token: token, body: input,
                              as: GVCreatedInvite.self,
                              mapFailure: { status, code, message in
                                  switch (status, code) {
                                  case (429, "INVITE_MAIL_LIMIT"):
                                      return .message(APIClient.goVitalInviteMailLimitText)
                                  case (409, _):
                                      return .message("Es gibt schon 100 offene Einladungen. Widerrufe alte, bevor du neue erstellst.")
                                  case (400, _) where message.lowercased().contains("mail"):
                                      return .message(APIClient.goVitalInviteEmailText)
                                  default:
                                      return Self.inviteAdminFailure(status: status, code: code, message: message)
                                  }
                              })
    }

    /// PATCH /invite-links/:id { revoked: true } → { link }.
    func goVitalRevokeInviteLink(id linkId: String, token: String) async throws -> GVInviteLink? {
        let id = try Self.validatedPathId(linkId)
        return try await send("invite-links/\(id)", method: "PATCH", token: token,
                              body: GVInviteRevokeBody(revoked: true), as: GVInviteLinkEnvelope.self,
                              mapFailure: Self.inviteAdminFailure).link
    }

    /// GET /invite-links/:id/uses → { uses }.
    func goVitalInviteUses(id linkId: String, token: String) async throws -> [GVInviteUse] {
        let id = try Self.validatedPathId(linkId)
        return try await send("invite-links/\(id)/uses", token: token, as: GVInviteUsesEnvelope.self,
                              mapFailure: Self.inviteAdminFailure,
                              maxBytes: APIClient.maxListResponseBytes).uses
    }

    // MARK: Warteliste (Admins)

    /// GET /brands/:id/access-requests?status=pending&limit&offset → { requests, total, nextOffset }.
    func goVitalAccessRequests(brandId: String, limit: Int = 50, offset: Int = 0, token: String) async throws -> GVAccessRequestPage {
        let id = try Self.validatedPathId(brandId)
        return try await send("brands/\(id)/access-requests", token: token,
                              query: [URLQueryItem(name: "status", value: "pending"),
                                      URLQueryItem(name: "limit", value: String(min(max(limit, 1), 100))),
                                      URLQueryItem(name: "offset", value: String(max(offset, 0)))],
                              as: GVAccessRequestPage.self,
                              mapFailure: Self.inviteAdminFailure)
    }

    /// POST /access-requests/:id/invite { communityId, autoAdmit } → { request, link, mailSent }.
    func goVitalInviteAccessRequest(id requestId: String, communityId: String, autoAdmit: Bool, token: String) async throws {
        let id = try Self.validatedPathId(requestId)
        let community = try Self.validatedPathId(communityId)
        _ = try await send("access-requests/\(id)/invite", method: "POST", token: token,
                           body: GVAccessInviteBody(communityId: community, autoAdmit: autoAdmit), as: GVInviteAck.self,
                           mapFailure: { status, code, message in
                               switch (status, code) {
                               case (429, "INVITE_MAIL_LIMIT"):
                                   return .message(APIClient.goVitalInviteMailLimitText)
                               case (409, _):
                                   return .stale("Über diese Anfrage wurde schon entschieden.")
                               default:
                                   return Self.inviteAdminFailure(status: status, code: code, message: message)
                               }
                           })
    }

    /// POST /access-requests/:id/decline.
    func goVitalDeclineAccessRequest(id requestId: String, token: String) async throws {
        let id = try Self.validatedPathId(requestId)
        _ = try await send("access-requests/\(id)/decline", method: "POST", token: token, as: GVInviteAck.self,
                           mapFailure: { status, code, message in
                               if status == 409 { return .stale("Über diese Anfrage wurde schon entschieden.") }
                               return Self.inviteAdminFailure(status: status, code: code, message: message)
                           })
    }

    // MARK: Mitglieder laden ein

    /// GET /communities/:id/member-invites → { links, enabled }. nil bei 404 (älterer Server oder kein Mitglied).
    func goVitalMemberInvites(communityId: String, token: String) async throws -> GVMemberInvites? {
        let id = try Self.validatedPathId(communityId)
        do {
            return try await send("communities/\(id)/member-invites", token: token, as: GVMemberInvites.self,
                                  mapFailure: { status, code, message in
                                      status == 404 ? .stale(APIClient.goVitalMissingRouteMarker)
                                          : Self.serverTextFailure(status: status, code: code, message: message)
                                  },
                                  maxBytes: APIClient.maxListResponseBytes)
        } catch let error as AppError where error.isGoVitalMissingRoute {
            return nil
        }
    }

    /// POST /communities/:id/member-invites { maxUses: 3 } → { link }.
    func goVitalCreateMemberInvite(communityId: String, token: String) async throws -> GVInviteLink {
        let id = try Self.validatedPathId(communityId)
        let result = try await send("communities/\(id)/member-invites", method: "POST", token: token,
                                    body: GVMemberInviteBody(maxUses: 3), as: GVInviteLinkEnvelope.self,
                                    mapFailure: { status, code, message in
                                        switch status {
                                        case 409: return .message(APIClient.goVitalMemberInviteLimitText)
                                        case 403: return .message(APIClient.goVitalMemberInvitePausedText)
                                        default: return Self.serverTextFailure(status: status, code: code, message: message)
                                        }
                                    })
        guard let link = result.link else { throw AppError.message(AppError.genericMessage) }
        return link
    }

    private static func inviteAdminFailure(status: Int, code: String, message: String) -> AppError? {
        switch status {
        case 404:
            return .message(goVitalBrandUpdateText)
        case 403:
            return serverTextFailure(status: status, code: code, message: message)
                ?? .message("Dafür brauchst du Admin-Rechte.")
        default:
            return serverTextFailure(status: status, code: code, message: message)
        }
    }
}

extension AppError {
    var isGoVitalInviteInvalid: Bool {
        if case .stale(let marker) = self { return marker == APIClient.goVitalInviteInvalidMarker }
        return false
    }

    var isGoVitalInviteRateLimited: Bool {
        if case .stale(let marker) = self { return marker == APIClient.goVitalInviteRateMarker }
        return false
    }

    var isGoVitalInviteAnswersMissing: Bool {
        if case .stale(let marker) = self { return marker == APIClient.goVitalInviteAnswersMarker }
        return false
    }
}

// MARK: - Modelle

/// Antwort von GET /join/:code.
struct GVInvitePreview: Decodable {
    struct Community: Decodable {
        let id: String
        var name: String
        var avatar: String?
        var description: String?
        var joinPolicy: String
        var questions: [GVJoinQuestion]

        private enum CodingKeys: String, CodingKey { case id, name, avatar, description, joinPolicy, questions }

        private struct RawQuestion: Decodable {
            var id: String?
            var text: String?
            var required: Bool?

            private enum Keys: String, CodingKey { case id, question, text, label, required }

            init(from decoder: Decoder) throws {
                if let plain = try? decoder.singleValueContainer().decode(String.self) {
                    text = plain
                    return
                }
                let c = try decoder.container(keyedBy: Keys.self)
                id = c.lenient(String.self, .id)
                text = c.lenient(String.self, .question) ?? c.lenient(String.self, .text) ?? c.lenient(String.self, .label)
                required = c.lenient(Bool.self, .required)
            }
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = try c.decodeIdentifier(forKey: .id)
            name = (c.lenient(String.self, .name) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            avatar = c.lenient(String.self, .avatar).nonEmptyText
            description = c.lenient(String.self, .description).nonEmptyText
            joinPolicy = c.lenient(String.self, .joinPolicy) ?? "open"
            let raw = c.lenient(LossyArray<RawQuestion>.self, .questions)?.elements ?? []
            questions = raw.enumerated().compactMap { index, question in
                guard let text = question.text?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty else { return nil }
                return GVJoinQuestion(index: index, id: question.id, text: text, required: question.required ?? true)
            }
        }
    }

    let community: Community
    var brandId: String?
    var needsApproval: Bool
    var personal: Bool
    var expiresAt: Date?
    /// none, member, banned, pending oder declined (nur mit Token aussagekräftig).
    var state: String

    private enum CodingKeys: String, CodingKey { case valid, community, brandId, needsApproval, personal, expiresAt, state }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        guard c.lenient(Bool.self, .valid) ?? true else {
            throw AppError.stale(APIClient.goVitalInviteInvalidMarker)
        }
        community = try c.decode(Community.self, forKey: .community)
        brandId = c.lenient(String.self, .brandId).nonEmptyText
        needsApproval = c.lenient(Bool.self, .needsApproval) ?? (community.joinPolicy == "approval")
        personal = c.lenient(Bool.self, .personal) ?? false
        expiresAt = ISODate.parse(c.lenient(String.self, .expiresAt))
        state = c.lenient(String.self, .state) ?? "none"
    }
}

struct GVInviteRedeemResult: Decodable {
    var status: String?
    var communityId: String?
}

/// Antwort von verify mit Einladung: { user, token, expiresAt, created, join? }.
struct GVInviteSignupResult: Decodable {
    struct Join: Decodable {
        /// joined, pending, needsAnswers, invalid oder failed.
        var status: String?
        var communityId: String?
        var code: String?
    }

    var token: String?
    var created: Bool?
    var join: Join?
}

struct GVBrandSettings: Decodable {
    var signupPolicy: String?
    var membersCanInvite: Bool?
}

/// Eine Einladung (Link-Objekt des Servers).
struct GVInviteLink: Decodable, Identifiable, Hashable {
    let id: String
    var code: String
    var url: String?
    var label: String?
    /// link, personal oder member.
    var kind: String
    var maxUses: Int?
    var uses: Int
    var expiresAt: Date?
    var role: String
    var autoAdmit: Bool
    var emailHint: String?
    var createdAt: Date?
    var createdByName: String?
    /// active, paused, expired, usedUp oder revoked.
    var status: String

    private enum CodingKeys: String, CodingKey {
        case id, code, url, label, kind, maxUses, uses, expiresAt, role, autoAdmit, emailHint, createdAt, createdBy, status, active
    }

    private struct Creator: Decodable { var name: String? }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        code = c.lenient(String.self, .code) ?? ""
        url = c.lenient(String.self, .url).nonEmptyText
        label = c.lenient(String.self, .label).nonEmptyText
        kind = c.lenient(String.self, .kind) ?? "link"
        maxUses = c.lenient(Int.self, .maxUses)
        uses = c.lenient(Int.self, .uses) ?? 0
        expiresAt = ISODate.parse(c.lenient(String.self, .expiresAt))
        role = c.lenient(String.self, .role) ?? "member"
        autoAdmit = c.lenient(Bool.self, .autoAdmit) ?? false
        emailHint = c.lenient(String.self, .emailHint).nonEmptyText
        createdAt = ISODate.parse(c.lenient(String.self, .createdAt))
        createdByName = c.lenient(Creator.self, .createdBy)?.name.nonEmptyText
        status = c.lenient(String.self, .status) ?? ((c.lenient(Bool.self, .active) ?? true) ? "active" : "revoked")
    }

    var isActive: Bool { status == "active" || status == "paused" }

    /// Link zum Teilen: vom Server, sonst https://xyntal.com/j/<code>.
    var shareURL: URL? {
        if let url, let parsed = URL(string: url), parsed.scheme == "https" { return parsed }
        guard !code.isEmpty else { return nil }
        return URL(string: "https://xyntal.com/j/\(code)")
    }
}

struct GVInviteUse: Decodable, Identifiable {
    struct User: Decodable {
        var id: String?
        var name: String?
        var avatar: String?
    }

    let id = UUID()
    var user: User?
    var usedAt: Date?
    /// joined oder pending.
    var result: String

    private enum CodingKeys: String, CodingKey { case user, usedAt, result }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        user = c.lenient(User.self, .user)
        usedAt = ISODate.parse(c.lenient(String.self, .usedAt))
        result = c.lenient(String.self, .result) ?? "joined"
    }
}

struct GVAccessRequest: Decodable, Identifiable, Hashable {
    let id: String
    var name: String
    var email: String
    var reason: String?
    var createdAt: Date?

    private enum CodingKeys: String, CodingKey { case id, name, email, reason, createdAt }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIdentifier(forKey: .id)
        name = c.lenient(String.self, .name) ?? ""
        email = c.lenient(String.self, .email) ?? ""
        reason = c.lenient(String.self, .reason).nonEmptyText
        createdAt = ISODate.parse(c.lenient(String.self, .createdAt))
    }
}

struct GVAccessRequestPage: Decodable {
    var requests: [GVAccessRequest]
    var total: Int?
    var nextOffset: Int?

    private enum CodingKeys: String, CodingKey { case requests, total, nextOffset }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        requests = c.lenient(LossyArray<GVAccessRequest>.self, .requests)?.elements ?? []
        total = c.lenient(Int.self, .total)
        nextOffset = c.lenient(Int.self, .nextOffset)
    }
}

struct GVMemberInvites: Decodable {
    var links: [GVInviteLink]
    var enabled: Bool

    private enum CodingKeys: String, CodingKey { case links, enabled }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        links = c.lenient(LossyArray<GVInviteLink>.self, .links)?.elements ?? []
        enabled = c.lenient(Bool.self, .enabled) ?? false
    }
}

struct GVCreatedInvite: Decodable {
    var link: GVInviteLink
    var mailSent: Bool?
}

/// Körper für POST /communities/:id/invite-links. nil-Felder werden weggelassen.
struct GVNewInviteInput: Encodable {
    var label: String?
    var kind: String
    var maxUses: Int?
    var expiresInDays: Int?
    var role: String
    var autoAdmit: Bool
    var email: String?
    var sendEmail: Bool?
}

private struct GVInviteRedeemBody: Encodable { var answers: [String]? }

private struct GVInviteVerifyBody: Encodable {
    var email: String
    var code: String
    var totpCode: String?
    var deviceName: String
    var inviteCode: String
    var name: String
    var birthDate: String
}

private struct GVAccessRequestBody: Encodable {
    var name: String
    var email: String
    var reason: String
    var website: String
}

private struct GVBrandSettingsEnvelope: Decodable { var settings: GVBrandSettings? }
private struct GVBrandSettingsPatch: Encodable { var membersCanInvite: Bool }
private struct GVInviteLinksEnvelope: Decodable {
    var links: [GVInviteLink]

    private enum CodingKeys: String, CodingKey { case links }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        links = c.lenient(LossyArray<GVInviteLink>.self, .links)?.elements ?? []
    }
}
private struct GVInviteLinkEnvelope: Decodable { var link: GVInviteLink? }
private struct GVInviteUsesEnvelope: Decodable {
    var uses: [GVInviteUse]

    private enum CodingKeys: String, CodingKey { case uses }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        uses = c.lenient(LossyArray<GVInviteUse>.self, .uses)?.elements ?? []
    }
}
private struct GVInviteRevokeBody: Encodable { var revoked: Bool }
private struct GVAccessInviteBody: Encodable {
    var communityId: String
    var autoAdmit: Bool
}
private struct GVMemberInviteBody: Encodable { var maxUses: Int }
private struct GVInviteAck: Decodable {}
