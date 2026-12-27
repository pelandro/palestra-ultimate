import Foundation

/// I filmati della propria tecnica: un file per ripresa, in una cartella per esercizio. Restano su questo telefono (fuori anche dal backup
/// di iCloud, che riempirebbero) e niente li cancella da solo.
public struct Filmati: Sendable {
    public struct Filmato: Identifiable, Hashable, Sendable {
        public let url: URL; public let data: Date; public let byte: Int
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
        return ((try? FileManager.default.contentsOfDirectory(at: c, includingPropertiesForKeys: [.fileSizeKey])) ?? []).compactMap { u in
            guard u.pathExtension == "mov", let ms = Double(u.deletingPathExtension().lastPathComponent) else { return nil }
            return Filmato(url: u, data: Date(timeIntervalSince1970: ms / 1000), byte: (try? u.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0)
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
        return (try? FileManager.default.removeItem(at: mio.url)) != nil
    }
}
