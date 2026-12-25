import ActivityKit
import Foundation

// Avvio, aggiornamento e chiusura della Live Activity della seduta. Una sola alla volta. La decide la pagina (ui/schermoBlocco.js).
@available(iOS 16.2, *)
@MainActor
enum AttivitaRecupero {
    private static var aperte: [Activity<RecuperoAttributes>] {
        Activity<RecuperoAttributes>.activities.filter { $0.activityState == .active || $0.activityState == .stale }
    }

    /// Vero se il sistema la mostra. Falso se le attività dal vivo sono spente nelle Impostazioni di iPhone.
    static func mostra(_ stato: RecuperoAttributes.ContentState, seduta: String) async -> Bool {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
        // alla fine del recupero la vista risulta «scaduta» e passa da sola a «Tocca a te», anche con l'app ferma
        let contenuto = ActivityContent(state: stato, staleDate: stato.fine)
        var trovata = false
        for attivita in aperte {
            if !trovata && attivita.attributes.seduta == seduta {
                trovata = true
                await attivita.update(contenuto)
            } else {
                await attivita.end(nil, dismissalPolicy: .immediate)
            }
        }
        if trovata { return true }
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
