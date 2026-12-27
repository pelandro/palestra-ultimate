import Foundation

/// I punti del corpo che il sistema sa usare. Un riconoscitore ne può dare anche solo una parte: chi manca non si inventa.
public enum PuntoCorpo: String, Codable, CaseIterable, Sendable {
    case naso, collo, bacino
    case spallaS, spallaD, gomitoS, gomitoD, polsoS, polsoD
    case ancaS, ancaD, ginocchioS, ginocchioD, cavigliaS, cavigliaD
    case talloneS, talloneD, puntaS, puntaD

    /// Da che parte del corpo sta: «S» o «D»; nullo per naso, collo e bacino.
    public var parte: Character? { ["naso", "collo", "bacino"].contains(rawValue) ? nil : rawValue.last }
    /// Un'articolazione di un lato: `PuntoCorpo("anca", "S")`.
    public init?(_ nome: String, _ parte: Character) { self.init(rawValue: nome + String(parte)) }
    /// Lo stesso punto dall'altra parte del corpo.
    public var opposto: PuntoCorpo? { parte.flatMap { PuntoCorpo(rawValue: rawValue.dropLast() + ($0 == "S" ? "D" : "S")) } }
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
