import SwiftUI
import UIKit
import Capacitor

// Parti native dell'app iOS (0.38.0): il feedback tattile di sistema e la barra delle schede in vetro liquido vero (iOS 26).
// Tutto il resto dell'app resta la pagina web. La pagina parla con questo file tramite il plugin «Nativo» (metodi `barra` e `tocco`);
// se qualcosa qui non parte, la pagina tiene la sua barra e le sue vibrazioni e l'app funziona lo stesso.

// MARK: - Modello condiviso tra plugin e vista

final class BarraModello: ObservableObject {
    static let shared = BarraModello()

    struct Scheda: Identifiable, Equatable {
        let id: String
        let titolo: String
        let simbolo: String
    }

    @Published var schede: [Scheda] = []
    @Published var attiva: String = ""
    @Published var visibile: Bool = false
    @Published var ridotta: Bool = false
    /// «scuro», «chiaro» o vuoto (segue il telefono): è il tema scelto nell'app, che può non coincidere con quello di iOS.
    @Published var tema: String = ""

    /// Scrive un comando JavaScript nella pagina (impostato dal plugin quando si carica).
    var scriviNellaPagina: ((String) -> Void)?

    func scegli(_ id: String) {
        guard !id.isEmpty else { return }
        scriviNellaPagina?("window.__schedaNativa && window.__schedaNativa(\(JSONEncoderDiStringa.codifica(id)))")
    }
}

enum JSONEncoderDiStringa {
    /// Una stringa pronta da mettere dentro uno script (con le virgolette e i caratteri speciali protetti).
    static func codifica(_ s: String) -> String {
        guard let dati = try? JSONSerialization.data(withJSONObject: [s], options: []),
              let testo = String(data: dati, encoding: .utf8),
              testo.count >= 2 else { return "\"\"" }
        return String(testo.dropFirst().dropLast())
    }
}

// MARK: - Feedback tattile

enum Tatto {
    private static let leggero = UIImpactFeedbackGenerator(style: .light)
    private static let medio = UIImpactFeedbackGenerator(style: .medium)
    private static let forte = UIImpactFeedbackGenerator(style: .heavy)
    private static let selezione = UISelectionFeedbackGenerator()
    private static let notifica = UINotificationFeedbackGenerator()

    static func fai(_ stile: String) {
        switch stile {
        case "medio": medio.impactOccurred()
        case "forte": forte.impactOccurred()
        case "selezione": selezione.selectionChanged()
        case "successo": notifica.notificationOccurred(.success)
        case "avviso": notifica.notificationOccurred(.warning)
        case "errore": notifica.notificationOccurred(.error)
        default: leggero.impactOccurred()
        }
    }
}

// MARK: - Plugin

@objc(NativoPlugin)
public class NativoPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativoPlugin"
    public let jsName = "Nativo"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "barra", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tocco", returnType: CAPPluginReturnPromise)
    ]

    @objc override public func load() {
        BarraModello.shared.scriviNellaPagina = { [weak self] js in
            DispatchQueue.main.async { self?.bridge?.webView?.evaluateJavaScript(js, completionHandler: nil) }
        }
    }

    /// Imposta la barra: `schede` [{id, titolo, simbolo}], `attiva`, `visibile`, `ridotta`, `tema`.
    @objc func barra(_ call: CAPPluginCall) {
        // Si legge l'elenco grezzo: i tipi di Capacitor (JSObject) potrebbero non riconoscere i valori e lasciare la barra vuota senza dire nulla.
        let grezzo = (call.options["schede"] as? [Any]) ?? []
        let elenco = grezzo.compactMap { voce -> BarraModello.Scheda? in
            guard let o = voce as? [String: Any],
                  let id = o["id"] as? String, let titolo = o["titolo"] as? String, let simbolo = o["simbolo"] as? String else { return nil }
            return BarraModello.Scheda(id: id, titolo: titolo, simbolo: simbolo)
        }
        let attiva = call.getString("attiva") ?? ""
        let visibile = call.getBool("visibile") ?? false
        let ridotta = call.getBool("ridotta") ?? false
        let tema = call.getString("tema") ?? ""
        DispatchQueue.main.async {
            let m = BarraModello.shared
            if m.schede != elenco { m.schede = elenco }
            if m.tema != tema { m.tema = tema }
            if m.visibile != visibile || m.ridotta != ridotta || m.attiva != attiva {
                withAnimation(.spring(response: 0.38, dampingFraction: 0.82)) {
                    m.visibile = visibile
                    m.ridotta = ridotta
                    m.attiva = attiva
                }
            }
            // la pagina nasconde la sua barra solo se questa ha davvero ricevuto tutte le schede
            call.resolve(["schede": elenco.count])
        }
    }

    /// Feedback tattile: `stile` = leggero, medio, forte, selezione, successo, avviso, errore.
    @objc func tocco(_ call: CAPPluginCall) {
        let stile = call.getString("stile") ?? "leggero"
        DispatchQueue.main.async {
            Tatto.fai(stile)
            call.resolve()
        }
    }
}

