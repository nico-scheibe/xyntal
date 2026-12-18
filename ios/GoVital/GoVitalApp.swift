import SwiftUI
import UIKit

/// Einstieg der GoVital-App. Teilt Sitzung, Netz und Stores mit Xyntal, zeigt aber nur die GoVital-Community.
@main
struct GoVitalApp: App {
    /// Für APNs-Token und Benachrichtigungen, wie in der Xyntal-App.
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    @State private var session: SessionStore
    @State private var conversations: ConversationsStore
    @State private var outgoing: OutgoingStore
    @State private var calls: CallStore
    @State private var community: GoVitalCommunityStore

    init() {
        AttachmentFiles.removeAllAtLaunch()
        MediaLoader.removeDownloadedFiles()
        GVStyle.applyAppearance()

        let session = SessionStore()
        let conversations = ConversationsStore(session: session)
        let calls = CallStore(session: session)
        conversations.onCallEvent = { [weak calls] event in
            calls?.handleRealtime(event)
        }
        session.onWillSignOut = { [weak calls] in
            await calls?.releaseForSignOut()
        }
        let community = GoVitalCommunityStore(communityId: GoVitalConfig.communityId, brandId: GoVitalConfig.brandId)
        session.onSessionCleared = { [weak calls, weak community] token in
            calls?.sessionEnded(token: token)
            community?.reset()
        }
        _session = State(initialValue: session)
        _conversations = State(initialValue: conversations)
        _outgoing = State(initialValue: OutgoingStore(session: session))
        _calls = State(initialValue: calls)
        _community = State(initialValue: community)
    }

    var body: some Scene {
        WindowGroup {
            GoVitalRootView()
                .environment(session)
                .environment(conversations)
                .environment(outgoing)
                .environment(calls)
                .environment(community)
                .environment(PushManager.shared)
                // Gesprächsliste mit Vorschau der letzten Nachricht statt „Direktnachricht“/„Online“.
                .environment(\.conversationPreviewStyle, .lastMessage)
                // Videos in Chat und Community-Beiträgen auswählen und aufnehmen. Xyntal lässt es aus.
                .environment(\.allowsVideoAttachments, true)
                // Gesprächsliste und Chat auf dem Nachtblau-Grund statt Schwarz mit grauen Leisten.
                .environment(\.chatAppearance, GVStyle.chatAppearance)
                .preferredColorScheme(.dark)
                .tint(GVStyle.mint)
        }
    }
}
