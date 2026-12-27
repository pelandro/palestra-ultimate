import Foundation

@testable import Nucleo

/// Una palestra finta disegnata in prospettiva, di cui si conosce la verità al millimetro: disco con spessore, bilanciere che sporge verso
/// il telefono, montante davanti, altri dischi sullo sfondo, rumore, mosso, luce che sfarfalla, telefono inclinato. Serve a misurare
/// l'errore del tracker, che su un filmato vero non si potrebbe conoscere.
struct Scena {
    var larghezza = 1080, altezza = 1920, campo = 40.0  // gradi sulla larghezza
    var distanza = 3.0, altezzaTelefono = 1.0
    var beccheggio = 0.0, rollio = 0.0, sbieco = 0.0  // gradi
    var raggio = 0.225, spessore = 0.06, sporge = 0.22
    var disegno = 1.0  // quanto si vedono scritte e anelli
    var tinta = 45.0, sfondo = 120.0, trama = 40.0
    var rumore = 3.0, posa = 1.0 / 480, sfarfallio = 0.0
    var montante: Double? = nil  // posizione orizzontale di un montante davanti al disco, in metri
    var seme: UInt64 = 7
    /// La verità: x (avanti), y (altezza da terra), z (più vicino al telefono), giro; in metri e radianti, al tempo t.
    var moto: (Double) -> (x: Double, y: Double, z: Double, giro: Double) = { _ in (0, 1, 0, 0) }

    var fuoco: Double { Double(larghezza) / 2 / tan(campo * .pi / 360) }
    /// La gravità come la misurerebbe il telefono, nel sistema della fotocamera.
    var gravita: (x: Double, y: Double, z: Double) {
        let b = beccheggio * .pi / 180, r = rollio * .pi / 180; return (sin(r) * cos(b), cos(r) * cos(b), -sin(b))
    }
    private var assi: (d: Vettore, g: Vettore, a: Vettore) {
        let q = gravita, g = Vettore(q.x, q.y, q.z), a = Vettore(-g.z * g.x, -g.z * g.y, 1 - g.z * g.z).unitario!; let d0 = g.per(a)
        let s = sbieco * .pi / 180, c = cos(s), k = sin(s)  // girare attorno alla verticale
        return (Vettore(c * d0.x + k * a.x, c * d0.y + k * a.y, c * d0.z + k * a.z), g, Vettore(-k * d0.x + c * a.x, -k * d0.y + c * a.y, -k * d0.z + c * a.z))
    }
    /// Dove cade nel fotogramma un punto del mondo (x avanti, y altezza, z verso il telefono).
    func proietta(_ x: Double, _ y: Double, _ z: Double) -> (x: Double, y: Double) {
        let (d, g, a) = assi, h = altezzaTelefono - y, p = distanza - z
        let v = (x * d.x + h * g.x + p * a.x, x * d.y + h * g.y + p * a.y, x * d.z + h * g.z + p * a.z)
        return (Double(larghezza - 1) / 2 + fuoco * v.0 / v.2, Double(altezza - 1) / 2 + fuoco * v.1 / v.2)
    }

