import AVFoundation
import Nucleo
import SwiftUI

/// Che cosa fare adesso: una frase sola, il perché a un tocco e i comandi della serie. Il testo e i pesi arrivano dalle regole dell'app.
struct ConsiglioVelocita: View {
    let esito: Json
    /// Che cosa si è contato: apre la scheda quando non c'è un consiglio sul peso, perché senza bilanciere non c'è la velocità.
    var contate: String?
    let fai: (String, Json) -> Void
    @State private var perche = false
    private var c: Json { esito["consiglio"] }
    private var simbolo: String {
        switch c["tipo"].testo {
        case "aumenta": "arrow.up.circle.fill"
        case "riduci": "arrow.down.circle.fill"
        case "tieni": "equal.circle.fill"
        case "aspetta": "hourglass.circle.fill"
        case "niente": "info.circle.fill"
        default: "checkmark.circle.fill"
        }
    }
    var body: some View {
        let segna = esito["segna"].testo, applica = c["applica"].testo
        VStack(alignment: .leading, spacing: 12) {
            if c.esiste {
                HStack(alignment: .firstTextBaseline, spacing: 9) {
                    Image(systemName: simbolo).foregroundStyle(Color.gym).accessibilityHidden(true)
                    Text(c["titolo"].testo ?? "").foregroundStyle(Color.testo)
                }.font(.title2.bold()).accessibilityAddTraits(.isHeader).accessibilityIdentifier("consiglio")
                Text(c["testo"].testo ?? "").font(.body).foregroundStyle(Color.testo).fixedSize(horizontal: false, vertical: true)
                ForEach(c["altro"].testi, id: \.self) {
                    Text($0).font(.subheadline).foregroundStyle(Color.testo2).fixedSize(horizontal: false, vertical: true)
                }
            } else if let contate {
                Text(contate).font(.title2.bold()).foregroundStyle(Color.testo).accessibilityAddTraits(.isHeader)
            }
            if esito["sforzo"].esiste { sforzo(esito["sforzo"]) }
            if let segna { Button(segna, systemImage: "checkmark") { fai("segna", .nullo) }.buttonStyle(StilePulsante(stile: "principale")) }
            if let applica { Button(applica) { fai("applica", .nullo) }.buttonStyle(StilePulsante(stile: segna == nil ? "principale" : "secondario")) }
            if let r = c["recupero"].testo { Button(r, systemImage: "timer") { fai("recupero", .nullo) }.buttonStyle(StilePulsante(stile: "secondario")) }
            if c.esiste {
                HStack(spacing: 18) {
                    if !c["dati"].testi.isEmpty {
                        Button {
                            withAnimation(.snappy(duration: 0.2)) { perche.toggle() }
                        } label: {
                            HStack(spacing: 5) {
                                Text("Perché?"); Image(systemName: "chevron.down").font(.caption.weight(.semibold)).rotationEffect(.degrees(perche ? 180 : 0))
                            }
                        }.accessibilityValue(perche ? "aperto" : "chiuso")
                    }
                    if c["annulla"].acceso { Button("Torna al peso di prima") { fai("annulla", .nullo) } }
                }.buttonStyle(StilePulsante(stile: "testo", piccolo: true, largo: false))
                    // l'area da toccare resta di 44 punti, ma il testo sta in riga con il resto della card
                    .padding(.leading, -4).padding(.vertical, -8)
            }
            if perche {
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(c["dati"].testi, id: \.self) { d in
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Circle().fill(Color.testo3).frame(width: 5, height: 5).alignmentGuide(.firstTextBaseline) { $0[.bottom] + 3 }.accessibilityHidden(
                                true)
                            Text(d).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }.font(.subheadline).foregroundStyle(Color.testo2)
            }
        }.carta()
    }
    private func sforzo(_ s: Json) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            Text(s["titolo"].testo ?? "").font(.subheadline.weight(.semibold))
            HStack(spacing: 6) {
                ForEach(s["valori"].lista.compactMap(\.numero), id: \.self) { v in
                    let scelto = s["scelto"].numero == v
                    Button {
                        fai("sforzo", .numero(v))
                    } label: {
                        Text(Numeri.scrivi(v)).font(.body.weight(.semibold)).monospacedDigit().frame(maxWidth: .infinity, minHeight: 44)
                            .foregroundStyle(scelto ? Color.superficie : Color.testo).background(scelto ? Color.testo : Color.riempi, in: Capsule())
                            .contentShape(Capsule())
                    }.buttonStyle(.plain).accessibilityAddTraits(scelto ? .isSelected : [])
                }
            }
            if s["serve"].acceso, !s["scelto"].esiste {
                Text("Con la fatica il consiglio è più sicuro.").font(.footnote).foregroundStyle(Color.testo2)
            }
        }.accessibilityElement(children: .contain)
    }
}

