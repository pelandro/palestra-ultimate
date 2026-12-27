import SwiftUI
import Nucleo

/// Una pila di blocchi. Il vocabolario è in motore/blocchi.js: ogni nome ha qui il suo componente.
/// Più righe che si aprono, una dopo l'altra, stanno in una card sola con i divisori, come un elenco.
struct Blocchi: View {
    let blocchi: Json
    var spazio: CGFloat = Misura.tra
    var body: some View {
        VStack(alignment: .leading, spacing: spazio) {
            ForEach(gruppi) { g in if g.voci[0].j["tipo"] == "apribile" { Apribili(voci: g.voci) } else { Blocco(b: g.voci[0].j) } }
        }
    }
    private struct Gruppo: Identifiable { let id: String; var voci: [Voce] }
    private var gruppi: [Gruppo] {
        var out: [Gruppo] = []
        for v in blocchi.voci {
            if v.j["tipo"] == "apribile", out.last?.voci.first?.j["tipo"] == "apribile" {
                out[out.count - 1].voci.append(v)
            } else {
                out.append(Gruppo(id: v.id, voci: [v]))
            }
        }
        return out
    }
}

struct Blocco: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    @Environment(\.inCarta) private var inCarta

    static let nomi: Set<String> = [
        "testo", "avviso", "sezione", "lista", "scheda", "testata", "misure", "bottone", "bottoni", "segmenti", "chips", "giorni", "apribile", "vuoto", "punti",
        "nota", "muscoli", "legenda", "cerca", "riquadri", "progresso", "tabella", "controllo", "conto", "grafico", "sforzo", "scala", "persona", "titolo",
        "passo", "inCorso", "principale", "suggerimento", "settimana", "mese", "scorciatoie"
    ]

    var body: some View {
        switch b["tipo"].testo {
        case "testo": testo
        case "avviso": Avvertenza(b: b)
        case "sezione": sezione
        case "lista": lista
        case "scheda": VStack(alignment: .leading, spacing: 12) { Blocchi(blocchi: b["blocchi"]) }.environment(\.inCarta, true).carta(b["evidenza"].acceso)
        case "testata": Testata(b: b)
        case "misure": inScheda { Misure(voci: b["voci"].voci, figura: b["figura"], serie: b["serie"].voci) }
        case "bottone": Bottone(b: b)
        case "bottoni": Bottoni(voci: b["bottoni"].voci)
        case "segmenti": Segmenti(b: b)
        case "chips": Chips(b: b)
        case "giorni": Giorni(b: b)
        case "apribile": Apribili(voci: [Voce(id: "0", i: 0, j: b)])
        case "vuoto": Vuoto(b: b)
        case "punti": punti
        case "nota": Nota(b: b)
        case "muscoli": FiguraMuscoli(b: b)
        case "legenda": Legenda(b: b)
        case "cerca": Cerca(b: b)
        case "riquadri": LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 12)], spacing: 12) { ForEach(b["riquadri"].voci) { Riquadro(b: $0.j) } }
        case "progresso": Progresso(b: b)
        case "tabella": Tabella(b: b)
        case "controllo": Controllo(b: b)
        case "conto":
            Conto(inizio: b["inizio"].data ?? .now, fine: b["fine"].data ?? .now, nome: b["nome"].testo ?? "").frame(maxWidth: 260).frame(maxWidth: .infinity)
        case "grafico": Grafico(b: b)
        case "sforzo": Sforzo(b: b)
        case "scala": Scala(b: b)
        case "persona": Persona(b: b)
        case "titolo":
            HStack(alignment: .firstTextBaseline) {
                Text(b["titolo"].testo ?? "").font(.title3.weight(.bold)).accessibilityAddTraits(.isHeader); Spacer()
                if let t = b["testo"].testo { Text(t).font(.footnote).foregroundStyle(Color.testo2) }
            }.padding(.top, 8)
        case "passo": Passo(b: b)
        case "inCorso": InCorso(b: b)
        case "principale": Principale(b: b)
        case "suggerimento": Suggerimento(b: b)
        case "settimana": Settimana(b: b)
        case "mese": Mese(b: b)
        case "scorciatoie": ComandiAffiancati(voci: b["voci"].voci)
        default: EmptyView()
        }
    }

    /// Numeri e grafici stanno sempre su una superficie: se il blocco non è già in una card, la mette qui.
    @ViewBuilder private func inScheda(@ViewBuilder _ v: () -> some View) -> some View { if inCarta { v() } else { v().carta() } }
    @ViewBuilder private var testo: some View {
        let t = b["testo"].testo ?? ""
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Group {
                switch b["stile"].testo {
                case "secondario": Text(t).font(.subheadline).foregroundStyle(Color.testo2)
                case "corpo": Text(t).font(.body)
                case "forte": Text(t).font(.body.weight(.semibold))
                case "titoletto": Text(t).font(.headline).accessibilityAddTraits(.isHeader)
                case "codice":
                    Text(t).font(.caption.monospaced()).textSelection(.enabled).padding(12).frame(maxWidth: .infinity, alignment: .leading).background(
                        Color.superficie2, in: RoundedRectangle(cornerRadius: 10))
                default: Text(t).font(.footnote).foregroundStyle(Color.testo2)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            Info(titolo: b["titolo"].testo ?? t, testi: b["info"].testi)
        }
    }
    private var sezione: some View {
        VStack(alignment: .leading, spacing: 8) {
            if b["titolo"].esiste || b["comando"].esiste {
                HStack(spacing: 4) {
                    Text(b["titolo"].testo ?? "").font(.title3.weight(.bold)).accessibilityAddTraits(.isHeader)
                    Info(titolo: b["titolo"].testo ?? "", testi: b["info"].testi)
                    Spacer(minLength: 8)
                    if b["comando"].esiste {
                        Button(b["comando"]["etichetta"].testo ?? "") { tocca(b["comando"]["azione"]) }.font(.subheadline.weight(.semibold)).foregroundStyle(
                            Color.testo
                        ).frame(minHeight: 44).accessibilityLabel(b["comando"]["nome"].testo ?? b["comando"]["etichetta"].testo ?? "")
                    }
                }
                .frame(minHeight: 32)
            }
            Blocchi(blocchi: b["blocchi"])
        }
        .padding(.top, b["titolo"].esiste ? Misura.sezione : 0)
    }
    // dentro una card l'elenco è già su una superficie: niente seconda superficie, le righe arrivano ai bordi
    @ViewBuilder private var lista: some View {
        if inCarta { Lista(b: b).padding(.horizontal, -16) } else { Lista(b: b) }
    }
    private var punti: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(b["voci2"].testi.enumerated()), id: \.offset) { i, t in
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    if b["numerati"].acceso {
                        Text("\(i + 1).").font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Color.testo2)
                    } else {
                        Circle().fill(Color.testo3).frame(width: 5, height: 5).alignmentGuide(.firstTextBaseline) { $0[.bottom] + 3 }
                    }
                    Text(t).font(.body).fixedSize(horizontal: false, vertical: true)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

