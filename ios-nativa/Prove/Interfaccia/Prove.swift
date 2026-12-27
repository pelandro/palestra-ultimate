import XCTest

/// Le prove nel simulatore: l'app vera, con dati inventati (motore/prove/dati.mjs). Le foto finiscono nella cartella FOTO.
/// Variabili (dal flusso, con il prefisso TEST_RUNNER_): DATI, DATI_SEDUTA (con una seduta in corso), DATI_VELOCITA (una
/// seduta di solo squat, da filmare), FOTO, SERIE (nome della serie di foto).
@MainActor class Base: XCTestCase {
    let app = XCUIApplication()
    var ambiente: [String: String] { ProcessInfo.processInfo.environment }

    override func setUp() async throws { continueAfterFailure = false }

    func apri(_ prova: String, seduta: Bool = false, filmati: Bool = false, ripresa: Bool = false, _ argomenti: [String] = []) {
        app.launchEnvironment = [
            "PROVA": prova, "DATI": ambiente[ripresa ? "DATI_VELOCITA" : seduta ? "DATI_SEDUTA" : "DATI"] ?? "", "ANIMAZIONI": "no",
            "FILMATI": filmati ? "si" : "no", "RIPRESA": ripresa ? "si" : "no"
        ]
        app.launchArguments = argomenti + (ambiente["TESTO"].map { ["-UIPreferredContentSizeCategoryName", $0] } ?? [])
        app.launch()
        XCTAssert(app.tabBars.firstMatch.waitForExistence(timeout: filmati || ripresa ? 120 : 30) || app.buttons["fatta"].exists, "l'app non è partita")
    }
    /// Come un collegamento toccato altrove: l'app resta aperta (`app.open` la riavvierebbe ogni volta).
    func vai(_ via: String) {
        XCUIDevice.shared.system.open(URL(string: "palestra://\(via)")!); _ = app.wait(for: .runningForeground, timeout: 5); pausa(0.8)
        if !app.staticTexts.firstMatch.exists {
            print("VUOTA per un momento: \(via)"); XCTAssert(app.staticTexts.firstMatch.waitForExistence(timeout: 6), "\(via): schermata vuota"); pausa(0.4)
        }
    }
    func pausa(_ s: Double) { Thread.sleep(forTimeInterval: s) }
    /// Una misura dal video dura quanto il Mac è occupato: si aspetta finché va avanti, si scrive quanto ci mette, e se non arriva resta una foto.
    func arriva(_ e: XCUIElement, _ che: String, entro: Double = 240, file: StaticString = #filePath, line: UInt = #line) {
        let da = Date(); while !e.exists, Date().timeIntervalSince(da) < entro { pausa(2) }
        let secondi = Int(Date().timeIntervalSince(da)); print("ATTESA \(che): \(secondi) s, \(e.exists ? "arrivato" : "NON arrivato")")
        if !e.exists {
            foto("manca-\(che)"); let scritte = app.staticTexts.allElementsBoundByIndex.prefix(25).map(\.label)
            XCTFail("\(che) non è arrivato in \(secondi) secondi. Sullo schermo: \(scritte)", file: file, line: line)
        }
    }
    func foto(_ nome: String) {
        guard let c = ambiente["FOTO"] else { return }
        try? XCUIScreen.main.screenshot().pngRepresentation.write(
            to: URL(fileURLWithPath: c).appendingPathComponent("\(ambiente["SERIE"] ?? "base")-\(nome).png"))
    }
    func sano(_ dove: String) {
        for t in ["Qualcosa non va", "Non riesco ad aprire questa schermata", "Schermata non trovata"] {
            XCTAssertFalse(app.staticTexts[t].exists, "\(dove): \(t)")
        }
    }
    func tocca(_ e: XCUIElement, _ nome: String, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssert(e.waitForExistence(timeout: 6), "manca «\(nome)»", file: file, line: line)
        for _ in 0..<6 where !e.isHittable { app.swipeUp(velocity: .slow) }
        e.tap()
    }
    func testo(_ inizio: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", inizio)).firstMatch }
    func riprendi() {
        tocca(testo("Altre azioni: "), "Altre azioni"); tocca(app.buttons["Analizza la serie con un video"], "Analizza la serie con un video")
    }
    lazy var dati: [String: Any] =
        ambiente["DATI"].flatMap { FileManager.default.contents(atPath: $0) }.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]
    func id(_ archivio: String, _ dove: (([String: Any]) -> Bool) = { _ in true }) -> String {
        ((dati[archivio] as? [[String: Any]])?.first(where: dove)?["id"] as? String) ?? ""
    }
}

