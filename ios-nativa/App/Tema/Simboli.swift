import SwiftUI

/// Un'icona per significato: i nomi del motore diventano simboli di sistema (SF Symbols, tutti presenti da iOS 17).
enum Simboli {
    static let tutti: [String: String] = [
        "oggi": "sun.max.fill", "calendario": "calendar", "schede": "dumbbell.fill", "progressi": "chart.bar.fill", "profilo": "person.fill",
        "piu": "plus", "meno": "minus", "chiudi": "xmark", "spunta": "checkmark", "menu": "ellipsis", "cerca": "magnifyingglass", "matita": "pencil",
        "cestino": "trash", "copia": "doc.on.doc", "incolla": "doc.on.clipboard", "scarica": "square.and.arrow.down", "carica": "square.and.arrow.up",
        "su": "chevron.up", "giu": "chevron.down", "indietro": "chevron.left", "avanti": "chevron.right", "play": "play.fill", "pausa": "pause.fill",
        "video": "play.rectangle.fill", "ripresa": "video.fill", "scambia": "arrow.left.arrow.right", "salta": "forward.end.fill", "sposta": "arrow.right",
        "ripristina": "arrow.uturn.backward",
        "dividi": "arrow.left.and.right", "unisci": "arrow.right.and.line.vertical.and.arrow.left", "disco": "opticaldisc.fill", "corsa": "figure.run",
        "partita": "flag.fill",
        "trofeo": "trophy.fill", "luna": "moon.fill", "cronometro": "stopwatch.fill", "stella": "star.fill", "stella-piena": "star.fill",
        "stella-vuota": "star", "lampadina": "lightbulb.fill",
        "attenzione": "exclamationmark.triangle.fill", "info": "info.circle.fill", "regola": "slider.horizontal.3", "archivio": "archivebox.fill",
        "riscalda": "sun.min.fill",
        "fiamma": "flame.fill", "fulmine": "bolt.fill", "tendenza": "chart.line.uptrend.xyaxis", "medaglia": "medal.fill", "suono": "speaker.wave.2.fill",
        "luogo": "mappin.and.ellipse",
        "orologio": "clock.fill", "lista": "list.bullet", "anelli": "circle.circle", "cuore": "heart.fill", "polso": "applewatch", "salto": "arrow.up.to.line",
        "core": "figure.core.training", "scudo": "checkmark.shield.fill", "mobilita": "figure.flexibility", "tenuta": "hand.raised.fill",
        "velocita": "speedometer"
    ]
    static let categorie = [
        "forza": "schede", "potenza": "fiamma", "pliometria": "salto", "core": "core", "prevenzione": "scudo", "mobilita": "mobilita",
        "condizionamento": "cronometro"
    ]
    static func nome(_ n: String?) -> String { n.flatMap { tutti[$0] } ?? "circle" }
}

struct Icona: View {
    let nome: String?
    var body: some View { Image(systemName: Simboli.nome(nome)).accessibilityHidden(true) }
}

/// L'icona in un tondo del suo colore, davanti alle righe.
struct Tondo: View {
    let icona: String?
    var tinta: String?
    var quadro: String?
    @ScaledMetric(relativeTo: .body) private var lato: CGFloat = 36
    var body: some View {
        let l = min(lato, 50)
        if let quadro {
            Icona(nome: icona).font(.system(size: l * 0.44, weight: .semibold)).foregroundStyle(.white)
                .frame(width: l * 0.84, height: l * 0.84).background(Color.quadro(quadro), in: RoundedRectangle(cornerRadius: 8, style: .continuous)).frame(
                    width: l)
        } else {
            let c = Color.tinta(tinta) ?? .testo2
            Icona(nome: icona).font(.system(size: l * 0.47, weight: .semibold)).foregroundStyle(c)
                .frame(width: l, height: l).background((tinta == "gym" ? Color.luceGym : c).opacity(0.22), in: Circle())
        }
    }
}
