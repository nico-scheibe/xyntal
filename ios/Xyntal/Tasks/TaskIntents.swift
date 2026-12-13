import AppIntents

/// Kurzbefehl/Siri: Aufgabe in Alltagssprache anlegen („Bericht morgen 9 Uhr #Arbeit“).
/// Landet im zuletzt benutzten Projekt, sonst im ersten. Ohne Netz geht sie in die Warteschlange des TaskStore.
struct AddTaskIntent: AppIntent {
    static var title: LocalizedStringResource = "Aufgabe hinzufügen"
    static var description: IntentDescription? = IntentDescription("Legt eine Aufgabe in Xyntal an. Datum, Uhrzeit, #Labels, !Priorität und Wiederholung werden aus dem Text erkannt.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "Aufgabe", requestValueDialog: "Was möchtest du hinzufügen?")
    var text: String

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let store = TaskStore.shared
        if store.projects.isEmpty {
            await store.refresh()
        }
        guard let project = store.defaultProject else { throw AddTaskIntentError.noProject }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        var body = QuickAddParser.shared.parse(trimmed)?.createBody ?? TaskCreateBody(title: trimmed)
        if body.title.isEmpty { body.title = trimmed }
        guard !body.title.isEmpty else { throw AddTaskIntentError.emptyTitle }
        store.create(body, in: project.id)
        await store.flush()
        return .result(dialog: "„\(body.title)“ wurde zu \(project.name) hinzugefügt.")
    }
}

enum AddTaskIntentError: Error, CustomLocalizedStringResourceConvertible {
    case noProject
    case emptyTitle

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .noProject:
            return "Kein Projekt gefunden. Öffne Xyntal einmal angemeldet mit Netz, damit deine Projekte geladen werden."
        case .emptyTitle:
            return "Die Aufgabe braucht einen Titel."
        }
    }
}

/// Sätze für Siri und die Kurzbefehle-App. Englische Fassungen stehen in AppShortcuts.xcstrings.
struct XyntalShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AddTaskIntent(),
                    phrases: [
                        "Aufgabe in \(.applicationName) hinzufügen",
                        "Neue Aufgabe in \(.applicationName)",
                        "\(.applicationName) Aufgabe hinzufügen"
                    ],
                    shortTitle: "Aufgabe hinzufügen",
                    systemImageName: "checklist")
    }
}