final class Schermate: Base {
    /// L'analisi di un video in chiaro e con il testo grande: in scuro la percorre già `Flussi`.
    func testAnalisi() throws {
        try XCTSkipIf(ambiente["PRINCIPALI"] == nil, "già in Flussi"); apri("demo", ripresa: true); tocca(app.buttons["riprendi"], "Riprendi"); pausa(0.8)
        riprendi(); let quadro = app.descendants(matching: .any)["fotogramma"]
        XCTAssert(quadro.waitForExistence(timeout: 20), "la scelta del disco non si è aperta"); pausa(3); foto("analisi-1-disco")
        if quadro.label != "Disco indicato" { quadro.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.297)).tap(); pausa(2) }
        tocca(app.buttons["Analizza"], "Analizza"); arriva(testo("Più veloce"), "misura"); pausa(1.5); foto("analisi-2-esito")
        for i in 3...8 { app.swipeUp(velocity: .slow); pausa(0.8); foto("analisi-\(i)") }
        tocca(app.buttons["Altro"], "Altro"); tocca(app.buttons["Quanto fidarsi"], "Quanto fidarsi"); pausa(1); foto("analisi-9-fidarsi"); app.swipeUp()
        pausa(0.8); foto("analisi-10-fidarsi")
    }
    /// Ogni schermata si apre e si fotografa. In chiaro e con il testo grande bastano le principali (PRINCIPALI): cambiano solo colori e misure.
    func testTutte() {
        apri("demo")
        let scheda = id("programs") { $0["isCurrent"] as? Bool == true }, seduta = id("workouts") { $0["status"] as? String == "completata" },
            torneo = id("events") { $0["type"] as? String == "torneo" }, proposta = id("proposals") { $0["status"] as? String == "in_revisione" }
        let vie = [
            "oggi", "calendario", "calendario/settimana/\(oggi)", "calendario/mese", "calendario/elenco", "attivita/nuova", "attivita/\(torneo)", "schede",
            "schede/\(scheda)", "schede/\(scheda)/modifica", "schede/\(scheda)/progressione", "schede/\(scheda)/resoconto", "schede/guidata", "schede/claude",
            "schede/importa",
            "esercizi", "esercizi/pull_up", "esercizi/nuovo", "progressi", "progressi/esercizi", "progressi/confronto", "progressi/recupero", "progressi/test",
            "seduta/\(seduta)", "profilo", "profilo/dati", "profilo/impostazioni", "profilo/backup", "profilo/garmin", "profilo/promemoria",
            "calendario/giorno/\(oggi)", "calendario/riepilogo/\(oggi)", "schede/claude/proposta/\(proposta)"
        ]
        let principali: Set = [
            "oggi", "calendario", "attivita/nuova", "schede", "schede/\(scheda)", "schede/\(scheda)/modifica", "schede/guidata", "esercizi/pull_up",
            "progressi", "progressi/recupero", "seduta/\(seduta)", "profilo/impostazioni"
        ]
        for (i, v) in vie.enumerated() where ambiente["PRINCIPALI"] == nil || principali.contains(v) {
            vai(v); sano(v)
            let nome =
                String(format: "%02d-", i)
                + v.split(separator: "/").map { $0.count > 14 || $0.contains("2026") || $0.contains("2027") ? "x" : String($0) }.joined(separator: "-")
            foto(nome)
            if ["oggi", "schede/\(scheda)", "progressi", "progressi/recupero", "profilo/impostazioni"].contains(v) {
                app.swipeUp(); pausa(0.5); foto(nome + "-sotto"); app.swipeDown()
            }
        }
    }
    func testPrimoAvvio() {
        apri("vuoto"); sano("primo avvio"); foto("vuoto-oggi")
        for t in ["Calendario", "Schede", "Progressi", "Profilo"] { app.tabBars.buttons[t].tap(); pausa(0.6); sano(t); foto("vuoto-\(t.lowercased())") }
    }
    /// Il controllo di accessibilità di sistema sulle schermate principali.
    func testAccessibilita() throws {
        apri("demo")
        for v in ["oggi", "calendario", "schede", "progressi", "profilo"] {
            vai(v)
            try app.performAccessibilityAudit(for: [.sufficientElementDescription, .trait, .hitRegion, .elementDetection]) { p in
                print("ACCESSIBILITA \(v): \(p.compactDescription) — \(p.element?.label ?? "?")")
                return p.auditType == .hitRegion || p.auditType == .elementDetection  // le aree estese dei segni ⓘ non si vedono dal controllo: si riportano e basta
            }
        }
    }
    private var oggi: String { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f.string(from: .now) }
}

