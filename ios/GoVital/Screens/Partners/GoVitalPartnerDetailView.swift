import MapKit
import SwiftUI

/// Partner im Detail: Logo, Vorteil mit Code zum Vorzeigen (groß und als QR), Karte mit Route, Kontakt, Öffnungszeiten.
/// Admins bearbeiten, heben hervor oder entfernen.
struct GoVitalPartnerDetailView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.openURL) private var openURL
    @Environment(\.dismiss) private var dismiss

    @State var partner: GVPartner
    let canManage: Bool
    let categories: [GVPartnerCategory]
    let onChange: () -> Void

    @State private var showsCode = false
    @State private var editing: GVPartnerFormMode?
    @State private var askRemove = false
    @State private var busy = false
    @State private var errorText: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header
                if !partner.perk.isEmpty || partner.perkCode != nil { perkCard }
                if partner.address != nil || partner.lat != nil { placeCard }
                if hasContact { contactCard }
                if let hours = partner.openingHours {
                    VStack(alignment: .leading, spacing: 8) {
                        GVFieldLabel(text: "Öffnungszeiten", symbol: "clock.fill")
                        Text(hours)
                            .font(GVStyle.font(15))
                            .foregroundStyle(GVStyle.text)
                    }
                    .gvGlassCard()
                }
                if let errorText {
                    Text(errorText)
                        .font(GVStyle.font(14, .medium))
                        .foregroundStyle(.red)
                }
                if canManage { adminCard }
            }
            .padding(18)
            .padding(.bottom, 12)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(GVBackground())
        .navigationTitle(partner.name)
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showsCode) {
            GVPerkCodeSheet(partner: partner)
        }
        .sheet(item: $editing) { mode in
            NavigationStack {
                GoVitalPartnerFormView(mode: mode, categories: categories) { saved in
                    if let saved { partner = saved }
                    onChange()
                }
            }
        }
        .confirmationDialog("Partner wirklich entfernen?", isPresented: $askRemove, titleVisibility: .visible) {
            Button("Entfernen", role: .destructive) { Task { await remove() } }
        }
    }

    private var header: some View {
        VStack(spacing: 12) {
            GVPartnerLogo(logoUrl: partner.logoUrl, categoryKey: partner.category, size: 96)
            HStack(spacing: 8) {
                Text(partner.name)
                    .font(GVStyle.font(24, .bold, relativeTo: .title2))
                    .foregroundStyle(GVStyle.text)
                    .multilineTextAlignment(.center)
                if partner.featured { GVBadge(text: "Empfohlen") }
            }
            Text([partner.categoryLabel, partner.city].filter { !$0.isEmpty }.joined(separator: " · "))
                .font(GVStyle.font(14, .medium))
                .foregroundStyle(GVStyle.muted)
            if !partner.isApproved {
                GVBadge(text: partner.status == "declined" ? "Abgelehnt" : "Vorschlag – wartet auf Freigabe", color: GVStyle.gold)
            }
            if !partner.description.isEmpty {
                Text(partner.description)
                    .font(GVStyle.font(15))
                    .foregroundStyle(GVStyle.text.opacity(0.9))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 4)
            }
        }
        .frame(maxWidth: .infinity)
        .gvGlassCard(cornerRadius: 24, padding: 18)
    }

    private var perkCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Dein Mitglieder-Vorteil", symbol: "gift.fill")
            if !partner.perk.isEmpty {
                Text(partner.perk)
                    .font(GVStyle.font(18, .bold, relativeTo: .headline))
                    .foregroundStyle(GVStyle.gold)
            }
            if let code = partner.perkCode {
                Button { showsCode = true } label: {
                    HStack {
                        Text(code)
                            .font(.system(size: 24, weight: .heavy, design: .monospaced))
                            .foregroundStyle(GVStyle.text)
                            .lineLimit(1)
                            .minimumScaleFactor(0.5)
                        Spacer()
                        Label("Vorzeigen", systemImage: "qrcode")
                            .font(GVStyle.font(14, .bold))
                            .foregroundStyle(GVStyle.background)
                            .padding(.horizontal, 12)
                            .frame(minHeight: 36)
                            .background(GVStyle.mintGradient, in: Capsule())
                    }
                    .padding(14)
                    .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .strokeBorder(style: StrokeStyle(lineWidth: 1.5, dash: [6, 4])).foregroundStyle(GVStyle.gold.opacity(0.6)))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Code \(code) vorzeigen")
            }
        }
        .gvGlassCard()
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(GVStyle.gold.opacity(0.3), lineWidth: 1))
    }

    private var placeCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            GVFieldLabel(text: "Ort", symbol: "mappin.and.ellipse")
            if let lat = partner.lat, let lng = partner.lng {
                let point = CLLocationCoordinate2D(latitude: lat, longitude: lng)
                Map(initialPosition: .region(MKCoordinateRegion(center: point, latitudinalMeters: 800, longitudinalMeters: 800)),
                    interactionModes: []) {
                    Marker(partner.name, coordinate: point)
                        .tint(GVStyle.mintDeep)
                }
                .frame(height: 170)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                .accessibilityHidden(true)
            }
            if let address = partner.address {
                Label(address, systemImage: "mappin")
                    .font(GVStyle.font(15))
                    .foregroundStyle(GVStyle.text)
            }
            if let route = routeURL {
                Button { openURL(route) } label: {
                    Label("Route", systemImage: "arrow.triangle.turn.up.right.diamond.fill")
                }
                .buttonStyle(GVGlassButtonStyle())
            }
        }
        .gvGlassCard()
    }

    private var routeURL: URL? {
        if let lat = partner.lat, let lng = partner.lng {
            return URL(string: String(format: "https://maps.apple.com/?daddr=%.5f,%.5f&dirflg=d", lat, lng))
        }
        guard let address = partner.address,
              let encoded = address.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return nil }
        return URL(string: "https://maps.apple.com/?daddr=\(encoded)&dirflg=d")
    }

    private var hasContact: Bool {
        partner.phone != nil || partner.email != nil || partner.website != nil || partner.instagram != nil
    }

    private var contactCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            GVFieldLabel(text: "Kontakt", symbol: "person.crop.circle.fill")
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                if let phone = partner.phone, let url = URL(string: "tel:" + phone.filter { $0.isNumber || $0 == "+" }) {
                    contactButton("Anrufen", symbol: "phone.fill", url: url)
                }
                if let email = partner.email,
                   let encoded = email.addingPercentEncoding(withAllowedCharacters: .urlUserAllowed),
                   let url = URL(string: "mailto:" + encoded) {
                    contactButton("E-Mail", symbol: "envelope.fill", url: url)
                }
                if let website = partner.website.flatMap(GVLinks.web) {
                    contactButton("Website", symbol: "safari.fill", url: website)
                }
                if let handle = partner.instagram,
                   handle.allSatisfy({ $0.isLetter || $0.isNumber || $0 == "." || $0 == "_" }),
                   let url = URL(string: "https://instagram.com/" + handle) {
                    contactButton("Instagram", symbol: "camera.fill", url: url)
                }
            }
        }
        .gvGlassCard()
    }

    private func contactButton(_ title: String, symbol: String, url: URL) -> some View {
        Button { openURL(url) } label: {
            Label(title, systemImage: symbol)
                .font(GVStyle.font(14, .semibold))
                .foregroundStyle(GVStyle.text)
                .frame(maxWidth: .infinity, minHeight: 46)
                .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(GVStyle.hairline, lineWidth: 1))
        }
        .buttonStyle(.plain)
    }

    private var adminCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                GVFieldLabel(text: "Verwalten", symbol: "crown.fill")
                Spacer()
                GVBadge(text: "Admin")
            }
            Button { editing = .edit(partner) } label: { Label("Bearbeiten", systemImage: "pencil") }
                .buttonStyle(GVGlassButtonStyle())
            if partner.isApproved {
                Toggle(isOn: Binding(get: { partner.featured }, set: { value in Task { await feature(value) } })) {
                    Text("Hervorheben (Partner im Fokus)")
                        .font(GVStyle.font(15, .medium))
                        .foregroundStyle(GVStyle.text)
                }
                .tint(GVStyle.gold)
                .disabled(busy)
            }
            Button("Partner entfernen", role: .destructive) { askRemove = true }
                .font(GVStyle.font(15, .semibold))
                .frame(maxWidth: .infinity, minHeight: 44)
                .disabled(busy)
        }
        .gvGlassCard()
    }

    private func feature(_ value: Bool) async {
        busy = true
        defer { busy = false }
        do {
            try await session.withAccess { token in
                try await session.api.featureCommunityPartner(partnerId: partner.id, featured: value, token: token)
            }
            partner.featured = value
            errorText = nil
            onChange()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }

    private func remove() async {
        busy = true
        defer { busy = false }
        do {
            try await session.withAccess { token in
                try await session.api.removeCommunityPartner(partnerId: partner.id, token: token)
            }
            onChange()
            dismiss()
        } catch {
            errorText = AppError.displayText(for: error)
        }
    }
}

