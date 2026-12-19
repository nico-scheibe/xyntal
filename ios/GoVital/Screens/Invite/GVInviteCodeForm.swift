import SwiftUI

/// Code-Feld mit „Weiter“ und „QR-Code scannen“ (Willkommen und Blatt „Einladungscode eingeben“).
/// Zustand (Eingabe, Fehler, Sperre nach 429) liegt im GVInviteCenter.
struct GVInviteCodeForm: View {
    @Environment(SessionStore.self) private var session
    @Environment(GVInviteCenter.self) private var invite

    @State private var showsScanner = false
    /// Gescannter Code: geht erst nach dem Schließen des Scanners an den Ablauf.
    @State private var scannedCode: String?
    @State private var focusAfterScanner = false
    @FocusState private var fieldFocused: Bool

    var body: some View {
        @Bindable var invite = invite
        VStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 6) {
                TextField("Einladungscode", text: $invite.codeText)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .keyboardType(.asciiCapable)
                    .submitLabel(.go)
                    .focused($fieldFocused)
                    .onSubmit { submit() }
                    .onChange(of: invite.codeText) { _, value in
                        // Eingefügter Link: nur den Code übernehmen. Sonst Großbuchstaben, Leerzeichen bleiben sichtbar.
                        if value.contains("/") {
                            let code = GVInviteCode.normalize(value)
                            if code != value { invite.codeText = code }
                        } else if value != value.uppercased() {
                            invite.codeText = value.uppercased()
                        }
                        invite.codeError = nil
                    }
                    .modifier(GVFieldStyle())
                    .accessibilityLabel("Einladungscode")

                if let error = invite.codeError {
                    Text(error)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }

            Button(action: submit) {
                if invite.isChecking {
                    ProgressView().tint(GVStyle.onAccent)
                } else {
                    Text("Weiter")
                }
            }
            .buttonStyle(GVPrimaryButtonStyle())
            .disabled(!invite.canContinue)
            // Nach 429 wird „Weiter“ nach 60 Sekunden von selbst wieder frei.
            .task(id: invite.blockedUntil) {
                guard let until = invite.blockedUntil else { return }
                let wait = until.timeIntervalSinceNow
                if wait > 0 { try? await Task.sleep(for: .seconds(wait)) }
                if !Task.isCancelled { invite.unblockIfExpired() }
            }

            Button {
                showsScanner = true
            } label: {
                Label("QR-Code scannen", systemImage: "qrcode.viewfinder")
            }
            .buttonStyle(GVGlassButtonStyle())
        }
        .fullScreenCover(isPresented: $showsScanner, onDismiss: {
            if let code = scannedCode {
                scannedCode = nil
                invite.openScanned(code)
            } else if focusAfterScanner {
                focusAfterScanner = false
                fieldFocused = true
            }
        }) {
            GVQRScannerSheet { code in
                scannedCode = code
            } onTypeInstead: {
                focusAfterScanner = true
            }
        }
    }

    private func submit() {
        guard invite.canContinue else { return }
        fieldFocused = false
        Task { await invite.checkEnteredCode(session: session) }
    }
}

/// Blatt „Einladungscode eingeben“ für angemeldete Konten ohne GoVital-Community.
struct GVInviteCodeEntrySheet: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Einladungscode eingeben")
                        .font(GVStyle.font(26, .bold, relativeTo: .title))
                        .foregroundStyle(GVStyle.text)
                    Text("Gib deinen Einladungscode ein oder scanne den QR-Code, den du bekommen hast.")
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.muted)
                        .padding(.bottom, 8)
                    GVInviteCodeForm()
                }
                .padding(24)
                .frame(maxWidth: 520)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(GVBackground())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                        .foregroundStyle(GVStyle.accent)
                }
            }
        }
        .presentationBackground(GVStyle.background)
    }
}
