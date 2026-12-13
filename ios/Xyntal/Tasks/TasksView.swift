import SwiftUI

/// Offene Aufgaben aus allen Projekten, gruppiert nach Fälligkeit, mit Schnell-Eingabe unten.
struct TasksView: View {
    private let store = TaskStore.shared
    @State private var expanded: Set<String> = []

    private enum DueGroup: CaseIterable {
        case overdue, today, upcoming, noDate

        var title: LocalizedStringKey {
            switch self {
            case .overdue: return "Überfällig"
            case .today: return "Heute"
            case .upcoming: return "Demnächst"
            case .noDate: return "Ohne Datum"
            }
        }
    }

    private func group(of task: ProjectTask, today: String) -> DueGroup {
        if task.dueDate.isEmpty { return .noDate }
        // "yyyy-MM-dd" lässt sich als Text vergleichen.
        if task.dueDate < today { return .overdue }
        return task.dueDate == today ? .today : .upcoming
    }

    private var sections: [(DueGroup, [ProjectTask])] {
        let today = TaskDay.string(from: Date())
        let grouped = Dictionary(grouping: store.tasks) { group(of: $0, today: today) }
        return DueGroup.allCases.compactMap { key in
            guard let items = grouped[key], !items.isEmpty else { return nil }
            let sorted = items.sorted {
                ($0.dueDate, $0.dueTime.isEmpty ? "99" : $0.dueTime, $0.position)
                    < ($1.dueDate, $1.dueTime.isEmpty ? "99" : $1.dueTime, $1.position)
            }
            return (key, sorted)
        }
    }

    var body: some View {
        NavigationStack {
            content
                .navigationTitle("Aufgaben")
                .toolbar {
                    ToolbarItem(placement: .primaryAction) { projectMenu }
                }
                .safeAreaInset(edge: .top) {
                    if let loadError = store.loadError, !store.tasks.isEmpty {
                        ReloadErrorBanner(message: loadError) { Task { await store.refresh() } }
                    }
                }
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    QuickAddBar(projectId: store.defaultProject?.id)
                }
                .refreshable { await store.refresh() }
                .task { if !store.hasLoaded { await store.refresh() } }
        }
    }

    @ViewBuilder
    private var content: some View {
        if store.tasks.isEmpty && !store.hasLoaded {
            ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if store.tasks.isEmpty, let loadError = store.loadError {
            ContentUnavailableView {
                Label("Aufgaben nicht geladen", systemImage: "wifi.exclamationmark")
            } description: {
                Text(loadError)
            } actions: {
                Button("Erneut versuchen") { Task { await store.refresh() } }
            }
        } else if store.tasks.isEmpty {
            ContentUnavailableView {
                Label("Keine offenen Aufgaben", systemImage: "checkmark.circle")
            } description: {
                Text("Tippe unten eine Aufgabe ein, zum Beispiel „Bericht morgen 9 Uhr #Arbeit“.")
            }
        } else {
            List {
                if store.pendingCount > 0 {
                    Label("Änderungen werden gesendet, sobald du online bist.", systemImage: "icloud.slash")
                        .font(.footnote)
                        .foregroundStyle(Theme.muted)
                }
                ForEach(sections, id: \.0) { section, items in
                    Section(section.title) {
                        ForEach(items) { task in
                            TaskRow(task: task,
                                    isOverdue: section == .overdue,
                                    isExpanded: expanded.contains(task.id),
                                    onToggleExpanded: { toggleExpanded(task.id) })
                        }
                    }
                }
            }
            .listStyle(.plain)
        }
    }

    private var projectMenu: some View {
        Menu {
            ForEach(store.projects) { project in
                Button {
                    store.setDefaultProject(project.id)
                } label: {
                    if project.id == store.defaultProject?.id {
                        Label(project.name, systemImage: "checkmark")
                    } else {
                        Text(project.name)
                    }
                }
            }
        } label: {
            Image(systemName: "folder")
        }
        .disabled(store.projects.isEmpty)
        .accessibilityLabel(Text("Projekt für neue Aufgaben"))
    }

    private func toggleExpanded(_ id: String) {
        if expanded.contains(id) { expanded.remove(id) } else { expanded.insert(id) }
    }
}

