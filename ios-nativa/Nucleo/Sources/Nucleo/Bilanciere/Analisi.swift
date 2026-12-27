import Foundation

/// Un fotogramma già seguito: dove si trova il disco, in pixel raddrizzati (vedi `Livella`).
public struct Campione: Sendable {
    public var tempo: Double, disco: Disco, perso: Bool, fiducia: Double
    public init(tempo: Double, disco: Disco, perso: Bool, fiducia: Double) {
        self.tempo = tempo; self.disco = disco; self.perso = perso; self.fiducia = fiducia
    }
}

/// Lo spostamento dello sfondo in un istante, in pixel raddrizzati.
public struct Spostamento: Sendable {
    public var tempo: Double, x: Double, y: Double
    public init(tempo: Double, x: Double, y: Double) { self.tempo = tempo; self.x = x; self.y = y }
}

/// Una salita del bilanciere. Lunghezze in metri, tempi in secondi, velocità in metri al secondo, sempre in verticale.
public struct Ripetizione: Codable, Equatable, Sendable {
    /// Inizio e fine della salita, dall'inizio del filmato.
    public var inizio: Double, fine: Double
    public var media: Double, picco: Double
    /// Media della sola parte in cui si spinge davvero: si ferma quando il bilanciere rallenta più di quanto farebbe la sola gravità.
    public var propulsiva: Double
    public var corsa: Double
    /// La discesa appena prima e la sosta tra le due; nulle quando non ci sono (la prima ripetizione di uno stacco).
    public var discesa: Double?, sosta: Double?
    /// Quanto si sposta avanti e indietro durante la salita.
    public var lato: Double
    /// Quanto la strada di questa salita si stacca da quella tipica delle altre, nel punto peggiore. Serve almeno un terzetto di salite viste bene.
    public var diversa: Double?
    /// Il punto più lento a metà salita: quota della corsa (0–1) e velocità. Nullo se la salita non ha un vero rallentamento.
    public var puntoLento: Double?, velocitaLenta: Double?
    /// Falso se in quel tratto il disco era coperto: si mostra la ripetizione, non i suoi numeri.
    public var certa: Bool
    public var salita: Double { fine - inizio }
}

public struct MisuraBilanciere: Codable, Equatable, Sendable {
    public enum Qualita: String, Codable, Sendable { case buona, discreta, scarsa }
    /// Che cosa ha abbassato la qualità: la schermata lo dice con parole sue.
    public enum Difetto: String, Codable, Sendable { case pochiFotogrammi, lontano, coperto, profondita, sbieco, storto, mosso }
    public var ripetizioni: [Ripetizione]
    public var qualita: Qualita
    public var difetti: [Difetto]
    /// Fotogrammi al secondo veri, dagli orari del filmato.
    public var fps: Double
    /// Metri per pixel raddrizzato.
    public var scala: Double
    /// Incertezza tipica sulla velocità media di una ripetizione: scala e rumore, non gli errori di posizione del telefono.
    public var margine: Double
    /// Il telefono sapeva dov'è la verticale: senza, «quanto sale dritto» non si può dire.
    public var verticale: Bool?

    /// Calo dalla ripetizione più veloce all'ultima, come negli studi. Serve almeno due ripetizioni certe.
    public var calo: Double? {
        let b = ripetizioni.filter(\.certa).map(\.media); guard b.count >= 2, let m = b.max(), m > 0, ripetizioni.last?.certa == true else { return nil }
        return max(0, (m - b.last!) / m)
    }
}

/// Dalle posizioni alle ripetizioni, con lo stesso metodo del riferimento di laboratorio di Renner 2024 (10.1371/journal.pone.0313919).
public struct Analisi: Sendable {
    /// Taglio del filtro, in Hz (Butterworth di quarto ordine senza ritardo): Renner usa 10; Nagao 2022 trova migliore 11,6 in verticale.
    public static let taglio = 10.0
    /// Una salita comincia e finisce a 0,02 m/s e deve percorrere almeno 10 cm (Renner 2024).
    public static let soglia = 0.02, corsaMinima = 0.10
    static let gravita = 9.81

