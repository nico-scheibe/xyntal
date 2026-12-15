import Foundation
import Security

/// Speichert das Sitzungs-Token im Schlüsselbund: nur auf diesem Gerät, nach dem ersten Entsperren verfügbar.
enum KeychainStore {
    private static let service = AppConfig.bundleIdentifier + ".session"
    private static let account = "api-token"

    /// Gerätschlüssel der SMS-Anmeldung (POST /auth/device-session). Damit braucht dieses Telefon kein neues SMS,
    /// wenn die Sitzung abläuft. Liegt neben dem Sitzungs-Token, unter eigenem Kontonamen.
    private static let deviceKeyAccount = "device-key"

    private static func query(account: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
    }

    @discardableResult
    static func save(_ data: Data) -> Bool {
        save(data, account: account)
    }

    static func load() -> Data? {
        load(account: account)
    }

    static func delete() {
        SecItemDelete(query(account: account) as CFDictionary)
    }

    // MARK: Gerätschlüssel

    @discardableResult
    static func saveDeviceKey(_ key: String) -> Bool {
        save(Data(key.utf8), account: deviceKeyAccount)
    }

    static func loadDeviceKey() -> String? {
        load(account: deviceKeyAccount).map { String(decoding: $0, as: UTF8.self) }.flatMap { $0.isEmpty ? nil : $0 }
    }

    static func deleteDeviceKey() {
        SecItemDelete(query(account: deviceKeyAccount) as CFDictionary)
    }

    private static func save(_ data: Data, account: String) -> Bool {
        SecItemDelete(query(account: account) as CFDictionary)
        var item = query(account: account)
        item[kSecValueData as String] = data
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(item as CFDictionary, nil) == errSecSuccess
    }

    private static func load(account: String) -> Data? {
        var item = query(account: account)
        item[kSecReturnData as String] = true
        item[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: AnyObject?
        guard SecItemCopyMatching(item as CFDictionary, &result) == errSecSuccess else { return nil }
        return result as? Data
    }

    /// Entfernt alle Einträge dieser App, auch solche aus früheren Versionen mit anderem Konto-Namen.
    static func deleteAll() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service
        ]
        SecItemDelete(query as CFDictionary)
    }
}
