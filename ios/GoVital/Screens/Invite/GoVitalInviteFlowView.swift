import SwiftUI

/// Einladungsablauf im Vollbild: Vorschau → Konto erstellen oder anmelden → Beitrittsfragen (falls nötig) → Ergebnis.
/// Funktioniert ohne und mit Sitzung; angemeldet wird direkt „Beitreten“ angeboten.
struct GoVitalInviteFlowView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(GVInviteCenter.self) private var invite

    let start: GVInviteStart

    enum Outcome: Equatable {
        case joined(communityId: String)
        case pending(communityId: String)
        case failed(String)
    }

    private enum Phase: Equatable {
        case loading
        case problem(String)
        case preview
        case questions
        case result(Outcome)
    }

    enum Route: Hashable { case signup, login }

    @State private var phase: Phase = .loading
    @State private var preview: GVInvitePreview?
    @State private var path: [Route] = []
    @State private var isJoining = false
    @State private var joinError: String?
    /// Nach „Ich habe schon ein Konto“: nach der Anmeldung automatisch einlösen.
    @State private var redeemAfterSignIn = false
    /// Die Anmeldung kam aus „Konto erstellen“ (verify löst selbst ein): kein zweites Einlösen.
    @State private var signedUpHere = false

    private var communityName: String {
        Optional(preview?.community.name ?? "").nonEmptyText ?? GoVitalConfig.displayName
    }

    private var isResult: Bool {
        if case .result = phase { return true }
        return false
    }

    var body: some View {
        NavigationStack(path: $path) {
            content
                .background(GVBackground())
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    if !isResult {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Schließen") { invite.active = nil }
                                .foregroundStyle(GVStyle.accent)
                        }
                    }
                }
                .navigationDestination(for: Route.self) { route in
                    switch route {
                    case .signup:
                        GVInviteSignupView(code: start.code, communityName: communityName,
                                           personal: preview?.personal ?? false,
                                           onWillSignIn: { signedUpHere = true },
                                           onFinished: handleSignup,
                                           onInvalidInvite: { showProblem(APIClient.goVitalInviteInvalidText) })
                    case .login:
                        GoVitalEmailLoginView()
                    }
                }
        }
        .tint(GVStyle.accent)
        .interactiveDismissDisabled(isResult)
        .task { await loadIfNeeded() }
        .onChange(of: session.state) { _, state in
            guard state == .signedIn, redeemAfterSignIn, !signedUpHere else { return }
            redeemAfterSignIn = false
            path = []
            Task { await proceedSignedIn(reload: true) }
        }
    }

    @ViewBuilder
    private var content: some View {
        switch phase {
        case .loading:
            VStack(spacing: 16) {
                ProgressView().tint(GVStyle.accent)
                Text("Einladung wird geprüft …")
                    .font(GVStyle.font(15, .medium))
                    .foregroundStyle(GVStyle.muted)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        case .problem(let message):
            problemView(message)
        case .preview:
            if let preview { previewView(preview) }
        case .questions:
            if let preview {
                GVInviteQuestionsView(communityName: communityName, questions: preview.community.questions) { answers in
                    await redeem(answers: answers)
                }
            }
        case .result(let outcome):
            GVInviteResultView(outcome: outcome, communityName: communityName,
                               personal: preview?.personal ?? false) { action in
                finish(outcome: outcome, action: action)
            }
        }
    }

    // MARK: Vorschau

    @State private var showsFullDescription = false

    private func previewView(_ preview: GVInvitePreview) -> some View {
        ScrollView {
            VStack(spacing: 18) {
                GVCommunityLogo(name: preview.community.name, logo: preview.community.avatar, size: 96)
                    .clipShape(Circle())
                    .shadow(color: Color(red: 0.95, green: 0.75, blue: 0.35).opacity(0.45), radius: 18)
                    .padding(.top, 24)
                    .accessibilityHidden(true)
                Text(communityName)
                    .font(GVStyle.font(26, .bold, relativeTo: .title))
                    .foregroundStyle(GVStyle.text)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)

                if let description = preview.community.description {
                    VStack(spacing: 6) {
                        Text(description)
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.muted)
                            .multilineTextAlignment(.center)
                            .lineLimit(showsFullDescription ? nil : 4)
                        if description.count > 160 {
                            Button(showsFullDescription ? "Weniger anzeigen" : "Mehr anzeigen") {
                                showsFullDescription.toggle()
                            }
                            .font(GVStyle.font(14, .semibold))
                            .foregroundStyle(GVStyle.accent)
                        }
                    }
                }

                if preview.personal || preview.needsApproval || preview.expiresAt != nil {
                    VStack(alignment: .leading, spacing: 12) {
                        if preview.personal {
                            VStack(alignment: .leading, spacing: 6) {
                                GVBadge(text: "Persönliche Einladung")
                                Text("Gilt nur für die E-Mail-Adresse, an die sie geschickt wurde.")
                                    .font(GVStyle.font(14))
                                    .foregroundStyle(GVStyle.text)
                            }
                        }
                        if preview.needsApproval {
                            Label("Nach deiner Anfrage entscheiden die Admins, ob du aufgenommen wirst.", systemImage: "person.badge.shield.checkmark")
                                .font(GVStyle.font(14))
                                .foregroundStyle(GVStyle.text)
                        }
                        if let expiresAt = preview.expiresAt {
                            Label("Gültig bis \(GVInviteFormat.longDate(expiresAt))", systemImage: "clock")
                                .font(GVStyle.font(14))
                                .foregroundStyle(GVStyle.text)
                        }
                    }
                    .gvGlassCard()
                }

                if let joinError {
                    Text(joinError)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                        .multilineTextAlignment(.center)
                }

                if session.state == .signedIn {
                    Button {
                        Task { await proceedSignedIn(reload: false) }
                    } label: {
                        if isJoining {
                            ProgressView().tint(GVStyle.onAccent)
                        } else {
                            Text(preview.needsApproval ? "Beitritt anfragen" : "Beitreten")
                        }
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(isJoining)
                } else {
                    Button("Konto erstellen und beitreten") {
                        path.append(.signup)
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    Button("Ich habe schon ein Konto") {
                        redeemAfterSignIn = true
                        path.append(.login)
                    }
                    .font(GVStyle.font(15, .semibold))
                    .foregroundStyle(GVStyle.accent)
                    .frame(minHeight: 44)
                }
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 32)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
    }

    private func problemView(_ message: String) -> some View {
        VStack(spacing: 18) {
            Spacer()
            GVLogo(size: 72)
            Text(message)
                .font(GVStyle.font(16, .medium))
                .foregroundStyle(GVStyle.text)
                .multilineTextAlignment(.center)
            Button("Anderen Code eingeben") { enterOtherCode() }
                .buttonStyle(GVPrimaryButtonStyle())
            Spacer()
        }
        .padding(.horizontal, 24)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity)
    }

    // MARK: Ablauf

    private func loadIfNeeded() async {
        // App-Start über einen Link: erst abwarten, ob eine Sitzung da ist (dann mit Token, inkl. state).
        var waited = 0
        while session.state == .loading, waited < 100 {
            try? await Task.sleep(for: .milliseconds(150))
            if Task.isCancelled { return }
            waited += 1
        }
        if let ready = start.preview {
            preview = ready
            await showPreview(ready)
            return
        }
        do {
            let loaded = try await GVInviteCenter.loadPreview(code: start.code, session: session)
            preview = loaded
            await showPreview(loaded)
        } catch is CancellationError {
            return
        } catch {
            showProblem(invite.message(for: error))
        }
    }

    /// Angemeldet und schon Mitglied: Community öffnen mit Hinweis. Anfrage schon offen: gleich das Ergebnis.
    private func showPreview(_ loaded: GVInvitePreview) async {
        guard session.state == .signedIn else {
            phase = .preview
            return
        }
        switch loaded.state {
        case "member":
            invite.toast = "Du bist schon Mitglied von \(Optional(loaded.community.name).nonEmptyText ?? GoVitalConfig.displayName)"
            invite.active = nil
            await community.inviteRedeemed(communityId: loaded.community.id, pending: false, session: session)
        case "pending":
            phase = .result(.pending(communityId: loaded.community.id))
        default:
            phase = .preview
        }
    }

    /// Angemeldet: Fragen zuerst (falls die Community sie stellt und Freigabe nötig ist), sonst gleich einlösen.
    private func proceedSignedIn(reload: Bool) async {
        if reload {
            phase = .loading
            do {
                let loaded = try await GVInviteCenter.loadPreview(code: start.code, session: session)
                preview = loaded
                if loaded.state == "member" || loaded.state == "pending" {
                    await showPreview(loaded)
                    return
                }
            } catch is CancellationError {
                return
            } catch {
                let message = invite.message(for: error)
                // Persönlicher Code, aber mit einer anderen Adresse angemeldet: eigener Hinweis.
                if (preview?.personal ?? false), (error as? AppError)?.isGoVitalInviteInvalid == true {
                    phase = .result(.failed(APIClient.goVitalInviteOtherEmailText))
                } else {
                    showProblem(message)
                }
                return
            }
        }
        guard let preview else { return }
        if preview.needsApproval, !preview.community.questions.isEmpty {
            phase = .questions
            return
        }
        phase = .preview
        _ = await redeem(answers: nil)
    }

    /// POST /join/:code. Rückgabe: Fehlertext für die Fragen-Ansicht (nil bei Erfolg oder anderem Weg).
    @discardableResult
    private func redeem(answers: [String]?) async -> String? {
        guard !isJoining else { return nil }
        isJoining = true
        joinError = nil
        defer { isJoining = false }
        do {
            let result = try await session.withAccess { token in
                try await session.api.goVitalRedeemInvite(code: start.code, answers: answers, token: token)
            }
            let id = result.communityId ?? preview?.community.id ?? ""
            phase = .result(result.status == "member" ? .joined(communityId: id) : .pending(communityId: id))
            return nil
        } catch is CancellationError {
            return nil
        } catch let error as AppError where error.isGoVitalInviteAnswersMissing {
            phase = .questions
            return nil
        } catch let error as AppError where error.isGoVitalInviteInvalid {
            phase = .result(.failed((preview?.personal ?? false) ? APIClient.goVitalInviteOtherEmailText
                                                                 : APIClient.goVitalInviteInvalidText))
            return nil
        } catch {
            let text = AppError.displayText(for: error)
            if phase == .questions { return text }
            joinError = text
            return nil
        }
    }

    /// Konto per E-Mail-Code angelegt bzw. angemeldet; verify hat die Einladung schon eingelöst.
    private func handleSignup(_ join: GVInviteSignupResult.Join?) {
        path = []
        let fallbackId = preview?.community.id ?? ""
        guard let join, let status = join.status else {
            Task { await proceedSignedIn(reload: true) }
            return
        }
        let id = join.communityId ?? fallbackId
        switch status {
        case "joined":
            phase = .result(.joined(communityId: id))
        case "pending":
            phase = .result(.pending(communityId: id))
        case "needsAnswers":
            phase = .questions
        case "invalid":
            phase = .result(.failed((preview?.personal ?? false) ? APIClient.goVitalInviteOtherEmailText
                                                                 : APIClient.goVitalInviteInvalidText))
        default:
            phase = .result(.failed(AppError.genericMessage))
        }
    }

    private func showProblem(_ message: String) {
        path = []
        phase = .problem(message)
    }

    private func enterOtherCode() {
        invite.active = nil
        invite.codeError = nil
        if session.state == .signedIn {
            invite.showsCodeEntry = true
        }
    }

    private func finish(outcome: Outcome, action: GVInviteResultView.Action) {
        switch (outcome, action) {
        case (.failed, .otherCode):
            enterOtherCode()
        case (.failed, _):
            invite.active = nil
        case (.joined(let id), _):
            invite.active = nil
            guard !id.isEmpty else { return }
            Task { await community.inviteRedeemed(communityId: id, pending: false, session: session) }
        case (.pending(let id), _):
            invite.active = nil
            guard !id.isEmpty else { return }
            Task { await community.inviteRedeemed(communityId: id, pending: true, session: session) }
        }
    }
}

