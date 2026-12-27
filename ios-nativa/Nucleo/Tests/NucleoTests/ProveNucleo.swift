import XCTest
#if canImport(FoundationNetworking)
    import FoundationNetworking
#endif
@testable import Nucleo

final class ProveNucleo: XCTestCase {
    private var cartella: URL!
    override func setUpWithError() throws {
        cartella = FileManager.default.temporaryDirectory.appendingPathComponent("prove-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: cartella, withIntermediateDirectories: true)
    }
    override func tearDown() { try? FileManager.default.removeItem(at: cartella) }
    private func archivio() throws -> Archivio { try Archivio(percorso: cartella.appendingPathComponent("a.sqlite").path) }
    private func op(_ s: String, _ id: String, _ json: String?) -> Json { .oggetto(["store": .testo(s), "id": .testo(id), "json": Json(json)]) }

    // MARK: JSON

    func testJsonLeggeEScrive() throws {
        let t = #"{"a":[1,-2.5,1e3,true,false,null],"b":{"c":"x\n\"\\ é \u00e8 \ud83c\udfcb"},"n":1766650000000}"#
        let j = try Json(leggi: t)
        XCTAssertEqual(j["a"].lista.map(\.numero), [1, -2.5, 1000, nil, nil, nil])
        XCTAssertTrue(j["a"].lista[3].acceso); XCTAssertFalse(j["a"].lista[5].esiste)
        XCTAssertEqual(j["b"]["c"].testo, "x\n\"\\ é è 🏋")
        XCTAssertEqual(j["n"].data, Date(timeIntervalSince1970: 1_766_650_000))
        XCTAssertEqual(try Json(leggi: j.scritto), j)
        XCTAssertEqual(j["manca"]["del tutto"], .nullo)
    }
    func testJsonRifiuta() {
        for t in ["", "{", "[1,]", "{\"a\":}", "tru", "\"x", "1 2", "{\"a\" 1}", "-", "[1 2]", String(repeating: "[", count: 5000)] {
            XCTAssertThrowsError(try Json(leggi: t), t)
        }
    }
    func testJsonNumeriNonFiniti() { XCTAssertEqual(Json.lista([.numero(.nan), .numero(.infinity), 0.1]).scritto, "[null,null,0.1]") }

    // MARK: archivio

    func testScriveRileggeEToglie() throws {
        let a = try archivio(); let json = #"{"id":"w1","kg":72.5,"nota":"l'ultima \"serie\" 🏋"}"#
        try a.scrivi(operazioni: Json.lista([op("workouts", "w1", json), op("events", "e1", #"{"id":"e1"}"#)]).scritto)
        XCTAssertEqual(try Json(leggi: a.tutto()), try Json(leggi: "{\"workouts\":[\(json)],\"events\":[{\"id\":\"e1\"}]}"))
        XCTAssertTrue(try a.tutto().contains(json), "il testo del record resta identico")
        try a.scrivi(operazioni: Json.lista([op("workouts", "w1", nil)]).scritto)
        XCTAssertEqual(try a.conteggi(), ["events": 1])
    }
    func testRestaDopoLaChiusura() throws {
        try {
            let a = try archivio(); try a.scrivi(operazioni: Json.lista([op("kv", "settings", #"{"id":"settings"}"#)]).scritto)
        }()
        XCTAssertEqual(try archivio().conteggi(), ["kv": 1])
    }
    func testOTuttoONiente() throws {
        let a = try archivio(); try a.scrivi(operazioni: Json.lista([op("workouts", "w1", #"{"id":"w1"}"#)]).scritto)
        XCTAssertThrowsError(try a.scrivi(operazioni: Json.lista([op("workouts", "w2", "{}"), op("sconosciuto", "x", "{}")]).scritto))
        XCTAssertThrowsError(try a.sostituisci(record: Json.lista([op("workouts", "", "{}")]).scritto))
        struct Guasto: Error {}
        XCTAssertThrowsError(
            try a.transazione {
                try a.annota("x", "1"); throw Guasto()
            })
        XCTAssertEqual(try a.conteggi(), ["workouts": 1]); XCTAssertNil(a.nota("x"))
    }
    func testArchivioDanneggiatoNonSiApre() throws {
        let f = cartella.appendingPathComponent("rotto.sqlite"); try Data(repeating: 7, count: 9000).write(to: f)
        XCTAssertThrowsError(try Archivio(percorso: f.path))
    }

    // MARK: copie

    func testCopieGiornaliereNeTieneSette() {
        let c = Copie(documenti: cartella.appendingPathComponent("d"), interna: cartella.appendingPathComponent("i"))
        for g in 10...20 { XCTAssertTrue(c.salvaGiornaliera(nome: "palestra-backup-2026-12-\(g).json", testo: "{}")) }
        XCTAssertEqual(c.giornaliere().count, 7); XCTAssertEqual(c.giornaliere().first, "palestra-backup-2026-12-14.json")
        XCTAssertFalse(c.salvaGiornaliera(nome: "../palestra-backup-x.json", testo: "{}")); XCTAssertFalse(c.salvaGiornaliera(nome: "altro.json", testo: "{}"))
    }
    func testArchivioDaParteESiRiprendeDallaCopia() throws {
        let c = Copie(documenti: cartella.appendingPathComponent("d"), interna: cartella); let f = cartella.appendingPathComponent("a.sqlite")
        let backup = #"{"formato":4,"data":{"workouts":[{"id":"w1","kg":72.5}],"kv":[{"id":"settings"}],"altro":[{"id":"x"}]}}"#
        XCTAssertTrue(c.salvaGiornaliera(nome: "palestra-backup-2026-12-20.json", testo: backup))
        try Data(repeating: 7, count: 9000).write(to: f); XCTAssertThrowsError(try archivio()); try Data([1]).write(to: URL(fileURLWithPath: f.path + "-wal"))
        try c.mettiDaParte(archivio: f, quando: Date(timeIntervalSince1970: 5))
        XCTAssertEqual(try Data(contentsOf: cartella.appendingPathComponent("da-parte-5.sqlite")).count, 9000, "il file danneggiato resta intero")
        XCTAssertTrue(FileManager.default.fileExists(atPath: cartella.appendingPathComponent("da-parte-5.sqlite-wal").path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: c.documenti.appendingPathComponent("palestra-prima-del-guasto-5.json").path))
        XCTAssertEqual(c.giornaliere().count, 1)
        let a = try archivio(); XCTAssertTrue(a.vuoto)
        try a.sostituisci(record: XCTUnwrap(Copie.record(diBackup: XCTUnwrap(c.leggiGiornaliera(XCTUnwrap(c.giornaliere().last))))))
        XCTAssertEqual(try a.conteggi(), ["workouts": 1, "kv": 1])
        for t in ["", "[]", "{}", #"{"data":{"workouts":[]}}"#, "{rotto"] { XCTAssertNil(Copie.record(diBackup: t), t) }
    }
    func testCopiaFuoriToglieSoloLeSue() throws {
        try "mio".write(to: cartella.appendingPathComponent("palestra-backup-2020-01-01.json"), atomically: true, encoding: .utf8)
        for g in 10...20 { XCTAssertTrue(Copie.salva(fuori: cartella, giorno: "2026-12-\(g)", testo: "{}")) }
        let v = try FileManager.default.contentsOfDirectory(atPath: cartella.path); XCTAssertEqual(v.count, 8)
        XCTAssertTrue(v.contains("palestra-backup-2020-01-01.json"))
        XCTAssertFalse(Copie.salva(fuori: cartella, giorno: "../x", testo: "{}"))
        XCTAssertFalse(Copie.salva(fuori: cartella.appendingPathComponent("manca"), giorno: "2026-12-10", testo: "{}"))
    }
    func testRipristinoEdEmergenza() {
        let c = Copie(documenti: cartella, interna: cartella.appendingPathComponent("i"))
        XCTAssertNil(c.leggiRipristino()); XCTAssertTrue(c.salvaRipristino("prima")); XCTAssertEqual(c.leggiRipristino(), "prima"); c.togliRipristino()
        XCTAssertNil(c.leggiRipristino())
        XCTAssertTrue(c.salvaEmergenza("seduta")); XCTAssertEqual(c.leggiEmergenza(), "seduta"); XCTAssertTrue(c.salvaEmergenza(""))
        XCTAssertNil(c.leggiEmergenza())
    }

    // MARK: migrazione

    func testMigrazioneFattaUnaVolta() throws {
        let a = try archivio(); XCTAssertTrue(Migrazione.serve(a))
        let l: Json = ["trovato": true, "conteggi": ["workouts": 1, "tests": 0], "record": [op("workouts", "w1", #"{"id":"w1","x":0.1}"#)]]
        XCTAssertEqual(Migrazione.applica(l, a: a), .fatta(["workouts": 1])); XCTAssertFalse(Migrazione.serve(a))
        XCTAssertTrue(try a.tutto().contains(#"{"id":"w1","x":0.1}"#))
    }
    func testMigrazioneNonTornaNonScrive() throws {
        let a = try archivio()
        for l: Json in [
            ["trovato": true, "conteggi": ["workouts": 2], "record": [op("workouts", "w1", #"{"id":"w1"}"#)]],
            ["trovato": true, "conteggi": ["workouts": 1], "record": [op("workouts", "w1", #"{"id":"altro"}"#)]],
            ["trovato": true, "conteggi": ["workouts": 1], "record": [op("workouts", "w1", "{rotto")]]
        ] {
            guard case .fallita = Migrazione.applica(l, a: a) else { return XCTFail("doveva fermarsi") }
            XCTAssertTrue(a.vuoto); XCTAssertTrue(Migrazione.serve(a), "si può riprovare")
        }
        XCTAssertEqual(Migrazione.applica(["trovato": false], a: a), .nonServe); XCTAssertFalse(Migrazione.serve(a))
    }

    // MARK: filmati

    func testFilmatiPerEsercizio() throws {
        let f = Filmati(radice: cartella.appendingPathComponent("f")); XCTAssertEqual(f.elenco("back_squat"), [])
        func ripresa(_ t: String) throws -> URL {
            let u = cartella.appendingPathComponent(UUID().uuidString); try t.write(to: u, atomically: true, encoding: .utf8); return u
        }
        let ieri = Date(timeIntervalSince1970: 1_700_000_000); let a = try f.aggiungi("back_squat", da: ripresa("uno"), quando: ieri)
        let b = try f.aggiungi("back_squat", da: ripresa("due!"), quando: ieri)
        XCTAssertNotEqual(a.id, b.id, "due riprese nello stesso istante non si sovrascrivono"); XCTAssertEqual(f.elenco("back_squat").map(\.id), [b.id, a.id])
        XCTAssertEqual(b.byte, 4); XCTAssertEqual(a.data, ieri)
        XCTAssertFalse(f.elimina("deadlift", a)); XCTAssertTrue(f.elimina("back_squat", a)); XCTAssertEqual(f.elenco("back_squat").map(\.id), [b.id])
        for n in ["", "../x", "a/b", "è"] { XCTAssertThrowsError(try f.aggiungi(n, da: ripresa("x"))); XCTAssertEqual(f.elenco(n), []) }
    }

    // MARK: Garmin

    func testRichiestaAlWorker() {
        let r = GarminWorker.richiesta(indirizzo: "https://esempio.invalid", token: "prova", intervallo: ["from": "2026-12-01", "to": "2026-12-07"])
        XCTAssertEqual(r?.httpBody.map { String(decoding: $0, as: UTF8.self) }, #"{"from":"2026-12-01","to":"2026-12-07"}"#)
        XCTAssertEqual(r?.url?.absoluteString, "https://esempio.invalid/api/garmin/sync"); XCTAssertEqual(r?.httpMethod, "POST")
        XCTAssertEqual(r?.value(forHTTPHeaderField: "Authorization"), "Bearer prova")
        XCTAssertNil(GarminWorker.richiesta(indirizzo: "http://esempio.invalid", token: "prova", intervallo: [:]))
        XCTAssertNil(GarminWorker.richiesta(indirizzo: "https://esempio.invalid", token: "", intervallo: [:]))
    }
    func testCollegamentoNelCodiceQR() {
        let c = CollegamentoQR(indirizzo: "https://esempio.invalid", token: "prova-1"); XCTAssertEqual(c.testo.flatMap(CollegamentoQR.init(testo:)), c)
        XCTAssertEqual(c.host, "esempio.invalid")
        for t in [
            "", "https://esempio.invalid", "{}", #"{"tipo":"altro","indirizzo":"https://a.invalid","token":"x"}"#,
            #"{"tipo":"palestra-garmin-1","indirizzo":"http://a.invalid","token":"x"}"#,
            #"{"tipo":"palestra-garmin-1","indirizzo":"https://a.invalid","token":""}"#,
            #"{"tipo":"palestra-garmin-1","indirizzo":"https://a.invalid","token":"a b"}"#
        ] { XCTAssertNil(CollegamentoQR(testo: t), t) }
    }
}
