#if canImport(JavaScriptCore)
    import XCTest
    @testable import Nucleo

    /// Il motore vero in JavaScriptCore (solo su Mac): MOTORE = percorso di motore.js, DATI = percorso di un archivio di prova inventato.
    final class ProveMotore: XCTestCase {
        private final class Posta: @unchecked Sendable {
            private var m: [Json] = []; private let l = NSLock()
            weak var motore: Motore?
            func metti(_ j: Json) { l.lock(); m.append(j); l.unlock() }
            func cerca(_ f: (Json) -> Bool) -> Json? { l.lock(); defer { l.unlock() }; return m.first(where: f) }
            func aspetta(_ che: String, _ f: @escaping (Json) -> Bool) throws -> Json {
                for _ in 0..<1000 { if let j = cerca(f) { return j }; usleep(10_000) }
                throw ErroreArchivio("non arriva: \(che)")
            }
            var guasti: [Json] { l.lock(); defer { l.unlock() }; return m.filter { $0["tipo"] == "log" } }
        }
        private func prepara() throws -> (Motore, Archivio, Posta) {
            let e = ProcessInfo.processInfo.environment
            guard let m = e["MOTORE"], let d = e["DATI"] else { throw XCTSkip("servono MOTORE e DATI") }
            let c = FileManager.default.temporaryDirectory.appendingPathComponent("motore-\(UUID().uuidString)")
            try FileManager.default.createDirectory(at: c, withIntermediateDirectories: true)
            let a = try Archivio(percorso: c.appendingPathComponent("a.sqlite").path)
            let dati = try Json(leggi: String(contentsOfFile: d, encoding: .utf8))
            try a.sostituisci(
                record: Json.lista(dati.oggetto.flatMap { s, l in l.lista.map { ["store": .testo(s), "id": $0["id"], "json": .testo($0.scritto)] } }).scritto)
            let p = Posta()
            let motore = Motore(archivio: a, copie: Copie(documenti: c, interna: c), guasto: { p.metti(["tipo": "log", "testo": .testo($0)]) }) { m in
                p.metti(m)
                if m["tipo"] == "nativo", let id = m["id"].testo { p.motore?.chiama("risposta", id, "null") }  // il telefono risponde sempre, qui «niente»
            }
            p.motore = motore
            motore.avvia(testo: try String(contentsOfFile: m, encoding: .utf8), dati: try a.tutto())
            _ = try p.aspetta("pronto") { $0["tipo"] == "pronto" }
            return (motore, a, p)
        }

        func testApreLeSchermateESalva() throws {
            let (motore, a, p) = try prepara()
            for (i, h) in ["oggi", "calendario", "schede", "esercizi", "progressi", "progressi/recupero", "profilo", "profilo/impostazioni"].enumerated() {
                let t = Date(); motore.chiama("apri", "#/\(h)", "s\(i)")
                let m = try p.aspetta(h) { $0["tipo"] == "pagina" && $0["istanza"].testo == "s\(i)" }
                XCTAssertNotNil(m["pagina"]["titolo"].testo, h); XCTAssertFalse(m["pagina"]["errore"].esiste, h)
                print("tempo \(h): \(Int(Date().timeIntervalSince(t) * 1000)) ms")
            }
            // una scelta nelle impostazioni arriva fino a SQLite
            let imp = try p.aspetta("impostazioni") { $0["istanza"] == "s7" }["pagina"]
            let tema = imp["blocchi"].lista.first { $0["titolo"] == "Aspetto" }?["blocchi"].lista.first
            motore.chiama("tocca", "s7", try XCTUnwrap(tema?["azione"].testo), "1")
            _ = try p.aspetta("cambiati") { $0["tipo"] == "cambiati" }
            XCTAssertTrue(try a.tutto().contains(#""theme":"chiaro""#))
            XCTAssertEqual(p.guasti, [])
        }

        func testBackupAndataERitorno() throws {
            let (motore, a, p) = try prepara(); let prima = try a.conteggi()
            motore.chiama("esporta"); let t = try XCTUnwrap(p.aspetta("esportato") { $0["tipo"] == "esportato" }["testo"].testo)
            XCTAssertGreaterThan(t.count, 1000)
            motore.chiama("importa", t); let r = try p.aspetta("importato") { $0["tipo"] == "importato" }
            XCTAssertTrue(r["ok"].acceso); XCTAssertEqual(try a.conteggi()["workouts"], prima["workouts"])
            XCTAssertEqual(try a.conteggi()["events"], prima["events"])
        }
    }
#endif