/// Code zum Vorzeigen an der Kasse: groß und als QR-Code.
struct GVPerkCodeSheet: View {
    @Environment(\.dismiss) private var dismiss
    let partner: GVPartner

    var body: some View {
        NavigationStack {
            VStack(spacing: 22) {
                Spacer()
                if let code = partner.perkCode {
                    if let image = QRCode.image(for: code) {
                        Image(uiImage: image)
                            .interpolation(.none)
                            .resizable()
                            .scaledToFit()
                            .frame(maxWidth: 240)
                            .padding(18)
                            .background(Color.white, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                            .accessibilityLabel("QR-Code des Vorteils")
                    }
                    Text(code)
                        .font(.system(size: 38, weight: .heavy, design: .monospaced))
                        .foregroundStyle(GVStyle.text)
                        .lineLimit(1)
                        .minimumScaleFactor(0.4)
                        .textSelection(.enabled)
                }
                VStack(spacing: 6) {
                    Text(partner.name)
                        .font(GVStyle.font(20, .bold, relativeTo: .title3))
                        .foregroundStyle(GVStyle.text)
                    if !partner.perk.isEmpty {
                        Text(partner.perk)
                            .font(GVStyle.font(15, .semibold))
                            .foregroundStyle(GVStyle.gold)
                            .multilineTextAlignment(.center)
                    }
                }
                Spacer()
                Text("Zeig diesen Code beim Partner vor.")
                    .font(GVStyle.font(13))
                    .foregroundStyle(GVStyle.muted)
            }
            .padding()
            .frame(maxWidth: .infinity)
            .background(GVBackground())
            .navigationTitle("Vorteil")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            }
        }
    }
}