// MARK: - Konto erstellen

/// Zwei Schritte: Name, E-Mail, Geburtsdatum → Code per E-Mail → Bestätigen (verify mit inviteCode).
struct GVInviteSignupView: View {
    @Environment(SessionStore.self) private var session

    let code: String
    let communityName: String
    let personal: Bool
    /// Kurz vor dem Anmelden mit dem neuen Token (der Ablauf löst dann nicht selbst noch einmal ein).
    let onWillSignIn: () -> Void
    let onFinished: (GVInviteSignupResult.Join?) -> Void
    let onInvalidInvite: () -> Void

    @State private var name = ""
    @State private var email = ""
    @State private var birthDate: Date?
    @State private var emailCode = ""
    @State private var totpCode = ""
    @State private var needsTotp = false
    @State private var codeSent = false
    @State private var isWorking = false
    @State private var nameError: String?
    @State private var emailError: String?
    @State private var birthError: String?
    @State private var errorText: String?
    @State private var inviteInvalid = false
    @State private var resendAvailableAt: Date?
    @State private var now = Date.now
    @State private var showsDatePicker = false
    @FocusState private var focused: Field?

    private enum Field { case name, email, code, totp }

    private var trimmedName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var trimmedEmail: String { email.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var canSend: Bool {
        !isWorking && !trimmedName.isEmpty && GVInviteFormat.looksLikeEmail(trimmedEmail) && birthDate != nil
    }

    private var canVerify: Bool {
        !isWorking && emailCode.count == 6 && (!needsTotp || !totpCode.trimmingCharacters(in: .whitespaces).isEmpty)
    }

    private var resendSeconds: Int {
        guard let resendAvailableAt else { return 0 }
        return max(0, Int(resendAvailableAt.timeIntervalSince(now).rounded(.up)))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if codeSent { stepTwo } else { stepOne }

                if let errorText {
                    Label(errorText, systemImage: "exclamationmark.circle.fill")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                }
                if inviteInvalid {
                    Button("Anderen Code eingeben", action: onInvalidInvite)
                        .buttonStyle(GVGlassButtonStyle())
                }
            }
            .padding(24)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { if !codeSent { focused = .name } }
        .task(id: resendAvailableAt) {
            while resendSeconds > 0, !Task.isCancelled {
                try? await Task.sleep(for: .seconds(1))
                now = .now
            }
        }
        .sheet(isPresented: $showsDatePicker) {
            GVBirthDatePickerSheet(date: $birthDate)
        }
    }

