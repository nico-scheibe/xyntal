import AVFoundation
import AVKit
import CoreTransferable
import PhotosUI
import SwiftUI
import UIKit
import UniformTypeIdentifiers

// MARK: - Schalter

private struct AllowsVideoAttachmentsKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// Videos auswählen und aufnehmen (Mediathek und Kamera) in Chat und Community-Beiträgen.
    /// Xyntal lässt es aus (false), GoVital schaltet es ein. Empfangene Videos spielen beide Apps ab.
    var allowsVideoAttachments: Bool {
        get { self[AllowsVideoAttachmentsKey.self] }
        set { self[AllowsVideoAttachmentsKey.self] = newValue }
    }
}

// MARK: - Auswahl

/// Ein Video aus der Mediathek als Datei. Es wird in den Anhang-Ordner kopiert, weil die Datei des Systems
/// nach dem Laden verschwindet. Die Kopie löscht die Vorbereitung, sobald das verkleinerte Video fertig ist.
struct PickedMovie: Transferable {
    let url: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .movie) { received in
            let ext = received.file.pathExtension.isEmpty ? "mov" : received.file.pathExtension.lowercased()
            let target = AttachmentFiles.newFileURL(ext: ext)
            try FileManager.default.copyItem(at: received.file, to: target)
            return PickedMovie(url: target)
        }
    }

    /// true, wenn der Eintrag aus der Mediathek ein Video ist.
    static func isMovie(_ item: PhotosPickerItem) -> Bool {
        item.supportedContentTypes.contains { $0.conforms(to: .movie) }
    }

    /// Lädt die Videos als Dateien. Was sich nicht laden lässt, fehlt im Ergebnis.
    static func load(_ items: [PhotosPickerItem]) async -> [URL] {
        var urls: [URL] = []
        for item in items {
            if let movie = try? await item.loadTransferable(type: PickedMovie.self) {
                urls.append(movie.url)
            }
        }
        return urls
    }
}

// MARK: - Vorbereitung

/// Videos vor dem Hochladen: H.264 in höchstens 720p, als MP4, ohne Ortsdaten. Passt das Ergebnis nicht in die
/// Tarifgrenze pro Datei, versucht es die nächstkleinere Stufe (540p, dann mittlere Qualität).
enum VideoPreparation {
    static let mimeType = "video/mp4"

    enum Failure: Error {
        /// Auch die kleinste Stufe ist größer als die Tarifgrenze.
        case tooLarge(limit: Int)
        case notPrepared
    }

    /// Stufen in dieser Reihenfolge. Alle schreiben H.264, keine skaliert ein kleineres Video hoch.
    private static let presets = [
        AVAssetExportPreset1280x720,
        AVAssetExportPreset960x540,
        AVAssetExportPresetMediumQuality,
    ]

    /// Verkleinert das Video und legt es als Anhang in den Anhang-Ordner. Die Quelle bleibt unangetastet.
    static func attachment(fromMovie source: URL, limit: Int?) async throws -> ComposerAttachment {
        let asset = AVURLAsset(url: source)
        for (index, preset) in presets.enumerated() {
            let target = AttachmentFiles.newFileURL(ext: "mp4")
            try await export(asset, preset: preset, to: target)
            let size = (try? FileManager.default.attributesOfItem(atPath: target.path)[.size] as? Int) ?? 0
            let isLast = index == presets.count - 1
            if let limit, size > limit {
                AttachmentFiles.remove(target)
                if isLast { throw Failure.tooLarge(limit: limit) }
                continue
            }
            return ComposerAttachment(fileURL: target,
                                      name: "Video-\(UUID().uuidString.prefix(8)).mp4",
                                      mimeType: mimeType,
                                      size: size,
                                      isImage: false,
                                      preview: nil)
        }
        throw Failure.notPrepared
    }

    private static func export(_ asset: AVAsset, preset: String, to target: URL) async throws {
        guard let session = AVAssetExportSession(asset: asset, presetName: preset) else {
            throw Failure.notPrepared
        }
        session.outputURL = target
        session.outputFileType = .mp4
        session.shouldOptimizeForNetworkUse = true
        session.metadataItemFilter = AVMetadataItemFilter.forSharing()
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            session.exportAsynchronously {
                if session.status == .completed {
                    continuation.resume()
                } else {
                    continuation.resume(throwing: session.error ?? Failure.notPrepared)
                }
            }
        }
    }

    static let preparingText = "Video wird vorbereitet …"

    static func tooLargeText(limit: Int) -> String {
        "Das Video ist zu groß. In deinem Tarif sind bis zu \(AttachmentRules.limitText(limit)) pro Datei möglich. "
            + "Kürze das Video und versuch es noch mal."
    }
}

