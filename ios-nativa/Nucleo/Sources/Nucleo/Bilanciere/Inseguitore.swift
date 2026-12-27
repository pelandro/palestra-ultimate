import Foundation

/// Il disco in un istante, nelle coordinate raddrizzate. Visto di sbieco il cerchio è un'ellisse, anche inclinata: un punto (p, q) della
/// faccia (dentro il cerchio di raggio 1) cade in (x + raggioX·p, y + raggioY·q + piega·p). Le verticali restano verticali, quindi
/// `raggioY` è sempre una misura giusta del raggio, da qualunque lato si riprenda.
public struct Disco: Sendable, Equatable {
    public var x: Double, y: Double, raggioX: Double, raggioY: Double, piega: Double
    public init(x: Double, y: Double, raggioX: Double, raggioY: Double, piega: Double = 0) {
        self.x = x; self.y = y; self.raggioX = raggioX; self.raggioY = raggioY; self.piega = piega
    }
    @inline(__always) func punto(_ p: Double, _ q: Double) -> (x: Double, y: Double) { (x + raggioX * p, y + raggioY * q + piega * p) }
}

/// Segue la **faccia del disco**, fotogramma per fotogramma, sotto il pixel.
///
/// Due occhi indipendenti: il **bordo** (assoluto, non scivola mai, ma si perde contro uno sfondo scuro) e la **superficie** (scritte, anelli,
/// graffi: precisissima, ma relativa a un'immagine di riferimento). La superficie dà il movimento, il bordo corregge piano piano la posizione.
/// Non si guarda il centro: la punta del bilanciere sporge verso il telefono anche di 25 cm e, più vicina, sembra muoversi di più del disco
/// su cui si prende la misura.
public final class Inseguitore {
    public struct Passo: Sendable {
        public let disco: Disco
        /// Da 0 (perso) a 1.
        public let fiducia: Double
        /// Posizione solo prevista: il disco era coperto o fuori.
        public let perso: Bool
        /// La rotazione del disco dall'inizio, in radianti.
        public let giro: Double
    }
    private let livella: Livella
    private var ora: Disco
    private var giro = 0.0
    private var vx = 0.0, vy = 0.0, vg = 0.0
    private var tempo: Double?
    private var sbaglio = (x: 0.0, y: 0.0)  // quanto la superficie è lontana dal bordo, corretta piano
    private var rif: Riferimento?
    private var primoRif: (rif: Riferimento, sbaglio: (x: Double, y: Double))?  // la prima immagine, nitida: ci si torna appena si può
    private var conta = 0
    private var persoDa = 0.0, cercato = -1.0, tentativi = 0
    private var certo: Disco  // l'ultimo posto dove si è visto davvero
    /// Quanto combaciano superficie e bordo nell'ultimo fotogramma: per le prove.
    private(set) var voti = (superficie: 0.0, bordo: 0.0, riferimenti: 0)
    private var primo = true
    private var disegnato = false  // la superficie si è già riconosciuta bene: se sparisce vuol dire qualcosa
    public private(set) var disco: Disco

    public init(livella: Livella, disco: Disco) { self.livella = livella; ora = disco; certo = disco; self.disco = disco }

    // I punti della superficie: tra il 35% e il 93% del raggio, tutti alla stessa distanza (disposizione a girasole).
    private static let punti: [(p: Double, q: Double)] = {
        let n = 620; let oro = Double.pi * (3 - 5.0.squareRoot()); let da = 0.35 * 0.35, a = 0.93 * 0.93
        return (0..<n).map { i in
            let r = (da + (a - da) * (Double(i) + 0.5) / Double(n)).squareRoot(), t = Double(i) * oro; return (r * cos(t), r * sin(t))
        }
    }()
    private struct Riferimento {
        var valori: [Float], dp: [Float], dq: [Float], buoni: [Bool]
        var peso: [Double]  // quanto disegno c'è in ogni punto: una zona liscia combacia ovunque e non prova niente
        var raggioX: Double, raggioY: Double, giro: Double
        var contrasto: Double
        var fuori: [Double]  // quanto spesso un punto non torna mentre il resto si muove: era qualcosa davanti al disco, non il disco
        var x: Double, y: Double
    }