    public let misura: MisuraBilanciere
    /// Ogni istante a passo costante: tempo, altezza e avanzamento in metri, velocità verticale. Per i grafici.
    public let tempo: [Double], altezza: [Double], avanti: [Double], velocita: [Double]

    /// `sfondo`: quanto si è spostato lo sfondo (`Fermezza`), se si è guardato: un telefono mosso si corregge, e si dice.
    /// `raggio`: quello vero del disco, in metri (0,225 per i dischi da gara e i bumper).
    public init?(_ campioni: [Campione], raggio: Double, inclinazione: Double? = nil, sfondo: [Spostamento] = []) {
        var c = Self.ordinati(campioni); guard c.count >= 12, raggio > 0.05 else { return nil }
        // sotto qualche pixel è rumore della misura, non un movimento: correggerlo peggiorerebbe le cose
        let mosso = sfondo.map { hypot($0.x, $0.y) }.max() ?? 0; let rp = c.map(\.disco.raggioY).sorted()[c.count / 2]
        if mosso > max(2.5, 0.02 * rp), sfondo.count > 3 {
            let t = c.map(\.tempo);
            let sx = Self.ricampiona(sfondo.map(\.tempo), sfondo.map(\.x), t), sy = Self.ricampiona(sfondo.map(\.tempo), sfondo.map(\.y), t)
            for i in c.indices { c[i].disco.x -= sx[i]; c[i].disco.y -= sy[i] }
        }
        let buoni = c.filter { !$0.perso };
        guard buoni.count >= 12, let primo = c.first?.tempo, let ultimo = c.last?.tempo, ultimo - primo > 0.3 else { return nil }
        // la scala è una sola: a telefono raddrizzato il disco resta grande uguale. Se cambia, si sta avvicinando o allontanando.
        let rr = buoni.map(\.disco.raggioY).sorted(); let r = rr[rr.count / 2]; guard r > 4 else { return nil }
        let scala = raggio / r; let passi = zip(c.dropFirst(), c).map { $0.tempo - $1.tempo }.sorted(); let fps = 1 / passi[passi.count / 2]
        // passo costante, sugli orari veri; i buchi si uniscono con una curva e si segnano
        let fs = min(240, max(60, fps)); let n = Int((ultimo - primo) * fs) + 1
        let t = (0..<n).map { primo + Double($0) / fs }
        var y = Self.ricampiona(buoni.map(\.tempo), buoni.map { $0.disco.y * scala }, t),
            x = Self.ricampiona(buoni.map(\.tempo), buoni.map { $0.disco.x * scala }, t)
        let grezza = y; y = Self.filtra(y, fs, min(Self.taglio, fps * 0.36)); x = Self.filtra(x, fs, min(Self.taglio, fps * 0.36))
        let v = Self.derivata(y, fs), a = Self.derivata(v, fs)
        var coperto = [Bool](repeating: false, count: n); var k = 0
        for i in 0..<n {  // coperto se il fotogramma buono più vicino è lontano
            while k + 1 < buoni.count, buoni[k + 1].tempo <= t[i] { k += 1 }
            let prima = buoni[k].tempo, dopo = k + 1 < buoni.count ? buoni[k + 1].tempo : prima
            coperto[i] = t[i] >= prima && dopo - prima > max(0.05, 3.5 / fps) || t[i] - prima > 0.05 && k == buoni.count - 1
        }
        tempo = t; altezza = y; avanti = x; velocita = v
        let salite = Self.salite(y, v, fs); var rip: [Ripetizione] = []; var fineScorsa = 0
        for (da, al) in salite {
            let d = Double(al - da) / fs, corsa = y[al] - y[da]; var spinta = al
            for i in da...al where v[i] > 0 && a[i] <= -Self.gravita && i > da + (al - da) / 4 { spinta = i; break }
            let tratto = da...al; let (lento, quota) = Self.puntoLento(Array(v[tratto]), Array(y[tratto]))
            let (discesa, sosta) = Self.discesa(y, v, fs, da: fineScorsa, a: da, corsa: corsa)
            let nascosti = coperto[tratto].reduce(0) { $0 + ($1 ? 1 : 0) }
            rip.append(
                Ripetizione(
                    inizio: t[da], fine: t[al], media: corsa / d, picco: v[tratto].max()!, propulsiva: (y[spinta] - y[da]) / (Double(max(1, spinta - da)) / fs),
                    corsa: corsa,
                    discesa: discesa, sosta: sosta, lato: x[tratto].max()! - x[tratto].min()!, puntoLento: quota, velocitaLenta: lento,
                    certa: Double(nascosti) < 0.06 * Double(tratto.count) && !coperto[da] && !coperto[al]))
            fineScorsa = al
        }
        let strade = salite.map { Self.strada(Array(x[$0.0...$0.1]), Array(y[$0.0...$0.1])) }; let viste = rip.indices.filter { rip[$0].certa }
        if viste.count >= 3 { for i in viste { rip[i].diversa = Self.scarto(strade[i], viste.filter { $0 != i }.map { strade[$0] }) } }

        // qualità: ciò che si può controllare dal filmato, senza un riferimento
        var difetti: [MisuraBilanciere.Difetto] = [], gravi = 0;
        func segna(_ d: MisuraBilanciere.Difetto, _ lieve: Bool, _ grave: Bool) { if lieve { difetti.append(d) }; if grave { gravi += 1 } }
        let q = { (p: Double) in rr[Int(p * Double(rr.count - 1))] }; let cambio = (q(0.95) - q(0.05)) / r
        let rx = buoni.map { $0.disco.raggioX / $0.disco.raggioY }.sorted()[buoni.count / 2];
        let dentro = rip.isEmpty ? 0 : Double(rip.filter { !$0.certa }.count) / Double(rip.count)
        let persi = 1 - Double(buoni.count) / Double(c.count)
        segna(.pochiFotogrammi, fps < 55, fps < 24)
        segna(.lontano, r < 45, r < 22)
        segna(.coperto, dentro > 0 || persi > 0.05, dentro > 0.5 || persi > 0.35)
        segna(.profondita, cambio > 0.05, cambio > 0.14)
        segna(.sbieco, rx < 0.92, rx < 0.80)  // circa 23 e 37 gradi
        segna(.storto, abs(inclinazione ?? 0) > 20, abs(inclinazione ?? 0) > 35)
        segna(.mosso, mosso * scala > 0.012, mosso * scala > 0.12)
        let resto = zip(grezza, y).map { abs($0 - $1) }.sorted()[n / 2] * 1.4826; let durata = max(0.3, rip.map(\.salita).min() ?? 0.5);
        let vm = rip.map(\.media).max() ?? 0.5
        let s = max(0.012, min(0.05, cambio / 2)); let scatto = 0.5 / max(1, fps) / durata * vm  // l'inizio e la fine si sanno a metà fotogramma
        let margine = ((s * vm) * (s * vm) + (2 * resto / durata) * (2 * resto / durata) + scatto * scatto).squareRoot()
        misura = MisuraBilanciere(
            ripetizioni: rip, qualita: gravi > 0 ? .scarsa : difetti.isEmpty ? .buona : .discreta, difetti: difetti, fps: fps, scala: scala, margine: margine,
            verticale: inclinazione != nil)
    }

