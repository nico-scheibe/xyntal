import SwiftUI

/// Empfänger für Ansichten mit eigener Eingabeleiste am unteren Rand (offenes Gespräch, Schreibzeile im Kanal).
/// Die Ansicht meldet beim Erscheinen und Verschwinden eine eigene Kennung. Xyntal setzt keinen Empfänger,
/// dort ändert sich nichts. GoVital blendet damit seine schwebende Tab-Leiste aus, die sonst die Eingabeleiste verdeckt.
struct BottomComposerReporter {
    let report: (_ id: UUID, _ visible: Bool) -> Void
}

private struct BottomComposerReporterKey: EnvironmentKey {
    static let defaultValue: BottomComposerReporter? = nil
}

extension EnvironmentValues {
    var bottomComposerReporter: BottomComposerReporter? {
        get { self[BottomComposerReporterKey.self] }
        set { self[BottomComposerReporterKey.self] = newValue }
    }
}

extension View {
    /// Meldet dem Empfänger in der Umgebung, solange diese Ansicht sichtbar ist. Ohne Empfänger wirkungslos.
    func reportsBottomComposer() -> some View {
        modifier(BottomComposerReportModifier())
    }
}

private struct BottomComposerReportModifier: ViewModifier {
    @Environment(\.bottomComposerReporter) private var reporter
    @State private var id = UUID()

    func body(content: Content) -> some View {
        content
            .onAppear { reporter?.report(id, true) }
            .onDisappear { reporter?.report(id, false) }
    }
}

/// Höhe einer schwebenden Leiste über dem unteren Rand, die Listen unten freihalten müssen (GoVital-Tab-Leiste).
/// Xyntal setzt nichts, dort bleibt sie 0 und nichts ändert sich.
private struct BottomBarInsetKey: EnvironmentKey {
    static let defaultValue: CGFloat = 0
}

extension EnvironmentValues {
    var bottomBarInset: CGFloat {
        get { self[BottomBarInsetKey.self] }
        set { self[BottomBarInsetKey.self] = newValue }
    }
}

extension View {
    /// Hält unten Platz für eine schwebende Leiste frei. Muss innerhalb des NavigationStack am Inhalt hängen,
    /// weil ein Inset außerhalb nicht bis in dessen ScrollView durchgereicht wird.
    func reservesBottomBar() -> some View {
        modifier(BottomBarInsetModifier())
    }
}

private struct BottomBarInsetModifier: ViewModifier {
    @Environment(\.bottomBarInset) private var inset

    func body(content: Content) -> some View {
        content.safeAreaInset(edge: .bottom, spacing: 0) {
            if inset > 0 {
                Color.clear.frame(height: inset).allowsHitTesting(false)
            }
        }
    }
}
