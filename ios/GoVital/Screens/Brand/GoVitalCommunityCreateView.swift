import PhotosUI
import SwiftUI

/// Sheet „Community hinzufügen“: Logo, Titelbild, Name, Beschreibung, Farbe, Sichtbarkeit (mit Beitrittsfragen),
/// Begrüßung, Regeln und Start-Unterbereiche. Unten eine Vorschau der Karte. Speichern legt die Community über
/// POST /brands/:id/communities an; danach lädt die Markenliste neu und die neue Karte erscheint im Tab „Bereiche“.
struct GoVitalCommunityCreateView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(\.dismiss) private var dismiss

    enum Visibility: String, CaseIterable, Identifiable {
        case open, approval, vip

        var id: String { rawValue }

        var title: String {
            switch self {
            case .open: return "Offen"
            case .approval: return "Mit Freigabe"
            case .vip: return "VIP"
            }
        }

        var detail: String {
            switch self {
            case .open: return "Jeder aus GoVital kann beitreten."
            case .approval: return "Wer rein will, beantwortet Beitrittsfragen. Ihr gebt frei."
            case .vip: return "Unsichtbar, nur mit Einladung."
            }
        }

        var symbol: String {
            switch self {
            case .open: return "door.left.hand.open"
            case .approval: return "checkmark.shield.fill"
            case .vip: return "crown.fill"
            }
        }
    }

    /// Vorschlag für einen Start-Unterbereich.
    struct ChannelSuggestion: Identifiable, Hashable {
        let name: String
        let icon: String
        let color: String
        var id: String { name.lowercased() }
    }

    static let suggestions: [ChannelSuggestion] = [
        ChannelSuggestion(name: "Allgemein", icon: "bubble.left.and.bubble.right.fill", color: "#DFB664"),
        ChannelSuggestion(name: "Business", icon: "briefcase.fill", color: "#F1DDB0"),
        ChannelSuggestion(name: "Gesundheit", icon: "heart.fill", color: "#B07A3B"),
        ChannelSuggestion(name: "Fitness", icon: "dumbbell.fill", color: "#8A93A6"),
        ChannelSuggestion(name: "Ernährung", icon: "fork.knife", color: "#5DBB46"),
        ChannelSuggestion(name: "Mindset", icon: "brain.head.profile", color: "#F1DDB0"),
        ChannelSuggestion(name: "Beziehung", icon: "person.2.fill", color: "#DFB664"),
        ChannelSuggestion(name: "Events", icon: "calendar", color: "#B07A3B")
    ]

    private static let nameLimit = 120
    private static let descriptionLimit = 2000
    private static let welcomeLimit = 2000
    private static let rulesLimit = 4000
    /// Wie der Server (QUESTION_MAX in joinLinks.ts).
    private static let questionLimit = 200
    private static let channelNameLimit = 60
    private static let maxQuestions = 5
    private static let maxChannels = 12

    @State private var logoItem: PhotosPickerItem?
    @State private var bannerItem: PhotosPickerItem?
    @State private var logoPreview: UIImage?
    @State private var logoDataURL: String?
    @State private var bannerPreview: UIImage?
    @State private var bannerDataURL: String?
    @State private var processingLogo = false
    @State private var processingBanner = false
    @State private var imageError: String?

    @State private var name = ""
    @State private var about = ""
    @State private var color = GVAreaPalette.colors[0]
    @State private var visibility: Visibility = .open
    @State private var questions: [String] = [""]
    @State private var welcome = ""
    @State private var rules = ""
    @State private var selectedSuggestions: Set<String> = ["allgemein"]
    @State private var customChannels: [String] = []
    @State private var customChannelName = ""

    @State private var saving = false
    @State private var errorText: String?
    @State private var needsAssessment = false
    @State private var showsAssessment = false
    @State private var assessmentDone = false

    private var trimmedName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var channelCount: Int { selectedSuggestions.count + customChannels.count }

    private var problem: String? {
        if logoDataURL == nil { return "Wähle ein Logo." }
        if trimmedName.isEmpty { return "Gib der Community einen Namen." }
        if trimmedName.count > Self.nameLimit { return "Der Name darf höchstens \(Self.nameLimit) Zeichen haben." }
        if channelCount > Self.maxChannels { return "Höchstens \(Self.maxChannels) Unterbereiche zum Start." }
        return nil
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                imagesSection
                basicsSection
                colorSection
                visibilitySection
                textsSection
                channelsSection
                previewSection

                if let errorText {
                    Text(errorText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.orange)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }

                if needsAssessment {
                    Button("Arbeitsstil-Test machen") {
                        assessmentDone = false
                        showsAssessment = true
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                } else {
                    Button {
                        Task { await save() }
                    } label: {
                        if saving {
                            HStack(spacing: 10) {
                                ProgressView().tint(GVStyle.onAccent)
                                Text("Wird angelegt …")
                            }
                        } else {
                            Text("Community anlegen")
                        }
                    }
                    .buttonStyle(GVPrimaryButtonStyle())
                    .disabled(saving || processingLogo || processingBanner)
                    if let problem, !saving {
                        Text(problem)
                            .font(GVStyle.font(13))
                            .foregroundStyle(GVStyle.muted)
                            .frame(maxWidth: .infinity, alignment: .center)
                    }
                }
            }
            .padding(18)
            .padding(.bottom, 12)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle("Community hinzufügen")
        .navigationBarTitleDisplayMode(.inline)
        .interactiveDismissDisabled(saving)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Abbrechen") { dismiss() }
                    .disabled(saving)
            }
        }
        .onChange(of: logoItem) { _, item in
            guard let item else { return }
            Task { await pickLogo(item) }
        }
        .onChange(of: bannerItem) { _, item in
            guard let item else { return }
            Task { await pickBanner(item) }
        }
        .sheet(isPresented: $showsAssessment, onDismiss: {
            guard assessmentDone else { return }
            assessmentDone = false
            Task { await save() }
        }) {
            NavigationStack {
                WorkStyleTestView { _ in
                    assessmentDone = true
                    needsAssessment = false
                    errorText = nil
                }
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Schließen") { showsAssessment = false }
                    }
                }
            }
        }
    }

    // MARK: Bilder

    private var imagesSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Logo und Titelbild", symbol: "photo")
            HStack(alignment: .center, spacing: 14) {
                PhotosPicker(selection: $logoItem, matching: .images) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 22, style: .continuous)
                            .fill(Color.white.opacity(0.06))
                        if let logoPreview {
                            Image(uiImage: logoPreview)
                                .resizable()
                                .scaledToFill()
                        } else if processingLogo {
                            ProgressView()
                        } else {
                            VStack(spacing: 4) {
                                Image(systemName: "camera.fill")
                                    .font(.system(size: 20, weight: .semibold))
                                Text("Logo")
                                    .font(GVStyle.font(12, .semibold))
                            }
                            .foregroundStyle(GVStyle.mint)
                        }
                    }
                    .frame(width: 84, height: 84)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
                }
                .accessibilityLabel(logoPreview == nil ? "Logo wählen (Pflicht)" : "Logo ändern")

                PhotosPicker(selection: $bannerItem, matching: .images) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 18, style: .continuous)
                            .fill(Color.white.opacity(0.06))
                        if let bannerPreview {
                            Color.clear
                                .overlay {
                                    Image(uiImage: bannerPreview)
                                        .resizable()
                                        .scaledToFill()
                                }
                                .clipped()
                        } else if processingBanner {
                            ProgressView()
                        } else {
                            VStack(spacing: 4) {
                                Image(systemName: "photo.on.rectangle")
                                    .font(.system(size: 18, weight: .semibold))
                                Text("Titelbild (optional)")
                                    .font(GVStyle.font(12, .semibold))
                            }
                            .foregroundStyle(GVStyle.muted)
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .frame(height: 84)
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
                }
                .accessibilityLabel(bannerPreview == nil ? "Titelbild wählen (optional)" : "Titelbild ändern")
            }
            if bannerPreview != nil {
                Button("Titelbild entfernen", role: .destructive) {
                    bannerItem = nil
                    bannerPreview = nil
                    bannerDataURL = nil
                }
                .font(GVStyle.font(13, .semibold))
            }
            Text("Das Logo wird quadratisch zugeschnitten, das Titelbild im Format 3:1.")
                .font(GVStyle.font(12))
                .foregroundStyle(GVStyle.muted)
            if let imageError {
                Text(imageError)
                    .font(GVStyle.font(13, .medium))
                    .foregroundStyle(.orange)
            }
        }
        .gvGlassCard()
    }

    private func pickLogo(_ item: PhotosPickerItem) async {
        processingLogo = true
        imageError = nil
        defer { processingLogo = false }
        guard let data = try? await item.loadTransferable(type: Data.self) else {
            imageError = "Dieses Bild lässt sich nicht verwenden. Versuch ein anderes."
            return
        }
        let result = await Task.detached(priority: .userInitiated) { () -> (UIImage, String)? in
            guard let image = UIImage(data: data), let encoded = GVBrandImageEncoding.logo(from: image) else { return nil }
            return (encoded.preview, encoded.dataURL)
        }.value
        // Inzwischen ein anderes Bild gewählt: dieses Ergebnis verwerfen.
        guard item == logoItem else { return }
        guard let result else {
            imageError = "Dieses Bild lässt sich nicht verwenden. Versuch ein anderes."
            return
        }
        logoPreview = result.0
        logoDataURL = result.1
    }

    private func pickBanner(_ item: PhotosPickerItem) async {
        processingBanner = true
        imageError = nil
        defer { processingBanner = false }
        guard let data = try? await item.loadTransferable(type: Data.self) else {
            imageError = "Dieses Bild lässt sich nicht verwenden. Versuch ein anderes."
            return
        }
        let result = await Task.detached(priority: .userInitiated) { () -> (UIImage, String)? in
            guard let image = UIImage(data: data), let encoded = GVBrandImageEncoding.banner(from: image) else { return nil }
            return (encoded.preview, encoded.dataURL)
        }.value
        guard item == bannerItem else { return }
        guard let result else {
            imageError = "Dieses Bild lässt sich nicht verwenden. Versuch ein anderes."
            return
        }
        bannerPreview = result.0
        bannerDataURL = result.1
    }

    // MARK: Name, Beschreibung, Farbe

    private var basicsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Name", symbol: "textformat")
            TextField("z. B. Finance", text: limited($name, Self.nameLimit))
                .textInputAutocapitalization(.words)
                .gvField()
            GVFieldLabel(text: "Beschreibung", symbol: "text.alignleft")
            TextField("Worum geht es? Für wen ist die Community?", text: limited($about, Self.descriptionLimit), axis: .vertical)
                .lineLimit(3...8)
                .gvField()
        }
        .gvGlassCard()
    }

    private var colorSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Farbe", symbol: "paintpalette.fill")
            GVFlowLayout(spacing: 12) {
                ForEach(GVAreaPalette.colors, id: \.self) { hex in
                    Button {
                        color = hex
                    } label: {
                        Circle()
                            .fill(Color(gvHex: hex) ?? GVStyle.mint)
                            .frame(width: 36, height: 36)
                            .overlay(Circle().strokeBorder(Color.white, lineWidth: color == hex ? 3 : 0))
                            .overlay {
                                if color == hex {
                                    Image(systemName: "checkmark")
                                        .font(.system(size: 13, weight: .bold))
                                        .foregroundStyle(GVAreaPalette.contentColor(onHex: hex))
                                }
                            }
                            .frame(minWidth: 44, minHeight: 44)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Farbe \(hex)")
                    .accessibilityAddTraits(color == hex ? [.isSelected] : [])
                }
            }
        }
        .gvGlassCard()
    }

    // MARK: Sichtbarkeit

    private var visibilitySection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Sichtbarkeit", symbol: "eye.fill")
            ForEach(Visibility.allCases) { option in
                Button {
                    withAnimation(.snappy) { visibility = option }
                } label: {
                    HStack(alignment: .top, spacing: 12) {
                        Image(systemName: option.symbol)
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(visibility == option ? GVStyle.onAccent : GVStyle.mint)
                            .frame(width: 34, height: 34)
                            .background(visibility == option ? AnyShapeStyle(GVStyle.mintGradient) : AnyShapeStyle(Color.white.opacity(0.07)),
                                        in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(option.title)
                                .font(GVStyle.font(15, .bold))
                                .foregroundStyle(GVStyle.text)
                            Text(option.detail)
                                .font(GVStyle.font(13))
                                .foregroundStyle(GVStyle.muted)
                                .multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: visibility == option ? "largecircle.fill.circle" : "circle")
                            .foregroundStyle(visibility == option ? GVStyle.mint : GVStyle.muted)
                            .accessibilityHidden(true)
                    }
                    .padding(10)
                    .background(Color.white.opacity(visibility == option ? 0.07 : 0.03),
                                in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(visibility == option ? [.isSelected] : [])
            }

            if visibility == .approval {
                questionsEditor
            }
        }
        .gvGlassCard()
    }

    private var questionsEditor: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Beitrittsfragen (1–5). Leer lassen: GoVital nimmt Standardfragen.")
                .font(GVStyle.font(13, .medium))
                .foregroundStyle(GVStyle.muted)
            ForEach(questions.indices, id: \.self) { index in
                HStack(spacing: 8) {
                    TextField("Frage \(index + 1)", text: Binding(
                        get: { questions.indices.contains(index) ? questions[index] : "" },
                        set: { value in
                            guard questions.indices.contains(index) else { return }
                            questions[index] = String(value.prefix(Self.questionLimit))
                        }), axis: .vertical)
                        .lineLimit(1...3)
                        .gvField()
                    if questions.count > 1 {
                        Button {
                            questions.remove(at: index)
                        } label: {
                            Image(systemName: "minus.circle.fill")
                                .font(.system(size: 20))
                                .foregroundStyle(GVStyle.muted)
                                .frame(width: 44, height: 44)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Frage \(index + 1) entfernen")
                    }
                }
            }
            if questions.count < Self.maxQuestions {
                Button {
                    questions.append("")
                } label: {
                    Label("Frage hinzufügen", systemImage: "plus")
                        .font(GVStyle.font(14, .semibold))
                        .foregroundStyle(GVStyle.mint)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.top, 4)
    }

    // MARK: Begrüßung und Regeln

    private var textsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Begrüßung", symbol: "hand.wave.fill")
            TextField("Was neue Mitglieder als Erstes lesen", text: limited($welcome, Self.welcomeLimit), axis: .vertical)
                .lineLimit(2...6)
                .gvField()
            GVFieldLabel(text: "Regeln", symbol: "list.bullet.rectangle")
            TextField("z. B. Respektvoll bleiben, keine Werbung ohne Absprache", text: limited($rules, Self.rulesLimit), axis: .vertical)
                .lineLimit(3...10)
                .gvField()
        }
        .gvGlassCard()
    }

    // MARK: Start-Unterbereiche

    private var channelsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Start-Unterbereiche", symbol: "square.grid.2x2")
            Text("Antippen zum An- oder Abwählen. Ohne Auswahl gibt es „general“.")
                .font(GVStyle.font(13))
                .foregroundStyle(GVStyle.muted)
            GVFlowLayout(spacing: 8) {
                ForEach(Self.suggestions) { suggestion in
                    suggestionChip(suggestion)
                }
                ForEach(customChannels, id: \.self) { channel in
                    Button {
                        customChannels.removeAll { $0 == channel }
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: "number").font(.system(size: 12, weight: .bold))
                            Text(channel).font(GVStyle.font(14, .semibold, relativeTo: .subheadline))
                            Image(systemName: "xmark").font(.system(size: 10, weight: .bold))
                        }
                        .foregroundStyle(GVStyle.onAccent)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 38)
                        .background(Capsule().fill(GVStyle.mintGradient))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(channel), entfernen")
                }
            }
            HStack(spacing: 8) {
                TextField("Eigener Name", text: limited($customChannelName, Self.channelNameLimit))
                    .submitLabel(.done)
                    .onSubmit(addCustomChannel)
                    .gvField()
                Button(action: addCustomChannel) {
                    Image(systemName: "plus")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundStyle(GVStyle.onAccent)
                        .frame(width: 46, height: 46)
                        .background(GVStyle.mintGradient, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .buttonStyle(.plain)
                .disabled(customChannelName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || channelCount >= Self.maxChannels)
                .accessibilityLabel("Unterbereich hinzufügen")
            }
            Text("\(channelCount) von höchstens \(Self.maxChannels)")
                .font(GVStyle.font(12))
                .foregroundStyle(channelCount > Self.maxChannels ? .orange : GVStyle.muted)
        }
        .gvGlassCard()
    }

    private func suggestionChip(_ suggestion: ChannelSuggestion) -> some View {
        let selected = selectedSuggestions.contains(suggestion.id)
        let tint = Color(gvHex: suggestion.color) ?? GVStyle.mint
        return Button {
            if selected {
                selectedSuggestions.remove(suggestion.id)
            } else if channelCount < Self.maxChannels {
                selectedSuggestions.insert(suggestion.id)
            }
        } label: {
            HStack(spacing: 6) {
                Image(systemName: suggestion.icon).font(.system(size: 12, weight: .bold))
                Text(suggestion.name).font(GVStyle.font(14, .semibold, relativeTo: .subheadline))
            }
            .foregroundStyle(selected ? GVStyle.onAccent : tint)
            .padding(.horizontal, 12)
            .frame(minHeight: 38)
            .background(Capsule().fill(selected ? tint : tint.opacity(0.12)))
            .overlay(Capsule().strokeBorder(tint.opacity(selected ? 0 : 0.45), lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
    }

    private func addCustomChannel() {
        let trimmed = customChannelName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, channelCount < Self.maxChannels else { return }
        let lower = trimmed.lowercased()
        if let suggestion = Self.suggestions.first(where: { $0.id == lower }) {
            selectedSuggestions.insert(suggestion.id)
        } else if !customChannels.contains(where: { $0.lowercased() == lower }) {
            customChannels.append(trimmed)
        }
        customChannelName = ""
    }

    // MARK: Vorschau

    private var previewSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            GVFieldLabel(text: "Vorschau", symbol: "eye")
            GVCommunityCreatePreview(name: trimmedName.isEmpty ? "Deine Community" : trimmedName,
                                     description: about.trimmingCharacters(in: .whitespacesAndNewlines),
                                     logo: logoPreview,
                                     banner: bannerPreview,
                                     color: Color(gvHex: color) ?? GVStyle.mint,
                                     visibility: visibility,
                                     channels: previewChannels)
        }
    }

    private var previewChannels: [(name: String, icon: String, color: Color)] {
        let chosen = Self.suggestions.filter { selectedSuggestions.contains($0.id) }
            .map { (name: $0.name, icon: $0.icon, color: Color(gvHex: $0.color) ?? GVStyle.mint) }
        let custom = customChannels.map { (name: $0, icon: "number", color: Color(gvHex: color) ?? GVStyle.mint) }
        let all = chosen + custom
        return all.isEmpty ? [(name: "general", icon: "number", color: GVStyle.mint)] : all
    }

    // MARK: Speichern

    private func limited(_ text: Binding<String>, _ limit: Int) -> Binding<String> {
        Binding(get: { text.wrappedValue }, set: { text.wrappedValue = String($0.prefix(limit)) })
    }

    private static func clean(_ text: String) -> String? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }

    private func makeInput() -> GVNewCommunityInput? {
        guard let logoDataURL else { return nil }
        let channels = Self.suggestions.filter { selectedSuggestions.contains($0.id) }
            .map { GVNewCommunityInput.Channel(name: $0.name, color: $0.color, icon: $0.icon, description: nil) }
            + customChannels.map { GVNewCommunityInput.Channel(name: $0, color: color, icon: nil, description: nil) }
        let cleanedQuestions = visibility == .approval
            ? Array(questions.compactMap { Self.clean($0) }.prefix(Self.maxQuestions))
            : []
        return GVNewCommunityInput(
            name: trimmedName,
            avatar: logoDataURL,
            banner: bannerDataURL,
            description: Self.clean(about),
            color: color,
            joinPolicy: visibility == .open ? "open" : "approval",
            hidden: visibility == .vip,
            questions: cleanedQuestions,
            welcome: Self.clean(welcome),
            rules: Self.clean(rules),
            channels: Array(channels.prefix(Self.maxChannels))
        )
    }

    private func save() async {
        if let problem {
            errorText = problem
            return
        }
        guard !saving, let input = makeInput() else { return }
        saving = true
        errorText = nil
        defer { saving = false }
        do {
            try await community.createCommunity(input, session: session)
            dismiss()
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
            if let appError = error as? AppError, case .assessmentRequired = appError {
                needsAssessment = true
            }
        }
    }
}

