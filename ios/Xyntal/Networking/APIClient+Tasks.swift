import Foundation

/// Aufgaben, Projekte und Arbeitsbereiche. Antworten haben wie überall die Form { data, error }.
extension APIClient {
    /// GET /workspaces: Arbeitsbereiche, in denen man Mitglied ist.
    func taskWorkspaces(token: String) async throws -> [TaskWorkspace] {
        try await send("workspaces", token: token, as: TaskWorkspacesReply.self).workspaces.elements
    }

    /// GET /workspaces/:id/projects. Archivierte Projekte fehlen im Ergebnis.
    func taskProjects(workspaceId: String, token: String) async throws -> [TaskProject] {
        let id = try Self.validatedPathId(workspaceId)
        return try await send("workspaces/\(id)/projects", token: token, as: TaskProjectsReply.self)
            .projects.elements.filter { !$0.archived }
    }

    /// GET /projects/:id/tasks
    func projectTasks(projectId: String, token: String) async throws -> [ProjectTask] {
        let id = try Self.validatedPathId(projectId)
        return try await send("projects/\(id)/tasks", token: token, as: TaskListReply.self,
                              maxBytes: APIClient.maxListResponseBytes).tasks.elements
    }

    /// POST /projects/:id/tasks
    func createTask(projectId: String, body: TaskCreateBody, token: String) async throws -> ProjectTask {
        let id = try Self.validatedPathId(projectId)
        return try await send("projects/\(id)/tasks", method: "POST", token: token, body: body,
                              as: TaskReply.self, mapFailure: Self.taskWriteFailure).task
    }

    /// PATCH /tasks/:id. Mit clientChangedAt behält der Server ein Feld nur, wenn keine neuere Änderung angekommen ist.
    func updateTask(id: String, body: TaskPatchBody, token: String) async throws -> ProjectTask {
        let taskId = try Self.validatedPathId(id)
        return try await send("tasks/\(taskId)", method: "PATCH", token: token, body: body,
                              as: TaskReply.self, mapFailure: Self.taskWriteFailure).task
    }

    /// PATCH /subtasks/:id
    func setSubtaskDone(id: String, done: Bool, token: String) async throws {
        let subtaskId = try Self.validatedPathId(id)
        _ = try await send("subtasks/\(subtaskId)", method: "PATCH", token: token, body: SubtaskPatchBody(done: done),
                           as: IgnoredValue.self, mapFailure: Self.taskWriteFailure)
    }

    /// Für die Warteschlange: Serverfehler (5xx) und 429 gelten als vorübergehend (.network, erneut versuchen),
    /// andere 4xx als endgültig (.rejected, verwerfen). 401 behandelt failure() wie überall.
    private static func taskWriteFailure(status: Int, code: String, message: String) -> AppError? {
        if status == 401 { return nil }
        return status >= 500 || status == 429 ? .network : .rejected
    }
}

/// Körper für POST /projects/:id/tasks. Leere Felder werden nicht gesendet.
struct TaskCreateBody: Codable, Equatable {
    var title: String
    var priority: String?
    var dueDate: String?
    var dueTime: String?
    var labels: [String]?
    var recurrence: TaskRecurrence?
    var subtasks: [String]?
}

/// Körper für PATCH /tasks/:id. Nur gesetzte Felder werden gesendet.
struct TaskPatchBody: Codable, Equatable {
    var title: String?
    var status: String?
    var priority: String?
    var dueDate: String?
    var dueTime: String?
    /// ISO 8601 in UTC mit Millisekunden, gesetzt im Moment der Änderung.
    var clientChangedAt: String?
}

private struct SubtaskPatchBody: Encodable {
    let done: Bool
}

private struct TaskWorkspacesReply: Decodable {
    let workspaces: LossyArray<TaskWorkspace>
}

private struct TaskProjectsReply: Decodable {
    let projects: LossyArray<TaskProject>
}

private struct TaskListReply: Decodable {
    let tasks: LossyArray<ProjectTask>
}

private struct TaskReply: Decodable {
    let task: ProjectTask
}
