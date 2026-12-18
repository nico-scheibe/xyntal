import SwiftUI

/// Was die Unterzeile einer Zeile in der Gesprächsliste zeigt.
/// `.standard` (Xyntal): Beschreibung, „Gruppe“, „Online“ oder „Direktnachricht“.
/// `.lastMessage` (GoVital): Vorschau der letzten Nachricht, Tipp-Hinweis und Fettdruck bei Ungelesenem.
enum ConversationPreviewStyle {
    case standard
    case lastMessage
}

private struct ConversationPreviewStyleKey: EnvironmentKey {
    static let defaultValue: ConversationPreviewStyle = .standard
}

extension EnvironmentValues {
    var conversationPreviewStyle: ConversationPreviewStyle {
        get { self[ConversationPreviewStyleKey.self] }
        set { self[ConversationPreviewStyleKey.self] = newValue }
    }
}

/// Eigene Farben für Gesprächsliste und Chat. Jeder Wert `nil` heißt: System wie bisher.
/// Xyntal setzt nichts (`.standard`), GoVital setzt seinen Nachtblau-Grund.
struct ChatAppearance {
    /// Grund hinter Liste und Verlauf (sollte selbst `ignoresSafeArea` setzen).
    var background: AnyView?
    /// Navigationsleiste im Gespräch und Eingabeleiste unten. Die Liste lässt ihre Leiste dann transparent.
    var barColor: Color?
    /// Flächen auf dem Grund: Eingabefeld, Tages-Trenner, Reaktionen, Antwort-Leiste.
    var surfaceColor: Color?
    /// Blasen der Gegenseite.
    var incomingBubbleColor: Color?

    static let standard = ChatAppearance()
}

private struct ChatAppearanceKey: EnvironmentKey {
    static let defaultValue = ChatAppearance.standard
}

extension EnvironmentValues {
    var chatAppearance: ChatAppearance {
        get { self[ChatAppearanceKey.self] }
        set { self[ChatAppearanceKey.self] = newValue }
    }
}

extension View {
    /// Grund hinter Liste/Verlauf aus `chatAppearance`. Ohne eigenen Grund unverändert.
    @ViewBuilder
    func chatScreenBackground(_ appearance: ChatAppearance) -> some View {
        if let background = appearance.background {
            self.background { background }
        } else {
            self
        }
    }

    /// Gesprächsliste: Mit eigener Leistenfarbe bleibt die Navigationsleiste transparent über dem Grund
    /// (der Inhalt läuft unter dem Filter nicht darunter durch). Sonst unverändert.
    @ViewBuilder
    func chatListToolbarBackground(_ appearance: ChatAppearance) -> some View {
        if appearance.barColor != nil {
            self.toolbarBackground(.hidden, for: .navigationBar)
        } else {
            self
        }
    }

    /// Zeilen der Gesprächsliste: Mit eigenem Grund transparent und mit dezenter Trennlinie. Sonst unverändert.
    @ViewBuilder
    func chatListRowStyle(_ appearance: ChatAppearance) -> some View {
        if appearance.background != nil {
            self.listRowBackground(Color.clear)
                .listRowSeparatorTint(Color.white.opacity(0.06))
        } else {
            self
        }
    }

    /// Offenes Gespräch: Navigationsleiste in der eigenen Farbe, immer sichtbar. Sonst unverändert.
    @ViewBuilder
    func chatToolbarBackground(_ appearance: ChatAppearance) -> some View {
        if let color = appearance.barColor {
            self.toolbarBackground(color, for: .navigationBar)
                .toolbarBackground(.visible, for: .navigationBar)
        } else {
            self
        }
    }

    /// Hintergrund einer Leiste unten (Eingabe, Aufnahme): eigene Farbe oder wie bisher `.bar`.
    @ViewBuilder
    func chatBarBackground(_ appearance: ChatAppearance) -> some View {
        if let color = appearance.barColor {
            self.background(color)
        } else {
            self.background(.bar)
        }
    }
}

/// Liste aller Gespräche mit Filter, Ungelesen-Zählern und Einstieg in neue Gespräche.
struct ConversationsListView: View {
    @Environment(ConversationsStore.self) private var store
    @Environment(PushManager.self) private var push
    @Environment(\.chatAppearance) private var appearance

    private enum Filter: String, CaseIterable, Identifiable {
        case all = "Alle"
        case unread = "Ungelesen"
        case groups = "Gruppen"
        case requests = "Anfragen"

        var id: String { rawValue }
    }

    @State private var filter: Filter = .all
    @State private var path: [Conversation] = []
    @State private var showNewConversation = false
    /// true, während ein Gespräch aus einer Push-Benachrichtigung aufgelöst wird (ggf. mit Neuladen der Liste).
    @State private var isOpeningPendingConversation = false