extension EnvironmentValues { @Entry var inCarta = false }

struct Testata: View {
    let b: Json
    var body: some View {
        HStack(spacing: 8) {
            HStack(spacing: 7) {
                if let i = b["icona"].testo { Icona(nome: i) }; Text(b["titolo"].testo ?? "")
            }.font(.subheadline.weight(.semibold)).foregroundStyle(Color.tinta(b["tinta"].testo) ?? .testo).accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isHeader)
            Info(titolo: b["titolo"].testo ?? "", testi: b["info"].testi)
            Spacer(minLength: 4)
            if let q = b["quando"].testo { Text(q).font(.footnote).foregroundStyle(Color.testo2).multilineTextAlignment(.trailing) }
        }
    }
}

struct Avvertenza: View {
    let b: Json
    @Environment(\.inCarta) private var inCarta
    var body: some View {
        let c = Color.tinta(b["tono"].testo) ?? Color.tinta("info")!
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Icona(nome: b["icona"].testo).font(.body.weight(.semibold)).foregroundStyle(c)
                VStack(alignment: .leading, spacing: 3) {
                    if let t = b["titolo"].testo { Text(t).font(.body.weight(.semibold)) }
                    Text(b["testo"].testo ?? "").font(.subheadline)
                }
                .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                Info(titolo: b["titolo"].testo ?? "Perché", testi: b["info"].testi)
            }
            .accessibilityElement(children: .combine)
            if b["blocchi"].esiste { Blocchi(blocchi: b["blocchi"]) }
        }
        .padding(14).background(c.opacity(0.12), in: RoundedRectangle(cornerRadius: inCarta ? Misura.interno : Misura.carta, style: .continuous))
    }
}

