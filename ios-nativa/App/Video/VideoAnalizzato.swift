import Charts
import Nucleo
import SwiftUI

/// Una ripetizione nel tempo del filmato: da quando comincia a scendere a quando ha finito di salire.
struct TrattoVideo: Equatable, Identifiable {
    let dal: Double, inizio: Double, fine: Double
    var id: Double { inizio }
}

/// Una curva da guardare insieme al video: la velocità o un angolo.
struct CurvaVideo: Equatable, Identifiable {
    let id: String, nome: String, unita: String, spiega: String
    /// Quanto può sbagliare, nelle stesse unità; zero se lo dice già la qualità della misura.
    let margine: Double
    let punti: [Punto]
    struct Punto: Equatable, Identifiable { let t: Double, v: Double; var id: Double { t } }
    static func == (a: CurvaVideo, b: CurvaVideo) -> Bool { a.id == b.id && a.punti.count == b.punti.count && a.punti.last == b.punti.last }

    /// Il valore in un istante, tra i due punti vicini. Nullo dove la curva ha un buco: lì non si è visto niente.
    func valore(_ t: Double) -> Double? {
        var a = 0, b = punti.count - 1; guard b > 0, t >= punti[0].t, t <= punti[b].t else { return nil }
        while b - a > 1 { let m = (a + b) / 2; if punti[m].t <= t { a = m } else { b = m } }
        let d = punti[b].t - punti[a].t; guard d < 0.2 else { return nil }; return punti[a].v + (punti[b].v - punti[a].v) * (t - punti[a].t) / max(1e-6, d)
    }
    /// Spezzata dove manca: un tratto coperto non diventa una linea dritta.
    var tratti: [[Punto]] {
        var o: [[Punto]] = []; for p in punti { if let u = o.last?.last, p.t - u.t < 0.2 { o[o.count - 1].append(p) } else { o.append([p]) } }; return o
    }
}

