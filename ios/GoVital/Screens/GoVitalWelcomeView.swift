import SwiftUI

/// Willkommen und Anmeldung: Titelbild, Logo, Begrüßung, dann E-Mail (SMS nur mit GoVitalFeatures.phoneLogin).
/// Die Anmeldung selbst läuft über die vorhandenen Bausteine (PhoneSignInView, SessionStore.signIn).
struct GoVitalWelcomeView: View {
    @Environment(SessionStore.self) private var session

    /// Nur auf Einladung: Code-Feld, QR-Scanner, „Ich habe schon ein Konto“, „Zugang anfragen“.
    /// „Ich habe schon ein Konto“ funktioniert auch mit einem älteren Server.
    private var showsInviteEntry: Bool { GoVitalFeatures.inviteOnly }

    var body: some View {
        NavigationStack {
            ZStack(alignment: .top) {
                GVBackground()
                ScrollView {
                    VStack(spacing: 0) {
                        GVHeroArt()
                            .frame(maxWidth: .infinity)
                            .frame(height: 340)
                            .overlay(alignment: .bottom) {
                                // Logo der Marke (GoVital Finance, goldener Ring), rund mit dezentem Gold-Schein.
                                Image("GVFinanceLogo")
                                    .resizable()
                                    .scaledToFill()
                                    .frame(width: 132, height: 132)
                                    .clipShape(Circle())
                                    .shadow(color: Color(red: 0.95, green: 0.75, blue: 0.35).opacity(0.45), radius: 18)
                                    .accessibilityLabel("GoVital")
                                    .offset(y: 46)
                            }

                    VStack(spacing: 0) {
                        VStack(spacing: 14) {
                            Text("Willkommen bei GoVital")
                                .font(GVStyle.font(30, .bold, relativeTo: .largeTitle))
                                .foregroundStyle(GVStyle.text)
                                .multilineTextAlignment(.center)
                            Text(showsInviteEntry
                                 ? "GoVital ist nur auf Einladung. Gib deinen Einladungscode ein oder scanne den QR-Code, den du bekommen hast."
                                 : "Schön, dass du da bist. Events, Austausch und Partner deiner Community – alles an einem Ort.")
                                .font(GVStyle.font(16))
                                .foregroundStyle(GVStyle.muted)
                                .multilineTextAlignment(.center)
                        }
                        .padding(.top, 68)

                        if let notice = session.notice {
                            Label(notice, systemImage: "exclamationmark.circle.fill")
                                .font(GVStyle.font(14, .medium))
                                .foregroundStyle(.red)
                                .gvGlassCard(cornerRadius: 16, padding: 14)
                                .padding(.top, 20)
                        }

                        VStack(spacing: 12) {
                            if showsInviteEntry {
                                inviteEntry
                            } else if GoVitalFeatures.phoneLogin {
                                NavigationLink {
                                    PhoneSignInView()
                                        .gvScreenBackground()
                                } label: {
                                    Label("Mit Handynummer anmelden", systemImage: "phone.fill")
                                }
                                .buttonStyle(GVPrimaryButtonStyle())

                                NavigationLink {
                                    GoVitalEmailLoginView()
                                } label: {
                                    Label("Mit E-Mail anmelden", systemImage: "envelope.fill")
                                }
                                .buttonStyle(GVGlassButtonStyle())

                                Text("Neu hier? Mit deiner Handynummer legst du in einer Minute ein Konto an – per SMS-Code, ohne Passwort.")
                                    .font(GVStyle.font(13))
                                    .foregroundStyle(GVStyle.muted)
                                    .multilineTextAlignment(.center)
                                    .padding(.top, 4)
                            } else {
                                // Nur E-Mail-Anmeldung (GoVitalFeatures.phoneLogin aus): E-Mail ist der Hauptknopf in Gold.
                                NavigationLink {
                                    GoVitalEmailLoginView()
                                } label: {
                                    Label("Mit E-Mail anmelden", systemImage: "envelope.fill")
                                }
                                .buttonStyle(GVPrimaryButtonStyle())

                            }
                        }
                        .padding(.top, 32)
                    }
                    .padding(.bottom, 32)
                    .padding(.horizontal, 24)
                    .frame(maxWidth: 520)
                    .frame(maxWidth: .infinity)
                    }
                }
                .ignoresSafeArea(edges: .top)
                .scrollBounceBehavior(.basedOnSize)
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    (Text("Demo · powered by ") + Text("Xyntal").foregroundStyle(GVStyle.accent.opacity(0.9)))
                        .font(GVStyle.font(12))
                        .foregroundStyle(GVStyle.muted.opacity(0.8))
                        .frame(maxWidth: .infinity)
                        .padding(.bottom, 8)
                        .accessibilityLabel("Demo, powered by Xyntal")
                }
            }
            .toolbar(.hidden, for: .navigationBar)
        }
    }

    /// Code-Feld, „Weiter“, „QR-Code scannen“, dann die Textlinks.
    @ViewBuilder
    private var inviteEntry: some View {
        GVInviteCodeForm()

        NavigationLink {
            GoVitalEmailLoginView()
        } label: {
            Text("Ich habe schon ein Konto")
                .font(GVStyle.font(15, .semibold))
                .foregroundStyle(GVStyle.accent)
                .frame(minHeight: 44)
        }
        .padding(.top, 4)

        HStack(spacing: 4) {
            Text("Noch keine Einladung?")
                .font(GVStyle.font(13))
                .foregroundStyle(GVStyle.muted)
            NavigationLink {
                GoVitalAccessRequestView()
            } label: {
                Text("Zugang anfragen")
                    .font(GVStyle.font(13, .semibold))
                    .foregroundStyle(GVStyle.accent)
                    .frame(minHeight: 44)
            }
        }
    }
}

