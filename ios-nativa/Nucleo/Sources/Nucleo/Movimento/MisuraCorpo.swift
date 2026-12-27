import Foundation

/// Un angolo durante una ripetizione, in gradi. Ogni numero vale da solo: se in quel momento l'articolazione era coperta, manca.
public struct Arco: Codable, Equatable, Sendable {
    /// All'inizio della salita, alla fine, e gli estremi tra l'inizio della discesa (se c'è) e la fine della salita.
    public var partenza: Double?, arrivo: Double?, minimo: Double?, massimo: Double?
    /// Quanto cambia al massimo nel primo 40% della salita rispetto alla partenza, con il segno: è lì che un busto si piega prima di risalire.
    public var primo: Double?
    /// Quanta parte del cammino dalla partenza all'arrivo è già fatta a metà della salita (0–1). Manca se l'angolo cambia meno di 15°.
    public var meta: Double?
    /// Un punto dell'angolo non è stato visto ma ricavato (piede fermo, bilanciere sulle spalle).
    public var ricavato: Bool?
    public var escursione: Double? { massimo.flatMap { a in minimo.map { a - $0 } } }
    var vuoto: Bool { partenza == nil && arrivo == nil && minimo == nil && massimo == nil && primo == nil }
}

/// Il corpo durante una ripetizione. Un angolo che non si è visto abbastanza non c'è: non si inventa.
public struct RipetizioneCorpo: Codable, Equatable, Sendable {
    /// Inizio della discesa (o della salita, se si parte dal basso), inizio e fine della salita: secondi dall'inizio del filmato.
    public var dal: Double, inizio: Double, fine: Double
    /// Durate in secondi. Discesa e sosta sono nulle quando non ci sono.
    public var salita: Double, discesa: Double?, sosta: Double?
    public var angoli: [String: Arco]
    /// Vista da davanti o da dietro, in parti della larghezza delle spalle: quanto il bacino si sposta di lato rispetto ai piedi (positivo =
    /// verso la **propria** sinistra) e quanto le ginocchia si avvicinano mentre si spinge, rispetto a com'erano in discesa
    /// alla stessa altezza.
    public var bacinoLato: Double?, ginocchiaDentro: Double?
    /// Vista da davanti o da dietro, in gradi: quanto è inclinata di solito, durante la salita, la linea tra le mani. Positivo = la sinistra è più
    /// in alto. (La linea delle spalle no: sul banco di prova non segue quella vera.)
    public var mani: Double?
}

/// Tutto ciò che il corpo dice di una serie. I numeri sono **stime** da una sola fotocamera: il margine lo mette il motore, dal banco di prova.
public struct MisuraCorpo: Codable, Equatable, Sendable {
    /// Che cosa impedisce o indebolisce la lettura del corpo: la schermata lo dice con parole sue.
    public enum Difetto: String, Codable, Sendable { case nonDiLato, nonDiFronte, sbieco, coperto, disco, altri, pochiFotogrammi, storto, piccolo, mosso }
    /// Cambia quando cambia il modo di misurare: due misure fatte in modo diverso non si confrontano da sole.
    public static let metodo = 1
    public var metodo = MisuraCorpo.metodo
    public var profilo: String, stimatore: String
    public var vista: Vista, apertura: Double, fps: Double, copertura: Double
    public var ripetizioni: [RipetizioneCorpo]
    public var difetti: [Difetto]
}

/// Dal corpo nel tempo ai numeri di ogni ripetizione.
public struct AnalisiCorpo: Sendable {
    public let misura: MisuraCorpo, traccia: TracciaCorpo
    /// Un angolo vale in una ripetizione se i suoi punti si sono visti in almeno questa parte del movimento.
    static let vistoMinimo = 0.8

