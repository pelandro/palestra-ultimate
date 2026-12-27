import Foundation

/// Il disco seguito, nelle stesse coordinate dei punti del corpo. Serve a tre cose: riconoscere la persona che lo solleva, sapere quali
/// articolazioni copre e, con il bilanciere sulle spalle, dire dove sono le spalle.
public struct DiscoVisto: Sendable {
    public var tempo: Double, x: Double, y: Double, raggio: Double
    /// Raggio orizzontale diviso verticale: 1 se il telefono è proprio di lato, meno se il disco si vede di sbieco.
    public var largo: Double
    public init(tempo: Double, x: Double, y: Double, raggio: Double, largo: Double = 1) {
        self.tempo = tempo; self.x = x; self.y = y; self.raggio = raggio; self.largo = largo
    }
    /// Dal piano del disco a quello del corpo: il disco è più vicino al telefono, quindi sembra più lontano dal centro dell'immagine di quanto
    /// sarebbe se stesse accanto alla spalla. Servono la focale e il raggio vero.
    static func versoCorpo(raggio r: Double, vero: Double, fuoco: Double) -> Double { let z = fuoco * vero / r; return z / (z + discoCorpo) }
    /// Dal disco (faccia interna a 65 cm dal centro di un bilanciere da gara) alla spalla e all'anca dello stesso lato, in metri.
    static let discoCorpo = 0.5
}

/// Il corpo nel tempo: quale persona, da che lato si vede, dov'è ogni articolazione a passo costante.
///
/// Riceve i punti già raddrizzati con la gravità (`Livella`): x a destra, y in **alto**. La livella è una rotazione della fotocamera, quindi
/// vale per ogni punto qualunque sia la sua distanza: a telefono in piano, e con il corpo nel piano di ripresa, gli angoli non dipendono
/// da quanto è lontano il telefono.
public struct TracciaCorpo: Sendable {
    /// Sotto questa sicurezza un punto è «non visto».
    public static let fiduciaMinima = 0.3
    /// Taglio del filtro sulle posizioni, in Hz: gli esercizi con i pesi stanno sotto i 2–3 Hz, il tremolio del riconoscitore sopra.
    public static let taglio = 4.0
    /// Dove finisce la vista di lato e dove comincia quella da davanti (`apertura`). Sul banco di prova: di lato fino a 0,26, a 45 gradi 0,33–0,54,
    /// da davanti da 0,53 in su.
    public static let finoALato = 0.3, daFronte = 0.525
    /// Un disco più tondo di così è visto di lato, entro 23 gradi: gli stessi di `finoALato`. Sta sullo stesso asse delle spalle e si misura
    /// molto meglio di loro, che spesso copre.
    public static let discoDiLato = 0.92
    /// Un buco più lungo di così non si riempie: quel tratto è «non visto».
    public static let bucoMassimo = 0.25

    public struct Punto: Sendable {
        public var x: [Double], y: [Double], visto: [Bool]
        /// Non è stato visto ma ricavato da altro (piede fermo, bilanciere sulle spalle): vale meno, e si dice.
        public var ricavato = false
    }
    public let tempo: [Double], fs: Double
    public let punti: [PuntoCorpo: Punto]
    /// Come `punti`, ma con i fianchi e le spalle nel punto in mezzo quando i due lati non si distinguono: da qui escono gli angoli.
    private let perAngoli: [PuntoCorpo: Punto]
    /// Quanto è lunga la gamba tesa, dal fianco alla caviglia: serve a ricavare il ginocchio (`daGamba`). Vuota se la gamba non si stende mai.
    private let tesa: [Character: Double]
    public let vista: Vista
    /// Larghezza delle spalle diviso lunghezza del busto, da dritti: piccola di lato, grande di fronte.
    public let apertura: Double
    /// Il lato del corpo più vicino al telefono (o quello meglio visibile).
    public let vicino: Character
    /// La gamba da misurare: quella vicina, o quella davanti negli esercizi a gambe sfalsate.
    public let gamba: Character
    /// Verso del corpo nell'immagine: +1 se guarda a destra, −1 a sinistra, 0 se non si capisce.
    public let verso: Double
    /// Quanto è alto il busto da dritti, nelle unità dei punti: una misura del corpo, non una scala in metri.
    public let busto: Double
    /// Fotogrammi al secondo guardati davvero e parte dei fotogrammi in cui la persona c'era.
    public let fps: Double, copertura: Double
    /// In quanti fotogrammi, in media, c'erano altre persone.
    public let altri: Double

