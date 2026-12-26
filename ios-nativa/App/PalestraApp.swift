import SwiftUI
import UserNotifications

@main
struct PalestraApp: App {
    @UIApplicationDelegateAdaptor(Delegato.self) private var delegato
    @Environment(\.scenePhase) private var fase

    var body: some Scene {
        WindowGroup {
            Radice().environment(Delegato.regia)
                .task { await Delegato.regia.avvia() }
                .onOpenURL { Delegato.regia.collegamento($0) }
        }
        .onChange(of: fase) { prima, f in
            if f == .active, prima != .active { Delegato.regia.primoPiano() } else if f == .background { Delegato.regia.sullosfondo() }
        }
    }
}

final class Delegato: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    @MainActor static let regia = Regia()
    func application(_ application: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        // i pulsanti sulla schermata di blocco possono aprire il processo senza nessuna finestra
        Ponte.comando = { await Self.regia.comando($0) }
        Ponte.avvia = { Self.regia.avviaSeduta() }
        return true
    }
    // con l'app aperta il recupero si vede e si sente già: niente avviso sopra
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions { [] }
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse) async { await MainActor.run { Self.regia.avviaSeduta() } }
}
