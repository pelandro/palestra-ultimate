import ActivityKit
import Foundation
import Nucleo

/// La seduta sulla schermata di blocco e nella Dynamic Island. Che cosa mostrare lo decidono le regole condivise (core/schermoBlocco.js);
/// qui si avvia, si aggiorna e si chiude, un comando alla volta e mai due volte la stessa cosa.
@MainActor final class SchermoBlocco {
    private var coda = Task<Void, Never> {}
    private var ultimo: Json?

    func mostra(_ j: Json) {
        guard j != ultimo else { return }
        ultimo = j; let prima = coda
        coda = Task { await prima.value; await Self.applica(j) }
    }
    /// Aspetta che l'ultimo aggiornamento sia arrivato al sistema (dopo un pulsante sulla schermata di blocco).
    func fermo() async { await coda.value }

    private static func applica(_ j: Json) async {
        guard let nome = j["seduta"].testo, let iniziata = j["iniziata"].data, ActivityAuthorizationInfo().areActivitiesEnabled else {
            for a in Activity<SedutaAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            return
        }
        let fine = (j["fine"].numero ?? 0) > 0 ? j["fine"].data : nil
        let stato = SedutaAttributes.ContentState(iniziata: iniziata, inizio: fine == nil ? nil : j["inizio"].data, fine: fine, esercizio: j["esercizio"].testo ?? "", dettaglio: j["dettaglio"].testo ?? "", fatte: j["fatte"].intero ?? 0, previste: j["previste"].intero ?? 0)
        let contenuto = ActivityContent(state: stato, staleDate: fine); var trovata = false
        for a in Activity<SedutaAttributes>.activities {
            if !trovata, a.attributes.seduta == nome, a.activityState == .active || a.activityState == .stale { trovata = true; await a.update(contenuto) } else { await a.end(nil, dismissalPolicy: .immediate) }
        }
        if !trovata { _ = try? Activity.request(attributes: SedutaAttributes(seduta: nome), content: contenuto, pushType: nil) }
    }
}
