import AVFoundation
import SwiftUI
import UIKit
import VisionKit

/// Vollbild-Sheet „QR-Code scannen“ (VisionKit DataScanner). Ein GoVital-Einladungslink geht über onCode zurück;
/// fremde Codes zeigen einen Hinweis. Ohne Kamerazugriff: Einstellungen öffnen oder den Code eintippen.
struct GVQRScannerSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    /// Erkannter Einladungscode. Das Sheet schließt sich danach selbst.
    let onCode: (String) -> Void
    /// „Code stattdessen eintippen“.
    let onTypeInstead: () -> Void

    private enum Access { case checking, granted, denied, unsupported }

    @State private var access: Access = .checking
    @State private var foreignHint = false
    @State private var handled = false

    var body: some View {
        NavigationStack {
            ZStack {
                Color.black.ignoresSafeArea()
                switch access {
                case .checking:
                    ProgressView().tint(GVStyle.accent)
                case .granted:
                    GVDataScanner { text in
                        guard !handled else { return }
                        if let code = GVInviteCode.fromScanned(text) {
                            handled = true
                            onCode(code)
                            dismiss()
                        } else {
                            foreignHint = true
                        }
                    }
                    .ignoresSafeArea()
                    .overlay(alignment: .bottom) { hint }
                case .denied:
                    blocked(text: "Ohne Kamerazugriff kann GoVital den QR-Code nicht lesen.", offersSettings: true)
                case .unsupported:
                    blocked(text: "Auf diesem Gerät kann GoVital keine QR-Codes lesen.", offersSettings: false)
                }
            }
            .navigationTitle("QR-Code scannen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                        .foregroundStyle(GVStyle.accent)
                }
            }
        }
        .task { await checkAccess() }
        .task(id: foreignHint) {
            guard foreignHint else { return }
            try? await Task.sleep(for: .seconds(2.5))
            foreignHint = false
        }
    }

    private var hint: some View {
        VStack(spacing: 10) {
            if foreignHint {
                Label("Das ist kein GoVital-Einladungscode.", systemImage: "exclamationmark.circle.fill")
                    .font(GVStyle.font(14, .semibold))
                    .foregroundStyle(Color(hex: 0xE58A85))
                    .transition(.opacity)
            }
            Text("Halte die Kamera auf den Einladungs-QR-Code.")
                .font(GVStyle.font(15, .medium))
                .foregroundStyle(GVStyle.text)
                .multilineTextAlignment(.center)
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 14)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .padding(.horizontal, 24)
        .padding(.bottom, 32)
        .animation(.easeOut(duration: 0.2), value: foreignHint)
        .accessibilityElement(children: .combine)
    }

    private func blocked(text: String, offersSettings: Bool) -> some View {
        VStack(spacing: 16) {
            Image(systemName: "camera.fill")
                .font(.system(size: 40, weight: .semibold))
                .foregroundStyle(GVStyle.accent)
                .accessibilityHidden(true)
            Text(text)
                .font(GVStyle.font(16, .medium))
                .foregroundStyle(GVStyle.text)
                .multilineTextAlignment(.center)
            if offersSettings {
                Button("Einstellungen öffnen") {
                    if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                }
                .buttonStyle(GVPrimaryButtonStyle())
            }
            Button("Code stattdessen eintippen") {
                onTypeInstead()
                dismiss()
            }
            .buttonStyle(GVGlassButtonStyle())
        }
        .padding(24)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(GVBackground())
    }

    private func checkAccess() async {
        guard DataScannerViewController.isSupported else {
            access = .unsupported
            return
        }
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            access = DataScannerViewController.isAvailable ? .granted : .denied
        case .notDetermined:
            let granted = await AVCaptureDevice.requestAccess(for: .video)
            access = granted && DataScannerViewController.isAvailable ? .granted : .denied
        default:
            access = .denied
        }
    }
}

/// DataScannerViewController für QR-Codes. Meldet jeden erkannten Text (auch wiederholt), die Ansicht entscheidet.
private struct GVDataScanner: UIViewControllerRepresentable {
    let onText: (String) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let controller = DataScannerViewController(recognizedDataTypes: [.barcode(symbologies: [.qr])],
                                                   qualityLevel: .balanced,
                                                   recognizesMultipleItems: false,
                                                   isHighFrameRateTrackingEnabled: false,
                                                   isHighlightingEnabled: true)
        controller.delegate = context.coordinator
        try? controller.startScanning()
        return controller
    }

    func updateUIViewController(_ controller: DataScannerViewController, context: Context) {
        context.coordinator.onText = onText
    }

    static func dismantleUIViewController(_ controller: DataScannerViewController, coordinator: Coordinator) {
        controller.stopScanning()
    }

    func makeCoordinator() -> Coordinator { Coordinator(onText: onText) }

    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        var onText: (String) -> Void
        private var lastText: String?

        init(onText: @escaping (String) -> Void) {
            self.onText = onText
        }

        func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
            report(addedItems)
        }

        func dataScanner(_ dataScanner: DataScannerViewController, didTapOn item: RecognizedItem) {
            lastText = nil
            report([item])
        }

        private func report(_ items: [RecognizedItem]) {
            for item in items {
                guard case .barcode(let barcode) = item, let text = barcode.payloadStringValue else { continue }
                // Derselbe Code steht oft mehrfach hintereinander im Bild: nur einmal melden.
                guard text != lastText else { continue }
                lastText = text
                onText(text)
            }
        }
    }
}
