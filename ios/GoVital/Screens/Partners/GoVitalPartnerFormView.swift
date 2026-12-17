import PhotosUI
import SwiftUI

enum GVPartnerFormMode: Identifiable {
    /// suggest: Mitglied schlägt vor (wartet auf Freigabe).
    case create(suggest: Bool)
    case edit(GVPartner)

    var id: String {
        switch self {
        case .create(let suggest): return suggest ? "suggest" : "create"
        case .edit(let partner): return "edit-\(partner.id)"
        }
    }
}

/// Partner anlegen, vorschlagen oder bearbeiten: Logo, Kategorie, Adresse mit Karte, Vorteil und Code, Kontakt.
struct GoVitalPartnerFormView: View {
    @Environment(SessionStore.self) private var session
    @Environment(GoVitalCommunityStore.self) private var community
    @Environment(\.dismiss) private var dismiss

    let mode: GVPartnerFormMode
    let categories: [GVPartnerCategory]
    /// Gespeicherter Partner (nil, wenn der Server ihn nicht zurückgibt).
    let onSaved: (GVPartner?) -> Void

    @State private var name = ""
    @State private var category = "sonstiges"
    @State private var city = ""
    @State private var about = ""
    @State private var perk = ""
    @State private var perkCode = ""
    @State private var address = ""
    @State private var lat: Double?
    @State private var lng: Double?
    @State private var phone = ""
    @State private var email = ""
    @State private var instagram = ""
    @State private var website = ""
    @State private var openingHours = ""
    @State private var logoUrl: String?
    @State private var featured = false

    @State private var photoItem: PhotosPickerItem?
    @State private var localLogo: UIImage?
    @State private var uploadingLogo = false
    @State private var logoUnavailable = false
    @State private var logoError: String?
    /// Nur das zuletzt gewählte Logo zählt.
    @State private var logoPick = UUID()

    @State private var didFill = false
    @State private var saving = false
    @State private var errorText: String?

    private var isEdit: Bool {
        if case .edit = mode { return true }
        return false
    }

    private var isSuggestion: Bool {
        if case .create(let suggest) = mode { return suggest }
        return false
    }

    private var categoryLabel: String {
        categories.first { $0.key == category }?.label ?? GVPartnerCategory.fallback.first { $0.key == category }?.label ?? category
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 8) {
                    GVFieldLabel(text: "Vorschau", symbol: "eye")
                    GVPartnerCard(name: name.isEmpty ? "Name des Partners" : name, categoryKey: category, categoryLabel: categoryLabel,
                                  city: city, perk: perk, logoUrl: logoUrl, localLogo: localLogo, featured: featured)
                        .allowsHitTesting(false)
                }

                logoSection

                VStack(alignment: .leading, spacing: 10) {
                    GVFieldLabel(text: "Name")
                    TextField("z. B. Physio am Park", text: $name).gvField()
                    GVFieldLabel(text: "Kategorie")
                    GVFlowChips(items: categories.map { ($0.key, $0.label, GVPartnerCategory.symbol(for: $0.key)) },
                                selected: category) { category = $0 }
                    GVFieldLabel(text: "Beschreibung")
                    TextField("Was bietet der Partner?", text: $about, axis: .vertical)
                        .lineLimit(2...6)
                        .gvField()
                }
                .gvGlassCard()

                VStack(alignment: .leading, spacing: 10) {
                    GVFieldLabel(text: "Vorteil für Mitglieder", symbol: "gift.fill")
                    TextField("z. B. 10 % auf alle Kurse", text: $perk).gvField()
                    TextField("Code (optional), z. B. GOVITAL10", text: $perkCode)
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                        .gvField()
                    Text("Den Code sehen nur Mitglieder. Sie zeigen ihn beim Partner vor.")
                        .font(GVStyle.font(12))
                        .foregroundStyle(GVStyle.muted)
                }
                .gvGlassCard()