/// Titelbild als gezeichnete Grafik wie das Logo: leises Gold-Licht, dezente goldene Ringe und ein Lichtschweif
/// auf nachtblau-schwarzem Grund. Keine Fotos.
struct GVHeroArt: View {
    var body: some View {
        Canvas { context, size in
            let w = size.width
            let h = size.height
            // Kein eigener Grund: GVBackground liegt darunter, so entsteht keine Kante zum Rest der Seite.

            // Große, leise Lichtflecken: Gold oben, Nachtblau unten.
            let blobs: [(CGPoint, CGFloat, Color, Double)] = [
                (CGPoint(x: w * 0.82, y: h * 0.18), w * 0.65, GVStyle.accentDeep, 0.28),
                (CGPoint(x: w * 0.12, y: h * 0.42), w * 0.55, Color(hex: 0x24304A), 0.55),
                (CGPoint(x: w * 0.55, y: h * 0.78), w * 0.50, GVStyle.accent, 0.12)
            ]
            for (center, radius, color, alpha) in blobs {
                let rect = CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)
                context.fill(Path(ellipseIn: rect),
                             with: .radialGradient(Gradient(colors: [color.opacity(alpha), color.opacity(0)]),
                                                   center: center, startRadius: 0, endRadius: radius))
            }

            // Dezente goldene Ringe, wie der Ring im Logo.
            let ringCenter = CGPoint(x: w * 0.5, y: h * 0.62)
            for index in 1...5 {
                let radius = CGFloat(index) * w * 0.13
                let rect = CGRect(x: ringCenter.x - radius, y: ringCenter.y - radius, width: radius * 2, height: radius * 2)
                context.stroke(Path(ellipseIn: rect),
                               with: .color(GVStyle.accent.opacity(0.14 - Double(index) * 0.02)),
                               lineWidth: 1)
            }

            // Lichtschweif: ein glänzender Bogen auf dem innersten großen Ring, zur Mitte hin am hellsten.
            let trailRadius = w * 0.39
            var trail = Path()
            trail.addArc(center: ringCenter, radius: trailRadius,
                         startAngle: .degrees(200), endAngle: .degrees(320), clockwise: false)
            let trailStart = CGPoint(x: ringCenter.x + trailRadius * cos(200 * .pi / 180),
                                     y: ringCenter.y + trailRadius * sin(200 * .pi / 180))
            let trailEnd = CGPoint(x: ringCenter.x + trailRadius * cos(320 * .pi / 180),
                                   y: ringCenter.y + trailRadius * sin(320 * .pi / 180))
            let shine = Gradient(stops: [
                .init(color: GVStyle.accentDeep.opacity(0), location: 0),
                .init(color: GVStyle.accent.opacity(0.55), location: 0.6),
                .init(color: Color(hex: 0xF5DFA0).opacity(0.9), location: 0.85),
                .init(color: GVStyle.accentLight.opacity(0), location: 1)
            ])
            var glow = context
            glow.addFilter(.blur(radius: 6))
            glow.stroke(trail, with: .linearGradient(shine, startPoint: trailStart, endPoint: trailEnd),
                        style: StrokeStyle(lineWidth: 6, lineCap: .round))
            context.stroke(trail, with: .linearGradient(shine, startPoint: trailStart, endPoint: trailEnd),
                           style: StrokeStyle(lineWidth: 1.6, lineCap: .round))
        }
        // Weicher Übergang in den Grund: unten ausblenden statt mit einer Farbe zu überdecken.
        .mask {
            LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.6),
                                   .init(color: .clear, location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
        .accessibilityHidden(true)
    }
}

