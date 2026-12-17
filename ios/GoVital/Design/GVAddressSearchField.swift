import MapKit
import SwiftUI

/// Adresse suchen (Vorschläge beim Tippen, Auswahl liefert Koordinate) mit Karten-Vorschau.
/// Für Event- und Partner-Formular. Tippen ohne Auswahl behält den Text, die Koordinate fällt dann weg.
struct GVAddressSearchField: View {
    @Binding var address: String
    @Binding var lat: Double?
    @Binding var lng: Double?
    var markerTitle: String = "Ort"
    var placeholder: String = "Adresse oder Ort suchen"
    /// Nach einer Auswahl: die Stadt des Ortes (z. B. um ein leeres Stadt-Feld zu füllen).
    var onCity: (String) -> Void = { _ in }

    @State private var search = GVPlaceSearch()
    @State private var query = ""
    @State private var resolving = false
    @State private var didFill = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Image(systemName: "magnifyingglass").foregroundStyle(GVStyle.muted)
                TextField(placeholder, text: $query)
                    .textContentType(.fullStreetAddress)
                    .onChange(of: query) { _, value in
                        guard value != address else { return }
                        address = value
                        lat = nil
                        lng = nil
                        search.update(query: value)
                    }
                if resolving { ProgressView() }
            }
            .gvField()

            if !search.suggestions.isEmpty {
                VStack(spacing: 0) {
                    ForEach(Array(search.suggestions.enumerated()), id: \.offset) { index, suggestion in
                        Button {
                            Task { await choose(suggestion) }
                        } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(suggestion.title)
                                    .font(GVStyle.font(15, .semibold))
                                    .foregroundStyle(GVStyle.text)
                                if !suggestion.subtitle.isEmpty {
                                    Text(suggestion.subtitle)
                                        .font(GVStyle.font(13))
                                        .foregroundStyle(GVStyle.muted)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.vertical, 10)
                            .padding(.horizontal, 12)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        if index < search.suggestions.count - 1 {
                            Divider().overlay(GVStyle.hairline)
                        }
                    }
                }
                .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }

            if let lat, let lng {
                let point = CLLocationCoordinate2D(latitude: lat, longitude: lng)
                Map(initialPosition: .region(MKCoordinateRegion(center: point, latitudinalMeters: 700, longitudinalMeters: 700)),
                    interactionModes: []) {
                    Marker(markerTitle, coordinate: point)
                        .tint(GVStyle.mintDeep)
                }
                .id("\(lat),\(lng)")
                .frame(height: 160)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                .accessibilityHidden(true)
            }
        }
        .onAppear {
            guard !didFill else { return }
            didFill = true
            query = address
        }
        .onChange(of: address) { _, value in
            // Von außen gesetzt (z. B. Formular vorbefüllt): Feld nachziehen, ohne neu zu suchen.
            if value != query { query = value }
        }
    }

    private func choose(_ suggestion: MKLocalSearchCompletion) async {
        resolving = true
        defer { resolving = false }
        search.clear()
        guard let result = await search.resolve(suggestion) else {
            let text = suggestion.subtitle.isEmpty ? suggestion.title : "\(suggestion.title), \(suggestion.subtitle)"
            address = text
            query = text
            return
        }
        address = result.address
        query = result.address
        lat = result.coordinate.latitude
        lng = result.coordinate.longitude
        if let city = result.city, !city.isEmpty { onCity(city) }
    }
}