    private var stepOne: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Konto erstellen")
                .font(GVStyle.font(26, .bold, relativeTo: .title))
                .foregroundStyle(GVStyle.text)
            Text("Ohne Passwort – du bekommst einen Code per E-Mail.")
                .font(GVStyle.font(15))
                .foregroundStyle(GVStyle.muted)
                .padding(.bottom, 8)

            fieldBlock(error: nameError) {
                TextField("Vor- und Nachname", text: $name)
                    .textContentType(.name)
                    .submitLabel(.next)
                    .focused($focused, equals: .name)
                    .onSubmit { focused = .email }
                    .onChange(of: name) { _, value in
                        if value.count > 80 { name = String(value.prefix(80)) }
                        nameError = nil
                    }
                    .modifier(GVFieldStyle())
            }

            fieldBlock(error: emailError) {
                TextField("E-Mail", text: $email)
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.done)
                    .focused($focused, equals: .email)
                    .onSubmit { focused = nil }
                    .onChange(of: email) { _, _ in emailError = nil }
                    .modifier(GVFieldStyle())
            }

            fieldBlock(error: birthError) {
                Button {
                    focused = nil
                    showsDatePicker = true
                } label: {
                    HStack {
                        Text(birthDate.map(GVInviteFormat.birthDate) ?? "Geburtsdatum")
                            .foregroundStyle(birthDate == nil ? GVStyle.muted : GVStyle.text)
                        Spacer()
                        Text(birthDate == nil ? "TT.MM.JJJJ" : "")
                            .foregroundStyle(GVStyle.muted.opacity(0.7))
                        Image(systemName: "calendar")
                            .foregroundStyle(GVStyle.accent)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                    .modifier(GVFieldStyle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(birthDate.map { "Geburtsdatum \(GVInviteFormat.birthDate($0))" } ?? "Geburtsdatum wählen")
                .onChange(of: birthDate) { _, _ in birthError = nil }
            }

            Text("Du musst mindestens 16 sein. Dein Geburtsdatum sehen andere Mitglieder nicht.")
                .font(GVStyle.font(13))
                .foregroundStyle(GVStyle.muted)

            Button(action: sendCode) {
                if isWorking { ProgressView().tint(GVStyle.onAccent) } else { Text("Code senden") }
            }
            .buttonStyle(GVPrimaryButtonStyle())
            .disabled(!canSend)
            .padding(.top, 6)
        }
    }

    private var stepTwo: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Code eingeben")
                .font(GVStyle.font(26, .bold, relativeTo: .title))
                .foregroundStyle(GVStyle.text)
            Text("Wir haben dir einen Code an \(trimmedEmail) geschickt.")
                .font(GVStyle.font(15))
                .foregroundStyle(GVStyle.muted)
                .padding(.bottom, 8)

            TextField("6-stelliger Code", text: $emailCode)
                .textContentType(.oneTimeCode)
                .keyboardType(.numberPad)
                .focused($focused, equals: .code)
                .onChange(of: emailCode) { _, value in
                    let digits = String(value.filter { ("0"..."9").contains($0) }.prefix(6))
                    if digits != value {
                        emailCode = digits
                        return
                    }
                    if digits.count == 6, !needsTotp { verify() }
                }
                .modifier(GVFieldStyle())

            if needsTotp {
                TextField("Zwei-Faktor-Code", text: $totpCode)
                    .keyboardType(.numberPad)
                    .focused($focused, equals: .totp)
                    .modifier(GVFieldStyle())
            }

            Button(action: verify) {
                if isWorking { ProgressView().tint(GVStyle.onAccent) } else { Text("Bestätigen") }
            }
            .buttonStyle(GVPrimaryButtonStyle())
            .disabled(!canVerify)
            .padding(.top, 6)

            HStack {
                Button("E-Mail ändern") {
                    codeSent = false
                    emailCode = ""
                    totpCode = ""
                    needsTotp = false
                    errorText = nil
                    inviteInvalid = false
                    focused = .email
                }
                Spacer()
                Button(resendSeconds > 0 ? "Erneut senden in \(GVInviteFormat.countdown(resendSeconds))" : "Code erneut senden",
                       action: sendCode)
                    .disabled(resendSeconds > 0)
                    .monospacedDigit()
            }
            .font(GVStyle.font(14, .semibold))
            .foregroundStyle(GVStyle.accent)
            .disabled(isWorking)
            .frame(minHeight: 44)
        }
    }

    private func fieldBlock<Content: View>(error: String?, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            content()
            if let error {
                Text(error)
                    .font(GVStyle.font(13, .medium))
                    .foregroundStyle(.red)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private func sendCode() {
        if !codeSent {
            guard canSend else { return }
            if !BirthDateRules.isOldEnough(birthDate) {
                birthError = APIClient.goVitalUnderageText
                return
            }
        } else if isWorking || resendSeconds > 0 {
            return
        }
        isWorking = true
        errorText = nil
        Task {
            defer { isWorking = false }
            do {
                try await session.api.goVitalRequestEmailCode(email: trimmedEmail)
                emailCode = ""
                totpCode = ""
                codeSent = true
                now = .now
                resendAvailableAt = Date.now.addingTimeInterval(30)
                focused = .code
            } catch is CancellationError {
                return
            } catch {
                let text = AppError.displayText(for: error)
                if codeSent { errorText = text } else { emailError = text }
            }
        }
    }

    private func verify() {
        guard canVerify, let birthDate else { return }
        isWorking = true
        errorText = nil
        inviteInvalid = false
        Task {
            defer { isWorking = false }
            do {
                let result = try await session.api.goVitalVerifyEmailCodeWithInvite(
                    email: trimmedEmail, code: emailCode,
                    totpCode: needsTotp ? totpCode.trimmingCharacters(in: .whitespaces) : nil,
                    inviteCode: code, name: trimmedName, birthDate: BirthDateRules.isoDate(birthDate))
                guard let token = result.token else { throw AppError.message(AppError.genericMessage) }
                onWillSignIn()
                try await session.signIn(withToken: token)
                onFinished(result.join)
            } catch is CancellationError {
                return
            } catch AppError.twoFactor(let text, _) {
                needsTotp = true
                errorText = text
                focused = .totp
            } catch AppError.underage(let text) {
                codeSent = false
                birthError = text
            } catch let error as AppError where error.isGoVitalInviteInvalid {
                errorText = APIClient.goVitalInviteInvalidText
                inviteInvalid = true
            } catch {
                let text = AppError.displayText(for: error)
                // Feldfehler zum Namen gehören unter das Namensfeld.
                if text.lowercased().contains("name") {
                    codeSent = false
                    nameError = text
                } else {
                    errorText = text
                }
            }
        }
    }
}

/// Datumsauswahl fürs Geburtsdatum. Startwert: vor 16 Jahren; gewählt ist erst etwas nach „Übernehmen“.
private struct GVBirthDatePickerSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Binding var date: Date?
    @State private var draft: Date = BirthDateRules.pickerStartDate

    var body: some View {
        NavigationStack {
            DatePicker("Geburtsdatum", selection: $draft,
                       in: BirthDateRules.earliestBirthDate...Date.now, displayedComponents: .date)
                .datePickerStyle(.wheel)
                .labelsHidden()
                .environment(\.locale, GVInviteFormat.locale)
                .padding()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(GVBackground())
                .navigationTitle("Geburtsdatum")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Abbrechen") { dismiss() }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Übernehmen") {
                            date = draft
                            dismiss()
                        }
                    }
                }
        }
        .tint(GVStyle.accent)
        .presentationDetents([.medium])
        .onAppear { if let date { draft = date } }
    }
}