    /// `salite`: le ripetizioni già contate dal disco; senza, si contano dal corpo. `beccheggio`: di quanto il telefono guardava in su o in giù.
    public init?(
        _ t: TracciaCorpo, profilo: Profilo, salite: [Ripetizione]? = nil, stimatore: String, beccheggio: Double? = nil, altezzaVista: Double? = nil,
        mosso: Double = 0
    ) {
        traccia = t; var difetti: [MisuraCorpo.Difetto] = []
        let voluta = profilo.viste.contains(t.vista)
        if t.vista == .sbieco { difetti.append(.sbieco) } else if !voluta { difetti.append(profilo.viste.first == .fronte ? .nonDiFronte : .nonDiLato) }
        if t.copertura < 0.8 { difetti.append(.coperto) }; if t.coperti > 0.25 { difetti.append(.disco) }; if t.altri > 0.5 { difetti.append(.altri) };
        if t.fps < 12 { difetti.append(.pochiFotogrammi) }
        if abs(beccheggio ?? 0) > 20 { difetti.append(.storto) }
        // lo spostamento è già stato tolto (`Lettura`), ma oltre un ventesimo del busto cambia anche il punto di vista
        if mosso > t.busto * 0.05 { difetti.append(.mosso) }
        if let h = altezzaVista, t.busto / h < 0.09 { difetti.append(.piccolo) }  // il busto è circa un terzo della persona: sotto, è alta meno di un quarto dell'immagine

        let fasi: [Fasi] = salite.map { $0.map(Fasi.init) } ?? Self.conta(t, profilo)
        // gli angoli si leggono solo di lato: da davanti o di sbieco i segmenti si accorciano per prospettiva e il numero non vuol dire niente
        let angoli =
            t.vista == .lato && profilo.sdraiato != true ? profilo.angoli.compactMap { a in t.angolo(a).map { (a, $0.valori, $0.visto, $0.ricavato) } } : []
        misura = MisuraCorpo(
            profilo: profilo.id, stimatore: stimatore, vista: t.vista, apertura: t.apertura, fps: t.fps, copertura: t.copertura,
            ripetizioni: fasi.map { f in
                let da = t.indice(f.dal), i = t.indice(f.inizio), j = max(t.indice(f.fine), i + 1); var o: [String: Arco] = [:]
                for (a, v, visto, ricavato) in angoli where j < v.count {
                    var q = Self.arco(v, visto, da: da, i: i, j: j); if ricavato { q.ricavato = true }; if !q.vuoto { o[a.rawValue] = q }
                }
                var r = RipetizioneCorpo(dal: f.dal, inizio: f.inizio, fine: f.fine, salita: f.fine - f.inizio, discesa: f.discesa, sosta: f.sosta, angoli: o)
                if t.vista == .fronte, profilo.sdraiato != true { Self.davanti(t, da: da, i: i, j: j, &r) }
                return r
            }, difetti: difetti)
    }

    struct Fasi {
        var dal: Double, inizio: Double, fine: Double, discesa: Double?, sosta: Double?
        init(dal: Double, inizio: Double, fine: Double, discesa: Double?, sosta: Double?) {
            self.dal = dal; self.inizio = inizio; self.fine = fine; self.discesa = discesa; self.sosta = sosta
        }
        init(_ r: Ripetizione) {
            self.init(dal: r.inizio - (r.discesa ?? 0) - (r.sosta ?? 0), inizio: r.inizio, fine: r.fine, discesa: r.discesa, sosta: r.sosta)
        }
    }

    static func arco(_ v: [Double], _ visto: [Bool], da: Int, i: Int, j: Int) -> Arco {
        func pieno(_ a: Int, _ b: Int, _ parte: Double) -> Bool { Double((a...b).filter { visto[$0] }.count) >= parte * Double(b - a + 1) }
        // un estremo vale se si è visto anche subito prima e subito dopo: ai bordi di un tratto coperto non si sa se era davvero il massimo
        func estremo(_ meglio: (Double, Double) -> Bool) -> Double? {
            guard pieno(da, j, 0.5), let k = (da...j).filter({ visto[$0] }).max(by: { meglio(v[$1], v[$0]) }) else { return nil }
            return (max(da, k - 3)...min(j, k + 3)).allSatisfy { visto[$0] } ? v[k] : nil
        }
        let q = i + max(1, (j - i) * 2 / 5), m = (i + j) / 2, cammino = v[j] - v[i]; var o = Arco()
        if visto[i] { o.partenza = v[i] }; if visto[j] { o.arrivo = v[j] }; o.massimo = estremo(>); o.minimo = estremo(<)
        if visto[i], pieno(i, q, vistoMinimo) { o.primo = (i...q).filter { visto[$0] }.map { v[$0] - v[i] }.max { abs($0) < abs($1) } }
        if visto[i], visto[j], visto[m], abs(cammino) >= 15 { o.meta = (v[m] - v[i]) / cammino }; return o
    }

