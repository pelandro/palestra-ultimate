import Foundation

/// I file che l'app tiene da parte: copie giornaliere, copia prima di un ripristino, seduta d'emergenza.
public struct Copie: Sendable {
    /// Cartella visibile nell'app File (Su iPhone → Palestra).
    public let documenti: URL
    /// Cartella dell'app, non visibile.
    public let interna: URL
    public static let quante = 7

    public init(documenti: URL, interna: URL) { self.documenti = documenti; self.interna = interna }

    public static func nomeValido(_ nome: String) -> Bool {
        nome.hasPrefix("palestra-backup-") && nome.hasSuffix(".json") && !nome.contains("/") && !nome.contains("..")
    }

    public func giornaliere() -> [String] { ((try? FileManager.default.contentsOfDirectory(atPath: documenti.path)) ?? []).filter(Self.nomeValido).sorted() }

    /// Scrive la copia del giorno e tiene le ultime 7.
    public func salvaGiornaliera(nome: String, testo: String) -> Bool {
        guard Self.nomeValido(nome), scrivi(testo, in: documenti.appendingPathComponent(nome)) else { return false }
        for vecchia in giornaliere().dropLast(Self.quante) { try? FileManager.default.removeItem(at: documenti.appendingPathComponent(vecchia)) }
        return true
    }

    // MARK: Un archivio che non si apre

    /// Mette da parte l'archivio danneggiato: cambia nome e resta nella cartella dell'app, con le sue parti (-wal, -shm). Non si cancella nulla.
    /// L'ultima copia giornaliera si tiene anche con un altro nome, così le copie dei giorni dopo non la sostituiscono.
    public func mettiDaParte(archivio: URL, quando: Date = Date()) throws {
        let f = FileManager.default; let quale = "\(Int(quando.timeIntervalSince1970))"
        for coda in ["", "-wal", "-shm"] {
            let da = URL(fileURLWithPath: archivio.path + coda); guard f.fileExists(atPath: da.path) else { continue }
            try f.moveItem(at: da, to: archivio.deletingLastPathComponent().appendingPathComponent("da-parte-\(quale).sqlite\(coda)"))
        }
        if let u = giornaliere().last {
            try? f.copyItem(at: documenti.appendingPathComponent(u), to: documenti.appendingPathComponent("palestra-prima-del-guasto-\(quale).json"))
        }
    }
    public func leggiGiornaliera(_ nome: String) -> String? {
        Self.nomeValido(nome) ? try? String(contentsOf: documenti.appendingPathComponent(nome), encoding: .utf8) : nil
    }
    /// I record di un backup, pronti per l'archivio: nil se il testo non è un backup leggibile o è vuoto.
    public static func record(diBackup testo: String) -> String? {
        guard let j = try? Json(leggi: testo) else { return nil }
        let r = Archivio.archivi.flatMap { s in
            j["data"][s].lista.compactMap { v -> Json? in v["id"].testo.map { ["store": .testo(s), "id": .testo($0), "json": .testo(v.scritto)] } }
        }
        return r.isEmpty ? nil : Json.lista(r).scritto
    }

    // MARK: La cartella scelta dall'utente (per esempio in iCloud Drive)

    /// Un nome diverso da quello dei backup fatti a mano: qui si tolgono solo le copie scritte dall'app.
    static let inizioFuori = "palestra-copia-automatica-"
    public static func salva(fuori cartella: URL, giorno: String, testo: String) -> Bool {
        let f = FileManager.default; guard !giorno.isEmpty, giorno.allSatisfy({ $0.isNumber || $0 == "-" }) else { return false }
        guard (try? testo.write(to: cartella.appendingPathComponent("\(inizioFuori)\(giorno).json"), atomically: true, encoding: .utf8)) != nil else {
            return false
        }
        let mie = ((try? f.contentsOfDirectory(atPath: cartella.path)) ?? []).filter { $0.hasPrefix(inizioFuori) && $0.hasSuffix(".json") }.sorted()
        for vecchia in mie.dropLast(quante) { try? f.removeItem(at: cartella.appendingPathComponent(vecchia)) }
        return true
    }

    private var ripristino: URL { interna.appendingPathComponent("prima-del-ripristino.json") }
    private var emergenza: URL { interna.appendingPathComponent("seduta-emergenza.json") }
    public func salvaRipristino(_ t: String) -> Bool { scrivi(t, in: ripristino) && leggiRipristino() == t }  // senza una copia riletta non si ripristina
    public func leggiRipristino() -> String? { try? String(contentsOf: ripristino, encoding: .utf8) }
    public func togliRipristino() { try? FileManager.default.removeItem(at: ripristino) }
    public func leggiEmergenza() -> String? { try? String(contentsOf: emergenza, encoding: .utf8) }
    public func salvaEmergenza(_ t: String) -> Bool {
        if t.isEmpty { try? FileManager.default.removeItem(at: emergenza); return true }; return scrivi(t, in: emergenza)
    }

    private func scrivi(_ t: String, in url: URL) -> Bool {
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        return (try? t.write(to: url, atomically: true, encoding: .utf8)) != nil
    }
}
