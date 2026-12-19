import Foundation

/// Lädt Anhänge und GIFs. Bytes liegen im Zwischenspeicher im Speicher, begrenzt auf 64 MB und 50 Einträge.
/// Eine Datei, die die Schnellansicht zeigen soll, wird zusätzlich in den Temp-Ordner `Xyntal-Anhaenge` geschrieben.
/// Dieser Ordner wird beim App-Start geleert und beim Abmelden (SessionStore.clearSession), zusammen mit dem Zwischenspeicher.
/// GIFs bleiben nur im Speicher. Anhänge kommen vom API-Server mit Token. GIFs kommen von GIPHY ohne Token; ihre Adresse
/// muss https und eine GIPHY-Adresse sein, sonst wird nichts geladen.
@MainActor
final class MediaLoader {
    static let shared = MediaLoader()

    /// Grenzen: 64 MB und 50 Einträge. Der Avatar-Cache hat 20 MB, aber hier liegen GIFs (bis 20 MB) und Dateien
    /// (bis 100 MB). Mit 20 MB würde schon ein großes GIF den Zwischenspeicher fast leeren. Was über die Grenze
    /// hinausgeht, fliegt beim nächsten Speichern raus und wird bei Bedarf neu geladen.
    private let cache: NSCache<NSString, NSData> = {
        let cache = NSCache<NSString, NSData>()
        cache.totalCostLimit = 64 * 1024 * 1024
        cache.countLimit = 50
        return cache
    }()
    /// Ohne Token und ohne Weiterleitungen, für fremde Adressen.
    private let giphySession = APIClient.makeSession()

    private static let giphyHosts: Set<String> = [
        "i.giphy.com", "media.giphy.com", "media0.giphy.com", "media1.giphy.com",
        "media2.giphy.com", "media3.giphy.com", "media4.giphy.com"
    ]
    private static let maxGifBytes = 20 * 1024 * 1024

    /// Ein laufender Download eines Anhangs. Alle, die dieselbe Datei wollen, warten auf ihn (statt parallel zu laden)
    /// und bekommen denselben Fortschritt.
    private final class SharedDownload {
        let token = UUID()
        var waiters: [UUID: CheckedContinuation<Data, Error>] = [:]
        var observers: [UUID: (Double) -> Void] = [:]
        /// Höchster bisher gemeldeter Fortschritt (0...1). Neue Wartende starten damit.
        var fraction: Double = 0
        var task: Task<Void, Never>?
    }

    /// Laufende Downloads je attachment.id.
    private var downloads: [String: SharedDownload] = [:]