/// Numeri con il loro nome, allineati in colonne. Con la figura dei muscoli i numeri stanno a sinistra e la figura a destra.
struct Misure: View {
    let voci: [Voce]
    var figura: Json = .nullo
    var serie: [Voce] = []
    @Environment(\.dynamicTypeSize) private var testo
    var body: some View {
        if !serie.isEmpty {
            VStack(alignment: .leading, spacing: 16) {
                griglia(testo.isAccessibilitySize || voci.count != 4 ? 2 : 4)
                if figura.esiste, !testo.isAccessibilitySize {
                    HStack(alignment: .center, spacing: 16) {
                        FiguraMuscoli(b: ["gradini": figura, "piccola": true]); perMuscolo
                    }
                } else {
                    perMuscolo
                }
            }
        } else if figura.esiste, !testo.isAccessibilitySize {
            HStack(alignment: .center, spacing: 12) {
                griglia(2); FiguraMuscoli(b: ["gradini": figura, "piccola": true])
            }
        } else {
            griglia(testo.isAccessibilitySize ? 2 : voci.count == 4 ? 2 : min(max(voci.count, 1), 3))
        }
    }
    /// Accanto alla figura, quante serie per muscolo: la figura dice dove, i numeri quanto.
    private var perMuscolo: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Serie per muscolo").font(.footnote.weight(.semibold)).foregroundStyle(Color.testo2)
            ForEach(serie) { s in
                HStack(alignment: .firstTextBaseline) {
                    Text(s.j["nome"].testo ?? "").font(.subheadline); Spacer(minLength: 8)
                    Text(s.j["valore"].testo ?? "").font(.system(.subheadline, design: .rounded).weight(.semibold)).monospacedDigit()
                }.accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    private func griglia(_ n: Int) -> some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .topLeading), count: n), alignment: .leading, spacing: 14) {
            ForEach(voci) { v in
                VStack(alignment: .leading, spacing: 1) {
                    HStack(alignment: .firstTextBaseline, spacing: 3) {
                        Text(v.j["valore"].testo ?? "—").font(.system(.title2, design: .rounded).weight(.bold)).monospacedDigit().foregroundStyle(
                            v.j["valore"].esiste ? Color.tinta(v.j["tinta"].testo) ?? .testo : .testo3)
                        if let u = v.j["unita"].testo, v.j["valore"].esiste { Text(u).font(.footnote.weight(.medium)).foregroundStyle(Color.testo2) }
                    }
                    .lineLimit(1).minimumScaleFactor(0.7)
                    Text(v.j["nome"].testo ?? "").font(.footnote).foregroundStyle(Color.testo2)
                }
                .accessibilityElement(children: .ignore).accessibilityLabel(
                    "\(v.j["nome"].testo ?? ""): \(v.j["valore"].testo ?? "nessun dato") \(v.j["unita"].testo ?? "")")
            }
        }
    }
}

struct Riquadro: View {
    let b: Json
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Testata(b: b)
            Text(b["valore"].testo ?? "—").font(.system(.title2, design: .rounded).weight(.bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
            if let s = b["sotto"].testo { Text(s).font(.footnote).foregroundStyle(Color.testo2) }
        }
        .frame(maxHeight: .infinity, alignment: .top).carta().accessibilityElement(children: .combine)
    }
}

