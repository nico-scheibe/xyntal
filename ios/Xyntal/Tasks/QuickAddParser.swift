import Foundation
import JavaScriptCore
import SwiftUI

/// Ergebnis von parseQuickAdd (Resources/quickAdd.js, Kopie von server/src/tasks/quickAdd.mjs ohne `export`).
struct QuickAddResult: Decodable, Equatable {
    struct Token: Decodable, Equatable {
        /// UTF-16-Offsets wie in JavaScript
        let start: Int
        let end: Int
        /// date, time, label, priority, recurrence, assignee …
        let kind: String
    }

    var title: String
    var dueDate: String
    var dueTime: String
    /// "High", "Medium", "Low" oder leer
    var priority: String
    var labels: [String]
    var recurrence: TaskRecurrence?
    var tokens: [Token]

    /// Körper für das Anlegen. Leere Felder bleiben weg.
    var createBody: TaskCreateBody {
        TaskCreateBody(title: title,
                       priority: priority.isEmpty ? nil : priority,
                       dueDate: dueDate.isEmpty ? nil : dueDate,
                       dueTime: dueTime.isEmpty ? nil : dueTime,
                       labels: labels.isEmpty ? nil : labels,
                       recurrence: recurrence)
    }
}

/// Erkennt Datum, Uhrzeit, Wiederholung, Labels und Priorität in Alltagssprache (Deutsch und Englisch).
/// Läuft in JavaScriptCore mit demselben Parser wie Server und Desktop-App.
@MainActor
final class QuickAddParser {
    static let shared = QuickAddParser()

    private let context: JSContext?
    private let function: JSValue?
    private let decoder = JSONDecoder()

    private init() {
        // Einmalig beim ersten Gebrauch: kleine Datei aus dem Bundle.
        let jsContext: JSContext? = JSContext()
        guard let url = Bundle.main.url(forResource: "quickAdd", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8),
              let context = jsContext else {
            assertionFailure("QuickAddParser: quickAdd.js fehlt im Bundle.")
            self.context = nil
            self.function = nil
            return
        }
        context.evaluateScript(source)
        // JSON als Brücke: einfacher und robuster als JSValue-Objekte einzeln auszulesen.
        context.evaluateScript("function __quickAddJSON(text) { return JSON.stringify(parseQuickAdd(text, { now: new Date() })); }")
        self.context = context
        self.function = context.objectForKeyedSubscript("__quickAddJSON")
    }

    /// nil, wenn der Parser nicht verfügbar ist. Dann gilt der ganze Text als Titel.
    func parse(_ text: String) -> QuickAddResult? {
        guard let context, let function else { return nil }
        context.exception = nil
        guard let value = function.call(withArguments: [text]), context.exception == nil, value.isString,
              let data = value.toString()?.data(using: .utf8) else { return nil }
        return try? decoder.decode(QuickAddResult.self, from: data)
    }

    /// Text mit hinterlegten Markierungen für die erkannten Teile. Offsets sind UTF-16 (JavaScript).
    static func highlighted(_ text: String, tokens: [QuickAddResult.Token], textColor: Color = .clear) -> AttributedString {
        var attributed = AttributedString(text)
        attributed.foregroundColor = textColor
        let utf16 = text.utf16
        for token in tokens {
            guard token.start >= 0, token.start < token.end, token.end <= utf16.count else { continue }
            let lower = String.Index(utf16Offset: token.start, in: text)
            let upper = String.Index(utf16Offset: token.end, in: text)
            guard let range = Range(lower..<upper, in: attributed) else { continue }
            attributed[range].backgroundColor = Theme.accent.opacity(0.28)
        }
        return attributed
    }
}
