import Foundation
import HealthKit

// Apple Salute (0.51, spento di default, deciso dall'utente in Profilo). Si scrive solo l'allenamento di forza con inizio e fine
// (mai calorie stimate: l'app non le misura). Si leggono, se richiesto, il peso corporeo e gli allenamenti di corsa e Ultimate
// registrati da altre app. Nessun dato esce dal telefono: resta in Salute e nell'archivio dell'app.
enum Salute {
    private static let store = HKHealthStore()

    static var disponibile: Bool { HKHealthStore.isHealthDataAvailable() }

    static func autorizza(scrivi: Bool, peso: Bool, attivita: Bool, fine: @escaping (Bool) -> Void) {
        guard disponibile else { fine(false); return }
        var daScrivere = Set<HKSampleType>()
        var daLeggere = Set<HKObjectType>()
        if scrivi {
            daScrivere.insert(HKObjectType.workoutType())
            daLeggere.insert(HKObjectType.workoutType()) // per non raddoppiare ciò che ha già scritto l'orologio
        }
        if attivita {
            daLeggere.insert(HKObjectType.workoutType())
            if let distanza = HKQuantityType.quantityType(forIdentifier: .distanceWalkingRunning) { daLeggere.insert(distanza) }
        }
        if peso, let massa = HKQuantityType.quantityType(forIdentifier: .bodyMass) { daLeggere.insert(massa) }
        guard !daScrivere.isEmpty || !daLeggere.isEmpty else { fine(false); return }
        store.requestAuthorization(toShare: daScrivere, read: daLeggere) { ok, _ in fine(ok) }
    }

    /// Scrive l'allenamento della seduta `id`. Sostituisce la versione precedente (seduta riaperta e richiusa) e non scrive se un'altra
    /// app ha già un allenamento di forza negli stessi orari (almeno metà della durata).
    static func scrivi(id: String, inizio: Date, fine: Date, completa: @escaping ([String: Any]) -> Void) {
        guard disponibile, fine > inizio else { completa(["salvato": false]); return }
        // su un telefono nuovo (dati ripristinati) il permesso non è ancora stato chiesto: si chiede adesso
        if store.authorizationStatus(for: HKObjectType.workoutType()) == .notDetermined {
            autorizza(scrivi: true, peso: false, attivita: false) { _ in salva(id: id, inizio: inizio, fine: fine, completa: completa) }
        } else {
            salva(id: id, inizio: inizio, fine: fine, completa: completa)
        }
    }

    private static func salva(id: String, inizio: Date, fine: Date, completa: @escaping ([String: Any]) -> Void) {
        guard store.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized else {
            completa(["salvato": false, "negato": true])
            return
        }
        elimina(id: id) {
            sovrapposto(inizio: inizio, fine: fine) { fonte in
                if let fonte = fonte { completa(["salvato": false, "doppione": fonte]); return }
                let configurazione = HKWorkoutConfiguration()
                configurazione.activityType = .traditionalStrengthTraining
                configurazione.locationType = .indoor
                let costruttore = HKWorkoutBuilder(healthStore: store, configuration: configurazione, device: .local())
                costruttore.beginCollection(withStart: inizio) { avviato, _ in
                    guard avviato else { completa(["salvato": false]); return }
                    costruttore.addMetadata([HKMetadataKeyExternalUUID: id]) { _, _ in
                        costruttore.endCollection(withEnd: fine) { chiuso, _ in
                            guard chiuso else { completa(["salvato": false]); return }
                            costruttore.finishWorkout { _, errore in completa(["salvato": errore == nil]) }
                        }
                    }
                }
            }
        }
    }

    /// Toglie da Salute l'allenamento scritto da questa app per la seduta `id` (annullata o riscritta). Quelli di altre app non si toccano.
    static func elimina(id: String, completa: @escaping () -> Void) {
        guard disponibile else { completa(); return }
        let predicato = HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeyExternalUUID, allowedValues: [id])
        store.deleteObjects(of: HKObjectType.workoutType(), predicate: predicato) { _, _, _ in completa() }
    }

    private static func sovrapposto(inizio: Date, fine: Date, completa: @escaping (String?) -> Void) {
        let predicato = HKQuery.predicateForSamples(withStart: inizio.addingTimeInterval(-3 * 3600), end: fine.addingTimeInterval(3 * 3600), options: [])
        let query = HKSampleQuery(sampleType: HKObjectType.workoutType(), predicate: predicato, limit: 50, sortDescriptors: nil) { _, campioni, _ in
            let forza: [HKWorkoutActivityType] = [.traditionalStrengthTraining, .functionalStrengthTraining]
            let altro = (campioni as? [HKWorkout] ?? []).first { allenamento in
                allenamento.sourceRevision.source.bundleIdentifier != Bundle.main.bundleIdentifier &&
                    forza.contains(allenamento.workoutActivityType) &&
                    min(allenamento.endDate, fine).timeIntervalSince(max(allenamento.startDate, inizio)) >= 0.5 * fine.timeIntervalSince(inizio)
            }
            completa(altro?.sourceRevision.source.name)
        }
        store.execute(query)
    }

    /// Ultimo peso corporeo in Salute: `kg` e `quando` (millisecondi). Vuoto se non c'è o se il permesso di lettura manca.
    static func peso(completa: @escaping ([String: Any]) -> Void) {
        guard disponibile, let tipo = HKQuantityType.quantityType(forIdentifier: .bodyMass) else { completa([:]); return }
        let ordine = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
        let query = HKSampleQuery(sampleType: tipo, predicate: nil, limit: 1, sortDescriptors: [ordine]) { _, campioni, _ in
            guard let campione = campioni?.first as? HKQuantitySample else { completa([:]); return }
            completa(["kg": campione.quantity.doubleValue(for: HKUnit.gramUnit(with: .kilo)), "quando": campione.endDate.timeIntervalSince1970 * 1000])
        }
        store.execute(query)
    }

    /// Corse e allenamenti di frisbee registrati da altre app a partire da `dal`: solo durata, distanza e orario.
    static func attivita(dal: Date, completa: @escaping ([[String: Any]]) -> Void) {
        guard disponibile else { completa([]); return }
        let predicato = HKQuery.predicateForSamples(withStart: dal, end: nil, options: .strictStartDate)
        let ordine = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)
        let query = HKSampleQuery(sampleType: HKObjectType.workoutType(), predicate: predicato, limit: 100, sortDescriptors: [ordine]) { _, campioni, _ in
            let voci = (campioni as? [HKWorkout] ?? []).compactMap { allenamento -> [String: Any]? in
                guard allenamento.sourceRevision.source.bundleIdentifier != Bundle.main.bundleIdentifier else { return nil }
                let tipo: String
                switch allenamento.workoutActivityType {
                case .running: tipo = "corsa"
                case .discSports: tipo = "ultimate"
                default: return nil
                }
                var voce: [String: Any] = [
                    "id": allenamento.uuid.uuidString, "tipo": tipo, "fonte": allenamento.sourceRevision.source.name,
                    "inizio": allenamento.startDate.timeIntervalSince1970 * 1000, "durataMin": allenamento.duration / 60,
                ]
                if let metri = allenamento.totalDistance?.doubleValue(for: HKUnit.meter()), metri > 0 { voce["distanzaM"] = metri }
                return voce
            }
            completa(voci)
        }
        store.execute(query)
    }
}