// MARK: - Scelte

struct Segmenti: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    @Environment(\.dynamicTypeSize) private var testo
    var body: some View {
        let o = b["opzioni"].lista
        let scelta = Binding(get: { o.firstIndex { $0["scelta"].acceso } ?? -1 }, set: { if $0 >= 0 { tocca(b["azione"], .numero(Double($0))) } })
        let lungo = o.map { $0["etichetta"].testo?.count ?? 0 }.reduce(0, +)
        // con testo grande o etichette lunghe i segmenti di sistema taglierebbero le parole: si va a capo
        if testo.isAccessibilitySize || lungo > 42 {
            Chips(b: b)
        } else {
            Picker(b["nome"].testo ?? "", selection: scelta) { ForEach(o.indices, id: \.self) { Text(o[$0]["etichetta"].testo ?? "").tag($0) } }.pickerStyle(
                .segmented
            ).controlSize(.large).accessibilityLabel(b["nome"].testo ?? "")
        }
    }
}

/// Scelte brevi. Di norma vanno a capo; `forma: riga` scorre in orizzontale (filtri), `forma: griglia` mette l'icona sopra il nome (tipi).
struct Chips: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    @Environment(\.dynamicTypeSize) private var testo
    var body: some View {
        Group {
            if testo.isAccessibilitySize || !b["forma"].esiste {
                ACapo(spazio: 8) { voci }
            } else if b["forma"] == "griglia" {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 8) { ForEach(b["opzioni"].voci) { tessera($0) } }
            } else {
                ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 8) { voci }.padding(.horizontal, Misura.bordo) }.padding(
                    .horizontal, -Misura.bordo)
            }
        }
        .accessibilityElement(children: .contain).accessibilityLabel(b["nome"].testo ?? "").sensoryFeedback(.selection, trigger: b["opzioni"])
    }
    private func tessera(_ o: Voce) -> some View {
        let si = o.j["scelta"].acceso
        return Button {
            tocca(b["azione"], .numero(Double(o.i)))
        } label: {
            VStack(spacing: 5) {
                Icona(nome: o.j["icona"].testo).font(.title3).frame(height: 24)
                Text(o.j["etichetta"].testo ?? "").font(.footnote.weight(.medium)).lineLimit(1).minimumScaleFactor(0.75)
            }
            .padding(.horizontal, 4).frame(maxWidth: .infinity, minHeight: 66).foregroundStyle(si ? Color.fondo : .testo).background(
                si ? Color.testo : .superficie, in: RoundedRectangle(cornerRadius: Misura.interno, style: .continuous))
        }
        .buttonStyle(.plain).accessibilityAddTraits(si ? .isSelected : [])
    }
    private var voci: some View {
        ForEach(b["opzioni"].voci) { o in
            let si = o.j["scelta"].acceso
            Button {
                tocca(b["azione"], .numero(Double(o.i)))
            } label: {
                HStack(spacing: 6) {
                    if let i = o.j["icona"].testo { Icona(nome: i) }
                    VStack(alignment: .leading, spacing: 0) {
                        Text(o.j["etichetta"].testo ?? ""); if let s = o.j["sotto"].testo { Text(s).font(.caption).opacity(0.75) }
                    }
                }
                .font(.subheadline.weight(.medium)).multilineTextAlignment(.leading).padding(.horizontal, 14).padding(.vertical, 8).frame(minHeight: 44)
                .foregroundStyle(si ? Color.fondo : .testo).background(si ? Color.testo : .riempi, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            }
            .buttonStyle(.plain).accessibilityAddTraits(si ? .isSelected : [])
        }
    }
}

