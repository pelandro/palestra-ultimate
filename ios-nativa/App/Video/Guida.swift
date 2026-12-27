import Nucleo
import SwiftUI

/// Che cosa dire prima di riprendere: una cosa sola, la più importante. `bene`: si può partire.
struct AvvisoRipresa: Equatable {
    let titolo: String, dettaglio: String, bene: Bool

    /// Prima il telefono (fermo, dritto, con luce), poi chi si allena.
    static func scegli(come: Come, vista: Vista, mosso: Bool, storto: Bool, buio: Bool, corpo: GuidaRipresa.Stato?) -> AvvisoRipresa {
        if mosso { return AvvisoRipresa(titolo: "Appoggia il telefono", dettaglio: "In mano si muove e la misura perde precisione.", bene: false) }
        if storto {
            return AvvisoRipresa(titolo: "Raddrizza il telefono", dettaglio: "Guarda troppo in su o in giù: mettilo all'altezza dell'anca.", bene: false)
        }
        if buio { return AvvisoRipresa(titolo: "C'è poca luce", dettaglio: "Se puoi, accendine altra: il movimento resta più nitido.", bene: false) }
        let disco = come.disco(vista) ? " Il disco più vicino al telefono deve restare intero nell'immagine." : ""
        // senza riconoscimento dal vivo, o da sdraiati, si dice solo ciò che si è controllato: il telefono
        guard let corpo, come.profilo.sdraiato != true || !come.disco(vista) else {
            return AvvisoRipresa(titolo: "Telefono a posto", dettaglio: "Nell'immagine: \(minuscolo(come.vedere)).\(disco)", bene: true)
        }
        switch corpo {
        case .pronto:
            return AvvisoRipresa(titolo: "Pronto", dettaglio: (come.disco(vista) ? "" : "Resta nell'immagine per tutta la serie.") + disco, bene: true)
        case .nessuno: return AvvisoRipresa(titolo: "Non ti vedo ancora", dettaglio: "Nell'immagine: \(minuscolo(come.vedere)).\(disco)", bene: false)
        case .manca(let parte):
            return AvvisoRipresa(titolo: "Non vedo \(articolo(parte))", dettaglio: "Allontana il telefono o spostalo finché ci sono.", bene: false)
        case .lontano: return AvvisoRipresa(titolo: "Sei lontano", dettaglio: "Avvicina il telefono: dovresti riempire più di metà dell'altezza.", bene: false)
        case .vicino: return AvvisoRipresa(titolo: "Sei troppo vicino", dettaglio: "Allontana il telefono: serve spazio sopra e sotto.", bene: false)
        case .nonDiLato:
            return AvvisoRipresa(titolo: "Non sei di lato", dettaglio: "Il telefono deve vederti di profilo, ad angolo retto con il movimento.", bene: false)
        case .nonDaDavanti: return AvvisoRipresa(titolo: "Non sei di fronte", dettaglio: "Metti il telefono davanti a te, in mezzo.", bene: false)
        case .altri: return AvvisoRipresa(titolo: "C'è un'altra persona", dettaglio: "Inquadra solo te: potrei seguire l'altra.", bene: false)
        }
    }
    private static func minuscolo(_ t: String) -> String { t.prefix(1).lowercased() + t.dropFirst() }
    private static func articolo(_ p: String) -> String {
        ["piedi": "i piedi", "ginocchia": "le ginocchia", "anche": "le anche", "spalle": "le spalle", "mani": "le mani"][p] ?? p
    }
}

/// L'avviso sopra l'immagine. Durante il conto alla rovescia si legge da tre metri.
struct RiquadroAvviso: View {
    let a: AvvisoRipresa, grande: Bool
    /// Che cosa si potrà sapere da questa posizione.
    var dice: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: a.bene ? "checkmark.circle.fill" : "exclamationmark.triangle.fill").foregroundStyle(a.bene ? Color.green : .orange)
                Text(a.titolo)
            }.font(grande ? .largeTitle.bold() : .headline)
            if !grande {
                Text(a.dettaglio).font(.subheadline)
                if let dice { Text("Da qui: \(dice).").font(.footnote).foregroundStyle(.white.opacity(0.8)) }
            }
        }
        .fixedSize(horizontal: false, vertical: true).padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: Misura.interno, style: .continuous))
        .accessibilityElement(children: .combine).accessibilityIdentifier("guida")
    }
}

/// Dove mettersi: una figura tratteggiata, larga come dovrebbe essere chi si allena. Sparisce appena il corpo si vede.
struct SagomaRipresa: View {
    let profilo: Profilo, vista: Vista
    var body: some View {
        Canvas { c, s in
            // il filmato è 9:16 e riempie la larghezza
            let h = min(Double(s.height), Double(s.width) * 16 / 9) * 0.74, x = Double(s.width) / 2, giu = Double(s.height) / 2 + h / 2
            func punto(_ dx: Double, _ su: Double) -> CGPoint { CGPoint(x: x + dx * h, y: giu - su * h) }
            func linea(_ p: [CGPoint]) -> Path { Path { v in v.addLines(p) } }
            func tondo(_ dx: Double, _ su: Double, _ r: Double) -> Path {
                let o = punto(dx, su); return Path(ellipseIn: CGRect(x: o.x - r * h, y: o.y - r * h, width: 2 * r * h, height: 2 * r * h))
            }
            var figura = Path(), attrezzo = Path()
            if profilo.sdraiato == true {
                figura.addPath(linea([punto(-0.2, 0.42), punto(0.2, 0.42)])); figura.addPath(linea([punto(-0.14, 0.42), punto(-0.14, 0.24)]))
                figura.addPath(linea([punto(0.14, 0.42), punto(0.14, 0.24)])); attrezzo = tondo(0, 0.62, 0.12)
            } else if vista == .fronte {
                figura.addPath(tondo(0, 0.93, 0.065));
                figura.addPath(linea([punto(-0.11, 0.8), punto(0.11, 0.8), punto(0.07, 0.52), punto(-0.07, 0.52), punto(-0.11, 0.8)]))
                figura.addPath(linea([punto(-0.07, 0.52), punto(-0.09, 0.27), punto(-0.09, 0.02)]));
                figura.addPath(linea([punto(0.07, 0.52), punto(0.09, 0.27), punto(0.09, 0.02)]))
            } else {
                figura.addPath(tondo(0.01, 0.93, 0.065));
                figura.addPath(linea([punto(0, 0.8), punto(-0.01, 0.52), punto(0.01, 0.27), punto(-0.01, 0.03), punto(0.08, 0.02)]))
                if profilo.attrezzo == .disco { attrezzo = tondo(profilo.parteDalBasso ? 0.05 : 0.02, profilo.parteDalBasso ? 0.13 : 0.8, 0.12) }
            }
            let tratto = StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round, dash: [2, 9])
            c.stroke(figura, with: .color(.white.opacity(0.75)), style: tratto);
            c.stroke(attrezzo, with: .color(Color(esa: 0xC7F33C).opacity(0.9)), style: tratto)
        }.allowsHitTesting(false).accessibilityHidden(true)
    }
}
