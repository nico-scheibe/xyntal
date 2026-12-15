import SwiftUI

/// Anmeldung mit Handynummer, so einfach wie bei WhatsApp: Nummer eingeben, Code aus dem SMS eintippen,
/// beim ersten Mal noch Name und Geburtsdatum. Danach ist die App angemeldet. Das SMS kommt nur bei der
/// Registrierung und auf einem neuen Telefon; danach hält der Gerätschlüssel die Anmeldung.
///
/// Als Inhalt einer Form gedacht (Beitritt per Link und „Mit Handynummer anmelden“).
struct PhoneSignInSections: View {
    @Environment(SessionStore.self) private var session

    /// Code aus dem Einladungslink. Der Server zählt das SMS dann gegen das Kontingent der Community.
    let inviteCode: String?

    private enum Step: Equatable {
        case number
        case code(verificationId: String, maskedPhone: String)
        case profile(ticket: String)
    }

    @State private var step: Step = .number
    @State private var phone = ""
    @State private var code = ""
    @State private var displayName = ""
    @State private var birthDate: Date?
    @State private var isPickerVisible = false
    @State private var isWorking = false
    @State private var errorText: String?
    @FocusState private var focused: Bool

    private static let privacyURL = URL(string: "https://xyntal.de/datenschutz")!
    private static let termsURL = URL(string: "https://xyntal.de/agb")!

    var body: some View {
        switch step {
        case .number:
            numberSection
        case .code(let verificationId, let masked):
            codeSection(verificationId: verificationId, masked: masked)
        case .profile(let ticket):
            profileSection(ticket: ticket)
        }
        if let errorText {
            Section {
                Text(errorText)
                    .foregroundStyle(.red)
            }
        }
    }

    // MARK: Nummer

    @ViewBuilder
    private var numberSection: some View {
        Section {
            TextField("Handynummer, z. B. 0151 2345678", text: $phone)
                .textContentType(.telephoneNumber)
                .keyboardType(.phonePad)
                .focused($focused)
                .onAppear { focused = true }
        } header: {
            Text("Deine Handynummer")
        } footer: {
            Text("Wir schicken dir einen Code per SMS. Deine Nummer sieht niemand, auch nicht die anderen Mitglieder.")
        }
        Section {
            PrimaryButton(title: "Code per SMS senden", isBusy: isWorking) {
                Task { await sendCode() }
            }
            .disabled(isWorking || phone.filter(\.isNumber).count < 6)
        }
    }

    private func sendCode() async {
        guard !isWorking else { return }
        isWorking = true
        errorText = nil
        defer { isWorking = false }
        do {
            let started = try await session.api.startPhoneSignIn(phone: phone, inviteCode: inviteCode)
            code = ""
            step = .code(verificationId: started.verificationId, maskedPhone: started.phone)
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    // MARK: Code

    @ViewBuilder
    private func codeSection(verificationId: String, masked: String) -> some View {
        Section {
            TextField("Code aus dem SMS", text: $code)
                .textContentType(.oneTimeCode)
                .keyboardType(.numberPad)
                .font(.title2.monospacedDigit())
                .focused($focused)
                .onAppear { focused = true }
                .onChange(of: code) { _, value in
                    // Sechs Ziffern sind ein vollständiger Code: gleich prüfen, ohne extra Tipp.
                    if value.filter(\.isNumber).count == 6, !isWorking {
                        Task { await verify(verificationId: verificationId) }
                    }
                }
        } header: {
            Text("Code eingeben")
        } footer: {
            Text("Wir haben den Code an \(masked) geschickt. Er gilt 10 Minuten.")
        }
        Section {
            PrimaryButton(title: "Weiter", isBusy: isWorking) {
                Task { await verify(verificationId: verificationId) }
            }
            .disabled(isWorking || code.filter(\.isNumber).count < 4)
            Button("Andere Nummer eingeben") {
                errorText = nil
                step = .number
            }
            .disabled(isWorking)
        }
    }

    private func verify(verificationId: String) async {
        guard !isWorking else { return }
        isWorking = true
        errorText = nil
        defer { isWorking = false }
        do {
            let result = try await session.api.verifyPhoneCode(verificationId: verificationId, code: code.filter(\.isNumber))
            if let token = result.token {
                try await session.signIn(phoneToken: token, deviceKey: result.deviceKey)
            } else if let ticket = result.signupTicket {
                step = .profile(ticket: ticket)
            } else {
                errorText = AppError.genericMessage
            }
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    // MARK: Profil (nur beim ersten Mal)

    @ViewBuilder
    private func profileSection(ticket: String) -> some View {
        Section {
            TextField("Dein Name", text: $displayName)
                .textContentType(.name)
                .focused($focused)
                .onAppear { focused = true }
        } header: {
            Text("Wie heißt du?")
        } footer: {
            Text("So sehen dich die anderen in der Community.")
        }
        Section {
            BirthDateFields(birthDate: $birthDate, isPickerVisible: $isPickerVisible)
        }
        Section {
            PrimaryButton(title: "Fertig", isBusy: isWorking) {
                Task { await register(ticket: ticket) }
            }
            .disabled(isWorking || displayName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                      || !BirthDateRules.isOldEnough(birthDate))
        } footer: {
            VStack(alignment: .leading, spacing: 6) {
                Text("Mit dem Erstellen deines Kontos stimmst du den AGB zu. Wie wir deine Daten verarbeiten, steht in der Datenschutzerklärung.")
                HStack(spacing: 16) {
                    Link("AGB", destination: Self.termsURL)
                    Link("Datenschutz", destination: Self.privacyURL)
                }
            }
        }
    }

    private func register(ticket: String) async {
        guard !isWorking, let birthDate else { return }
        isWorking = true
        errorText = nil
        defer { isWorking = false }
        do {
            let result = try await session.api.registerPhoneAccount(
                signupTicket: ticket,
                displayName: displayName.trimmingCharacters(in: .whitespacesAndNewlines),
                birthdate: BirthDateRules.isoDate(birthDate))
            guard let token = result.token else {
                errorText = AppError.genericMessage
                return
            }
            try await session.signIn(phoneToken: token, deviceKey: result.deviceKey)
        } catch AppError.message(let text) where text.contains("noch einmal") || text.contains("again") {
            // Fahrschein abgelaufen: von vorn mit der Nummer.
            errorText = text
            step = .number
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Eigener Bildschirm für „Mit Handynummer anmelden“ auf dem Anmeldebildschirm.
struct PhoneSignInView: View {
    var body: some View {
        Form {
            PhoneSignInSections(inviteCode: InviteStore.shared.pendingCode)
        }
        .navigationTitle("Mit Handynummer")
        .navigationBarTitleDisplayMode(.inline)
    }
}