private struct TaskRow: View {
    let task: ProjectTask
    let isOverdue: Bool
    let isExpanded: Bool
    let onToggleExpanded: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Button {
                    TaskStore.shared.complete(task)
                } label: {
                    Image(systemName: task.isDone ? "checkmark.circle.fill" : "circle")
                        .font(.title3)
                        .foregroundStyle(task.isDone ? Theme.accent : Theme.muted)
                }
                .buttonStyle(.plain)
                .disabled(task.isDone)
                .accessibilityLabel(Text("Erledigt"))

                VStack(alignment: .leading, spacing: 4) {
                    Text(task.title)
                        .strikethrough(task.isDone)
                        .foregroundStyle(task.isDone ? Theme.muted : .primary)
                    details
                }
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle())
            .onTapGesture { if task.subtaskCount > 0 { onToggleExpanded() } }

            if isExpanded {
                ForEach(task.subtasks) { subtask in
                    Button {
                        TaskStore.shared.toggleSubtask(subtask.id, in: task.id)
                    } label: {
                        Label(subtask.title, systemImage: subtask.done ? "checkmark.square.fill" : "square")
                            .font(.subheadline)
                            .foregroundStyle(subtask.done ? Theme.muted : .primary)
                    }
                    .buttonStyle(.plain)
                    .disabled(subtask.id.hasPrefix(TaskStore.localIdPrefix))
                    .padding(.leading, 36)
                }
            }
        }
        .padding(.vertical, 2)
    }

    @ViewBuilder
    private var details: some View {
        let hasDetails = !task.dueTime.isEmpty || task.recurrence != nil || task.subtaskCount > 0 || !task.labels.isEmpty
        if hasDetails {
            HStack(spacing: 10) {
                if !task.dueTime.isEmpty {
                    Label(task.dueTime, systemImage: "clock")
                        .foregroundStyle(isOverdue ? .red : Theme.muted)
                }
                if task.recurrence != nil {
                    Image(systemName: "repeat")
                        .accessibilityLabel(Text("Wiederholt sich"))
                }
                if task.subtaskCount > 0 {
                    Label("\(task.subtaskDone)/\(task.subtaskCount)", systemImage: "checklist")
                }
                ForEach(task.labels, id: \.self) { label in
                    Text(verbatim: "#\(label)")
                }
            }
            .font(.caption)
            .foregroundStyle(Theme.muted)
            .labelStyle(.titleAndIcon)
            .lineLimit(1)
        }
    }
}

/// Eingabefeld für neue Aufgaben. Erkannte Teile (Datum, Uhrzeit, #Label, !Priorität, Wiederholung) werden
/// beim Tippen hinterlegt: Ein Text mit denselben Zeichen liegt unsichtbar hinter dem Feld und trägt nur die Markierungen.
private struct QuickAddBar: View {
    let projectId: String?

    @State private var text = ""
    @State private var parsed: QuickAddResult?
    @FocusState private var isFocused: Bool

    private var canAdd: Bool {
        projectId != nil && !(parsed?.title ?? text).trimmingCharacters(in: .whitespaces).isEmpty
    }

    var body: some View {
        HStack(spacing: 8) {
            ZStack(alignment: .leading) {
                Text(QuickAddParser.highlighted(text, tokens: parsed?.tokens ?? []))
                    .lineLimit(1)
                    .accessibilityHidden(true)
                TextField("Neue Aufgabe", text: $text)
                    .focused($isFocused)
                    .submitLabel(.done)
                    .onSubmit(add)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 18))

            Button(action: add) {
                Image(systemName: "plus")
                    .font(.body.weight(.bold))
                    .foregroundStyle(canAdd ? Theme.ink : Theme.muted)
                    .frame(width: 36, height: 36)
                    .background(canAdd ? Theme.accent : Color.primary.opacity(0.15), in: Circle())
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!canAdd)
            .accessibilityLabel(Text("Aufgabe hinzufügen"))
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(.bar)
        .onChange(of: text) { _, newValue in
            parsed = newValue.isEmpty ? nil : QuickAddParser.shared.parse(newValue)
        }
    }

    private func add() {
        guard canAdd, let projectId else { return }
        let body = parsed?.createBody ?? TaskCreateBody(title: text.trimmingCharacters(in: .whitespaces))
        TaskStore.shared.create(body, in: projectId)
        text = ""
    }
}