    /// `tempo` in secondi, dagli orari veri del filmato: con la frequenza variabile contare i fotogrammi darebbe velocità sbagliate.
    public func segui(_ q: Quadro, tempo t: Double) -> Passo {
        let dt = tempo.map { max(1e-4, t - $0) } ?? 0; tempo = t
        if primo {
            primo = false
            rif = riferimento(q, ora, 0, cercaBordo(q, livella, ora, finestra: 0.05)); primoRif = rif.map { ($0, (0, 0)) }; disco = ora
            return Passo(disco: ora, fiducia: 1, perso: false, giro: 0)
        }
        // due ipotesi: continua come prima, oppure si è fermato di colpo (il disco che tocca terra)
        var vie: [(Disco, Double)] = [(sposta(ora, vx * dt, vy * dt), giro + vg * dt)]
        if hypot(vx, vy) * dt > 1.5 { vie.append((sposta(ora, vx * dt * 0.4, vy * dt * 0.4), giro + vg * dt * 0.4)); vie.append((ora, giro)) }
        // con pochi fotogrammi al secondo tra uno e l'altro la velocità cambia molto: fino a 3 volte la gravità. Si prova a passi fitti,
        // perché le scritte combaciano solo da vicino
        let salto = 30 * dt * dt / 0.225 * ora.raggioY, passo = max(2, 0.02 * ora.raggioY)
        if salto > 1.5 {
            for k in stride(from: -salto, through: salto, by: min(salto, passo)) {
                for h in salto > passo ? [-passo, 0, passo] : [0] { vie.append((sposta(ora, vx * dt + h, vy * dt + k), giro + vg * dt)) }
            }
        }
        // dopo un buco si cerca attorno all'ultimo posto certo, in un'area che cresce con il tempo, anche girando il disco e con le due immagini
        let corrente = rif, sbaglioOra = sbaglio
        if persoDa > 0, t - cercato > max(0.03, 0.15 * persoDa) {
            cercato = t; tentativi += 1; if tentativi % 2 == 0, voti.riferimenti > 0, let p = primoRif { rif = p.rif; sbaglio = p.sbaglio }
            let l = min(2, 0.2 + persoDa * 2) * ora.raggioY, s = 1.5 * passo,
                c = Disco(x: (certo.x + ora.x) / 2, y: (certo.y + ora.y) / 2, raggioX: ora.raggioX, raggioY: ora.raggioY, piega: ora.piega)
            for g in persoDa > 0.1 ? [-0.3, -0.15, 0, 0.15, 0.3] : [0] {
                for k in stride(from: -l, through: l, by: s) {
                    for h in stride(from: -l * 0.5, through: l * 0.5, by: s) { vie.append((sposta(c, h, k), giro + g)) }
                }
            }
        }
        var migliore: (sup: Superficie?, bor: Bordo?, voto: Double)?
        for v in scelte(q, vie) {
            var s = superficie(q, v.0, v.1); var saldo: Double = s?.voto ?? 0; var partenza = v.0
            if let s, saldo > 0.5 { partenza = s.disco }
            var b = cercaBordo(q, livella, partenza, finestra: saldo > 0.6 ? 0.05 : 0.09); var netto: Double = b?.voto ?? 0
            if netto < 0.8, saldo > 0.5, let altro = cercaBordo(q, livella, v.0, finestra: 0.09), altro.voto > netto + 0.05 { b = altro; netto = altro.voto }
            if let c = b, let d = s, netto > 0.7, hypot(c.disco.x - d.disco.x - sbaglio.x, c.disco.y - d.disco.y - sbaglio.y) > 0.03 * ora.raggioY {
                // non sono d'accordo: il bordo non scivola, quindi la superficie riparte da lì e, se non torna, non si usa
                let n = superficie(q, sposta(c.disco, -sbaglio.x, -sbaglio.y), v.1)
                if let n, hypot(c.disco.x - n.disco.x - sbaglio.x, c.disco.y - n.disco.y - sbaglio.y) < 0.03 * ora.raggioY, n.voto > 0.85 * saldo {
                    s = n
                } else if netto > saldo {
                    s = nil
                }
                saldo = s?.voto ?? 0
            }
            let voto: Double = max(saldo, 0.95 * netto) + 0.2 * min(saldo, netto)
            if voto > (migliore?.voto ?? -1) { migliore = (s, b, voto) }
            if voto > 0.95 { break }
        }
        var s = migliore?.sup; let b = migliore?.bor; conta += 1
        // si prova a tornare alla prima immagine: è nitida e non ha accumulato errori
        if voti.riferimenti > 0, let p = primoRif, conta % 5 == 0 || (s?.voto ?? 0) < 0.7 {
            let vecchio = rif; rif = p.rif; let da = s?.disco ?? b?.disco ?? vie[0].0
            // si torna solo dove anche il bordo dice che il disco è lì: altrimenti ogni ritorno sposterebbe la posizione di colpo
            if let n = superficie(q, da, s?.giro ?? vie[0].1), n.voto >= max(0.8, (s?.voto ?? 0) * 0.95),
                (b?.voto ?? 0) < 0.7 || concordi(n, b!, p.sbaglio)
            {
                s = n; sbaglio = p.sbaglio; voti.riferimenti = 0
            } else {
                rif = vecchio
            }
        }
        if let f = s, f.voto < 0.85, let n = separa(q, f, max(salto, 0.16 * ora.raggioY), passo) { s = n }
        let vs = s?.voto ?? 0, vb = b?.voto ?? 0; voti.superficie = vs; voti.bordo = vb
        if vs >= 0.75 { disegnato = true }
        // un disco con scritte e anelli che di colpo non si riconoscono più può essere coperto, e un pezzo di bordo può essere di qualunque altra
        // cosa: da solo vale se è quasi intero, o se lì sotto c'è ancora qualcosa che somiglia al disco
        let solido = vb >= 0.85 || !disegnato || (vb >= 0.42 && vs < 0.55 && b.map { somigliaAlDisco(q, $0.disco, giro + vg * dt) } ?? false)
        guard vs >= 0.55 || max(vs, vb) >= 0.42 && solido else {  // coperto: si tira dritto per poco, dichiarandolo
            persoDa += dt; rif = corrente; sbaglio = sbaglioOra
            if persoDa < 0.12 { ora = sposta(ora, vx * dt, vy * dt); giro += vg * dt } else { vx = 0; vy = 0; vg = 0 }
            disco = ora; return Passo(disco: ora, fiducia: 0, perso: true, giro: giro)
        }
        var nuovo = ora; var gira = giro + vg * dt
        if let s, vs >= 0.55 {
            gira = s.giro
            if let b, vb >= 0.45 {
                // il bordo corregge la superficie in circa un secondo, prima se la superficie è debole
                let k = min(1, dt / (0.3 + 1.2 * vs)) * vb; let ex = b.disco.x - (s.disco.x + sbaglio.x), ey = b.disco.y - (s.disco.y + sbaglio.y)
                let tetto = 0.04 * ora.raggioY; sbaglio.x += k * max(-tetto, min(tetto, ex)); sbaglio.y += k * max(-tetto, min(tetto, ey))
            }
            nuovo.x = s.disco.x + sbaglio.x; nuovo.y = s.disco.y + sbaglio.y
        } else if let b {
            nuovo.x = b.disco.x; nuovo.y = b.disco.y
            // lo scarto tra superficie e bordo resta quello di prima: una superficie che non combacia può essere ovunque
        }
        if let b, vb >= 0.5 {  // il raggio cambia piano: è la distanza dal telefono
            let k = min(1, dt / 0.25) * vb; nuovo.raggioX += k * (b.disco.raggioX - nuovo.raggioX); nuovo.raggioY += k * (b.disco.raggioY - nuovo.raggioY);
            nuovo.piega += k * (b.disco.piega - nuovo.piega)
        }
        if persoDa == 0 {
            // velocità smorzata quanto basta a non inseguire il rumore, ma pronta alle partenze
            let k = min(1, dt / 0.012); vx += k * ((nuovo.x - ora.x) / dt - vx); vy += k * ((nuovo.y - ora.y) / dt - vy); vg += k * ((gira - giro) / dt - vg)
        } else {
            vx = 0; vy = 0; vg = 0
        }
        persoDa = 0; ora = nuovo; certo = nuovo; giro = gira; disco = nuovo
        // se la superficie non somiglia più al riferimento (luce, scritte girate) se ne prende uno nuovo, agganciato alla posizione di adesso
        if let s, vs >= 0.55 { impara(q, s, dt) }
        if voti.riferimenti == 0 { primoRif = rif.map { ($0, sbaglio) } }
        if (vs < 0.6 && vb > 0.7 && solido) || rif == nil {
            if let n = riferimento(q, nuovo, gira, b) {
                rif = n; sbaglio = (0, 0); if primoRif == nil { primoRif = (n, (0, 0)) } else { voti.riferimenti += 1 }
            }
        }
        return Passo(disco: nuovo, fiducia: min(1, max(vs, vb)), perso: false, giro: gira)
    }