/// La ripresa con sopra ciò che se n'è misurato, i comandi per guardarla piano e la curva che scorre insieme. Una ripetizione scelta qui restringe
/// tutto: video, disegno e grafico.
struct VideoAnalizzato: View {
    @ObservedObject var l: Lettore
    let dati: CurveRipresa, tratti: [TrattoVideo], curve: [CurvaVideo], arrotonda: Double, vista: CGSize
    /// Falso se si sono tenuti solo i risultati: resta il grafico.
    let video: Bool
    @Binding var scelta: Double?
    @AppStorage("video-corpo") private var corpo = true
    @AppStorage("video-angoli") private var angoli = true
    @AppStorage("video-percorso") private var percorso = true
    @State private var ritmo: Float = 1
    @State private var quale = ""
    private var haCorpo: Bool { dati.corpo.map { !$0.punti.isEmpty } ?? false }
    private var haPercorso: Bool { dati.percorso?.isEmpty == false }
    private var ora: CurvaVideo? { curve.first { $0.id == quale } ?? curve.first }
    private var tratto: TrattoVideo? { tratti.first { $0.inizio == scelta } }
    private static let ritmi: [(Float, String, String)] = [(1, "1×", "normale"), (0.5, "½×", "metà"), (0.25, "¼×", "un quarto"), (0.125, "⅛×", "un ottavo")]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if video {
                Schermo(lettore: l.lettore)
                    .overlay {
                        Sopra(
                            l: l, tempo: l.tempo, dati: dati, tratti: tratti, scelto: tratto, corpo: corpo, percorso: percorso,
                            angoli: angoli ? curve.map(\.id) : [], arrotonda: arrotonda)
                    }
                    .aspectRatio(vista.width / max(1, vista.height), contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: Misura.interno, style: .continuous))
                    .frame(maxWidth: .infinity, maxHeight: 440).accessibilityElement().accessibilityLabel(descrizione).accessibilityIdentifier("video")
                strati
                comandi
            }
            if tratti.count > 1 { ripetizioni }
            if let ora { grafico(ora) }
        }.carta(bordo: 12)
    }
    private var descrizione: String {
        "Ripresa" + (corpo && haCorpo ? " con lo scheletro" : "") + (percorso && haPercorso ? " con il percorso del bilanciere" : "")
    }

    // ---- che cosa disegnare sopra
    @ViewBuilder private var strati: some View {
        if haCorpo || haPercorso {
            ACapo(spazio: 8) {
                if haCorpo { Gettone(nome: "Corpo", acceso: corpo) { corpo.toggle() } }
                if haCorpo, curve.contains(where: { $0.id != "velocita" }) { Gettone(nome: "Angoli", acceso: angoli) { angoli.toggle() } }
                if haPercorso { Gettone(nome: "Bilanciere", acceso: percorso) { percorso.toggle() } }
            }
        }
    }
    private var comandi: some View {
        HStack(spacing: 8) {
            Button("Fotogramma prima", systemImage: "backward.frame.fill") { l.passo(-1) }.buttonRepeatBehavior(.enabled)
            Button(l.va ? "Ferma" : "Guarda", systemImage: l.va ? "pause.fill" : "play.fill") { l.va ? l.ferma() : l.parti(ritmo) }
            Button("Fotogramma dopo", systemImage: "forward.frame.fill") { l.passo(1) }.buttonRepeatBehavior(.enabled)
            Menu {
                Picker("Velocità del video", selection: $ritmo) { ForEach(Self.ritmi, id: \.0) { Text($0.1).tag($0.0) } }
            } label: {
                Text(Self.ritmi.first { $0.0 == ritmo }?.1 ?? "1×").monospacedDigit().foregroundStyle(Color.testo).font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: 44).background(Color.riempi, in: Capsule())
            }.buttonStyle(.plain).accessibilityLabel("Velocità del video").accessibilityValue(Self.ritmi.first { $0.0 == ritmo }?.2 ?? "")
        }
        .labelStyle(.iconOnly).buttonStyle(StilePulsante(stile: "secondario", piccolo: true))
        .onChange(of: ritmo) { if l.va { l.parti(ritmo) } }
    }
    private var ripetizioni: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                Gettone(nome: "Tutte", acceso: tratto == nil) { scegli(nil) }
                ForEach(Array(tratti.enumerated()), id: \.element.id) { i, t in
                    Gettone(nome: "\(i + 1)", acceso: t.inizio == scelta, voce: "Ripetizione \(i + 1)") { scegli(t) }
                }
            }
        }.scrollIndicators(.hidden).accessibilityLabel("Quale ripetizione")
    }
    private func scegli(_ t: TrattoVideo?) { withAnimation(.snappy(duration: 0.2)) { scelta = t?.inizio } }

    // ---- la curva
    private func grafico(_ c: CurvaVideo) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if curve.count > 1 {
                ScrollView(.horizontal) {
                    HStack(spacing: 8) { ForEach(curve) { x in Gettone(nome: x.nome, acceso: x.id == c.id) { quale = x.id } } }
                }.scrollIndicators(.hidden).accessibilityLabel("Quale curva")
            }
            HStack(alignment: .firstTextBaseline) {
                Text(c.id == "velocita" ? "Velocità in verticale" : c.nome).font(.subheadline.weight(.semibold)); Spacer(minLength: 8)
                if video { Adesso(l: l, tempo: l.tempo, curva: c, arrotonda: arrotonda) }
            }
            Grafico(curva: c, tratti: tratti, dominio: dominio(c), l: l, video: video).equatable().frame(height: 170)
            Text(c.spiega + (video ? " Tocca un punto per vederlo nel video." : "")).font(.footnote).foregroundStyle(Color.testo2)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
    private func dominio(_ c: CurvaVideo) -> ClosedRange<Double> {
        if let t = tratto { return (t.dal - 0.15)...(t.fine + 0.15) }; let a = c.punti.first?.t ?? 0; return a...max(a + 0.1, c.punti.last?.t ?? 1)
    }

    /// Il numero sotto la linea, mentre il video scorre.
    private struct Adesso: View {
        let l: Lettore, tempo: Double, curva: CurvaVideo, arrotonda: Double
        var body: some View {
            TimelineView(.periodic(from: .now, by: l.va ? 0.1 : 3600)) { _ in
                let v = curva.valore(l.va ? l.ora : tempo)
                Text(v.map { curva.id == "velocita" ? "\(Cifre.due($0)) m/s" : "circa \(Cifre.gradi($0, arrotonda))" } ?? "non si vede")
                    .font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(v == nil ? Color.testo2 : .testo)
            }
        }
    }
    /// Si ridisegna solo quando cambiano i dati: la linea che scorre sta in un livello a parte.
    private struct Grafico: View, Equatable {
        let curva: CurvaVideo, tratti: [TrattoVideo], dominio: ClosedRange<Double>, l: Lettore, video: Bool
        @Environment(\.dynamicTypeSize) private var testo
        nonisolated static func == (a: Grafico, b: Grafico) -> Bool {
            a.curva == b.curva && a.tratti == b.tratti && a.dominio == b.dominio && a.video == b.video
        }
        private struct Pezzo: Identifiable { let id: Int, punti: [CurvaVideo.Punto] }
        var body: some View {
            let pezzi = curva.tratti.enumerated().map { Pezzo(id: $0.offset, punti: $0.element.filter { dominio.contains($0.t) }) }.filter {
                $0.punti.count > 1
            }
            Chart {
                ForEach(tratti.filter { $0.fine >= dominio.lowerBound && $0.inizio <= dominio.upperBound }) { r in
                    RectangleMark(
                        xStart: .value("Da", max(r.inizio, dominio.lowerBound)), xEnd: .value("A", min(r.fine, dominio.upperBound))
                    ).foregroundStyle(Color.gym.opacity(0.14))
                }
                if curva.id == "velocita" { RuleMark(y: .value("Fermo", 0.0)).foregroundStyle(Color.separa) }
                ForEach(pezzi) { p in
                    ForEach(p.punti) { q in
                        LineMark(x: .value("Secondi", q.t), y: .value(curva.nome, q.v), series: .value("Tratto", p.id))
                    }.foregroundStyle(Color.anelloGym).lineStyle(StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
                }
            }
            .chartXScale(domain: dominio)
            .chartYScale(domain: .automatic(includesZero: curva.id == "velocita"))
            .chartXAxis {
                AxisMarks(values: .automatic(desiredCount: testo.isAccessibilitySize ? 3 : 5)) { x in
                    // troppo vicina al bordo l'etichetta si taglierebbe
                    if let t = x.as(Double.self), dominio.upperBound - t > (dominio.upperBound - dominio.lowerBound) * (testo.isAccessibilitySize ? 0.1 : 0.04)
                    {
                        AxisValueLabel { Cifra(x: x, dopo: " s") }
                    }
                }
            }
            .chartYAxis {
                AxisMarks(position: .trailing, values: .automatic(desiredCount: 4)) { x in
                    AxisGridLine().foregroundStyle(Color.separa.opacity(0.5)); AxisValueLabel { Cifra(x: x, dopo: curva.unita == "°" ? "°" : "") }
                }
            }
            .chartXSelection(value: Binding<Double?>(get: { nil }, set: { t in if let t, video { l.vai(t) } }))
            .chartOverlay { p in if video { Linea(l: l, p: p, dominio: dominio) } }
            .accessibilityLabel("\(curva.id == "velocita" ? "Velocità del bilanciere" : curva.nome) nel tempo")
        }
    }
    /// L'istante che si sta guardando.
    private struct Linea: View {
        @ObservedObject var l: Lettore
        let p: ChartProxy, dominio: ClosedRange<Double>
        var body: some View {
            GeometryReader { g in
                TimelineView(.animation(paused: !l.va)) { _ in
                    if let cornice = p.plotFrame, dominio.contains(l.ora), let x = p.position(forX: l.ora) {
                        let r = g[cornice]; Capsule().fill(Color.testo).frame(width: 2, height: r.height).offset(x: r.minX + CGFloat(x) - 1, y: r.minY)
                    }
                }
            }.allowsHitTesting(false).accessibilityHidden(true)
        }
    }
}