    /// In quale parte dei fotogrammi il disco copriva almeno un'articolazione del lato vicino.
    public let coperti: Double

    /// `pose`: per ogni istante tutte le persone viste. `disco`: dov'è il disco, se si segue; `raggio` (metri) e `fuoco` (pixel) servono solo
    /// a riportarlo sul piano del corpo.
    public init?(
        _ pose: [(tempo: Double, persone: [Posa])], profilo: Profilo, disco: [DiscoVisto] = [], raggio: Double = 0.225, fuoco: Double? = nil
    ) {
        let q = pose.sorted { $0.tempo < $1.tempo }; guard q.count >= 8, let t0 = q.first?.tempo, let t1 = q.last?.tempo, t1 - t0 > 0.4 else { return nil }
        guard let trovata = Self.persona(q, disco) else { return nil }; let (mia, nascoste) = Self.nascondi(trovata, disco); coperti = nascoste
        let passi = zip(q.dropFirst(), q).map { $0.tempo - $1.tempo }.sorted(); fps = 1 / max(1e-3, passi[passi.count / 2])
        copertura = Double(mia.count) / Double(q.count); altri = Double(q.reduce(0) { $0 + max(0, $1.persone.count - 1) }) / Double(q.count)
        guard mia.count >= 8, copertura > 0.3 else { return nil }
        // quanto è grande il corpo e da che lato si vede si leggono anche dietro il disco: qui basta sapere circa dove sono le spalle
        let intere = profilo.suSpalle == true ? Self.conSpalle(mia, disco, raggio: raggio, fuoco: fuoco) : trovata
        let misura = Segnale.mediana(intere.compactMap(Self.lungo)) ?? 1; verso = Self.verso(profilo.suSpalle == true ? intere : mia, misura)
        // a gambe sfalsate i nomi del riconoscitore non bastano (scambia destra e sinistra): decide la posizione, e «S» diventa quella davanti
        let dritte = profilo.gamba == .davanti && verso != 0 ? Self.davantiPrima(mia, verso, misura) : Self.raddrizzaLati(mia); fs = 60;
        let n = Int((t1 - t0) * fs) + 1; let griglia = (0..<n).map { t0 + Double($0) / 60 }; tempo = griglia
        var p: [PuntoCorpo: Punto] = [:], mezzi: [PuntoCorpo: Punto] = [:]
        // un salto si giudica sulla misura del corpo: due centesimi e mezzo del busto sono circa un centimetro e mezzo
        for k in PuntoCorpo.allCases {
            let base = k.rawValue.dropLast()
            if profilo.piediFermi == true, ["caviglia", "tallone", "punta"].contains(base), let s = Self.fermo(k, dritte, griglia, misura: misura) {
                p[k] = s
            } else if let s = Self.segui(k, dritte, griglia, minimo: misura * 0.06, fps: fps) {
                p[k] = s
            }
        }
        // di lato i due fianchi e le due spalle quasi coincidono, e a gambe sfalsate non si sa quale sia di quale gamba: si usa il punto in mezzo
        if profilo.gamba == .davanti {
            for (s, d) in [(PuntoCorpo.ancaS, PuntoCorpo.ancaD), (.spallaS, .spallaD)] {
                if let a = p[s], let b = p[d] { let m = Self.mezzo(a, b); mezzi[s] = m; mezzi[d] = m }
            }
        }
        if profilo.suSpalle == true, let s = Self.dalDisco(disco, griglia, raggio: raggio, fuoco: fuoco) { p[.spallaS] = s; p[.spallaD] = s }
        punti = p; perAngoli = p.merging(mezzi) { $1 }

        // il busto è più lungo quando si è dritti e di profilo: si guarda il quinto superiore, non il massimo, che è rumore
        let busti = intere.compactMap { v -> (lungo: Double, spalle: Double)? in
            guard let l = Self.lungo(v), let s = v[.spallaS], let d = v[.spallaD], min(s.fiducia, d.fiducia) >= Self.fiduciaMinima else { return nil }
            return (l, abs(s.x - d.x))
        }.sorted { $0.lungo < $1.lungo }
        guard busti.count >= 5 else { return nil }
        let alti = busti[(busti.count * 7 / 10)...]; busto = alti[alti.startIndex + alti.count / 2].lungo
        apertura = (Segnale.mediana(alti.map(\.spalle)) ?? 0) / max(1e-6, busto)
        tesa = profilo.gambaTesa == true ? Self.gambaTesa(p, busto) : [:]
        if let largo = Segnale.mediana(disco.map(\.largo)), Double(disco.count) > 0.5 * Double(mia.count) {
            vista = largo >= Self.discoDiLato ? .lato : .sbieco
        } else {
            vista = apertura < Self.finoALato ? .lato : apertura > Self.daFronte ? .fronte : .sbieco
        }

        // il lato vicino: quello di cui il riconoscitore è più sicuro
        func somma(_ c: Character) -> Double {
            dritte.reduce(0) { a, v in
                a + ["spalla", "anca", "ginocchio", "caviglia"].reduce(0) { $0 + (PuntoCorpo($1, c).flatMap { v[$0]?.fiducia } ?? 0) }
            }
        }
        vicino = somma("S") >= somma("D") ? "S" : "D"
        gamba = profilo.gamba == .davanti && verso != 0 ? "S" : vicino
    }

