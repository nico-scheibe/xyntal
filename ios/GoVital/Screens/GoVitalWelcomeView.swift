import SwiftUI

/// Willkommen und Anmeldung: Titelbild, Logo, Begrüßung, dann SMS oder E-Mail.
/// Die Anmeldung selbst läuft über die vorhandenen Bausteine (PhoneSignInView, SessionStore.signIn).
struct GoVitalWelcomeView: View {
    @Environment(SessionStore.self) private var session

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
                            Text("Schön, dass du da bist. Events, Austausch und Partner deiner Community – alles an einem Ort.")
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
                    (Text("Demo · powered by ") + Text("Xyntal").foregroundStyle(GVStyle.mint.opacity(0.8)))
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
}

/// Titelbild als gezeichnete Grafik: Mint-Lichter, Ringe und Blätter auf dunklem Grund. Keine Fotos.
struct GVHeroArt: View {
    var body: some View {
        Canvas { context, size in
            let w = size.width
            let h = size.height
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(GVStyle.background))

            // Große Lichtflecken.
            let blobs: [(CGPoint, CGFloat, Color, Double)] = [
                (CGPoint(x: w * 0.82, y: h * 0.18), w * 0.65, GVStyle.mintDeep, 0.55),
                (CGPoint(x: w * 0.12, y: h * 0.42), w * 0.55, GVStyle.mint, 0.25),
                (CGPoint(x: w * 0.55, y: h * 0.78), w * 0.50, GVStyle.mintDeep, 0.30)
            ]
            for (center, radius, color, alpha) in blobs {
                let rect = CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)
                context.fill(Path(ellipseIn: rect),
                             with: .radialGradient(Gradient(colors: [color.opacity(alpha), color.opacity(0)]),
                                                   center: center, startRadius: 0, endRadius: radius))
            }

            // Konzentrische Ringe, wie Wellen.
            let ringCenter = CGPoint(x: w * 0.5, y: h * 0.62)
            for index in 1...6 {
                let radius = CGFloat(index) * w * 0.12
                let rect = CGRect(x: ringCenter.x - radius, y: ringCenter.y - radius, width: radius * 2, height: radius * 2)
                context.stroke(Path(ellipseIn: rect),
                               with: .color(GVStyle.mint.opacity(0.16 - Double(index) * 0.02)),
                               lineWidth: 1)
            }

            // Verstreute Blätter.
            let leaves: [(CGPoint, CGFloat, Double, Double)] = [
                (CGPoint(x: w * 0.16, y: h * 0.22), 46, -20, 0.55),
                (CGPoint(x: w * 0.80, y: h * 0.48), 64, 35, 0.45),
                (CGPoint(x: w * 0.30, y: h * 0.70), 30, 70, 0.35),
                (CGPoint(x: w * 0.68, y: h * 0.16), 26, -60, 0.4)
            ]
            for (center, side, degrees, alpha) in leaves {
                var leafContext = context
                leafContext.translateBy(x: center.x, y: center.y)
                leafContext.rotate(by: .degrees(degrees))
                let rect = CGRect(x: -side / 2, y: -side / 2, width: side, height: side)
                leafContext.opacity = alpha
                leafContext.fill(GVLeafShape().path(in: rect),
                                 with: .linearGradient(Gradient(colors: [GVStyle.mint, GVStyle.mintDeep]),
                                                       startPoint: rect.origin,
                                                       endPoint: CGPoint(x: rect.maxX, y: rect.maxY)))
            }
        }
        // Weicher Übergang in den Grund.
        .overlay(alignment: .bottom) {
            LinearGradient(colors: [GVStyle.background.opacity(0), GVStyle.background], startPoint: .top, endPoint: .bottom)
                .frame(height: 140)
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
                        ProgressView().tint(GVStyle.background)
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
    }

    private func submit() {
        guard canSubmit else { return }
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
            needsCode = true
            errorText = text
            focused = .code
        } catch {
            errorText = AppError.displayText(for: error)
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