// MARK: - Beitrittsfragen

/// „Kurz zu dir“: die Fragen der Community, Darstellung wie GoVitalJoinRequestSheet.
struct GVInviteQuestionsView: View {
    let communityName: String
    let questions: [GVJoinQuestion]
    /// Rückgabe: Fehlertext oder nil.
    let onSubmit: ([String]) async -> String?

    @State private var answers: [String: String] = [:]
    @State private var sending = false
    @State private var errorText: String?

    private static let answerLimit = 500

    private var missingRequired: Bool {
        questions.contains { $0.required && (answers[$0.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Kurz zu dir")
                    .font(GVStyle.font(26, .bold, relativeTo: .title))
                    .foregroundStyle(GVStyle.text)
                Text("\(communityName) möchte dich besser kennenlernen.")
                    .font(GVStyle.font(15))
                    .foregroundStyle(GVStyle.muted)

                VStack(alignment: .leading, spacing: 12) {
                    ForEach(questions) { question in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack(spacing: 4) {
                                Text(question.text)
                                    .font(GVStyle.font(15, .semibold))
                                    .foregroundStyle(GVStyle.text)
                                if question.required {
                                    Text("*").foregroundStyle(GVStyle.gold).accessibilityLabel("Pflichtfrage")
                                }
                            }
                            TextField(question.required ? "Deine Antwort" : "Deine Antwort (optional)",
                                      text: Binding(get: { answers[question.key] ?? "" },
                                                    set: { answers[question.key] = String($0.prefix(Self.answerLimit)) }),
                                      axis: .vertical)
                                .lineLimit(2...5)
                                .gvField()
                        }
                    }
                    Text("* Pflichtfrage")
                        .font(GVStyle.font(12))
                        .foregroundStyle(GVStyle.muted)
                }
                .gvGlassCard()

                if let errorText {
                    Text(errorText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.orange)
                }

                Button {
                    Task { await send() }
                } label: {
                    if sending { ProgressView().tint(GVStyle.onAccent) } else { Text("Antworten senden") }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(sending)
            }
            .padding(24)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private func send() async {
        guard !sending else { return }
        if missingRequired {
            errorText = "Bitte beantworte alle Pflichtfragen."
            return
        }
        sending = true
        defer { sending = false }
        errorText = nil
        let list = questions.sorted { $0.index < $1.index }.map { question in
            (answers[question.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        }
        errorText = await onSubmit(list)
    }
}

// MARK: - Ergebnis

/// Vollbild ohne Zurück: „Du bist drin“, „Deine Anfrage ist raus“ oder ein Hinweis, warum es nicht geklappt hat.
struct GVInviteResultView: View {
    enum Action { case primary, otherCode }

    let outcome: GoVitalInviteFlowView.Outcome
    let communityName: String
    let personal: Bool
    let onAction: (Action) -> Void

    var body: some View {
        VStack(spacing: 18) {
            Spacer()
            switch outcome {
            case .joined:
                symbol("checkmark.circle.fill", color: GVStyle.leaf)
                title("Du bist drin")
                text("Willkommen bei \(communityName). Stell dich doch gleich kurz vor.")
                Button("Los geht's") { onAction(.primary) }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .padding(.top, 8)
            case .pending:
                symbol("hourglass", color: GVStyle.accent)
                title("Deine Anfrage ist raus")
                text("Die Admins von \(communityName) schauen sie sich an. Wir sagen dir Bescheid, sobald du drin bist.")
                Button("Verstanden") { onAction(.primary) }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .padding(.top, 8)
            case .failed(let message):
                symbol("exclamationmark.circle.fill", color: Color(hex: 0xE58A85))
                text(message)
                Button("Anderen Code eingeben") { onAction(.otherCode) }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .padding(.top, 8)
                Button("Schließen") { onAction(.primary) }
                    .buttonStyle(GVGlassButtonStyle())
            }
            Spacer()
        }
        .padding(.horizontal, 24)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .navigationBarBackButtonHidden(true)
    }

    private func symbol(_ name: String, color: Color) -> some View {
        Image(systemName: name)
            .font(.system(size: 72, weight: .semibold))
            .foregroundStyle(color)
            .accessibilityHidden(true)
    }

    private func title(_ value: String) -> some View {
        Text(value)
            .font(GVStyle.font(28, .bold, relativeTo: .title))
            .foregroundStyle(GVStyle.text)
            .multilineTextAlignment(.center)
            .accessibilityAddTraits(.isHeader)
    }

    private func text(_ value: String) -> some View {
        Text(value)
            .font(GVStyle.font(16))
            .foregroundStyle(GVStyle.muted)
            .multilineTextAlignment(.center)
    }
}

// MARK: - Formate

enum GVInviteFormat {
    static let locale = Locale(identifier: "de_DE")

    /// „12. Jan. 2027“.
    static func longDate(_ date: Date) -> String {
        date.formatted(.dateTime.day().month(.abbreviated).year().locale(locale))
    }

    /// „12.01.“.
    static func shortDate(_ date: Date) -> String {
        let parts = Calendar.current.dateComponents([.day, .month], from: date)
        return String(format: "%02d.%02d.", parts.day ?? 0, parts.month ?? 0)
    }

    /// „TT.MM.JJJJ“.
    static func birthDate(_ date: Date) -> String {
        let parts = Calendar.current.dateComponents([.day, .month, .year], from: date)
        return String(format: "%02d.%02d.%04d", parts.day ?? 0, parts.month ?? 0, parts.year ?? 0)
    }

    /// „0:24“.
    static func countdown(_ seconds: Int) -> String {
        "\(seconds / 60):" + String(format: "%02d", seconds % 60)
    }

    static func looksLikeEmail(_ text: String) -> Bool {
        let parts = text.split(separator: "@", omittingEmptySubsequences: false)
        guard parts.count == 2, !parts[0].isEmpty, parts[1].contains("."),
              !parts[1].hasPrefix("."), !parts[1].hasSuffix("."), !text.contains(" ") else { return false }
        return true
    }
}
