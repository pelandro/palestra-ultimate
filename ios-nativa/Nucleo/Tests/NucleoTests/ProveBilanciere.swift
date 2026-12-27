import XCTest

@testable import Nucleo

/// Il tracker del bilanciere contro scene finte di cui si conosce la verità (vedi `Scena`), piccole per restare veloci.
final class ProveBilanciere: XCTestCase {
    private func piccola() -> Scena { var s = Scena(); s.larghezza = 270; s.altezza = 480; s.campo = 34; s.posa = 1.0 / 240; s.rumore = 4; return s }
    private func segui(_ sc: Scena, fps: Double, fino: Double, buco: ClosedRange<Double>? = nil) -> (Analisi?, Livella) {
        let f = sc.fondo(), liv = Livella(larghezza: sc.larghezza, altezza: sc.altezza, campo: sc.campo, gravita: sc.gravita); var ins: Inseguitore?;
        var c: [Campione] = []
        for i in 0..<Int(fino * fps) {
            let t = Double(i) / fps; let px = buco?.contains(t) == true ? f.map { UInt8($0) } : sc.fotogramma(t, f, numero: i)
            px.withUnsafeBufferPointer { b in
                let q = Quadro(byte: b.baseAddress!, larghezza: sc.larghezza, altezza: sc.altezza, passo: sc.larghezza)
                if ins == nil {
                    let m = sc.moto(0), p = sc.proietta(m.x, m.y, m.z); let trovato = RicercaDisco.disco([QuadroPiccolo(q)], tocco: (p.x + 8, p.y - 6));
                    XCTAssertNotNil(trovato)
                    ins = Inseguitore(livella: liv, disco: RicercaDisco.parti(q, liv, trovato!))
                }
                let p = ins!.segui(q, tempo: t); c.append(Campione(tempo: t, disco: p.disco, perso: p.perso, fiducia: p.fiducia))
            }
        }
        return (Analisi(c, raggio: sc.raggio, inclinazione: liv.beccheggio), liv)
    }

    func testMisuraUnaSalitaDaTelefonoInclinato() {
        var sc = piccola(); sc.beccheggio = 8; sc.rollio = 4; sc.altezzaTelefono = 0.5;
        let s = SerieFinta(salite: [0.9], giu: 0.5, sosta: 0.1, alta: 0.2, inizio: 0.1); sc.moto = s.moto
        let (a, liv) = segui(sc, fps: 60, fino: 1.9); XCTAssertEqual(liv.beccheggio ?? 0, 8, accuracy: 0.01); XCTAssertEqual(liv.rollio ?? 0, 4, accuracy: 0.2)
        guard let r = a?.misura.ripetizioni.first else { return XCTFail("nessuna ripetizione") }
        let vera = Analisi(campioni(1.9, fps: 240, tremolio: 0) { s.altezza($0).y }, raggio: 0.225)!.misura.ripetizioni[0]  // lo stesso metodo sul movimento vero
        XCTAssertEqual(a!.misura.ripetizioni.count, 1); XCTAssertEqual(r.corsa, 0.6, accuracy: 0.02); XCTAssertEqual(r.media, vera.media, accuracy: 0.05);
        XCTAssertEqual(r.picco, vera.picco, accuracy: 0.08); XCTAssert(r.certa)
        XCTAssertNotNil(r.discesa); XCTAssertEqual(r.discesa ?? 0, 0.45, accuracy: 0.08)
    }
    func testDiscoCopertoNonDaNumeri() {
        var sc = piccola(); sc.moto = SerieFinta(salite: [0.9], giu: 0.4, sosta: 0.1, alta: 0.4, inizio: 0.1).moto
        let (a, _) = segui(sc, fps: 60, fino: 1.9, buco: 0.85...1.1); guard let m = a?.misura else { return XCTFail("nessuna misura") }
        XCTAssert(m.difetti.contains(.coperto)); XCTAssertFalse(m.ripetizioni.contains { $0.certa }); XCTAssertNil(m.calo)
    }