    private static func ordinati(_ c: [Campione]) -> [Campione] {
        var o: [Campione] = []; for k in c.sorted(by: { $0.tempo < $1.tempo }) where k.tempo > (o.last?.tempo ?? -1e9) + 1e-5 { o.append(k) }; return o
    }

    /// Curva di Hermite tra gli orari veri: esatta sui fotogrammi, morbida in mezzo.
    static func ricampiona(_ t: [Double], _ v: [Double], _ dove: [Double]) -> [Double] {
        let n = t.count; var m = [Double](repeating: 0, count: n)
        for i in 0..<n { let a = max(0, i - 1), b = min(n - 1, i + 1); m[i] = (v[b] - v[a]) / (t[b] - t[a]) }
        var k = 0
        return dove.map { q in
            while k + 2 < n, t[k + 1] <= q { k += 1 }
            if q <= t[0] { return v[0] }; if q >= t[n - 1] { return v[n - 1] }
            let h = t[k + 1] - t[k], u = (q - t[k]) / h, u2 = u * u, u3 = u2 * u
            let a: Double = (2 * u3 - 3 * u2 + 1) * v[k], b: Double = (u3 - 2 * u2 + u) * h * m[k], c: Double = (3 * u2 - 2 * u3) * v[k + 1],
                d: Double = (u3 - u2) * h * m[k + 1]
            return a + b + c + d
        }
    }
    /// Butterworth di secondo ordine avanti e indietro: quarto ordine, nessun ritardo. Ai bordi il segnale si prolunga a specchio.
    static func filtra(_ v: [Double], _ fs: Double, _ fc: Double) -> [Double] {
        let giusto = min(fs * 0.45, fc / pow(2.0.squareRoot() - 1, 0.25)); let w = tan(.pi * giusto / fs), k = 2.0.squareRoot() * w, n = 1 + k + w * w
        let b0 = w * w / n, b1 = 2 * b0, a1 = 2 * (w * w - 1) / n, a2 = (1 - k + w * w) / n
        let m = min(v.count - 1, Int(fs / 2)); let ultimo = v.count - 1
        var p: [Double] = []; p.reserveCapacity(v.count + 2 * m)
        for i in stride(from: m, through: 1, by: -1) { p.append(2 * v[0] - v[i]) }
        p += v; for i in 1...m { p.append(2 * v[ultimo] - v[ultimo - i]) }
        func passa(_ s: [Double]) -> [Double] {
            var o = s, x1 = s[0], x2 = s[0], y1 = s[0], y2 = s[0]
            for i in 0..<s.count {
                var y: Double = b0 * s[i]; y += b1 * x1; y += b0 * x2; y -= a1 * y1; y -= a2 * y2; x2 = x1; x1 = s[i]; y2 = y1; y1 = y; o[i] = y
            }
            return o
        }
        return Array(passa(passa(p).reversed()).reversed()[m..<(m + v.count)])
    }
    static func derivata(_ y: [Double], _ fs: Double) -> [Double] {
        let n = y.count;
        return (0..<n).map { (i: Int) -> Double in
            let a = max(0, i - 1), b = min(n - 1, i + 1); return (y[b] - y[a]) * fs / Double(b - a)
        }
    }

