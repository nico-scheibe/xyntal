import Foundation

/// Anmeldung mit Handynummer und SMS-Code (Server: auth/phone.ts).
///
/// Ablauf: `startPhoneSignIn` schickt den Code, `verifyPhoneCode` prüft ihn. Bekannte Nummer: fertig angemeldet.
/// Neue Nummer: ein Fahrschein für `registerPhoneAccount` (Name und Geburtsdatum). Jede erfolgreiche Anmeldung
/// liefert einen Gerätschlüssel. Mit ihm holt `deviceSession` eine neue Sitzung ohne SMS.
extension APIClient {
    /// Gerätename für den Server. Enthält keine personenbezogenen Daten.
    private static let phoneDeviceName = "Xyntal iOS-App"

    /// POST /auth/phone/start. `inviteCode` stammt aus dem Einladungslink, sonst nil.
    func startPhoneSignIn(phone: String, inviteCode: String?) async throws -> PhoneVerification {
        try await send("auth/phone/start",
                       method: "POST",
                       body: PhoneStartRequest(phone: phone, inviteCode: inviteCode),
                       as: PhoneVerification.self,
                       mapFailure: Self.serverTextFailure)
    }

    /// POST /auth/phone/verify.
    func verifyPhoneCode(verificationId: String, code: String) async throws -> PhoneSignInResult {
        try await send("auth/phone/verify",
                       method: "POST",
                       body: PhoneVerifyRequest(verificationId: verificationId, code: code, deviceName: Self.phoneDeviceName),
                       as: PhoneSignInResult.self,
                       mapFailure: Self.serverTextFailure)
    }

    /// POST /auth/phone/register: neues Konto für eine bestätigte Nummer. Geburtsdatum als yyyy-MM-dd.
    func registerPhoneAccount(signupTicket: String, displayName: String, birthdate: String) async throws -> PhoneSignInResult {
        try await send("auth/phone/register",
                       method: "POST",
                       body: PhoneRegisterRequest(signupTicket: signupTicket, displayName: displayName,
                                                  birthdate: birthdate, deviceName: Self.phoneDeviceName),
                       as: PhoneSignInResult.self,
                       mapFailure: Self.serverTextFailure)
    }

    /// POST /auth/device-session: neue Sitzung mit dem Gerätschlüssel. 401 heißt: Schlüssel ungültig, neues SMS nötig.
    func deviceSession(deviceKey: String) async throws -> String {
        let result = try await send("auth/device-session",
                                    method: "POST",
                                    body: DeviceSessionRequest(deviceKey: deviceKey, deviceName: Self.phoneDeviceName),
                                    as: PhoneSignInResult.self,
                                    mapFailure: Self.deviceSessionFailure,
                                    timeout: 10)
        guard let token = result.token else { throw AppError.unauthorized }
        return token
    }

    /// DELETE /auth/device: der Gerätschlüssel gilt nicht mehr (Abmelden). Fehler werden ignoriert.
    func forgetDevice(deviceKey: String) async {
        _ = try? await send("auth/device", method: "DELETE", body: DeviceSessionRequest(deviceKey: deviceKey, deviceName: nil),
                            as: PhoneAck.self, timeout: 5)
    }

    /// GET /me/phone: ob das Konto eine bestätigte Nummer hat (nur maskiert, z. B. „+49 ••• •••• 89“).
    func myPhone(token: String) async throws -> MyPhone {
        try await send("me/phone", token: token, as: MyPhone.self)
    }

    /// POST /me/phone/delete-code: SMS-Code für die Kontolöschung bei Konten ohne E-Mail.
    func requestPhoneDeletionCode(token: String) async throws -> PhoneVerification {
        try await send("me/phone/delete-code", method: "POST", token: token, as: PhoneVerification.self,
                       mapFailure: Self.serverTextFailure)
    }

    /// POST /auth/account/delete mit dem SMS-Code statt des E-Mail-Codes.
    func deleteAccount(phoneVerificationId: String, phoneCode: String, totpCode: String?, token: String) async throws {
        _ = try await send("auth/account/delete",
                           method: "POST",
                           token: token,
                           body: PhoneDeleteRequest(phoneVerificationId: phoneVerificationId, phoneCode: phoneCode, totpCode: totpCode),
                           as: PhoneAck.self,
                           mapFailure: Self.serverTextFailure)
    }

    /// Der Server antwortet auf Deutsch (Accept-Language). Für Eingabefehler zeigt die App seinen Text.
    /// 401 UNAUTHENTICATED (Sitzung) und Serverfehler gehen den üblichen Weg.
    static func serverTextFailure(status: Int, code: String, message: String) -> AppError? {
        guard (400..<500).contains(status), code != "UNAUTHENTICATED", !message.isEmpty, message.count <= 300 else { return nil }
        return .message(message)
    }

    private static func deviceSessionFailure(status: Int, code: String, message: String) -> AppError? {
        status == 401 ? .unauthorized : nil
    }
}

struct PhoneVerification: Decodable {
    let verificationId: String
    /// Maskiert, z. B. „+49 ••• •••• 89“.
    let phone: String
}

/// Antwort von verify, register und device-session: entweder angemeldet (token, deviceKey) oder needsProfile mit Fahrschein.
struct PhoneSignInResult: Decodable {
    let token: String?
    let deviceKey: String?
    let needsProfile: Bool?
    let signupTicket: String?
}

struct MyPhone: Decodable {
    let confirmed: Bool
    let phone: String
}

private struct PhoneStartRequest: Encodable {
    let phone: String
    let inviteCode: String?
}

private struct PhoneVerifyRequest: Encodable {
    let verificationId: String
    let code: String
    let deviceName: String
}

private struct PhoneRegisterRequest: Encodable {
    let signupTicket: String
    let displayName: String
    let birthdate: String
    let deviceName: String
}

private struct DeviceSessionRequest: Encodable {
    let deviceKey: String
    let deviceName: String?
}

private struct PhoneDeleteRequest: Encodable {
    let phoneVerificationId: String
    let phoneCode: String
    let totpCode: String?
}

private struct PhoneAck: Decodable {}
