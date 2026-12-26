#if DEBUG
import Foundation
import Nucleo
import os
import UIKit

/// Solo nelle build di prova: le prove di interfaccia aprono l'app con dati inventati (motore/prove/dati.mjs), mai con quelli dell'utente.
@MainActor enum Prova {
    static func prepara(_ a: Archivio) async throws {
        let e = ProcessInfo.processInfo.environment
        guard let modo = e["PROVA"] else { return }
        sentinella()
        if e["ANIMAZIONI"] == "no" { UIView.setAnimationsEnabled(false) }
        if modo == "resta" { return }
        try a.sostituisci(record: "[]"); try a.annota(Migrazione.nota, "prova"); Luoghi.pulisci()
        guard modo != "vuoto", let f = e["DATI"], let testo = try? String(contentsOfFile: f, encoding: .utf8) else { return }
        let dati = try Json(leggi: testo)
        let record = Json.lista(dati.oggetto.flatMap { s, v in v.lista.map { ["store": .testo(s), "id": $0["id"], "json": .testo($0.scritto)] } }).scritto
        if modo == "vecchia" { guard await VecchiaApp().simula(record: record) else { throw ErroreArchivio("prova: l'archivio finto non si è creato") }; try a.annota(Migrazione.nota, nil) } else { try a.sostituisci(record: record) }
    }
}
extension Prova {
    private static var accesa = false
    /// Scrive nel registro quando l'interfaccia resta ferma più di un secondo: lo legge Prove/simulatore.sh.
    static func sentinella() {
        guard !accesa else { return }; accesa = true
        Thread.detachNewThread {
            let r = Logger(subsystem: "it.palestraultimate.app", category: "sentinella")
            while true {
                let s = DispatchSemaphore(value: 0); let da = Date(); DispatchQueue.main.async { s.signal() }
                if s.wait(timeout: .now() + 1) == .timedOut { r.notice("interfaccia ferma"); s.wait(); r.notice("interfaccia ripartita dopo \(Date().timeIntervalSince(da), format: .fixed(precision: 1), privacy: .public) s") }
                Thread.sleep(forTimeInterval: 0.25)
            }
        }
    }
}
extension Luoghi { static func pulisci() { let c = Copie(documenti: .documentsDirectory, interna: interna); c.togliRipristino(); _ = c.salvaEmergenza("") } }
#endif
