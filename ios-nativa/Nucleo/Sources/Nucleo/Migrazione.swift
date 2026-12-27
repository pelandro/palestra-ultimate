import Foundation

/// Il passaggio dei dati dall'app precedente (l'involucro web con lo stesso identificativo). Qui c'è solo la parte che decide e controlla;
/// chi legge il vecchio archivio è nell'app (Migrazione/VecchiaApp.swift). I dati vecchi non si cancellano mai: se qualcosa non torna,
/// l'app nativa resta vuota e il vecchio archivio resta intero.
public enum Migrazione {
    public static let nota = "migrazione"
    public enum Esito: Equatable { case nonServe, fatta([String: Int]), fallita(String) }

    /// Si migra una volta sola e solo in un archivio ancora vuoto.
    public static func serve(_ archivio: Archivio) -> Bool { archivio.nota(nota) == nil && archivio.vuoto }

    /// `lettura`: {"trovato":true,"conteggi":{store:n},"record":[{store,id,json}]} dal vecchio archivio.
    public static func applica(_ lettura: Json, a archivio: Archivio) -> Esito {
        guard lettura["trovato"].acceso else { try? archivio.annota(nota, "nessun dato"); return .nonServe }
        let attesi = lettura["conteggi"].oggetto.compactMapValues(\.intero).filter { $0.value > 0 }
        let record = lettura["record"]
        // prima di scrivere: tutto leggibile, ogni record con il suo id, i numeri che tornano
        var letti: [String: Int] = [:]
        for r in record.lista {
            guard let a = r["store"].testo, Archivio.archivi.contains(a), let j = r["json"].testo, let v = try? Json(leggi: j), v["id"].testo == r["id"].testo
            else { return .fallita("un dato non è leggibile") }
            letti[a, default: 0] += 1
        }
        guard letti == attesi else { return .fallita("i conteggi non tornano") }
        do {
            try archivio.sostituisci(record: record.scritto)
            guard try archivio.conteggi() == attesi else { throw ErroreArchivio("la verifica dopo la copia non torna") }
            try archivio.annota(nota, "fatta \(ISO8601DateFormatter().string(from: Date())) \(attesi.values.reduce(0, +))")
            return .fatta(attesi)
        } catch { return .fallita(error.localizedDescription) }
    }
}