/// Anmeldung mit E-Mail und Passwort, bei aktiver Zwei-Faktor-Anmeldung mit Code.
/// Nutzt SessionStore.signIn(email:password:code:) wie der Anmeldebildschirm der Xyntal-App.
struct GoVitalEmailLoginView: View {
    @Environment(SessionStore.self) private var session

    @State private var email = ""
    @State private var password = ""
    @State private var code = ""
    @State private var needsCode = false
    @State private var isWorking = false
    @State private var errorText: String?
    @State private var showsCodeSignIn = false
    @FocusState private var focused: Field?

    private enum Field { case email, password, code }

    private var canSubmit: Bool {
        !isWorking
            && !email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && !password.isEmpty
            && (!needsCode || !code.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Mit E-Mail anmelden")
                    .font(GVStyle.font(26, .bold, relativeTo: .title))
                    .foregroundStyle(GVStyle.text)
                Text("Nutze die Zugangsdaten deines Kontos.")
                    .font(GVStyle.font(15))
                    .foregroundStyle(GVStyle.muted)
                    .padding(.bottom, 8)

                TextField("E-Mail", text: $email)
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.next)
                    .focused($focused, equals: .email)
                    .onSubmit { focused = .password }
                    .modifier(GVFieldStyle())

                SecureField("Passwort", text: $password)
                    .textContentType(.password)
                    .submitLabel(needsCode ? .next : .go)
                    .focused($focused, equals: .password)
                    .onSubmit {
                        if needsCode { focused = .code } else { submit() }
                    }
                    .modifier(GVFieldStyle())

                Button("Passwort vergessen? Mit Code anmelden") {
                    showsCodeSignIn = true
                }
                .font(GVStyle.font(14, .semibold))
                .foregroundStyle(GVStyle.accent)
                .frame(maxWidth: .infinity, alignment: .trailing)
                .frame(minHeight: 44)

                if needsCode {
                    TextField("Zwei-Faktor-Code", text: $code)
                        .textContentType(.oneTimeCode)
                        .keyboardType(.numberPad)
                        .focused($focused, equals: .code)
                        .modifier(GVFieldStyle())
                }

                if let errorText {
                    Label(errorText, systemImage: "exclamationmark.circle.fill")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                }

                Button(action: submit) {
                    if isWorking {
                        ProgressView().tint(GVStyle.onAccent)
                    } else {
                        Text("Anmelden")
                    }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(!canSubmit)
                .padding(.top, 6)
            }
            .padding(24)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { focused = .email }
        .sheet(isPresented: $showsCodeSignIn) {
            GVCodeSignInSheet(email: email.trimmingCharacters(in: .whitespacesAndNewlines))
        }
    }

    private func submit() {
        guard canSubmit else { return }
        isWorking = true
        errorText = nil
        Task { await signIn() }
    }

