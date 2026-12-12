import SwiftUI
import UIKit

/// Konto anlegen ohne Einladung. Nach Erfolg ist die Sitzung wie nach dem Login aktiv.
/// Aufbau wie die Anmeldeseite: Kopf, Felder als ruhige Karten, ein Hauptknopf in Akzentfarbe.
struct RegisterView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    @State private var displayName = ""
    @State private var email = ""
    @State private var password = ""
    @State private var passwordRepeat = ""
    @State private var showsPassword = false
    /// Bewusst leer, bis der Nutzer ein Datum aktiv wählt.
    @State private var birthDate: Date?
    @State private var isBirthDatePickerVisible = false
    @State private var isWorking = false
    @State private var errorText: String?
    /// Zeigt den Button "Zur Anmeldung", wenn die E-Mail schon ein Konto hat.
    @State private var showsLoginButton = false
    /// Nach dem ersten Tipp auf "Konto erstellen" zeigen alle Felder, was fehlt.
    @State private var showsProblems = false
    /// Felder, die schon einmal verlassen wurden: Erst dann meckert die E-Mail-Prüfung.
    @State private var touched: Set<Field> = []

    @FocusState private var focusedField: Field?

    // Gleiche Grenzen wie auth/routes.ts auf dem Server (DISPLAY_NAME_MAX_LENGTH) und PasswordRules.
    private static let displayNameMaxLength = 80
    private static let emailMaxLength = 254

    private static let privacyURL = URL(string: "https://xyntal.de/datenschutz")!
    private static let termsURL = URL(string: "https://xyntal.de/agb")!

    private enum Field: Hashable {
        case displayName
        case email
        case password
        case passwordRepeat
    }

    private var trimmedName: String {
        displayName.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private var trimmedEmail: String {
        email.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    // Längen werden in UTF-16-Einheiten gezählt, wie der Server (JavaScript-String-Länge).
    private var nameIsValid: Bool {
        (1...Self.displayNameMaxLength).contains(trimmedName.utf16.count)
    }

    private var emailIsValid: Bool {
        trimmedEmail.utf16.count <= Self.emailMaxLength
            && trimmedEmail.wholeMatch(of: /^[^\s@]+@[^\s@]+\.[^\s@]+$/) != nil
    }

    private var passwordIsValid: Bool {
        PasswordRules.allMet(password, email: trimmedEmail, name: trimmedName)
    }

    private var repeatMatches: Bool {
        !passwordRepeat.isEmpty && password == passwordRepeat
    }

    private var isComplete: Bool {
        nameIsValid && emailIsValid && passwordIsValid && repeatMatches && BirthDateRules.isOldEnough(birthDate)
    }

    // MARK: Hinweise pro Feld

    private var nameProblem: String? {
        guard showsProblems, !nameIsValid else { return nil }
        return trimmedName.isEmpty ? "Bitte gib deinen Namen an." : "Der Name ist zu lang."
    }

    private var emailProblem: String? {
        guard showsProblems || (touched.contains(.email) && !trimmedEmail.isEmpty) else { return nil }
        guard !emailIsValid else { return nil }
        return trimmedEmail.isEmpty ? "Bitte gib deine E-Mail-Adresse ein." : "Das sieht nicht nach einer E-Mail-Adresse aus."
    }

    private var passwordProblem: String? {
        guard showsProblems, !passwordIsValid else { return nil }
        return password.isEmpty ? "Bitte wähle ein Passwort." : "Dein Passwort erfüllt noch nicht alle Anforderungen."
    }

    private var repeatProblem: String? {
        if !passwordRepeat.isEmpty && !password.hasPrefix(passwordRepeat) && password != passwordRepeat {
            return "Die Passwörter stimmen nicht überein."
        }
        guard showsProblems, !repeatMatches else { return nil }
        return passwordRepeat.isEmpty ? "Bitte wiederhole dein Passwort." : "Die Passwörter stimmen nicht überein."
    }

    private var birthDateProblem: String? {
        if BirthDateRules.isTooYoung(birthDate) { return BirthDateRules.underageHint }
        guard showsProblems, birthDate == nil else { return nil }
        return "Bitte wähle dein Geburtsdatum."
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 24) {
                header

                if let errorText {
                    VStack(alignment: .leading, spacing: 10) {
                        Label(errorText, systemImage: "exclamationmark.circle.fill")
                            .font(.subheadline)
                            .foregroundStyle(.red)
                        if showsLoginButton {
                            Button("Zur Anmeldung") { dismiss() }
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(Theme.accentText)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14)
                    .background(Color.red.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }

                VStack(spacing: 16) {
                    LabeledInput(title: "Name", problem: nameProblem) {
                        TextField("Vor- und Nachname", text: $displayName)
                            .textContentType(.name)
                            .textInputAutocapitalization(.words)
                            .autocorrectionDisabled()
                            .submitLabel(.next)
                            .focused($focusedField, equals: .displayName)
                            .onSubmit { focusedField = .email }
                    }

                    LabeledInput(title: "E-Mail", problem: emailProblem) {
                        TextField("du@beispiel.de", text: $email)
                            .textContentType(.emailAddress)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .submitLabel(.next)
                            .focused($focusedField, equals: .email)
                            .onSubmit { focusedField = .password }
                    }

                    VStack(spacing: 10) {
                        LabeledInput(title: "Passwort", problem: passwordProblem) {
                            HStack(spacing: 8) {
                                Group {
                                    if showsPassword {
                                        TextField("Mindestens \(PasswordRules.minLength) Zeichen", text: $password)
                                    } else {
                                        SecureField("Mindestens \(PasswordRules.minLength) Zeichen", text: $password)
                                    }
                                }
                                .textContentType(.newPassword)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .submitLabel(.next)
                                .focused($focusedField, equals: .password)
                                .onSubmit { focusedField = .passwordRepeat }

                                Button {
                                    showsPassword.toggle()
                                } label: {
                                    Image(systemName: showsPassword ? "eye.slash" : "eye")
                                        .foregroundStyle(Theme.muted)
                                        .frame(width: 32, height: 32)
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel(showsPassword ? "Passwort verbergen" : "Passwort anzeigen")
                            }
                        }

                        PasswordStrengthCard(password: password,
                                             email: trimmedEmail,
                                             name: trimmedName,
                                             highlightsMissing: showsProblems)
                    }

                    LabeledInput(title: "Passwort wiederholen", problem: repeatProblem,
                                 trailingCheck: repeatMatches) {
                        Group {
                            if showsPassword {
                                TextField("Noch einmal eingeben", text: $passwordRepeat)
                            } else {
                                SecureField("Noch einmal eingeben", text: $passwordRepeat)
                            }
                        }
                        .textContentType(.newPassword)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.done)
                        .focused($focusedField, equals: .passwordRepeat)
                        .onSubmit { focusedField = nil }
                    }

                    birthDateCard
                }

                VStack(spacing: 14) {
                    Button {
                        submit()
                    } label: {
                        if isWorking {
                            ProgressView()
                                .tint(Theme.ink)
                        } else {
                            Text("Konto erstellen")
                        }
                    }
                    .buttonStyle(RegisterFilledButtonStyle(dimmed: !isComplete))
                    .disabled(isWorking)
                    .accessibilityLabel("Konto erstellen")
                    .accessibilityHint(isComplete ? "" : "Zeigt, was noch fehlt.")

                    legalText
                }

                HStack(spacing: 4) {
                    Text("Schon ein Konto?")
                        .foregroundStyle(Theme.muted)
                    Button("Anmelden") { dismiss() }
                        .fontWeight(.semibold)
                        .foregroundStyle(Theme.accentText)
                }
                .font(.subheadline)
            }
            .padding(.horizontal, 24)
            .padding(.top, 8)
            .padding(.bottom, 24)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
            .animation(.snappy(duration: 0.25), value: showsProblems)
            .animation(.snappy(duration: 0.25), value: isBirthDatePickerVisible)
            .animation(.snappy(duration: 0.25), value: errorText)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .navigationTitle("Konto erstellen")
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: focusedField) { old, _ in
            if let old { touched.insert(old) }
        }
        .onChange(of: BirthDateRules.isTooYoung(birthDate)) { _, nowTooYoung in
            if nowTooYoung {
                AccessibilityNotification.Announcement(BirthDateRules.underageHint).post()
            }
        }
        .onDisappear { clearSecrets() }
    }

    /// Kopf wie auf der Anmeldeseite: Zeichen, Titel und eine Zeile, was jetzt passiert.
    private var header: some View {
        VStack(spacing: 12) {
            Image(systemName: "person.crop.circle.badge.plus")
                .font(.system(size: 30, weight: .semibold))
                .foregroundStyle(Theme.ink)
                .frame(width: 64, height: 64)
                .background(Theme.accent, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .shadow(color: Theme.accent.opacity(0.35), radius: 12, y: 5)
                .accessibilityHidden(true)
            Text("Konto erstellen")
                .font(.title2.weight(.bold))
            Text("Ein Konto für Communitys, Nachrichten und Projekte. Dauert keine Minute.")
                .font(.subheadline)
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
        }
        .padding(.top, 8)
        .frame(maxWidth: .infinity)
    }

    /// Geburtsdatum als Karte: Tippen klappt das Rad auf. Mit Hinweis, wer es sieht.
    private var birthDateCard: some View {
        VStack(alignment: .leading, spacing: 7) {
            Text("Geburtsdatum")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.secondary)

            VStack(spacing: 0) {
                Button {
                    focusedField = nil
                    isBirthDatePickerVisible.toggle()
                } label: {
                    HStack {
                        Image(systemName: "calendar")
                            .foregroundStyle(Theme.muted)
                        Text(birthDate?.formatted(date: .long, time: .omitted) ?? "Auswählen")
                            .foregroundStyle(birthDate == nil ? Theme.muted : Color.primary)
                        Spacer()
                        Image(systemName: "chevron.down")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(Theme.muted)
                            .rotationEffect(.degrees(isBirthDatePickerVisible ? 180 : 0))
                    }
                    .padding(.horizontal, 16)
                    .frame(minHeight: 52)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Geburtsdatum")
                .accessibilityValue(birthDate?.formatted(date: .long, time: .omitted) ?? "Noch nicht gewählt")

                if isBirthDatePickerVisible {
                    Divider().padding(.horizontal, 16)
                    DatePicker(
                        "Geburtsdatum",
                        selection: Binding(get: { birthDate ?? BirthDateRules.pickerStartDate }, set: { birthDate = $0 }),
                        in: BirthDateRules.earliestBirthDate...Date(),
                        displayedComponents: .date
                    )
                    .datePickerStyle(.wheel)
                    .labelsHidden()
                    .frame(maxWidth: .infinity)
                    .transition(.opacity.combined(with: .move(edge: .top)))
                }
            }
            .background(Color(uiColor: .secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(birthDateProblem == nil ? Color.clear : Color.red.opacity(0.7), lineWidth: 1))

            if let birthDateProblem {
                ProblemText(birthDateProblem)
            } else {
                Text("Xyntal ist ab 16 Jahren. Andere Mitglieder sehen dein Geburtsdatum nicht.")
                    .font(.caption)
                    .foregroundStyle(Theme.muted)
            }
        }
    }

    /// AGB und Datenschutz als Links im Satz.
    private var legalText: some View {
        Text(legalAttributed)
            .font(.caption)
            .foregroundStyle(Theme.muted)
            .multilineTextAlignment(.center)
            .tint(Theme.accentText)
            .frame(maxWidth: .infinity)
    }

    private var legalAttributed: AttributedString {
        // Kein Häkchen: Die Zustimmung ergibt sich aus der Nutzung, so wie es in den AGB steht.
        let markdown = "Mit dem Erstellen deines Kontos stimmst du den [AGB](\(Self.termsURL.absoluteString)) zu. "
            + "Wie wir deine Daten verarbeiten, steht in der [Datenschutzerklärung](\(Self.privacyURL.absoluteString))."
        return (try? AttributedString(markdown: markdown)) ?? AttributedString(markdown)
    }

    /// Setzt "isWorking" synchron, damit ein zweiter Tipp vor dem Start der Registrierung ignoriert wird.
    /// Fehlt noch etwas, zeigen die Felder es an, und der Fokus springt zum ersten offenen Feld.
    private func submit() {
        guard !isWorking else { return }
        guard isComplete else {
            showsProblems = true
            if !nameIsValid {
                focusedField = .displayName
            } else if !emailIsValid {
                focusedField = .email
            } else if !passwordIsValid {
                focusedField = .password
            } else if !repeatMatches {
                focusedField = .passwordRepeat
            } else {
                focusedField = nil
                isBirthDatePickerVisible = true
            }
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            return
        }
        focusedField = nil
        isWorking = true
        errorText = nil
        showsLoginButton = false
        Task { await createAccount() }
    }

    private func createAccount() async {
        defer { isWorking = false }
        do {
            // Das Geburtsdatum geht als YYYY-MM-DD an den Server, der das Mindestalter von 16
            // verbindlich prüft. Die Prüfung hier in der App ist nur die freundliche Hürde davor.
            guard let birthDate else { return }
            try await session.register(email: trimmedEmail,
                                       password: password,
                                       displayName: trimmedName,
                                       birthdate: BirthDateRules.isoDate(birthDate))
            clearSecrets()
        } catch is CancellationError {
            return
        } catch AppError.accountExists(let text) {
            errorText = text
            showsLoginButton = true
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    /// Passwörter und Geburtsdatum nur im Speicher der Ansicht. Nach Erfolg oder beim
    /// Verlassen leeren. Das Geburtsdatum gehört dazu: Es ist besonders schützenswert,
    /// gerade bei jungen Mitgliedern, und wird nach dem Absenden nicht mehr gebraucht.
    private func clearSecrets() {
        password = ""
        passwordRepeat = ""
        birthDate = nil
        isBirthDatePickerVisible = false
    }
}

// MARK: - Bausteine

/// Feld mit Überschrift, ruhiger Karte und optionalem Hinweis darunter.
private struct LabeledInput<Content: View>: View {
    let title: String
    let problem: String?
    var trailingCheck = false
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            Text(title)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.secondary)
            HStack(spacing: 8) {
                content
                if trailingCheck {
                    Image(systemName: "checkmark.circle.fill")
                        .foregroundStyle(.green)
                        .transition(.scale.combined(with: .opacity))
                        .accessibilityLabel("Stimmt überein")
                }
            }
            .padding(.horizontal, 16)
            .frame(minHeight: 52)
            .background(Color(uiColor: .secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(problem == nil ? Color.clear : Color.red.opacity(0.7), lineWidth: 1))
            .animation(.snappy(duration: 0.2), value: trailingCheck)
            if let problem {
                ProblemText(problem)
            }
        }
    }
}

private struct ProblemText: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Label(text, systemImage: "exclamationmark.circle")
            .font(.caption)
            .foregroundStyle(.red)
            .transition(.opacity)
    }
}

/// Stärke-Balken und alle Passwort-Anforderungen mit Haken. Gleiche Regeln wie Website und Server.
struct PasswordStrengthCard: View {
    let password: String
    var email = ""
    var name = ""
    /// Nach einem Absenden: offene Regeln rot statt grau.
    var highlightsMissing = false

    private static let colors: [Color] = [
        .clear,
        Color(red: 0.88, green: 0.44, blue: 0.37),  // schwach
        Color(red: 0.85, green: 0.70, blue: 0.37),  // mittel
        Color(red: 0.37, green: 0.72, blue: 0.85),  // gut
        Color(red: 0.24, green: 0.81, blue: 0.56),  // stark
    ]

    var body: some View {
        let result = PasswordRules.check(password, email: email, name: name)
        let strength = PasswordRules.strength(password, email: email, name: name)
        let tone = Self.colors[strength.rawValue]

        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                HStack(spacing: 5) {
                    ForEach(0..<4, id: \.self) { index in
                        Capsule()
                            .fill(index < strength.rawValue ? tone : Color.primary.opacity(0.1))
                            .frame(height: 5)
                    }
                }
                Text(strength.label)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(strength == .empty ? Theme.muted : tone)
                    .frame(minWidth: 96, alignment: .trailing)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Passwort-Stärke")
            .accessibilityValue(strength == .empty ? "Noch kein Passwort" : strength.label)

            VStack(alignment: .leading, spacing: 7) {
                ForEach(PasswordRules.Rule.allCases) { rule in
                    let met = result[rule] == true
                    let shout = !met && highlightsMissing
                    HStack(alignment: .firstTextBaseline, spacing: 9) {
                        Image(systemName: met ? "checkmark.circle.fill" : "circle")
                            .foregroundStyle(met ? Self.colors[4] : shout ? .red : Theme.muted)
                            .contentTransition(.symbolEffect(.replace))
                        Text(rule.text)
                            .foregroundStyle(met ? Color.primary : shout ? Color.red : Theme.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .font(.footnote)
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel(rule.text)
                    .accessibilityValue(met ? "erfüllt" : "fehlt noch")
                }
            }
        }
        .padding(14)
        .background(Color(uiColor: .secondarySystemGroupedBackground).opacity(0.6),
                    in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous)
            .strokeBorder(Color.primary.opacity(0.06), lineWidth: 1))
        .animation(.snappy(duration: 0.2), value: password)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Passwort-Anforderungen")
    }
}

/// Hauptknopf in Akzentfarbe wie auf der Anmeldeseite. Fehlt noch etwas, wirkt er blasser,
/// bleibt aber tippbar: Ein Tipp zeigt dann, was noch fehlt.
private struct RegisterFilledButtonStyle: ButtonStyle {
    var dimmed = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .foregroundStyle(Theme.ink)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(Theme.accent.opacity(dimmed ? 0.6 : 1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .opacity(configuration.isPressed ? 0.8 : 1)
    }
}