    private func caso(_ x: Int, _ y: Int, _ k: UInt64) -> Double {
        var h = UInt64(bitPattern: Int64(x &* 374_761_393 &+ y &* 668_265_263)) ^ (k &* 0x9E37_79B9_7F4A_7C15); h = (h ^ (h >> 33)) &* 0xFF51_AFD7_ED55_8CCD
        h = (h ^ (h >> 33)) &* 0xC4CE_B9FE_1A85_EC53; h ^= h >> 33; return Double(h >> 11) / Double(1 << 53)
    }
    private func liscio(_ x: Double, _ y: Double, _ k: UInt64) -> Double {
        let i = Int(x.rounded(.down)), j = Int(y.rounded(.down)); var u = x - Double(i), v = y - Double(j); u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
        return (caso(i, j, k) * (1 - u) + caso(i + 1, j, k) * u) * (1 - v) + (caso(i, j + 1, k) * (1 - u) + caso(i + 1, j + 1, k) * u) * v
    }
    /// Lo sfondo fermo: macchie grandi e piccole, una riga di pavimento, due dischi appoggiati.
    func fondo() -> [Float] {
        var b = [Float](repeating: 0, count: larghezza * altezza); let w = Double(larghezza)
        for y in 0..<altezza {
            for x in 0..<larghezza {
                let u = Double(x) / w * 9, v = Double(y) / w * 9
                var t = sfondo + trama * (liscio(u, v, seme) - 0.5) * 2 + trama * 0.4 * (liscio(u * 6, v * 6, seme &+ 3) - 0.5)
                for (cx, cy, r) in [(0.12, 1.45, 0.11), (0.88, 0.35, 0.09)] {
                    let q = hypot(Double(x) / w - cx, Double(y) / w - cy) / r; if q < 1 { t = q > 0.92 ? 30 : q < 0.2 ? 150 : 60 }
                }
                b[y * larghezza + x] = Float(max(0, min(255, t)))
            }
        }
        return b
    }
    private func faccia(_ r: Double, _ a: Double) -> Double {
        var t = tinta
        if r > 0.93 { t -= 12 * disegno }
        if r > 0.60 && r < 0.63 { t += 45 * disegno }
        if r > 0.66 && r < 0.86 {
            let s = (a * 8 / (2 * .pi)).rounded(.down); let k = a * 8 / (2 * .pi) - s; if k > 0.25 && k < 0.7 && Int(s) % 3 != 0 { t += 90 * disegno }
        }
        if r < 0.33 { t += 25 * disegno }
        return t
    }
    /// Il pezzo di fotogramma attorno al disco: è lì che il tracker guarda, il resto resta fermo.
    struct Ritaglio { var x: Int, y: Int, larghezza: Int, altezza: Int, byte: [UInt8] }
    func fotogramma(_ t: Double, _ fondo: [Float], numero: Int) -> [UInt8] {
        var o = fondo.map { UInt8($0) }; incolla(ritaglio(t, fondo, numero: numero), in: &o); return o
    }
    func incolla(_ r: Ritaglio, in o: inout [UInt8]) {
        for j in 0..<r.altezza { for i in 0..<r.larghezza { o[(r.y + j) * larghezza + r.x + i] = r.byte[j * r.larghezza + i] } }
    }
    func ritaglio(_ t: Double, _ fondo: [Float], numero: Int) -> Ritaglio {
        let luce = 1 + sfarfallio * sin(2 * .pi * 100 * t)
        let istanti = posa > 0 ? 4 : 1; let m = moto(t), f0 = proietta(m.x, m.y, m.z); let R = fuoco * raggio / (distanza - m.z) * 1.35 + 14
        let (d, g, a) = assi
        struct Posa { var x: Double, y: Double, z: Double, giro: Double }
        let pose = (0..<istanti).map { k -> Posa in
            let q = moto(t + (Double(k) + 0.5) / Double(istanti) * posa - posa / 2); return Posa(x: q.x, y: q.y, z: q.z, giro: q.giro)
        }
        let cx = Double(larghezza - 1) / 2, cy = Double(altezza - 1) / 2, f = fuoco
        let x0 = min(larghezza - 1, max(0, Int(f0.x - R))), x1 = min(larghezza - 1, max(0, Int(f0.x + R)))
        let y0 = min(altezza - 1, max(0, Int(f0.y - R))), y1 = min(altezza - 1, max(0, Int(f0.y + R)))
        var o = Ritaglio(x: x0, y: y0, larghezza: x1 - x0 + 1, altezza: y1 - y0 + 1, byte: []); o.byte.reserveCapacity(o.larghezza * o.altezza)
        for y in y0...y1 {
            for x in x0...x1 {
                var somma = 0.0; var n = 0.0; let dietro = Double(fondo[y * larghezza + x])
                if montante == nil, sporge < 0.3, hypot(Double(x) - f0.x, Double(y) - f0.y) > R * 0.95 {
                    let i = y * larghezza + x;
                    o.byte.append(UInt8(max(0, min(255, dietro * luce + (caso(i, numero, seme) + caso(numero, i, seme) - 1) * rumore * 2.45)))); continue
                }
                for (k, q) in pose.enumerated() {
                    for (sx, sy) in (k % 2 == 0 ? [(-0.25, -0.25), (0.25, 0.25)] : [(0.25, -0.25), (-0.25, 0.25)]) {
                        let r = Vettore(Double(x) + sx - cx, Double(y) + sy - cy, f); let rz = r.con(a), rx = r.con(d) / rz, ry = r.con(g) / rz
                        func punto(_ z: Double) -> (x: Double, y: Double) { let p = distanza - z; return (rx * p, altezzaTelefono - ry * p) }
                        var c = dietro
                        if let mo = montante, abs(punto(q.z + 0.25).x - mo) < 0.035 {
                            c = 200
                        } else {
                            var preso = false
                            for s in stride(from: sporge, through: 0.02, by: -0.03) where sporge > 0 {  // il manicotto
                                let p = punto(q.z + s); if hypot(p.x - q.x, p.y - q.y) < 0.025 { c = s > sporge - 0.01 ? 190 : 140; preso = true; break }
                            }
                            if !preso {
                                let p = punto(q.z); let l = hypot(p.x - q.x, p.y - q.y) / raggio
                                if l < 1 {
                                    var an = atan2(p.y - q.y, p.x - q.x) - q.giro; an -= (an / (2 * .pi)).rounded(.down) * 2 * .pi; c = faccia(l, an)
                                } else {
                                    for s in stride(from: 0.01, through: spessore, by: 0.01) {
                                        let p = punto(q.z - s); if hypot(p.x - q.x, p.y - q.y) < raggio { c = tinta * 0.7; break }
                                    }
                                }
                            }
                        }
                        somma += c; n += 1
                    }
                }
                let i = y * larghezza + x;
                o.byte.append(UInt8(max(0, min(255, somma / n * luce + (caso(i, numero, seme) + caso(numero, i, seme) - 1) * rumore * 2.45))))
            }
        }
        return o
    }
}