    /// Un colpo di lato o una mano davanti al disco per meno di un decimo di secondo: ritrovato il disco, la posizione deve essere quella vera
    /// (0.75: prima il tracker poteva ripartire spostato, e tenersi l'errore per il resto della serie).
    func testDopoUnaPerditaLaPosizioneTornaGiusta() {
        for coperto in [false, true] {
            var sc = Scena(); sc.larghezza = 270; sc.altezza = 480; sc.campo = 34; sc.posa = 1.0 / 240; sc.rumore = 4; sc.seme = 33
            let s = SerieFinta(salite: [0.8], giu: 0.8, sosta: 0.1, alta: 0.1, inizio: 0.1)
            sc.moto = { t in (!coperto && t > 0.48 && t < 0.53 ? 0.0585 : 0, s.altezza(t).y, 0, 0) }
            let f = sc.fondo(), liv = Livella(larghezza: sc.larghezza, altezza: sc.altezza, campo: sc.campo, gravita: sc.gravita)
            var ins: Inseguitore?, errori: [Double] = [], persi = 0
            for i in 0..<70 {
                let t = Double(i) / 60, m = sc.moto(t), p = sc.proietta(m.x, m.y, m.z); var px = sc.fotogramma(t, f, numero: i)
                if coperto, t > 0.48, t < 0.56 {
                    let r = Int(sc.fuoco * 0.225 / 3)
                    for y in (Int(p.y) - r)..<(Int(p.y) + r) { for x in (Int(p.x) - r)..<(Int(p.x) + r / 2) { px[y * sc.larghezza + x] = 150 } }
                }
                px.withUnsafeBufferPointer { b in
                    let q = Quadro(byte: b.baseAddress!, larghezza: sc.larghezza, altezza: sc.altezza, passo: sc.larghezza)
                    if ins == nil {
                        ins = Inseguitore(livella: liv, disco: RicercaDisco.parti(q, liv, RicercaDisco.disco([QuadroPiccolo(q)], tocco: (p.x, p.y))!))
                    }
                    let r = ins!.segui(q, tempo: t), v = liv.raddrizza(p.x, p.y); guard t > 0.75 else { return }
                    if r.perso { persi += 1 } else { errori.append(hypot(r.disco.x - v.x, r.disco.y - v.y) / r.disco.raggioY) }
                }
            }
            XCTAssertEqual(persi, 0, "coperto \(coperto)"); XCTAssertLessThan(errori.max() ?? 1, 0.03, "coperto \(coperto)")
        }
    }