/// Dove cade la velocità: la fascia media per lo scopo della serie, il proprio solito e la serie di adesso.
struct FasciaVelocita: View {
    let f: Json
    var body: some View {
        let da = f["da"].numero ?? 0, a = f["a"].numero ?? 1, v = f["valore"].numero ?? 0, solito = f["solito"].numero
        let punti = [da, a, v] + (solito.map { [$0] } ?? []); let basso = punti.min() ?? 0, alto = punti.max() ?? 1
        let bordo: Double = max(0.06, (alto - basso) * 0.15); let lo: Double = max(0, basso - bordo), hi: Double = alto + bordo
        VStack(alignment: .leading, spacing: 8) {
            GeometryReader { g in
                let l = Double(g.size.width); let x = { (q: Double) -> Double in (q - lo) / (hi - lo) * l }
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.riempi).frame(height: 10)
                    Capsule().fill(Color.anelloGym.opacity(0.45)).frame(width: max(10, x(a) - x(da)), height: 10).offset(x: x(da))
                    if let solito { Capsule().fill(Color.testo2).frame(width: 3, height: 22).offset(x: x(solito) - 1.5) }
                    Circle().fill(Color.testo).frame(width: 16, height: 16).overlay(Circle().stroke(Color.superficie, lineWidth: 3)).offset(x: x(v) - 8)
                }.frame(maxHeight: .infinity)
            }.frame(height: 24).accessibilityHidden(true)
            ACapo(spazio: 12) {
                segno(Circle().fill(Color.testo), "Tu adesso \(Cifre.due(v))")
                if let solito { segno(Capsule().fill(Color.testo2).frame(width: 3), "Il tuo solito \(Cifre.due(solito))") }
                segno(Capsule().fill(Color.anelloGym.opacity(0.45)), "Media per \(f["scopo"].testo ?? "lo scopo") \(Cifre.due(da))–\(Cifre.due(a))")
            }
        }.accessibilityElement(children: .combine)
    }
    private func segno(_ s: some View, _ t: String) -> some View {
        HStack(spacing: 6) {
            s.frame(width: 10, height: 10); Text(t).font(.footnote).foregroundStyle(Color.testo2)
        }
    }
}

