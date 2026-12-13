import Foundation
import Network
import Observation
import UIKit
import WidgetKit

/// Offene Aufgaben über alle Projekte, mit lokalem Zwischenspeicher und Warteschlange für Änderungen ohne Netz.
///
/// - Der Zwischenspeicher (tasks-cache.json) liegt im App-Group-Container, damit das Widget ihn lesen kann;
///   ohne App Group in Application Support.
/// - Die Warteschlange (task-queue.json, nur in Application Support) hält Anlegen, Änderungen und abgehakte
///   Unteraufgaben in der Reihenfolge, in der sie passiert sind. Sie wird abgearbeitet, sobald Netz da ist
///   (NWPathMonitor) und wenn die App in den Vordergrund kommt.
/// - Neue Aufgaben bekommen bis zur Antwort des Servers eine Platzhalter-Id "local-UUID".
/// - Änderungen tragen clientChangedAt (Zeitpunkt der Änderung); der Server entscheidet je Feld, wer neuer ist.
@MainActor
@Observable
final class TaskStore {
    static let shared = TaskStore()
    nonisolated static let localIdPrefix = "local-"

    private(set) var tasks: [ProjectTask] = []
    private(set) var projects: [TaskProject] = []
    private(set) var isLoading = false
    private(set) var hasLoaded = false
    private(set) var loadError: String?
    /// Anzahl der noch nicht gesendeten Änderungen.
    var pendingCount: Int { queue.count }

    /// Projekt für neue Aufgaben: zuletzt benutzt, sonst das erste verfügbare.
    var defaultProject: TaskProject? {
        projects.first { $0.id == defaultProjectId } ?? projects.first
    }

    private var defaultProjectId = UserDefaults.standard.string(forKey: TaskStore.defaultProjectKey)

    func setDefaultProject(_ projectId: String) {
        defaultProjectId = projectId
        UserDefaults.standard.set(projectId, forKey: Self.defaultProjectKey)
    }

    /// Wird von XyntalApp gesetzt. Ohne Sitzung (z. B. Kurzbefehl bei geschlossener App) gilt das Token im Schlüsselbund.
    @ObservationIgnored weak var session: SessionStore?

    private var queue: [PendingTaskWrite] = []
    private var isFlushing = false
    private let api = APIClient()
    private let monitor = NWPathMonitor()
    private var userId: String?

    private static let defaultProjectKey = "tasks.defaultProjectId"
    private static let cacheName = "tasks-cache.json"
    private static let queueName = "task-queue.json"

