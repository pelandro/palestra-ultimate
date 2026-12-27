import XCTest

@testable import Nucleo

/// Il corpo letto dai suoi punti, contro una figura finta di cui si conoscono gli angoli. Quanto sbaglia il riconoscitore vero lo dice il banco
/// di prova sui filmati (docs/ANALISI_VIDEO.md): qui si prova che, dati i punti, i conti sono giusti e che ciò che non si vede non si inventa.
final class ProveMovimento: XCTestCase {
    /// Un omino con i segmenti di lunghezza nota, in metri, visto da una fotocamera girata di `giro` gradi (0 = di lato, 90 = da davanti).
    struct Omino {
        var ripetizioni = 5, giro = 0.0, tremolio = 0.0, fps = 30.0, versoDestra = true, viso = false
        /// Angoli nel punto più basso: gamba e busto rispetto alla verticale, coscia rispetto all'orizzontale (0 = parallela).
        var gamba = 32.0, busto = 40.0, coscia = 5.0
        /// Da davanti: quanto il bacino va verso la propria sinistra e quanto le ginocchia rientrano mentre si sale, in metri.
        var bacino = 0.0, dentro = 0.0
        /// Quanto si scende in ogni ripetizione rispetto alla prima (1 = uguale).
        var quanto: (Int) -> Double = { _ in 1 }
        static let durata = 3.0  // giù 1,2 secondi, fermo 0,2, su 1, fermo 0,6

        static func morbido(_ x: Double) -> Double { let q = max(0, min(1, x)); return q * q * q * (10 - 15 * q + 6 * q * q) }
        /// 0 in piedi, 1 nel punto più basso; e se si sta salendo.
        func fase(_ t: Double) -> (Double, Bool) {
            let u = t - 0.8; guard u > 0, u < Double(ripetizioni) * Self.durata else { return (0, false) }
            let n = Int(u / Self.durata), r = u - Double(n) * Self.durata; return ((Self.morbido(r / 1.2) - Self.morbido((r - 1.4) / 1)) * quanto(n), r > 1.4)
        }
        var fine: Double { 1.6 + Double(ripetizioni) * Self.durata }
        private func caso(_ i: Int, _ k: Int) -> Double { let s = sin(Double(i * 131 + k * 977) * 12.9898) * 43758.5453; return (s - floor(s)) * 2 - 1 }
        func posa(_ i: Int) -> Posa {
            let t = Double(i) / fps, (p, sale) = fase(t), g = gamba * p * .pi / 180, b = busto * p * .pi / 180, c = (90 - (90 - coscia) * p) * .pi / 180
            // nel piano del corpo: x in avanti, y in alto, z verso la propria sinistra
            let kx = 0.43 * sin(g), ky = 0.43 * cos(g), ax = kx - 0.42 * cos(c), ay = ky + 0.42 * sin(c), sx = ax + 0.5 * sin(b), sy = ay + 0.5 * cos(b)
            let spinta = sale ? sin(.pi * p) : 0; var o: [PuntoCorpo: PuntoVisto] = [:]
            let r = giro * .pi / 180, dx = versoDestra ? 1.0 : -1.0
            for (lato, z) in [("S", 1.0), ("D", -1.0)] {
                let punti: [(String, Double, Double, Double)] = [
                    ("spalla", sx, sy, 0.16 * z + bacino * p), ("gomito", sx + 0.1, sy - 0.22, 0.25 * z), ("polso", sx + 0.05, sy, 0.3 * z),
                    ("anca", ax, ay, 0.12 * z + bacino * p), ("ginocchio", kx, ky, (0.14 + 0.08 * p - dentro * spinta) * z), ("caviglia", 0, 0, 0.14 * z)
                ]
                for (k, (nome, x, y, l)) in punti.enumerated() {
                    // da davanti la propria sinistra cade a destra nell'immagine
                    o[PuntoCorpo(rawValue: nome + lato)!] = PuntoVisto(
                        x: (x * cos(r) * dx + l * sin(r)) * 500 + caso(i, k * 2 + (z > 0 ? 40 : 0)) * tremolio,
                        y: y * 500 + caso(i, k * 2 + 1 + (z > 0 ? 40 : 0)) * tremolio, fiducia: 0.9)
                }
            }
            if viso {
                o[.naso] = PuntoVisto(x: ((sx + 0.15) * cos(r) * dx + bacino * p * sin(r)) * 500, y: (sy + 0.2) * 500, fiducia: 0.9)
            }
            return Posa(tempo: t, punti: o)
        }
        func tutte(_ cambia: (Int, inout Posa) -> Void = { _, _ in }) -> [(tempo: Double, persone: [Posa])] {
            (0..<Int(fine * fps)).map { i in
                var p = posa(i); cambia(i, &p); return (p.tempo, [p])
            }
        }
    }
    private let squat = Profilo(id: "back_squat", attrezzo: .corpo, viste: [.lato, .fronte], angoli: [.ginocchio, .anca, .tronco, .coscia, .gamba])
    private func misura(_ pose: [(tempo: Double, persone: [Posa])], _ p: Profilo, disco: [DiscoVisto] = [], fuoco: Double? = nil) throws -> MisuraCorpo {
        let t = try XCTUnwrap(TracciaCorpo(pose, profilo: p, disco: disco, fuoco: fuoco));
        return try XCTUnwrap(AnalisiCorpo(t, profilo: p, stimatore: "prova")).misura
    }
    private func vicino(_ a: Double?, _ b: Double, _ quanto: Double, _ nota: String = "", riga: UInt = #line) {
        guard let a else { return XCTFail("manca \(nota)", line: riga) }; XCTAssertEqual(a, b, accuracy: quanto, nota, line: riga)
    }

