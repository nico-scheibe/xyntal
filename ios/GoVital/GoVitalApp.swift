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
    /// „Nur auf Einladung“: offener Einladungsablauf, Code-Eingabe, Links govital://j/<code>.
    @State private var invite: GVInviteCenter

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
        let invite = GVInviteCenter()
        session.onSessionCleared = { [weak calls, weak community, weak invite, weak session] token in
            calls?.sessionEnded(token: token)
            community?.reset()
            // Hier steht noch der alte Zustand: signedIn heißt, eine laufende Anmeldung endet (z. B. Abmelden).
            invite?.reset(endedSignedInSession: session?.state == .signedIn)
        }
        _session = State(initialValue: session)
        _conversations = State(initialValue: conversations)
        _outgoing = State(initialValue: OutgoingStore(session: session))
        _calls = State(initialValue: calls)
        _community = State(initialValue: community)
        _invite = State(initialValue: invite)
    }

    var body: some Scene {
        WindowGroup {
            GoVitalRootView()
                .environment(session)
                .environment(conversations)
                .environment(outgoing)
                .environment(calls)
                .environment(community)
                .environment(invite)
                .environment(PushManager.shared)
                // Gesprächsliste mit Vorschau der letzten Nachricht statt „Direktnachricht“/„Online“.
                .environment(\.conversationPreviewStyle, .lastMessage)
                // Videos in Chat und Community-Beiträgen auswählen und aufnehmen. Xyntal lässt es aus.
                .environment(\.allowsVideoAttachments, true)
                // Gesprächsliste und Chat auf dem Nachtblau-Grund statt Schwarz mit grauen Leisten.
                .environment(\.chatAppearance, GVStyle.chatAppearance)
                .preferredColorScheme(.dark)
                .tint(GVStyle.mint)
                // Einladungslinks govital://j/<code> (auch aus QR-Codes anderer Apps). https-Links kommen
                // ohne Universal Links nicht hier an.
                .onOpenURL { url in
                    invite.handle(url: url, session: session)
                }
        }
    }
}