/// Comandi brevi affiancati: icona sopra il nome, larghi uguali. Con il testo grande diventano righe.
struct ComandiAffiancati: View {
    let voci: [Voce]
    @Environment(\.tocca) private var tocca
    @Environment(\.dynamicTypeSize) private var testo
    var body: some View {
        let largo = testo.isAccessibilitySize
        let forma = largo ? AnyLayout(VStackLayout(spacing: 8)) : AnyLayout(HStackLayout(spacing: 8))
        forma {
            ForEach(voci) { v in
                Button {
                    tocca(v.j["azione"])
                } label: {
                    let dentro = largo ? AnyLayout(HStackLayout(spacing: 12)) : AnyLayout(VStackLayout(spacing: 6))
                    dentro {
                        Icona(nome: v.j["icona"].testo).font(.title3.weight(.medium)).foregroundStyle(Color.tinta(v.j["tinta"].testo) ?? .testo2).frame(
                            height: 24)
                        Text(v.j["titolo"].testo ?? "").font(.footnote.weight(.semibold)).foregroundStyle(Color.testo).lineLimit(largo ? nil : 1)
                            .minimumScaleFactor(0.8)
                    }
                    .padding(.horizontal, 8).padding(.vertical, 12).frame(maxWidth: .infinity, minHeight: 72).contentShape(Rectangle())
                }
                .buttonStyle(Tessera()).accessibilityLabel(v.j["nome"].testo ?? v.j["titolo"].testo ?? "")
            }
        }
    }
    private struct Tessera: ButtonStyle {
        func makeBody(configuration c: Configuration) -> some View {
            c.label.background(c.isPressed ? Color.superficie2 : .superficie, in: RoundedRectangle(cornerRadius: Misura.interno + 4, style: .continuous))
        }
    }
}

struct Giorni: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        HStack(spacing: 4) {
            ForEach(b["opzioni"].voci) { o in
                let si = o.j["scelta"].acceso; let e = o.j["etichetta"].testo ?? ""
                Button {
                    tocca(b["azione"], .numero(Double(o.i)))
                } label: {
                    Text(e).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.6).frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(
                        si ? Color.fondo : .testo
                    ).background(si ? Color.testo : .riempi, in: Capsule())
                }
                .buttonStyle(.plain).accessibilityAddTraits(si ? .isSelected : [])
            }
        }
        .accessibilityElement(children: .contain).accessibilityLabel(b["nome"].testo ?? "").padding(.horizontal, 4).padding(.vertical, 4)
    }
}

/// Mette le viste in riga e va a capo quando finisce lo spazio.
struct ACapo: Layout {
    var spazio: CGFloat = 8
    func sizeThatFits(proposal p: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let r = posti(p.width ?? .infinity, subviews); return CGSize(width: p.width ?? r.larghezza, height: r.altezza)
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (s, r) in zip(subviews, posti(b.width, subviews).riquadri) {
            s.place(at: CGPoint(x: b.minX + r.minX, y: b.minY + r.minY), proposal: ProposedViewSize(r.size))
        }
    }
    private func posti(_ w: CGFloat, _ v: Subviews) -> (riquadri: [CGRect], larghezza: CGFloat, altezza: CGFloat) {
        var x: CGFloat = 0, y: CGFloat = 0, h: CGFloat = 0, max: CGFloat = 0; var out: [CGRect] = []
        for s in v {
            var d = s.sizeThatFits(.unspecified); if d.width > w { d = s.sizeThatFits(ProposedViewSize(width: w, height: nil)) }
            if x > 0, x + d.width > w { x = 0; y += h + spazio; h = 0 }
            out.append(CGRect(origin: CGPoint(x: x, y: y), size: d)); x += d.width + spazio; h = Swift.max(h, d.height); max = Swift.max(max, x - spazio)
        }
        return (out, max, y + h)
    }
}

