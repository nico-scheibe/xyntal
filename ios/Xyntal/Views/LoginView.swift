import AuthenticationServices
import SwiftUI

struct LoginView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.colorScheme) private var colorScheme

    @State private var email = ""
    @State private var password = ""
    @State private var code = ""
    /// Wird eingeblendet, sobald der Server einen 2FA-Code verlangt.
    @State private var needsCode = false
    @State private var isWorking = false
    @State private var errorText: String?
    /// Öffentliche Community als Gast, ohne Konto.
    @State private var showsCommunity = false
    /// Der Nutzer hat „Mit E-Mail anmelden“ getippt.
    @State private var showsEmail = false

    /// Anbieter, die der Server gerade meldet. nil, solange die Konfiguration lädt oder nicht lesbar war: dann gibt es keine Anbieter-Knöpfe.
    @State private var providers: OAuthProviderAvailability?
    /// Eine Anbieter-Anmeldung läuft (Apple-Dialog, Web-Fenster oder Server).
    @State private var isExternalWorking = false
    /// Roher Nonce der laufenden Apple-Anmeldung. Wird beim Start der Apple-Anfrage gesetzt.
    @State private var appleNonce: String?
    /// Anbieter-Anmeldung, die einen 2FA-Code verlangt. Der Code geht dann an /complete statt an die Passwort-Anmeldung.
    @State private var pendingExternal: PendingExternalTwoFactor?
    /// Erste Anmeldung über einen Anbieter ohne Konto: das Geburtsdatum wird im Blatt abgefragt.
    @State private var birthDateRequest: PendingExternalBirthDate?
    /// Anbieter des Website-Kontos (Supabase), z. B. "google". Leer, solange unbekannt.
    @State private var websiteProviders: Set<String> = []
    /// Website-Anmeldung, die noch den Zwei-Faktor-Code der App braucht. Hält das Website-Token bis dahin.
    @State private var pendingWebsiteToken: String?
    @State private var webSignIn = WebSignInRunner()

    @FocusState private var focusedField: Field?

    private enum Field {
        case email
        case password
        case code
    }

    private var canSubmit: Bool {
        guard !isWorking, !isExternalWorking else { return false }
        let trimmedCode = code.trimmingCharacters(in: .whitespacesAndNewlines)
        // Anbieter-2FA: E-Mail und Passwort sind gesperrt, also zählt nur der Code.
        if pendingExternal != nil || pendingWebsiteToken != nil {
            return !trimmedCode.isEmpty
        }
        // Passwort-Anmeldung, ggf. mit 2FA-Code.
        return !email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && !password.isEmpty
            && (!needsCode || !trimmedCode.isEmpty)
    }

    /// E-Mail-Felder sind eingeklappt, bis jemand sie öffnet oder ein 2FA-Code nötig ist.
    private var showsEmailFields: Bool {
        showsEmail || needsCode || pendingExternal != nil || pendingWebsiteToken != nil
    }

    /// E-Mail und Passwort sind gesperrt, solange eine Anbieter-Anmeldung auf den Code wartet.
    private var isAwaitingProviderCode: Bool {
        pendingExternal != nil || pendingWebsiteToken != nil
    }

    /// Google über den App-Server oder, wie in der Desktop-App, über das Website-Konto.
    private var showsGoogle: Bool {
        (providers?.google ?? false) || (providers?.website != nil && websiteProviders.contains("google"))
    }

    private var hasProviders: Bool {
        guard let providers else { return false }
        return providers.apple || showsGoogle || providers.discord
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 28) {
                    header

                    if let message = errorText ?? session.notice {
                        Label(message, systemImage: "exclamationmark.circle.fill")
                            .font(.subheadline)
                            .foregroundStyle(.red)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(14)
                            .background(Color.red.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }

                    VStack(spacing: 12) {
                        NavigationLink {
                            PhoneSignInView()
                        } label: {
                            Label("Mit Handynummer weiter", systemImage: "phone.fill")
                        }
                        .buttonStyle(LoginFilledButtonStyle())
                        .disabled(isWorking || isExternalWorking)

                        Text("Wir schicken dir einen Code per SMS. Kein Passwort nötig.")
                            .font(.footnote)
                            .foregroundStyle(Theme.muted)
                            .multilineTextAlignment(.center)
                    }

                    VStack(spacing: 12) {
                        ExternalSignInDivider()

                        if let providers, hasProviders {
                            if providers.apple {
                                SignInWithAppleButton(.signIn, onRequest: prepareAppleRequest, onCompletion: finishAppleSignIn)
                                    .signInWithAppleButtonStyle(colorScheme == .dark ? .white : .black)
                                    .frame(height: ProviderSignInButtonStyle.height)
                                    .clipShape(RoundedRectangle(cornerRadius: ProviderSignInButtonStyle.cornerRadius, style: .continuous))
                                    .disabled(isExternalWorking)
                            }
                            if showsGoogle {
                                Button("Mit Google anmelden") {
                                    if providers.google {
                                        startWebSignIn(.google)
                                    } else if let website = providers.website {
                                        startWebsiteSignIn(website, provider: "google")
                                    }
                                }
                                    .buttonStyle(ProviderSignInButtonStyle(provider: .google))
                                    .disabled(isExternalWorking)
                            }
                            if providers.discord {
                                Button("Mit Discord anmelden") { startWebSignIn(.discord) }
                                    .buttonStyle(ProviderSignInButtonStyle(provider: .discord))
                                    .disabled(isExternalWorking)
                            }
                        }

                        emailSection
                    }

                    inviteCard

                    HStack(spacing: 4) {
                        Text("Neu bei Xyntal?")
                            .foregroundStyle(Theme.muted)
                        NavigationLink("Konto erstellen") {
                            RegisterView()
                        }
                        .fontWeight(.semibold)
                        .foregroundStyle(Theme.accentText)
                    }
                    .font(.subheadline)
                }
                .padding(.horizontal, 24)
                .padding(.top, 32)
                .padding(.bottom, 16)
                .frame(maxWidth: 520)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
            // Eigene Leiste am unteren Rand: liegt unter dem Inhalt, nie darüber.
            .safeAreaInset(edge: .bottom) {
                Button {
                    showsCommunity = true
                } label: {
                    Label("Community ansehen – ohne Konto", systemImage: "eye")
                        .font(.footnote.weight(.medium))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                }
                .foregroundStyle(Theme.muted)
                .background(.bar)
            }
            .toolbar(.hidden, for: .navigationBar)
            .sheet(isPresented: $showsCommunity) {
                CommunityView(onDone: { showsCommunity = false })
            }
            .sheet(item: $birthDateRequest) { request in
                ExternalBirthDateSheet(request: request) { text in
                    // Zu jung: Der Ablauf endet, der Hinweis steht im Anmeldeblatt.
                    errorText = text
                    AccessibilityNotification.Announcement(text).post()
                }
            }
            .task {
                providers = try? await session.api.authConfig()
                if let website = providers?.website {
                    websiteProviders = await website.providers()
                }
            }
        }
    }

    /// Marke oben: Zeichen, Name und eine Zeile, worum es geht.
    private var header: some View {
        VStack(spacing: 14) {
            Text("X")
                .font(.system(size: 40, weight: .heavy, design: .rounded))
                .foregroundStyle(Theme.ink)
                .frame(width: 76, height: 76)
                .background(Theme.accent, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .shadow(color: Theme.accent.opacity(0.35), radius: 14, y: 6)
                .accessibilityHidden(true)
            Text("Willkommen bei Xyntal")
                .font(.title.weight(.bold))
                .multilineTextAlignment(.center)
            Text("Deine Communitys, Gruppen und Projekte an einem Ort.")
                .font(.subheadline)
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
        }
        .padding(.top, 8)
    }

    /// E-Mail-Anmeldung: eingeklappt als ruhiger Knopf, ausgeklappt als Felder mit „Anmelden“.
    @ViewBuilder
    private var emailSection: some View {
        if showsEmailFields {
            VStack(spacing: 10) {
                TextField("E-Mail", text: $email)
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.next)
                    .focused($focusedField, equals: .email)
                    .onSubmit { focusedField = .password }
                    .disabled(isAwaitingProviderCode)
                    .modifier(LoginFieldStyle())

                SecureField("Passwort", text: $password)
                    .textContentType(.password)
                    .submitLabel(needsCode ? .next : .go)
                    .focused($focusedField, equals: .password)
                    .onSubmit {
                        if needsCode {
                            focusedField = .code
                        } else {
                            submit()
                        }
                    }
                    .disabled(isAwaitingProviderCode)
                    .modifier(LoginFieldStyle())

                if needsCode {
                    TextField("Zwei-Faktor-Code", text: $code)
                        .textContentType(.oneTimeCode)
                        .keyboardType(.numberPad)
                        .submitLabel(.go)
                        .focused($focusedField, equals: .code)
                        .onSubmit { submit() }
                        .modifier(LoginFieldStyle())
                }

                Button {
                    submit()
                } label: {
                    if isWorking {
                        ProgressView()
                    } else {
                        Text("Anmelden")
                    }
                }
                .buttonStyle(LoginFilledButtonStyle())
                .disabled(!canSubmit)
                .accessibilityLabel("Anmelden")
            }
            .transition(.opacity.combined(with: .move(edge: .top)))
        } else {
            Button {
                withAnimation(.snappy) { showsEmail = true }
                focusedField = .email
            } label: {
                Label("Mit E-Mail anmelden", systemImage: "envelope")
            }
            .buttonStyle(LoginOutlineButtonStyle())
            .disabled(isExternalWorking)
        }
    }

    /// Nach der Installation aus einem Einladungslink: Die Webseite hat den Link kopiert.
    /// PasteButton liest die Zwischenablage erst auf Tipp, ohne Rückfrage des Systems.
    private var inviteCard: some View {
        HStack(spacing: 14) {
            Image(systemName: "envelope.open.fill")
                .font(.title3)
                .foregroundStyle(Theme.accentText)
                .frame(width: 44, height: 44)
                .background(Theme.accent.opacity(0.15), in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text("Eingeladen worden?")
                    .font(.subheadline.weight(.semibold))
                Text("Link kopiert? Dann hier einsetzen.")
                    .font(.footnote)
                    .foregroundStyle(Theme.muted)
            }
            Spacer(minLength: 8)
            PasteButton(payloadType: String.self) { strings in
                guard let text = strings.first else { return }
                Task { @MainActor in
                    if !InviteStore.shared.handle(text: text) {
                        errorText = "In der Zwischenablage ist kein Einladungslink."
                    }
                }
            }
            .labelStyle(.titleOnly)
            .buttonBorderShape(.capsule)
            .tint(Theme.accent)
        }
        .padding(14)
        .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    /// Setzt "isWorking" synchron, damit ein zweiter Tipp vor dem Start der Anmeldung ignoriert wird.
    private func submit() {
        guard canSubmit else { return }
        if let pending = pendingExternal {
            completePendingExternalSignIn(pending)
            return
        }
        if let accessToken = pendingWebsiteToken {
            let enteredCode = code.trimmingCharacters(in: .whitespacesAndNewlines)
            isExternalWorking = true
            errorText = nil
            Task {
                await finishWebsiteSignIn(accessToken: accessToken) {
                    try await session.api.websiteLogin(accessToken: accessToken, code: enteredCode)
                }
            }
            return
        }
        isWorking = true
        errorText = nil
        Task { await signIn() }
    }

    private func signIn() async {
        defer { isWorking = false }
        do {
            try await session.signIn(
                email: email.trimmingCharacters(in: .whitespacesAndNewlines),
                password: password,
                code: needsCode ? code.trimmingCharacters(in: .whitespacesAndNewlines) : nil
            )
            password = ""
            code = ""
        } catch is CancellationError {
            return
        } catch AppError.twoFactor(let text, _) {
            // Das Passwort bleibt stehen, damit nur der Code nachgereicht werden muss.
            needsCode = true
            errorText = text
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    // MARK: - Anbieter-Anmeldung

    /// Apple-Anfrage: frischer Nonce. An Apple geht nur sein SHA256, den Rohwert behält die App bis zur Antwort.
    private func prepareAppleRequest(_ request: ASAuthorizationAppleIDRequest) {
        let rawNonce = ExternalSignInSupport.makeRawNonce()
        appleNonce = rawNonce
        request.requestedScopes = [.fullName, .email]
        request.nonce = ExternalSignInSupport.sha256Hex(rawNonce)
    }

    private func finishAppleSignIn(_ result: Result<ASAuthorization, Error>) {
        let pendingNonce = appleNonce
        appleNonce = nil
        switch result {
        case .success(let authorization):
            guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
                  let tokenData = credential.identityToken,
                  let identityToken = String(data: tokenData, encoding: .utf8),
                  let rawNonce = pendingNonce else {
                errorText = AppError.genericMessage
                return
            }
            beginExternalSignIn()
            Task {
                await finishExternalSignIn(.apple) {
                    try await session.api.appleLogin(identityToken: identityToken, rawNonce: rawNonce)
                }
            }
        case .failure(let error):
            // Abbruch im Apple-Dialog ist kein Fehler.
            if (error as? ASAuthorizationError)?.code == .canceled { return }
            errorText = AppError.displayText(for: error)
        }
    }

    /// Google und Discord: Startadresse holen, Web-Anmeldung, Code an den Server zum Abschluss geben.
    private func startWebSignIn(_ provider: ExternalSignInProvider) {
        beginExternalSignIn()
        Task {
            await finishExternalSignIn(provider) {
                let startURL = try await session.api.oauthStartURL(provider: provider)
                let callbackURL = try await webSignIn.run(url: startURL)
                let (authCode, state) = try ExternalSignInSupport.codeAndState(from: callbackURL)
                return try await session.api.oauthCallback(provider: provider, code: authCode, state: state)
            }
        }
    }

    /// Zweiter Schritt nach 2FA: der eingegebene Code geht mit dem Ticket an /complete.
    private func completePendingExternalSignIn(_ pending: PendingExternalTwoFactor) {
        let enteredCode = code.trimmingCharacters(in: .whitespacesAndNewlines)
        isExternalWorking = true
        errorText = nil
        Task {
            await finishExternalSignIn(pending.provider) {
                try await session.api.completeExternalLogin(provider: pending.provider,
                                                            ticket: pending.ticket,
                                                            code: enteredCode)
            }
        }
    }

    /// Setzt den Zustand zurück, bevor eine neue Anbieter-Anmeldung startet.
    private func beginExternalSignIn() {
        errorText = nil
        pendingExternal = nil
        pendingWebsiteToken = nil
        needsCode = false
        code = ""
        isExternalWorking = true
    }

    /// Gemeinsamer Abschluss: Token speichern, oder bei 2FA das Code-Feld zeigen. Abbruch durch den Nutzer bleibt ohne Meldung.
    private func finishExternalSignIn(_ provider: ExternalSignInProvider, _ work: () async throws -> String) async {
        defer { isExternalWorking = false }
        do {
            let token = try await work()
            try await session.signIn(withToken: token)
            pendingExternal = nil
            code = ""
        } catch is CancellationError {
            return
        } catch AppError.twoFactor(let text, let ticket?) {
            pendingExternal = PendingExternalTwoFactor(provider: provider, ticket: ticket)
            needsCode = true
            errorText = text
        } catch AppError.birthDateRequired(_, let ticket?) {
            // Kein Konto für diese Anmeldung: Das Blatt fragt das Geburtsdatum ab und schließt den Abschluss mit dem Fahrschein.
            birthDateRequest = PendingExternalBirthDate(provider: provider, ticket: ticket)
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    /// Abschluss der Website-Anmeldung: Sitzung speichern, bei 2FA das Code-Feld zeigen, bei neuem Konto nach dem Geburtsdatum fragen.
    fileprivate func finishWebsiteSignIn(accessToken: String, _ work: () async throws -> String) async {
        defer { isExternalWorking = false }
        do {
            let token = try await work()
            try await session.signIn(withToken: token)
            pendingWebsiteToken = nil
            code = ""
        } catch is CancellationError {
            return
        } catch AppError.twoFactor(let text, _) {
            pendingWebsiteToken = accessToken
            needsCode = true
            errorText = text
        } catch AppError.birthDateRequired {
            birthDateRequest = PendingExternalBirthDate(provider: .google, ticket: "", websiteAccessToken: accessToken)
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

extension LoginView {
    /// Google (oder ein anderer Anbieter) über das Website-Konto, wie in der Desktop-App.
    fileprivate func startWebsiteSignIn(_ website: WebsiteAuthConfig, provider: String) {
        let verifier = WebsiteAuthConfig.newVerifier()
        guard let url = website.authorizeURL(provider: provider, challenge: WebsiteAuthConfig.challenge(for: verifier)) else {
            errorText = AppError.genericMessage
            return
        }
        beginExternalSignIn()
        Task {
            var accessToken: String?
            do {
                let callbackURL = try await webSignIn.run(url: url)
                let authCode = try WebsiteAuthConfig.code(from: callbackURL)
                accessToken = try await website.exchange(code: authCode, verifier: verifier)
            } catch is CancellationError {
                isExternalWorking = false
                return
            } catch {
                isExternalWorking = false
                errorText = AppError.displayText(for: error)
                return
            }
            guard let accessToken else { return }
            await finishWebsiteSignIn(accessToken: accessToken) {
                try await session.api.websiteLogin(accessToken: accessToken)
            }
        }
    }
}

/// Anbieter-Anmeldung wartet auf den 2FA-Code. Das Ticket gehört zu diesem Anbieter und läuft beim Server ab.
private struct PendingExternalTwoFactor {
    let provider: ExternalSignInProvider
    let ticket: String
}

/// Erste Anmeldung über einen Anbieter wartet auf das Geburtsdatum. Der Fahrschein gehört zu diesem Anbieter.
/// Schließt der Nutzer das Blatt, ist der Fahrschein mit dem Blatt verworfen.
private struct PendingExternalBirthDate: Identifiable {
    let provider: ExternalSignInProvider
    let ticket: String
    /// Gesetzt bei der Anmeldung über das Website-Konto: Das Datum geht dann mit diesem Token an /auth/supabase.
    var websiteAccessToken: String? = nil

    var id: String { websiteAccessToken ?? ticket }
}

/// Blatt für das Geburtsdatum bei der ersten Anmeldung über einen Anbieter. Abbrechen oder Wischen verwirft den Fahrschein ohne Meldung.
private struct ExternalBirthDateSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let provider: ExternalSignInProvider
    let websiteAccessToken: String?
    /// Wird ersetzt, wenn der Server das Datum noch einmal verlangt und einen neuen Fahrschein gibt.
    @State private var ticket: String
    @State private var birthDate: Date?
    @State private var isPickerVisible = false
    @State private var isWorking = false
    @State private var errorText: String?
    /// Der Server lehnt wegen des Alters ab. Der Aufrufer zeigt den Hinweis im Anmeldeblatt.
    let onUnderage: (String) -> Void

    init(request: PendingExternalBirthDate, onUnderage: @escaping (String) -> Void) {
        provider = request.provider
        websiteAccessToken = request.websiteAccessToken
        _ticket = State(initialValue: request.ticket)
        self.onUnderage = onUnderage
    }

    private var canSubmit: Bool {
        !isWorking && BirthDateRules.isOldEnough(birthDate)
    }

    private var isTooYoung: Bool {
        BirthDateRules.isTooYoung(birthDate)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("Dein Konto ist noch nicht angelegt. Dafür brauchen wir dein Geburtsdatum.")
                        .foregroundStyle(.secondary)
                }

                Section {
                    BirthDateFields(birthDate: $birthDate, isPickerVisible: $isPickerVisible)
                }

                if let errorText {
                    Section {
                        Text(errorText)
                            .foregroundStyle(.red)
                    }
                }

                Section {
                    PrimaryButton(title: "Konto erstellen", isBusy: isWorking) {
                        submit()
                    }
                    .disabled(!canSubmit)
                }
            }
            .navigationTitle("Geburtsdatum")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                        .disabled(isWorking)
                }
            }
            .onChange(of: isTooYoung) { _, nowTooYoung in
                if nowTooYoung {
                    AccessibilityNotification.Announcement(BirthDateRules.underageHint).post()
                }
            }
        }
        // Während der Server antwortet, kein Wischen: sonst läuft der Abschluss im Hintergrund weiter.
        .interactiveDismissDisabled(isWorking)
    }

    /// Setzt "isWorking" synchron, damit ein zweiter Tipp vor dem Start des Abschlusses ignoriert wird.
    private func submit() {
        guard canSubmit, let birthDate else { return }
        isWorking = true
        errorText = nil
        Task { await signUp(birthDate: birthDate) }
    }

    /// Abschluss mit Fahrschein und Geburtsdatum. Bei Erfolg wie nach /callback angemeldet.
    private func signUp(birthDate: Date) async {
        defer { isWorking = false }
        do {
            let iso = BirthDateRules.isoDate(birthDate)
            let token: String
            if let websiteAccessToken {
                token = try await session.api.websiteLogin(accessToken: websiteAccessToken, birthdate: iso)
            } else {
                token = try await session.api.signupExternal(provider: provider, ticket: ticket, birthdate: iso)
            }
            try await session.signIn(withToken: token)
            dismiss()
        } catch is CancellationError {
            return
        } catch AppError.birthDateRequired(_, let newTicket?) {
            // Der Server verlangt das Datum noch einmal und gibt einen neuen Fahrschein. Den übernehmen, das Blatt bleibt offen.
            ticket = newTicket
            errorText = "Bitte gib dein Geburtsdatum noch einmal ein."
        } catch AppError.underage(let text) {
            // Unter 16: Der Ablauf endet hier. Das Blatt schließt, der Fahrschein ist verworfen, der Hinweis steht im Anmeldeblatt.
            onUnderage(text)
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Trennlinie zwischen E-Mail-Anmeldung und Anbietern. Rein optisch, VoiceOver überspringt sie.
private struct ExternalSignInDivider: View {
    var body: some View {
        HStack(spacing: 12) {
            Rectangle()
                .fill(Theme.muted.opacity(0.4))
                .frame(height: 1)
            Text("oder")
                .font(.footnote)
                .foregroundStyle(Theme.muted)
            Rectangle()
                .fill(Theme.muted.opacity(0.4))
                .frame(height: 1)
        }
        .accessibilityHidden(true)
    }
}

/// Eingabefeld der Anmeldeseite: helle Fläche mit runden Ecken auf dem grauen Grund.
private struct LoginFieldStyle: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(.horizontal, 16)
            .frame(minHeight: 52)
            .background(Color(uiColor: .secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: ProviderSignInButtonStyle.cornerRadius + 4, style: .continuous))
    }
}

/// Hauptknopf in Akzentfarbe. Gesperrt wird er blasser, behält aber seine Farbe.
private struct LoginFilledButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .foregroundStyle(Theme.ink)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(Theme.accent, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .opacity(isEnabled ? (configuration.isPressed ? 0.8 : 1) : 0.45)
    }
}

/// Ruhiger Knopf mit Rand, für die E-Mail-Anmeldung.
private struct LoginOutlineButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: ProviderSignInButtonStyle.cornerRadius, style: .continuous)
        configuration.label
            .font(.body.weight(.semibold))
            .foregroundStyle(.primary)
            .frame(maxWidth: .infinity, minHeight: ProviderSignInButtonStyle.height)
            .background(shape.fill(Color(uiColor: .secondarySystemGroupedBackground)))
            .overlay(shape.strokeBorder(Color.primary.opacity(0.15), lineWidth: 1))
            .opacity(isEnabled ? (configuration.isPressed ? 0.7 : 1) : 0.45)
    }
}
