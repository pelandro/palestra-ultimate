import Foundation

/// Da dove guarda il telefono rispetto a chi si allena.
public enum Vista: String, Codable, Sendable { case lato, fronte, sbieco, ignota }

/// Gli angoli che il sistema sa ricavare. Tutti in gradi e tutti **nel piano dell'immagine**: valgono solo se il movimento sta in quel piano.
public enum Angolo: String, Codable, CaseIterable, Sendable {
    /// Flessioni: 0 = arto disteso. Ginocchio: coscia e gamba. Anca: busto e coscia. Gomito: braccio e avambraccio.
    case ginocchio, anca, gomito
    /// Inclinazioni rispetto alla verticale vera: 0 = dritto, positivo = in avanti. Busto: dall'anca alla spalla. Gamba: dalla caviglia al ginocchio.
    case tronco, gamba
    /// La coscia rispetto all'orizzontale: 0 = parallela a terra, positivo = l'anca è più alta del ginocchio, negativo = più bassa.
    case coscia

    /// Le articolazioni che servono (senza il lato).
    public var servono: [String] {
        switch self {
        case .ginocchio: ["anca", "ginocchio", "caviglia"]
        case .anca: ["spalla", "anca", "ginocchio"]
        case .gomito: ["spalla", "gomito", "polso"]
        case .tronco: ["spalla", "anca"]
        case .gamba: ["ginocchio", "caviglia"]
        case .coscia: ["anca", "ginocchio"]
        }
    }
}

/// Che cosa c'è da sapere di un esercizio per misurarlo. Lo scrive il motore (`ios-nativa/motore/movimento/profili.js`): qui si esegue soltanto,
/// così un esercizio nuovo è un profilo nuovo e non altro codice.
public struct Profilo: Codable, Equatable, Sendable {
    /// Il riferimento che si segue. `disco`: un disco di diametro noto, che dà anche la scala in metri. `corpo`: nessuna scala, quindi niente
    /// metri né velocità.
    public enum Attrezzo: String, Codable, Sendable { case disco, corpo }
    /// Quale gamba conta negli esercizi a gambe sfalsate.
    public enum Gamba: String, Codable, Sendable { case davanti }
    public var id: String
    public var attrezzo: Attrezzo
    /// Le inquadrature che servono a qualcosa, la più utile per prima.
    public var viste: [Vista]
    public var angoli: [Angolo]
    /// La serie comincia in alto (si scende e si risale) o in basso (si parte da terra).
    public var parteDalBasso: Bool
    /// Il punto del corpo che sale e scende con il peso: conta le ripetizioni quando non c'è un disco.
    public var guida: String
    public var gamba: Gamba?
    /// La fatica si fa scendendo (una puleggia dall'alto): le «salite» sono quelle verso il basso.
    public var inGiu: Bool?
    /// I piedi restano fermi per tutta la serie: una caviglia coperta dal disco è dove la si è vista prima e dopo.
    public var piediFermi: Bool?
    /// A ogni ripetizione si finisce a gambe dritte: allora la lunghezza della gamba tesa si conosce e il ginocchio si ricava meglio.
    public var gambaTesa: Bool?
    /// Il bilanciere sta sulle spalle: di lato il disco le copre, ma il suo centro dice dove sono.
    public var suSpalle: Bool?
    /// Il corpo è sdraiato: i riconoscitori sbagliano troppo, gli angoli non si leggono.
    public var sdraiato: Bool?
    public init(
        id: String, attrezzo: Attrezzo, viste: [Vista] = [.lato], angoli: [Angolo], parteDalBasso: Bool = false, guida: String = "spalla", gamba: Gamba? = nil,
        inGiu: Bool? = nil, piediFermi: Bool? = nil, gambaTesa: Bool? = nil, suSpalle: Bool? = nil, sdraiato: Bool? = nil
    ) {
        self.id = id; self.attrezzo = attrezzo; self.viste = viste; self.angoli = angoli; self.parteDalBasso = parteDalBasso; self.guida = guida
        self.gamba = gamba; self.inGiu = inGiu; self.piediFermi = piediFermi; self.gambaTesa = gambaTesa; self.suSpalle = suSpalle; self.sdraiato = sdraiato
    }
}