    // MARK: - Quale persona

    private static func centro(_ p: Posa) -> (x: Double, y: Double, alto: Double)? {
        let q = p.punti.values.filter { $0.fiducia >= fiduciaMinima }; guard q.count >= 6 else { return nil }
        let y = q.map(\.y); return (Segnale.mediana(q.map(\.x))!, Segnale.mediana(y)!, y.max()! - y.min()!)
    }
    private static func persona(_ q: [(tempo: Double, persone: [Posa])], _ peso: [DiscoVisto]) -> [Posa]? {
        struct Fila { var pose: [Posa], x: Double, y: Double, alto: Double, ultimo: Double }
        var file: [Fila] = []
        for f in q {
            var libere = f.persone.compactMap { p in centro(p).map { (p, $0) } }
            for i in file.indices where f.tempo - file[i].ultimo < 1.0 {
                guard
                    let k = libere.indices.min(by: {
                        hypot(libere[$0].1.x - file[i].x, libere[$0].1.y - file[i].y) < hypot(libere[$1].1.x - file[i].x, libere[$1].1.y - file[i].y)
                    })
                else { break }
                let c = libere[k].1; guard hypot(c.x - file[i].x, c.y - file[i].y) < 0.35 * max(c.alto, file[i].alto) else { continue }
                file[i].pose.append(libere[k].0); file[i].x = c.x; file[i].y = c.y; file[i].alto = 0.9 * file[i].alto + 0.1 * c.alto; file[i].ultimo = f.tempo
                libere.remove(at: k)
            }
            for (p, c) in libere { file.append(Fila(pose: [p], x: c.x, y: c.y, alto: c.alto, ultimo: f.tempo)) }
        }
        // conta chi c'è sempre, chi è grande, chi si muove in verticale e, con un disco, chi ci sta sopra
        func voto(_ f: Fila) -> Double {
            let c = f.pose.compactMap(centro); guard let alto = Segnale.mediana(c.map(\.alto)), alto > 0 else { return 0 }
            let y = f.pose.compactMap { p in (p[.collo] ?? p[.spallaS] ?? p[.spallaD])?.y }.sorted()
            let muove = y.count > 8 ? (y[y.count * 9 / 10] - y[y.count / 10]) / alto : 0; var v = Double(f.pose.count) * alto * (0.2 + min(0.4, muove))
            if !peso.isEmpty {
                let d = f.pose.compactMap { p -> Double? in
                    guard let c = centro(p), let k = peso.min(by: { abs($0.tempo - p.tempo) < abs($1.tempo - p.tempo) }) else { return nil };
                    return abs(k.x - c.x) / alto
                }
                v *= 1 / (1 + 4 * (Segnale.mediana(d) ?? 1))
            }
            return v
        }
        guard let mia = file.max(by: { voto($0) < voto($1) }) else { return nil }; var o = mia.pose
        // persa di vista per più di un secondo e ritrovata nello stesso posto: è la stessa
        for f in file.sorted(by: { $0.pose.count > $1.pose.count }) {
            guard let a = f.pose.first, let b = f.pose.last, let c = centro(a), abs(c.alto / max(1e-6, mia.alto) - 1) < 0.45 else { continue }
            guard !o.contains(where: { $0.tempo >= a.tempo - 1e-6 && $0.tempo <= b.tempo + 1e-6 }) else { continue }
            guard let vicina = o.min(by: { abs($0.tempo - a.tempo) < abs($1.tempo - a.tempo) }), let v = centro(vicina) else { continue }
            if hypot(c.x - v.x, c.y - v.y) < 0.5 * mia.alto { o += f.pose; o.sort { $0.tempo < $1.tempo } }
        }
        return o
    }