/// Come si sono mossi il corpo e il bilanciere: ogni voce è regolare, da guardare (con che cosa provare) o solo un dato.
struct VociMovimento: View {
    let voci: [Json]
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(voci.enumerated()), id: \.offset) { i, v in
                if i > 0 { Divider() }
                HStack(alignment: .top, spacing: 12) {
                    Image(systemName: simbolo(v["stato"].testo)).foregroundStyle(colore(v["stato"].testo)).font(.body.weight(.semibold)).frame(width: 24)
                        .padding(.top, 1).accessibilityLabel(v["stato"].testo == "guarda" ? "Da guardare" : "")
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(alignment: .firstTextBaseline) {
                            Text(v["titolo"].testo ?? "").font(.body.weight(.semibold)); Spacer(minLength: 8)
                            Text(v["valore"].testo ?? "").font(.body.weight(.semibold)).monospacedDigit()
                        }
                        Text(v["testo"].testo ?? "").font(.subheadline).foregroundStyle(Color.testo2)
                        if let f = v["fare"].testo { Text(f).font(.subheadline) }
                    }.fixedSize(horizontal: false, vertical: true)
                }.padding(.vertical, 12).accessibilityElement(children: .combine)
            }
        }
    }
    private func simbolo(_ s: String?) -> String { s == "regolare" ? "checkmark.circle.fill" : s == "guarda" ? "exclamationmark.triangle.fill" : "info.circle" }
    private func colore(_ s: String?) -> Color { s == "regolare" ? .positivo : s == "guarda" ? .parziale : .testo2 }
}

/// Tutte le salite partono dallo stesso punto: si vede se la strada è dritta e se è sempre la stessa.
struct StradeBilanciere: View {
    let punti: [[Float]], ripetizioni: [Ripetizione], scelta: Double?
    static func ce(_ p: [[Float]]) -> Bool { (p.first?.count ?? 0) >= 6 }
    private struct Salita: Identifiable { let id: Double, x: [Double], y: [Double] }
    private var salite: [Salita] {
        ripetizioni.filter(\.certa).compactMap { r in
            let q = punti.filter { $0.count >= 6 && Double($0[0]) >= r.inizio && Double($0[0]) <= r.fine };
            guard let p = q.first, q.count > 3 else { return nil }
            return Salita(id: r.inizio, x: q.map { Double($0[4] - p[4]) }, y: q.map { Double($0[5] - p[5]) })
        }
    }
    var body: some View {
        let s = salite; let alto = s.flatMap(\.y).max() ?? 1, largo = max(0.03, s.flatMap(\.x).map { abs($0) }.max() ?? 0.03)
        let evidente = s.last { $0.id == scelta }?.id ?? s.last?.id
        VStack(alignment: .leading, spacing: 8) {
            Text("Le salite una sull'altra").font(.subheadline.weight(.semibold))
            Canvas { c, dim in
                let k = (Double(dim.height) - 24) / max(0.1, alto); let kx = min(3 * k, (Double(dim.width) / 2 - 14) / largo)
                let cx = Double(dim.width) / 2, giu = Double(dim.height) - 12
                func linea(_ p: Path, _ colore: Color, _ w: Double) {
                    c.stroke(p, with: .color(colore), style: StrokeStyle(lineWidth: w, lineCap: .round, lineJoin: .round))
                }
                // la verticale, e una tacca ogni 5 centimetri per lato
                let filo = Path { p in
                    p.move(to: CGPoint(x: cx, y: 4)); p.addLine(to: CGPoint(x: cx, y: giu + 8))
                }
                c.stroke(filo, with: .color(.testo3), style: StrokeStyle(lineWidth: 1, dash: [4, 4]))
                var t = 0.05
                while t * kx < cx - 4 {
                    for v in [-1.0, 1.0] {
                        linea(
                            Path { p in
                                p.move(to: CGPoint(x: cx + v * t * kx, y: giu + 2)); p.addLine(to: CGPoint(x: cx + v * t * kx, y: giu + 8))
                            }, .testo3, 1)
                    }
                    t += 0.05
                }
                func via(_ r: Salita) -> Path {
                    Path { p in p.addLines(zip(r.x, r.y).map { CGPoint(x: cx + $0 * kx, y: giu - $1 * k) }) }
                }
                for r in s where r.id != evidente { linea(via(r), .testo3, 2) }
                if let r = s.first(where: { $0.id == evidente }) { linea(via(r), .anelloGym, 3.5) }
            }.frame(height: 230).accessibilityElement().accessibilityLabel("Le strade del bilanciere in ogni salita, a confronto con la verticale")
            Text(
                "In colore \(evidente == scelta && scelta != nil ? "quella aperta qui sotto" : "l'ultima"). La linea tratteggiata è la verticale, le tacche in basso sono ogni 5 centimetri: lo spostamento di lato è ingrandito."
            ).font(.footnote).foregroundStyle(Color.testo2)
        }.carta()
    }
}