struct Sforzo: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        let n = b["numero"].numero
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(b["titolo"].testo ?? "").font(.headline); Info(titolo: b["nome"].testo ?? "", testi: b["info"].testi); Spacer()
                if let n { Text("\(Numeri.scrivi(n)) / 10").font(.system(.headline, design: .rounded)).foregroundStyle(Color.tinta("sforzo")!) }
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 5), spacing: 6) {
                ForEach(1...10, id: \.self) { i in
                    let si = n == Double(i)
                    Button {
                        tocca(b["azione"], .numero(Double(i)))
                    } label: {
                        Text("\(i)").font(.system(.body, design: .rounded).weight(.semibold)).frame(maxWidth: .infinity, minHeight: 46).foregroundStyle(
                            si ? Color.fondo : .testo
                        ).background(si ? Color.testo : .riempi, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(si ? .isSelected : [])
                }
            }
            if let t = b["testo"].testo { Text(t).font(.footnote).foregroundStyle(Color.testo2) }
        }
        .carta().disabled(b["spento"].acceso).opacity(b["spento"].acceso ? 0.45 : 1).accessibilityElement(children: .contain).accessibilityLabel(
            b["nome"].testo ?? ""
        ).sensoryFeedback(.selection, trigger: n)
    }
}

/// Una sensazione da 1 a N (diario del recupero).
struct Scala: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        let n = b["numero"].intero; let massimo = b["massimo"].intero ?? 5
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(b["nome"].testo ?? "").font(.body.weight(.semibold)); Spacer(); Text(b["testo"].testo ?? "").font(.footnote).foregroundStyle(Color.testo2)
            }
            HStack(spacing: 6) {
                ForEach(1...max(massimo, 1), id: \.self) { i in
                    let si = n == i
                    Button {
                        tocca(b["azione"], .numero(Double(i)))
                    } label: {
                        Text("\(i)").font(.system(.body, design: .rounded).weight(.semibold)).frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(
                            si ? Color.fondo : .testo
                        ).background(si ? Color.testo : .riempi, in: Capsule())
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(si ? .isSelected : [])
                }
            }
        }
        .accessibilityElement(children: .contain).accessibilityLabel(b["nome"].testo ?? "").sensoryFeedback(.selection, trigger: n)
    }
}

struct Nota: View {
    let b: Json
    @Environment(\.inCarta) private var inCarta
    @Environment(\.tocca) private var tocca
    @State private var testo = ""
    @State private var mandato: String?
    @FocusState private var scrive: Bool
    var body: some View {
        TextField(b["segnaposto"].testo ?? "Nota", text: $testo, axis: .vertical).lineLimit((b["righe"].intero ?? 1)...12).focused($scrive).font(.body).padding(
            14
        )
        .background(RoundedRectangle(cornerRadius: inCarta ? Misura.interno : Misura.carta, style: .continuous).fill(inCarta ? Color.riempi : .superficie))
        .accessibilityLabel(b["nome"].testo ?? "Nota")
        .onChange(of: b["valore"], initial: true) { if !scrive { testo = b["valore"].testo ?? "" } }
        .onChange(of: testo) { _, t in
            if let m = b["max"].intero, t.count > m {
                testo = String(t.prefix(m))
            } else if scrive, t != mandato ?? b["valore"].testo ?? "" {
                mandato = t; tocca(b["azione"], .testo(t))
            }
        }
        .onChange(of: scrive) { _, s in if s { mandato = nil } }
    }
}

struct Cerca: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    @State private var testo = ""
    @FocusState private var scrive: Bool
    var body: some View {
        HStack(spacing: 8) {
            Icona(nome: "cerca").foregroundStyle(Color.testo2)
            TextField(b["segnaposto"].testo ?? "Cerca", text: $testo).focused($scrive).autocorrectionDisabled().textInputAutocapitalization(.never).submitLabel(
                .search)
            if !testo.isEmpty {
                Button {
                    testo = ""; tocca(b["azione"], "")
                } label: {
                    Image(systemName: "xmark.circle.fill").foregroundStyle(Color.testo2).frame(width: 32, height: 44)
                }.buttonStyle(.plain).accessibilityLabel("Cancella la ricerca")
            }
        }
        .padding(.horizontal, 14).frame(minHeight: 46).background(Color.riempi, in: Capsule())
        .onChange(of: b["valore"], initial: true) { if !scrive { testo = b["valore"].testo ?? "" } }
        .task(id: testo) {
            guard scrive, testo != b["valore"].testo ?? "" else { return }; try? await Task.sleep(for: .milliseconds(180))
            if !Task.isCancelled { tocca(b["azione"], .testo(testo)) }
        }
    }
}

