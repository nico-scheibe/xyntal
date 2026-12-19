import Foundation

/// Anmelden mit E-Mail-Code („Passwort vergessen?“) und Passwort setzen mit Code. Nur GoVital, damit sich die Xyntal-App nicht ändert.
/// Server: auth/emailCodeRoutes.ts. verify verbraucht den Code; password/set braucht deshalb einen eigenen, neuen Code.
extension APIClient {
    static let goVitalCodeInvalidText = "Der Code stimmt nicht oder ist abgelaufen."
    static let goVitalNoAccountText = "Zu dieser Adresse gibt es kein Konto. GoVital ist nur auf Einladung."

    /// POST /auth/email-code/request. Antwortet für jede Adresse gleich; ob es ein Konto gibt, verrät der Server hier nicht.
    func goVitalRequestEmailCode(email: String) async throws {
        _ = try await send("auth/email-code/request", method: "POST",
                           body: GVEmailCodeRequest(email: email), as: GVPasswordAck.self,
                           mapFailure: { status, code, _ in
                               switch (status, code) {
                               case (400, "VALIDATION_FAILED"):
                                   return .message("Bitte gib eine gültige E-Mail-Adresse ein.")
                               case (429, _):
                                   return .message("Du hast schon mehrere Codes angefordert. Bitte versuch es später noch einmal.")
                               case (502, _):
                                   return .message("Der Code konnte gerade nicht verschickt werden. Bitte versuch es später noch einmal.")
                               default:
                                   return nil
                               }
                           })
    }

    /// POST /auth/email-code/verify → Sitzungs-Token. Ohne Geburtsdatum: Für eine unbekannte Adresse entsteht kein Konto.
    /// Ist 2FA an, wirft der Aufruf AppError.twoFactor; dann mit totpCode und demselben Code wiederholen.
    func goVitalVerifyEmailCode(email: String, code: String, totpCode: String?) async throws -> String {
        let body = GVEmailCodeVerify(email: email, code: code, totpCode: totpCode, deviceName: "GoVital iOS-App")
        let result = try await send("auth/email-code/verify", method: "POST", body: body, as: GVEmailCodeSession.self,
                                    mapFailure: { status, code, _ in
                                        switch (status, code) {
                                        case (401, "INVALID_CREDENTIALS"):
                                            return .message(APIClient.goVitalCodeInvalidText)
                                        case (403, "BIRTHDATE_REQUIRED"), (403, "FORBIDDEN"):
                                            // Unbekannte Adresse (Registrierung offen bzw. geschlossen). Erst nach gültigem Code erreichbar.
                                            return .message(APIClient.goVitalNoAccountText)
                                        case (429, _):
                                            return .message("Zu viele Versuche. Bitte warte kurz und versuch es dann noch einmal.")
                                        default:
                                            return nil
                                        }
                                    })
        guard let token = result.token.nonEmptyText else {
            throw AppError.message(AppError.genericMessage)
        }
        return token
    }

    /// POST /auth/password/set { code, newPassword } für das angemeldete Konto. Der Code kommt von goVitalRequestEmailCode
    /// mit der eigenen Adresse. Die Passwort-Regeln prüft der Server vor dem Code; ein abgelehntes Passwort verbraucht ihn nicht.
    func goVitalSetPassword(code: String, newPassword: String, token: String) async throws {
        _ = try await send("auth/password/set", method: "POST", token: token,
                           body: GVPasswordSet(code: code, newPassword: newPassword), as: GVPasswordAck.self,
                           mapFailure: { status, code, message in
                               switch (status, code) {
                               case (401, "INVALID_CREDENTIALS"):
                                   return .message(APIClient.goVitalCodeInvalidText)
                               case (400, "VALIDATION_FAILED"):
                                   // Regeltext des Servers (auth/passwordPolicy.ts) ist englisch: wie bei der Registrierung übersetzen.
                                   if message.contains("data breach") {
                                       return .message("Dieses Passwort ist in einem bekannten Datenleck aufgetaucht. Bitte wähle ein anderes.")
                                   }
                                   return .message("Dein Passwort erfüllt noch nicht alle Anforderungen.")
                               case (429, _):
                                   return .message("Zu viele Versuche. Bitte warte kurz und versuch es dann noch einmal.")
                               default:
                                   return nil
                               }
                           })
    }
}

/// Einmaliger Hinweis nach der Anmeldung mit Code: GoVitalMainView zeigt ihn und setzt ihn zurück.
@MainActor
enum GVPasswordHint {
    static var pending = false
}

private struct GVEmailCodeRequest: Encodable { var email: String }

private struct GVEmailCodeVerify: Encodable {
    var email: String
    var code: String
    var totpCode: String?
    var deviceName: String
}

private struct GVPasswordSet: Encodable {
    var code: String
    var newPassword: String
}

private struct GVEmailCodeSession: Decodable { var token: String? }
private struct GVPasswordAck: Decodable {}
