import SwiftUI
import WidgetKit

// Widget „Heute / Nächste Aufgaben“ (klein und mittel). Liest den Aufgaben-Zwischenspeicher der App
// (tasks-cache.json, geschrieben von TaskStore) aus dem gemeinsamen App-Group-Container. Kein Netz, kein Token.
// Die App lädt das Widget nach jeder Änderung neu (WidgetCenter.reloadAllTimelines).

/// Muss mit AppConfig.appGroupIdentifier der App übereinstimmen.
private let appGroupIdentifier = "group.com.xyntal.app"

/// Nur die Felder, die das Widget braucht. Unbekannte Felder werden ignoriert.
struct WidgetTask: Decodable, Identifiable {
    let id: String
    let title: String
    let status: String
    let dueDate: String
    let dueTime: String
    let hasRecurrence: Bool
    let subtaskCount: Int
    let subtaskDone: Int

    private enum CodingKeys: String, CodingKey {
        case id, title, status, dueDate, dueTime, recurrence, subtaskCount, subtaskDone
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        title = (try? container.decode(String.self, forKey: .title)) ?? ""
        status = (try? container.decode(String.self, forKey: .status)) ?? "Todo"
        dueDate = (try? container.decode(String.self, forKey: .dueDate)) ?? ""
        dueTime = (try? container.decode(String.self, forKey: .dueTime)) ?? ""
        hasRecurrence = container.contains(.recurrence) && !((try? container.decodeNil(forKey: .recurrence)) ?? true)
        subtaskCount = (try? container.decode(Int.self, forKey: .subtaskCount)) ?? 0
        subtaskDone = (try? container.decode(Int.self, forKey: .subtaskDone)) ?? 0
    }
}

private struct WidgetCache: Decodable {
    let tasks: [WidgetTask]
}

struct TaskEntry: TimelineEntry {
    let date: Date
    /// Überfällige und heutige Aufgaben
    let today: [WidgetTask]
    /// Nächste Aufgaben mit späterem Datum
    let upcoming: [WidgetTask]
}

struct TaskProvider: TimelineProvider {
    func placeholder(in context: Context) -> TaskEntry {
        TaskEntry(date: Date(), today: [], upcoming: [])
    }

    func getSnapshot(in context: Context, completion: @escaping (TaskEntry) -> Void) {
        completion(Self.entry(at: Date()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TaskEntry>) -> Void) {
        let now = Date()
        // Nach Mitternacht neu sortieren: aus „Demnächst“ wird „Heute“.
        let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86_400))
        completion(Timeline(entries: [Self.entry(at: now)], policy: .after(midnight)))
    }

    private static func entry(at date: Date) -> TaskEntry {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        let today = formatter.string(from: date)

        let open = loadTasks().filter { $0.status != "Done" && !$0.dueDate.isEmpty }
            .sorted { ($0.dueDate, $0.dueTime.isEmpty ? "99" : $0.dueTime) < ($1.dueDate, $1.dueTime.isEmpty ? "99" : $1.dueTime) }
        return TaskEntry(date: date,
                         today: open.filter { $0.dueDate <= today },
                         upcoming: open.filter { $0.dueDate > today })
    }

    private static func loadTasks() -> [WidgetTask] {
        guard let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupIdentifier)?
                .appending(path: "tasks-cache.json"),
              let data = try? Data(contentsOf: url),
              let cache = try? JSONDecoder().decode(WidgetCache.self, from: data) else { return [] }
        return cache.tasks
    }
}

struct TaskWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TaskEntry

    private var limit: Int { family == .systemSmall ? 3 : 4 }

    private var items: [WidgetTask] {
        Array((entry.today + entry.upcoming).prefix(limit))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(entry.today.isEmpty ? "Nächste Aufgaben" : "Heute")
                    .font(.headline)
                Spacer()
                if !entry.today.isEmpty {
                    Text(verbatim: "\(entry.today.count)")
                        .font(.headline)
                        .foregroundStyle(.secondary)
                }
            }
            if items.isEmpty {
                Spacer()
                Text("Nichts fällig")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Spacer()
            } else {
                ForEach(items) { task in
                    row(task)
                }
                Spacer(minLength: 0)
            }
        }
        .containerBackground(Color(white: 0.05), for: .widget)
    }

    private func row(_ task: WidgetTask) -> some View {
        HStack(spacing: 6) {
            Image(systemName: "circle")
                .font(.caption)
                .foregroundStyle(.secondary)
            Text(task.title)
                .font(.subheadline)
                .lineLimit(1)
            Spacer(minLength: 4)
            if family != .systemSmall {
                if task.hasRecurrence {
                    Image(systemName: "repeat").font(.caption2).foregroundStyle(.secondary)
                }
                if task.subtaskCount > 0 {
                    Text(verbatim: "\(task.subtaskDone)/\(task.subtaskCount)")
                        .font(.caption2).foregroundStyle(.secondary)
                }
            }
            if !task.dueTime.isEmpty {
                Text(verbatim: task.dueTime)
                    .font(.caption2.monospacedDigit())
                    .foregroundStyle(.secondary)
            }
        }
    }
}

struct TaskWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "XyntalTasks", provider: TaskProvider()) { entry in
            TaskWidgetView(entry: entry)
                .environment(\.colorScheme, .dark)
        }
        .configurationDisplayName("Aufgaben")
        .description("Heute fällige und nächste Aufgaben aus Xyntal.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct XyntalWidgetsBundle: WidgetBundle {
    var body: some Widget {
        TaskWidget()
    }
}