    /// Fin dove il disco copre davvero, in parti del suo raggio. Il fianco si capisce anche dal busto e dalla coscia che spuntano, il ginocchio
    /// solo vicino al bordo, caviglia e spalla mai. Misurato mettendo un disco davanti a persone vere (docs/ANALISI_VIDEO.md).
    private static func finDove(_ k: PuntoCorpo) -> Double {
        switch k {
        case .ancaS, .ancaD: 0.6
        case .ginocchioS, .ginocchioD: 0.8
        default: 0.97
        }
    }
    /// Un'articolazione dietro il disco non si vede, qualunque sicurezza dichiari il riconoscitore: la sicurezza dice quanto è convinto, non
    /// quanto ha ragione. Vale solo per i punti che stanno sul bordo o dentro il cerchio.
    private static func nascondi(_ pose: [Posa], _ disco: [DiscoVisto]) -> ([Posa], Double) {
        guard !disco.isEmpty else { return (pose, 0) }; var j = 0, quante = 0
        let o = pose.map { p -> Posa in
            while j + 1 < disco.count, abs(disco[j + 1].tempo - p.tempo) <= abs(disco[j].tempo - p.tempo) { j += 1 }
            let d = disco[j]; guard abs(d.tempo - p.tempo) < 0.1 else { return p }; var q = p, tolti = 0
            for (k, v) in p.punti { if k.parte != nil, hypot(v.x - d.x, v.y - d.y) < d.raggio * finDove(k) { q.punti[k]?.fiducia = 0; tolti += 1 } }
            if tolti > 0 { quante += 1 }; return q
        }
        return (o, Double(quante) / Double(max(1, pose.count)))
    }
    /// Un piede che non si muove: la sua posizione è la mediana di quando si è visto. Se si è visto poco o si è mosso, non vale.
    private static func fermo(_ k: PuntoCorpo, _ pose: [Posa], _ griglia: [Double], misura: Double) -> Punto? {
        let v = pose.compactMap { p in p[k].flatMap { $0.fiducia >= fiduciaMinima ? $0 : nil } }; guard v.count >= max(6, pose.count / 8) else { return nil }
        guard let x = Segnale.mediana(v.map(\.x)), let y = Segnale.mediana(v.map(\.y)), let d = Segnale.mediana(v.map { hypot($0.x - x, $0.y - y) }),
            d < misura * 0.08
        else { return nil }
        let n = griglia.count
        return Punto(
            x: .init(repeating: x, count: n), y: .init(repeating: y, count: n), visto: .init(repeating: true, count: n), ricavato: v.count < pose.count * 7 / 10
        )
    }
    /// Le spalle coperte dal disco (`nascondi`) o non trovate si mettono dov'è il bilanciere.
    private static func conSpalle(_ pose: [Posa], _ disco: [DiscoVisto], raggio: Double, fuoco: Double?) -> [Posa] {
        guard !disco.isEmpty, let r = Segnale.mediana(disco.map(\.raggio)), r > 0 else { return pose }
        let k = fuoco.map { DiscoVisto.versoCorpo(raggio: r, vero: raggio, fuoco: $0) } ?? 1; var j = 0
        return pose.map { p in
            while j + 1 < disco.count, abs(disco[j + 1].tempo - p.tempo) <= abs(disco[j].tempo - p.tempo) { j += 1 }
            guard abs(disco[j].tempo - p.tempo) < 0.1 else { return p }; var q = p
            for s in [PuntoCorpo.spallaS, .spallaD] where (p[s]?.fiducia ?? 0) < fiduciaMinima {
                q.punti[s] = PuntoVisto(x: disco[j].x * k, y: disco[j].y * k, fiducia: fiduciaMinima)
            }
            return q
        }
    }
    private static func dalDisco(_ d: [DiscoVisto], _ griglia: [Double], raggio: Double, fuoco: Double?) -> Punto? {
        guard d.count >= 6, let f = fuoco, let r = Segnale.mediana(d.map(\.raggio)), r > 0 else { return nil }
        let k = DiscoVisto.versoCorpo(raggio: r, vero: raggio, fuoco: f), t = d.map(\.tempo)
        return Punto(
            x: Segnale.filtra(Segnale.ricampiona(t, d.map { $0.x * k }, griglia), 60, taglio),
            y: Segnale.filtra(Segnale.ricampiona(t, d.map { $0.y * k }, griglia), 60, taglio),
            visto: griglia.map { g in t.first! - 0.05 <= g && g <= t.last! + 0.05 }, ricavato: true)
    }

