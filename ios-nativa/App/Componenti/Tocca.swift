import SwiftUI
import Nucleo

/// Manda un comando della schermata al motore. Il comando è il numero che il motore ha dato alla funzione nell'ultimo disegno.
struct Tocca {
    var fn: @MainActor (String, Json?) -> Void = { _, _ in }
    @MainActor func callAsFunction(_ comando: Json, _ valore: Json? = nil) { if let c = comando.testo { fn(c, valore) } }
}
struct Spiega {
    var fn: @MainActor (String, [String]) -> Void = { _, _ in }
    @MainActor func callAsFunction(_ titolo: String, _ testi: [String]) { fn(titolo, testi) }
}
extension EnvironmentValues {
    @Entry var tocca = Tocca()
    @Entry var spiega = Spiega()
}

/// Un elenco di valori JSON con un'identità stabile: il campo «id» se c'è, altrimenti il posto.
struct Voce: Identifiable { let id: String; let i: Int; let j: Json }
extension Json {
    var voci: [Voce] {
        var viste = Set<String>()
        return lista.enumerated().map { i, j in
            var id = j["id"].testo ?? "\(i)"
            if !viste.insert(id).inserted { id = "\(id)#\(i)"; viste.insert(id) }
            return Voce(id: id, i: i, j: j)
        }
    }
}

/// «ⓘ»: la spiegazione lunga, fuori dalla vista finché non serve.
struct Info: View {
    let titolo: String
    let testi: [String]
    @Environment(\.spiega) private var spiega
    var body: some View {
        if !testi.isEmpty {
            Button {
                spiega(titolo, testi)
            } label: {
                Image(systemName: "info.circle").font(.body).foregroundStyle(Color.testo2).frame(width: 32, height: 32).contentShape(Rectangle().inset(by: -6))
            }
            .buttonStyle(.plain).accessibilityLabel("Spiegazione: \(titolo)")
        }
    }
}

// MARK: - Bottoni

struct StilePulsante: ButtonStyle {
    let stile: String
    var piccolo = false
    var largo = true
    @Environment(\.isEnabled) private var acceso
    func makeBody(configuration c: Configuration) -> some View {
        let testo = stile == "testo"
        c.label.font(piccolo ? .subheadline.weight(.semibold) : .body.weight(.semibold)).multilineTextAlignment(.center)
            .foregroundStyle(stile == "principale" ? Color.suLime : stile == "pericolo" ? .pericolo : .testo)
            .padding(.horizontal, testo ? 4 : 16).padding(.vertical, 8)
            .frame(maxWidth: largo ? .infinity : nil, minHeight: piccolo || testo ? 44 : 52)
            .background { if !testo { Capsule().fill(stile == "principale" ? Color.lime : Color.riempi) } }
            .contentShape(Capsule()).opacity(!acceso ? 0.4 : c.isPressed ? 0.7 : 1).scaleEffect(c.isPressed ? 0.98 : 1)
            .animation(.snappy(duration: 0.18), value: c.isPressed)
    }
}

struct Bottone: View {
    let b: Json
    var predefinito = "secondario"
    var largo = true
    @Environment(\.tocca) private var tocca
    var body: some View {
        Button {
            tocca(b["azione"])
        } label: {
            HStack(spacing: 7) {
                if let i = b["icona"].testo { Icona(nome: i) }; Text(b["etichetta"].testo ?? "")
            }
        }
        .buttonStyle(StilePulsante(stile: b["stile"].testo ?? predefinito, piccolo: b["piccolo"].acceso, largo: largo))
        .disabled(b["spento"].acceso || !b["azione"].esiste)
        .accessibilityLabel(b["nome"].testo ?? b["etichetta"].testo ?? "")
        .sensoryFeedback(.impact(weight: .light), trigger: b["spento"].acceso)
    }
}

/// Più pulsanti affiancati; con testo grande o poco spazio vanno in colonna.
struct Bottoni: View {
    let voci: [Voce]
    var predefinito = "secondario"
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) { ForEach(voci) { Bottone(b: $0.j, predefinito: predefinito).lineLimit(1).fixedSize(horizontal: false, vertical: true) } }
            VStack(spacing: 8) { ForEach(voci) { Bottone(b: $0.j, predefinito: predefinito) } }
        }
    }
}

struct TastoIcona: View {
    let icona: String
    let nome: String
    var tinta: Color = .testo2
    let azione: () -> Void
    var body: some View {
        Button(action: azione) {
            Icona(nome: icona).font(.body.weight(.semibold)).foregroundStyle(tinta).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(nome)
    }
}

/// Lo stato di una seduta o di un'attività: sempre colore, simbolo e parola.
struct Stato: View {
    let s: Json
    var body: some View {
        let (icona, c): (String, Color) =
            switch s["stato"].testo {
            case "completata", "svolto": ("checkmark.circle.fill", .positivo)
            case "parziale": ("circle.lefthalf.filled", .parziale)
            case "saltata": ("xmark.circle.fill", .pericolo)
            case "in_corso": ("play.circle.fill", .gym)
            case "non_registrata": ("questionmark.circle", .testo2)
            case "annullata", "annullato": ("minus.circle", .testo2)
            default: ("circle.dashed", .testo2)
            }
        HStack(spacing: 4) {
            Image(systemName: icona); Text(s["testo"].testo ?? "")
        }
        .font(.footnote.weight(.medium)).foregroundStyle(c).accessibilityElement(children: .combine)
    }
}

/// Da dove va una misura: la freccia dice il verso, il colore se è un miglioramento.
struct Delta: View {
    let d: Json
    var body: some View {
        let c: Color =
            switch d["verso"].testo {
            case "su": .positivo
            case "giu": .pericolo
            default: .testo2
            }
        Text(d["testo"].testo ?? "").font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(c)
            .accessibilityLabel(d["nome"].testo ?? d["testo"].testo ?? "")
    }
}