    /// Le salite vere: più veloci della soglia, lunghe almeno 10 cm. Un quasi arresto a metà (la ripetizione più dura) non le spezza; un tratto
    /// lentissimo in testa o in coda (il bilanciere che oscilla da fermi) non le allunga; le salite molto più corte delle altre non contano
    /// (stacco dai supporti, risalita dopo la presa in una girata).
    static func salite(_ y: [Double], _ v: [Double], _ fs: Double) -> [(Int, Int)] {
        var f: [(Int, Int)] = []; var i = 0
        while i < v.count {
            guard v[i] > soglia else { i += 1; continue }; var j = i; while j + 1 < v.count, v[j + 1] > soglia { j += 1 }; f.append((i, j)); i = j + 1
        }
        var u: [(Int, Int)] = []
        for s in f where y[s.1] - y[s.0] > 0.02 {  // sotto i 2 cm è un tremolio
            // il rimbalzo a terra prima di ripartire, o l'assestamento in cima, non sono metà di una ripetizione: ognuna delle due parti ne è
            // almeno un quinto, se in mezzo ci si è fermati
            if let p = u.last, Double(s.0 - p.1) / fs < 1.5, y[p.1] - y[p.1...s.0].min()! < 0.015,
                Double(s.0 - p.1) / fs < 0.25 || min(y[p.1] - y[p.0], y[s.1] - y[s.0]) > 0.2 * (y[s.1] - y[p.0])
            {
                u[u.count - 1].1 = s.1
            } else {
                u.append(s)
            }
        }
        let lento = 0.05, tanto = Int(0.25 * fs)
        u = u.map { s in
            var (a, b) = s; var k = a; while k < b, v[k] < lento { k += 1 }; if k - a > tanto { a = k }
            k = b; while k > a, v[k] < lento { k -= 1 }; if b - k > tanto { b = k }
            // lo stesso quando la sosta non si è vista come tale, perché la posizione deriva appena
            k = a
            while k < b {
                guard v[k] < lento else { k += 1; continue }; var j = k; while j + 1 < b, v[j + 1] < lento { j += 1 }
                if j - k > tanto { if y[k] - y[a] < 0.2 * (y[b] - y[a]) { a = j + 1 } else if y[b] - y[j] < 0.2 * (y[b] - y[a]) { b = k; break } }; k = j + 1
            }
            return (a, b)
        }
        u = u.filter { y[$0.1] - y[$0.0] >= corsaMinima && $0.1 - $0.0 > Int(0.1 * fs) }
        // una salita già cominciata, o non ancora finita, quando il filmato inizia o finisce non si può misurare
        u = u.filter { v[max(0, $0.0 - 1)] <= soglia * 1.5 || $0.0 > 2 }.filter { $0.1 < v.count - 3 }.filter { $0.0 > 2 }
        let corse = u.map { y[$0.1] - y[$0.0] }.sorted(); guard corse.count > 1 else { return u }
        let tipica = corse[corse.count - 1 - (corse.count - 1) / 4]; return u.filter { y[$0.1] - y[$0.0] >= 0.6 * tipica }
    }
    /// Il minimo tra due massimi: la zona in cui la salita rallenta davvero (almeno un decimo sotto il primo massimo).
    static func puntoLento(_ v: [Double], _ y: [Double]) -> (Double?, Double?) {
        guard v.count > 8, let cima = y.last, let fondo = y.first, cima > fondo else { return (nil, nil) }
        var meglio: (Int, Double)?; var primo = 0.0; var dopo = [Double](repeating: 0, count: v.count); var m = 0.0
        for i in stride(from: v.count - 1, through: 0, by: -1) { m = max(m, v[i]); dopo[i] = m }
        for i in 0..<v.count {
            primo = max(primo, v[i]); let calo = min(primo, dopo[i]) - v[i]; if calo > 0.1 * primo, calo > (meglio?.1 ?? 0) { meglio = (i, calo) }
        }
        return meglio.map { (v[$0.0], (y[$0.0] - fondo) / (cima - fondo)) } ?? (nil, nil)
    }
    /// Dov'è il bilanciere in orizzontale a 21 quote della salita, dal basso all'alto. Si parte sempre da zero: chi riparte un passo più avanti fa la stessa strada.
    static func strada(_ x: [Double], _ y: [Double]) -> [Double] {
        guard let fondo = y.first, let cima = y.last, cima > fondo else { return [] }; var k = 0
        let p = (0...20).map { (q: Int) -> Double in
            let h = fondo + (cima - fondo) * Double(q) / 20; while k + 1 < y.count, y[k] < h { k += 1 }; return x[k]
        }
        return p.map { $0 - p[0] }
    }
    /// Lo scarto più grande dalla strada tipica (mediana, quota per quota) delle altre.
    static func scarto(_ s: [Double], _ altre: [[Double]]) -> Double {
        s.indices.map { q in
            let o = altre.map { $0[q] }.sorted(); return abs(s[q] - (o[(o.count - 1) / 2] + o[o.count / 2]) / 2)
        }.max() ?? 0
    }
    static func discesa(_ y: [Double], _ v: [Double], _ fs: Double, da: Int, a: Int, corsa: Double) -> (Double?, Double?) {
        guard a > da + 4 else { return (nil, nil) }; var giu: (Int, Int)?; var i = a
        while i > da {
            guard v[i] < -soglia else { i -= 1; continue }; var j = i; while j - 1 > da, v[j - 1] < -soglia { j -= 1 }
            if y[j] - y[i] > 0.5 * corsa { giu = (j, i); break }; i = j - 1
        }
        guard let g = giu, Double(a - g.1) / fs < 6 else { return (nil, nil) }; return (Double(g.1 - g.0) / fs, Double(a - g.1) / fs)
    }
}