/// Il fotogramma da cui parte ogni salita: nello squat e nella panca è il punto più basso. La posizione del corpo la guarda l'utente.
struct PartenzeSalite: View {
    let url: URL, istanti: [Double], vai: (Double) -> Void
    @State private var quadri: [Double: CGImage] = [:]
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("La partenza di ogni salita").font(.subheadline.weight(.semibold))
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    ForEach(Array(istanti.enumerated()), id: \.element) { i, t in
                        Button {
                            vai(t)
                        } label: {
                            // il fotogramma riempie il riquadro e avanza ai lati: sta in un livello a parte, o si porterebbe fuori anche il numero
                            Color.superficie2.frame(width: 112, height: 168).overlay {
                                if let q = quadri[t] { Image(decorative: q, scale: 1).resizable().scaledToFill() }
                            }.clipShape(RoundedRectangle(cornerRadius: Misura.interno, style: .continuous)).overlay(alignment: .topLeading) {
                                Text("\(i + 1)").font(.footnote.weight(.bold)).foregroundStyle(.white).padding(.horizontal, 8).padding(.vertical, 3)
                                    .background(.black.opacity(0.55), in: Capsule()).padding(6)
                            }
                        }.buttonStyle(.plain).accessibilityLabel("Partenza della ripetizione \(i + 1), porta lì la ripresa")
                    }
                }
            }.scrollIndicators(.hidden)
            Text("Confronta la prima e l'ultima: profondità, schiena, ginocchia. Toccane una per vederla nella ripresa.").font(.footnote).foregroundStyle(
                Color.testo2)
        }.carta()
            .task(id: istanti.count) {
                let g = AVAssetImageGenerator(asset: AVURLAsset(url: url)); g.appliesPreferredTrackTransform = true;
                g.maximumSize = CGSize(width: 520, height: 520)
                g.requestedTimeToleranceBefore = CMTime(value: 1, timescale: 60); g.requestedTimeToleranceAfter = CMTime(value: 1, timescale: 60)
                for t in istanti.prefix(20) where quadri[t] == nil {
                    if Task.isCancelled { return }
                    if let i = try? await g.image(at: CMTime(seconds: t, preferredTimescale: 600)).image { quadri[t] = i }
                }
            }
    }
}

/// Quanto ci si può fidare di ogni gruppo di misure. Forma, colore e parola dicono la stessa cosa.
struct Affidabilita: View {
    let gruppi: [Json]
    var body: some View {
        ForEach(Array(gruppi.enumerated()), id: \.offset) { _, g in
            let s = g["stato"].testo
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: Self.simbolo(s)).foregroundStyle(Self.colore(s)).font(.body.weight(.semibold)).frame(width: 24).padding(.top, 1)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(g["titolo"].testo ?? "").font(.body.weight(.semibold)); Spacer(minLength: 8)
                        Text(g["dice"].testo ?? "").font(.subheadline.weight(.semibold)).foregroundStyle(Self.colore(s))
                    }
                    if let p = g["perche"].testo { Text(p).font(.subheadline).foregroundStyle(Color.testo2) }
                    if let m = g["migliora"].testo { Text(m).font(.subheadline) }
                }.fixedSize(horizontal: false, vertical: true)
            }.accessibilityElement(children: .combine)
        }
    }
    static func simbolo(_ s: String?) -> String { s == "misurata" ? "checkmark.circle.fill" : s == "stimata" ? "circle.lefthalf.filled" : "minus.circle" }
    static func colore(_ s: String?) -> Color { s == "misurata" ? .positivo : s == "stimata" ? .parziale : .testo2 }
}
