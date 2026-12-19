import SwiftUI

/// „Zugang anfragen“ ohne Konto (POST /brands/:id/access-requests). Das Honeypot-Feld website schickt die App
/// immer leer mit; sichtbar ist es nicht. Danach (auch bei Dublette oder Limit) dieselbe Bestätigung.
struct GoVitalAccessRequestView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var email = ""
    @State private var reason = ""
    @State private var isSending = false
    @State private var emailError: String?
    @State private var errorText: String?
    @State private var sent = false
    @FocusState private var focused: Field?

    private enum Field { case name, email, reason }

    private static let reasonLimit = 300

    private var trimmedName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var trimmedEmail: String { email.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var trimmedReason: String { reason.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var canSend: Bool {
        !isSending && trimmedName.count >= 2 && GVInviteFormat.looksLikeEmail(trimmedEmail) && !trimmedReason.isEmpty
    }

    var body: some View {
        ScrollView {
            if sent { confirmation } else { form }
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(sent)
    }

    private var form: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Zugang anfragen")
                .font(GVStyle.font(26, .bold, relativeTo: .title))
                .foregroundStyle(GVStyle.text)
            Text("Erzähl uns kurz, wer du bist. Die Admins lesen jede Anfrage.")
                .font(GVStyle.font(15))
                .foregroundStyle(GVStyle.muted)
                .padding(.bottom, 8)

            TextField("Name", text: $name)
                .textContentType(.name)
                .submitLabel(.next)
                .focused($focused, equals: .name)
                .onSubmit { focused = .email }
                .onChange(of: name) { _, value in if value.count > 80 { name = String(value.prefix(80)) } }
                .modifier(GVFieldStyle())

            VStack(alignment: .leading, spacing: 6) {
                TextField("E-Mail", text: $email)
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.next)
                    .focused($focused, equals: .email)
                    .onSubmit {
                        checkEmail()
                        focused = .reason
                    }
                    .onChange(of: email) { _, _ in emailError = nil }
                    .modifier(GVFieldStyle())
                if let emailError {
                    Text(emailError)
                        .font(GVStyle.font(13, .medium))
                        .foregroundStyle(.red)
                }
            }

            VStack(alignment: .leading, spacing: 6) {
                Text("Warum möchtest du dabei sein?")
                    .font(GVStyle.font(14, .semibold))
                    .foregroundStyle(GVStyle.text)
                TextField("Woran arbeitest du, was suchst du hier?", text: $reason, axis: .vertical)
                    .lineLimit(4, reservesSpace: true)
                    .focused($focused, equals: .reason)
                    .onChange(of: reason) { _, value in
                        if value.count > Self.reasonLimit { reason = String(value.prefix(Self.reasonLimit)) }
                    }
                    .gvField()
                Text("\(reason.count)/\(Self.reasonLimit)")
                    .font(GVStyle.font(12).monospacedDigit())
                    .foregroundStyle(GVStyle.muted)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .accessibilityLabel("\(reason.count) von \(Self.reasonLimit) Zeichen")
            }

            if let errorText {
                Label(errorText, systemImage: "exclamationmark.circle.fill")
                    .font(GVStyle.font(14, .medium))
                    .foregroundStyle(.red)
            }

            Button(action: send) {
                if isSending { ProgressView().tint(GVStyle.onAccent) } else { Text("Anfrage senden") }
            }
            .buttonStyle(GVPrimaryButtonStyle())
            .disabled(!canSend)
            .padding(.top, 6)
        }
        .padding(24)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity)
    }

    private var confirmation: some View {
        VStack(spacing: 18) {
            Image(systemName: "paperplane.circle.fill")
                .font(.system(size: 64, weight: .semibold))
                .foregroundStyle(GVStyle.accent)
                .padding(.top, 60)
                .accessibilityHidden(true)
            Text("Danke, deine Anfrage ist angekommen")
                .font(GVStyle.font(26, .bold, relativeTo: .title))
                .foregroundStyle(GVStyle.text)
                .multilineTextAlignment(.center)
            Text("Wenn es passt, bekommst du eine Einladung per E-Mail. Wir können nicht jede Anfrage annehmen – eine Antwort ist deshalb nicht garantiert.")
                .font(GVStyle.font(16))
                .foregroundStyle(GVStyle.muted)
                .multilineTextAlignment(.center)
            Button("Zurück zum Start") { dismiss() }
                .buttonStyle(GVPrimaryButtonStyle())
                .padding(.top, 8)
        }
        .padding(24)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity)
    }

    private func checkEmail() {
        if !trimmedEmail.isEmpty, !GVInviteFormat.looksLikeEmail(trimmedEmail) {
            emailError = APIClient.goVitalInviteEmailText
        }
    }

    private func send() {
        guard canSend else {
            checkEmail()
            return
        }
        isSending = true
        errorText = nil
        focused = nil
        Task {
            defer { isSending = false }
            do {
                try await session.api.goVitalRequestAccess(brandId: GoVitalConfig.brandId, name: trimmedName,
                                                           email: trimmedEmail, reason: trimmedReason)
                sent = true
            } catch is CancellationError {
                return
            } catch let error as AppError where error.isGoVitalMissingRoute {
                errorText = "Anfragen sind gerade nicht möglich. Bitte frag die Admins direkt nach einer Einladung."
            } catch {
                let text = AppError.displayText(for: error)
                if text == APIClient.goVitalInviteEmailText { emailError = text } else { errorText = text }
            }
        }
    }
}
