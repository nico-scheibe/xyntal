import SwiftUI

/// Logo einer Community: data-URL über AvatarView, ein Pfad über den Bild-Loader (mit Token), sonst Initialen.
struct GVCommunityLogo: View {
    let name: String
    let logo: String?
    var size: CGFloat = 36

    var body: some View {
        if let logo, !logo.hasPrefix("data:"), GVCover.url(logo) != nil {
            GVCoverImage(urlString: logo, symbol: "person.3.fill", height: size)
                .frame(width: size, height: size)
                .clipShape(RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
        } else {
            AvatarView(name: name, avatar: logo, size: size, shape: .roundedSquare)
        }
    }
}

/// Knopf „Logo + Name + Chevron“. Öffnet „Meine Communitys“, wenn die Marke mehr als eine hat; sonst nur Anzeige.
struct GVCommunitySwitcherButton: View {
    @Environment(GoVitalCommunityStore.self) private var community

    var compact = false

    @State private var showsSheet = false

    var body: some View {
        Group {
            if community.hasSwitcher {
                Button { showsSheet = true } label: { label(chevron: true) }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Community: \(community.name). Wechseln")
            } else {
                label(chevron: false)
            }
        }
        .sheet(isPresented: $showsSheet) {
            NavigationStack {
                GoVitalCommunitiesSheet()
            }
        }
    }

    private func label(chevron: Bool) -> some View {
        HStack(spacing: compact ? 8 : 10) {
            GVCommunityLogo(name: community.name, logo: community.logo, size: compact ? 28 : 40)
            Text(community.name)
                .font(compact ? GVStyle.font(16, .bold, relativeTo: .headline) : GVStyle.font(22, .bold, relativeTo: .title2))
                .foregroundStyle(GVStyle.text)
                .lineLimit(1)
            if chevron {
                Image(systemName: "chevron.down")
                    .font(.system(size: compact ? 11 : 13, weight: .bold))
                    .foregroundStyle(GVStyle.mint)
                    .padding(5)
                    .background(Color.white.opacity(0.08), in: Circle())
                    .accessibilityHidden(true)
            }
        }
        .contentShape(Rectangle())
    }
}

/// Sheet „Meine Communitys“: alle Communitys der Marke mit Status. Antippen wechselt; in fremden Communitys
/// führt der Wechsel zum Beitritt (dieselbe Beitritts-, Freigabe- und Test-Logik wie bisher).
struct GoVitalCommunitiesSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(\.dismiss) private var dismiss

    @State private var requesting: GVBrandCommunity?
    @State private var notice: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if let notice {
                    Text(notice)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(GVStyle.muted)
                        .gvGlassCard(cornerRadius: 16, padding: 14)
                }
                if let brand = community.brandName {
                    Text("Alle Communitys von \(brand)")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(GVStyle.muted)
                }
                ForEach(community.brandCommunities) { card in
                    Button {
                        open(card)
                    } label: {
                        row(card)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .refreshable { await community.refreshBrand(session: session) }
        .task { await community.refreshBrand(session: session) }
        .navigationTitle("Meine Communitys")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button("Fertig") { dismiss() }
            }
        }
        .presentationDetents([.medium, .large])
        .sheet(item: $requesting) { card in
            NavigationStack {
                GoVitalJoinRequestSheet(card: card)
            }
        }
    }

    /// Mitglied oder offene Community: wechseln. Mit Freigabe und ohne Mitgliedschaft: Anfrage stellen.
    private func open(_ card: GVBrandCommunity) {
        if card.myStatus == "none" && card.needsApproval {
            if card.canRequest {
                requesting = card
            } else {
                notice = "Für \(card.name) brauchst du eine Einladung."
            }
            return
        }
        let id = card.id
        dismiss()
        Task { await community.select(communityId: id, session: session) }
    }

    private func row(_ card: GVBrandCommunity) -> some View {
        let active = card.id.caseInsensitiveCompare(community.communityId) == .orderedSame
        return HStack(spacing: 14) {
            GVCommunityLogo(name: card.name, logo: card.logo, size: 48)
            VStack(alignment: .leading, spacing: 4) {
                Text(card.name.isEmpty ? "Community" : card.name)
                    .font(GVStyle.font(16, .bold, relativeTo: .headline))
                    .foregroundStyle(GVStyle.text)
                    .lineLimit(1)
                if let count = card.memberCount {
                    Text(count == 1 ? "1 Mitglied" : "\(count) Mitglieder")
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                }
            }
            Spacer(minLength: 0)
            status(card)
            if active {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(GVStyle.mint)
                    .accessibilityLabel("Aktiv")
            }
        }
        .gvGlassCard(cornerRadius: 20, padding: 14)
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .strokeBorder(active ? GVStyle.mint.opacity(0.6) : Color.clear, lineWidth: 1.5)
        )
    }

    @ViewBuilder
    private func status(_ card: GVBrandCommunity) -> some View {
        switch card.myStatus {
        case "member":
            GVBadge(text: card.role == "owner" ? "Admin" : "Mitglied", color: card.role == "owner" ? GVStyle.gold : GVStyle.leaf)
        case "pending":
            GVBadge(text: "Anfrage offen", color: GVStyle.muted)
        default:
            if card.needsApproval && !card.canRequest {
                GVBadge(text: "Nur mit Einladung", color: GVStyle.muted)
            } else {
                Text(card.needsApproval ? "Anfragen" : "Beitreten")
                .font(GVStyle.font(13, .bold))
                .foregroundStyle(GVStyle.onAccent)
                .padding(.horizontal, 12)
                .frame(minHeight: 30)
                .background(GVStyle.mintGradient, in: Capsule())
            }
        }
    }
}

