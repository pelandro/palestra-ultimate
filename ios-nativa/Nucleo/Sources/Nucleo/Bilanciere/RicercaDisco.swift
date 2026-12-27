import Foundation

/// Un cerchio nel fotogramma, in pixel dell'originale. Visto di sbieco è un'ellisse: `largo` è quanto il raggio orizzontale è
/// più corto (0–1) e `piega` quanto è inclinata, in raggi (vedi `Disco`).
public struct Cerchio: Sendable, Equatable {
    public var x: Double, y: Double, raggio: Double, largo: Double, piega: Double, voto: Double
    public init(x: Double, y: Double, raggio: Double, largo: Double = 1, piega: Double = 0, voto: Double = 0) {
        self.x = x; self.y = y; self.raggio = raggio; self.largo = largo; self.piega = piega; self.voto = voto
    }
}

/// Trova da sola il disco da seguire: un cerchio dal bordo netto che, nel corso del filmato, si muove. L'utente lo conferma o ne tocca un altro.
public enum RicercaDisco {
    /// `scene`: fotogrammi presi qua e là nel filmato, il primo è quello mostrato. `tocco`: dove ha toccato l'utente, in pixel dell'originale.
    public static func disco(_ scene: [QuadroPiccolo], tocco: (x: Double, y: Double)? = nil) -> Cerchio? {
        guard let m = scene.first, m.larghezza > 40, m.altezza > 40 else { return nil }
        let l = m.larghezza, h = m.altezza, k = m.riduzione; let (gx, gy) = pendenze(m)
        // quanto ogni punto cambia nel tempo: un disco appoggiato a terra non cambia
        var mosso = [Float](repeating: 0, count: l * h)
        let sfondo = Fermezza(m)
        for s in scene.dropFirst() where s.pixel.count == m.pixel.count {
            // se si è mosso il telefono, prima si rimette lo sfondo al suo posto
            let d = sfondo?.spostamento(s) ?? (0, 0); let u = Int((d.x / k).rounded()), v = Int((d.y / k).rounded())
            for y in max(1, 1 - v)..<min(h, h - v) - 1 {
                for x in max(1, 1 - u)..<min(l, l - u) - 1 {
                    // si confronta anche con i vicini: un bordo spostato di un soffio non è un oggetto che si muove
                    let i = y * l + x, c = (y + v) * l + x + u; var d = Float.infinity
                    for q in [c - l - 1, c - l, c - l + 1, c - 1, c, c + 1, c + l - 1, c + l, c + l + 1] { d = min(d, abs(s.pixel[q] - m.pixel[i])) }
                    mosso[i] = max(mosso[i], d)
                }
            }
        }
        let fermo = scene.count < 2 || mosso.allSatisfy { $0 < 16 }

        // da solo cerca un disco grande come lo si riprende da qualche metro: i cerchietti dello sfondo non sono il bilanciere
        let lato = Double(min(l, h)); let minimo = max(6, lato * (tocco == nil ? 0.045 : 0.025)), massimo = lato * 0.42
        var raggi: [Double] = []; var r = minimo; while r <= massimo { raggi.append(r); r = max(r + 1, r * 1.045) }
        let passi = 40;
        let direzioni = (0..<passi).map { i -> (Double, Double) in
            let a = 2 * .pi * (Double(i) + 0.5) / Double(passi); return (cos(a), sin(a))
        }
        struct Forma { var x: Double, y: Double, r: Double, k: Double, t = 0.0, v = 0.0 }
        /// Quanta parte del contorno ha un salto di luce netto e perpendicolare al bordo, sempre dallo stesso verso.
        func voto(_ x: Double, _ y: Double, _ r: Double, _ k: Double, _ t: Double = 0) -> Double {
            var s = 0.0, n = 0.0, versi = 0.0
            for (c, d) in direzioni {
                let u = Int((x + r * k * c).rounded()), v = Int((y + r * (d + t * c)).rounded()); guard u >= 1, v >= 1, u < l - 1, v < h - 1 else { continue }
                let i = v * l + u; let a = Double(gx[i]), b = Double(gy[i]); let tutta = (a * a + b * b).squareRoot(); n += 1; guard tutta > 4 else { continue }
                let nx = (c - d * t) / k, ny = d; let g = (a * nx + b * ny) / (nx * nx + ny * ny).squareRoot()
                let dritto = abs(g) / tutta; if dritto > 0.7 { s += min(1, abs(g) / 14) * (dritto - 0.7) / 0.3; versi += g > 0 ? 1 : -1 }
            }
            guard n > Double(passi) * 0.6 else { return 0 }; return s / Double(passi) * (0.7 + 0.3 * abs(versi) / n)
        }
        func movimento(_ c: Forma) -> Double {
            if fermo { return 1 }
            var s = 0.0, n = 0.0
            for (a, b) in direzioni {
                for f in [0.3, 0.6, 0.85, 1.1] {
                    let u = Int(c.x + c.r * c.k * f * a), v = Int(c.y + c.r * f * (b + c.t * a)); guard u >= 0, v >= 0, u < l, v < h else { continue }; n += 1;
                    if mosso[v * l + u] > 16 { s += 1 }
                }
            }
            return n > 0 ? 0.15 + 0.85 * min(1, s / n * 1.6) : 0.15
        }
        var trovati: [Forma] = []; let forme = [1.0, 0.82, 0.68]
        func prova(_ x: Double, _ y: Double, _ r: Double) {
            for k in forme { let v = voto(x, y, r, k); if v > 0.28 { trovati.append(Forma(x: x, y: y, r: r, k: k, v: v)) } }
        }
        if let t = tocco {
            // chi tocca il disco tocca «da qualche parte dentro»: il centro sta entro un raggio dal dito
            let tx = t.x / k, ty = t.y / k
            for r in raggi {
                let d = max(2, r / 7); var y = -r * 0.9;
                while y <= r * 0.9 { var x = -r * 0.9; while x <= r * 0.9 { if x * x + y * y < r * r * 0.81 { prova(tx + x, ty + y, r) }; x += d }; y += d }
            }
        } else {
            for r in raggi {
                let d = max(2, r / 6); var y = r * 0.6;
                while y < Double(h) - r * 0.6 { var x = r * 0.6; while x < Double(l) - r * 0.6 { prova(x, y, r); x += d }; y += d }
            }
        }
        func vicina(_ a: Forma, _ b: Forma) -> Bool { hypot(a.x - b.x, a.y - b.y) < 0.35 * b.r && abs(a.r - b.r) < 0.2 * b.r }
        trovati.sort { $0.v > $1.v }; var scelti: [Forma] = []
        for t in trovati.prefix(1500) where !scelti.contains(where: { vicina($0, t) }) { scelti.append(t); if scelti.count >= 28 { break } }
        func rifinisci(_ c: Forma) -> Forma {
            var b = c; var passo = max(1, c.r / 14)
            while passo > 0.2 {
                var meglio = b
                for dx in [-1.0, 0, 1] {
                    for dy in [-1.0, 0, 1] {
                        for dr in [-1.0, 0, 1] {
                            for dk in [-1.0, 0, 1] {
                                for dt in [-1.0, 0, 1] {
                                    var q = b; q.x += dx * passo; q.y += dy * passo; q.r += dr * passo; q.k = min(1.05, max(0.5, q.k + dk * passo / c.r))
                                    q.t = max(-0.5, min(0.5, q.t + dt * passo / c.r)); q.v = voto(q.x, q.y, q.r, q.k, q.t);
                                    if q.v > meglio.v + 1e-9 { meglio = q }
                                }
                            }
                        }
                    }
                }
                if meglio.v <= b.v { passo /= 2 } else { b = meglio }
            }
            return b
        }
        func pesa(_ c: Forma) -> Forma { var b = c; b.v *= movimento(b); return b }
        // a parità di nettezza vince il più grande: è quello in primo piano
        func merito(_ c: Forma) -> Double { c.v * (0.5 + 0.5 * min(1, c.r / (0.13 * lato))) }
        let fini = scelti.map { pesa(rifinisci($0)) }; guard var b = fini.max(by: { merito($0) < merito($1) }), b.v > 0.22 else { return nil }
        // un anello interno, il mozzo o una scritta possono essere più netti del bordo: la misura si fa sul bordo, quindi si guarda subito fuori
        let dentro = b
        for c in fini
        where c.r > b.r * 1.03 && c.r < dentro.r * 3.2 && c.v > 0.7 * dentro.v && hypot((c.x - dentro.x) / c.k, c.y - dentro.y) < (c.r - dentro.r) * 1.25 + 1 {
            b = c
        }
        for r in raggi where r > dentro.r * 1.08 && r < dentro.r * 3.2 {
            var c = Forma(x: dentro.x, y: dentro.y, r: r, k: dentro.k, t: dentro.t); let d = r * 0.05
            for dy in [-d, 0, d] {
                for dx in [-d, 0, d] {
                    let v = voto(dentro.x + dx, dentro.y + dy, r, dentro.k, dentro.t);
                    if v > c.v { c = Forma(x: dentro.x + dx, y: dentro.y + dy, r: r, k: dentro.k, t: dentro.t, v: v) }
                }
            }
            guard c.v > 0.25 else { continue }; c = pesa(rifinisci(c))
            if c.v > 0.5 * dentro.v, c.r > b.r * 1.03, hypot(c.x - dentro.x, c.y - dentro.y) < 0.15 * c.r { b = c }
        }
        return Cerchio(x: (b.x + 0.5) * k - 0.5, y: (b.y + 0.5) * k - 0.5, raggio: b.r * k, largo: min(1, b.k), piega: b.t, voto: b.v)
    }
    /// Il disco da cui far partire l'inseguimento: il cerchio scelto, appoggiato al bordo vero nel fotogramma intero.
    /// `centro`: lo stesso centro nei pixel del sensore, che in un filmato in verticale è girato di lato rispetto a come lo si guarda.
    public static func parti(_ q: Quadro, _ livella: Livella, _ c: Cerchio, centro: (x: Double, y: Double)? = nil) -> Disco {
        let p = centro ?? (c.x, c.y); let m = livella.raddrizza(p.x, p.y), a = livella.raddrizza(p.x + 4, p.y), b = livella.raddrizza(p.x, p.y + 4)
        let k = max(0.5, min(2, (hypot(a.x - m.x, a.y - m.y) + hypot(b.x - m.x, b.y - m.y)) / 8))
        // nel piano raddrizzato y va verso l'alto: l'inclinazione cambia segno
        var d = Disco(x: m.x, y: m.y, raggioX: c.raggio * c.largo * k, raggioY: c.raggio * k, piega: -c.piega * c.raggio * k)
        for f in [0.12, 0.07, 0.05] { if let b = cercaBordo(q, livella, d, finestra: f), b.voto > 0.35 { d = b.disco } }
        return d
    }

    private static func pendenze(_ m: QuadroPiccolo) -> ([Float], [Float]) {
        let l = m.larghezza, h = m.altezza, p = m.pixel; var gx = [Float](repeating: 0, count: l * h), gy = gx
        for y in 1..<(h - 1) {
            for x in 1..<(l - 1) {
                let i = y * l + x;
                let a = p[i - l - 1], b = p[i - l], c = p[i - l + 1], d = p[i - 1], e = p[i + 1], f = p[i + l - 1], g = p[i + l], q = p[i + l + 1]
                gx[i] = (3 * (c - a) + 10 * (e - d) + 3 * (q - f)) / 32; gy[i] = (3 * (f - a) + 10 * (g - b) + 3 * (q - c)) / 32
            }
        }
        return (gx, gy)
    }
}