                VStack(alignment: .leading, spacing: 10) {
                    GVFieldLabel(text: "Ort", symbol: "mappin.and.ellipse")
                    GVAddressSearchField(address: $address, lat: $lat, lng: $lng,
                                         markerTitle: name.isEmpty ? "Partner" : name) { found in
                        if city.trimmingCharacters(in: .whitespaces).isEmpty { city = found }
                    }
                    TextField("Stadt", text: $city).gvField()
                    GVFieldLabel(text: "Öffnungszeiten")
                    TextField("z. B. Mo–Fr 8–20 Uhr, Sa 9–14 Uhr", text: $openingHours, axis: .vertical)
                        .lineLimit(1...4)
                        .gvField()
                }
                .gvGlassCard()

                VStack(alignment: .leading, spacing: 10) {
                    GVFieldLabel(text: "Kontakt", symbol: "person.crop.circle.fill")
                    TextField("Telefon", text: $phone).keyboardType(.phonePad).gvField()
                    TextField("E-Mail", text: $email)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .gvField()
                    TextField("Instagram (ohne @)", text: $instagram)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .gvField()
                    TextField("Website", text: $website)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .gvField()
                }
                .gvGlassCard()

                if let errorText {
                    Text(errorText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.orange)
                }

                Button {
                    Task { await save() }
                } label: {
                    if saving {
                        ProgressView().tint(GVStyle.background)
                    } else {
                        Text(isEdit ? "Speichern" : (isSuggestion ? "Vorschlag senden" : "Partner anlegen"))
                    }
                }
                .buttonStyle(GVPrimaryButtonStyle())
                .disabled(saving || uploadingLogo)

