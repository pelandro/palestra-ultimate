import Foundation

/// Il corpo nel tempo, pronto da disegnare sopra il video: venti istanti al secondo, frazioni del fotogramma dritto (origine in alto a
/// sinistra) e gradi. Sono i punti **filtrati** da cui escono i numeri, non quelli grezzi: chi guarda vede ciò che si è misurato.
public struct Disegno: Codable, Equatable, Sendable {
    public var dal: Double, passo: Double
    /// Per ogni articolazione x0, y0, x1, y1…; −1 dove non si è vista. Di lato i nomi sono senza la parte («ginocchio»): è la gamba misurata.
    public var punti: [String: [Float]]
    /// Gli angoli del profilo negli stessi istanti; 999 dove non si sono visti.
    public var angoli: [String: [Float]]
    static let nonVisto: Float = -1, senzaAngolo: Float = 999

    /// I segmenti da unire, nell'ordine in cui si disegnano.
    public static let segmenti = [
        ("spalla", "gomito"), ("gomito", "polso"), ("spalla", "anca"), ("anca", "ginocchio"), ("ginocchio", "caviglia")
    ]
    public var quanti: Int { (punti.values.first?.count ?? 0) / 2 }
    private func posto(_ t: Double) -> (Int, Double)? {
        let u = (t - dal) / passo; guard quanti > 1, u > -1, u < Double(quanti) else { return nil }
        let i = max(0, min(quanti - 2, Int(u))); return (i, max(0, min(1, u - Double(i))))
    }
    /// Dov'è un'articolazione in un istante. Nullo se in quel momento non si è vista.
    public func dove(_ nome: String, _ t: Double) -> (x: Double, y: Double)? {
        guard let (i, u) = posto(t), let p = punti[nome], p.count >= 2 * i + 4 else { return nil }
        let a = (p[2 * i], p[2 * i + 1]), b = (p[2 * i + 2], p[2 * i + 3]); guard a.0 != Self.nonVisto, b.0 != Self.nonVisto else { return nil }
        return (Double(a.0) + Double(b.0 - a.0) * u, Double(a.1) + Double(b.1 - a.1) * u)
    }
    public func angolo(_ nome: String, _ t: Double) -> Double? {
        guard let (i, u) = posto(t), let v = angoli[nome], v.count > i + 1, v[i] != Self.senzaAngolo, v[i + 1] != Self.senzaAngolo else { return nil }
        return Double(v[i]) + Double(v[i + 1] - v[i]) * u
    }
    /// La curva di un angolo tra due istanti: (secondi, gradi), solo dove si è visto.
    public func curva(_ nome: String) -> [(t: Double, v: Double)] {
        (angoli[nome] ?? []).enumerated().compactMap { i, v in v == Self.senzaAngolo ? nil : (dal + Double(i) * passo, Double(v)) }
    }
}

extension TracciaCorpo {
    /// `fotogramma`: da pixel raddrizzati (y in alto) a frazioni del fotogramma dritto.
    public func disegno(_ angoli: [Angolo], _ fotogramma: (Double, Double) -> (x: Double, y: Double)) -> Disegno {
        let ogni = 3, istanti = stride(from: 0, to: tempo.count, by: ogni)  // 60 → 20 al secondo
        func serie(_ p: Punto) -> [Float] {
            istanti.flatMap { i -> [Float] in
                guard p.visto[i] else { return [Disegno.nonVisto, Disegno.nonVisto] }; let f = fotogramma(p.x[i], p.y[i])
                return [Float((f.x * 1e4).rounded() / 1e4), Float((f.y * 1e4).rounded() / 1e4)]
            }
        }
        var o: [String: [Float]] = [:]
        for k in ["spalla", "gomito", "polso", "anca", "ginocchio", "caviglia"] {
            if vista == .lato {
                if let p = punto(k, ["ginocchio", "caviglia"].contains(k) ? gamba : vicino) { o[k] = serie(p) }
            } else {
                for c in ["S", "D"] as [Character] { if let p = punto(k, c) { o[k + String(c)] = serie(p) } }
            }
        }
        var gradi: [String: [Float]] = [:]
        if vista == .lato {
            for a in angoli {
                if let q = angolo(a) { gradi[a.rawValue] = istanti.map { q.visto[$0] ? Float((q.valori[$0] * 10).rounded() / 10) : Disegno.senzaAngolo } }
            }
        }
        return Disegno(dal: tempo.first ?? 0, passo: Double(ogni) / fs, punti: o, angoli: gradi)
    }
}