/// Una scelta leggera: accesa è neutra e invertita, come in tutta l'app.
struct Gettone: View {
    let nome: String, acceso: Bool
    var voce: String?
    let fai: () -> Void
    var body: some View {
        Button(action: fai) {
            Text(nome).font(.subheadline.weight(.semibold)).monospacedDigit().lineLimit(1).padding(.horizontal, 14).frame(minWidth: 44, minHeight: 36)
                .foregroundStyle(acceso ? Color.superficie : .testo).background(acceso ? Color.testo : .riempi, in: Capsule())
                .padding(.vertical, 4).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityLabel(voce ?? nome).accessibilityAddTraits(acceso ? .isSelected : [])
    }
}

/// Ciò che si disegna sopra il video. Segue l'istante esatto del fotogramma, anche al rallentatore.
private struct Sopra: View {
    let l: Lettore, tempo: Double, dati: CurveRipresa, tratti: [TrattoVideo], scelto: TrattoVideo?, corpo: Bool, percorso: Bool, angoli: [String],
        arrotonda: Double
    private static let lime = Color(esa: 0xC7F33C)
    var body: some View {
        TimelineView(.animation(paused: !l.va)) { _ in
            Canvas { c, s in
                let t = l.va ? l.ora : tempo; if percorso { strada(&c, s, t) }; if let d = dati.corpo { figura(&c, s, d, t) }
            }
        }.allowsHitTesting(false)
    }
    private func linea(_ c: inout GraphicsContext, _ p: Path, _ colore: Color, _ w: Double) {
        c.stroke(p, with: .color(.black.opacity(0.5)), style: StrokeStyle(lineWidth: w + 2.5, lineCap: .round, lineJoin: .round))
        c.stroke(p, with: .color(colore), style: StrokeStyle(lineWidth: w, lineCap: .round, lineJoin: .round))
    }
    private func pallino(_ c: inout GraphicsContext, _ p: CGPoint, _ r: Double) {
        c.fill(Path(ellipseIn: CGRect(x: p.x - r - 1.5, y: p.y - r - 1.5, width: 2 * r + 3, height: 2 * r + 3)), with: .color(.black.opacity(0.5)))
        c.fill(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r)), with: .color(.white))
    }
    /// Solo la ripetizione che si sta guardando, con la discesa prima: tutte insieme sarebbero un groviglio.
    private func strada(_ c: inout GraphicsContext, _ s: CGSize, _ t: Double) {
        guard let punti = dati.percorso, let r = scelto ?? tratti.last(where: { $0.dal - 0.15 <= t }) ?? tratti.first else { return }
        func via(_ a: Double, _ b: Double) -> Path {
            Path { p in p.addLines(punti.filter { $0.count >= 3 && Double($0[0]) >= a && Double($0[0]) <= b }.map { dove(Double($0[1]), Double($0[2]), s) }) }
        }
        if r.dal < r.inizio { linea(&c, via(r.dal, r.inizio), .white.opacity(0.8), 2.5) }; linea(&c, via(r.inizio, r.fine), Self.lime, 2.5)
        if let k = punti.min(by: { abs(Double($0[0]) - t) < abs(Double($1[0]) - t) }), k.count >= 3, abs(Double(k[0]) - t) < 0.3 {
            pallino(&c, dove(Double(k[1]), Double(k[2]), s), 5.5)
        }
    }
    private func dove(_ x: Double, _ y: Double, _ s: CGSize) -> CGPoint { CGPoint(x: x * s.width, y: y * s.height) }
    private func figura(_ c: inout GraphicsContext, _ s: CGSize, _ d: Disegno, _ t: Double) {
        func punto(_ n: String) -> CGPoint? { d.dove(n, t).map { dove($0.x, $0.y, s) } }
        if corpo {
            // di lato un arto per nome; da davanti destra e sinistra, unite da spalle e fianchi
            let doppia = d.punti.keys.contains { $0.hasSuffix("S") }; var segmenti = Disegno.segmenti
            if doppia { segmenti = segmenti.flatMap { q in ["S", "D"].map { (q.0 + $0, q.1 + $0) } } + [("spallaS", "spallaD"), ("ancaS", "ancaD")] }
            for (a, b) in segmenti {
                if let p = punto(a), let q = punto(b) {
                    linea(
                        &c,
                        Path { v in
                            v.move(to: p); v.addLine(to: q)
                        }, .white, 3)
                }
            }
            for n in Set(segmenti.flatMap { [$0.0, $0.1] }) { if let p = punto(n) { pallino(&c, p, 3.5) } }
        }
        for a in ["ginocchio", "anca", "gomito"] where angoli.contains(a) {
            if let p = punto(a), let g = d.angolo(a, t) { cartellino(&c, s, p, Cifre.gradi(g, arrotonda)) }
        }
        // il busto si legge dalla verticale: la si disegna
        if angoli.contains("tronco"), let g = d.angolo("tronco", t), let a = punto("anca"), let b = punto("spalla") {
            let alto = CGPoint(x: a.x, y: a.y - hypot(b.x - a.x, b.y - a.y))
            c.stroke(
                Path { v in
                    v.move(to: a); v.addLine(to: alto)
                }, with: .color(.white.opacity(0.8)), style: StrokeStyle(lineWidth: 1.5, dash: [4, 4]))
            cartellino(&c, s, CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2), Cifre.gradi(g, arrotonda))
        }
    }
    private func cartellino(_ c: inout GraphicsContext, _ s: CGSize, _ p: CGPoint, _ testo: String) {
        let t = c.resolve(Text(testo).font(.system(size: 13, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(.white)), m = t.measure(in: s)
        let l = m.width + 12, h = m.height + 4; let x = p.x + 12 + l < s.width ? p.x + 12 : p.x - 12 - l, y = min(max(0, p.y - h / 2), s.height - h)
        c.fill(Path(roundedRect: CGRect(x: x, y: y, width: l, height: h), cornerRadius: h / 2), with: .color(.black.opacity(0.6)))
        c.draw(t, at: CGPoint(x: x + l / 2, y: y + h / 2), anchor: .center)
    }
}
