import Foundation

/// Prima di riprendere: quello che la fotocamera vede adesso basta per misurare? Dice una cosa sola per volta, la più importante.
/// Guarda gli ultimi istanti e non un fotogramma: un punto perso per un attimo non deve far lampeggiare l'avviso.
public struct GuidaRipresa: Sendable {
    public enum Stato: Equatable, Sendable {
        /// Non si vede nessuno (o quasi).
        case nessuno
        /// Una parte che serve è fuori dall'immagine o coperta: «piedi», «ginocchia», «anche», «spalle», «mani».
        case manca(String)
        case lontano, vicino
        case nonDiLato, nonDaDavanti
        /// C'è più di una persona.
        case altri
        case pronto
    }
    private var recenti: [[Posa]] = []
    /// Larghezza delle anche diviso busto: sul banco di prova negli squat arriva a 0,15 di lato (0,20 con un disco davanti) e parte da 0,23 a 45°.
    static let ancheDiSbieco = 0.2
    static let quanti = 6  // poco più di un secondo a cinque sguardi al secondo
    public init() {}

    /// Che cosa deve vedersi di lato e da davanti, secondo il profilo. Di lato basta la parte più vicina al telefono.
    static func servono(_ p: Profilo, _ vista: Vista) -> [String] {
        let ordine = ["caviglia", "ginocchio", "anca", "spalla", "polso"]
        if p.sdraiato == true { return p.attrezzo == .corpo ? [p.guida] : [] }
        var s = Set([p.guida]);
        if vista == .fronte { s.formUnion(p.angoli.contains(.ginocchio) ? ["caviglia", "ginocchio", "anca", "spalla"] : ["spalla", "polso"]) }
        if vista == .lato { for a in p.angoli { s.formUnion(a.servono) } }; return ordine.filter(s.contains)
    }
    static let parti = ["caviglia": "piedi", "ginocchio": "ginocchia", "anca": "anche", "spalla": "spalle", "polso": "mani"]

    /// `persone`: chi si vede adesso, in frazioni dell'immagine dritta (x sulla larghezza, y sull'altezza, origine in alto); `forma`: larghezza
    /// diviso altezza.
    public mutating func guarda(_ persone: [Posa], profilo: Profilo, vista: Vista, forma: Double) -> Stato {
        recenti.append(persone); if recenti.count > Self.quanti { recenti.removeFirst() }
        let serve = Self.servono(profilo, vista); guard !serve.isEmpty else { return .pronto }
        // in ogni sguardo la persona più grande
        func alta(_ p: Posa) -> Double {
            let y = p.punti.values.filter { $0.fiducia >= TracciaCorpo.fiduciaMinima }.map(\.y); return (y.max() ?? 0) - (y.min() ?? 0)
        }
        let mie = recenti.compactMap { $0.max { alta($0) < alta($1) } }.filter { alta($0) > 0.1 }; guard mie.count * 2 > recenti.count else { return .nessuno }
        func si(_ n: Int) -> Bool { n * 2 > mie.count }
        func visto(_ p: Posa, _ nome: String, _ c: Character) -> Bool {
            guard let q = PuntoCorpo(nome, c).flatMap({ p[$0] }) else { return false }
            return q.fiducia >= TracciaCorpo.fiduciaMinima && q.x > 0.01 && q.x < 0.99 && q.y > 0.01 && q.y < 0.985
        }
        // il disco sta davanti a chi si allena: ciò che copre non si vede, ma se nell'immagine c'è il suo posto il telefono è già dove deve stare
        func coperto(_ p: Posa, _ nome: String) -> Bool {
            guard profilo.attrezzo == .disco, vista == .lato else { return false }
            if nome == "spalla", profilo.suSpalle == true { return [p[.naso], p[.collo]].contains { ($0?.fiducia ?? 0) >= TracciaCorpo.fiduciaMinima } }
            guard nome == "caviglia", profilo.parteDalBasso else { return false }
            return (["S", "D"] as [Character]).contains { c in
                guard visto(p, "ginocchio", c), visto(p, "anca", c), let k = PuntoCorpo("ginocchio", c).flatMap({ p[$0] }),
                    let a = PuntoCorpo("anca", c).flatMap({ p[$0] })
                else { return false }
                return k.y + hypot((k.x - a.x) * forma, k.y - a.y) < 0.985  // la gamba è lunga quasi quanto la coscia
            }
        }
        for nome in serve {
            let c = mie.filter { p in
                vista == .fronte ? visto(p, nome, "S") && visto(p, nome, "D") : visto(p, nome, "S") || visto(p, nome, "D") || coperto(p, nome)
            }.count
            if !si(c) { return .manca(Self.parti[nome] ?? nome) }
        }
        let h = Segnale.mediana(mie.map(alta)) ?? 0; if h < 0.35 { return .lontano }; if h > 0.88 { return .vicino }
        let aperture = mie.compactMap { p -> (spalle: Double, anche: Double)? in
            guard let s = p[.spallaS], let d = p[.spallaD], let a = p[.ancaS], let b = p[.ancaD],
                [s, d, a, b].allSatisfy({ $0.fiducia >= TracciaCorpo.fiduciaMinima })
            else { return nil }
            let busto = hypot((s.x + d.x - a.x - b.x) / 2 * forma, (s.y + d.y - a.y - b.y) / 2);
            return busto > 0.02 ? (abs(s.x - d.x) * forma / busto, abs(a.x - b.x) * forma / busto) : nil
        }
        if profilo.sdraiato != true, aperture.count * 2 > mie.count, let a = Segnale.mediana(aperture.map(\.spalle)) {
            // già sotto il bilanciere il disco copre le spalle, che finiscono dove capita: allora lo devono dire anche le anche
            let anche = profilo.suSpalle != true || (Segnale.mediana(aperture.map(\.anche)) ?? 0) > Self.ancheDiSbieco
            if vista == .lato, a > TracciaCorpo.finoALato, anche { return .nonDiLato }
            if vista == .fronte, a < TracciaCorpo.daFronte { return .nonDaDavanti }
        }
        if si(recenti.filter { q in q.filter { alta($0) > 0.6 * h }.count > 1 }.count) { return .altri }; return .pronto
    }
}