/// Anfrage an eine Community mit Freigabe: Beitrittsfragen beantworten (Pflichtfragen markiert), Hinweis zur
/// Telefonnummer, bei fehlendem Arbeitsstil-Test erst der Test. Danach steht sie als „Anfrage offen“ da.
struct GoVitalJoinRequestSheet: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(\.dismiss) private var dismiss

    let card: GVBrandCommunity

    @State private var answers: [String: String] = [:]
    @State private var sending = false
    @State private var errorText: String?
    @State private var needsAssessment = false
    @State private var showsAssessment = false
    @State private var assessmentDone = false
    @State private var sent = false

    private static let answerLimit = 500

    private var missingRequired: Bool {
        card.questions.contains { $0.required && (answers[$0.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 14) {
                    GVCommunityLogo(name: card.name, logo: card.logo, size: 56)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(card.name)
                            .font(GVStyle.font(20, .bold, relativeTo: .title3))
                            .foregroundStyle(GVStyle.text)
                        Text("Die Admins prüfen deine Anfrage.")
                            .font(GVStyle.font(13))
                            .foregroundStyle(GVStyle.muted)
                    }
                }
                if let description = card.description {
                    Text(description)
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.text.opacity(0.9))
                        .gvGlassCard()
                }

                if sent {
                    Label("Anfrage gesendet. Sobald sie freigegeben ist, kannst du loslegen.", systemImage: "checkmark.circle.fill")
                        .font(GVStyle.font(15, .semibold))
                        .foregroundStyle(GVStyle.mint)
                        .gvGlassCard()
                } else {
                    if card.requirePhone {
                        Label("Für diese Community brauchst du eine bestätigte Telefonnummer in deinem Konto.", systemImage: "phone.badge.checkmark")
                            .font(GVStyle.font(13, .medium))
                            .foregroundStyle(GVStyle.gold)
                            .gvGlassCard(cornerRadius: 16, padding: 14)
                    }
                    if !card.questions.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            ForEach(card.questions) { question in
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
                    }

                    if let errorText {
                        Text(errorText)
                            .font(GVStyle.font(14, .medium))
                            .foregroundStyle(.orange)
                    }

                    if needsAssessment {
                        Button("Arbeitsstil-Test machen") {
                            assessmentDone = false
                            showsAssessment = true
                        }
                        .buttonStyle(GVPrimaryButtonStyle())
                    } else {
                        Button {
                            Task { await send() }
                        } label: {
                            if sending { ProgressView().tint(GVStyle.onAccent) } else { Text("Anfrage senden") }
                        }
                        .buttonStyle(GVPrimaryButtonStyle())
                        .disabled(sending || missingRequired)
                    }
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle("Anfrage")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button(sent ? "Fertig" : "Abbrechen") { dismiss() }
            }
        }
        .sheet(isPresented: $showsAssessment, onDismiss: {
            guard assessmentDone else { return }
            assessmentDone = false
            Task { await send() }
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

    private func send() async {
        guard !sending, !missingRequired else { return }
        sending = true
        defer { sending = false }
        errorText = nil
        // Ein Text pro Frage in der Reihenfolge des Servers; unbeantwortete optionale Fragen als leerer Text.
        let list = card.questions.sorted { $0.index < $1.index }.map { question in
            (answers[question.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        }
        do {
            let joined = try await community.request(card, answers: list, session: session)
            if joined {
                dismiss()
                return
            }
            sent = true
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
