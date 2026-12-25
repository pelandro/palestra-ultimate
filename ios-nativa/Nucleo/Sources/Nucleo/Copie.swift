import Foundation

/// I file che l'app tiene da parte: copie giornaliere, copia prima di un ripristino, seduta d'emergenza.
public struct Copie: Sendable {
    /// Cartella visibile nell'app File (Su iPhone → Palestra).
    public let documenti: URL
    /// Cartella dell'app, non visibile.
    public let interna: URL
    public static let quante = 7

    public init(documenti: URL, interna: URL) { self.documenti = documenti; self.interna = interna }

    public static func nomeValido(_ nome: String) -> Bool { nome.hasPrefix("palestra-backup-") && nome.hasSuffix(".json") && !nome.contains("/") && !nome.contains("..") }

    public func giornaliere() -> [String] { ((try? FileManager.default.contentsOfDirectory(atPath: documenti.path)) ?? []).filter(Self.nomeValido).sorted() }

    /// Scrive la copia del giorno e tiene le ultime 7.
    public func salvaGiornaliera(nome: String, testo: String) -> Bool {
        guard Self.nomeValido(nome), scrivi(testo, in: documenti.appendingPathComponent(nome)) else { return false }
        for vecchia in giornaliere().dropLast(Self.quante) { try? FileManager.default.removeItem(at: documenti.appendingPathComponent(vecchia)) }
        return true
    }

    private var ripristino: URL { interna.appendingPathComponent("prima-del-ripristino.json") }
    private var emergenza: URL { interna.appendingPathComponent("seduta-emergenza.json") }
    public func salvaRipristino(_ t: String) -> Bool { scrivi(t, in: ripristino) && leggiRipristino() == t } // senza una copia riletta non si ripristina
    public func leggiRipristino() -> String? { try? String(contentsOf: ripristino, encoding: .utf8) }
    public func togliRipristino() { try? FileManager.default.removeItem(at: ripristino) }
    public func leggiEmergenza() -> String? { try? String(contentsOf: emergenza, encoding: .utf8) }
    public func salvaEmergenza(_ t: String) -> Bool { if t.isEmpty { try? FileManager.default.removeItem(at: emergenza); return true }; return scrivi(t, in: emergenza) }

    private func scrivi(_ t: String, in url: URL) -> Bool {
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        return (try? t.write(to: url, atomically: true, encoding: .utf8)) != nil
    }
}