    /// Superficie e bordo mettono il disco nello stesso posto?
    private func concordi(_ s: Superficie, _ b: Bordo, _ scarto: (x: Double, y: Double)) -> Bool {
        hypot(b.disco.x - s.disco.x - scarto.x, b.disco.y - s.disco.y - scarto.y) < 0.03 * ora.raggioY
    }
    /// Alla partenza, se davanti al disco c'è qualcosa di fermo, le spiegazioni sono due: «è fermo» e «è partito». Si prende ciò che il fermo
    /// non spiega e lo si cerca poco lontano: se lì combacia, il disco è quello che si muove e il resto era davanti.
    private func separa(_ q: Quadro, _ f: Superficie, _ largo: Double, _ passo: Double) -> Superficie? {
        guard let r = rif, hypot(f.disco.x - r.x, f.disco.y - r.y) < 0.08 * f.disco.raggioY else { return nil }
        let c = cos(f.giro - r.giro), k = sin(f.giro - r.giro); var solo = r; var muove = 0.0, tutto = 0.0
        for i in 0..<Self.punti.count where r.buoni[i] {
            let (p, w) = Self.punti[i]; let u = f.disco.punto(p * c - w * k, p * k + w * c), m = livella.fotogramma(u.x, u.y);
            guard let v = q.valore(m.x, m.y) else { continue }
            let e = abs(Double(v) - f.gua * Double(r.valori[i]) - f.off) / f.taglio, vale = r.peso[i] * (1 - r.fuori[i]); tutto += vale
            if e < 0.5 { solo.fuori[i] = 1 } else { muove += vale }
        }
        guard muove > 0.25 * tutto else { return nil }
        rif = solo; defer { rif = r }; var vie: [(Disco, Double)] = []
        for y in stride(from: -largo, through: largo, by: passo * 0.75) { for x in [-passo, 0, passo] { vie.append((sposta(f.disco, x, y), f.giro)) } }
        var migliore: Superficie?
        for v in scelte(q, vie) {
            if let n = superficie(q, v.0, v.1), n.voto > max(0.62, migliore?.voto ?? 0),
                hypot(n.disco.x - f.disco.x, n.disco.y - f.disco.y) > 0.012 * f.disco.raggioY
            {
                migliore = n
            }
        }
        guard let n = migliore else { return nil }
        // da qui in poi conta solo ciò che si è mosso; ciò che si rivelerà del disco torna a contare da sé (`impara`)
        defer { rif = solo }; return n
    }
    /// Mentre il disco si allontana da dov'era, ciò che gli stava davanti nel riferimento non lo segue: quei punti smettono di contare.
    private func impara(_ q: Quadro, _ s: Superficie, _ dt: Double) {
        guard let r = rif, hypot(s.disco.x - r.x, s.disco.y - r.y) > 0.12 * s.disco.raggioY else { return }
        let c = cos(s.giro - r.giro), k = sin(s.giro - r.giro), m = min(1, dt / 0.12)
        for i in 0..<Self.punti.count where r.buoni[i] {
            let (p, w) = Self.punti[i]; let u = s.disco.punto(p * c - w * k, p * k + w * c), f = livella.fotogramma(u.x, u.y);
            guard let v = q.valore(f.x, f.y) else { continue }
            let e = abs(Double(v) - s.gua * Double(r.valori[i]) - s.off) / s.taglio; rif?.fuori[i] += m * (max(0, min(1, (e - 0.6) / 0.6)) - r.fuori[i])
        }
    }
    private func sposta(_ d: Disco, _ x: Double, _ y: Double) -> Disco { var n = d; n.x += x; n.y += y; return n }