    /// Senza disco si conta l'altezza del punto guida. Le soglie delle salite sono in metri, qui i metri non ci sono: si usa la gamba come se
    /// fosse lunga 85 cm, **solo per contare**. Nessun numero in metri o in metri al secondo esce da qui.
    static func conta(_ t: TracciaCorpo, _ p: Profilo) -> [Fasi] {
        guard let (alta, visto) = altezza(t, p.guida) else { return [] }; let y = p.inGiu == true ? alta.map { -$0 } : alta
        let v = Segnale.derivata(y, t.fs); var o: [Fasi] = [], scorsa = 0
        for (a, b) in Analisi.salite(y, v, t.fs) {
            let nascosti = (a...b).filter { !visto[$0] }.count; let g = Analisi.discesa(y, v, t.fs, da: scorsa, a: a, corsa: y[b] - y[a]); scorsa = b
            guard Double(nascosti) < 0.3 * Double(b - a) else { continue }
            let d = g.map { t.tempo[$0.1] - t.tempo[$0.0] }, s = g.map { t.tempo[a] - t.tempo[$0.1] }
            o.append(Fasi(dal: g.map { t.tempo[$0.0] } ?? t.tempo[a], inizio: t.tempo[a], fine: t.tempo[b], discesa: d, sosta: s))
        }
        return o
    }
    private static func altezza(_ t: TracciaCorpo, _ guida: String) -> ([Double], [Bool])? {
        let q = (["S", "D"] as [Character]).compactMap { c in PuntoCorpo(guida, c).flatMap { t.punti[$0] } };
        guard let primo = q.first, t.busto > 0 else { return nil }
        // la media dei due lati: di profilo quasi coincidono, da davanti toglie le oscillazioni
        let k = 0.52 / t.busto  // busto (spalla–anca) circa 52 cm quando la gamba è di 85: vale solo per le soglie del conteggio
        let y = primo.y.indices.map { (i: Int) -> Double in
            var s = 0.0; for p in q { s += p.y[i] }; return s / Double(q.count) * k
        }
        return (y, primo.visto.indices.map { i in q.contains { $0.visto[i] } })
    }

    /// Da davanti niente angoli delle ginocchia: solo quanto si spostano i punti, in parti della larghezza delle spalle.
    private static func davanti(_ t: TracciaCorpo, da: Int, i: Int, j: Int, _ r: inout RipetizioneCorpo) {
        func p(_ n: String, _ c: Character) -> TracciaCorpo.Punto? { PuntoCorpo(n, c).flatMap { t.punti[$0] } }
        guard let ss = p("spalla", "S"), let sd = p("spalla", "D"), j < t.tempo.count else { return }
        func visti(_ q: [TracciaCorpo.Punto]) -> Bool {
            let n = (da...j).filter { k in q.allSatisfy { $0.visto[k] } }.count; return Double(n) >= vistoMinimo * Double(j - da + 1)
        }
        let larghezze = (da...j).map { ss.x[$0] - sd.x[$0] }; let largo = abs(Segnale.mediana(larghezze) ?? 0);
        guard largo > 0, visti([ss, sd]) else { return }
        // da davanti la propria sinistra è a destra nell'immagine, da dietro a sinistra: lo dicono i nomi delle spalle
        let verso = (Segnale.mediana(larghezze) ?? 0) > 0 ? 1.0 : -1.0
        if let ps = p("polso", "S"), let pd = p("polso", "D"), visti([ps, pd]) {
            r.mani = Segnale.mediana((i...j).map { k in atan2(ps.y[k] - pd.y[k], abs(ps.x[k] - pd.x[k])) * 180 / .pi })
        }
        if let sa = p("anca", "S"), let ad = p("anca", "D"), let cs = p("caviglia", "S"), let cd = p("caviglia", "D"), visti([sa, ad, cs, cd]) {
            let d = (da...j).map { (k: Int) -> Double in
                let bacino = sa.x[k] + ad.x[k], piedi = cs.x[k] + cd.x[k]; return (bacino - piedi) / 2 / largo * verso
            }
            let fermo = da < i ? d[0] : d[j - da]  // com'era in alto
            r.bacinoLato = d.map { $0 - fermo }.max { abs($0) < abs($1) }
        }
        guard let gs = p("ginocchio", "S"), let gd = p("ginocchio", "D"), let sa = p("anca", "S"), let ad = p("anca", "D"), visti([gs, gd, sa, ad]) else {
            return
        }
        // salendo le ginocchia tornano comunque verso i piedi: si confronta la loro distanza con quella che avevano in discesa alla stessa altezza
        let quota = { (k: Int) in sa.y[k] + ad.y[k] }, larghe = { (k: Int) in abs(gs.x[k] - gd.x[k]) / largo }
        let giu = Array(da...i), su = Array(i...(i + max(1, (j - i) * 3 / 5))); guard giu.count > 5 else { return }
        let stretti = su.compactMap { k -> Double? in
            guard let g = giu.min(by: { abs(quota($0) - quota(k)) < abs(quota($1) - quota(k)) }), abs(quota(g) - quota(k)) < largo * 0.1 else { return nil }
            return larghe(g) - larghe(k)
        }
        if stretti.count > su.count / 2 { r.ginocchiaDentro = stretti.max() }
    }
}
