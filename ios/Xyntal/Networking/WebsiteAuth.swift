import CryptoKit
import Foundation
import Security

/// Anmeldung mit dem Website-Konto (Supabase auf db.xyntal.de), derselbe Weg wie in der Desktop-App.
///
/// Ablauf mit PKCE: Die App öffnet die Anbieter-Seite (z. B. Google) über Supabase. Supabase kehrt zu
/// xyntal.de/app-anmeldung zurück, die Seite reicht den Code an xyntal://auth/callback weiter. Nur die App
/// kennt den passenden Verifier und tauscht den Code gegen das Token des Website-Kontos. Das Token geht an
/// POST /auth/supabase, der App-Server macht daraus eine Sitzung.
struct WebsiteAuthConfig: Equatable {
    let baseURL: URL
    /// Öffentlicher Schlüssel (anon/publishable). Kein Geheimnis, er steht auch in der Website.
    let publishableKey: String

    /// Rückkehr-Seite der Website. Supabase akzeptiert sie immer, weil sie auf der eigenen Domain liegt.
    static let returnPage = "https://xyntal.de/app-anmeldung"

    /// GET /auth/v1/settings: Anbieter, die das Website-Konto anbietet (ohne E-Mail und Telefon).
    func providers() async -> Set<String> {
        var request = URLRequest(url: baseURL.appending(path: "auth/v1/settings"))
        request.setValue(publishableKey, forHTTPHeaderField: "apikey")
        request.timeoutInterval = 15
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let body = try? JSONDecoder().decode(SettingsResult.self, from: data) else {
            return []
        }
        return Set(body.external.filter { $0.value && $0.key != "email" && $0.key != "phone" }.keys)
    }

    /// Adresse der Anbieter-Seite mit PKCE-Challenge.
    func authorizeURL(provider: String, challenge: String) -> URL? {
        var components = URLComponents(url: baseURL.appending(path: "auth/v1/authorize"), resolvingAgainstBaseURL: false)
        components?.queryItems = [
            URLQueryItem(name: "provider", value: provider),
            URLQueryItem(name: "redirect_to", value: Self.returnPage),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "s256"),
        ]
        return components?.url
    }

    /// POST /auth/v1/token?grant_type=pkce: Code und Verifier gegen das Token des Website-Kontos.
    func exchange(code: String, verifier: String) async throws -> String {
        var components = URLComponents(url: baseURL.appending(path: "auth/v1/token"), resolvingAgainstBaseURL: false)
        components?.queryItems = [URLQueryItem(name: "grant_type", value: "pkce")]
        guard let url = components?.url else { throw AppError.message(AppError.genericMessage) }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 20
        request.setValue(publishableKey, forHTTPHeaderField: "apikey")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["auth_code": code, "code_verifier": verifier])
        let (data, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let body = try? JSONDecoder().decode(TokenResult.self, from: data),
              !body.access_token.isEmpty else {
            throw AppError.message("Die Anmeldung ist abgelaufen. Bitte versuch es noch einmal.")
        }
        return body.access_token
    }

    /// Liest den Code aus xyntal://auth/callback?code=…. Nur genau diese Adresse zählt.
    static func code(from url: URL) throws -> String {
        guard url.scheme?.lowercased() == "xyntal",
              url.host?.lowercased() == "auth",
              url.path == "/callback",
              let code = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "code" })?.value,
              !code.isEmpty, code.count <= 512 else {
            throw AppError.message(AppError.genericMessage)
        }
        return code
    }

    /// Zufälliger PKCE-Verifier (64 Zeichen, base64url).
    static func newVerifier() -> String {
        var bytes = [UInt8](repeating: 0, count: 48)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        precondition(status == errSecSuccess, "Verifier konnte nicht erzeugt werden (SecRandomCopyBytes: \(status))")
        return base64URL(Data(bytes))
    }

    static func challenge(for verifier: String) -> String {
        base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
    }

    private static func base64URL(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    private struct SettingsResult: Decodable {
        let external: [String: Bool]

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            // Unbekannte Werte (keine Wahrheitswerte) einfach überspringen.
            let raw = (try? c.decode([String: LenientBool].self, forKey: .external)) ?? [:]
            external = raw.compactMapValues(\.value)
        }

        private enum CodingKeys: String, CodingKey { case external }
    }

    private struct LenientBool: Decodable {
        let value: Bool?
        init(from decoder: Decoder) throws {
            value = try? decoder.singleValueContainer().decode(Bool.self)
        }
    }

    private struct TokenResult: Decodable {
        let access_token: String
    }
}
