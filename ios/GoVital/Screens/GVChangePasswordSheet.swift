import SwiftUI

/// Profil → „Passwort ändern“: Code an die eigene Adresse (POST /auth/email-code/request), dann Code und neues Passwort
/// (POST /auth/password/set). Klappt auch für Konten ohne bekanntes Passwort, z. B. nach der Anmeldung mit Code.
struct GVChangePasswordSheet: View {
    let email: String
    let name: String
    /// Nach dem Speichern; das Profil zeigt dann „Passwort geändert“.
    let onChanged: () -> Void

    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    @State private var code = ""
    @State private var newPassword = ""
    @State private var codeSent = false
    @State private var isWorking = false
    @State private var errorText: String?
    @FocusState private var focused: Field?

    private enum Field { case code, password }

    private var rules: [PasswordRules.Rule: Bool] { PasswordRules.check(newPassword, email: email, name: name) }
    private var canSave: Bool {
        !isWorking && code.count == 6 && PasswordRules.allMet(newPassword, email: email, name: name)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Passwort ändern")
                        .font(GVStyle.font(26, .bold, relativeTo: .title))
                        .foregroundStyle(GVStyle.text)

                    if !codeSent {
                        Text("Zur Bestätigung schicken wir dir einen 6-stelligen Code an deine E-Mail-Adresse.")
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.muted)
                        Text(email)
                            .font(GVStyle.font(15, .semibold))
                            .foregroundStyle(GVStyle.text)
                            .padding(.bottom, 8)
                    } else {
                        Text("Wir haben dir einen Code an \(email) geschickt. Er gilt 10 Minuten.")
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.muted)
                            .padding(.bottom, 8)

                        TextField("6-stelliger Code", text: $code)
                            .textContentType(.oneTimeCode)
                            .keyboardType(.numberPad)
                            .focused($focused, equals: .code)
                            .onChange(of: code) { _, value in
                                let digits = String(value.filter { ("0"..."9").contains($0) }.prefix(6))
                                if digits != value { code = digits }
                            }
                            .modifier(GVFieldStyle())

                        SecureField("Neues Passwort", text: $newPassword)
                            .textContentType(.newPassword)
                            .submitLabel(.done)
                            .focused($focused, equals: .password)
                            .onSubmit(save)
                            .modifier(GVFieldStyle())

                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(PasswordRules.Rule.allCases) { rule in
                                let met = rules[rule] == true
                                Label(rule.text, systemImage: met ? "checkmark.circle.fill" : "circle")
                                    .font(GVStyle.font(13))
                                    .foregroundStyle(met ? GVStyle.leaf : GVStyle.muted)
                                    .accessibilityLabel("\(rule.text): \(met ? "erfüllt" : "noch nicht erfüllt")")
                            }
                        }
                        .padding(.horizontal, 4)
                    }

                    if let errorText {
                        Label(errorText, systemImage: "exclamationmark.circle.fill")
                            .font(GVStyle.font(14, .medium))
                            .foregroundStyle(.red)
                    }

                    Button(action: codeSent ? save : sendCode) {
                        if isWorking {
                            ProgressView().tint(GVStyle.onAccent)
                        } else {
                            Text(codeSent ? "Passwort speichern" : "Code senden")
                        }
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(codeSent ? !canSave : (isWorking || email.isEmpty))
                    .padding(.top, 6)

                    if codeSent {
                        Button("Code erneut senden", action: sendCode)
                            .font(GVStyle.font(14, .semibold))
                            .foregroundStyle(GVStyle.accent)
                            .disabled(isWorking)
                            .frame(maxWidth: .infinity, alignment: .trailing)
                            .frame(minHeight: 44)
                    }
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

    private func sendCode() {
        guard !isWorking, !email.isEmpty else { return }
        isWorking = true
        errorText = nil
        Task {
            defer { isWorking = false }
            do {
                try await session.api.goVitalRequestEmailCode(email: email)
                code = ""
                codeSent = true
                focused = .code
            } catch is CancellationError {
                return
            } catch {
                errorText = AppError.displayText(for: error)
            }
        }
    }

    private func save() {
        guard canSave else { return }
        isWorking = true
        errorText = nil
        let password = newPassword
        let enteredCode = code
        Task {
            defer { isWorking = false }
            do {
                try await session.withAccess { token in
                    try await session.api.goVitalSetPassword(code: enteredCode, newPassword: password, token: token)
                }
                newPassword = ""
                code = ""
                onChanged()
                dismiss()
            } catch is CancellationError {
                return
            } catch {
                errorText = AppError.displayText(for: error)
            }
        }
    }
}