    private init() {
        loadFromDisk()
        monitor.pathUpdateHandler = { path in
            guard path.status == .satisfied else { return }
            Task { @MainActor in await TaskStore.shared.flush() }
        }
        monitor.start(queue: DispatchQueue(label: "de.xyntal.tasks.reachability"))
        _ = NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification,
                                               object: nil, queue: .main) { _ in
            Task { @MainActor in await TaskStore.shared.flush() }
        }
    }

    // MARK: - Laden

    /// Lädt alle offenen Aufgaben, die einem selbst gehören oder niemandem zugewiesen sind. Sendet vorher die Warteschlange.
    func refresh() async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false; hasLoaded = true }
        await flush()
        let api = self.api
        do {
            if userId == nil {
                userId = try await withToken { try await api.me(token: $0).id }
            }
            let (loadedProjects, loadedTasks) = try await withToken { token in
                var projects: [TaskProject] = []
                for workspace in try await api.taskWorkspaces(token: token) {
                    projects += try await api.taskProjects(workspaceId: workspace.id, token: token)
                }
                let tasks = try await withThrowingTaskGroup(of: [ProjectTask].self) { group in
                    for project in projects {
                        group.addTask { try await api.projectTasks(projectId: project.id, token: token) }
                    }
                    return try await group.reduce(into: [ProjectTask]()) { $0 += $1 }
                }
                return (projects, tasks)
            }
            let me = userId ?? ""
            let open = loadedTasks.filter { !$0.isDone && ($0.assignedTo.isEmpty || $0.assignedTo == me) }
            // Was noch in der Warteschlange steht, bleibt lokal sichtbar, bis der Server es kennt.
            let pendingIds = Set(queue.map(\.taskId))
            let kept = tasks.filter { pendingIds.contains($0.id) }
            tasks = open.filter { !pendingIds.contains($0.id) } + kept.filter { !$0.isDone }
            projects = loadedProjects
            loadError = nil
            saveCache()
        } catch is CancellationError {
            return
        } catch {
            loadError = AppError.displayText(for: error)
        }
    }

    // MARK: - Ändern (optimistisch)

    /// Legt eine Aufgabe an. Ohne Netz bleibt sie mit Platzhalter-Id in der Warteschlange.
    @discardableResult
    func create(_ body: TaskCreateBody, in projectId: String) -> ProjectTask {
        let localId = Self.localIdPrefix + UUID().uuidString
        let subtasks = (body.subtasks ?? []).enumerated().map { index, title in
            TaskSubtask(id: Self.localIdPrefix + UUID().uuidString, title: title, position: index)
        }
        let task = ProjectTask(id: localId, projectId: projectId, title: body.title,
                               priority: body.priority ?? "Medium", dueDate: body.dueDate ?? "",
                               dueTime: body.dueTime ?? "", labels: body.labels ?? [],
                               recurrence: body.recurrence, subtasks: subtasks)
        tasks.append(task)
        setDefaultProject(projectId)
        enqueue(.create(localId: localId, projectId: projectId, body: body))
        return task
    }

    /// Hakt eine Aufgabe ab (Status "Done"). Wiederholt sie sich, legt der Server die nächste an; sie kommt beim Neuladen.
    func complete(_ task: ProjectTask) {
        update(task.id, TaskPatchBody(status: ProjectTask.statusDone)) { $0.status = ProjectTask.statusDone }
    }

    func update(_ taskId: String, _ patch: TaskPatchBody, apply: (inout ProjectTask) -> Void) {
        guard let index = tasks.firstIndex(where: { $0.id == taskId }) else { return }
        apply(&tasks[index])
        var stamped = patch
        stamped.clientChangedAt = Self.timestamp()
        enqueue(.patch(taskId: taskId, body: stamped))
    }

    /// Unteraufgabe abhaken. Unteraufgaben noch nicht angelegter Aufgaben haben keine Server-Id und bleiben gesperrt.
    func toggleSubtask(_ subtaskId: String, in taskId: String) {
        guard !subtaskId.hasPrefix(Self.localIdPrefix),
              let taskIndex = tasks.firstIndex(where: { $0.id == taskId }),
              let subIndex = tasks[taskIndex].subtasks.firstIndex(where: { $0.id == subtaskId }) else { return }
        tasks[taskIndex].subtasks[subIndex].done.toggle()
        tasks[taskIndex].recountSubtasks()
        enqueue(.subtask(taskId: taskId, subtaskId: subtaskId, done: tasks[taskIndex].subtasks[subIndex].done))
    }

    private func enqueue(_ write: PendingTaskWrite) {
        queue.append(write)
        saveQueue()
        saveCache()
        Task { await flush() }
    }

    // MARK: - Warteschlange abarbeiten

    /// Sendet die Warteschlange der Reihe nach. Bei Netzfehlern bleibt der Rest liegen; endgültig abgelehnte
    /// Einträge werden verworfen (sonst blockierten sie alles Weitere).
    func flush() async {
        guard !isFlushing, !queue.isEmpty else { return }
        isFlushing = true
        defer { isFlushing = false }
        var changed = false
        while let write = queue.first {
            do {
                try await send(write)
                // clear() kann während des Sendens gelaufen sein.
                guard !queue.isEmpty else { return }
                queue.removeFirst()
            } catch AppError.rejected {
                dropRejected(write)
            } catch {
                // Kein Netz, Server nicht erreichbar oder Anmeldung abgelaufen: später erneut.
                break
            }
            changed = true
            saveQueue()
        }
        guard changed else { return }
        saveCache()
        if queue.isEmpty { Task { await refresh() } }
    }

    private func send(_ write: PendingTaskWrite) async throws {
        let api = self.api
        switch write {
        case let .create(localId, projectId, body):
            let created = try await withToken { try await api.createTask(projectId: projectId, body: body, token: $0) }
            replaceLocalId(localId, with: created)
        case let .patch(taskId, body):
            guard !taskId.hasPrefix(Self.localIdPrefix) else { throw AppError.rejected }
            let updated = try await withToken { try await api.updateTask(id: taskId, body: body, token: $0) }
            if !queue.dropFirst().contains(where: { $0.taskId == taskId }) {
                replaceTask(updated)
            }
        case let .subtask(_, subtaskId, done):
            try await withToken { try await api.setSubtaskDone(id: subtaskId, done: done, token: $0) }
        }
    }

    /// Platzhalter-Id durch die Server-Id ersetzen, in der Warteschlange und in der Liste.
    private func replaceLocalId(_ localId: String, with created: ProjectTask) {
        queue = queue.map { $0.replacingTaskId(localId, with: created.id) }
        guard let index = tasks.firstIndex(where: { $0.id == localId }) else { return }
        if queue.dropFirst().contains(where: { $0.taskId == created.id }) {
            // Spätere lokale Änderungen bleiben sichtbar; sie gehen gleich hinterher.
            tasks[index].id = created.id
            tasks[index].subtasks = created.subtasks
            tasks[index].recountSubtasks()
        } else {
            tasks[index] = created
        }
    }

    private func replaceTask(_ task: ProjectTask) {
        guard let index = tasks.firstIndex(where: { $0.id == task.id }) else { return }
        if task.isDone {
            tasks.remove(at: index)
        } else {
            tasks[index] = task
        }
    }

    /// Endgültig abgelehnt: Eintrag verwerfen. Ein abgelehntes Anlegen nimmt die Aufgabe und alles, was an ihr hängt, mit.
    private func dropRejected(_ write: PendingTaskWrite) {
        if !queue.isEmpty { queue.removeFirst() }
        if case let .create(localId, _, _) = write {
            queue.removeAll { $0.taskId == localId }
            tasks.removeAll { $0.id == localId }
        }
    }

    // MARK: - Abmelden

    /// Aufgaben gehören zur Anmeldung: beim Sitzungsende Liste, Zwischenspeicher und Warteschlange löschen.
    func clear() {
        tasks = []
        projects = []
        queue = []
        userId = nil
        hasLoaded = false
        loadError = nil
        defaultProjectId = nil
        UserDefaults.standard.removeObject(forKey: Self.defaultProjectKey)
        for url in [Self.cacheURL, Self.queueURL].compactMap({ $0 }) {
            try? FileManager.default.removeItem(at: url)
        }
        WidgetCenter.shared.reloadAllTimelines()
    }

    // MARK: - Token

    private func withToken<T>(_ operation: @escaping (String) async throws -> T) async throws -> T {
        if let session, session.state == .signedIn {
            return try await session.withAccess(operation)
        }
        guard let data = KeychainStore.load(), !data.isEmpty else { throw AppError.unauthorized }
        return try await operation(String(decoding: data, as: UTF8.self))
    }

    // MARK: - Dateien

    private static let timestampFormatter: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        formatter.timeZone = TimeZone(identifier: "UTC")
        return formatter
    }()
    private static let encoder = JSONEncoder()

    private static func timestamp() -> String {
        timestampFormatter.string(from: Date())
    }

    private static var appSupportURL: URL? {
        try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                     appropriateFor: nil, create: true)
    }

    /// Im App-Group-Container, wenn die App Group eingerichtet ist (sonst liefert containerURL nil).
    static var cacheURL: URL? {
        let shared = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: AppConfig.appGroupIdentifier)
        return (shared ?? appSupportURL)?.appending(path: cacheName)
    }

    private static var queueURL: URL? { appSupportURL?.appending(path: queueName) }

    /// Einmal beim Start, synchron: zwei kleine JSON-Dateien, damit die Liste sofort ohne Netz dasteht.
    private func loadFromDisk() {
        let decoder = JSONDecoder()
        if let url = Self.cacheURL, let data = try? Data(contentsOf: url),
           let cache = try? decoder.decode(TaskCacheFile.self, from: data) {
            tasks = cache.tasks
            projects = cache.projects
        }
        if let url = Self.queueURL, let data = try? Data(contentsOf: url),
           let saved = try? decoder.decode([PendingTaskWrite].self, from: data) {
            queue = saved
        }
    }

    private func saveCache() {
        guard let url = Self.cacheURL else { return }
        let cache = TaskCacheFile(savedAt: Self.timestamp(), tasks: tasks, projects: projects)
        if let data = try? Self.encoder.encode(cache) {
            try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
        WidgetCenter.shared.reloadAllTimelines()
    }

    private func saveQueue() {
        guard let url = Self.queueURL, let data = try? Self.encoder.encode(queue) else { return }
        try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}

/// Inhalt von tasks-cache.json. Das Widget liest dieselbe Datei (XyntalWidgets/TaskWidget.swift).
struct TaskCacheFile: Codable {
    let savedAt: String
    let tasks: [ProjectTask]
    let projects: [TaskProject]
}

/// Ein Eintrag der Warteschlange, in der Reihenfolge der Änderungen.
enum PendingTaskWrite: Codable {
    case create(localId: String, projectId: String, body: TaskCreateBody)
    case patch(taskId: String, body: TaskPatchBody)
    case subtask(taskId: String, subtaskId: String, done: Bool)

    var taskId: String {
        switch self {
        case let .create(localId, _, _): return localId
        case let .patch(taskId, _): return taskId
        case let .subtask(taskId, _, _): return taskId
        }
    }

    func replacingTaskId(_ old: String, with new: String) -> PendingTaskWrite {
        switch self {
        case let .patch(taskId, body) where taskId == old: return .patch(taskId: new, body: body)
        case let .subtask(taskId, subtaskId, done) where taskId == old:
            return .subtask(taskId: new, subtaskId: subtaskId, done: done)
        default: return self
        }
    }
}
