import Foundation

/// Un valore JSON. Le schermate arrivano dal motore come descrizioni: qui si leggono senza dover dichiarare un tipo per ogni blocco.
public enum Json: Equatable, Sendable {
    case nullo
    case vero(Bool)
    case numero(Double)
    case testo(String)
    case lista([Json])
    case oggetto([String: Json])

    public subscript(_ chiave: String) -> Json {
        if case .oggetto(let o) = self { return o[chiave] ?? .nullo }
        return .nullo
    }

    public var testo: String? { if case .testo(let t) = self { return t }; return nil }
    public var numero: Double? { if case .numero(let n) = self { return n }; return nil }
    public var intero: Int? { numero.flatMap { $0.isFinite && abs($0) < 1e15 ? Int($0) : nil } }
    public var acceso: Bool { if case .vero(let b) = self { return b }; return false }
    public var lista: [Json] { if case .lista(let l) = self { return l }; return [] }
    public var testi: [String] { lista.compactMap(\.testo) }
    public var oggetto: [String: Json] { if case .oggetto(let o) = self { return o }; return [:] }
    public var esiste: Bool { self != .nullo }
    /// Un orario in millisecondi dal 1970, come li scrive il motore.
    public var data: Date? { numero.map { Date(timeIntervalSince1970: $0 / 1000) } }
}

extension Json: ExpressibleByStringLiteral, ExpressibleByBooleanLiteral, ExpressibleByIntegerLiteral, ExpressibleByFloatLiteral,
    ExpressibleByArrayLiteral, ExpressibleByDictionaryLiteral, ExpressibleByNilLiteral {
    public init(stringLiteral v: String) { self = .testo(v) }
    public init(booleanLiteral v: Bool) { self = .vero(v) }
    public init(integerLiteral v: Int) { self = .numero(Double(v)) }
    public init(floatLiteral v: Double) { self = .numero(v) }
    public init(arrayLiteral v: Json...) { self = .lista(v) }
    public init(dictionaryLiteral v: (String, Json)...) { self = .oggetto(Dictionary(v, uniquingKeysWith: { $1 })) }
    public init(nilLiteral: ()) { self = .nullo }
    public init(_ t: String?) { self = t.map(Json.testo) ?? .nullo }
    public init(_ n: Double?) { self = n.map(Json.numero) ?? .nullo }
}

// MARK: - Scrittura

public extension Json {
    /// Il testo JSON. Un numero non finito diventa `null`, come in JavaScript.
    var scritto: String { var s = ""; scrivi(in: &s); return s }

    private func scrivi(in s: inout String) {
        switch self {
        case .nullo: s += "null"
        case .vero(let b): s += b ? "true" : "false"
        case .numero(let n):
            if !n.isFinite { s += "null" } else if n == n.rounded(), abs(n) < 1e15 { s += String(Int64(n)) } else { s += "\(n)" }
        case .testo(let t): Json.scrivi(testo: t, in: &s)
        case .lista(let l):
            s += "["
            for (i, v) in l.enumerated() { if i > 0 { s += "," }; v.scrivi(in: &s) }
            s += "]"
        case .oggetto(let o):
            s += "{"
            for (i, k) in o.keys.sorted().enumerated() { if i > 0 { s += "," }; Json.scrivi(testo: k, in: &s); s += ":"; o[k]!.scrivi(in: &s) }
            s += "}"
        }
    }

    private static func scrivi(testo: String, in s: inout String) {
        s += "\""
        for u in testo.unicodeScalars {
            switch u {
            case "\"": s += "\\\""
            case "\\": s += "\\\\"
            case "\n": s += "\\n"
            case "\r": s += "\\r"
            case "\t": s += "\\t"
            case _ where u.value < 0x20 || u.value == 0x2028 || u.value == 0x2029:
                let e = String(u.value, radix: 16); s += "\\u" + String(repeating: "0", count: 4 - e.count) + e
            default: s.unicodeScalars.append(u)
            }
        }
        s += "\""
    }
}

// MARK: - Lettura

public struct JsonNonValido: Error, Equatable { public let posizione: Int }

public extension Json {
    init(leggi testo: String) throws {
        var t = testo
        self = try t.withUTF8 { try Lettore(b: $0).tutto() }
    }

    private struct Lettore {
        let b: UnsafeBufferPointer<UInt8>
        var i = 0
        init(b: UnsafeBufferPointer<UInt8>) { self.b = b }

        func tutto() throws -> Json {
            var l = self
            let v = try l.valore(0); l.spazi()
            guard l.i == l.b.count else { throw l.no() }
            return v
        }
        func no() -> JsonNonValido { JsonNonValido(posizione: i) }
        mutating func spazi() { while i < b.count, b[i] == 32 || b[i] == 10 || b[i] == 13 || b[i] == 9 { i += 1 } }
        mutating func parola(_ p: StaticString) throws {
            guard i + p.utf8CodeUnitCount <= b.count, memcmp(b.baseAddress! + i, p.utf8Start, p.utf8CodeUnitCount) == 0 else { throw no() }
            i += p.utf8CodeUnitCount
        }