    /// Bytes eines Anhangs. progress meldet 0...1 während des Ladens.
    /// Läuft für dieselbe Datei schon ein Download, wartet der Aufruf auf ihn (kein zweiter paralleler Download).
    /// Bricht ein Aufrufer ab (z. B. die Kachel scrollt weg), endet nur sein Warten; der Download läuft weiter und
    /// landet im Zwischenspeicher, damit die Kachel beim Wiedererscheinen nicht von vorn anfängt.
    func fileData(for attachment: Attachment,
                  session: SessionStore,
                  progress: @escaping (Double) -> Void = { _ in }) async throws -> Data {
        if let cached = cache.object(forKey: attachment.id as NSString) {
            return cached as Data
        }
        // Vor dem Netzverkehr: Die Größe kommt vom Server und kann lügen. Die Prüfung nach dem Laden bleibt.
        if let problem = Self.sizeProblem(for: attachment) {
            throw AppError.message(problem)
        }
        try Task.checkCancellation()
        let key = attachment.id
        let download = downloads[key] ?? startDownload(key: key, session: session)
        let token = download.token
        let waiterId = UUID()
        download.observers[waiterId] = progress
        if download.fraction > 0 { progress(download.fraction) }
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                guard !Task.isCancelled else {
                    download.observers[waiterId] = nil
                    continuation.resume(throwing: CancellationError())
                    return
                }
                // Schon fertig (oder nach clear() verworfen), bevor dieser Aufrufer warten konnte.
                guard downloads[key]?.token == token else {
                    if let cached = cache.object(forKey: key as NSString) {
                        continuation.resume(returning: cached as Data)
                    } else {
                        continuation.resume(throwing: AppError.network)
                    }
                    return
                }
                download.waiters[waiterId] = continuation
            }
        } onCancel: {
            Task { @MainActor [weak self] in self?.dropWaiter(waiterId, key: key, token: token) }
        }
    }

    private func startDownload(key: String, session: SessionStore) -> SharedDownload {
        let download = SharedDownload()
        let token = download.token
        downloads[key] = download
        download.task = Task { [weak self] in
            let result: Result<Data, Error>
            do {
                let data = try await session.withAccess { accessToken in
                    try await session.api.downloadFile(id: key, token: accessToken) { value in
                        Task { @MainActor [weak self] in self?.report(value, key: key, token: token) }
                    }
                }
                result = .success(data)
            } catch {
                result = .failure(error)
            }
            self?.finish(key: key, token: token, result: result)
        }
        return download
    }

    private func report(_ value: Double, key: String, token: UUID) {
        guard let download = downloads[key], download.token == token else { return }
        // Die Meldungen springen über Tasks auf den Main Actor und können überholen: nur Fortschritt nach vorn.
        let clamped = min(max(value, 0), 1)
        guard clamped > download.fraction else { return }
        download.fraction = clamped
        for observer in download.observers.values { observer(clamped) }
    }

    private func finish(key: String, token: UUID, result: Result<Data, Error>) {
        // Nach clear() (Abmelden) gehört das Ergebnis zur alten Sitzung: nicht speichern, niemanden mehr bedienen.
        guard let download = downloads[key], download.token == token else { return }
        downloads[key] = nil
        if case .success(let data) = result {
            cache.setObject(data as NSData, forKey: key as NSString, cost: data.count)
        }
        let waiters = download.waiters
        download.waiters = [:]
        download.observers = [:]
        for continuation in waiters.values { continuation.resume(with: result) }
    }

    /// Ein Aufrufer wurde abgebrochen: nur sein Warten endet.
    private func dropWaiter(_ waiterId: UUID, key: String, token: UUID) {
        guard let download = downloads[key], download.token == token else { return }
        download.observers[waiterId] = nil
        download.waiters.removeValue(forKey: waiterId)?.resume(throwing: CancellationError())
    }

    /// Bytes eines GIFs von GIPHY.
    func gifData(urlString: String) async throws -> Data {
        if let cached = cache.object(forKey: urlString as NSString) {
            return cached as Data
        }
        guard let url = URL(string: urlString), Self.isAllowedGifURL(url) else {
            throw AppError.message("GIF nicht verfügbar")
        }
        do {
            let (data, response) = try await giphySession.data(from: url)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                  data.count <= Self.maxGifBytes else {
                throw AppError.network
            }
            cache.setObject(data as NSData, forKey: urlString as NSString, cost: data.count)
            return data
        } catch let error as URLError where error.code == .cancelled {
            throw CancellationError()
        } catch let error as AppError {
            throw error
        } catch {
            throw AppError.network
        }
    }

    /// true nur für https-Adressen auf GIPHY.
    static func isAllowedGifURL(_ url: URL) -> Bool {
        url.scheme?.lowercased() == "https" && giphyHosts.contains(url.host?.lowercased() ?? "")
    }

    /// Meldung, wenn der Server eine Datei größer als die Obergrenze angibt. nil, wenn sie passt oder die Größe fehlt.
    static func sizeProblem(for attachment: Attachment) -> String? {
        guard let size = attachment.size, size > APIClient.maxFileResponseBytes else { return nil }
        let limit = AttachmentRules.limitText(APIClient.maxFileResponseBytes)
        return "„\(attachment.displayName)“ ist zu groß zum Öffnen. Xyntal öffnet Dateien bis \(limit)."
    }

    /// Schreibt eine geladene Datei in den Temporär-Ordner, damit die Schnellansicht sie öffnen kann.
    /// Namen werden bereinigt; Schrägstriche und Doppelpunkte würden den Pfad zerlegen.
    func previewURL(for attachment: Attachment, data: Data) throws -> URL {
        let folderName = Self.safeComponent(attachment.id)
        let folder = Self.downloadFolder.appending(path: folderName, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appending(path: Self.safeComponent(attachment.displayName))
        try data.write(to: url, options: .atomic)
        return url
    }

    /// Löscht alle geladenen Dateien auf dem Datenträger. Aufruf beim App-Start und beim Abmelden.
    static func removeDownloadedFiles() {
        try? FileManager.default.removeItem(at: downloadFolder)
    }

    /// Leert den Zwischenspeicher und löscht die Dateien. Aufruf beim Abmelden, solange die Sitzung endet.
    func clear() {
        let running = downloads.values
        downloads = [:]
        for download in running {
            download.task?.cancel()
            let waiters = download.waiters
            download.waiters = [:]
            download.observers = [:]
            for continuation in waiters.values { continuation.resume(throwing: CancellationError()) }
        }
        cache.removeAllObjects()
        Self.removeDownloadedFiles()
    }

    private static var downloadFolder: URL {
        FileManager.default.temporaryDirectory.appending(path: "Xyntal-Anhaenge", directoryHint: .isDirectory)
    }

    /// APFS lehnt Namen ab, die länger als 255 Bytes sind (Errno 63). 200 Bytes lassen Abstand.
    private static let maxNameBytes = 200

    private static func safeComponent(_ text: String) -> String {
        let separated = String(text.map { character in
            character.isNewline || "/:\\".contains(character) ? "_" : character
        })
        // Steuer- und Formatzeichen (z. B. U+202E) entfernen: Sie drehen die Anzeige um und können die Endung fälschen.
        let visible = String(String.UnicodeScalarView(separated.unicodeScalars.filter { scalar in
            let category = scalar.properties.generalCategory
            return category != .control && category != .format
        }))
        let trimmed = visible.trimmingCharacters(in: .whitespaces)
        let named = trimmed.isEmpty || trimmed.hasPrefix(".") ? "Datei" + trimmed : trimmed
        return limitedBytes(named, maxBytes: maxNameBytes)
    }

    /// Kürzt den Namen auf höchstens `maxBytes` UTF-8-Bytes, die Endung bleibt. Die Endung entscheidet über den
    /// Renderer der Schnellansicht. Eine Endung über 16 Bytes gilt nicht als Endung; solche Typen sind nicht erlaubt.
    private static func limitedBytes(_ name: String, maxBytes: Int) -> String {
        guard name.utf8.count > maxBytes else { return name }
        var suffix = ""
        if let dot = name.lastIndex(of: "."), dot != name.startIndex, name[dot...].utf8.count <= 16 {
            suffix = String(name[dot...])
        }
        let budget = maxBytes - suffix.utf8.count
        var stem = ""
        for character in name.dropLast(suffix.count) {
            guard stem.utf8.count + String(character).utf8.count <= budget else { break }
            stem.append(character)
        }
        return stem + suffix
    }
}