    /// Con molte ipotesi si guardano prima quelle che somigliano di più, con pochi punti.
    private func scelte(_ q: Quadro, _ vie: [(Disco, Double)]) -> [(Disco, Double)] {
        guard vie.count > 1, let r = rif else { return vie }
        return vie.map { v in (v, somiglianza(q, r, v.0, v.1)) }.sorted { $0.1 > $1.1 }.prefix(3).map(\.0)
    }
    /// Le scritte e gli anelli della prima immagine, o di quella in uso, si intravedono ancora? Basta poco: serve a scartare lo sfondo.
    private func somigliaAlDisco(_ q: Quadro, _ d: Disco, _ g: Double) -> Bool {
        for r in [primoRif?.rif, rif] {
            if let r { for k in [0, -0.12, 0.12] where somiglianza(q, r, d, g + k) > Self.somigliaMinimo { return true } }
        }
        return false
    }
    static let somigliaMinimo = 0.3
    private func somiglianza(_ q: Quadro, _ r: Riferimento, _ d: Disco, _ g: Double) -> Double {
        let c = cos(g - r.giro), s = sin(g - r.giro); var n = 0.0, sa = 0.0, sb = 0.0, saa = 0.0, sbb = 0.0, sab = 0.0
        for i in stride(from: 0, to: Self.punti.count, by: 4) where r.buoni[i] {
            let (p, w) = Self.punti[i]; let m = d.punto(p * c - w * s, p * s + w * c), f = livella.fotogramma(m.x, m.y)
            guard let v = q.valore(f.x, f.y) else { continue }
            guard r.fuori[i] < 0.7 else { continue }; let a = Double(v), b = Double(r.valori[i]); n += 1; sa += a; sb += b; saa += a * a; sbb += b * b;
            sab += a * b
        }
        guard n > 30 else { return -1 }
        let va = saa - sa * sa / n, vb = sbb - sb * sb / n; return va > 1 && vb > 1 ? (sab - sa * sb / n) / (va * vb).squareRoot() : 0
    }

