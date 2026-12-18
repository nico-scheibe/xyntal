import SafariServices
import SwiftUI

/// Websites aus GoVitalConfig.websites als Liste. Antippen öffnet die Seite im SFSafariViewController (in der App,
/// ohne Tracking-Parameter). compact: kleine Chips für den Kopf der Community-Seite; sonst Zeilen wie im Profil.
struct GVWebsitesSection: View {
    var compact = false

    @State private var opened: GVWebsite?

    private let websites = GoVitalConfig.websites.filter { $0.url != nil }

    var body: some View {
        Group {
            if compact {
                VStack(alignment: .leading, spacing: 8) {
                    Label("Websites", systemImage: "globe")
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.muted)
                        .accessibilityAddTraits(.isHeader)
                    GVFlowLayout(spacing: 8) {
                        ForEach(websites) { site in
                            Button { opened = site } label: { chip(site) }
                                .buttonStyle(.plain)
                                .accessibilityLabel("\(site.host), Website öffnen")
                        }
                    }
                }
            } else {
                VStack(spacing: 0) {
                    ForEach(Array(websites.enumerated()), id: \.element.id) { index, site in
                        if index > 0 { Divider().overlay(GVStyle.hairline) }
                        Button { opened = site } label: { row(site) }
                            .buttonStyle(.plain)
                            .accessibilityLabel("\(site.title), \(site.host). Website öffnen")
                    }
                }
            }
        }
        .sheet(item: $opened) { site in
            if let url = site.url {
                GVSafariView(url: url)
                    .ignoresSafeArea()
            }
        }
    }

    private func chip(_ site: GVWebsite) -> some View {
        HStack(spacing: 6) {
            Image(systemName: "safari")
                .font(.system(size: 12, weight: .bold))
                .accessibilityHidden(true)
            Text(site.host)
                .font(GVStyle.font(13, .semibold, relativeTo: .subheadline))
                .lineLimit(1)
        }
        .foregroundStyle(GVStyle.mint)
        .padding(.horizontal, 12)
        .frame(minHeight: 36)
        .background(GVStyle.mint.opacity(0.12), in: Capsule())
        .overlay(Capsule().strokeBorder(GVStyle.mint.opacity(0.4), lineWidth: 1))
        .contentShape(Capsule())
    }

    private func row(_ site: GVWebsite) -> some View {
        HStack(spacing: 14) {
            Image(systemName: "globe")
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(GVStyle.mint)
                .frame(width: 34, height: 34)
                .background(GVStyle.mint.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(site.title)
                    .font(GVStyle.font(16, .medium))
                    .foregroundStyle(GVStyle.text)
                Text(site.host)
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
            }
            Spacer()
            Image(systemName: "arrow.up.right")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(GVStyle.muted)
                .accessibilityHidden(true)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 9)
        .contentShape(Rectangle())
    }
}

/// SFSafariViewController für SwiftUI.
struct GVSafariView: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        let configuration = SFSafariViewController.Configuration()
        configuration.entersReaderIfAvailable = false
        let controller = SFSafariViewController(url: url, configuration: configuration)
        controller.dismissButtonStyle = .close
        return controller
    }

    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
