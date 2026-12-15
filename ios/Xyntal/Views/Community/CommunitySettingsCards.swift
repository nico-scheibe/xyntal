import PhotosUI
import SwiftUI

/// Kopf der Community-Einstellungen: Banner im Verhältnis 3:1, Logo unten links darüber,
/// rechts „Logo ändern“ und „Banner ändern“. Ein gewähltes Foto wird sofort zugeschnitten und hochgeladen.
struct CommunityBrandCard: View {
    let store: MemberCommunityStore
    let name: String

    @State private var logoItem: PhotosPickerItem?
    @State private var bannerItem: PhotosPickerItem?
    @State private var busy: Set<CommunityImageKind> = []
    @State private var errorText: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ZStack(alignment: .bottomLeading) {
                banner
                    .opacity(busy.contains(.banner) ? 0.6 : 1)

                AvatarView(name: name, avatar: store.avatar, size: 52, shape: .roundedSquare)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.black.opacity(0.25), lineWidth: 1))
                    .opacity(busy.contains(.logo) ? 0.6 : 1)
                    .overlay { if busy.contains(.logo) { ProgressView() } }
                    .padding(12)

                HStack(spacing: 6) {
                    Spacer()
                    picker("Logo ändern", selection: $logoItem, kind: .logo)
                    picker("Banner ändern", selection: $bannerItem, kind: .banner)
                }
                .padding(10)
            }
            .clipShape(RoundedRectangle(cornerRadius: 14))
            .overlay { if busy.contains(.banner) { ProgressView() } }

            if let errorText {
                Text(errorText).font(.footnote).foregroundStyle(.red)
            }
        }
        .onChange(of: logoItem) { _, item in
            if let item { Task { await pick(.logo, item) } }
        }
        .onChange(of: bannerItem) { _, item in
            if let item { Task { await pick(.banner, item) } }
        }
    }

    /// Banner oder, ohne Banner, eine ruhige Fläche mit den großen Anfangsbuchstaben.
    private var banner: some View {
        Color.clear
            .aspectRatio(3, contentMode: .fit)
            .overlay {
                if let image = store.bannerImage {
                    Image(uiImage: image).resizable().scaledToFill()
                } else {
                    ZStack(alignment: .trailing) {
                        LinearGradient(colors: [Theme.accent.opacity(0.35), Theme.accent.opacity(0.08)],
                                       startPoint: .topLeading, endPoint: .bottomTrailing)
                        Text(initials)
                            .font(.system(size: 120, weight: .heavy))
                            .foregroundStyle(Theme.accent.opacity(0.55))
                            .lineLimit(1)
                            .fixedSize()
                            .offset(x: 30, y: 10)
                    }
                }
            }
            .clipped()
            .accessibilityHidden(true)
    }

    private var initials: String {
        let words = name.split(separator: " ").prefix(2)
        return words.compactMap { $0.first.map(String.init) }.joined().uppercased()
    }

    private func picker(_ title: String, selection: Binding<PhotosPickerItem?>, kind: CommunityImageKind) -> some View {
        PhotosPicker(selection: selection, matching: .images) {
            Text(title)
                .font(.footnote.weight(.medium))
                .foregroundStyle(.white)
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(.black.opacity(0.55), in: RoundedRectangle(cornerRadius: 8))
        }
        .disabled(!store.canEdit || busy.contains(kind))
    }

    private func pick(_ kind: CommunityImageKind, _ item: PhotosPickerItem) async {
        errorText = nil
        busy.insert(kind)
        defer {
            busy.remove(kind)
            switch kind {
            case .logo: logoItem = nil
            case .banner: bannerItem = nil
            }
        }
        do {
            guard let photo = try await item.loadTransferable(type: Data.self) else {
                throw CommunityImageError.badFormat
            }
            try await store.changeImage(kind, from: photo)
        } catch is CancellationError {
            return
        } catch {
            errorText = CommunityImageError.from(error).text(removing: false)
        }
    }
}

/// „Tarif und Limits“: der Tarif der Community und je Grenze ein Balken. Ab 80 % gelb, voll rot.
/// Gesperrt wird nie jemand, das zeigt nur, wann ein größerer Tarif sinnvoll wird.
struct CommunityPlanCard: View {
    let usage: CommunityUsage

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 10) {
                Text(usage.planName)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(Theme.accent, in: RoundedRectangle(cornerRadius: 6))
                Text("Dein Tarif").font(.subheadline.weight(.semibold))
                Spacer()
                if let url = URL(string: "https://xyntal.com/preise") {
                    Link(destination: url) {
                        HStack(spacing: 4) {
                            Text("Details")
                            Image(systemName: "chevron.right").font(.caption)
                        }
                        .font(.subheadline)
                        .foregroundStyle(Theme.muted)
                    }
                }
            }
            ForEach(lines) { line in
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text(title(line.kind)).font(.subheadline.weight(.medium))
                        Spacer()
                        Text(amount(line))
                            .font(.system(.caption, design: .monospaced))
                            .foregroundStyle(line.reached ? .red : Theme.muted)
                    }
                    ProgressView(value: line.fraction)
                        .tint(line.reached ? .red : line.warning ? .yellow : Theme.accent)
                        .accessibilityLabel(title(line.kind))
                        .accessibilityValue(amount(line))
                }
            }
            if lines.contains(where: \.warning) {
                Text("Eine Grenze ist fast erreicht. Niemand wird ausgesperrt, aber ein größerer Tarif lohnt sich bald.")
                    .font(.footnote)
                    .foregroundStyle(Theme.muted)
            }
        }
        .padding(.vertical, 4)
    }

    /// Ohne SMS-Kontingent (Starter) fällt die Zeile für Bestätigungen weg.
    private var lines: [CommunityUsage.Line] {
        usage.usage.filter { !($0.kind == "verificationsPerMonth" && $0.limit == 0 && $0.used == 0) }
    }

    private func title(_ kind: String) -> String {
        switch kind {
        case "members": return "Mitglieder"
        case "verificationsPerMonth": return "SMS-Bestätigungen diesen Monat"
        case "storageBytes": return "Speicher für Anhänge"
        default: return kind
        }
    }

    private func amount(_ line: CommunityUsage.Line) -> String {
        if line.kind == "storageBytes" {
            return "\(Self.bytes(line.used)) von \(Self.bytes(line.limit))"
        }
        return "\(line.used) von \(line.limit)"
    }

    private static func bytes(_ value: Int) -> String {
        let formatter = ByteCountFormatter()
        formatter.countStyle = .binary
        formatter.allowedUnits = [.useMB, .useGB]
        return formatter.string(fromByteCount: Int64(value))
    }
}
