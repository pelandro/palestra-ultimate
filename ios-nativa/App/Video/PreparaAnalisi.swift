import Nucleo
import SwiftUI

/// Prima di misurare: da dove è ripresa, quale variante e, con il bilanciere di lato, il disco che fa da metro.
struct PreparaAnalisi: View {
    @ObservedObject var m: ModelloAnalisi
    let come: Come
    @State private var vicino = false
    @State private var parte: (cerchio: Cerchio, raggio: Bool)?
    @FocusState private var scrive: Bool
    private static let dischi: [(String, Double)] = [
        ("45 cm", 0.45), ("40 cm", 0.40), ("35 cm", 0.35), ("32 cm", 0.32), ("28 cm", 0.28), ("23 cm", 0.23)
    ]
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Misura.tra) {
                Text(titolo).font(.headline).frame(maxWidth: .infinity, alignment: .leading)
                quadro
                if m.serveDisco, m.cerchio != nil { aggiusta }
                scelte
                if let r = m.ripresa, r.durata > 2, m.serveDisco { daDove(r.durata) }
                Text(nota).font(.footnote).foregroundStyle(Color.testo2).fixedSize(horizontal: false, vertical: true)
            }.padding(Misura.bordo)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 2) {
                Button("Analizza") { m.misura() }.buttonStyle(StilePulsante(stile: "principale")).disabled(m.serveDisco && (m.cerchio == nil || m.cerca))
                if come.disco(m.vista), come.corpo {
                    Button(m.soloCorpo ? "Voglio anche la velocità: indico il disco" : "Il disco non si vede: analizza solo il corpo") {
                        withAnimation(.snappy(duration: 0.24)) { m.soloCorpo.toggle() }; if m.serveDisco, m.cerchio == nil { Task { await m.proponi() } }
                    }.buttonStyle(StilePulsante(stile: "testo", piccolo: true))
                }
            }.padding(.horizontal, Misura.bordo).padding(.vertical, 10).background(.bar)
        }
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer(); Button("Fine") { scrive = false }
            }
        }
        .onChange(of: m.cerca) { if !m.cerca, m.cerchio != nil { withAnimation(.snappy(duration: 0.24)) { vicino = true } } }
        .onChange(of: m.vista) { if m.serveDisco, m.cerchio == nil { Task { await m.proponi() } } }
    }
    private var titolo: String {
        if !m.serveDisco { return "Prima di analizzare" }
        return m.cerchio == nil ? "Tocca il disco più vicino al telefono" : "Il cerchio deve toccare il bordo esterno del disco"
    }
    private var nota: String {
        let foto =
            m.scheda.campo == nil
            ? " Questa ripresa non viene dalla fotocamera dell'app: la misura può essere meno precisa, e un rallentato preso da Foto può avere i tempi cambiati."
            : ""
        return
            (m.serveDisco
            ? "I metri vengono dal diametro del disco. 45 cm è quello dei dischi grandi da 20 kg e dei bumper: se il tuo è più piccolo, sceglilo tu."
            : come.disco(m.vista) || come.profilo.attrezzo == .corpo
                ? "Senza un disco di misura nota non ci sono metri né velocità: conto le ripetizioni e guardo come ti muovi."
                : "Da davanti si vedono solo gli spostamenti di lato: per velocità e profondità serve una ripresa di lato.") + foto
    }
    private var aggiusta: some View {
        VStack(alignment: .leading, spacing: Misura.tra) {
            HStack(spacing: 8) {
                Button("Più piccolo", systemImage: "minus") { scala(0.985) }.buttonRepeatBehavior(.enabled)
                Button("Più grande", systemImage: "plus") { scala(1.015) }.buttonRepeatBehavior(.enabled)
                Button(vicino ? "Tutta l'immagine" : "Da vicino", systemImage: vicino ? "arrow.down.right.and.arrow.up.left" : "plus.magnifyingglass") {
                    withAnimation(.snappy(duration: 0.24)) { vicino.toggle() }
                }
            }.labelStyle(.iconOnly).buttonStyle(StilePulsante(stile: "secondario", piccolo: true))
            Text("Trascina il cerchio per spostarlo e il pallino per allargarlo. È sbagliato? Tocca il disco giusto.").font(.footnote)
                .foregroundStyle(Color.testo2)
        }
    }
    private var scelte: some View {
        VStack(spacing: 0) {
            if !m.daQui, come.viste.count > 1 {
                riga("Da dove è ripreso") {
                    Picker("Da dove è ripreso", selection: $m.vista) { ForEach(come.viste) { Text($0.nome).tag($0.id) } }.labelsHidden().tint(Color.testo2)
                }
                Divider()
            }
            if !come.varianti.isEmpty {
                riga("Variante") {
                    Picker("Variante", selection: $m.variante) {
                        Text("Non indicata").tag(String?.none); ForEach(come.varianti) { Text($0.nome).tag(Optional($0.id)) }
                    }.labelsHidden().tint(Color.testo2)
                }
                Divider()
            }
            if m.serveDisco {
                riga("Diametro del disco") {
                    Picker("Diametro del disco", selection: $m.diametro) { ForEach(Self.dischi, id: \.1) { Text($0.0).tag($0.1) } }.labelsHidden()
                        .tint(Color.testo2)
                }
                Divider()
            }
            riga("Carico") {
                TextField("facoltativo", text: $m.kg).keyboardType(.decimalPad).multilineTextAlignment(.trailing).focused($scrive).frame(maxWidth: 120)
                Text("kg").foregroundStyle(Color.testo2)
            }
        }.padding(.horizontal, Misura.bordo).background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
    }
    private func riga(_ nome: String, @ViewBuilder _ valore: () -> some View) -> some View {
        HStack {
            Text(nome); Spacer(minLength: 8); valore()
        }.frame(minHeight: 48)
    }
    private func daDove(_ durata: Double) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("Da dove comincio a guardare").font(.subheadline)
            Slider(value: $m.dal, in: 0...(durata - 1.5)) { muove in
                if !muove { let t = m.dal; m.cerchio = nil; Task { await m.mostra(da: t) } }
            }.tint(Color.testo).accessibilityValue("\(Int(m.dal.rounded())) secondi")
            Text("Spostalo solo se all'inizio il disco è coperto.").font(.footnote).foregroundStyle(Color.testo2)
        }.padding(Misura.bordo).background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
    }
    private func scala(_ k: Double) { m.cerchio?.raggio *= k }

    /// Il fotogramma con sopra il cerchio. «Da vicino» il disco riempie il riquadro: il bordo si appoggia molto meglio.
    private var quadro: some View {
        GeometryReader { g in
            let p = Posto(vista: m.dimensioni, spazio: g.size, fuoco: vicino && m.serveDisco ? parte?.cerchio ?? m.cerchio : nil)
            ZStack(alignment: .topLeading) {
                Color.black
                if let i = m.immagine {
                    Image(decorative: i, scale: 1).resizable().interpolation(.high).frame(width: m.dimensioni.width * p.k, height: m.dimensioni.height * p.k)
                        .offset(x: p.ox, y: p.oy)
                }
                if m.serveDisco, let c = m.cerchio {
                    Cerchiato(c: c, p: p)
                    // il pallino sul bordo, in basso a destra
                    Circle().fill(.white).frame(width: 18, height: 18).shadow(radius: 3).padding(13).contentShape(Circle()).position(p.bordo(c, .pi / 4))
                        .gesture(
                            DragGesture(minimumDistance: 1, coordinateSpace: .named("quadro")).onChanged { d in allarga(d, c, p) }.onEnded { _ in parte = nil })
                }
                if m.cerca {
                    ProgressView().tint(.white).padding(10).background(.ultraThinMaterial, in: Circle()).frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .contentShape(Rectangle()).coordinateSpace(.named("quadro"))
            .onTapGesture { q in tocca(q, p) }
            .gesture(
                DragGesture(minimumDistance: 6, coordinateSpace: .named("quadro")).onChanged { d in sposta(d, p) }.onEnded { _ in parte = nil },
                including: m.serveDisco ? .all : .subviews)
        }
        .frame(height: 380).clipShape(RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
        .accessibilityElement(children: .ignore).accessibilityLabel(
            !m.serveDisco ? "Fotogramma della ripresa" : m.cerchio == nil ? "Fotogramma della ripresa, nessun disco indicato" : "Disco indicato"
        )
        .accessibilityAdjustableAction { d in scala(d == .increment ? 1.015 : 0.985) }.accessibilityIdentifier("fotogramma")
    }
    private func tocca(_ q: CGPoint, _ p: Posto) {
        guard m.serveDisco else { return }; let o = p.originale(q);
        if o.x > 0, o.y > 0, o.x < Double(m.dimensioni.width), o.y < Double(m.dimensioni.height) { m.tocca(o.x, o.y) }
    }
    private func sposta(_ d: DragGesture.Value, _ p: Posto) {
        guard m.serveDisco else { return }
        if parte == nil, let c = m.cerchio {
            let o = p.originale(d.startLocation); if hypot(o.x - c.x, o.y - c.y) < c.raggio * 1.15 { parte = (c, false) }
        }
        guard let da = parte?.cerchio else { return }
        m.cerchio?.x = da.x + Double(d.translation.width) / p.k; m.cerchio?.y = da.y + Double(d.translation.height) / p.k
    }
    private func allarga(_ d: DragGesture.Value, _ c: Cerchio, _ p: Posto) {
        if parte == nil { parte = (c, true) }; guard let da = parte?.cerchio else { return }
        let a = p.originale(d.startLocation), b = p.originale(d.location);
        let prima: Double = hypot(a.x - da.x, a.y - da.y), ora: Double = hypot(b.x - da.x, b.y - da.y)
        m.cerchio?.raggio = max(8, da.raggio * ora / max(1, prima))
    }
    /// Dove cade nel riquadro un punto del fotogramma: tutto intero, o da vicino attorno al disco.
    private struct Posto {
        let k: Double, ox: Double, oy: Double
        init(vista v: CGSize, spazio s: CGSize, fuoco: Cerchio?) {
            let l = Double(s.width), h = Double(s.height), tutto = min(l / Double(v.width), h / Double(v.height))
            if let f = fuoco {
                k = max(tutto, min(l, h) * 0.32 / f.raggio); ox = l / 2 - f.x * k; oy = h / 2 - f.y * k
            } else {
                k = tutto; ox = (l - Double(v.width) * tutto) / 2; oy = (h - Double(v.height) * tutto) / 2
            }
        }
        func bordo(_ c: Cerchio, _ t: Double) -> CGPoint {
            let a = cos(t), b = sin(t); let x: Double = c.x + c.raggio * c.largo * a, y: Double = c.y + c.raggio * (b + c.piega * a);
            return CGPoint(x: ox + x * k, y: oy + y * k)
        }
        func originale(_ q: CGPoint) -> (x: Double, y: Double) { ((Double(q.x) - ox) / k, (Double(q.y) - oy) / k) }
    }
    private struct Cerchiato: View {
        let c: Cerchio, p: Posto
        var body: some View {
            let via = Path { v in v.addLines((0...72).map { p.bordo(c, Double($0) / 72 * 2 * .pi) }) }
            via.stroke(.black.opacity(0.5), lineWidth: 5); via.stroke(Color(esa: 0xC7F33C), lineWidth: 2.5)
        }
    }
}
