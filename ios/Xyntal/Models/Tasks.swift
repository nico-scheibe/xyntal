import Foundation

// Aufgaben aus den Projekten des Servers (GET /projects/:id/tasks).
// Der Typ heißt ProjectTask, damit er nicht mit Swifts Task kollidiert.
// Alle neueren Felder sind optional: Fehlt eines, gilt der Standardwert.

/// Wiederholung einer Aufgabe. Gleiche Form wie auf dem Server (tasks/quickAdd.mjs, normalizeRecurrence).
struct TaskRecurrence: Codable, Equatable {
    /// daily, weekdays, weekly, monthly oder yearly
    var freq: String
    var interval: Int
    /// "due" (ab Fälligkeit) oder "completed" (ab Erledigung)
    var from: String
    /// Wochentage 1...7 (Montag = 1), nur bei weekly
    var days: [Int]?
    var monthDay: Int?

    private enum CodingKeys: String, CodingKey {
        case freq, interval, from, days, monthDay
    }

    init(freq: String, interval: Int = 1, from: String = "due", days: [Int]? = nil, monthDay: Int? = nil) {
        self.freq = freq
        self.interval = interval
        self.from = from
        self.days = days
        self.monthDay = monthDay
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        freq = try container.decode(String.self, forKey: .freq)
        interval = max(1, container.lenient(Int.self, .interval) ?? 1)
        from = container.lenient(String.self, .from) ?? "due"
        days = container.lenient([Int].self, .days)
        monthDay = container.lenient(Int.self, .monthDay)
    }
}

struct TaskSubtask: Codable, Identifiable, Equatable {
    var id: String
    var title: String
    var done: Bool
    var position: Int

    private enum CodingKeys: String, CodingKey {
        case id, title, done, position
    }

    init(id: String, title: String, done: Bool = false, position: Int = 0) {
        self.id = id
        self.title = title
        self.done = done
        self.position = position
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        title = container.lenient(String.self, .title) ?? ""
        done = container.lenient(Bool.self, .done) ?? false
        position = container.lenient(Int.self, .position) ?? 0
    }
}

struct TaskReminder: Codable, Identifiable, Equatable {
    var id: String
    var offsetMinutes: Int?
    var at: String
    var fireAt: String
    var fired: Bool

    private enum CodingKeys: String, CodingKey {
        case id, offsetMinutes, at, fireAt, fired
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        offsetMinutes = container.lenient(Int.self, .offsetMinutes)
        at = container.lenient(String.self, .at) ?? ""
        fireAt = container.lenient(String.self, .fireAt) ?? ""
        fired = container.lenient(Bool.self, .fired) ?? false
    }
}

struct ProjectTask: Codable, Identifiable, Equatable {
    static let statusDone = "Done"

    var id: String
    var projectId: String
    var title: String
    var description: String
    /// "Todo", "In Progress", "In Review" oder "Done"
    var status: String
    /// "Low", "Medium" oder "High"
    var priority: String
    var assignedTo: String
    var assigneeName: String
    /// "yyyy-MM-dd" oder leer
    var dueDate: String
    /// "HH:mm" oder leer
    var dueTime: String
    var labels: [String]
    var position: Int
    var recurrence: TaskRecurrence?
    var subtasks: [TaskSubtask]
    var reminders: [TaskReminder]
    var subtaskCount: Int
    var subtaskDone: Int
    var commentCount: Int
    var attachmentCount: Int

    private enum CodingKeys: String, CodingKey {
        case id, projectId, title, description, status, priority, assignedTo, assigneeName, dueDate, dueTime
        case labels, position, recurrence, subtasks, reminders, subtaskCount, subtaskDone, commentCount, attachmentCount
    }

    init(id: String, projectId: String, title: String, status: String = "Todo", priority: String = "Medium",
         dueDate: String = "", dueTime: String = "", labels: [String] = [], recurrence: TaskRecurrence? = nil,
         subtasks: [TaskSubtask] = []) {
        self.id = id
        self.projectId = projectId
        self.title = title
        self.description = ""
        self.status = status
        self.priority = priority
        self.assignedTo = ""
        self.assigneeName = ""
        self.dueDate = dueDate
        self.dueTime = dueTime
        self.labels = labels
        self.position = 0
        self.recurrence = recurrence
        self.subtasks = subtasks
        self.reminders = []
        self.subtaskCount = subtasks.count
        self.subtaskDone = subtasks.filter(\.done).count
        self.commentCount = 0
        self.attachmentCount = 0
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        projectId = container.lenient(String.self, .projectId) ?? ""
        title = container.lenient(String.self, .title) ?? ""
        description = container.lenient(String.self, .description) ?? ""
        status = container.lenient(String.self, .status) ?? "Todo"
        priority = container.lenient(String.self, .priority) ?? "Medium"
        assignedTo = container.lenient(String.self, .assignedTo) ?? ""
        assigneeName = container.lenient(String.self, .assigneeName) ?? ""
        dueDate = container.lenient(String.self, .dueDate) ?? ""
        dueTime = container.lenient(String.self, .dueTime) ?? ""
        labels = container.lenient([String].self, .labels) ?? []
        position = container.lenient(Int.self, .position) ?? 0
        recurrence = container.lenient(TaskRecurrence.self, .recurrence)
        subtasks = (container.lenient(LossyArray<TaskSubtask>.self, .subtasks)?.elements ?? [])
            .sorted { $0.position < $1.position }
        reminders = container.lenient(LossyArray<TaskReminder>.self, .reminders)?.elements ?? []
        subtaskCount = container.lenient(Int.self, .subtaskCount) ?? subtasks.count
        subtaskDone = container.lenient(Int.self, .subtaskDone) ?? subtasks.filter(\.done).count
        commentCount = container.lenient(Int.self, .commentCount) ?? 0
        attachmentCount = container.lenient(Int.self, .attachmentCount) ?? 0
    }

    var isDone: Bool { status == Self.statusDone }

    /// Fälliger Kalendertag in der lokalen Zeitzone, nil ohne Datum.
    var dueDay: Date? { TaskDay.date(from: dueDate) }

    /// Zählt neu nach, nachdem Unteraufgaben lokal geändert wurden.
    mutating func recountSubtasks() {
        subtaskCount = subtasks.count
        subtaskDone = subtasks.filter(\.done).count
    }
}

struct TaskWorkspace: Decodable {
    let id: String
    let name: String
}

struct TaskProject: Codable, Identifiable, Equatable {
    let id: String
    let workspaceId: String
    let name: String
    let archived: Bool

    private enum CodingKeys: String, CodingKey {
        case id, workspaceId, name, archived
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        workspaceId = container.lenient(String.self, .workspaceId) ?? ""
        name = container.lenient(String.self, .name) ?? ""
        archived = container.lenient(Bool.self, .archived) ?? false
    }
}

/// Kalendertage im Format "yyyy-MM-dd", immer in der lokalen Zeitzone (wie quickAdd.mjs).
enum TaskDay {
    private static let formatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    static func date(from day: String) -> Date? {
        day.isEmpty ? nil : formatter.date(from: day)
    }

    static func string(from date: Date) -> String {
        formatter.string(from: date)
    }
}