    private func signIn() async {
        defer { isWorking = false }
        // Anmeldung mit Passwort: kein Hinweis „neues Passwort setzen“ von einem früheren Code-Versuch.
        GVPasswordHint.pending = false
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
            needsCode = true
            errorText = text
            focused = .code
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// „Passwort vergessen?“: Anmeldung mit einem Code an die E-Mail-Adresse (POST /auth/email-code/request und /verify).
/// Ein neues Passwort setzt man danach im Profil (GVChangePasswordSheet); der Server verbraucht den Code beim Anmelden.
struct GVCodeSignInSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    @State private var email: String
    @State private var code = ""
    @State private var totpCode = ""
    @State private var codeSent = false
    @State private var needsTotp = false
    @State private var isWorking = false
    @State private var errorText: String?
    @FocusState private var focused: Field?

    private enum Field { case email, code, totp }

    init(email: String) {
        _email = State(initialValue: email)
    }

    private var trimmedEmail: String { email.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var canSend: Bool { !isWorking && !trimmedEmail.isEmpty }
    private var canSignIn: Bool {
        !isWorking && code.count == 6
            && (!needsTotp || !totpCode.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Mit Code anmelden")
                        .font(GVStyle.font(26, .bold, relativeTo: .title))
                        .foregroundStyle(GVStyle.text)

                    if !codeSent {
                        Text("Wir schicken dir einen 6-stelligen Code an deine E-Mail-Adresse. Damit meldest du dich ohne Passwort an.")
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.muted)
                            .padding(.bottom, 8)

                        TextField("E-Mail", text: $email)
                            .textContentType(.emailAddress)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .submitLabel(.send)
                            .focused($focused, equals: .email)
                            .onSubmit(sendCode)
                            .modifier(GVFieldStyle())
                    } else {
                        Text("Falls ein Konto zu dieser Adresse existiert, haben wir dir einen Code geschickt.")
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.muted)
                        Text(trimmedEmail)
                            .font(GVStyle.font(15, .semibold))
                            .foregroundStyle(GVStyle.text)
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

                        if needsTotp {
                            TextField("Zwei-Faktor-Code", text: $totpCode)
                                .keyboardType(.numberPad)
                                .focused($focused, equals: .totp)
                                .modifier(GVFieldStyle())
                        }
                    }

                    if let errorText {
                        Label(errorText, systemImage: "exclamationmark.circle.fill")
                            .font(GVStyle.font(14, .medium))
                            .foregroundStyle(.red)
                    }

                    Button(action: codeSent ? submit : sendCode) {
                        if isWorking {
                            ProgressView().tint(GVStyle.onAccent)
                        } else {
                            Text(codeSent ? "Anmelden" : "Code senden")
                        }
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(codeSent ? !canSignIn : !canSend)
                    .padding(.top, 6)

                    if codeSent {
                        HStack {
                            Button("Andere Adresse") {
                                codeSent = false
                                code = ""
                                totpCode = ""
                                needsTotp = false
                                errorText = nil
                                focused = .email
                            }
                            Spacer()
                            Button("Code erneut senden", action: sendCode)
                        }
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.accent)
                        .disabled(isWorking)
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
            .onAppear { focused = trimmedEmail.isEmpty ? .email : nil }
        }
        .presentationBackground(GVStyle.background)
    }

    private func sendCode() {
        guard canSend else { return }
        isWorking = true
        errorText = nil
        Task {
            defer { isWorking = false }
            do {
                try await session.api.goVitalRequestEmailCode(email: trimmedEmail)
                code = ""
                totpCode = ""
                codeSent = true
                focused = .code
            } catch is CancellationError {
                return
            } catch {
                errorText = AppError.displayText(for: error)
            }
        }
    }

    private func submit() {
        guard canSignIn else { return }
        isWorking = true
        errorText = nil
        Task {
            defer { isWorking = false }
            do {
                let token = try await session.api.goVitalVerifyEmailCode(
                    email: trimmedEmail, code: code,
                    totpCode: needsTotp ? totpCode.trimmingCharacters(in: .whitespacesAndNewlines) : nil)
                GVPasswordHint.pending = true
                do {
                    try await session.signIn(withToken: token)
                } catch {
                    GVPasswordHint.pending = false
                    throw error
                }
            } catch is CancellationError {
                return
            } catch AppError.twoFactor(let text, _) {
                // Der E-Mail-Code bleibt gültig, bis der Zwei-Faktor-Code stimmt.
                needsTotp = true
                errorText = text
                focused = .totp
            } catch {
                errorText = AppError.displayText(for: error)
            }
        }
    }
}

/// Eingabefeld auf Glas.
struct GVFieldStyle: ViewModifier {
    func body(content: Content) -> some View {
        content
            .font(GVStyle.font(16))
            .foregroundStyle(GVStyle.text)
            .padding(.horizontal, 16)
            .frame(minHeight: 54)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
    }
}