// MARK: - Barra delle schede

private extension View {
    /// Vetro liquido vero da iOS 26; prima, un materiale sfocato di sistema.
    @ViewBuilder func vetroLiquido() -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(.regular.interactive(), in: .capsule)
        } else {
            self.background(.ultraThinMaterial, in: Capsule())
                .overlay(Capsule().strokeBorder(Color.primary.opacity(0.12), lineWidth: 0.5))
                .shadow(color: .black.opacity(0.18), radius: 14, y: 6)
        }
    }
}

private struct LarghezzaBarra: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

struct BarraSchede: View {
    @ObservedObject private var m = BarraModello.shared
    @Namespace private var pastiglia
    /// Scheda sotto il dito durante «premi e trascina».
    @State private var sopra: String?
    @State private var larghezza: CGFloat = 0

    private var schemaColori: ColorScheme? {
        switch m.tema {
        case "scuro": return .dark
        case "chiaro": return .light
        default: return nil
        }
    }

    var body: some View {
        if m.visibile && !m.schede.isEmpty {
            HStack(spacing: 0) {
                ForEach(m.schede) { s in voce(s) }
            }
            .padding(4)
            .vetroLiquido()
            .contentShape(Capsule())
            .background(GeometryReader { g in Color.clear.preference(key: LarghezzaBarra.self, value: g.size.width) })
            .onPreferenceChange(LarghezzaBarra.self) { larghezza = $0 }
            .simultaneousGesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { v in
                        let id = scheda(a: v.location.x, larghezza: larghezza)
                        if id != sopra {
                            if sopra != nil { Tatto.fai("selezione") }
                            withAnimation(.spring(response: 0.3, dampingFraction: 0.8)) { sopra = id }
                        }
                    }
                    .onEnded { v in
                        let id = scheda(a: v.location.x, larghezza: larghezza)
                        withAnimation(.spring(response: 0.3, dampingFraction: 0.8)) { sopra = nil }
                        if let id = id { scegli(id) }
                    }
            )
            .frame(maxWidth: m.ridotta ? 280 : 440)
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 15)
            .padding(.bottom, 8)
            .environment(\.colorScheme, schemaColori ?? colorSchemeDiSistema)
            .transition(.move(edge: .bottom).combined(with: .opacity))
        }
    }

    @Environment(\.colorScheme) private var colorSchemeDiSistema

    private func evidenziata(_ s: BarraModello.Scheda) -> Bool {
        (sopra ?? m.attiva) == s.id
    }

    private func voce(_ s: BarraModello.Scheda) -> some View {
        VStack(spacing: 1) {
            Image(systemName: s.simbolo)
                .symbolVariant(evidenziata(s) ? .fill : .none)
                .font(.system(size: m.ridotta ? 20 : 22, weight: .regular))
                .frame(height: 26)
            if !m.ridotta {
                Text(s.titolo)
                    .font(.system(size: 10.5, weight: evidenziata(s) ? .semibold : .medium))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
        }
        .foregroundStyle(Color.primary)
        .frame(maxWidth: .infinity, minHeight: m.ridotta ? 42 : 56)
        .background {
            if evidenziata(s) {
                Capsule()
                    .fill(Color.primary.opacity(sopra == nil ? 0.10 : 0.16))
                    .matchedGeometryEffect(id: "pastiglia", in: pastiglia)
            }
        }
        .scaleEffect(sopra == s.id ? 1.06 : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(s.titolo)
        .accessibilityAddTraits(m.attiva == s.id ? [.isButton, .isSelected] : .isButton)
        .accessibilityAction { scegli(s.id) }
    }

    private func scheda(a x: CGFloat, larghezza: CGFloat) -> String? {
        guard !m.schede.isEmpty, larghezza > 0 else { return nil }
        let utile = max(1, larghezza - 8)
        let i = Int(((x - 4) / utile) * CGFloat(m.schede.count))
        return m.schede[min(max(i, 0), m.schede.count - 1)].id
    }

    private func scegli(_ id: String) {
        if id != m.attiva { Tatto.fai("leggero") }
        m.scegli(id)
    }
}