/// Vorschau der neuen Karte, wie sie im Tab „Bereiche“ erscheint.
private struct GVCommunityCreatePreview: View {
    let name: String
    let description: String
    let logo: UIImage?
    let banner: UIImage?
    let color: Color
    let visibility: GoVitalCommunityCreateView.Visibility
    let channels: [(name: String, icon: String, color: Color)]

    var body: some View {
        ZStack(alignment: .top) {
            if let banner {
                Color.clear
                    .frame(height: 96)
                    .frame(maxWidth: .infinity)
                    .overlay {
                        Image(uiImage: banner)
                            .resizable()
                            .scaledToFill()
                    }
                    .clipped()
                    .overlay(LinearGradient(colors: [GVStyle.background.opacity(0.15), GVStyle.background.opacity(0.85)],
                                            startPoint: .top, endPoint: .bottom))
                    .opacity(0.8)
            } else {
                LinearGradient(colors: [color.opacity(0.22), .clear], startPoint: .top, endPoint: .bottom)
                    .frame(height: 80)
            }
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .top, spacing: 14) {
                    Group {
                        if let logo {
                            Image(uiImage: logo).resizable().scaledToFill()
                        } else {
                            ZStack {
                                Color.white.opacity(0.08)
                                Image(systemName: "photo").foregroundStyle(GVStyle.muted)
                            }
                        }
                    }
                    .frame(width: 56, height: 56)
                    .clipShape(RoundedRectangle(cornerRadius: 56 * 0.28, style: .continuous))
                    VStack(alignment: .leading, spacing: 5) {
                        HStack(spacing: 6) {
                            Text(name)
                                .font(GVStyle.font(19, .bold, relativeTo: .headline))
                                .foregroundStyle(GVStyle.text)
                                .lineLimit(1)
                            if visibility != .open {
                                Image(systemName: "lock.fill")
                                    .font(.system(size: 12, weight: .bold))
                                    .foregroundStyle(GVStyle.gold)
                            }
                        }
                        HStack(spacing: 8) {
                            GVBadge(text: "Admin", color: GVStyle.gold)
                            if visibility == .vip {
                                GVBadge(text: "Versteckt", color: GVStyle.muted)
                            }
                        }
                        if !description.isEmpty {
                            Text(description)
                                .font(GVStyle.font(14))
                                .foregroundStyle(GVStyle.text.opacity(0.85))
                                .lineLimit(3)
                        }
                    }
                    Spacer(minLength: 0)
                }
                VStack(spacing: 6) {
                    ForEach(Array(channels.prefix(4).enumerated()), id: \.offset) { _, channel in
                        HStack(spacing: 10) {
                            Image(systemName: channel.icon)
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(GVStyle.onAccent)
                                .frame(width: 30, height: 30)
                                .background(channel.color, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                            Text(channel.name)
                                .font(GVStyle.font(15, .semibold))
                                .foregroundStyle(GVStyle.text)
                                .lineLimit(1)
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 8)
                        .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                    if channels.count > 4 {
                        Text("Alle \(channels.count) Unterbereiche")
                            .font(GVStyle.font(14, .semibold))
                            .foregroundStyle(GVStyle.mint)
                            .frame(maxWidth: .infinity, minHeight: 32)
                    }
                }
            }
            .padding(16)
        }
        .gvGlassCard(cornerRadius: 26, padding: 0)
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(color.opacity(0.6), lineWidth: 1.2))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Vorschau: \(name)")
    }
}
