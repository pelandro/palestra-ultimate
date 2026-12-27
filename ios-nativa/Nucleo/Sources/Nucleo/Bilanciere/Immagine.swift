import Foundation

/// Un fotogramma in bianco e nero: solo un puntatore ai byte della fotocamera, senza copie. Vale finché chi lo ha creato tiene i byte.
public struct Quadro {
    public let byte: UnsafePointer<UInt8>
    public let larghezza: Int, altezza: Int, passo: Int
    public init(byte: UnsafePointer<UInt8>, larghezza: Int, altezza: Int, passo: Int) {
        self.byte = byte; self.larghezza = larghezza; self.altezza = altezza; self.passo = passo
    }
    /// Il valore tra quattro pixel; nullo fuori dal fotogramma.
    @inline(__always) func valore(_ x: Double, _ y: Double) -> Float? {
        guard x >= 0, y >= 0, x < Double(larghezza - 1), y < Double(altezza - 1) else { return nil }
        let i = Int(x), j = Int(y); let u = Float(x - Double(i)), v = Float(y - Double(j)); let p = byte + j * passo + i
        let a = Float(p[0]), b = Float(p[1]), c = Float(p[passo]), d = Float(p[passo + 1])
        return a + u * (b - a) + v * (c - a + u * (a - b - c + d))
    }
}

/// Un'immagine piccola e tutta sua, per cercare il disco da sola in molti fotogrammi.
public struct QuadroPiccolo: Sendable {
    public let larghezza: Int, altezza: Int
    /// Quante volte è più piccola dell'originale.
    public let riduzione: Double
    public var pixel: [Float]
    public init(larghezza: Int, altezza: Int, riduzione: Double, pixel: [Float]) {
        self.larghezza = larghezza; self.altezza = altezza; self.riduzione = riduzione; self.pixel = pixel
    }
    /// Media dei pixel di ogni quadretto: niente scalettature e meno rumore.
    public init(_ q: Quadro, latoMassimo: Int = 480) {
        let n = max(1, Int((Double(max(q.larghezza, q.altezza)) / Double(latoMassimo)).rounded(.up))); let l = q.larghezza / n, h = q.altezza / n
        var p = [Float](repeating: 0, count: l * h); let k = 1 / Float(n * n)
        for y in 0..<h {
            for x in 0..<l {
                var s = 0
                for j in 0..<n { let r = q.byte + (y * n + j) * q.passo + x * n; for i in 0..<n { s += Int(r[i]) } }
                p[y * l + x] = Float(s) * k
            }
        }
        self.init(larghezza: l, altezza: h, riduzione: Double(n), pixel: p)
    }
}