final class Flussi: Base {
    /// Dall'apertura alla fine della seduta: serie, recupero, annulla, chiusura, e i dati ci sono ancora dopo aver chiuso l'app.
    func testSeduta() {
        apri("demo", seduta: true)
        tocca(app.buttons["riprendi"], "Riprendi"); foto("seduta-1")
        // fatica, copia, nota e disagio stanno dietro un tasto solo, che si chiude da dove si è aperto
        tocca(app.buttons["altro-serie"], "Altro"); pausa(0.5); foto("seduta-1-altro"); app.buttons["altro-serie"].tap(); pausa(0.4)
        tocca(app.buttons["fatta"], "Fatta"); pausa(0.8); foto("seduta-2-recupero")
        XCTAssert(app.buttons["recupero"].exists, "il recupero non è partito")
        XCTAssert(testo("1 serie fatte su").exists, "la serie non risulta fatta")
        app.buttons["Aggiungi 15 secondi"].tap()
        app.buttons["recupero"].tap(); pausa(0.8); foto("seduta-3-recupero-grande")
        tocca(app.buttons["Salta il recupero"], "Salta il recupero"); pausa(0.6)
        XCTAssertFalse(app.buttons["recupero"].exists, "il recupero non si è chiuso")
        // un numero scritto a mano resta, anche se si conferma con «Fatta» senza chiudere la tastiera
        tocca(app.buttons["fatta"], "Fatta"); pausa(0.8)
        // l'app si chiude e si riapre: la seduta è dov'era
        app.terminate(); app.launchEnvironment["PROVA"] = "resta"; app.launch()
        tocca(app.buttons["riprendi"], "Riprendi dopo la chiusura")
        XCTAssert(testo("2 serie fatte su").waitForExistence(timeout: 5), "la seconda serie si è persa")
        tocca(app.buttons["termina"], "Termina"); pausa(0.8); foto("seduta-4-fine")
        if app.alerts.firstMatch.exists { app.alerts.buttons.element(boundBy: 1).tap(); pausa(0.8) }
        if app.buttons["7"].exists { app.buttons["7"].tap() }
        tocca(app.buttons["salva"], "Salva"); pausa(1); foto("seduta-5-riepilogo"); sano("fine seduta")
    }
    /// Aggiungere, modificare ed eliminare un'attività, con «Annulla».
    func testAttivita() {
        apri("demo"); vai("attivita/nuova")
        // i minuti scritti a mano arrivano anche toccando subito «Salva», con la tastiera ancora aperta
        let minuti = app.textFields["Durata in minuti"]; tocca(minuti, "Durata"); minuti.typeText("95"); foto("attivita-1")
        tocca(app.buttons["salva"], "Salva"); pausa(0.8); sano("attività salvata"); foto("attivita-2")
        XCTAssert(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS '95'")).firstMatch.exists, "i minuti scritti si sono persi")
        XCTAssert(app.buttons["Modifica"].exists, "dopo Salva non si vede l'attività")
    }
    /// L'editor, arrivandoci con i tocchi: cambiare il nome, salvare, ritrovarlo; uscire senza salvare chiede conferma.
    func testScheda() {
        apri("demo"); app.tabBars.buttons["Schede"].tap(); tocca(testo("Forza e campo"), "Forza e campo"); tocca(app.buttons["Modifica"], "Modifica")
        scrivi(" due"); foto("editor-tastiera"); tocca(app.buttons["salva"], "Salva"); pausa(1.2); sano("scheda salvata"); foto("editor-salvato")
        XCTAssert(testo("Forza e campo due").waitForExistence(timeout: 6), "il nome nuovo non si vede nella scheda")
        tocca(app.buttons["Modifica"], "Modifica di nuovo"); scrivi(" tre"); fuori()
        tocca(app.alerts.buttons["Resta qui"], "Resta qui"); pausa(0.6); XCTAssert(app.buttons["salva"].exists, "restando, l'editor si è chiuso"); fuori()
        tocca(app.alerts.buttons["Esci senza salvare"], "Esci senza salvare"); pausa(1)
        XCTAssert(testo("Forza e campo due").waitForExistence(timeout: 6), "dopo l'uscita non si torna alla scheda")
        XCTAssertFalse(testo("Forza e campo due tre").exists, "le modifiche lasciate sono state salvate")
        fuori(); XCTAssert(testo("Forza e campo due").waitForExistence(timeout: 6), "l'elenco ha ancora il nome vecchio"); foto("editor-elenco")
    }
    /// Scrive in fondo al primo campo: un tocco al centro metterebbe il cursore prima del testo.
    private func scrivi(_ t: String) {
        let c = app.textFields.firstMatch; XCTAssert(c.waitForExistence(timeout: 6), "manca il campo del nome")
        c.coordinate(withNormalizedOffset: CGVector(dx: 0.99, dy: 0.5)).tap(); c.typeText(t); pausa(0.5)
    }
    private func fuori() { app.navigationBars.buttons.element(boundBy: 0).tap(); pausa(1) }
    /// Il diario: un pannello, un tocco per voce, e il valore resta.
    func testDiario() {
        apri("demo"); tocca(testo("Come stai oggi?"), "Come stai oggi?"); pausa(1); foto("diario")
        XCTAssert(app.buttons["salva"].exists || app.buttons["chiudi-foglio"].exists, "il pannello non si è aperto")
        app.buttons["chiudi-foglio"].tap(); pausa(0.8); sano("diario chiuso"); XCTAssert(app.tabBars.firstMatch.isHittable, "il pannello è rimasto aperto")
    }
    /// I filmati: l'elenco, due riprese affiancate, la velocità misurata davvero su un disco che si conosce, e senza fotocamera un messaggio.
    func testFilmati() {
        apri("demo", filmati: true); vai("esercizi/back_squat"); let riga = testo("Filmati")
        for _ in 0..<8 where !riga.isHittable { app.swipeUp(velocity: .slow) }
        tocca(riga, "Filmati"); XCTAssert(app.buttons["Riprendi"].waitForExistence(timeout: 6), "l'elenco dei filmati non si è aperto"); pausa(1.5)
        foto("filmati-1"); XCTAssertGreaterThanOrEqual(app.cells.count, 2, "le due riprese non ci sono"); app.cells.firstMatch.tap(); pausa(1.5)
        foto("filmati-2-ripresa"); tocca(app.buttons["Analizza"], "Analizza")
        let quadro = app.descendants(matching: .any)["fotogramma"]; XCTAssert(quadro.waitForExistence(timeout: 15), "la scelta del disco non si è aperta");
        pausa(3)
        print("DISCO proposto da solo: \(quadro.label)"); foto("filmati-3-disco")
        if quadro.label != "Disco indicato" { quadro.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.297)).tap(); pausa(2) }
        XCTAssertEqual(quadro.label, "Disco indicato"); foto("filmati-4-vicino"); tocca(app.buttons["Analizza"], "Analizza la ripresa")
        let veloce = testo("Più veloce"); arriva(veloce, "misura"); pausa(1); foto("filmati-5-velocita")
        print("VELOCITÀ \(veloce.label) | \(testo("Ultima").label) | \(testo("Calo").label) | \(testo("Misura ").label)")
        // 50 centimetri in 0,8 secondi: tra l'inizio e la fine della salita, come li contano gli studi, 0,67 m/s
        XCTAssert(["0,66", "0,67", "0,68", "0,69"].contains { veloce.label.contains($0) }, "velocità sbagliata: \(veloce.label)")
        // la figura disegnata piega il ginocchio fino a circa 125 gradi: l'app lo dice arrotondato, come stima
        app.swipeUp(); pausa(0.8); foto("filmati-6-video"); let ginocchio = app.buttons["Ginocchio"]
        for _ in 0..<3 where !ginocchio.isHittable { app.swipeUp(velocity: .slow) }
        tocca(ginocchio, "Ginocchio"); pausa(0.8); foto("filmati-6-ginocchio"); let seconda = testo("Ripetizione 2")
        for _ in 0..<8 where !seconda.isHittable { app.swipeUp(velocity: .slow) }
        tocca(seconda, "Ripetizione 2"); pausa(0.8)
        XCTAssert(testo("Salita").exists, "i dettagli della ripetizione non si aprono"); XCTAssertFalse(testo("Ripetizione 3").exists, "ripetizioni di troppo")
        app.swipeUp(velocity: .slow); pausa(0.6); foto("filmati-7-ripetizioni"); let gesto = testo("Ginocchio, massima piega");
        print("GESTO \(gesto.exists ? gesto.label : "–")")
        XCTAssert(["120°", "125°", "130°"].contains { gesto.label.contains($0) }, "l'angolo del ginocchio non torna"); fuori(); fuori()
        XCTAssert(app.buttons["Riprendi"].waitForExistence(timeout: 6), "non si torna all'elenco"); foto("filmati-8-elenco");
        XCTAssert(testo("2 ripetizioni").exists, "l'elenco non dice che cosa si è misurato"); app.cells.element(boundBy: 1).tap()
        pausa(1); tocca(app.buttons["Con quale confrontarla"], "Con quale confrontarla"); pausa(0.8)
        let anno = Calendar.current.component(.year, from: Date().addingTimeInterval(-86_400 * 2))
        tocca(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "\(anno)")).firstMatch, "l'altra ripresa"); pausa(1); foto("filmati-9-confronto")
        tocca(app.buttons["Insieme"], "Insieme"); XCTAssert(app.buttons["Insieme"].waitForExistence(timeout: 15), "finita la ripresa il pulsante non torna");
        fuori()
        // una ripresa analizzata si apre sui risultati; il video si può togliere e i numeri restano
        app.cells.firstMatch.tap(); XCTAssert(veloce.waitForExistence(timeout: 10), "l'analisi fatta non si riapre da sola");
        let solo = testo("Tieni solo i risultati")
        for _ in 0..<12 where !solo.isHittable { app.swipeUp() }
        foto("filmati-10-in-fondo"); tocca(solo, "Tieni solo i risultati"); tocca(app.buttons["Elimina il video"], "Elimina il video"); pausa(1.2)
        XCTAssertFalse(solo.exists, "il video risulta ancora tenuto"); XCTAssert(testo("Ripetizione 2").exists, "con il video se ne sono andati i numeri")
        foto("filmati-11-solo-risultati"); fuori();
        let senza = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "solo risultati")).firstMatch
        XCTAssert(senza.waitForExistence(timeout: 6), "l'elenco non dice che il video non c'è più"); foto("filmati-12-elenco")
        app.buttons["Riprendi"].tap(); XCTAssert(app.alerts.firstMatch.waitForExistence(timeout: 6), "senza fotocamera non dice niente")
        app.alerts.buttons.firstMatch.tap(); tocca(app.buttons["Fine"], "Fine"); pausa(1); sano("filmati chiusi")
        XCTAssert(testo("Filmati").exists, "chiusi i filmati non si torna all'esercizio"); vai("progressi/esercizio/back_squat");
        let v = testo("Velocità del bilanciere")
        for _ in 0..<8 where !v.isHittable { app.swipeUp(velocity: .slow) }
        XCTAssert(v.exists, "la velocità non è nel diario"); foto("filmati-diario")
    }
    /// Tutto il giro con una serie vera: dalla seduta si riprende, si misura, si segna la serie, il peso delle altre sale con un tocco, e la
    /// serie dopo parte da sola perché il disco è nello stesso posto. La ripresa è finta (Prova.swift), l'analisi e le regole sono quelle vere.
    func testConsiglio() {
        apri("demo", ripresa: true); tocca(app.buttons["riprendi"], "Riprendi"); pausa(0.8); riprendi()
        let quadro = app.descendants(matching: .any)["fotogramma"]; XCTAssert(quadro.waitForExistence(timeout: 20), "la scelta del disco non si è aperta")
        pausa(3); if quadro.label != "Disco indicato" { quadro.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.297)).tap(); pausa(2) }
        tocca(app.buttons["Analizza"], "Analizza"); let consiglio = app.descendants(matching: .any)["consiglio"]
        arriva(testo("Più veloce"), "misura"); arriva(consiglio, "consiglio", entro: 20); pausa(1); foto("consiglio-1"); print("CONSIGLIO \(consiglio.label)")
        let segna = testo("Segna la serie: 80 kg × 4"); XCTAssert(segna.exists, "la serie non si può segnare da qui"); tocca(app.buttons["8"], "Fatica 8")
        pausa(1); tocca(segna, "Segna la serie"); pausa(1); foto("consiglio-2-segnata"); print("CONSIGLIO \(consiglio.label)")
        let usa = testo("Usa 82,5 kg"); tocca(usa, "Usa 82,5 kg"); pausa(1); foto("consiglio-3-applicato")
        XCTAssertFalse(usa.exists, "il peso applicato si propone ancora");
        XCTAssert(app.buttons["Torna al peso di prima"].exists, "non si può tornare indietro")
        app.swipeUp(); pausa(0.8); foto("consiglio-4-sotto"); let come = testo("Come ti muovi")
        for _ in 0..<4 where !come.isHittable { app.swipeUp(velocity: .slow) }
        foto("consiglio-5-esecuzione"); XCTAssert(come.exists, "manca come ti muovi"); app.swipeUp(); pausa(0.8); foto("consiglio-6-strade")
        app.swipeUp(); pausa(1.5); foto("consiglio-7-partenze"); tocca(app.buttons["Fine"], "Fine"); pausa(1.5); sano("ritorno alla seduta")
        XCTAssert(testo("1 serie fatte su").waitForExistence(timeout: 6), "la serie segnata dal video non è nella seduta"); foto("consiglio-8-seduta")
        // la serie dopo: stesso disco nello stesso posto, nessuna domanda
        riprendi(); arriva(testo("Ho seguito lo stesso disco"), "seconda-misura"); pausa(1)
        foto("consiglio-9-seconda"); XCTAssert(testo("Segna la serie: 82,5 kg").exists, "la seconda serie non ha il peso nuovo")
        tocca(app.buttons["Fine"], "Fine"); pausa(1); sano("fine")
    }
    func testNavigazione() {
        apri("demo")
        for t in ["Calendario", "Schede", "Progressi", "Profilo", "Oggi"] {
            app.tabBars.buttons[t].tap(); pausa(0.5); sano(t); XCTAssert(app.tabBars.buttons[t].isSelected, "\(t) non è attiva")
        }
        app.tabBars.buttons["Schede"].tap(); tocca(testo("Forza e campo"), "Forza e campo")
        XCTAssert(app.buttons["Modifica"].waitForExistence(timeout: 6), "la scheda non si è aperta")
        // una scheda dell'app ricorda dov'era, e un secondo tocco riporta all'inizio
        app.tabBars.buttons["Oggi"].tap(); pausa(0.6); app.tabBars.buttons["Schede"].tap(); pausa(0.6)
        XCTAssert(app.buttons["Modifica"].exists, "tornando su Schede si è persa la schermata aperta")
        fuori(); foto("indietro"); XCTAssertFalse(app.buttons["Modifica"].exists, "indietro non chiude la scheda")
        XCTAssert(testo("Forza e campo").exists, "indietro non riporta all'elenco"); sano("indietro")
        tocca(testo("Forza e campo"), "Forza e campo"); XCTAssert(app.buttons["Modifica"].waitForExistence(timeout: 6)); app.tabBars.buttons["Schede"].tap()
        pausa(1); XCTAssertFalse(app.buttons["Modifica"].exists, "il secondo tocco non riporta all'inizio")
        app.tabBars.buttons["Oggi"].tap()
        tocca(app.buttons["Aggiungi: seduta o attività"], "Aggiungi"); pausa(0.8); foto("menu-aggiungi")
    }
    /// I dati della versione precedente (l'involucro web) arrivano nell'app nativa.
    func testPassaggio() {
        apri("vecchia"); sano("passaggio"); foto("passaggio")
        app.tabBars.buttons["Schede"].tap(); XCTAssert(testo("Forza e campo").waitForExistence(timeout: 8), "la scheda della versione precedente non c'è")
    }
    /// La schermata di blocco vera, con la seduta in corso: si vede, e i suoi pulsanti registrano la serie senza aprire l'app.
    func testBlocco() {
        apri("demo", seduta: true); tocca(app.buttons["riprendi"], "Riprendi"); tocca(app.buttons["fatta"], "Fatta"); pausa(1.5)
        let molla = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        XCUIDevice.shared.press(.home); pausa(3); foto("isola")
        blocca(); pausa(2); blocca(); pausa(3)  // spegne e riaccende
        for n in ["Allow", "Always Allow", "Consenti", "Consenti sempre"] where molla.buttons[n].exists && molla.buttons[n].isHittable {
            molla.buttons[n].tap(); pausa(1.5)
        }
        foto("blocco")
        // il conteggio, non il nome dell'esercizio: quale seduta è in corso nei dati di prova dipende dal giorno
        XCTAssert(
            molla.descendants(matching: .any).matching(NSPredicate(format: "label MATCHES '.*1 di [0-9]+ serie.*'")).firstMatch.waitForExistence(timeout: 20),
            "la seduta non è sulla schermata di blocco")
        let salta = molla.buttons["Salta il recupero"], fatta = molla.buttons["Segna la serie fatta"]
        if salta.exists { salta.tap() }
        let comparsa = fatta.waitForExistence(timeout: 30); foto("blocco-fatta"); XCTAssert(comparsa, "dopo «Salta» non compare «Fatta»"); fatta.tap()
        pausa(3); foto("blocco-dopo")
        app.activate(); XCTAssert(testo("2 serie fatte su").waitForExistence(timeout: 20), "«Fatta» dalla schermata di blocco non ha registrato la serie")
        foto("blocco-rientro")
    }
    // il tasto laterale non ha un'interfaccia pubblica: serve solo a questa prova, mai nell'app
    private func blocca() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")) }
}