/// Una serie finta: giù, sosta, su, sosta, con velocità medie note. Le salite hanno una partenza, un punto difficile e una frenata.
struct SerieFinta {
    var salite: [Double]  // secondi di ogni salita
    var corsa = 0.6, giu = 1.0, sosta = 0.25, alta = 0.6, inizio = 0.6, base = 0.55
    var dalBasso = false  // stacco: parte da terra
    var ondeggia = 0.02
    var fine: Double { inizio + salite.reduce(0) { $0 + $1 + giu + sosta + alta } + 0.4 }
    /// La forma di una salita: spazio percorso tra 0 e 1, partenza e arrivo da fermo.
    static func forma(_ u: Double) -> Double {
        let u = max(0, min(1, u)); let base = u - sin(2 * .pi * u) / (2 * .pi); return base - 0.045 * sin(4 * .pi * u) * (sin(.pi * u) * sin(.pi * u))
    }
    func altezza(_ t: Double) -> (y: Double, fase: Double) {
        var s = t - inizio; if s < 0 { return (dalBasso ? base : base + corsa, 0) }
        for d in salite {
            if !dalBasso {
                if s < giu { return (base + corsa * (1 - Self.forma(s / giu)), 0) }; s -= giu
                if s < sosta { return (base, 0) }; s -= sosta
                if s < d { return (base + corsa * Self.forma(s / d), s / d) }; s -= d
                if s < alta { return (base + corsa, 0) }; s -= alta
            } else {
                if s < d { return (base + corsa * Self.forma(s / d), s / d) }; s -= d
                if s < sosta { return (base + corsa, 0) }; s -= sosta
                if s < giu { return (base + corsa * (1 - Self.forma(s / giu)), 0) }; s -= giu
                if s < alta { return (base, 0) }; s -= alta
            }
        }
        return (dalBasso ? base : base + corsa, 0)
    }
    func moto(_ t: Double) -> (x: Double, y: Double, z: Double, giro: Double) {
        let y = altezza(t).y; return (ondeggia * sin(.pi * (y - base) / corsa), y, 0.01 * sin(t * 0.8), 0.25 * sin(t * 1.3))
    }
}
