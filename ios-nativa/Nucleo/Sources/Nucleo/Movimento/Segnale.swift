import Foundation

/// I conti sui segnali nel tempo, uguali per il bilanciere e per il corpo: orari veri, passo costante, filtro senza ritardo.
public enum Segnale {
    /// Curva di Hermite tra gli orari veri: esatta sui fotogrammi, morbida in mezzo.
    public static func ricampiona(_ t: [Double], _ v: [Double], _ dove: [Double]) -> [Double] {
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
    public static func filtra(_ v: [Double], _ fs: Double, _ fc: Double) -> [Double] {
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
    public static func derivata(_ y: [Double], _ fs: Double) -> [Double] {
        let n = y.count;
        return (0..<n).map { (i: Int) -> Double in
            let a = max(0, i - 1), b = min(n - 1, i + 1); return (y[b] - y[a]) * fs / Double(b - a)
        }
    }

    public static func mediana(_ v: [Double]) -> Double? {
        guard !v.isEmpty else { return nil }; let o = v.sorted(); return (o[(o.count - 1) / 2] + o[o.count / 2]) / 2
    }
    /// Toglie i salti di un punto solo: chi si stacca dalla mediana dei vicini più di `soglie` volte la loro dispersione (filtro di Hampel).
    /// Restituisce gli indici sospetti: non li sostituisce, così chi chiama li tratta come punti non visti.
    public static func salti(_ v: [Double], intorno: Int = 3, soglie: Double = 4, minimo: Double) -> Set<Int> {
        var s: Set<Int> = []
        for i in v.indices {
            let f = Array(v[max(0, i - intorno)...min(v.count - 1, i + intorno)]);
            guard let m = mediana(f), let d = mediana(f.map { abs($0 - m) }) else { continue }
            if abs(v[i] - m) > max(minimo, soglie * 1.4826 * d) { s.insert(i) }
        }
        return s
    }
}
