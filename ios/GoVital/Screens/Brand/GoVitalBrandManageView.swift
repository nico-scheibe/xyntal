import SwiftUI

/// Sheet „Marke verwalten“ (nur Inhaber): alle Communitys der Marke inklusive archivierter. Reihenfolge ändern
/// („Sortieren“, dann ziehen), verstecken, Farbe wählen, archivieren oder wiederherstellen. „Bearbeiten“ führt zur
/// vorhandenen Community-Seite.
struct GoVitalBrandManageView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(\.dismiss) private var dismiss

    /// Community-Seite öffnen (die Übersicht schließt dafür das Sheet).
    let openCommunity: (String) -> Void

    @State private var editMode: EditMode = .inactive
    @State private var busyIds: Set<String> = []
    @State private var errorText: String?
    @State private var archiveTarget: GVBrandCommunity?

    var body: some View {
        List {
            Section {
                Text("Ziehe die Communitys in die Reihenfolge, in der sie im Tab „Bereiche“ stehen sollen. Versteckte sieht nur, wer eingeladen ist. Archivierte siehst nur du.")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
                    .listRowBackground(Color.clear)
                if let errorText {
                    Text(errorText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.orange)
                        .listRowBackground(Color.clear)
                }
            }

            Section {
                if community.brandCommunities.isEmpty {
                    Text("Noch keine Communitys.")
                        .font(GVStyle.font(15))
                        .foregroundStyle(GVStyle.muted)
                        .listRowBackground(Color.white.opacity(0.05))
                }
                ForEach(community.brandCommunities) { card in
                    row(card)
                        .listRowBackground(Color.white.opacity(0.05))
                }
                .onMove(perform: move)
            }
        }
        .environment(\.editMode, $editMode)
        .gvScreenBackground()
        .navigationTitle("Marke verwalten")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Fertig") { dismiss() }
            }
            ToolbarItem(placement: .primaryAction) {
                if community.brandCommunities.count > 1 {
                    Button(editMode.isEditing ? "Sortieren beenden" : "Sortieren") {
                        withAnimation { editMode = editMode.isEditing ? .inactive : .active }
                    }
                }
            }
        }
        .refreshable { await community.refreshBrand(session: session) }
        .task { await community.refreshBrand(session: session) }
        .confirmationDialog(archiveTarget.map { $0.archived ? "„\($0.name)“ wiederherstellen?" : "„\($0.name)“ archivieren?" } ?? "",
                            isPresented: Binding(get: { archiveTarget != nil }, set: { if !$0 { archiveTarget = nil } }),
                            titleVisibility: .visible,
                            presenting: archiveTarget) { card in
            if card.archived {
                Button("Wiederherstellen") { Task { await update(card, GVBrandCommunityChange(archived: false)) } }
            } else {
                Button("Archivieren", role: .destructive) { Task { await update(card, GVBrandCommunityChange(archived: true)) } }
            }
            Button("Abbrechen", role: .cancel) {}
        } message: { card in
            Text(card.archived
                 ? "Die Community erscheint wieder für ihre Mitglieder."
                 : "Mitglieder sehen die Community nicht mehr. Inhalte bleiben erhalten, du kannst sie jederzeit wiederherstellen.")
        }
    }

    private func row(_ card: GVBrandCommunity) -> some View {
        let busy = busyIds.contains(card.id)
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                GVCommunityLogo(name: card.name, logo: card.logo, size: 40)
                    .overlay(alignment: .bottomTrailing) {
                        if let hex = card.color, let color = Color(gvHex: hex) {
                            Circle().fill(color)
                                .frame(width: 12, height: 12)
                                .overlay(Circle().strokeBorder(GVStyle.background, lineWidth: 2))
                                .offset(x: 3, y: 3)
                        }
                    }
                VStack(alignment: .leading, spacing: 3) {
                    Text(card.name.isEmpty ? "Community" : card.name)
                        .font(GVStyle.font(16, .bold))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                    HStack(spacing: 6) {
                        if card.archived { GVBadge(text: "Archiviert", color: GVStyle.muted) }
                        if card.hidden { GVBadge(text: "Versteckt", color: GVStyle.muted) }
                        if let count = card.memberCount {
                            Text(count == 1 ? "1 Mitglied" : "\(count) Mitglieder")
                                .font(GVStyle.font(12))
                                .foregroundStyle(GVStyle.muted)
                        }
                    }
                }
                Spacer(minLength: 0)
                if busy { ProgressView() }
            }

            if !editMode.isEditing {
                Toggle(isOn: Binding(get: { card.hidden },
                                     set: { value in Task { await update(card, GVBrandCommunityChange(hidden: value)) } })) {
                    Text("Versteckt (nur mit Einladung)")
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(GVStyle.text)
                }
                .tint(GVStyle.mint)
                // Der Server versteckt nur Communitys mit Freigabe (sonst käme jeder mit der Id hinein).
                .disabled(busy || (!card.needsApproval && !card.hidden))
                if !card.needsApproval && !card.hidden {
                    Text("Verstecken geht nur bei Communitys mit Freigabe.")
                        .font(GVStyle.font(12))
                        .foregroundStyle(GVStyle.muted)
                }

                HStack(spacing: 10) {
                    Menu {
                        ForEach(GVAreaPalette.colors, id: \.self) { hex in
                            Button {
                                Task { await update(card, GVBrandCommunityChange(color: .some(hex))) }
                            } label: {
                                Label(hex == card.color ? "\(hex) (aktuell)" : hex, systemImage: "circle.fill")
                            }
                        }
                        Button("Keine Farbe") {
                            Task { await update(card, GVBrandCommunityChange(color: .some(nil))) }
                        }
                    } label: {
                        actionLabel("Farbe", symbol: "paintpalette.fill", color: card.color.flatMap { Color(gvHex: $0) } ?? GVStyle.mint)
                    }
                    .disabled(busy)

                    Button {
                        archiveTarget = card
                    } label: {
                        actionLabel(card.archived ? "Wiederherstellen" : "Archivieren",
                                    symbol: card.archived ? "arrow.uturn.backward" : "archivebox.fill",
                                    color: card.archived ? GVStyle.mint : .orange)
                    }
                    .disabled(busy)

                    if card.myStatus == "member" && !card.archived {
                        Button {
                            openCommunity(card.id)
                        } label: {
                            actionLabel("Bearbeiten", symbol: "pencil", color: GVStyle.gold)
                        }
                    }
                }
                .buttonStyle(.borderless)
            }
        }
        .padding(.vertical, 6)
    }

    private func actionLabel(_ title: String, symbol: String, color: Color) -> some View {
        Label(title, systemImage: symbol)
            .font(GVStyle.font(13, .semibold, relativeTo: .subheadline))
            .foregroundStyle(color)
            .padding(.horizontal, 10)
            .frame(minHeight: 36)
            .background(color.opacity(0.12), in: Capsule())
            .overlay(Capsule().strokeBorder(color.opacity(0.35), lineWidth: 1))
    }

    private func move(from source: IndexSet, to destination: Int) {
        var ids = community.brandCommunities.map(\.id)
        ids.move(fromOffsets: source, toOffset: destination)
        errorText = nil
        Task {
            do {
                try await community.reorderCommunities(ids, session: session)
            } catch is CancellationError {
                return
            } catch {
                errorText = AppError.displayText(for: error)
            }
        }
    }

    private func update(_ card: GVBrandCommunity, _ change: GVBrandCommunityChange) async {
        guard !busyIds.contains(card.id) else { return }
        busyIds.insert(card.id)
        errorText = nil
        defer { busyIds.remove(card.id) }
        do {
            try await community.updateCommunity(id: card.id, change: change, session: session)
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}