// MARK: - Contenitori

/// Righe che si aprono, in una card sola. Dentro una card restano righe, senza un'altra superficie.
struct Apribili: View {
    let voci: [Voce]
    @Environment(\.inCarta) private var inCarta
    var body: some View {
        let conIcona = voci.contains { $0.j["icona"].esiste }
        let pila = VStack(alignment: .leading, spacing: 0) {
            ForEach(voci) { v in
                Apribile(b: v.j)
                if v.i != voci.last?.i { Divider().padding(.leading, conIcona ? 48 : 0).padding(.trailing, -Misura.bordo) }
            }
        }
        if inCarta {
            pila
        } else {
            pila.padding(.horizontal, Misura.bordo).frame(maxWidth: .infinity, alignment: .leading).background(Color.superficie).clipShape(
                RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
        }
    }
}

private struct Apribile: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    @State private var aperto = false
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                aperto.toggle(); tocca(b["azione"], .vero(aperto))
            } label: {
                HStack(spacing: 12) {
                    if b["icona"].esiste { Tondo(icona: b["icona"].testo, tinta: b["tinta"].testo) }
                    VStack(alignment: .leading, spacing: 2) {
                        Text(b["titolo"].testo ?? "").font(.body.weight(b["forte"].acceso ? .semibold : .regular))
                        if let s = b["sotto"].testo { Text(s).font(.footnote).foregroundStyle(Color.testo2) }
                    }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                    if let v = b["valore"].testo { Text(v).font(.system(.body, design: .rounded).weight(.semibold)).monospacedDigit() }
                    Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Color.testo3).rotationEffect(.degrees(aperto ? 180 : 0))
                }
                .padding(.vertical, 8).frame(minHeight: 52).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityValue(aperto ? "aperto" : "chiuso").accessibilityHint(aperto ? "Tocca per chiudere" : "Tocca per aprire")
            if aperto { Blocchi(blocchi: b["blocchi"]).environment(\.inCarta, true).padding(.top, 4).padding(.bottom, Misura.bordo) }
        }
        .onChange(of: b["aperto"], initial: true) { aperto = b["aperto"].acceso }
        .animation(.snappy(duration: 0.22), value: aperto)
    }
}

struct Vuoto: View {
    let b: Json
    var body: some View {
        VStack(spacing: 10) {
            Icona(nome: b["icona"].testo).font(.system(size: 40)).foregroundStyle(Color.testo3).padding(.bottom, 4)
            Text(b["titolo"].testo ?? "").font(.title3.weight(.bold)).accessibilityAddTraits(.isHeader)
            if let t = b["testo"].testo { Text(t).font(.subheadline).foregroundStyle(Color.testo2) }
            if b["blocchi"].esiste { Blocchi(blocchi: b["blocchi"]).padding(.top, 8) }
        }
        .multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.vertical, 36).padding(.horizontal, 16)
    }
}

/// Un controllo sulla scheda: che cosa non torna, perché, che cosa fare.
struct Controllo: View {
    let b: Json
    @State private var aperto = false
    var body: some View {
        let c = Color.tinta(b["tono"].testo) ?? .testo2
        VStack(alignment: .leading, spacing: 8) {
            Button {
                aperto.toggle()
            } label: {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Icona(nome: b["icona"].testo).foregroundStyle(c)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(b["etichetta"].testo ?? "").font(.footnote.weight(.semibold)).foregroundStyle(c); Text(b["titolo"].testo ?? "").font(.body)
                    }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                    Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Color.testo3).rotationEffect(.degrees(aperto ? 180 : 0))
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityValue(aperto ? "aperto" : "chiuso")
            if aperto {
                ForEach(b["testi"].testi, id: \.self) {
                    Text($0).font(.subheadline).foregroundStyle(Color.testo2).fixedSize(horizontal: false, vertical: true)
                }; Blocchi(blocchi: b["blocchi"])
            }
        }
        .carta().animation(.snappy(duration: 0.22), value: aperto)
    }
}

