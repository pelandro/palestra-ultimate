import Foundation

/// Raddrizza le posizioni come se il telefono fosse perfettamente in piano e dritto.
///
/// Un telefono appoggiato a terra guarda un po' in su: salendo, il disco si allontana e sembra andare più piano. Con la gravità misurata
/// durante la ripresa e l'angolo dell'obiettivo ogni punto si riporta sul piano verticale. Senza (filmati presi da Foto) si assume in piano.
/// Coordinate raddrizzate: x verso destra, y verso l'**alto**, zero al centro dell'obiettivo (x) e all'altezza del telefono (y).
public struct Livella: Sendable {
    let cx: Double, cy: Double, f: Double
    // le tre direzioni del mondo viste dalla fotocamera: destra, giù, avanti
    let d: Vettore, g: Vettore, a: Vettore
    /// Lunghezza focale in pixel, se l'angolo dell'obiettivo è noto davvero: serve a sapere quanto è lontano un oggetto di misura nota.
    public let fuoco: Double?
    /// Di quanto il telefono guarda in su o in giù, in gradi. Nullo se non si sa.
    public let beccheggio: Double?
    /// Quanto è storto rispetto all'orizzonte, in gradi (0–45). Nullo se non si sa.
    public let rollio: Double?

    /// `gravita`: verso il basso, nel sistema della fotocamera (x = colonne, y = righe, z = davanti). `campo`: angolo orizzontale in gradi.
    /// `giu`: dov'è il basso nei pixel quando la gravità non si conosce, ricavato dall'orientamento del filmato.
    public init(larghezza: Int, altezza: Int, campo: Double? = nil, gravita: (x: Double, y: Double, z: Double)? = nil, giu: (x: Double, y: Double) = (0, 1)) {
        cx = Double(larghezza - 1) / 2; cy = Double(altezza - 1) / 2
        let conosce = campo.map { $0 > 20 && $0 < 120 } ?? false
        f = conosce ? Double(larghezza) / 2 / tan(campo! * .pi / 360) : Double(max(larghezza, altezza)) * 0.75
        fuoco = conosce ? f : nil
        if conosce, let q = gravita, let v = Vettore(q.x, q.y, q.z).unitario, abs(v.z) < 0.8 {
            let avanti = Vettore(-v.z * v.x, -v.z * v.y, 1 - v.z * v.z).unitario!
            g = v; a = avanti; d = v.per(avanti); beccheggio = asin(max(-1, min(1, -v.z))) * 180 / .pi
            let r = atan2(v.y, v.x) * 180 / .pi; rollio = abs(r - (r / 90).rounded() * 90)
        } else {
            let v = Vettore(giu.x, giu.y, 0).unitario ?? Vettore(0, 1, 0); g = v; a = Vettore(0, 0, 1); d = v.per(a); beccheggio = nil; rollio = nil
        }
    }
    /// Dal fotogramma al piano raddrizzato.
    @inline(__always) public func raddrizza(_ x: Double, _ y: Double) -> (x: Double, y: Double) {
        let r = Vettore(x - cx, y - cy, f); let z = r.con(a); return (f * r.con(d) / z, -f * r.con(g) / z)
    }
    /// Dal piano raddrizzato al fotogramma.
    @inline(__always) public func fotogramma(_ x: Double, _ y: Double) -> (x: Double, y: Double) {
        let px = x * d.x - y * g.x + f * a.x, py = x * d.y - y * g.y + f * a.y, pz = x * d.z - y * g.z + f * a.z
        return (cx + f * px / pz, cy + f * py / pz)
    }
}

struct Vettore: Sendable {
    var x: Double, y: Double, z: Double
    init(_ x: Double, _ y: Double, _ z: Double) { self.x = x; self.y = y; self.z = z }
    @inline(__always) func con(_ o: Vettore) -> Double { x * o.x + y * o.y + z * o.z }
    func per(_ o: Vettore) -> Vettore { Vettore(y * o.z - z * o.y, z * o.x - x * o.z, x * o.y - y * o.x) }
    var unitario: Vettore? { let n = con(self).squareRoot(); return n > 1e-9 ? Vettore(x / n, y / n, z / n) : nil }
}