        mutating func valore(_ profondo: Int) throws -> Json {
            guard profondo < 200 else { throw no() }
            spazi()
            guard i < b.count else { throw no() }
            switch b[i] {
            case UInt8(ascii: "{"):
                i += 1; var o: [String: Json] = [:]; spazi()
                if i < b.count, b[i] == UInt8(ascii: "}") { i += 1; return .oggetto(o) }
                while true {
                    spazi(); let k = try stringa(); spazi()
                    guard i < b.count, b[i] == UInt8(ascii: ":") else { throw no() }
                    i += 1; o[k] = try valore(profondo + 1); spazi()
                    guard i < b.count else { throw no() }
                    let c = b[i]; i += 1
                    if c == UInt8(ascii: "}") { return .oggetto(o) }
                    guard c == UInt8(ascii: ",") else { i -= 1; throw no() }
                }
            case UInt8(ascii: "["):
                i += 1; var l: [Json] = []; spazi()
                if i < b.count, b[i] == UInt8(ascii: "]") { i += 1; return .lista(l) }
                while true {
                    l.append(try valore(profondo + 1)); spazi()
                    guard i < b.count else { throw no() }
                    let c = b[i]; i += 1
                    if c == UInt8(ascii: "]") { return .lista(l) }
                    guard c == UInt8(ascii: ",") else { i -= 1; throw no() }
                }
            case UInt8(ascii: "\""): return .testo(try stringa())
            case UInt8(ascii: "t"): try parola("true"); return .vero(true)
            case UInt8(ascii: "f"): try parola("false"); return .vero(false)
            case UInt8(ascii: "n"): try parola("null"); return .nullo
            default: return try cifra()
            }
        }

        mutating func cifra() throws -> Json {
            let da = i; var intero = true
            while i < b.count {
                let c = b[i]
                if c >= 48 && c <= 57 || c == 45 || c == 43 { i += 1 } else if c == 46 || c == 101 || c == 69 { intero = false; i += 1 } else { break }
            }
            guard i > da else { throw no() }
            if intero, i - da < 16 {
                var n = 0; var k = da; let meno = b[k] == 45
                if meno { k += 1 }
                guard k < i else { throw no() }
                while k < i { guard b[k] >= 48 && b[k] <= 57 else { throw no() }; n = n * 10 + Int(b[k] - 48); k += 1 }
                return .numero(Double(meno ? -n : n))
            }
            guard let n = Double(String(decoding: UnsafeBufferPointer(rebasing: b[da..<i]), as: UTF8.self)) else { throw no() }
            return .numero(n)
        }

        mutating func stringa() throws -> String {
            guard i < b.count, b[i] == UInt8(ascii: "\"") else { throw no() }
            i += 1; let da = i
            while i < b.count, b[i] != UInt8(ascii: "\""), b[i] != UInt8(ascii: "\\") { i += 1 }
            guard i < b.count else { throw no() }
            if b[i] == UInt8(ascii: "\"") { let s = String(decoding: UnsafeBufferPointer(rebasing: b[da..<i]), as: UTF8.self); i += 1; return s }
            var u = Array(b[da..<i])
            while i < b.count {
                let c = b[i]; i += 1
                if c == UInt8(ascii: "\"") { return String(decoding: u, as: UTF8.self) }
                guard c == UInt8(ascii: "\\") else { u.append(c); continue }
                guard i < b.count else { throw no() }
                let e = b[i]; i += 1
                switch e {
                case UInt8(ascii: "n"): u.append(10)
                case UInt8(ascii: "r"): u.append(13)
                case UInt8(ascii: "t"): u.append(9)
                case UInt8(ascii: "b"): u.append(8)
                case UInt8(ascii: "f"): u.append(12)
                case UInt8(ascii: "u"):
                    var p = try esa()
                    if p >= 0xD800, p < 0xDC00, i + 1 < b.count, b[i] == UInt8(ascii: "\\"), b[i + 1] == UInt8(ascii: "u") {
                        i += 2; let q = try esa()
                        p = q >= 0xDC00 && q < 0xE000 ? 0x10000 + (p - 0xD800) << 10 + (q - 0xDC00) : 0xFFFD
                    }
                    u.append(contentsOf: String(Character(Unicode.Scalar(p) ?? "\u{FFFD}")).utf8)
                default: u.append(e)
                }
            }
            throw no()
        }
        mutating func esa() throws -> UInt32 {
            guard i + 4 <= b.count, let v = UInt32(String(decoding: UnsafeBufferPointer(rebasing: b[i..<i + 4]), as: UTF8.self), radix: 16) else { throw no() }
            i += 4; return v
        }
    }
}
