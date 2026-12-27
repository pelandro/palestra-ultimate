import Foundation

/// I filmati della propria tecnica: un file per ripresa, in una cartella per esercizio. Restano su questo telefono (fuori anche dal backup
/// di iCloud, che riempirebbero) e niente li cancella da solo.
public struct Filmati: Sendable {
    public struct Filmato: Identifiable, Hashable, Sendable {
        public let url: URL; public let data: Date; public let byte: Int
        /// Falso se l'utente ha tenuto solo i risultati: il video non c'è più, i numeri sì.
        public var video = true
        public var id: String { url.lastPathComponent }
    }
    public let radice: URL
    public init(radice: URL) { self.radice = radice }

    public static func nomeValido(_ id: String) -> Bool {
        !id.isEmpty && id.count <= 80 && id.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "_" || $0 == "-") }
    }
    private func cartella(_ esercizio: String) -> URL? { Self.nomeValido(esercizio) ? radice.appendingPathComponent(esercizio, isDirectory: true) : nil }

    /// Dal più recente. La data è nel nome del file (millisecondi): resta giusta anche se il file viene copiato.
    public func elenco(_ esercizio: String) -> [Filmato] {
        guard let c = cartella(esercizio) else { return [] }
        let file = (try? FileManager.default.contentsOfDirectory(at: c, includingPropertiesForKeys: [.fileSizeKey])) ?? []
        let filmati = Set(file.filter { $0.pathExtension == "mov" }.map { $0.deletingPathExtension().lastPathComponent })
        return file.compactMap { u in
            let nome = u.deletingPathExtension().lastPathComponent; guard let ms = Double(nome) else { return nil }
            let byte = (try? u.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0, data = Date(timeIntervalSince1970: ms / 1000)
            if u.pathExtension == "mov" { return Filmato(url: u, data: data, byte: byte) }
            // una scheda senza il suo video: sono i risultati tenuti da soli
            guard u.pathExtension == "json", !filmati.contains(nome) else { return nil }
            return Filmato(url: u.deletingPathExtension().appendingPathExtension("mov"), data: data, byte: byte, video: false)
        }.sorted { $0.data > $1.data }
    }
    /// Sposta qui una ripresa già finita: un file a metà non entra mai nell'elenco.
    @discardableResult public func aggiungi(_ esercizio: String, da: URL, quando: Date = Date()) throws -> Filmato {
        guard var c = cartella(esercizio) else { throw ErroreArchivio("esercizio non valido") }
        try FileManager.default.createDirectory(at: c, withIntermediateDirectories: true)
        var fuori = URLResourceValues(); fuori.isExcludedFromBackup = true; try? c.setResourceValues(fuori)
        var ms = Int(quando.timeIntervalSince1970 * 1000); while FileManager.default.fileExists(atPath: c.appendingPathComponent("\(ms).mov").path) { ms += 1 }
        let a = c.appendingPathComponent("\(ms).mov"); try FileManager.default.moveItem(at: da, to: a)
        return Filmato(url: a, data: Date(timeIntervalSince1970: Double(ms) / 1000), byte: (try? a.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0)
    }
    /// Cancella solo un file di questo esercizio.
    @discardableResult public func elimina(_ esercizio: String, _ f: Filmato) -> Bool {
        guard let mio = elenco(esercizio).first(where: { $0.id == f.id }) else { return false }
        try? FileManager.default.removeItem(at: Self.delleCurve(mio.url)); let scheda = (try? FileManager.default.removeItem(at: Self.accanto(mio.url))) != nil
        return mio.video ? (try? FileManager.default.removeItem(at: mio.url)) != nil : scheda
    }
    /// Cancella il video e tiene i risultati. Solo se risultati ce ne sono: altrimenti non resterebbe niente.
    @discardableResult public func tieniSoloRisultati(_ esercizio: String, _ f: Filmato) -> Bool {
        guard let mio = elenco(esercizio).first(where: { $0.id == f.id }), mio.video, scheda(mio).analizzata else { return false }
        return (try? FileManager.default.removeItem(at: mio.url)) != nil
    }

    /// Mette al posto di una ripresa la sua copia leggera: o tutta o niente.
    public func sostituisci(_ f: Filmato, con nuovo: URL) throws { _ = try FileManager.default.replaceItemAt(f.url, withItemAt: nuovo) }

    // ---- ciò che si sa di una ripresa: un file con lo stesso nome, che se ne va con lei
    private static func accanto(_ u: URL) -> URL { u.deletingPathExtension().appendingPathExtension("json") }
    public func scheda(_ f: Filmato) -> SchedaRipresa {
        (try? Data(contentsOf: Self.accanto(f.url))).flatMap { try? JSONDecoder().decode(SchedaRipresa.self, from: $0) } ?? SchedaRipresa()
    }
    public func scrivi(_ s: SchedaRipresa, _ f: Filmato) throws { try JSONEncoder().encode(s).write(to: Self.accanto(f.url), options: .atomic) }
    // ---- le curve per i disegni pesano cento volte i numeri e servono solo quando si guarda la ripresa: stanno in un file a parte
    private static func delleCurve(_ u: URL) -> URL { u.deletingPathExtension().appendingPathExtension("curve") }
    public func curve(_ f: Filmato) -> CurveRipresa {
        (try? Data(contentsOf: Self.delleCurve(f.url))).flatMap { try? JSONDecoder().decode(CurveRipresa.self, from: $0) }
            ?? CurveRipresa(percorso: scheda(f).percorso)
    }
    public func scrivi(_ c: CurveRipresa, _ f: Filmato) throws { try JSONEncoder().encode(c).write(to: Self.delleCurve(f.url), options: .atomic) }
}

/// Ciò che si disegna sopra il video e nei grafici.
public struct CurveRipresa: Codable, Equatable, Sendable {
    /// Il disco nel tempo: secondi, x, y (frazioni del fotogramma dritto), velocità verticale, avanti e altezza in metri.
    public var percorso: [[Float]]?
    public var corpo: Disegno?
    public init(percorso: [[Float]]? = nil, corpo: Disegno? = nil) { self.percorso = percorso; self.corpo = corpo }
}

/// Com'era messo il telefono durante la ripresa e che cosa se n'è misurato. Tutto facoltativo: un filmato preso da Foto parte vuoto.
public struct SchedaRipresa: Codable, Equatable, Sendable {
    /// Angolo dell'obiettivo sulla larghezza del sensore, in gradi, e gravità nel sistema della fotocamera (colonne, righe, davanti).
    public var campo: Double?, gravita: [Double]?
    /// Diametro del disco, in metri, e carico usato.
    public var diametro: Double?, kg: Double?
    public var misura: MisuraBilanciere?
    /// Quando è stata fatta la misura, in millisecondi, e le salite che l'utente ha tolto perché non erano ripetizioni.
    public var quando: Double?, tolte: [Ripetizione]?
    /// Il percorso com'era salvato fino alla 0.75: dalla 0.76 sta in `CurveRipresa`.
    public var percorso: [[Float]]?
    /// La seduta in cui è stata fatta la ripresa, se era in corso, e la serie che si stava filmando.
    public var seduta: String?, serie: String?
    /// Il disco indicato, in frazioni del fotogramma dritto (x e raggio sulla larghezza, y sull'altezza): la serie dopo si riconosce da sola.
    public var cerchio: [Double]?
    // ---- dalla 0.76: il corpo
    /// Da dove si è detto di riprendere e come si fa l'esercizio (`varianti` del profilo): lo sceglie l'utente.
    public var vista: Vista?, variante: String?
    public var corpo: MisuraCorpo?
    /// Le ripetizioni del corpo tolte a mano, con quelle del bilanciere (`tolte`): si possono rimettere.
    public var tolteCorpo: [RipetizioneCorpo]?
    /// Quanto ci ha messo il telefono: secondi in tutto, fotogrammi letti, millisecondi per riconoscere il corpo in uno (mediana), e dove.
    public var lavoro: Lavoro?
    public struct Lavoro: Codable, Equatable, Sendable {
        public var secondi: Double, fotogrammi: Int, posa: Double?, telefono: String
        public init(secondi: Double, fotogrammi: Int, posa: Double?, telefono: String) {
            self.secondi = secondi; self.fotogrammi = fotogrammi; self.posa = posa; self.telefono = telefono
        }
    }
    public var analizzata: Bool { misura != nil || corpo != nil }
    public init(campo: Double? = nil, gravita: [Double]? = nil) { self.campo = campo; self.gravita = gravita }
}
