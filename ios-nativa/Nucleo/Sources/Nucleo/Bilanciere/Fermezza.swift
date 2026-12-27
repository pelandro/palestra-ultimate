import Foundation

/// Il telefono è rimasto fermo? Si guarda lo sfondo ai bordi del fotogramma, dove l'atleta di solito non passa: se si sposta, si è mosso il
/// telefono, e quel movimento finirebbe nelle velocità.
public struct Fermezza {
    private let prima: QuadroPiccolo
    private let zone: [(x: Int, y: Int)]
    private static let lato = 28, raggio = 14
    /// Lo spostamento più grande visto finora, in pixel dell'originale.
    public private(set) var massimo = 0.0

    public init?(_ m: QuadroPiccolo) {
        let l = m.larghezza, h = m.altezza, k = Self.lato, r = Self.raggio; guard l > k + 2 * r + 8, h > k + 2 * r + 8 else { return nil }
        // i riquadri con più disegno lungo i quattro lati: su un muro bianco non si vede niente muoversi
        var z: [(x: Int, y: Int, v: Float)] = []
        for y in stride(from: r + 1, through: h - k - r - 1, by: 11) {
            for x in stride(from: r + 1, through: l - k - r - 1, by: 11) {
                let bordo = Double(x + k / 2) < Double(l) * 0.22 || Double(x + k / 2) > Double(l) * 0.78 || Double(y + k / 2) < Double(h) * 0.18;
                guard bordo else { continue }
                var a: Float = 0, b: Float = 0
                for j in stride(from: 0, to: k, by: 2) {
                    for i in stride(from: 0, to: k, by: 2) {
                        let q = (y + j) * l + x + i; a += abs(m.pixel[q + 1] - m.pixel[q - 1]); b += abs(m.pixel[q + l] - m.pixel[q - l])
                    }
                }
                z.append((x, y, min(a, b)))
            }
        }
        z.sort { $0.v > $1.v }; var scelte: [(x: Int, y: Int)] = []
        for q in z where q.v > 700 && !scelte.contains(where: { abs($0.x - q.x) < k && abs($0.y - q.y) < k }) {
            scelte.append((q.x, q.y)); if scelte.count == 14 { break }
        }
        guard scelte.count >= 4 else { return nil }; prima = m; zone = scelte
    }

    /// Di quanto si è spostato lo sfondo rispetto al primo fotogramma, in pixel dell'originale; nullo se non si capisce.
    public mutating func guarda(_ m: QuadroPiccolo) -> (x: Double, y: Double)? {
        guard let s = spostamento(m) else { return nil }; massimo = max(massimo, hypot(s.x, s.y)); return s
    }
    func spostamento(_ m: QuadroPiccolo) -> (x: Double, y: Double)? {
        guard m.pixel.count == prima.pixel.count else { return nil }; let l = m.larghezza, k = Self.lato, r = Self.raggio;
        var dx: [Double] = [], dy: [Double] = []
        for z in zone {
            // la luce può cambiare: si confronta il disegno, non la luminosità
            func costo(_ u: Int, _ v: Int) -> Float {
                var a: Float = 0, b: Float = 0, n: Float = 0
                for j in stride(from: 0, to: k, by: 3) {
                    for i in stride(from: 0, to: k, by: 3) { a += prima.pixel[(z.y + j) * l + z.x + i]; b += m.pixel[(z.y + v + j) * l + z.x + u + i]; n += 1 }
                }
                let d = (b - a) / n; var s: Float = 0
                for j in stride(from: 0, to: k, by: 2) {
                    for i in stride(from: 0, to: k, by: 2) { s += abs(m.pixel[(z.y + v + j) * l + z.x + u + i] - prima.pixel[(z.y + j) * l + z.x + i] - d) }
                }
                return s
            }
            var best = (0, 0, costo(0, 0)); var passo = 4
            for v in stride(from: -12, through: 12, by: 4) {
                for u in stride(from: -12, through: 12, by: 4) { let c = costo(u, v); if c < best.2 { best = (u, v, c) } }
            }
            while passo > 1 {
                passo /= 2; let da = best
                for v in [-passo, 0, passo] {
                    for u in [-passo, 0, passo] where abs(da.0 + u) <= r && abs(da.1 + v) <= r {
                        let c = costo(da.0 + u, da.1 + v); if c < best.2 { best = (da.0 + u, da.1 + v, c) }
                    }
                }
            }
            guard best.2 < Float((k / 2) * (k / 2)) * 14, abs(best.0) < r, abs(best.1) < r else { continue }
            func mezzo(_ a: Float, _ b: Float, _ c: Float) -> Double {
                let q = a - 2 * b + c; return q > 1e-3 ? Double(max(-0.5, min(0.5, 0.5 * (a - c) / q))) : 0
            }
            dx.append(Double(best.0) + mezzo(costo(best.0 - 1, best.1), best.2, costo(best.0 + 1, best.1)))
            dy.append(Double(best.1) + mezzo(costo(best.0, best.1 - 1), best.2, costo(best.0, best.1 + 1)))
        }
        guard dx.count >= 3 else { return nil }; dx.sort(); dy.sort(); return (dx[dx.count / 2] * m.riduzione, dy[dy.count / 2] * m.riduzione)
    }
}