    /// Archivierte Gespräche bleiben immer ausgeblendet. Anfragen erscheinen nur unter „Anfragen“,
    /// nie in „Alle“, „Ungelesen“ oder „Gruppen“.
    private var visibleConversations: [Conversation] {
        let active = store.conversations.filter { !$0.isArchived }
        let inbox = active.filter { !$0.isMessageRequest }
        switch filter {
        case .all:
            return inbox
        case .unread:
            return inbox.filter { $0.unreadCount > 0 }
        case .groups:
            return inbox.filter { $0.isGroup }
        case .requests:
            return active.filter { $0.isMessageRequest }
        }
    }

    var body: some View {
        NavigationStack(path: $path) {
            VStack(spacing: 0) {
                Picker("Filter", selection: $filter) {
                    ForEach(Filter.allCases) { option in
                        Text(option.rawValue).tag(option)
                    }
                }
                .pickerStyle(.segmented)
                .padding(.horizontal)
                .padding(.vertical, 8)

                content
            }
            .chatScreenBackground(appearance)
            .chatListToolbarBackground(appearance)
            .reservesBottomBar()
            .safeAreaInset(edge: .top) {
                if let loadError = store.loadError, !store.conversations.isEmpty {
                    ReloadErrorBanner(message: loadError) { Task { await store.load() } }
                }
            }
            .navigationTitle("Nachrichten")
            .navigationDestination(for: Conversation.self) { conversation in
                ChatView(conversation: conversation)
            }
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        showNewConversation = true
                    } label: {
                        Image(systemName: "square.and.pencil")
                    }
                    .accessibilityLabel("Neues Gespräch")
                }
            }
            .sheet(isPresented: $showNewConversation) {
                NewConversationView { conversation in
                    store.upsert(conversation)
                    path.append(conversation)
                    Task { await store.load() }
                }
            }
            .refreshable { await store.load() }
            .task {
                if !store.hasLoaded { await store.load() }
            }
            .onChange(of: push.pendingConversationId, initial: true) { _, _ in
                Task { await openPendingConversation() }
            }
            .onChange(of: store.hasLoaded) { _, _ in
                Task { await openPendingConversation() }
            }
        }
    }

    /// Höchstens so viele Durchläufe pro Aufruf, falls während des Neuladens immer wieder neue IDs eintreffen.
    private static let maxPendingAttempts = 3

    /// Deep Link aus einer Push-Benachrichtigung: zum Gespräch navigieren, sobald die Liste geladen ist.
    /// Fehlt das Gespräch in der Liste, wird sie neu geladen. Trifft währenddessen eine neue ID ein, wird diese
    /// im nächsten Durchlauf verarbeitet (höchstens 3 Durchläufe). Danach ist der Wunsch in jedem Fall erledigt.
    /// Folgepunkt: Der Wechsel auf den Tab „Nachrichten“ liegt in RootView und ist hier nicht enthalten.
    private func openPendingConversation() async {
        guard !isOpeningPendingConversation else { return }
        isOpeningPendingConversation = true
        defer { isOpeningPendingConversation = false }

        var attempts = 0
        while attempts < Self.maxPendingAttempts, let id = push.pendingConversationId, store.hasLoaded {
            attempts += 1
            if let conversation = store.conversation(withId: id) {
                push.pendingConversationId = nil
                show(conversation)
                return
            }
            await store.load()
            // Inzwischen ein anderes Gespräch gewünscht? Dann mit der neuen ID weiter.
            guard push.pendingConversationId == id else { continue }
            push.pendingConversationId = nil
            if let conversation = store.conversation(withId: id) {
                show(conversation)
            }
            return
        }
        // Nach dem letzten Durchlauf bleibt keine ID liegen, die später unerwartet ein Gespräch öffnen könnte.
        if attempts >= Self.maxPendingAttempts {
            push.pendingConversationId = nil
        }
    }

    private func show(_ conversation: Conversation) {
        showNewConversation = false
        // Den Pfad ersetzen, damit sich keine Chats stapeln.
        if path.last?.id != conversation.id {
            path = [conversation]
        }
    }

    @ViewBuilder
    private var content: some View {
        if store.conversations.isEmpty && !store.hasLoaded {
            Spacer()
            ProgressView()
            Spacer()
        } else if store.conversations.isEmpty, let loadError = store.loadError {
            ContentUnavailableView {
                Label("Nachrichten nicht geladen", systemImage: "wifi.exclamationmark")
            } description: {
                Text(loadError)
            } actions: {
                Button("Erneut versuchen") { Task { await store.load() } }
            }
        } else if visibleConversations.isEmpty {
            emptyState
        } else {
            List(visibleConversations) { conversation in
                NavigationLink(value: conversation) {
                    ConversationRow(conversation: conversation,
                                    title: store.title(for: conversation),
                                    avatar: store.avatar(for: conversation),
                                    isOnline: store.isPartnerOnline(conversation),
                                    typingNames: store.typingNames(in: conversation.id),
                                    currentUserId: store.currentUserId)
                }
                .chatListRowStyle(appearance)
            }
            .listStyle(.plain)
            // Mit eigenem Grund scheint er durch die Liste. Sonst wie bisher (.automatic ist der Standard).
            .scrollContentBackground(appearance.background == nil ? .automatic : .hidden)
        }
    }

    @ViewBuilder
    private var emptyState: some View {
        switch filter {
        case .all:
            ContentUnavailableView {
                Label("Noch keine Nachrichten", systemImage: "bubble.left.and.bubble.right")
            } description: {
                Text("Starte ein Gespräch über das Stift-Symbol oben rechts oder über ein Mitgliederprofil.")
            }
        case .unread:
            ContentUnavailableView("Alles gelesen", systemImage: "checkmark.circle")
        case .groups:
            ContentUnavailableView {
                Label("Noch keine Gruppen", systemImage: "person.3")
            } description: {
                Text("Wähle beim neuen Gespräch mehrere Personen aus, um eine Gruppe zu starten.")
            }
        case .requests:
            ContentUnavailableView {
                Label("Keine Anfragen", systemImage: "tray")
            } description: {
                Text("Hier landen erste Nachrichten von Leuten, die du noch nicht kennst.")
            }
        }
    }
}