    /// Di profilo le due gambe si coprono e il riconoscitore ogni tanto le scambia: si sceglie, fotogramma per fotogramma, l'assegnazione
    /// che si muove meno rispetto a prima.
    private static func raddrizzaLati(_ pose: [Posa]) -> [Posa] {
        var o: [Posa] = [], prima: [PuntoCorpo: PuntoVisto] = [:]
        for var p in pose {
            for gruppo in [["ginocchio", "caviglia", "tallone", "punta"], ["gomito", "polso"]] {
                var tenuto = 0.0, scambiato = 0.0, n = 0
                for g in gruppo {
                    guard let s = PuntoCorpo(g, "S"), let d = PuntoCorpo(g, "D"), let a = p[s], let b = p[d], let ps = prima[s], let pd = prima[d],
                        min(a.fiducia, b.fiducia) >= fiduciaMinima
                    else { continue }
                    tenuto += hypot(a.x - ps.x, a.y - ps.y) + hypot(b.x - pd.x, b.y - pd.y);
                    scambiato += hypot(b.x - ps.x, b.y - ps.y) + hypot(a.x - pd.x, a.y - pd.y)
                    n += 1
                }
                if n > 0, scambiato < 0.6 * tenuto {
                    for g in gruppo {
                        if let s = PuntoCorpo(g, "S"), let d = PuntoCorpo(g, "D") { let a = p.punti[s]; p.punti[s] = p.punti[d]; p.punti[d] = a }
                    }
                }
            }
            for (k, v) in p.punti where v.fiducia >= fiduciaMinima { prima[k] = v }; o.append(p)
        }
        return o
    }
    private static func lungo(_ p: Posa) -> Double? {
        let l = (["S", "D"] as [Character]).compactMap { c -> Double? in
            guard let s = PuntoCorpo("spalla", c).flatMap({ p[$0] }), let a = PuntoCorpo("anca", c).flatMap({ p[$0] }),
                min(s.fiducia, a.fiducia) >= fiduciaMinima
            else { return nil }
            return hypot(s.x - a.x, s.y - a.y)
        }
        return l.isEmpty ? nil : l.reduce(0, +) / Double(l.count)
    }

    // MARK: - Un punto nel tempo

    private static func segui(_ k: PuntoCorpo, _ pose: [Posa], _ griglia: [Double], minimo: Double, fps: Double) -> Punto? {
        var v = pose.compactMap { p in p[k].flatMap { $0.fiducia >= fiduciaMinima ? (p.tempo, $0.x, $0.y) : nil } }; guard v.count >= 6 else { return nil }
        let via = Segnale.salti(v.map(\.1), minimo: minimo).union(Segnale.salti(v.map(\.2), minimo: minimo))
        v = v.enumerated().filter { !via.contains($0.offset) }.map(\.element); guard v.count >= 6 else { return nil }
        let t = v.map(\.0); var visto = [Bool](repeating: false, count: griglia.count), j = 0
        for (i, g) in griglia.enumerated() {
            while j + 1 < t.count, t[j + 1] <= g { j += 1 }
            let dopo = j + 1 < t.count ? t[j + 1] : t[j]; visto[i] = g >= t[0] - 0.02 && g <= t[t.count - 1] + 0.02 && dopo - t[j] <= bucoMassimo
        }
        let fc = min(taglio, fps * 0.36)
        return Punto(
            x: Segnale.filtra(Segnale.ricampiona(t, v.map(\.1), griglia), 60, fc), y: Segnale.filtra(Segnale.ricampiona(t, v.map(\.2), griglia), 60, fc),
            visto: visto)
    }