    // MARK: la superficie

    private func riferimento(_ q: Quadro, _ d: Disco, _ g: Double, _ bordo: Bordo?) -> Riferimento? {
        let n = Self.punti.count; var v = [Float](repeating: 0, count: n), dp = v, dq = v; var ok = [Bool](repeating: false, count: n)
        let e = 1.5 / max(20, d.raggioY); var m = 0.0, m2 = 0.0, quanti = 0.0
        for i in 0..<n {
            let (p, w) = Self.punti[i]
            func leggi(_ a: Double, _ b: Double) -> Float? {
                let m = d.punto(a, b), f = livella.fotogramma(m.x, m.y); return q.valore(f.x, f.y)
            }
            guard let c = leggi(p, w), let a = leggi(p + e, w), let b = leggi(p - e, w), let s = leggi(p, w + e), let h = leggi(p, w - e) else { continue }
            v[i] = c; dp[i] = (a - b) / Float(2 * e); dq[i] = (s - h) / Float(2 * e); ok[i] = true
            let x = Double(c); m += x; m2 += x * x; quanti += 1
        }
        guard quanti > Double(n) * 0.5 else { return nil }
        let pendenze = (0..<n).map { ok[$0] ? Double(dp[$0] * dp[$0] + dq[$0] * dq[$0]).squareRoot() : 0 };
        let tipica = max(1e-6, pendenze.reduce(0, +) / quanti)
        // gli spicchi senza bordo partono con poca fiducia: la riprendono se si muovono con il disco (`impara`). Se il bordo non si vede quasi
        // da nessuna parte (nero su nero) non dice nulla
        var fuori = [Double](repeating: 0, count: n)
        if let c = bordo?.visto, c.reduce(0, { $0 + ($1 ? 1 : 0) }) > c.count * 45 / 100 {
            for i in 0..<n {
                let (p, w) = Self.punti[i]; let a = Int((atan2(w, p) / (2 * .pi) + 1) * Double(c.count)); var si = 0.0
                for k in -5...5 where c[(a + k + c.count) % c.count] { si += 1 }
                fuori[i] = max(0, min(0.9, 1.2 - si / 11 * 2))
            }
        }
        let r = Riferimento(
            valori: v, dp: dp, dq: dq, buoni: ok, peso: pendenze.map { min(3, $0 / tipica) }, raggioX: d.raggioX, raggioY: d.raggioY, giro: g,
            contrasto: max(0, m2 / quanti - m * m / quanti / quanti).squareRoot(), fuori: fuori, x: d.x, y: d.y)
        return r.contrasto > 2.5 ? r : nil
    }
    private struct Superficie { var disco: Disco; var giro: Double; var voto: Double; var gua = 1.0, off = 0.0, taglio = 1.0 }