                if isSuggestion {
                    Text("Die Admins schauen sich deinen Vorschlag an. Danach steht er im Verzeichnis.")
                        .font(GVStyle.font(12))
                        .foregroundStyle(GVStyle.muted)
                }
            }
            .padding(18)
            .padding(.bottom, 12)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GVBackground())
        .navigationTitle(isEdit ? "Partner bearbeiten" : (isSuggestion ? "Partner vorschlagen" : "Neuer Partner"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
        }
        .onChange(of: photoItem) { _, item in
            guard let item else { return }
            Task { await pickLogo(item) }
        }
        .onAppear(perform: fill)
    }

    @ViewBuilder
    private var logoSection: some View {
        if !logoUnavailable {
            HStack(spacing: 14) {
                ZStack {
                    GVPartnerLogo(logoUrl: logoUrl, localLogo: localLogo, categoryKey: category, size: 64)
                    if uploadingLogo { ProgressView().tint(.white) }
                }
                VStack(alignment: .leading, spacing: 6) {
                    PhotosPicker(selection: $photoItem, matching: .images) {
                        Label(logoUrl == nil && localLogo == nil ? "Logo wählen" : "Logo ändern", systemImage: "photo")
                            .font(GVStyle.font(15, .semibold))
                            .foregroundStyle(GVStyle.mint)
                    }
                    .disabled(uploadingLogo)
                    if logoUrl != nil || localLogo != nil {
                        Button("Logo entfernen") {
                            logoPick = UUID()
                            uploadingLogo = false
                            logoUrl = nil
                            localLogo = nil
                            photoItem = nil
                        }
                        .font(GVStyle.font(13))
                        .foregroundStyle(GVStyle.muted)
                    }
                    if let logoError {
                        Text(logoError).font(GVStyle.font(12, .medium)).foregroundStyle(.orange)
                    }
                }
                Spacer(minLength: 0)
            }
            .gvGlassCard()
        }
    }

    private func fill() {
        guard !didFill else { return }
        didFill = true
        if let first = categories.first, !categories.contains(where: { $0.key == category }) { category = first.key }
        guard case .edit(let partner) = mode else { return }
        name = partner.name
        category = partner.category
        city = partner.city
        about = partner.description
        perk = partner.perk
        perkCode = partner.perkCode ?? ""
        address = partner.address ?? ""
        lat = partner.lat
        lng = partner.lng
        phone = partner.phone ?? ""
        email = partner.email ?? ""
        instagram = partner.instagram ?? ""
        website = partner.website ?? ""
        openingHours = partner.openingHours ?? ""
        logoUrl = partner.logoUrl
        featured = partner.featured
    }

    private func pickLogo(_ item: PhotosPickerItem) async {
        let pick = UUID()
        logoPick = pick
        logoError = nil
        uploadingLogo = true
        defer { if pick == logoPick { uploadingLogo = false } }
        guard let data = try? await item.loadTransferable(type: Data.self),
              let image = UIImage(data: data),
              let jpeg = GVImageEncoding.jpeg(from: image, maxSide: 800, maxBytes: 1_500_000) else {
            if pick == logoPick { logoError = "Dieses Bild lässt sich nicht verwenden." }
            return
        }
        guard pick == logoPick else { return }
        localLogo = UIImage(data: jpeg) ?? image
        do {
            let url = try await session.withAccess { token in
                try await session.api.goVitalUploadPartnerLogo(communityId: community.communityId, jpeg: jpeg, token: token)
            }
            guard pick == logoPick else { return }
            logoUrl = url
        } catch let error as AppError where error.isGoVitalMissingRoute {
            guard pick == logoPick else { return }
            localLogo = nil
            logoUrl = nil
            logoUnavailable = true
        } catch is CancellationError {
            if pick == logoPick { localLogo = nil }
        } catch {
            guard pick == logoPick else { return }
            localLogo = nil
            logoError = AppError.displayText(for: error)
        }
    }

    // MARK: Prüfen und Speichern

    private static func clean(_ text: String) -> String? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }

    private static func matches(_ text: String, _ pattern: String) -> Bool {
        text.range(of: pattern, options: .regularExpression) != nil
    }

    private var problem: String? {
        if Self.clean(name) == nil { return "Gib dem Partner einen Namen." }
        if perk.trimmingCharacters(in: .whitespaces).count > 140 { return "Der Vorteil darf höchstens 140 Zeichen haben." }
        if perkCode.trimmingCharacters(in: .whitespaces).count > 40 { return "Der Code darf höchstens 40 Zeichen haben." }
        if address.count > 300 { return "Die Adresse darf höchstens 300 Zeichen haben." }
        if openingHours.count > 300 { return "Die Öffnungszeiten dürfen höchstens 300 Zeichen haben." }
        if let phone = Self.clean(phone), !Self.matches(phone, "^\\+?[0-9 ]{3,30}$") {
            return "Die Telefonnummer darf nur Ziffern, + und Leerzeichen enthalten."
        }
        if let email = Self.clean(email), !Self.matches(email, "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") {
            return "Die E-Mail-Adresse ist nicht gültig."
        }
        if let handle = Self.clean(instagram).map({ $0.hasPrefix("@") ? String($0.dropFirst()) : $0 }),
           !Self.matches(handle, "^[A-Za-z0-9._]{1,30}$") {
            return "Der Instagram-Name darf nur Buchstaben, Ziffern, Punkte und Unterstriche enthalten."
        }
        if Self.clean(website) != nil, normalizedWebsite == nil { return "Die Website ist keine gültige Adresse." }
        return nil
    }

    private var normalizedWebsite: String? {
        guard let raw = Self.clean(website) else { return nil }
        let full = raw.lowercased().hasPrefix("http://") || raw.lowercased().hasPrefix("https://") ? raw : "https://" + raw
        guard let url = URL(string: full), url.host?.contains(".") == true else { return nil }
        return full
    }

    private func save() async {
        if let problem {
            errorText = problem
            return
        }
        guard !saving else { return }
        saving = true
        defer { saving = false }
        let input = GVPartnerInput(
            sendsNulls: isEdit,
            name: Self.clean(name) ?? "",
            category: category,
            city: city.trimmingCharacters(in: .whitespacesAndNewlines),
            description: about.trimmingCharacters(in: .whitespacesAndNewlines),
            perk: perk.trimmingCharacters(in: .whitespacesAndNewlines),
            website: normalizedWebsite,
            perkCode: Self.clean(perkCode),
            logoUrl: logoUrl,
            address: Self.clean(address),
            lat: lat,
            lng: lng,
            phone: Self.clean(phone),
            email: Self.clean(email),
            instagram: Self.clean(instagram).map { $0.hasPrefix("@") ? String($0.dropFirst()) : $0 },
            openingHours: Self.clean(openingHours))
        do {
            let saved: GVPartner? = try await session.withAccess { token in
                if case .edit(let partner) = mode {
                    return try await session.api.goVitalUpdatePartner(partnerId: partner.id, input: input, token: token)
                }
                return try await session.api.goVitalCreatePartner(communityId: community.communityId, input: input, token: token)
            }
            onSaved(saved)
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}