struct Progresso: View {
    let b: Json
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if b["titolo"].esiste {
                HStack(alignment: .firstTextBaseline) {
                    Text(b["titolo"].testo ?? "").font(.subheadline.weight(.semibold)); Spacer()
                    Text(b["valore"].testo ?? "").font(.system(.body, design: .rounded).weight(.bold))
                    if let s = b["sotto"].testo { Text(s).font(.footnote).foregroundStyle(Color.testo2) }
                }
            }
            GeometryReader { g in
                Capsule().fill(Color.riempi).overlay(alignment: .leading) {
                    Capsule().fill(Color.lime).frame(width: max(8, g.size.width * min(1, b["quota"].numero ?? 0)))
                }
            }.frame(height: 8)
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(
            b["nome"].testo ?? [b["titolo"].testo, b["valore"].testo, b["sotto"].testo].compactMap { $0 }.joined(separator: " "))
    }
}

struct Tabella: View {
    let b: Json
    var body: some View {
        let testa = b["intestazioni"].testi; let n = max(testa.count, 1); let celle = b["celle"].lista.map { $0.testo ?? $0.numero.map(Numeri.scrivi) ?? "" }
        Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 8) {
            GridRow {
                ForEach(testa.indices, id: \.self) {
                    Text(testa[$0]).font(.footnote.weight(.semibold)).foregroundStyle(Color.testo2).gridColumnAlignment($0 == 0 ? .leading : .trailing)
                }
            }
            ForEach(0..<(celle.count / n), id: \.self) { r in
                Divider()
                GridRow {
                    ForEach(0..<n, id: \.self) {
                        Text(celle[r * n + $0]).font(.subheadline).monospacedDigit().frame(maxWidth: $0 == 0 ? .infinity : nil, alignment: .leading)
                    }
                }.accessibilityElement(children: .combine)
            }
        }
    }
}

struct Legenda: View {
    let b: Json
    var body: some View {
        let t = b["voci2"].testi
        if b["genere"] == "segni" {
            Segno.legenda
        } else if b["genere"] == "scala", t.count == 2 {
            HStack(spacing: 6) {
                Text(t[0])
                ForEach([0.4, 0.7, 1], id: \.self) { RoundedRectangle(cornerRadius: 4).fill(Color.luceGym.opacity($0)).frame(width: 20, height: 12) }
                Text(t[1])
            }.font(.footnote).foregroundStyle(Color.testo2).frame(maxWidth: .infinity).accessibilityHidden(true)
        } else {
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(t.enumerated()), id: \.offset) { i, v in
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        RoundedRectangle(cornerRadius: 4).fill(Color.luceGym.opacity(i == 0 ? 1 : 0.3)).overlay {
                            if i > 0 { RoundedRectangle(cornerRadius: 4).strokeBorder(Color.gym, style: StrokeStyle(lineWidth: 1.2, dash: [3, 2])) }
                        }.frame(width: 16, height: 16).alignmentGuide(.firstTextBaseline) { $0[.bottom] - 3 }
                        Text(v).font(.subheadline)
                    }
                }
            }
        }
    }
}

struct Persona: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        Button {
            tocca(b["azione"])
        } label: {
            HStack(spacing: 14) {
                Group {
                    if let i = b["iniziali"].testo, !i.isEmpty {
                        Text(i).font(.system(.title2, design: .rounded).weight(.bold))
                    } else {
                        Icona(nome: "profilo").font(.title2)
                    }
                }.foregroundStyle(Color.gym).frame(width: 60, height: 60).background(Color.luceGym.opacity(0.22), in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(b["titolo"].testo ?? "").font(.title3.weight(.bold))
                    if let t = b["testo"].testo { Text(t).font(.footnote).foregroundStyle(Color.testo2) }
                }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.testo3)
            }
            .carta().contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