    // ---- solo i calcoli, su posizioni inventate
    private func campioni(_ fine: Double, fps: Double = 120, irregolare: Bool = false, tremolio: Double = 0.3, _ y: (Double) -> Double) -> [Campione] {
        var t = 0.0, o: [Campione] = [], i = 0
        while t < fine {
            let e = sin(Double(i) * 12.9898) * tremolio;
            o.append(Campione(tempo: t, disco: Disco(x: 0, y: y(t) * 400 + e, raggioX: 90, raggioY: 90), perso: false, fiducia: 1)); i += 1;
            t += 1 / fps * (irregolare && i % 7 == 0 ? 3 : 1)
        }
        return o
    }
    func testSerieCheRallenta() {
        let s = SerieFinta(salite: [0.8, 0.85, 0.95, 1.1, 1.3]); let a = Analisi(campioni(s.fine, irregolare: true) { s.altezza($0).y }, raggio: 0.225)!;
        let r = a.misura.ripetizioni
        XCTAssertEqual(r.count, 5); XCTAssertEqual(a.misura.qualita, .buona); for (x, y) in zip(r, r.dropFirst()) { XCTAssertGreaterThan(x.media, y.media) }
        for x in r {
            XCTAssertEqual(x.corsa, 0.6, accuracy: 0.01); XCTAssertEqual(x.discesa ?? 0, 0.95, accuracy: 0.12); XCTAssertGreaterThanOrEqual(x.picco, x.media);
            XCTAssertGreaterThanOrEqual(x.propulsiva, x.media - 0.02)
        }
        XCTAssertEqual(a.misura.calo ?? 0, 1 - 0.8 / 1.3, accuracy: 0.04); XCTAssertEqual(r[4].puntoLento ?? 0, 0.5, accuracy: 0.25)
        XCTAssertLessThan(a.misura.margine, 0.03)
    }
    func testLaStradaDiversaSiVede() {
        // cinque salite: tutte curve di 2 cm nello stesso modo, la quarta scappa in avanti di altri 5 a metà strada; la quinta parte 6 cm più avanti
        let s = SerieFinta(salite: [0.9, 0.95, 1.0, 1.1, 1.2])
        func x(_ t: Double) -> Double {
            let y = s.altezza(t).y, u = (y - s.base) / s.corsa; var q = s.inizio, n = 0
            for d in s.salite { q += s.giu + s.sosta + d + s.alta; if t < q { break }; n += 1 }
            let curva: Double = 0.02 * sin(.pi * u), fuga: Double = n == 3 ? 0.05 * sin(.pi * u) : 0, passo: Double = n == 4 ? 0.06 : 0
            return curva + fuga + passo
        }
        let c = campioni(s.fine) { s.altezza($0).y }.map { k in
            var m = k; m.disco.x = x(k.tempo) * 400 + sin(k.tempo * 991) * 0.3; return m
        }
        let m = Analisi(c, raggio: 0.225, inclinazione: 0)!.misura, d = m.ripetizioni.map { $0.diversa ?? -1 }; XCTAssertEqual(d.count, 5)
        XCTAssertEqual(d[3], 0.05, accuracy: 0.006); for i in [0, 1, 2, 4] { XCTAssertLessThan(d[i], 0.006) }
        XCTAssertEqual(m.ripetizioni[0].lato, 0.02, accuracy: 0.004); XCTAssertEqual(m.ripetizioni[3].lato, 0.07, accuracy: 0.005);
        XCTAssertEqual(m.verticale, true)
        let due = SerieFinta(salite: [0.9, 1]); let b = Analisi(campioni(due.fine) { due.altezza($0).y }, raggio: 0.225)!.misura
        XCTAssertNil(b.ripetizioni[0].diversa); XCTAssertEqual(b.verticale, false)  // con due non si sa quale sia quella diversa
    }
    func testSoloLeSaliteVere() {
        // tolto dai supporti di 5 cm, un accenno di 20, tre ripetizioni da 50, un quasi arresto a metà dell'ultima, poi riappoggiato
        let punti: [(Double, Double)] = [
            (0, 1.3), (0.5, 1.3), (0.8, 1.35), (1.8, 1.35), (2.6, 0.85), (3.3, 1.35), (3.8, 1.35), (4.6, 0.85), (5.4, 1.35), (5.9, 1.35), (6.2, 1.15),
            (6.5, 1.35), (7.0, 1.35), (7.8, 0.85), (8.3, 1.08), (8.6, 1.082), (9.2, 1.35), (10, 1.35), (10.3, 1.3), (11, 1.3)
        ]
        func y(_ t: Double) -> Double {
            guard let i = punti.lastIndex(where: { $0.0 <= t }), i + 1 < punti.count else { return punti.last!.1 }
            let (a, b) = (punti[i], punti[i + 1]); let u = (t - a.0) / (b.0 - a.0); return a.1 + (b.1 - a.1) * (u - sin(2 * .pi * u) / (2 * .pi))
        }
        let r = Analisi(campioni(11, y), raggio: 0.225)!.misura.ripetizioni; XCTAssertEqual(r.count, 3);
        XCTAssertEqual(r.last?.salita ?? 0, 1.3, accuracy: 0.15)
        XCTAssertEqual(r.last?.puntoLento ?? 0, 0.46, accuracy: 0.05)
    }
    func testStaccoTelefonoMossoEVideoRotto() {
        let s = SerieFinta(salite: [1.0, 1.2], dalBasso: true); let c = campioni(s.fine) { s.altezza($0).y }; let a = Analisi(c, raggio: 0.225)!
        XCTAssertEqual(a.misura.ripetizioni.count, 2); XCTAssertNil(a.misura.ripetizioni[0].discesa); XCTAssertNotNil(a.misura.ripetizioni[1].discesa)
        // il telefono scivola di 30 pixel: la misura si corregge e lo dice
        let scivola = c.map { k in
            var m = k; m.disco.y += 30 * k.tempo / s.fine; return m
        }; let sfondo = stride(from: 0, through: s.fine, by: 0.1).map { Spostamento(tempo: $0, x: 0, y: 30 * $0 / s.fine) }
        let b = Analisi(scivola, raggio: 0.225, sfondo: sfondo)!; XCTAssert(b.misura.difetti.contains(.mosso));
        XCTAssertEqual(b.misura.ripetizioni[0].corsa, a.misura.ripetizioni[0].corsa, accuracy: 0.003)
        XCTAssertNil(Analisi([], raggio: 0.225)); XCTAssertNil(Analisi(Array(c.prefix(5)), raggio: 0.225)); XCTAssertNil(Analisi(c, raggio: 0))
        XCTAssertEqual(Analisi(campioni(4) { _ in 1 }, raggio: 0.225)?.misura.ripetizioni.count, 0)  // bilanciere fermo: nessuna ripetizione inventata
        let pochi = Analisi(campioni(s.fine, fps: 20) { s.altezza($0).y }, raggio: 0.225)!; XCTAssertEqual(pochi.misura.qualita, .scarsa)
    }
    func testLivellaAndataERitorno() {
        for g in [(0.1, 0.98, -0.17), (0.99, 0.05, 0.1), (0.0, 1.0, 0.0)] {
            let l = Livella(larghezza: 1920, altezza: 1080, campo: 65, gravita: g)
            for p in [(100.0, 200.0), (960, 540), (1800, 900)] {
                let r = l.raddrizza(p.0, p.1), q = l.fotogramma(r.x, r.y); XCTAssertEqual(q.x, p.0, accuracy: 1e-6); XCTAssertEqual(q.y, p.1, accuracy: 1e-6)
            }
        }
        // telefono in verticale: nel sensore il basso è verso destra, e «su» deve restare su
        let l = Livella(larghezza: 1920, altezza: 1080, giu: (1, 0)); XCTAssertGreaterThan(l.raddrizza(300, 540).y, l.raddrizza(1500, 540).y);
        XCTAssertNil(l.beccheggio)
    }
    func testSchedaDellaRipresaSeNeVaConLei() throws {
        let c = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), f = Filmati(radice: c);
        defer { try? FileManager.default.removeItem(at: c) }
        let u = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID().uuidString).mov"); try Data([1]).write(to: u);
        let v = try f.aggiungi("squat", da: u)
        XCTAssertEqual(f.scheda(v), SchedaRipresa()); var s = SchedaRipresa(campo: 65, gravita: [0, 1, 0]); s.kg = 100
        let g = SerieFinta(salite: [0.8, 1]); s.misura = Analisi(campioni(g.fine) { g.altezza($0).y }, raggio: 0.225)!.misura; try f.scrivi(s, v)
        XCTAssertEqual(f.scheda(v), s); XCTAssertEqual(f.elenco("squat").count, 1); XCTAssert(f.elimina("squat", v))
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: c.appendingPathComponent("squat").path).count, 0)
    }
}
