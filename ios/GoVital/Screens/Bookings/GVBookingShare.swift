import CoreImage.CIFilterBuiltins
import SwiftUI
import UIKit

/// Kurzer Hinweis unten am Rand, z. B. „Link kopiert“. Verschwindet nach zwei Sekunden.
struct GVToastModifier: ViewModifier {
    @Binding var text: String?

    func body(content: Content) -> some View {
        content.overlay(alignment: .bottom) {
            if let text {
                Label(text, systemImage: "checkmark.circle.fill")
                    .font(GVStyle.font(14, .semibold))
                    .foregroundStyle(GVStyle.text)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                    .background(GVStyle.card, in: Capsule())
                    .overlay(Capsule().strokeBorder(GVStyle.accent.opacity(0.35), lineWidth: 1))
                    .padding(.bottom, 28)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .task(id: text) {
                        UIAccessibility.post(notification: .announcement, argument: text)
                        try? await Task.sleep(for: .seconds(2))
                        withAnimation { self.text = nil }
                    }
            }
        }
        .animation(.easeOut(duration: 0.2), value: text)
    }
}

extension View {
    func gvToast(_ text: Binding<String?>) -> some View { modifier(GVToastModifier(text: text)) }
}

/// QR-Code aus einem Text (CoreImage, ohne Netz).
enum GVQRCode {
    static func image(for text: String, scale: CGFloat = 12) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage?.transformed(by: CGAffineTransform(scaleX: scale, y: scale)) else { return nil }
        let context = CIContext()
        guard let cgImage = context.createCGImage(output, from: output.extent) else { return nil }
        // Mit weißem Rand, damit Kameras den Code auch auf dunklem Grund erkennen.
        let size = CGSize(width: output.extent.width + 4 * scale, height: output.extent.height + 4 * scale)
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).image { context in
            UIColor.white.setFill()
            context.fill(CGRect(origin: .zero, size: size))
            UIImage(cgImage: cgImage).draw(in: CGRect(x: 2 * scale, y: 2 * scale, width: output.extent.width, height: output.extent.height))
        }
    }
}

/// Karte „Teilen“ im Terminart-Formular: Link-Vorschau, „Link kopieren“, „QR-Code“, „Teilen“.
struct GVBookingShareCard: View {
    let url: URL
    let title: String
    @Binding var toast: String?

    @State private var showsQR = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Teilen", symbol: "square.and.arrow.up")
            Text(url.absoluteString)
                .font(GVStyle.font(14, .medium).monospaced())
                .foregroundStyle(GVStyle.accentLight)
                .lineLimit(2)
                .truncationMode(.middle)
                .textSelection(.enabled)
            Button {
                UIPasteboard.general.url = url
                toast = "Link kopiert"
            } label: {
                Label("Link kopieren", systemImage: "doc.on.doc")
            }
            .buttonStyle(GVGlassButtonStyle())
            Button {
                showsQR = true
            } label: {
                Label("QR-Code", systemImage: "qrcode")
            }
            .buttonStyle(GVGlassButtonStyle())
            ShareLink(item: url, subject: Text(title)) {
                Label("Teilen", systemImage: "square.and.arrow.up")
            }
            .buttonStyle(GVGlassButtonStyle())
        }
        .gvGlassCard(cornerRadius: 20)
        .sheet(isPresented: $showsQR) {
            GVBookingQRSheet(url: url, title: title)
        }
    }
}

/// Großer QR-Code mit „Bild sichern“ über das System-Teilen (dort „Bild sichern“ – ohne eigene Fotos-Berechtigung).
struct GVBookingQRSheet: View {
    @Environment(\.dismiss) private var dismiss
    let url: URL
    let title: String

    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                if let image = GVQRCode.image(for: url.absoluteString) {
                    Image(uiImage: image)
                        .interpolation(.none)
                        .resizable()
                        .scaledToFit()
                        .frame(maxWidth: 300)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .accessibilityLabel("QR-Code für \(title)")
                    Text(title)
                        .font(GVStyle.font(17, .bold, relativeTo: .headline))
                        .foregroundStyle(GVStyle.text)
                        .multilineTextAlignment(.center)
                    ShareLink(item: Image(uiImage: image),
                              preview: SharePreview("QR-Code \(title)", image: Image(uiImage: image))) {
                        Label("Bild sichern", systemImage: "square.and.arrow.down")
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                } else {
                    GVErrorCard(text: AppError.genericMessage)
                }
                Spacer()
            }
            .padding(24)
            .frame(maxWidth: .infinity)
            .background(GVBackground())
            .navigationTitle("QR-Code")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fertig") { dismiss() }
                }
            }
        }
        .tint(GVStyle.accent)
        .presentationDetents([.large])
    }
}