    private static func mezzo(_ a: Punto, _ b: Punto) -> Punto {
        Punto(
            x: zip(a.x, b.x).map { ($0 + $1) / 2 }, y: zip(a.y, b.y).map { ($0 + $1) / 2 }, visto: zip(a.visto, b.visto).map { $0 && $1 },
            ricavato: a.ricavato || b.ricavato)
    }
    /// Da che parte guarda il corpo. Lo dice il viso: di lato il naso sta davanti alle spalle di un quarto del busto o più, in ogni fotogramma
    /// del banco di prova. Se non si vede, lo dice il ginocchio: piegato, sta davanti alla linea tra anca e caviglia.
    private static func verso(_ pose: [Posa], _ misura: Double) -> Double {
        let viso = pose.compactMap { v -> Double? in
            guard let n = v[.naso], n.fiducia >= fiduciaMinima else { return nil }
            let s = [v[.spallaS], v[.spallaD]].compactMap { $0 }.filter { $0.fiducia >= fiduciaMinima }; guard !s.isEmpty else { return nil }
            return (n.x - s.reduce(0) { $0 + $1.x } / Double(s.count)) / max(1e-6, misura)
        }
        if viso.count * 3 >= pose.count, let m = Segnale.mediana(viso), abs(m) >= 0.1 { return m > 0 ? 1 : -1 }
        var avanti = 0.0
        for v in pose {
            for c in ["S", "D"] as [Character] {
                guard let a = PuntoCorpo("anca", c).flatMap({ v[$0] }), let g = PuntoCorpo("ginocchio", c).flatMap({ v[$0] }),
                    let k = PuntoCorpo("caviglia", c).flatMap({ v[$0] }), min(a.fiducia, g.fiducia, k.fiducia) >= fiduciaMinima
                else { continue }
                let u = (g.y - k.y) / (abs(a.y - k.y) < 1e-6 ? 1e-6 : a.y - k.y); avanti += g.x - (k.x + (a.x - k.x) * max(0, min(1, u)))
            }
        }
        let quanto = avanti / Double(max(1, pose.count)) / max(1e-6, misura); return abs(quanto) < 0.02 ? 0 : quanto > 0 ? 1 : -1
    }
    /// Negli affondi il piede e il ginocchio più avanti sono della gamba davanti, comunque li chiami il riconoscitore. A piedi vicini, tra una
    /// ripetizione e l'altra, si tiene l'ordine di prima.
    private static func davantiPrima(_ pose: [Posa], _ verso: Double, _ misura: Double) -> [Posa] {
        func cambia(_ p: inout Posa, _ nomi: [String]) {
            for g in nomi { if let s = PuntoCorpo(g, "S"), let d = PuntoCorpo(g, "D") { let a = p.punti[s]; p.punti[s] = p.punti[d]; p.punti[d] = a } }
        }
        var ultimo: [String: Bool] = [:]  // per ogni gruppo: se l'ultima volta si era scambiato
        return pose.map { p in
            var q = p
            for (guida, nomi, soglia) in [("caviglia", ["caviglia", "tallone", "punta"], 0.35), ("ginocchio", ["ginocchio"], 0.2)] {
                var scambia = ultimo[guida] ?? false
                if let s = PuntoCorpo(guida, "S").flatMap({ p[$0] }), let d = PuntoCorpo(guida, "D").flatMap({ p[$0] }),
                    min(s.fiducia, d.fiducia) >= fiduciaMinima
                {
                    let x = (s.x - d.x) * verso; if abs(x) > soglia * misura { scambia = x < 0 }
                }
                ultimo[guida] = scambia; if scambia { cambia(&q, nomi) }
            }
            return q
        }
    }

    // MARK: - Il ginocchio dalla lunghezza della gamba