    func testGliAngoliDiUnoSquatDiLato() throws {
        for (destra, tremolio) in [(true, 0.0), (false, 4.0)] {
            var o = Omino(); o.versoDestra = destra; o.tremolio = tremolio; let m = try misura(o.tutte(), squat), dove = "destra \(destra)"
            XCTAssertEqual(m.vista, .lato); XCTAssertEqual(m.ripetizioni.count, 5, dove); XCTAssertEqual(m.difetti, [], dove)
            for r in m.ripetizioni {
                // ginocchio: gamba 32° avanti e coscia 5° sopra l'orizzontale → 180 − (180 − 32 − 85) = 117
                vicino(r.angoli["ginocchio"]?.massimo, 117, 2, "ginocchio, " + dove); vicino(r.angoli["tronco"]?.massimo, 40, 2, "busto, " + dove)
                vicino(r.angoli["coscia"]?.minimo, 5, 2, "coscia, " + dove); vicino(r.angoli["gamba"]?.massimo, 32, 2, "gamba, " + dove)
                vicino(r.angoli["anca"]?.massimo, 125, 2, "anca, " + dove)
                vicino(r.salita, 0.9, 0.2, "salita"); vicino(r.discesa, 1.1, 0.25, "discesa")
            }
        }
    }
    func testUnaRipetizioneCortaSiVedeESiConta() throws {
        var o = Omino(); o.quanto = { $0 == 4 ? 0.8 : 1 }; let r = try misura(o.tutte(), squat).ripetizioni; XCTAssertEqual(r.count, 5)
        XCTAssertGreaterThan((r[4].angoli["coscia"]?.minimo ?? 0) - (r[0].angoli["coscia"]?.minimo ?? 0), 12)
    }
    func testCioCheNonSiVedeNonCe() throws {
        // nella terza ripetizione il ginocchio sparisce: mancano i suoi angoli, resta quello del busto, le altre ripetizioni restano intere
        let r = try misura(
            Omino().tutte { i, p in
                let t = Double(i) / 30; if t > 7.2, t < 9.4 { p.punti[.ginocchioS]?.fiducia = 0.05; p.punti[.ginocchioD]?.fiducia = 0.05 }
            }, squat
        ).ripetizioni
        XCTAssertEqual(r.count, 5)
        XCTAssertNil(r[2].angoli["ginocchio"]?.massimo); XCTAssertNil(r[2].angoli["coscia"]?.minimo); vicino(r[2].angoli["tronco"]?.massimo, 40, 2)
        for i in [0, 1, 3, 4] { vicino(r[i].angoli["ginocchio"]?.massimo, 117, 2, "ripetizione \(i + 1)") }
    }
    func testUnPuntoCheSaltaNonSpostaIlMassimo() throws {
        let r = try misura(Omino().tutte { i, p in if i % 37 == 5 { p.punti[.ginocchioS]?.x += 120; p.punti[.ginocchioD]?.x += 120 } }, squat).ripetizioni
        for q in r { vicino(q.angoli["ginocchio"]?.massimo, 117, 3) }
    }
    func testDiSbiecoNienteAngoli() throws {
        var o = Omino(); o.giro = 45; let m = try misura(o.tutte(), squat); XCTAssertEqual(m.vista, .sbieco); XCTAssertEqual(m.difetti, [.sbieco])
        XCTAssertEqual(m.ripetizioni.count, 5, "le ripetizioni si contano lo stesso");
        XCTAssert(m.ripetizioni.allSatisfy { $0.angoli.isEmpty && $0.bacinoLato == nil })
    }
    func testDaDavantiEDaDietroSinistraResSinistra() throws {
        for giro in [90.0, 270] {
            var o = Omino(); o.giro = giro; o.bacino = 0.08; o.dentro = 0.05; let m = try misura(o.tutte(), squat)
            XCTAssertEqual(m.vista, .fronte); XCTAssertEqual(m.ripetizioni.count, 5)
            for r in m.ripetizioni {
                XCTAssert(r.angoli.isEmpty, "da davanti niente angoli"); vicino(r.bacinoLato, 0.08 / 0.32, 0.03, "bacino, giro \(giro)")
                vicino(r.ginocchiaDentro, 0.1 / 0.32, 0.07, "ginocchia, giro \(giro)")
            }
            o.dentro = 0; for r in try misura(o.tutte(), squat).ripetizioni { vicino(r.ginocchiaDentro, 0, 0.05, "chi risale come scende non rientra") }
        }
    }
    func testIlDiscoCopreLaCaviglia() throws {
        // il disco copre le caviglie quando si è in piedi: con i piedi fermi si sanno lo stesso, e si dice che sono ricavate
        var p = squat; let o = Omino(); let pose = o.tutte()
        let disco = pose.map { q in DiscoVisto(tempo: q.tempo, x: 0, y: o.fase(q.tempo).0 > 0.25 ? 900 : 20, raggio: 90) }
        let senza = try misura(pose, p, disco: disco); p.piediFermi = true; let con = try misura(pose, p, disco: disco)
        XCTAssertEqual(con.difetti, [.disco]); XCTAssertEqual(con.ripetizioni.count, 5)
        for r in con.ripetizioni {
            vicino(r.angoli["ginocchio"]?.massimo, 117, 2); XCTAssertEqual(r.angoli["ginocchio"]?.ricavato, true); XCTAssertNil(r.angoli["tronco"]?.ricavato)
        }
        XCTAssertNil(senza.ripetizioni.first?.angoli["ginocchio"]?.arrivo, "senza piedi fermi, coperta vuol dire non vista")
    }
    func testIlGinocchioDietroIlDiscoSiRicavaDallaGamba() throws {
        // nella trap bar il disco sta davanti alle ginocchia per tutta la serie: fianchi e piedi si vedono, e in cima la gamba è tesa
        for destra in [true, false] {
            var p = squat, o = Omino(); p.piediFermi = true; o.versoDestra = destra; o.viso = true
            // coperto non vuol dire spento: il riconoscitore ci mette un punto qualsiasi, con la faccia sicura
            let pose = o.tutte { _, q in for k in [PuntoCorpo.ginocchioS, .ginocchioD] { q.punti[k]!.x -= destra ? 60 : -60 } }
            let disco = o.tutte().map { q in
                let g = q.persone[0][.ginocchioS]!; return DiscoVisto(tempo: q.tempo, x: g.x, y: g.y, raggio: 110)
            }
            let senza = try misura(pose, p, disco: disco); p.gambaTesa = true; let con = try misura(pose, p, disco: disco)
            XCTAssertEqual(con.ripetizioni.count, 5); XCTAssertEqual(con.difetti, [.disco])
            for r in senza.ripetizioni { XCTAssertNil(r.angoli["ginocchio"]?.massimo) }
            for r in con.ripetizioni {
                vicino(r.angoli["ginocchio"]?.massimo, 117, 3); XCTAssertEqual(r.angoli["ginocchio"]?.ricavato, true)
                XCTAssertNil(r.angoli["coscia"]?.minimo, "dov'è il ginocchio non si sa: la coscia manca")
                vicino(r.angoli["tronco"]?.massimo, 40, 2, "da che parte guarda lo dice il viso")
            }
        }
    }
    func testUnaGambaCheNonSiStendeNonFaDaMisura() throws {
        // chi resta sempre accosciato non ha mai una gamba tesa da misurare: il ginocchio coperto resta non visto
        var p = squat; p.piediFermi = true; p.gambaTesa = true; let o = Omino()
        let pose = o.tutte { i, q in
            for k in q.punti.keys where ![.cavigliaS, .cavigliaD].contains(k) { q.punti[k]!.y -= 190 }
            q.punti[.ginocchioS]?.fiducia = 0; q.punti[.ginocchioD]?.fiducia = 0
        }
        for r in try misura(pose, p).ripetizioni { XCTAssertNil(r.angoli["ginocchio"]?.massimo) }
    }
    func testSeIDueModiNonSonoDaccordoIlGinocchioManca() throws {
        // per una ripetizione il riconoscitore mette il ginocchio nel posto sbagliato: la distanza tra fianco e caviglia non torna con quell'angolo
        var p = squat; p.piediFermi = true; p.gambaTesa = true
        let pose = Omino().tutte { i, q in
            let t = Double(i) / 30; if t > 6.8, t < 9.6 { for k in [PuntoCorpo.ginocchioS, .ginocchioD] { q.punti[k]!.x -= 110 } }
        }
        let r = try misura(pose, p).ripetizioni; XCTAssertEqual(r.count, 5); XCTAssertNil(r[2].angoli["ginocchio"]?.massimo)
        for i in [0, 1, 3, 4] { vicino(r[i].angoli["ginocchio"]?.massimo, 117, 3) }
    }
    func testBilanciereSulleSpalle() throws {
        // il disco copre le spalle per tutta la serie: il busto si ricava dal suo centro, riportato sul piano del corpo. Il telefono è
        // all'altezza dell'anca, a 3 metri dal corpo (500 pixel per metro); il disco è mezzo metro più vicino.
        var p = squat; p.suSpalle = true; p.piediFermi = true; let o = Omino(), fuoco = 1500.0, z = 3.0, occhio = 450.0
        for (vede, largo) in [(true, 1.0), (false, 0.95), (true, 0.85)] {
            let pose = o.tutte { _, q in
                for k in q.punti.keys { q.punti[k]!.y -= occhio }
                // coperte, il riconoscitore le mette larghe come se si fosse di sbieco, sicuro di sé; oppure non le trova
                if vede { q.punti[.spallaS]!.x += 50; q.punti[.spallaD]!.x -= 50 } else { q.punti[.spallaS]?.fiducia = 0.05; q.punti[.spallaD]?.fiducia = 0.05 }
            }
            let disco = pose.enumerated().map { i, q -> DiscoVisto in
                let s = o.posa(i)[.spallaS]!, k = z / (z - DiscoVisto.discoCorpo)
                return DiscoVisto(tempo: q.tempo, x: s.x * k, y: (s.y - occhio) * k, raggio: fuoco * 0.225 / (z - DiscoVisto.discoCorpo), largo: largo)
            }
            let m = try misura(pose, p, disco: disco, fuoco: fuoco); XCTAssertEqual(m.ripetizioni.count, 5)
            // da dove si guarda lo dice il disco, non le spalle che copre
            if largo < 0.9 { XCTAssertEqual(m.vista, .sbieco); XCTAssert(m.ripetizioni.allSatisfy { $0.angoli.isEmpty }); continue }
            XCTAssertEqual(m.vista, .lato)
            for r in m.ripetizioni {
                vicino(r.angoli["tronco"]?.massimo, 40, 3); XCTAssertEqual(r.angoli["tronco"]?.ricavato, true); vicino(r.angoli["ginocchio"]?.massimo, 117, 2)
            }
        }
    }
    func testNegliAffondiContaLaGambaDavanti() throws {
        // la gamba dietro è un metro più indietro e il riconoscitore scambia le due a caso: gli angoli devono restare quelli della gamba davanti
        let p = Profilo(id: "bulgarian_split_squat", attrezzo: .corpo, angoli: [.ginocchio, .coscia, .tronco], gamba: .davanti)
        let pose = Omino().tutte { i, q in
            q.punti[.cavigliaD]?.x -= 450; q.punti[.cavigliaD]?.y += 60; q.punti[.ginocchioD]?.x -= 260; q.punti[.ginocchioD]?.y -= 60
            if (i / 7) % 3 == 0 {
                for (s, d) in [(PuntoCorpo.cavigliaS, PuntoCorpo.cavigliaD), (.ginocchioS, .ginocchioD)] {
                    let a = q.punti[s]; q.punti[s] = q.punti[d]; q.punti[d] = a
                }
            }
        }
        let m = try misura(pose, p); XCTAssertEqual(m.ripetizioni.count, 5)
        for r in m.ripetizioni { vicino(r.angoli["ginocchio"]?.massimo, 117, 4); vicino(r.angoli["coscia"]?.minimo, 5, 4) }
    }
    func testChiPassaDietroNonSiMisura() throws {
        // una persona più lontana attraversa l'inquadratura
        let o = Omino(); var due = o.tutte()
        for i in due.indices where i > 60 && i < 260 {
            var q = o.posa(0); for k in q.punti.keys { q.punti[k]!.x = q.punti[k]!.x * 0.5 - 500 + Double(i) * 5; q.punti[k]!.y *= 0.5 }; q.tempo = due[i].tempo
            due[i].persone.insert(q, at: 0)
        }
        let m = try misura(due, squat); XCTAssertEqual(m.ripetizioni.count, 5); for r in m.ripetizioni { vicino(r.angoli["ginocchio"]?.massimo, 117, 2) }
    }
    func testLaFaticaInDiscesa() throws {
        // una puleggia dall'alto: i polsi scendono (fatica) e tornano su
        let p = Profilo(id: "lat_pulldown", attrezzo: .corpo, angoli: [.gomito], guida: "polso", inGiu: true); let o = Omino()
        let pose = (0..<Int(o.fine * 30)).map { i -> (tempo: Double, persone: [Posa]) in
            var q = o.posa(0); let t = Double(i) / 30, f = o.fase(t).0; q.tempo = t
            for k in [PuntoCorpo.polsoS, .polsoD] { q.punti[k]!.y += 300 - 250 * f }; return (t, [q])
        }
        let r = try misura(pose, p).ripetizioni; XCTAssertEqual(r.count, 5);
        vicino(r.first?.salita, 1.1, 0.25, "la fatica è la discesa (1,2 s), non il ritorno (1 s)")
        vicino(r.first?.inizio, 0.85, 0.15)
    }
    func testDaSdraiatiEConPochiPuntiNienteNumeri() throws {
        var p = squat; p.sdraiato = true; XCTAssert(try misura(Omino().tutte(), p).ripetizioni.allSatisfy { $0.angoli.isEmpty })
        XCTAssertNil(TracciaCorpo([], profilo: squat)); XCTAssertNil(TracciaCorpo(Array(Omino().tutte().prefix(5)), profilo: squat))
        XCTAssertNil(TracciaCorpo(Omino().tutte { _, q in q.punti = [:] }, profilo: squat), "nessuno nell'immagine")
        XCTAssertNil(TracciaCorpo(Omino().tutte { i, q in if i % 5 > 0 { q.punti = [:] } }, profilo: squat), "visto troppo poco")
    }
    func testIFotogrammiMancantiNonSpostanoITempi() throws {
        // orari irregolari e buchi brevi: contano gli orari veri
        let tutte = Omino().tutte().enumerated().filter { $0.offset % 7 != 3 && $0.offset % 11 != 5 }.map(\.element); let m = try misura(tutte, squat)
        XCTAssertEqual(m.ripetizioni.count, 5); for r in m.ripetizioni { vicino(r.angoli["ginocchio"]?.massimo, 117, 2.5); vicino(r.salita, 0.9, 0.2) }
    }
    func testIConti() {
        XCTAssertEqual(Segnale.mediana([3, 1, 2]), 2); XCTAssertEqual(Segnale.mediana([4, 1, 2, 3]), 2.5); XCTAssertNil(Segnale.mediana([]))
        XCTAssertEqual(Segnale.salti([0, 0.1, 0, 9, 0.1, 0, 0.1], minimo: 1), [3])
        // il filtro non sposta un picco nel tempo e non lo abbassa se è un movimento vero (1 Hz)
        let fs = 120.0, v = (0..<360).map { sin(2 * .pi * Double($0) / fs) }, f = Segnale.filtra(v, fs, 6)
        XCTAssertEqual(f.indices.filter { $0 < 60 }.max { f[$0] < f[$1] }!, 30, accuracy: 1); XCTAssertEqual(f[150], 1, accuracy: 0.01)
        let d = Segnale.derivata(v, fs); XCTAssertEqual(d[120], 2 * .pi, accuracy: 0.02)
    }
    /// Le misure nuove del bilanciere sono in accordo tra loro e con il movimento, a ogni frequenza della fotocamera.
    func testDiscesaStradaESpinta() {
        for fps in [30.0, 60, 120, 240] {
            // sale di 60 cm in un secondo spostandosi di 6 cm in avanti e tornando; scende in 1,2
            let c = (0..<Int(5 * fps)).map { i -> Campione in
                let t = Double(i) / fps, su = Omino.morbido((t - 2.4) / 1), y = 1 - 0.6 * (Omino.morbido((t - 1) / 1.2) - su), x = 0.06 * sin(.pi * su)
                return Campione(tempo: t, disco: Disco(x: x * 400, y: y * 400, raggioX: 90, raggioY: 90), perso: false, fiducia: 1)
            }
            guard let r = Analisi(c, raggio: 0.225)?.misura.ripetizioni.first else { return XCTFail("nessuna ripetizione a \(fps)") }
            // la curva morbida ha il picco di velocità a 1,875 volte la media e quello di accelerazione a 5,77 · corsa / durata²
            XCTAssertEqual(r.giuPicco ?? 0, 0.6 / 1.2 * 1.875, accuracy: 0.03, "\(fps)"); XCTAssertEqual(r.giuMedia ?? 0, 0.54, accuracy: 0.05, "\(fps)")
            XCTAssertGreaterThan(r.lungo ?? 0, r.media, "\(fps)"); XCTAssertEqual(r.lungo ?? 0, r.media * 1.025, accuracy: 0.03, "\(fps)")
            XCTAssertEqual(r.deriva ?? 1, 0, accuracy: 0.01, "\(fps)"); XCTAssertEqual(r.spintaMassima ?? 0, 3.46, accuracy: fps < 100 ? 0.6 : 0.25, "\(fps)")
            XCTAssertNil(r.zonaDa)
        }
    }

