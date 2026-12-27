import ActivityKit
import Foundation
import Nucleo
import os
import UIKit

/// La seduta sulla schermata di blocco e nella Dynamic Island. Che cosa mostrare lo decidono le regole condivise (core/schermoBlocco.js);
/// qui si avvia, si aggiorna e si chiude, un comando alla volta e mai due volte la stessa cosa.
@MainActor final class SchermoBlocco {
    private var coda = Task<Void, Never> {}
    private var ultimo: Json?
    private static let registro = Logger(subsystem: "it.palestraultimate.app", category: "blocco")

    func mostra(_ j: Json) {
        guard j != ultimo else { return }
        ultimo = j; let prima = coda
        // se l'app sta uscendo dal primo piano, l'aggiornamento deve comunque arrivare
        let id = UIApplication.shared.beginBackgroundTask()
        coda = Task {
            await prima.value; await Self.applica(j); UIApplication.shared.endBackgroundTask(id)
        }
    }
    /// Aspetta che l'ultimo aggiornamento sia arrivato al sistema (dopo un pulsante sulla schermata di blocco).
    func fermo() async { await coda.value }

    private static func applica(_ j: Json) async {
        registro.notice(
            "comando: \(j["seduta"].esiste ? "mostra" : "chiudi", privacy: .public), consentite \(ActivityAuthorizationInfo().areActivitiesEnabled)")
        guard let nome = j["seduta"].testo, let iniziata = j["iniziata"].data, ActivityAuthorizationInfo().areActivitiesEnabled else {
            for a in Activity<SedutaAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            return
        }
        let fine = (j["fine"].numero ?? 0) > 0 ? j["fine"].data : nil
        let stato = SedutaAttributes.ContentState(
            iniziata: iniziata, inizio: fine == nil ? nil : j["inizio"].data, fine: fine, esercizio: j["esercizio"].testo ?? "",
            dettaglio: j["dettaglio"].testo ?? "", fatte: j["fatte"].intero ?? 0, previste: j["previste"].intero ?? 0)
        let contenuto = ActivityContent(state: stato, staleDate: fine); var trovata = false
        for a in Activity<SedutaAttributes>.activities {
            if !trovata, a.attributes.seduta == nome, a.activityState == .active || a.activityState == .stale {
                trovata = true; await a.update(contenuto); registro.notice("attività aggiornata: \(stato.fatte) su \(stato.previste)")
            } else {
                await a.end(nil, dismissalPolicy: .immediate)
            }
        }
        guard !trovata else { return }
        do {
            _ = try Activity.request(attributes: SedutaAttributes(seduta: nome), content: contenuto, pushType: nil); registro.notice("attività avviata")
        } catch { registro.error("attività non avviata: \(String(describing: error), privacy: .public)") }
    }
}
