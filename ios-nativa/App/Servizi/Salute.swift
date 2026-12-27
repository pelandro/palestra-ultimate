import Foundation
import HealthKit
import Nucleo

/// Apple Salute, spento finché l'utente non lo accende in Profilo. Si scrive solo l'allenamento di forza con inizio e fine (mai calorie:
/// l'app non le misura) e, se richiesto a parte, lo sforzo dato dall'utente. Si leggono, se richiesto, il peso e le corse o partite registrate da altre app. Nessun dato esce dal telefono.
enum Salute {
    private static let store = HKHealthStore()
    private static let allenamento = HKObjectType.workoutType(), massa = HKQuantityType(.bodyMass)

    static func autorizza(scrivi: Bool, peso: Bool, attivita: Bool, sforzo: Bool = false) async -> Bool {
        guard HKHealthStore.isHealthDataAvailable() else { return false }
        var leggi = Set<HKObjectType>()
        if scrivi || attivita { leggi.insert(allenamento) }  // chi scrive legge anche, per non raddoppiare ciò che ha già scritto l'orologio
        if attivita { leggi.insert(HKQuantityType(.distanceWalkingRunning)) }
        if peso { leggi.insert(massa) }
        var condividi = Set<HKSampleType>(); if scrivi { condividi.insert(allenamento) }
        if sforzo, #available(iOS 18, *) { condividi.insert(HKQuantityType(.workoutEffortScore)) }
        return (try? await store.requestAuthorization(toShare: condividi, read: leggi)) != nil
    }

    static func scrivi(id: String, inizio: Date, fine: Date, sforzo: Double? = nil) async -> Json {
        guard HKHealthStore.isHealthDataAvailable(), fine > inizio else { return ["salvato": false] }
        if store.authorizationStatus(for: allenamento) == .notDetermined { _ = await autorizza(scrivi: true, peso: false, attivita: false) }
        guard store.authorizationStatus(for: allenamento) == .sharingAuthorized else { return ["salvato": false, "negato": true] }
        await elimina(id: id)  // seduta riaperta e richiusa: si sostituisce la versione precedente
        if let fonte = await sovrapposto(inizio, fine) { return ["salvato": false, "doppione": .testo(fonte)] }
        let c = HKWorkoutConfiguration(); c.activityType = .traditionalStrengthTraining; c.locationType = .indoor
        let b = HKWorkoutBuilder(healthStore: store, configuration: c, device: .local())
        do {
            try await b.beginCollection(at: inizio); try await b.addMetadata([HKMetadataKeyExternalUUID: id]); try await b.endCollection(at: fine)
            let fatto = try await b.finishWorkout()
            if let sforzo, let fatto { await scriviSforzo(sforzo, id: id, fatto) }
            return ["salvato": true]
        } catch { return ["salvato": false] }
    }

    /// Lo sforzo scritto a fine seduta (1–10), legato all'allenamento. Se manca il permesso l'allenamento resta com'è.
    private static func scriviSforzo(_ v: Double, id: String, _ w: HKWorkout) async {
        guard #available(iOS 18, *), (1...10).contains(v) else { return }
        let tipo = HKQuantityType(.workoutEffortScore)
        guard store.authorizationStatus(for: tipo) == .sharingAuthorized else { return }
        let s = HKQuantitySample(
            type: tipo, quantity: HKQuantity(unit: .appleEffortScore(), doubleValue: v.rounded()), start: w.startDate, end: w.endDate,
            metadata: [HKMetadataKeyExternalUUID: id])
        _ = try? await store.relateWorkoutEffortSample(s, with: w, activity: nil)
    }

    /// Toglie solo ciò che ha scritto quest'app per quella seduta. Gli allenamenti di altre app non si toccano.
    static func elimina(id: String) async {
        guard HKHealthStore.isHealthDataAvailable() else { return }
        let suoi = HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeyExternalUUID, allowedValues: [id])
        if #available(iOS 18, *) {
            let t = HKQuantityType(.workoutEffortScore)
            if store.authorizationStatus(for: t) == .sharingAuthorized { _ = try? await store.deleteObjects(of: t, predicate: suoi) }
        }
        _ = try? await store.deleteObjects(of: allenamento, predicate: suoi)
    }

    private static func allenamenti(_ p: NSPredicate, limite: Int) async -> [HKWorkout] {
        (try? await HKSampleQueryDescriptor(predicates: [.workout(p)], sortDescriptors: [SortDescriptor(\.startDate, order: .reverse)], limit: limite).result(
            for: store)) ?? []
    }
    private static func altrui(_ w: HKWorkout) -> Bool { w.sourceRevision.source.bundleIdentifier != Bundle.main.bundleIdentifier }

    /// Un'altra app ha già un allenamento di forza negli stessi orari (almeno metà della durata)?
    private static func sovrapposto(_ inizio: Date, _ fine: Date) async -> String? {
        let v = await allenamenti(
            HKQuery.predicateForSamples(withStart: inizio.addingTimeInterval(-3 * 3600), end: fine.addingTimeInterval(3 * 3600)), limite: 50)
        return v.first {
            altrui($0) && [.traditionalStrengthTraining, .functionalStrengthTraining].contains($0.workoutActivityType)
                && min($0.endDate, fine).timeIntervalSince(max($0.startDate, inizio)) >= 0.5 * fine.timeIntervalSince(inizio)
        }?.sourceRevision.source.name
    }

    static func peso() async -> Json {
        guard HKHealthStore.isHealthDataAvailable(),
            let c = try? await HKSampleQueryDescriptor(
                predicates: [.quantitySample(type: massa)], sortDescriptors: [SortDescriptor(\.endDate, order: .reverse)], limit: 1
            ).result(for: store).first
        else { return .nullo }
        return ["kg": .numero(c.quantity.doubleValue(for: .gramUnit(with: .kilo))), "quando": .numero(c.endDate.timeIntervalSince1970 * 1000)]
    }

    static func attivita(dal: Date) async -> Json {
        guard HKHealthStore.isHealthDataAvailable() else { return .nullo }
        return .lista(
            await allenamenti(HKQuery.predicateForSamples(withStart: dal, end: nil, options: .strictStartDate), limite: 100).compactMap { w in
                guard altrui(w), let tipo: Json = w.workoutActivityType == .running ? "corsa" : w.workoutActivityType == .discSports ? "ultimate" : nil else {
                    return nil
                }
                var v: [String: Json] = [
                    "id": .testo(w.uuid.uuidString), "tipo": tipo, "fonte": .testo(w.sourceRevision.source.name),
                    "inizio": .numero(w.startDate.timeIntervalSince1970 * 1000), "durataMin": .numero(w.duration / 60)
                ]
                if let m = w.statistics(for: HKQuantityType(.distanceWalkingRunning))?.sumQuantity()?.doubleValue(for: .meter()), m > 0 {
                    v["distanzaM"] = .numero(m)
                }
                return .oggetto(v)
            })
    }
}