    // ---- tutto insieme: disco, corpo e telefono che si muove
    private func dischi(_ o: Omino, fps: Double, sposta: (Double) -> Double = { _ in 0 }) -> [Campione] {
        (0..<Int(o.fine * fps)).map { i in
            let t = Double(i) / fps; var q = o; q.fps = fps; let s = q.posa(i)[.spallaS]!
            return Campione(tempo: t, disco: Disco(x: s.x + sposta(t), y: s.y, raggioX: 112, raggioY: 112), perso: false, fiducia: 1)
        }
    }
    func testDiscoECorpoInsieme() throws {
        var p = squat; p.attrezzo = .disco; p.piediFermi = true; p.suSpalle = true; let o = Omino(), liv = Livella(larghezza: 1080, altezza: 1920)
        let l = Lettura(profilo: p, stimatore: "prova", livella: liv, disco: dischi(o, fps: 120), pose: o.tutte(), alta: 1920)
        let b = try XCTUnwrap(l.bilanciere).misura, c = try XCTUnwrap(l.corpo).misura; XCTAssertEqual(b.ripetizioni.count, 5)
        XCTAssertEqual(c.ripetizioni.map(\.inizio), b.ripetizioni.map(\.inizio), "le ripetizioni le conta il disco")
        for r in c.ripetizioni { vicino(r.angoli["ginocchio"]?.massimo, 117, 2) }
        // il disco non si è seguito: il corpo resta, e conta da solo
        let solo = Lettura(profilo: p, stimatore: "prova", livella: liv, pose: o.tutte(), alta: 1920); XCTAssertNil(solo.bilanciere)
        XCTAssertEqual(solo.corpo?.misura.ripetizioni.count, 5)
        // il corpo non si è visto: il bilanciere resta
        let barra = Lettura(profilo: p, stimatore: "prova", livella: liv, disco: dischi(o, fps: 120), alta: 1920); XCTAssertNil(barra.corpo)
        XCTAssertEqual(barra.bilanciere?.misura.ripetizioni.count, 5)
    }
    func testUnTelefonoCheSiMuoveSiCorreggeESiDice() throws {
        let o = Omino(), liv = Livella(larghezza: 1080, altezza: 1920), via = { (t: Double) in 60 * Omino.morbido((t - 4) / 3) }
        let pose = o.tutte { i, q in
            let d = via(Double(i) / 30); for k in q.punti.keys { q.punti[k]!.x += d; q.punti[k]!.y += d }
        }
        let sfondo = (0..<Int(o.fine * 20)).map { i in Spostamento(tempo: Double(i) / 20, x: via(Double(i) / 20), y: via(Double(i) / 20)) }
        let c = try XCTUnwrap(Lettura(profilo: squat, stimatore: "prova", livella: liv, sfondo: sfondo, pose: pose, alta: 1920).corpo).misura
        XCTAssertEqual(c.ripetizioni.count, 5); XCTAssertEqual(c.difetti, [.mosso]); for r in c.ripetizioni { vicino(r.angoli["ginocchio"]?.massimo, 117, 2) }
    }
    func testIlDisegnoCoincideConINumeri() throws {
        let t = try XCTUnwrap(TracciaCorpo(Omino().tutte(), profilo: squat)), m = try XCTUnwrap(AnalisiCorpo(t, profilo: squat, stimatore: "prova")).misura
        let d = t.disegno(squat.angoli) { ($0 / 1000 + 0.5, 1 - $1 / 1000) };
        XCTAssertEqual(Set(d.punti.keys), ["spalla", "gomito", "polso", "anca", "ginocchio", "caviglia"])
        let r = m.ripetizioni[2]; vicino(d.angolo("ginocchio", r.inizio - 0.1), r.angoli["ginocchio"]!.massimo!, 2)
        let c = try XCTUnwrap(d.dove("caviglia", 5)); XCTAssertEqual(c.x, 0.5, accuracy: 0.002); XCTAssertEqual(c.y, 1, accuracy: 0.002)
        XCTAssertNil(d.dove("caviglia", 60)); XCTAssertNil(d.dove("tallone", 5)); XCTAssertNil(d.angolo("gomito", 5));
        XCTAssertGreaterThan(d.curva("anca").count, 300)
        XCTAssertEqual(try JSONDecoder().decode(Disegno.self, from: JSONEncoder().encode(d)), d)
        // chi si perde per un tratto non si disegna
        let buco = try XCTUnwrap(
            TracciaCorpo(Omino().tutte { i, q in if i > 100, i < 130 { q.punti[.ginocchioS]?.fiducia = 0; q.punti[.ginocchioD]?.fiducia = 0 } }, profilo: squat)
        )
        let e = buco.disegno(squat.angoli) { ($0, $1) }; XCTAssertNil(e.dove("ginocchio", 3.8)); XCTAssertNil(e.angolo("ginocchio", 3.8));
        XCTAssertNotNil(e.dove("anca", 3.8))
    }

