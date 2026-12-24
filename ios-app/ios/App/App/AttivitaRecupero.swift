import ActivityKit
import Foundation

// Avvio, aggiornamento e chiusura della Live Activity del recupero. Una sola alla volta. La decide la pagina (ui/seduta.js).
@available(iOS 16.2, *)
enum AttivitaRecupero {
    private static var aperte: [Activity<RecuperoAttributes>] {
        Activity<RecuperoAttributes>.activities.filter { $0.activityState == .active || $0.activityState == .stale }
    }

    /// Vero se il sistema la mostra. Falso se le attività dal vivo sono spente nelle Impostazioni di iPhone.
    static func mostra(inizio: Date, fine: Date, prossima: String, dettaglio: String, seduta: String) async -> Bool {
        guard ActivityAuthorizationInfo().areActivitiesEnabled, fine > inizio else { return false }
        let stato = RecuperoAttributes.ContentState(inizio: inizio, fine: fine, prossima: prossima, dettaglio: dettaglio)
        // alla fine del recupero la vista risulta «scaduta» e scrive «Recupero finito», anche con l'app ferma
        let contenuto = ActivityContent(state: stato, staleDate: fine)
        if let attiva = aperte.first {
            await attiva.update(contenuto)
            return true
        }
        do {
            _ = try Activity.request(attributes: RecuperoAttributes(seduta: seduta), content: contenuto, pushType: nil)
            return true
        } catch {
            return false
        }
    }

    static func chiudi() async {
        for attivita in Activity<RecuperoAttributes>.activities {
            await attivita.end(nil, dismissalPolicy: .immediate)
        }
    }
}