// MARK: - Kamera mit Video

/// Ergebnis der Kamera: ein Foto oder ein aufgenommenes Video (Datei im Anhang-Ordner).
enum CameraMedia {
    case photo(UIImage)
    case movie(URL)
}

/// Systemkamera für ein Foto oder ein Video. Ruft onFinish mit dem Ergebnis auf, oder mit nil bei Abbruch.
/// Die Kamera-Erlaubnis prüft der Aufrufer vorher. Das Mikrofon fragt die Systemkamera bei der ersten Videoaufnahme selbst an.
struct MediaCameraCapture: UIViewControllerRepresentable {
    let onFinish: (CameraMedia?) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onFinish: onFinish)
    }

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.mediaTypes = [UTType.image.identifier, UTType.movie.identifier]
        picker.cameraCaptureMode = .photo
        // Verkleinert wird ohnehin vor dem Hochladen. Hohe Qualität hier, damit nicht zweimal Qualität verloren geht.
        picker.videoQuality = .typeHigh
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        private let onFinish: (CameraMedia?) -> Void

        init(onFinish: @escaping (CameraMedia?) -> Void) {
            self.onFinish = onFinish
        }

        func imagePickerController(_ picker: UIImagePickerController,
                                   didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let movie = info[.mediaURL] as? URL {
                // Die Datei der Kamera ist nur vorübergehend da. Sofort in den eigenen Ordner kopieren.
                let ext = movie.pathExtension.isEmpty ? "mov" : movie.pathExtension.lowercased()
                let target = AttachmentFiles.newFileURL(ext: ext)
                if (try? FileManager.default.copyItem(at: movie, to: target)) != nil {
                    onFinish(.movie(target))
                } else {
                    onFinish(nil)
                }
                return
            }
            if let image = info[.originalImage] as? UIImage {
                onFinish(.photo(image))
            } else {
                onFinish(nil)
            }
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            onFinish(nil)
        }
    }
}

// MARK: - Anzeige

extension Attachment {
    /// Video, das die App selbst abspielt: MIME-Typ video/… und eine Video-Endung, die auch das Hochladen erlaubt.
    /// Ohne passende Endung bleibt es eine Datei-Zeile, denn der Player erkennt den Typ an der Endung.
    var isPlayableVideo: Bool {
        mimeType?.lowercased().hasPrefix("video/") == true
            && AttachmentRules.kind(forName: name ?? "") == .video
    }
}

/// Zustand eines Videos im Verlauf oder Beitrag. Lädt erst auf Antippen, dann Vollbild-Player.
/// Nie vorab laden: Die App ist ab 16, und ungefragte Downloads kosten Daten.
@MainActor
@Observable
final class VideoAttachmentModel {
    let attachment: Attachment
    /// 0...1 während des Ladens, sonst nil.
    private(set) var progress: Double?
    private(set) var failed = false
    /// Meldung statt Laden, etwa wenn die Datei zu groß ist.
    private(set) var refusal: String?
    /// Erstes Bild des Videos, erst nach dem Laden.
    private(set) var thumbnail: UIImage?
    /// Länge in Sekunden, erst nach dem Laden. Der Server schickt sie für Videos nicht mit.
    private(set) var duration: TimeInterval?
    /// Gesetzt, sobald der Vollbild-Player öffnen soll.
    var playback: VideoPlaybackRequest?
    private var localURL: URL?

    init(attachment: Attachment) {
        self.attachment = attachment
    }

    var isLoading: Bool { progress != nil }

    /// Beim ersten Antippen laden, danach direkt abspielen.
    func play(session: SessionStore) async {
        guard !isLoading else { return }
        failed = false
        refusal = nil
        if let localURL {
            playback = VideoPlaybackRequest(url: localURL)
            return
        }
        if let problem = MediaLoader.sizeProblem(for: attachment) {
            refusal = problem
            return
        }
        progress = 0
        defer { progress = nil }
        do {
            let data = try await MediaLoader.shared.fileData(for: attachment, session: session) { [weak self] value in
                self?.progress = value
            }
            let url = try MediaLoader.shared.previewURL(for: attachment, data: data)
            localURL = url
            await loadPreview(url)
            playback = VideoPlaybackRequest(url: url)
        } catch is CancellationError {
            return
        } catch {
            failed = true
        }
    }

