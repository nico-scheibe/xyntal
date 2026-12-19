import SwiftUI

/// Karte im Start-Tab: „Termin mit Eddy buchen“ mit Avatar, kurzem Text und Gold-Knopf.
/// Darunter, falls vorhanden, der nächste eigene Termin als kleine Zeile.
struct GVBookingHomeCard: View {
    let info: GVBookingInfo
    var next: GVBooking?
    let onBook: () -> Void
    var onOpenNext: () -> Void = {}

    private var hostFirstName: String { info.host?.firstName ?? "uns" }
    private var zone: TimeZone { GVBookingFormat.timeZone(info.timeZone) }

    private var subtitle: String {
        let shortest = info.types.map(\.durationMin).min()
        let online = info.types.contains(where: \.isOnline)
        var parts: [String] = []
        if let shortest { parts.append("ab \(GVBookingFormat.duration(shortest))") }
        if online { parts.append("auch online") }
        let tail = parts.isEmpty ? "" : " – \(parts.joined(separator: ", "))"
        return "Persönlich, ohne Umwege. Such dir eine freie Zeit aus\(tail)."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                AvatarView(name: info.host?.name, avatar: info.host?.avatar, size: 54)
                    .overlay(Circle().strokeBorder(GVStyle.accent.opacity(0.6), lineWidth: 1.5))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 4) {
                    Text("Termin mit \(hostFirstName) buchen")
                        .font(GVStyle.font(18, .bold, relativeTo: .headline))
                        .foregroundStyle(GVStyle.text)
                    Text(subtitle)
                        .font(GVStyle.font(14))
                        .foregroundStyle(GVStyle.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            Button(action: onBook) {
                Label("Freie Zeiten ansehen", systemImage: "calendar.badge.plus")
            }
            .buttonStyle(GVPrimaryButtonStyle())

            if let next {
                Button(action: onOpenNext) {
                    HStack(spacing: 10) {
                        Image(systemName: "calendar.badge.clock")
                            .foregroundStyle(GVStyle.accent)
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Dein nächster Termin")
                                .font(GVStyle.font(12, .semibold, relativeTo: .caption))
                                .foregroundStyle(GVStyle.muted)
                            Text("\(next.type.title) · \(GVBookingFormat.range(next.startDate, next.endDate, in: zone))")
                                .font(GVStyle.font(14, .semibold))
                                .foregroundStyle(GVStyle.text)
                                .lineLimit(2)
                        }
                        Spacer(minLength: 6)
                        GVBookingStatusBadge(status: next.status)
                    }
                    .padding(12)
                    .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Öffnet „Meine Termine“")
            }
        }
        .gvGlassCard(cornerRadius: 26, padding: 18)
        .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(GVStyle.accent.opacity(0.25), lineWidth: 1))
    }
}

#Preview("Start – Termin-Karte") {
    ScrollView {
        VStack(spacing: 16) {
            GVBookingHomeCard(info: GVBookingPreviewData.info, next: GVBookingPreviewData.bookings[0], onBook: {})
            GVBookingHomeCard(info: GVBookingPreviewData.info, onBook: {})
        }
        .padding(18)
    }
    .background(GVBackground())
    .preferredColorScheme(.dark)
}