    /// Sposta, gira e scala il riferimento finché combacia con il fotogramma (Gauss-Newton con pesi: mani, montanti e riflessi non contano),
    /// lasciando libere luminosità e contrasto: con le lampade a 50 Hz e 240 fotogrammi al secondo la luce cambia di continuo.
    private func superficie(_ q: Quadro, _ da: Disco, _ gi: Double) -> Superficie? {
        guard let r = rif else { return nil }
        var x = da.x, y = da.y, g = gi, s = 1.0, gua = 1.0, off = 0.0; let ax = da.raggioX, ay = da.raggioY, pi = da.piega; let n = Self.punti.count
        var res = [Double](repeating: 0, count: n), J = [Double](repeating: 0, count: n * 4), usa = [Bool](repeating: false, count: n)
        var scarto = 0.0, voto = 0.0, taglio = 1.0
        for giroDi in 0..<9 {
            let c = cos(g - r.giro), k = sin(g - r.giro); var v: [Double] = []; v.reserveCapacity(n); var sv = 0.0, st = 0.0, quanti = 0.0
            for i in 0..<n {
                usa[i] = false; guard r.buoni[i] else { continue }
                let (p, w) = Self.punti[i]; let P = p * c - w * k, Q = p * k + w * c; let f = livella.fotogramma(x + s * ax * P, y + s * (ay * Q + pi * P))
                guard let z = q.valore(f.x, f.y) else { continue }
                usa[i] = true; res[i] = Double(z); sv += res[i]; st += Double(r.valori[i]); quanti += 1
                // la pendenza del riferimento, girata e riportata in pixel
                let dp = Double(r.dp[i]), dq = Double(r.dq[i]); let gp = dp * c - dq * k, gq = dp * k + dq * c
                // (con il segno di quanto ci si deve spostare per combaciare)
                J[i * 4] = -(gp - gq * pi / ay) / (ax * s); J[i * 4 + 1] = -gq / (ay * s); J[i * 4 + 2] = gp * Q - gq * P; J[i * 4 + 3] = -(gp * P + gq * Q)
            }
            guard quanti > Double(n) * 0.35 else { return nil }
            if giroDi == 0 { off = sv / quanti - st / quanti }
            for i in 0..<n where usa[i] { res[i] -= gua * Double(r.valori[i]) + off; v.append(abs(res[i])) }
            v.sort(); scarto = max(1.2, 1.4826 * v[v.count / 2]); taglio = max(4.0 * scarto, 0.35 * r.contrasto * gua)  // un'immagine pulita non deve bocciare i punti più disegnati
            var A = [Double](repeating: 0, count: 36), B = [Double](repeating: 0, count: 6), peso = 0.0, tutto = 0.0
            for i in 0..<n where usa[i] {
                let u = res[i] / taglio, vale = 1 - r.fuori[i]; tutto += r.peso[i] * vale; if abs(u) >= 1 { continue }
                let e = (1 - u * u) * (1 - u * u), w = e * vale; peso += w * r.peso[i];
                let j = (J[i * 4] * gua, J[i * 4 + 1] * gua, J[i * 4 + 2] * gua, J[i * 4 + 3] * gua, Double(r.valori[i]), 1.0)
                withUnsafeBytes(of: j) { p in
                    let j = p.bindMemory(to: Double.self); for a in 0..<6 { B[a] += w * j[a] * res[i]; for b in a..<6 { A[a * 6 + b] += w * j[a] * j[b] } }
                }
            }
            voto = tutto > 0 ? peso / tutto : 0
            for a in 0..<6 { for b in 0..<a { A[a * 6 + b] = A[b * 6 + a] } }
            // dischi senza disegni: rotazione e scala non si vedono, e restano dove sono invece di impazzire
            A[14] += 1e-3 * scarto * scarto * ay * ay * 40; A[21] += 4e4 * scarto * scarto; A[0] += 1e-6; A[7] += 1e-6
            guard let p = risolvi(A, B, 6) else { return nil }
            let limite = 0.12 * ay; x += max(-limite, min(limite, p[0])); y += max(-limite, min(limite, p[1]))
            g += max(-0.15, min(0.15, p[2])); s = max(0.9, min(1.1, s * (1 + p[3]))); gua = max(0.4, min(2.5, gua + p[4])); off += p[5]
            if abs(p[0]) < 0.004, abs(p[1]) < 0.004, abs(p[2]) < 0.0003 { break }
        }
        guard hypot(x - da.x, y - da.y) < 0.35 * ay else { return nil }
        // quanto combacia rispetto al disegno che c'è: un disco liscio non può dare certezze
        let chiaro = min(1, r.contrasto * gua / (scarto * 1.6)); var d = da; d.x = x; d.y = y
        return Superficie(disco: d, giro: g, voto: min(1, voto * 1.12) * chiaro, gua: gua, off: off, taglio: taglio)
    }

}