    /// Vorschaubild und Dauer aus der geladenen Datei.
    private func loadPreview(_ url: URL) async {
        let asset = AVURLAsset(url: url)
        if let time = try? await asset.load(.duration), time.isNumeric {
            duration = time.seconds
        }
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: 720, height: 720)
        if let image = try? await generator.image(at: .zero).image {
            thumbnail = UIImage(cgImage: image)
        }
    }
}

/// Eine Wiedergabe im Vollbild.
struct VideoPlaybackRequest: Identifiable {
    let id = UUID()
    let url: URL
}

/// Video als Kachel: Vorschaubild (nach dem Laden), Play-Symbol oder Ladering, Dauer oder Größe.
/// Antippen lädt und öffnet den Vollbild-Player.
struct VideoAttachmentTile: View {
    @Environment(SessionStore.self) private var session
    @State private var model: VideoAttachmentModel

    let foreground: Color
    /// Ecken der Kachel. 0 im Chat (die Blase schneidet zu), sonst eigener Radius.
    var cornerRadius: CGFloat = 0

    init(attachment: Attachment, foreground: Color, cornerRadius: CGFloat = 0) {
        _model = State(initialValue: VideoAttachmentModel(attachment: attachment))
        self.foreground = foreground
        self.cornerRadius = cornerRadius
    }

    private var caption: String? {
        if let duration = model.duration { return MediaFormat.clock(duration) }
        return MediaFormat.size(model.attachment.size)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                Task { await model.play(session: session) }
            } label: {
                tile
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Video")
            .accessibilityValue(caption ?? "")
            .accessibilityHint("Doppeltippen zum Abspielen")

            if let refusal = model.refusal {
                Text(refusal)
                    .font(.caption)
                    .foregroundStyle(foreground.opacity(0.85))
                    .padding(.horizontal, cornerRadius == 0 ? 12 : 0)
            } else if model.failed {
                RetryHintText()
                    .foregroundStyle(foreground)
                    .padding(.horizontal, cornerRadius == 0 ? 12 : 0)
            }
        }
        .fullScreenCover(item: $model.playback) { request in
            VideoPlayerScreen(url: request.url)
        }
    }

    private var tile: some View {
        ZStack {
            Rectangle()
                .fill(Color.black.opacity(0.85))
            if let thumbnail = model.thumbnail {
                Image(uiImage: thumbnail)
                    .resizable()
                    .scaledToFill()
            }
            center
        }
        .aspectRatio(16 / 9, contentMode: .fit)
        .frame(maxWidth: .infinity)
        .overlay(alignment: .bottomLeading) {
            if let caption {
                Label(caption, systemImage: "video.fill")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 3)
                    .background(.black.opacity(0.55), in: Capsule())
                    .padding(8)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
        .contentShape(Rectangle())
    }

    @ViewBuilder
    private var center: some View {
        if let progress = model.progress {
            ZStack {
                Circle()
                    .stroke(Color.white.opacity(0.25), lineWidth: 4)
                Circle()
                    .trim(from: 0, to: progress)
                    .stroke(Color.white, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                    .rotationEffect(.degrees(-90))
            }
            .frame(width: 44, height: 44)
        } else {
            Image(systemName: "play.fill")
                .font(.system(size: 22, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 52, height: 52)
                .background(.black.opacity(0.5), in: Circle())
        }
    }
}

/// Vollbild-Player mit den Steuerelementen des Systems.
struct VideoPlayerScreen: View {
    @Environment(\.dismiss) private var dismiss
    @State private var player: AVPlayer

    init(url: URL) {
        _player = State(initialValue: AVPlayer(url: url))
    }

    var body: some View {
        ZStack(alignment: .topLeading) {
            Color.black.ignoresSafeArea()
            VideoPlayer(player: player)
                .ignoresSafeArea(edges: .bottom)
                .padding(.top, 44)
            Button {
                dismiss()
            } label: {
                Text("Schließen")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(.white)
                    .frame(minWidth: 44, minHeight: 44, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 12)
        }
        .onAppear {
            // Ton auch bei stummgeschaltetem Gerät, wie bei Sprachnachrichten.
            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
            try? AVAudioSession.sharedInstance().setActive(true)
            player.play()
        }
        .onDisappear {
            player.pause()
        }
    }
}