private struct ConversationRow: View {
    let conversation: Conversation
    let title: String
    let avatar: String?
    let isOnline: Bool
    let typingNames: [String]
    let currentUserId: String?

    @Environment(\.conversationPreviewStyle) private var previewStyle
    @Environment(\.chatAppearance) private var appearance

    /// Ring um den Online-Punkt in der Farbe des Grunds.
    private var onlineRingColor: Color { appearance.barColor ?? Color(.systemBackground) }

    /// Ungelesenes hervorheben, nur in der Vorschau-Darstellung.
    private var emphasizesUnread: Bool {
        previewStyle == .lastMessage && conversation.unreadCount > 0
    }

    var body: some View {
        HStack(spacing: 12) {
            // Gruppen ohne Bild zeigen ihr Emoji, sonst die Initialen des Titels.
            AvatarView(name: title, avatar: avatar, size: 48, emoji: conversation.isGroup ? conversation.emoji : nil)
                .overlay(alignment: .bottomTrailing) {
                    if isOnline {
                        Circle()
                            .fill(.green)
                            .frame(width: 12, height: 12)
                            .overlay(Circle().stroke(onlineRingColor, lineWidth: 2))
                    }
                }

            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline) {
                    Text(title)
                        .font(.headline)
                        .fontWeight(emphasizesUnread ? .bold : nil)
                        .lineLimit(1)
                    Spacer(minLength: 8)
                    if let date = conversation.updatedDate {
                        Text(Self.timeLabel(for: date))
                            .font(.caption)
                            .foregroundStyle(Theme.muted)
                    }
                }
                HStack {
                    Text(subtitle)
                        .font(.subheadline)
                        .fontWeight(emphasizesUnread ? .semibold : nil)
                        .foregroundStyle(emphasizesUnread ? AnyShapeStyle(.primary) : AnyShapeStyle(Theme.muted))
                        .lineLimit(1)
                    Spacer(minLength: 8)
                    if conversation.unreadCount > 0 {
                        Text("\(conversation.unreadCount)")
                            .font(.caption.bold())
                            .foregroundStyle(Theme.ink)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(Theme.accent, in: Capsule())
                            .accessibilityLabel("\(conversation.unreadCount) ungelesen")
                    }
                }
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(accessibilityText)
    }

    private var subtitle: String {
        previewStyle == .lastMessage ? lastMessageSubtitle : standardSubtitle
    }

    /// Vorschau der letzten Nachricht mit „Du:“ bzw. Vorname in Gruppen (sofern der Server den Absender liefert).
    /// Ohne Vorschau wie bisher.
    private var lastMessageSubtitle: String {
        if !typingNames.isEmpty {
            if conversation.isDirect { return "schreibt …" }
            return typingNames.count == 1 ? "\(typingNames[0]) schreibt …" : "Mehrere schreiben …"
        }
        // Anfragen von Fremden zeigen keinen Text, bevor man sie öffnet (Schutz u. a. für junge Mitglieder).
        if conversation.isMessageRequest { return "Anfrage" }
        let preview = conversation.lastMessagePreview(currentUserId: currentUserId)
        return preview ?? standardSubtitle
    }

    private var standardSubtitle: String {
        if conversation.isGroup {
            if let description = conversation.description.nonEmptyText { return description }
            return "Gruppe"
        }
        if conversation.isMessageRequest { return "Anfrage" }
        return isOnline ? "Online" : "Direktnachricht"
    }

    private var accessibilityText: String {
        var parts = [title, subtitle]
        if conversation.unreadCount > 0 { parts.append("\(conversation.unreadCount) ungelesen") }
        return parts.joined(separator: ", ")
    }

    /// Heute: Uhrzeit. Innerhalb einer Woche: Wochentag. Sonst Datum.
    static func timeLabel(for date: Date, now: Date = Date(), calendar: Calendar = .current) -> String {
        if calendar.isDate(date, inSameDayAs: now) {
            return date.formatted(date: .omitted, time: .shortened)
        }
        if let weekAgo = calendar.date(byAdding: .day, value: -6, to: calendar.startOfDay(for: now)), date >= weekAgo {
            return date.formatted(.dateTime.weekday(.abbreviated))
        }
        return date.formatted(date: .numeric, time: .omitted)
    }
}