struct Bordo {
    var disco: Disco; var voto: Double
    /// Lungo quali raggi il bordo c'è davvero: dove manca, davanti al disco c'è qualcosa (o lo sfondo è dello stesso colore).
    var visto: [Bool]
}

/// Cerca il salto di luce più netto vicino al cerchio previsto, lungo 128 raggi, e ci fa passare l'ellisse scartando ciò che non torna.
func cercaBordo(_ q: Quadro, _ livella: Livella, _ da: Disco, finestra: Double) -> Bordo? {
    let raggi = 128; let R = da.raggioY; let mezza = max(4, finestra * R); let passo = 0.5; let n = Int(mezza / passo) * 2 + 1
    var c = [Double](repeating: 0, count: raggi), s = c, dove = c, forza = c; var ok = [Bool](repeating: false, count: raggi)
    var profilo = [Double](repeating: 0, count: n)
    for i in 0..<raggi {
        let t = 2 * Double.pi * (Double(i) + 0.5) / Double(raggi); c[i] = cos(t); s[i] = sin(t)
        var dentro = true
        // tre linee vicine lungo il bordo: meno rumore senza sfocare il salto
        for j in 0..<n { profilo[j] = 0 }
        for l in -1...1 {
            let tl = t + Double(l) * 1.3 / R, cl = cos(tl), sl = sin(tl); let k0 = 1 - mezza / R, k1 = 1 + mezza / R
            let m0 = da.punto(k0 * cl, k0 * sl), m1 = da.punto(k1 * cl, k1 * sl); let p0 = livella.fotogramma(m0.x, m0.y), p1 = livella.fotogramma(m1.x, m1.y)
            for j in 0..<n {
                let u = Double(j) / Double(n - 1); guard let v = q.valore(p0.x + u * (p1.x - p0.x), p0.y + u * (p1.y - p0.y)) else { dentro = false; break }
                profilo[j] += Double(v) / 3
            }
            if !dentro { break }
        }
        guard dentro else { continue }
        var top = 0.0, at = -1; let h = 3; let largo = mezza * 0.55
        var der = [Double](repeating: 0, count: n)
        for j in h..<(n - h) { der[j] = abs(profilo[j + 1] + profilo[j + 2] + profilo[j + 3] - profilo[j - 1] - profilo[j - 2] - profilo[j - 3]) / 3 }
        for j in (h + 1)..<(n - h - 1) where der[j] >= der[j - 1] && der[j] >= der[j + 1] {
            let e = (Double(j) - Double(n - 1) / 2) * passo; let v = der[j] * exp(-e * e / (2 * largo * largo)); if v > top { top = v; at = j }
        }
        guard at > 0, der[at] > 5 else { continue }
        let a = der[at - 1], b = der[at], d = der[at + 1]; let k = a - 2 * b + d; let sotto = k < -1e-9 ? 0.5 * (a - d) / k : 0
        dove[i] = (Double(at) - Double(n - 1) / 2 + sotto) * passo; forza[i] = min(1, der[at] / 25); ok[i] = true
    }
    let quanti = ok.reduce(0) { $0 + ($1 ? 1 : 0) }; guard quanti >= 24 else { return nil }
    // dove[i] = quanto il bordo è più fuori del previsto lungo il suo raggio: lo si spiega con centro, raggi e inclinazione dell'ellisse
    var J = [Double](repeating: 0, count: raggi * 5)
    for i in 0..<raggi {
        let m = (c[i] * R - s[i] * da.piega) / da.raggioX; J[i * 5] = m; J[i * 5 + 1] = s[i]; J[i * 5 + 2] = m * c[i]; J[i * 5 + 3] = s[i] * s[i];
        J[i * 5 + 4] = s[i] * c[i]
    }
    var visto = [Bool](repeating: false, count: raggi);
    var p = [Double](repeating: 0, count: 5), peso = 0.0, scarto = 1.0, r = [Double](repeating: 0, count: raggi)
    for giro in 0..<10 {
        var err: [Double] = []; err.reserveCapacity(raggi)
        for i in 0..<raggi where ok[i] { var e = dove[i]; for a in 0..<5 { e -= J[i * 5 + a] * p[a] }; r[i] = e; err.append(abs(e)) }
        err.sort(); scarto = max(0.25, 1.4826 * err[err.count / 2]); let taglio = max(1.2, (giro < 3 ? 6 : 3.5) * scarto)
        var A = [Double](repeating: 0, count: 25), B = [Double](repeating: 0, count: 5); peso = 0
        for i in 0..<raggi where ok[i] {
            let u = r[i] / taglio; visto[i] = abs(u) < 0.8; if abs(u) >= 1 { continue }
            let g = (1 - u * u) * (1 - u * u), w = g * (0.3 + 0.7 * forza[i]); peso += g
            for a in 0..<5 { let q = w * J[i * 5 + a]; B[a] += q * r[i]; for b in 0..<5 { A[a * 5 + b] += q * J[i * 5 + b] } }
        }
        // con mezzo cerchio coperto centro e raggio si confondono: un filo di prudenza verso la forma prevista
        for a in 2..<5 { A[a * 6] += 1.5; B[a] -= 1.5 * p[a] }
        guard let d = risolvi(A, B, 5) else { return nil }; for a in 0..<5 { p[a] += d[a] }
        if d.allSatisfy({ abs($0) < 0.003 }) { break }
    }
    guard abs(p[2]) < mezza, abs(p[3]) < mezza, abs(p[4]) < mezza, hypot(p[0], p[1]) < mezza * 1.3 else { return nil }
    let d = Disco(x: da.x + p[0], y: da.y + p[1], raggioX: da.raggioX + p[2], raggioY: da.raggioY + p[3], piega: da.piega + p[4])
    return Bordo(disco: d, voto: min(1, peso / Double(raggi) * 1.25) * min(1, max(1.6, 0.012 * R) / max(1, scarto)), visto: visto)
}

/// Sistema lineare simmetrico (Cholesky); nullo se non ha una soluzione affidabile.
func risolvi(_ m: [Double], _ v: [Double], _ n: Int) -> [Double]? {
    var L = [Double](repeating: 0, count: n * n), x = v
    for i in 0..<n {
        for j in 0...i {
            var s = m[i * n + j]; for k in 0..<j { s -= L[i * n + k] * L[j * n + k] }
            if i == j { guard s > 1e-12 else { return nil }; L[i * n + i] = s.squareRoot() } else { L[i * n + j] = s / L[j * n + j] }
        }
    }
    for i in 0..<n { for k in 0..<i { x[i] -= L[i * n + k] * x[k] }; x[i] /= L[i * n + i] }
    for i in stride(from: n - 1, through: 0, by: -1) { for k in (i + 1)..<n where k < n { x[i] -= L[k * n + i] * x[k] }; x[i] /= L[i * n + i] }
    return x
}
