import SwiftUI

/// I colori dell'app: gli stessi valori della PWA (public/css/app.css), con tema scuro e chiaro. Ogni colore ha un solo significato.
extension Color {
    init(esa: UInt32, _ alfa: Double = 1) {
        self.init(.sRGB, red: Double(esa >> 16 & 255) / 255, green: Double(esa >> 8 & 255) / 255, blue: Double(esa & 255) / 255, opacity: alfa)
    }
    init(scuro: UInt32, chiaro: UInt32) {
        self.init(
            uiColor: UIColor { t in
                let e = t.userInterfaceStyle == .dark ? scuro : chiaro
                return UIColor(red: CGFloat(e >> 16 & 255) / 255, green: CGFloat(e >> 8 & 255) / 255, blue: CGFloat(e & 255) / 255, alpha: 1)
            })
    }

    static let fondo = Color(scuro: 0x000000, chiaro: 0xF2F2F7)
    static let superficie = Color(scuro: 0x1C1C1E, chiaro: 0xFFFFFF)
    static let superficie2 = Color(scuro: 0x2C2C2E, chiaro: 0xE9E9EE)
    static let riempi = Color(uiColor: .tertiarySystemFill)
    static let separa = Color(uiColor: .separator)
    static let testo = Color(scuro: 0xFFFFFF, chiaro: 0x000000)
    static let testo2 = Color(scuro: 0xA1A1A8, chiaro: 0x5F5F66)
    static let testo3 = Color(scuro: 0x6E6E75, chiaro: 0x8A8A90)
    static let lime = Color(scuro: 0xC7F33C, chiaro: 0xB6E62A)
    static let suLime = Color(esa: 0x0B1200)
    static let positivo = Color(scuro: 0x30D158, chiaro: 0x16773A)
    static let parziale = Color(scuro: 0xFFD60A, chiaro: 0x9A5C00)
    static let pericolo = Color(scuro: 0xFF6961, chiaro: 0xD70015)
    static let gym = Color(scuro: 0xC7F33C, chiaro: 0x4A7000)
    static let luceGym = Color(scuro: 0xC7F33C, chiaro: 0xA8DC00)
    static let anelloGym = Color(scuro: 0xC7F33C, chiaro: 0x6F9C00)
    static let corpoSagoma = Color(scuro: 0x323236, chiaro: 0xDCDCE2)
    static let corpoRiposo = Color(scuro: 0x4D4D53, chiaro: 0xBFBFC8)

    /// I nomi dei colori che arrivano dal motore.
    static func tinta(_ nome: String?) -> Color? {
        switch nome {
        case "gym", "palestra": .gym
        case "g-palestra": .anelloGym
        case "ultimate", "previste": Color(scuro: 0x40CBE0, chiaro: 0x006A86)
        case "corsa": Color(scuro: 0xFF85AA, chiaro: 0xA8285A)
        case "torneo", "partita": Color(scuro: 0xFF9F0A, chiaro: 0xA84500)
        case "riposo": Color(scuro: 0x9D9BFF, chiaro: 0x5856D6)
        case "test": Color(scuro: 0xCF7BF7, chiaro: 0x8E3FBF)
        case "tempo": Color(scuro: 0xFFD60A, chiaro: 0x8F5B00)
        case "sforzo": Color(scuro: 0xFF9F0A, chiaro: 0xA84500)
        case "volume", "info": Color(scuro: 0x64D2FF, chiaro: 0x00688B)
        case "cuore": Color(scuro: 0xFF6482, chiaro: 0xC4224A)
        case "pericolo", "attenzione": nome == "pericolo" ? .pericolo : Color(scuro: 0xFF9F0A, chiaro: 0xA84500)
        case "altro", "grigio": .testo2
        default: nil
        }
    }
    /// Il quadrato delle icone nelle impostazioni: fondo pieno e segno bianco, come in iOS.
    static func quadro(_ nome: String?) -> Color {
        switch nome {
        case "blu": Color(esa: 0x0A7AFF)
        case "rosso": Color(esa: 0xE8453C)
        case "verde": Color(esa: 0x248A3D)
        case "arancio": Color(esa: 0xC86400)
        case "viola": Color(esa: 0x7D5FFF)
        default: Color(esa: 0x7C7C82)
        }
    }
}

/// Spazi e angoli: una scala sola (docs/DESIGN.md). Un valore nuovo si aggiunge qui, non nella schermata.
enum Misura {
    /// Dal bordo dello schermo, e dal bordo di una card al suo contenuto.
    static let bordo: CGFloat = 16
    /// Tra un blocco e il successivo.
    static let tra: CGFloat = 12
    /// In più prima di una sezione con il titolo.
    static let sezione: CGFloat = 14
    /// Angoli: card, card in cima alla schermata, riquadri dentro una card.
    static let carta: CGFloat = 22
    static let principale: CGFloat = 28
    static let interno: CGFloat = 14
    static let tocco: CGFloat = 44
}

/// La luce in alto, nel colore dell'argomento della schermata.
struct Sfondo: View {
    let tono: String?
    @Environment(\.accessibilityReduceTransparency) private var pieno
    var body: some View {
        Color.fondo.overlay(alignment: .top) {
            if !pieno, let c = tono == "gym" ? Color.luceGym : Color.tinta(tono) {
                RadialGradient(colors: [c.opacity(0.15), .clear], center: .top, startRadius: 0, endRadius: 340).frame(height: 340)
            }
        }
        .ignoresSafeArea()
    }
}

extension View {
    /// Una card: superficie piena, angoli ampi.
    func carta(_ evidenza: Bool = false, bordo: CGFloat = 16) -> some View {
        padding(bordo).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: evidenza ? Misura.principale : Misura.carta, style: .continuous).fill(Color.superficie))
    }
    /// La card in cima a Oggi: la stessa superficie con una luce nel colore dell'argomento. Una sola per schermata.
    func cartaPrincipale(_ c: Color = .luceGym) -> some View {
        padding(Misura.bordo).frame(maxWidth: .infinity, alignment: .leading).background {
            let f = RoundedRectangle(cornerRadius: Misura.principale, style: .continuous)
            f.fill(Color.superficie).overlay(
                f.fill(LinearGradient(colors: [c.opacity(0.3), c.opacity(0.06)], startPoint: .topTrailing, endPoint: .bottomLeading)))
        }
    }
    /// Vetro di sistema (iOS 26) per ciò che galleggia sopra il contenuto; prima di iOS 26 il materiale di sistema.
    @ViewBuilder func vetro(_ forma: some InsettableShape = Capsule()) -> some View {
        if #available(iOS 26, *) {
            glassEffect(.regular, in: forma)
        } else {
            background(.regularMaterial, in: forma).overlay(forma.strokeBorder(Color.separa.opacity(0.4), lineWidth: 0.5))
        }
    }
}