    // ---- prima di riprendere
    private func sguardo(_ o: Omino, k: Double = 0.45, giu: Double = 0.9, _ cambia: (inout Posa) -> Void = { _ in }) -> Posa {
        var p = o.posa(0)  // in frazioni dell'immagine: alta 1,35 metri più la testa
        for q in p.punti.keys { let v = p.punti[q]!; p.punti[q]!.x = 0.5 + v.x / 500 * k / (9.0 / 16); p.punti[q]!.y = giu - v.y / 500 * k }; cambia(&p);
        return p
    }
    private func guida(_ p: Profilo, _ v: Vista, _ persone: [Posa]) -> GuidaRipresa.Stato {
        var g = GuidaRipresa(), s = GuidaRipresa.Stato.nessuno; for _ in 0..<6 { s = g.guarda(persone, profilo: p, vista: v, forma: 9.0 / 16) }; return s
    }
    func testLaGuidaDiceUnaCosaPerVolta() {
        let lato = Omino(); var fronte = Omino(); fronte.giro = 90; var mezzo = Omino(); mezzo.giro = 45
        XCTAssertEqual(guida(squat, .lato, []), .nessuno); XCTAssertEqual(guida(squat, .lato, [sguardo(lato)]), .pronto)
        XCTAssertEqual(guida(squat, .lato, [sguardo(fronte)]), .nonDiLato); XCTAssertEqual(guida(squat, .lato, [sguardo(mezzo)]), .nonDiLato)
        XCTAssertEqual(guida(squat, .fronte, [sguardo(fronte)]), .pronto); XCTAssertEqual(guida(squat, .fronte, [sguardo(lato)]), .nonDaDavanti)
        XCTAssertEqual(guida(squat, .lato, [sguardo(lato, k: 0.2)]), .lontano);
        XCTAssertEqual(guida(squat, .lato, [sguardo(lato, k: 0.69, giu: 0.97)]), .vicino)
        XCTAssertEqual(guida(squat, .lato, [sguardo(lato, giu: 1.05)]), .manca("piedi"), "i piedi sono fuori dall'immagine")
        XCTAssertEqual(guida(squat, .lato, [sguardo(lato), sguardo(lato, k: 0.4)]), .altri)
        XCTAssertEqual(guida(squat, .lato, [sguardo(lato), sguardo(lato, k: 0.15)]), .pronto, "chi è lontano, sullo sfondo, non disturba")
        // sotto il bilanciere il disco copre le spalle: se le anche dicono «di lato», non si manda nessuno a spostare il telefono
        var dietro = squat; dietro.suSpalle = true;
        let coperte = sguardo(lato) {
            $0.punti[.spallaS]!.x += 0.09; $0.punti[.spallaD]!.x -= 0.09
        }
        XCTAssertEqual(guida(squat, .lato, [coperte]), .nonDiLato); XCTAssertEqual(guida(dietro, .lato, [coperte]), .pronto)
        XCTAssertEqual(guida(dietro, .lato, [sguardo(mezzo)]), .nonDiLato)
        // il disco copre spalle o piedi: non è il telefono da spostare, se il loro posto è nell'immagine
        var viso = Omino(); viso.viso = true; dietro.attrezzo = .disco
        func senza(_ q: [PuntoCorpo], giu: Double = 0.9) -> Posa { sguardo(viso, giu: giu) { p in for k in q { p.punti[k]?.fiducia = 0.05 } } }
        let spalle = senza([.spallaS, .spallaD]), piedi = senza([.cavigliaS, .cavigliaD]); var terra = squat; terra.attrezzo = .disco;
        terra.parteDalBasso = true
        XCTAssertEqual(guida(dietro, .lato, [spalle]), .pronto); XCTAssertEqual(guida(squat, .lato, [spalle]), .manca("spalle"))
        XCTAssertEqual(guida(terra, .lato, [piedi]), .pronto); XCTAssertEqual(guida(squat, .lato, [piedi]), .manca("piedi"))
        XCTAssertEqual(guida(terra, .lato, [senza([.cavigliaS, .cavigliaD], giu: 1.05)]), .manca("piedi"), "i piedi sono fuori, non coperti")
        // un attimo perso non fa cambiare idea; alla panca con il bilanciere basta il disco
        var g = GuidaRipresa();
        for i in 0..<8 {
            let s = g.guarda(i == 6 ? [] : [sguardo(lato)], profilo: squat, vista: .lato, forma: 9.0 / 16); if i > 2 { XCTAssertEqual(s, .pronto) }
        }
        XCTAssertEqual(guida(Profilo(id: "barbell_bench_press", attrezzo: .disco, angoli: [], guida: "polso", sdraiato: true), .lato, []), .pronto)
    }
    func testSiPossonoTenereSoloIRisultati() throws {
        let c = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), f = Filmati(radice: c);
        defer { try? FileManager.default.removeItem(at: c) }
        func gira() throws -> Filmati.Filmato {
            let u = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID().uuidString).mov"); try Data([1, 2, 3]).write(to: u);
            return try f.aggiungi("squat", da: u)
        }
        let v = try gira(); XCTAssertFalse(f.tieniSoloRisultati("squat", v), "senza risultati il video non si tocca");
        XCTAssertEqual(f.elenco("squat").count, 1)
        var s = SchedaRipresa(); s.corpo = try misura(Omino().tutte(), squat); s.vista = .lato; s.variante = "alto";
        s.lavoro = .init(secondi: 3, fotogrammi: 90, posa: 12, telefono: "x")
        try f.scrivi(s, v); XCTAssert(f.tieniSoloRisultati("squat", v)); let solo = try XCTUnwrap(f.elenco("squat").first)
        XCTAssertEqual(f.curve(solo), CurveRipresa(), "nessuna curva salvata"); let c1 = CurveRipresa(percorso: [[0, 0.5, 0.5, 0, 0, 0]]);
        try f.scrivi(c1, solo)
        XCTAssertEqual(f.curve(solo), c1); XCTAssertEqual(f.elenco("squat").count, 1, "le curve non sono un'altra ripresa")
        XCTAssertFalse(solo.video); XCTAssertEqual(solo.id, v.id); XCTAssertEqual(solo.data, v.data); XCTAssertEqual(f.scheda(solo), s);
        XCTAssertFalse(f.tieniSoloRisultati("squat", solo))
        _ = try gira(); XCTAssertEqual(f.elenco("squat").count, 2); XCTAssert(f.elimina("squat", solo)); XCTAssertEqual(f.elenco("squat").map(\.video), [true]);
        XCTAssertEqual(f.curve(solo), CurveRipresa(), "le curve se ne vanno con la scheda")
    }
}
