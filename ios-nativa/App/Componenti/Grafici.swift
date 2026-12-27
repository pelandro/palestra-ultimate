import Charts
import SwiftUI
import Nucleo

/// I grafici, con Swift Charts. I dati e le frasi arrivano pronti dal motore; toccando si legge il valore di un punto.
struct Grafico: View {
    let b: Json
    @State private var scelto: Int?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            sommario
            Group {
                switch b["genere"].testo {
                case "linea": linea.frame(height: 180)
                case "barre": barre.frame(height: 180)
                case "striscia": striscia
                case "orizzontali": orizzontali
                case "insieme": Insieme(b: b)
                default: EmptyView()
                }
            }
            if !b["legenda"].lista.isEmpty { HStack(spacing: 16) { ForEach(b["legenda"].voci) { l in HStack(spacing: 6) { Group { if l.j["tinta"] == "previste" { Circle().strokeBorder(Color.anelloGym.opacity(0.7), style: StrokeStyle(lineWidth: 1.2, dash: [2, 2])) } else { Circle().fill(colore(l.j["tinta"].testo)) } }.frame(width: 9, height: 9); Text(l.j["nome"].testo ?? "") } } }.font(.footnote).foregroundStyle(Color.testo2) }
        }
        .accessibilityElement(children: .contain).accessibilityLabel(b["nome"].testo ?? "Grafico")
        .sensoryFeedback(.selection, trigger: scelto)
    }
    private func colore(_ n: String?) -> Color { n == "gym" || n == "g-palestra" ? .anelloGym : Color.tinta(n) ?? .anelloGym }
    private var punti: [Json] { b["punti"].lista }
    private func num(_ v: Double) -> String { let d = b["dec"].intero ?? 1; let k = pow(10, Double(d)); return Numeri.scrivi((v * k).rounded() / k) }

    // in alto: il punto toccato, altrimenti il riassunto
    @ViewBuilder private var sommario: some View {
        if let i = scelto, punti.indices.contains(i) {
            let p = punti[i]
            VStack(alignment: .leading, spacing: 1) {
                Text([p["etichetta"].testo, p["sotto"].testo].compactMap { $0 }.last ?? "").font(.footnote).foregroundStyle(Color.testo2)
                Text(p["dettaglio"].testo ?? p["y"].numero.map { "\(num($0)) \(b["unita"].testo ?? "")" } ?? "").font(.system(.title3, design: .rounded).weight(.bold)).lineLimit(2).minimumScaleFactor(0.7)
            }
            .frame(minHeight: 50, alignment: .topLeading)
        } else if b["sommario"].esiste {
            let s = b["sommario"]
            VStack(alignment: .leading, spacing: 1) {
                Text(s["nome"].testo ?? "").font(.footnote).foregroundStyle(Color.testo2)
                HStack(alignment: .firstTextBaseline, spacing: 4) { Text(s["valore"].testo ?? "").font(.system(.title2, design: .rounded).weight(.bold)).monospacedDigit(); if let u = s["unita"].testo { Text(u).font(.footnote).foregroundStyle(Color.testo2) }; if let t = s["sotto"].testo { Text(t).font(.footnote).foregroundStyle(Color.testo2).padding(.leading, 4) } }
            }
            .frame(minHeight: 50, alignment: .topLeading).accessibilityElement(children: .combine)
        }
    }

    // ---- una misura nel tempo: la distanza tra i punti è quella vera tra i giorni
    private var linea: some View {
        let v: [(i: Int, d: Date, y: Double)] = punti.enumerated().compactMap { i, p in guard let d = p["data"].testo.flatMap(Quando.giorni.date), let y = p["y"].numero else { return nil }; return (i, d, y) }
        let c = colore(b["tinta"].testo); let r = b["riferimento"]
        let ys = v.map(\.y) + [r["da"].numero, r["a"].numero].compactMap { $0 }; let a = ys.min() ?? 0, z = ys.max() ?? 1; let m = max((z - a) * 0.15, z == a ? max(abs(z) * 0.05, 1) : 0)
        return Chart {
            if let da = r["da"].numero, let al = r["a"].numero, let p = v.first?.d, let u = v.last?.d { RectangleMark(xStart: .value("", p), xEnd: .value("", u), yStart: .value("", da), yEnd: .value("", al)).foregroundStyle(Color.riempi) }
            if let media = r["media"].numero { RuleMark(y: .value("Media", media)).foregroundStyle(Color.testo2).lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4])) }
            ForEach(v, id: \.i) { p in LineMark(x: .value("Giorno", p.d), y: .value("Valore", p.y)).interpolationMethod(.monotone).foregroundStyle(c).lineStyle(StrokeStyle(lineWidth: 2.5, lineCap: .round)) }
            if v.count <= 24 { ForEach(v, id: \.i) { p in PointMark(x: .value("Giorno", p.d), y: .value("Valore", p.y)).foregroundStyle(c).symbolSize(p.i == scelto ? 110 : 34).accessibilityLabel(punti[p.i]["etichetta"].testo ?? "").accessibilityValue("\(num(p.y)) \(b["unita"].testo ?? "")") } }
            if let i = scelto, let p = v.first(where: { $0.i == i }) { RuleMark(x: .value("", p.d)).foregroundStyle(Color.testo3) }
        }
        .chartYScale(domain: (a - m)...(z + m))
        .chartXSelection(value: Binding(get: { nil as Date? }, set: { d in if let d { scelto = v.min { abs($0.d.timeIntervalSince(d)) < abs($1.d.timeIntervalSince(d)) }?.i } }))
        .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { AxisValueLabel(format: .dateTime.day().month(.abbreviated).locale(Locale(identifier: "it"))) } }
        .chartYAxis { AxisMarks(position: .trailing, values: .automatic(desiredCount: 3)) { AxisGridLine().foregroundStyle(Color.separa.opacity(0.5)); AxisValueLabel() } }
    }

    // ---- barre per periodo: palestra sotto, fuori palestra sopra
    private var barre: some View {
        let v = Array(punti.enumerated()); let tot = v.map { ($1["palestra"].numero ?? 0) + ($1["fuori"].numero ?? 0) + ($1["y"].numero ?? 0) }; let media = tot.isEmpty ? 0 : tot.reduce(0, +) / Double(tot.count)
        let passo = max(1, Int((Double(v.count) / 6).rounded(.up)))
        return Chart {
            ForEach(v, id: \.offset) { i, p in
                let sotto = p["palestra"].numero ?? p["y"].numero ?? 0
                if sotto > 0 { RectangleMark(xStart: .value("Periodo", Double(i) - 0.32), xEnd: .value("Periodo", Double(i) + 0.32), yStart: .value("Palestra", 0), yEnd: .value("Palestra", sotto)).foregroundStyle(Color.anelloGym.opacity(scelto == nil || scelto == i ? 1 : 0.4)).cornerRadius(4) }
                // le sedute previste e non svolte: un contorno sopra quelle fatte
                if let prev = p["previste"].numero, prev > sotto { RectangleMark(xStart: .value("Periodo", Double(i) - 0.38), xEnd: .value("Periodo", Double(i) + 0.38), yStart: .value("Previste", 0), yEnd: .value("Previste", prev)).foregroundStyle(Color.anelloGym.opacity(0.18)).cornerRadius(5) }
                if let y = p["fuori"].numero, y > 0 { RectangleMark(xStart: .value("Periodo", Double(i) - 0.32), xEnd: .value("Periodo", Double(i) + 0.32), yStart: .value("Fuori palestra", sotto), yEnd: .value("Fuori palestra", sotto + y)).foregroundStyle(Color.tinta("ultimate")!.opacity(scelto == nil || scelto == i ? 1 : 0.4)).cornerRadius(4) }
            }
            if let n = b["mediaNome"].testo, media > 0 { RuleMark(y: .value("Media", media)).foregroundStyle(Color.testo2).lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4])).annotation(position: .top, alignment: .leading) { Text(n).font(.caption2).foregroundStyle(Color.testo2) } }
        }
        .chartXScale(domain: -0.6...(Double(max(v.count, 1)) - 0.4))
        .chartXSelection(value: Binding(get: { nil as Double? }, set: { x in if let x { let i = Int(x.rounded()); if punti.indices.contains(i) { scelto = i } } }))
        .chartXAxis { AxisMarks(values: Array(stride(from: 0, to: v.count, by: passo))) { a in AxisValueLabel { if let i = a.as(Int.self), punti.indices.contains(i) { Text(punti[i]["etichetta"].testo ?? "") } } } }
        .chartYAxis { AxisMarks(position: .trailing, values: .automatic(desiredCount: 3)) { AxisGridLine().foregroundStyle(Color.separa.opacity(0.5)); AxisValueLabel() } }
    }

    // ---- un pallino per allenamento: per i giorni è più onesto di una barra alta 1
    private var striscia: some View {
        let v = Array(punti.enumerated())
        return HStack(alignment: .bottom, spacing: v.count > 14 ? 2 : 6) {
            ForEach(v, id: \.offset) { i, p in
                let g = p["palestra"].intero ?? 0, f = p["fuori"].intero ?? 0; let mancate = max(0, (p["previste"].intero ?? 0) - g)
                VStack(spacing: 3) {
                    ForEach(0..<min(mancate, 2), id: \.self) { _ in Circle().strokeBorder(Color.anelloGym.opacity(0.6), style: StrokeStyle(lineWidth: 1.2, dash: [2, 2])).aspectRatio(1, contentMode: .fit) }
                    ForEach(0..<min(f, 4), id: \.self) { _ in Circle().fill(Color.tinta("ultimate")!).aspectRatio(1, contentMode: .fit) }
                    ForEach(0..<min(g, 4), id: \.self) { _ in Circle().fill(Color.anelloGym).aspectRatio(1, contentMode: .fit) }
                    if g + f + mancate == 0 { Capsule().fill(Color.riempi).frame(height: 3) }
                    Text(v.count <= 8 || i % 7 == v.count % 7 - 1 || i == v.count - 1 ? p["etichetta"].testo ?? "" : " ").font(.caption2).foregroundStyle(scelto == i ? Color.testo : .testo2).fixedSize().frame(maxWidth: .infinity).lineLimit(1)
                }
                .frame(maxWidth: 26, minHeight: 64, alignment: .bottom).frame(maxWidth: .infinity).contentShape(Rectangle()).onTapGesture { scelto = scelto == i ? nil : i }
                .accessibilityElement(children: .ignore).accessibilityLabel("\(p["sotto"].testo ?? p["etichetta"].testo ?? ""): \(p["dettaglio"].testo ?? "")")
            }
        }
    }

    private var orizzontali: some View {
        let v = b["righe2"].voci; let m = max(v.map { max($0.j["valore"].numero ?? 0, $0.j["previsto"].numero ?? 0) }.max() ?? 1, 0.1)
        return VStack(spacing: 12) {
            ForEach(v) { r in
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline) { Text(r.j["nome"].testo ?? "").font(.subheadline); if let s = r.j["sotto"].testo { Text(s).font(.footnote).foregroundStyle(Color.testo2) }; Spacer(); Text(r.j["testo"].testo ?? num(r.j["valore"].numero ?? 0)).font(.system(.subheadline, design: .rounded).weight(.semibold)).monospacedDigit() }
                    GeometryReader { g in ZStack(alignment: .leading) { Capsule().fill(Color.riempi); Capsule().fill(Color.anelloGym).frame(width: max(4, g.size.width * CGFloat((r.j["valore"].numero ?? 0) / m))); if let p = r.j["previsto"].numero { Rectangle().fill(Color.testo).frame(width: 2).offset(x: g.size.width * CGFloat(p / m) - 1) } } }.frame(height: 8)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

/// «Tutto insieme»: gli stessi giorni uno sotto l'altro. Allinea e basta: non calcola relazioni tra le misure.
private struct Insieme: View {
    let b: Json
    @State private var giorno: Int?
    var body: some View {
        let giorni = b["giorni"].testi
        VStack(alignment: .leading, spacing: 14) {
            Text(giorno.flatMap { giorni.indices.contains($0) ? Quando.giorni.date(from: giorni[$0]) : nil }.map { $0.formatted(.dateTime.weekday(.wide).day().month(.wide).locale(Locale(identifier: "it"))) } ?? "Tocca un giorno per leggere i valori").font(.footnote).foregroundStyle(Color.testo2)
            ForEach(b["serie"].voci) { s in
                let v = s.j["valori"].lista
                VStack(alignment: .leading, spacing: 4) {
                    HStack { Text(s.j["nome"].testo ?? "").font(.footnote.weight(.semibold)); Spacer(); if let g = giorno, v.indices.contains(g) { Text(valore(v[g], s.j)).font(.system(.footnote, design: .rounded).weight(.semibold)).monospacedDigit() } }
                    GeometryReader { g in disegno(v, barre: s.j["genere"] == "barre", g.size) }.frame(height: 44)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .contentShape(Rectangle())
        .overlay { GeometryReader { g in Color.clear.contentShape(Rectangle()).gesture(SpatialTapGesture().onEnded { let i = Int($0.location.x / g.size.width * CGFloat(max(giorni.count, 1))); giorno = min(max(i, 0), giorni.count - 1) }) } }
    }
    private func valore(_ v: Json, _ s: Json) -> String {
        guard let n = v["totale"].numero ?? v["y"].numero else { return "nessun dato" }
        let k = pow(10, Double(s["dec"].intero ?? 0)); return "\(Numeri.scrivi((n * k).rounded() / k)) \(s["unita"].testo ?? "")\((v["stimato"].numero ?? 0) > 0 ? " · stima" : "")"
    }
    private func disegno(_ v: [Json], barre: Bool, _ s: CGSize) -> some View {
        Canvas { g, _ in
            let n = CGFloat(max(v.count, 1)); let w = s.width / n; let y = v.map { barre ? $0["totale"].numero : $0["y"].numero }; let pieni = y.compactMap { $0 }
            guard let alto = pieni.max(), let basso = pieni.min() else { return }
            if let i = giorno { g.fill(Path(CGRect(x: CGFloat(i) * w, y: 0, width: w, height: s.height)), with: .color(.riempi)) }
            if barre {
                for (i, p) in v.enumerated() where (p["totale"].numero ?? 0) > 0 {
                    var base = s.height
                    for (k, c) in [("palestra", Color.anelloGym), ("fuori", Color.tinta("ultimate")!), ("stimato", Color.tinta("ultimate")!.opacity(0.45))] { let h = CGFloat((p[k].numero ?? 0) / max(alto, 1)) * s.height; g.fill(Path(CGRect(x: CGFloat(i) * w + w * 0.18, y: base - h, width: w * 0.64, height: h)), with: .color(c)); base -= h }
                }
            } else {
                var p = Path(); var su = false; let d = alto - basso
                for (i, x) in y.enumerated() { guard let x else { su = false; continue }; let q = CGPoint(x: (CGFloat(i) + 0.5) * w, y: d == 0 ? s.height / 2 : 4 + (s.height - 8) * CGFloat(1 - (x - basso) / d)); su ? p.addLine(to: q) : p.move(to: q); if !su { g.fill(Path(ellipseIn: CGRect(x: q.x - 1.5, y: q.y - 1.5, width: 3, height: 3)), with: .color(.tinta("cuore")!)) }; su = true }
                g.stroke(p, with: .color(.tinta("cuore")!), style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
            }
        }
    }
}