    /// Oltre questi gradi il ginocchio ricavato è più preciso di quello visto, sotto è il contrario; in mezzo si passa piano dall'uno all'altro.
    static let ricavaDa = 45.0, ricavaTutto = 60.0, discordia = 25.0
    /// Coscia e gamba sono lunghe quasi uguali: a ginocchio piegato la distanza tra fianco e caviglia dice di quanto. Un errore di un punto conta
    /// meno che nell'angolo tra tre punti, e funziona anche se il ginocchio è dietro il disco. Vale solo se a ogni ripetizione la gamba si stende.
    private func daGamba(_ c: Character) -> (gradi: [Double], visto: [Bool])? {
        guard let l = tesa[c], let a = PuntoCorpo("anca", c).flatMap({ punti[$0] }), let k = PuntoCorpo("caviglia", c).flatMap({ punti[$0] }) else {
            return nil
        }
        let gradi = a.x.indices.map { i in 2 * acos(min(1, hypot(a.x[i] - k.x[i], a.y[i] - k.y[i]) / l)) * 180 / .pi }
        return (gradi, a.x.indices.map { a.visto[$0] && k.visto[$0] })
    }
    private static func gambaTesa(_ p: [PuntoCorpo: Punto], _ busto: Double) -> [Character: Double] {
        var o: [Character: Double] = [:]
        for c in ["S", "D"] as [Character] {
            guard let a = PuntoCorpo("anca", c).flatMap({ p[$0] }), let k = PuntoCorpo("caviglia", c).flatMap({ p[$0] }) else { continue }
            let d = a.x.indices.filter { a.visto[$0] && k.visto[$0] }.map { hypot(a.x[$0] - k.x[$0], a.y[$0] - k.y[$0]) }.sorted()
            // non il massimo, che è rumore. Una gamba molto corta o molto lunga rispetto al busto vuol dire che qualcosa non torna
            if d.count > 60, case let l = d[d.count * 97 / 100], l > busto * 1.3, l < busto * 2 { o[c] = l }
        }
        return o
    }

    // MARK: - Angoli

    /// L'angolo in ogni istante, con quali istanti si sono visti davvero. Nullo se mancano i punti o non si sa da che parte guarda il corpo.
    public func angolo(_ a: Angolo, lato: Character? = nil) -> (valori: [Double], visto: [Bool], ricavato: Bool)? {
        let c = lato ?? (a == .tronco || a == .gomito ? vicino : gamba); let q = a.servono.compactMap { PuntoCorpo($0, c).flatMap { perAngoli[$0] } }
        let n = tempo.count
        guard q.count == a.servono.count else {
            // il ginocchio non si è mai visto, per esempio dietro i dischi di una trap bar: resta quello ricavato, dove è affidabile
            guard a == .ginocchio, let g = daGamba(c) else { return nil }
            return (g.gradi, (0..<n).map { g.visto[$0] && g.gradi[$0] >= Self.ricavaTutto }, true)
        }
        if a == .tronco || a == .gamba, verso == 0 { return nil }
        let v = (0..<n).map { i -> Double in
            switch a {
            case .ginocchio, .anca, .gomito:
                let ux = q[0].x[i] - q[1].x[i], uy = q[0].y[i] - q[1].y[i], vx = q[2].x[i] - q[1].x[i], vy = q[2].y[i] - q[1].y[i]
                return 180 - atan2(abs(ux * vy - uy * vx), ux * vx + uy * vy) * 180 / .pi
            case .tronco: return atan2((q[0].x[i] - q[1].x[i]) * verso, q[0].y[i] - q[1].y[i]) * 180 / .pi
            case .gamba: return atan2((q[0].x[i] - q[1].x[i]) * verso, q[0].y[i] - q[1].y[i]) * 180 / .pi
            case .coscia: return atan2(q[0].y[i] - q[1].y[i], abs(q[0].x[i] - q[1].x[i])) * 180 / .pi
            }
        }
        let visto = (0..<n).map { i in q.allSatisfy { $0.visto[i] } }
        if a == .ginocchio, let g = daGamba(c) {
            var o = v, si = visto
            for i in 0..<n where g.visto[i] {
                let peso = max(0, min(1, (g.gradi[i] - Self.ricavaDa) / (Self.ricavaTutto - Self.ricavaDa))); guard peso > 0 else { continue }
                if visto[i] {
                    // i due modi devono raccontare la stessa cosa: se no un punto è sbagliato, e non si sa quale
                    if abs(g.gradi[i] - v[i]) > Self.discordia { si[i] = false } else { o[i] = peso * g.gradi[i] + (1 - peso) * v[i] }
                } else if peso == 1 {
                    o[i] = g.gradi[i]; si[i] = true
                }
            }
            return (o, si, true)
        }
        return (v, visto, q.contains { $0.ricavato })
    }
    /// Un'articolazione com'è usata negli angoli: con i fianchi in mezzo, se le due gambe sono sfalsate.
    public func punto(_ nome: String, _ parte: Character) -> Punto? { PuntoCorpo(nome, parte).flatMap { perAngoli[$0] } }
    public func indice(_ t: Double) -> Int { max(0, min(tempo.count - 1, Int(((t - (tempo.first ?? 0)) * fs).rounded()))) }
}
