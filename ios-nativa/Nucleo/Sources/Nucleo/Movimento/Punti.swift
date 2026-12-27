import Foundation

/// I punti del corpo che il sistema sa usare. Un riconoscitore ne può dare anche solo una parte: chi manca non si inventa.
public enum PuntoCorpo: String, Codable, CaseIterable, Sendable {
    case naso, collo, bacino
    case spallaS, spallaD, gomitoS, gomitoD, polsoS, polsoD
    case ancaS, ancaD, ginocchioS, ginocchioD, cavigliaS, cavigliaD
    case talloneS, talloneD, puntaS, puntaD

    /// Lo stesso punto dall'altra parte del corpo; nullo per naso, collo e bacino.
    public var opposto: PuntoCorpo? {
        switch rawValue.last {
        case "S" where rawValue != "naso": return PuntoCorpo(rawValue: rawValue.dropLast() + "D")
        case "D": return PuntoCorpo(rawValue: rawValue.dropLast() + "S")
        default: return nil
        }
    }
}

/// Un punto visto in un fotogramma: pixel del filmato dritto (origine in alto a sinistra) e quanto il riconoscitore è sicuro di averlo trovato.
/// Quella sicurezza riguarda il riconoscimento, **non** la precisione dell'angolo che se ne ricava.
public struct PuntoVisto: Codable, Equatable, Sendable {
    public var x: Double, y: Double, fiducia: Double
    public init(x: Double, y: Double, fiducia: Double) { self.x = x; self.y = y; self.fiducia = fiducia }
}

public struct Posa: Codable, Equatable, Sendable {
    public var tempo: Double, punti: [PuntoCorpo: PuntoVisto]
    public init(tempo: Double, punti: [PuntoCorpo: PuntoVisto]) { self.tempo = tempo; self.punti = punti }
    public subscript(_ p: PuntoCorpo) -> PuntoVisto? { punti[p] }
}
