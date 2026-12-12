import Foundation

/// Passwort-Regeln für neue Konten. Gleiche Liste wie:
///   - App-Server: xyntal-app-windows/server/src/auth/passwordPolicy.ts (verbindlich, plus Datenleck-Prüfung)
///   - Website:    public/password-rules.js
///   - Desktop:    xyntal-app-windows/qml/components/PasswordRules.js
/// Wer hier etwas ändert, ändert es dort mit.
enum PasswordRules {
    static let minLength = 10
    static let maxLength = 512

    /// Wie Supabase: nur a–z, A–Z, 0–9 und genau diese Sonderzeichen zählen.
    static let symbols = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~"

    enum Rule: String, CaseIterable, Identifiable {
        case length, letterCase, digit, symbol, guess
        var id: String { rawValue }

        var text: String {
            switch self {
            case .length: "Mindestens \(PasswordRules.minLength) Zeichen"
            case .letterCase: "Groß- und Kleinbuchstaben"
            case .digit: "Mindestens eine Zahl"
            case .symbol: "Mindestens ein Sonderzeichen (z. B. ! ? # -)"
            case .guess: "Nicht leicht zu erraten (kein häufiges Passwort, nicht dein Name oder deine E-Mail)"
            }
        }
    }

    /// Stärke für die Balken: 0 leer, 1 schwach, 2 mittel, 3 gut (alle Regeln), 4 stark (alle Regeln und 14+ Zeichen).
    enum Strength: Int {
        case empty, weak, fair, good, strong

        var label: String {
            switch self {
            case .empty: "Passwort-Stärke"
            case .weak: "Schwach"
            case .fair: "Mittel"
            case .good: "Gut"
            case .strong: "Stark"
            }
        }
    }

    private static let common: Set<String> = [
        "password", "passwort", "qwertz", "qwerty", "asdf", "asdfgh", "yxcvbn", "zxcvbn", "abc", "abcdef",
        "letmein", "welcome", "willkommen", "admin", "administrator", "login", "iloveyou", "ichliebedich",
        "hallo", "hello", "master", "monkey", "dragon", "football", "fussball", "baseball", "sunshine",
        "princess", "shadow", "superman", "batman", "starwars", "pokemon", "schatz", "sommer", "winter",
        "frühling", "fruehling", "herbst", "geheim", "secret", "test", "testtest", "xyntal", "changeme",
        "trustno", "whatever", "freedom", "deutschland", "berlin", "hamburg", "muenchen", "münchen",
    ]

    private static func isLetter(_ c: Character) -> Bool { c.lowercased() != c.uppercased() }

    /// Hinweise aus E-Mail und Name, die nicht im Passwort stehen sollen (ab 3 Zeichen).
    static func hints(email: String, name: String) -> [String] {
        let local = email.split(separator: "@", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? ""
        return ([local] + name.split(whereSeparator: \.isWhitespace).map(String.init))
            .filter { $0.trimmingCharacters(in: .whitespaces).count >= 3 }
    }

    private static func isGuessable(_ password: String, hints: [String]) -> Bool {
        let lower = password.lowercased()
        guard !lower.isEmpty else { return false }
        if common.contains(String(lower.filter(isLetter))) { return true }
        var counts: [Character: Int] = [:]
        for c in lower { counts[c, default: 0] += 1 }
        if Double(counts.values.max() ?? 0) / Double(lower.count) > 0.6 { return true }
        return hints.contains { hint in
            let h = hint.trimmingCharacters(in: .whitespaces).lowercased()
            return h.count >= 3 && lower.contains(h)
        }
    }

    /// Welche Regeln erfüllt sind. Länge in UTF-16-Einheiten wie der Server (JavaScript).
    static func check(_ password: String, email: String = "", name: String = "") -> [Rule: Bool] {
        let length = password.utf16.count
        let scalars = password.unicodeScalars
        return [
            .length: (minLength...maxLength).contains(length),
            .letterCase: scalars.contains { (97...122).contains($0.value) } && scalars.contains { (65...90).contains($0.value) },
            .digit: scalars.contains { (48...57).contains($0.value) },
            .symbol: password.contains { symbols.contains($0) },
            .guess: !password.isEmpty && !isGuessable(password, hints: hints(email: email, name: name)),
        ]
    }

    static func allMet(_ password: String, email: String = "", name: String = "") -> Bool {
        check(password, email: email, name: name).values.allSatisfy { $0 }
    }

    static func strength(_ password: String, email: String = "", name: String = "") -> Strength {
        guard !password.isEmpty else { return .empty }
        let result = check(password, email: email, name: name)
        let met = result.values.filter { $0 }.count
        if result[.guess] != true { return .weak }
        if met == Rule.allCases.count { return password.utf16.count >= 14 ? .strong : .good }
        return met >= 4 ? .fair : .weak
    }
}
