import SwiftUI

/// Terminart anlegen oder bearbeiten: Titel, Beschreibung, Dauer, Online/Vor Ort, Ort, Preis (nur Hinweis), aktiv.
/// Löschen deaktiviert die Art, wenn es schon Buchungen gibt (macht der Server).
struct GoVitalBookingTypeFormView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    let communityId: String
    let editing: GVBookingType?
    var onSaved: () -> Void = {}

    @State private var title = ""
    @State private var details = ""
    @State private var duration = 30
    @State private var online = true
    @State private var location = ""
    @State private var price = ""
    @State private var active = true
    @State private var saving = false
    @State private var errorText: String?
    @State private var confirmsDelete = false
    @State private var prepared = false

    private var trimmedTitle: String { title.trimmingCharacters(in: .whitespacesAndNewlines) }

    /// Preis in Cent aus „49“ oder „49,90“. nil bei leerem Feld, .some(-1) bei ungültiger Eingabe.
    private var priceCents: Int?? {
        let text = price.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "€", with: "")
            .replacingOccurrences(of: " ", with: "").replacingOccurrences(of: ",", with: ".")
        if text.isEmpty { return .some(nil) }
        guard let value = Double(text), value >= 0, value <= 100_000 else { return nil }
        let cents = Int((value * 100).rounded())
        return .some(cents == 0 ? nil : cents)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                field("Titel", symbol: "textformat") {
                    TextField("z. B. Kennenlerngespräch", text: $title)
                        .gvField()
                        .onChange(of: title) { _, value in if value.count > 80 { title = String(value.prefix(80)) } }
                }
                field("Beschreibung", symbol: "text.alignleft") {
                    TextField("Was passiert in dem Termin?", text: $details, axis: .vertical)
                        .lineLimit(3...6)
                        .gvField()
                        .onChange(of: details) { _, value in if value.count > 500 { details = String(value.prefix(500)) } }
                }
                field("Dauer", symbol: "clock") {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(GVBookingType.durations, id: \.self) { minutes in
                                GVChip(title: GVBookingFormat.duration(minutes), selected: duration == minutes) { duration = minutes }
                            }
                        }
                    }
                }
                field("Wo?", symbol: "mappin.and.ellipse") {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(spacing: 8) {
                            GVChip(title: "Online", symbol: "video.fill", selected: online) { online = true }
                            GVChip(title: "Vor Ort", symbol: "mappin.and.ellipse", selected: !online) { online = false }
                        }
                        if !online {
                            TextField("Adresse oder Ort", text: $location)
                                .textContentType(.fullStreetAddress)
                                .gvField()
                                .onChange(of: location) { _, value in if value.count > 200 { location = String(value.prefix(200)) } }
                        }
                    }
                }
                field("Preis (optional)", symbol: "eurosign.circle") {
                    VStack(alignment: .leading, spacing: 6) {
                        TextField("z. B. 49", text: $price)
                            .keyboardType(.decimalPad)
                            .gvField()
                        Text("Wird Mitgliedern nur als Hinweis gezeigt – bezahlt wird noch nicht in der App.")
                            .font(GVStyle.font(13))
                            .foregroundStyle(GVStyle.muted)
                    }
                }
                if editing != nil {
                    Toggle(isOn: $active) {
                        Text("Buchbar")
                            .font(GVStyle.font(16, .medium))
                            .foregroundStyle(GVStyle.text)
                    }
                    .tint(GVStyle.accent)
                    .gvGlassCard(cornerRadius: 18, padding: 14)
                }

                if let errorText { GVErrorCard(text: errorText) }

                Button {
                    Task { await save() }
                } label: {
                    if saving { ProgressView().tint(GVStyle.onAccent) } else { Text(editing == nil ? "Terminart anlegen" : "Speichern") }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(trimmedTitle.isEmpty || saving)

                if editing != nil {
                    Button("Terminart löschen", role: .destructive) { confirmsDelete = true }
                        .font(GVStyle.font(15, .semibold))
                        .foregroundStyle(Color(hex: 0xE58A85))
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .disabled(saving)
                        .confirmationDialog("Terminart löschen?", isPresented: $confirmsDelete, titleVisibility: .visible) {
                            Button("Löschen", role: .destructive) { Task { await delete() } }
                        } message: {
                            Text("Gibt es schon Buchungen, wird sie nur deaktiviert. Bestehende Termine bleiben.")
                        }
                }
            }
            .padding(18)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .reservesBottomBar()
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle(editing == nil ? "Neue Terminart" : "Terminart")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear(perform: prepare)
    }

    private func field<Content: View>(_ label: String, symbol: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            GVFieldLabel(text: label, symbol: symbol)
            content()
        }
    }

    private func prepare() {
        guard !prepared else { return }
        prepared = true
        guard let editing else { return }
        title = editing.title
        details = editing.description
        duration = GVBookingType.durations.contains(editing.durationMin) ? editing.durationMin : 30
        online = editing.isOnline
        location = editing.location ?? ""
        price = editing.priceCents.map { cents in
            cents % 100 == 0 ? String(cents / 100) : String(format: "%.2f", Double(cents) / 100).replacingOccurrences(of: ".", with: ",")
        } ?? ""
        active = editing.active
    }

    private func save() async {
        guard let cents = priceCents else {
            errorText = "Gib den Preis als Zahl ein, z. B. 49 oder 49,90."
            return
        }
        let place = location.trimmingCharacters(in: .whitespacesAndNewlines)
        if !online && place.isEmpty {
            errorText = "Wo findet der Termin statt? Trag einen Ort ein."
            return
        }
        let input = GVBookingTypeInput(title: trimmedTitle,
                                       description: details.trimmingCharacters(in: .whitespacesAndNewlines),
                                       durationMin: duration,
                                       mode: online ? "online" : "onsite",
                                       location: online ? nil : place,
                                       priceCents: cents,
                                       active: active)
        saving = true
        defer { saving = false }
        do {
            try await session.withAccess { token in
                if let editing {
                    try await session.api.goVitalUpdateBookingType(typeId: editing.id, input: input, token: token)
                } else {
                    try await session.api.goVitalCreateBookingType(communityId: communityId, input: input, token: token)
                }
            }
            onSaved()
            dismiss()
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func delete() async {
        guard let editing else { return }
        saving = true
        defer { saving = false }
        do {
            try await session.withAccess { token in
                try await session.api.goVitalDeleteBookingType(typeId: editing.id, token: token)
            }
            onSaved()
            dismiss()
        } catch is CancellationError {
            return
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}
