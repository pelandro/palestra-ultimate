import SwiftUI
import Nucleo

/// Un elenco di righe in una card, come gli elenchi raggruppati di iOS.
struct Lista: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    @Environment(\.inCarta) private var inCarta
    @State private var preso: Int?
    @State private var scarto: CGFloat = 0
    @State private var altezze: [Int: CGFloat] = [:]

    var body: some View {
        let voci = b["righe"].voci; let riordina = b["sposta"].esiste && voci.count > 1
        let conIcona = voci.contains { $0.j["icona"].esiste || $0.j["mini"].esiste }
        // gli elenchi lunghi si disegnano mentre si scorre; quelli corti (e quelli che si riordinano) tutti insieme
        let pila = voci.count > 30 && !riordina ? AnyLayout?.none : AnyLayout(VStackLayout(spacing: 0))
        Group { if let pila { pila { righe(voci, riordina, conIcona) } } else { LazyVStack(spacing: 0) { righe(voci, riordina, conIcona) } } }
            .background { if !inCarta { RoundedRectangle(cornerRadius: Misura.carta, style: .continuous).fill(Color.superficie) } }
            .clipShape(RoundedRectangle(cornerRadius: inCarta ? 0 : Misura.carta, style: .continuous))
            .disabled(b["spento"].acceso).opacity(b["spento"].acceso ? 0.45 : 1)
    }
    private func righe(_ voci: [Voce], _ riordina: Bool, _ conIcona: Bool) -> some View {
        ForEach(voci) { v in
            HStack(alignment: .top, spacing: 0) {
                if v.j["giorno"].esiste { giorno(v.j["giorno"]) }
                Riga(r: v.j)
                if riordina { maniglia(v, voci.count) }
            }
            .background(GeometryReader { g in Color.clear.onChange(of: g.size.height, initial: true) { altezze[v.i] = $1 } })
            .background(preso == v.i ? Color.superficie2 : .clear)
            .overlay(alignment: .bottom) {
                if v.i < voci.count - 1, preso == nil {
                    Divider().padding(
                        .leading, voci[v.i + 1].j["giorno"].esiste ? (voci[v.i + 1].j["giorno"]["segue"].acceso ? 72 : 0) : conIcona ? 64 : Misura.bordo)
                }
            }
            .offset(y: preso == v.i ? scarto : spostamento(v.i, voci.count)).zIndex(preso == v.i ? 1 : 0)
            .animation(preso == v.i ? nil : .snappy(duration: 0.2), value: arrivo(voci.count))
        }
    }

    /// Il giorno a sinistra della riga (vista Settimana): toccato, apre il giorno. Le righe che seguono lo stesso giorno lasciano il posto vuoto.
    @ViewBuilder private func giorno(_ g: Json) -> some View {
        if g["segue"].acceso {
            Color.clear.frame(width: 56, height: 1)
        } else {
            let oggi = g["oggi"].acceso
            Button {
                tocca(g["azione"])
            } label: {
                VStack(spacing: 1) {
                    Text(g["breve"].testo ?? "").font(.caption.weight(.medium)).foregroundStyle(Color.testo2)
                    Text("\(g["numero"].intero ?? 0)").font(.system(.body, design: .rounded).weight(.bold)).monospacedDigit().foregroundStyle(
                        oggi ? Color.suLime : .testo
                    ).frame(minWidth: 30, minHeight: 26).background { if oggi { Capsule().fill(Color.lime) } }
                }
                .dynamicTypeSize(...DynamicTypeSize.xxLarge).frame(width: 56).frame(minHeight: 60).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityLabel(g["nome"].testo ?? "")
        }
    }

    // ---- riordino con il dito, sulla maniglia; per VoiceOver ci sono le azioni «Sposta su» e «Sposta giù»
    private func maniglia(_ v: Voce, _ n: Int) -> some View {
        Image(systemName: "line.3.horizontal").font(.body).foregroundStyle(Color.testo3).frame(width: 44, height: 52).contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 2, coordinateSpace: .global)
                    .onChanged {
                        if preso == nil { preso = v.i }; scarto = $0.translation.height
                    }
                    .onEnded { _ in
                        let a = arrivo(n); let da = v.i; preso = nil; scarto = 0
                        if a != da { tocca(b["sposta"], ["da": .numero(Double(da)), "a": .numero(Double(a))]) }
                    }
            )
            .accessibilityLabel("Sposta \(v.j["titolo"].testo ?? "")")
            .accessibilityActions {
                if v.i > 0 { Button("Sposta su") { tocca(b["sposta"], ["da": .numero(Double(v.i)), "a": .numero(Double(v.i - 1))]) } }
                if v.i < n - 1 { Button("Sposta giù") { tocca(b["sposta"], ["da": .numero(Double(v.i)), "a": .numero(Double(v.i + 1))]) } }
            }
            .sensoryFeedback(.selection, trigger: preso == v.i ? arrivo(n) : -1)
    }
    private func arrivo(_ n: Int) -> Int {
        guard let p = preso else { return -1 }
        var a = p; var resto = abs(scarto)
        while scarto > 0 ? a < n - 1 : a > 0 {
            let h = altezze[scarto > 0 ? a + 1 : a - 1] ?? 60; if resto < h / 2 { break }; resto -= h; a += scarto > 0 ? 1 : -1
        }
        return a
    }
    private func spostamento(_ i: Int, _ n: Int) -> CGFloat {
        guard let p = preso else { return 0 }
        let a = arrivo(n); let h = altezze[p] ?? 60
        return i > p && i <= a ? -h : i < p && i >= a ? h : 0
    }
}

struct Riga: View {
    let r: Json
    @Environment(\.tocca) private var tocca
    @Environment(\.dynamicTypeSize) private var testo

    private var controllo: String? { r["controllo"]["tipo"].testo }
    var body: some View {
        Group {
            switch controllo {
            case nil: semplice
            case "interruttore":
                Toggle(isOn: Binding(get: { r["controllo"]["acceso"].acceso }, set: { tocca(r["azione"], .vero($0)) })) { sinistra }.tint(.green).padding(
                    .horizontal, 16
                ).padding(.vertical, 10)
            default: ConControllo(r: r) { sinistra }
            }
        }
        .frame(minHeight: 52)
        .overlay(alignment: .leading) { if let p = r["posto"].testo { Coppia(posto: p) } }
    }

    // riga che si legge o si tocca
    @ViewBuilder private var semplice: some View {
        let menu = r["menu"].voci
        HStack(spacing: 0) {
            if r["azione"].esiste {
                Button {
                    tocca(r["azione"])
                } label: {
                    corpo.contentShape(Rectangle())
                }.buttonStyle(Premuta())
                    .accessibilityLabel(r["nome"].testo ?? voce).accessibilityAddTraits(r["spunta"].acceso ? .isSelected : [])
            } else {
                corpo.accessibilityElement(children: .combine).accessibilityLabel(r["nome"].testo ?? voce)
            }
            if r["comando2"].esiste { secondo(r["comando2"]) }
            if !menu.isEmpty {
                Menu {
                    ForEach(menu) { m in
                        Button {
                            tocca(m.j["azione"])
                        } label: {
                            Label(m.j["etichetta"].testo ?? "", systemImage: Simboli.nome(m.j["icona"].testo))
                        }
                    }
                } label: {
                    Icona(nome: "menu").font(.body.weight(.semibold)).foregroundStyle(Color.testo2).frame(width: 44, height: 44)
                }
                .accessibilityLabel("Altre azioni: \(r["titolo"].testo ?? "")")
            }
        }
        .overlay(alignment: .leading) {
            if r["evidenza"].acceso { Capsule().fill(Color.lime).frame(width: 4).padding(.vertical, 12).accessibilityHidden(true) }
        }  // il filo della riga di oggi: si vede senza colorare tutto
    }
    private var voce: String {
        [
            r["titolo"].testo, r["etichetta"].testo, r["valore"].testo, r["unita"].testo, r["stato"]["testo"].testo, r["delta"]["nome"].testo, r["sotto"].testo,
            r["nota"].testo, r["errore"].testo, r["stella"].acceso ? "preferito" : nil
        ].compactMap { $0 }.joined(separator: ", ")
    }

    private var corpo: some View {
        HStack(spacing: 12) {
            sinistra
            if !testo.isAccessibilitySize { destra }
            if let s = r["spunta"].esiste ? r["spunta"].acceso : nil {
                Image(systemName: s ? "checkmark.circle.fill" : "circle").font(.title3).foregroundStyle(s ? Color.testo : .testo3)
            }
            if r["esterno"].acceso {
                Image(systemName: "arrow.up.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.testo3)
            } else if r["azione"].esiste, r["freccia"] != false, !r["spunta"].esiste, !r["pericolo"].acceso {
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.testo3)
            }
        }
        .padding(.leading, 16).padding(.trailing, r["comando2"].esiste || r["menu"].esiste ? 4 : 16).padding(.vertical, r["grande"].acceso ? 14 : 10)
        .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
    }
    private var sinistra: some View {
        HStack(spacing: 12) {
            if r["mini"].esiste {
                Miniatura(m: r["mini"])
            } else if r["icona"].esiste {
                Tondo(icona: r["icona"].testo, tinta: r["tinta"].testo, quadro: r["quadro"].testo)
            }
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(r["titolo"].testo ?? "").font(r["grande"].acceso ? .title3.weight(.bold) : .body).foregroundStyle(
                        r["pericolo"].acceso ? Color.pericolo : r["tenue"].acceso ? .testo2 : .testo)
                    if r["stella"].acceso { Image(systemName: "star.fill").font(.caption).foregroundStyle(Color.tinta("tempo")!) }
                    Info(titolo: r["titolo"].testo ?? "", testi: r["info"].testi)
                }
                if let s = r["sotto"].testo { Text(s).font(.footnote).foregroundStyle(Color.testo2) }
                if let n = r["nota"].testo { Text(n).font(.footnote).italic().foregroundStyle(Color.testo2) }
                if let e = r["errore"].testo { Label(e, systemImage: "exclamationmark.circle.fill").font(.footnote).foregroundStyle(Color.pericolo) }
                if testo.isAccessibilitySize { HStack { destra } }
            }
            .multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
        }
    }
    @ViewBuilder private var destra: some View {
        if let e = r["etichetta"].testo {
            let c = Color.tinta(r["tintaEtichetta"].testo) ?? .testo2
            HStack(spacing: 4) {
                if let i = r["icona2"].testo { Icona(nome: i) }; Text(e)
            }.font(.footnote.weight(.semibold)).foregroundStyle(c).padding(.horizontal, 9).padding(.vertical, 4).background(c.opacity(0.16), in: Capsule())
        }
        if !r["serie"].lista.isEmpty { MiniAndamento(valori: r["serie"].lista.compactMap(\.numero)).frame(width: 56, height: 22) }
        if r["valore"].esiste || r["delta"].esiste {
            VStack(alignment: .trailing, spacing: 1) {
                if let v = r["valore"].testo {
                    HStack(alignment: .firstTextBaseline, spacing: 3) {
                        Text(v).font(.system(.body, design: .rounded).weight(.semibold)).monospacedDigit()
                        if let u = r["unita"].testo { Text(u).font(.footnote).foregroundStyle(Color.testo2) }
                    }
                }
                if r["delta"].esiste { Delta(d: r["delta"]) }
            }
            .multilineTextAlignment(.trailing)
        }
        if r["stato"].esiste { Stato(s: r["stato"]) }
    }
    @ViewBuilder private func secondo(_ c: Json) -> some View {
        if c["pieno"].acceso, let i = c["icona"].testo, !c["etichetta"].esiste {
            Button {
                tocca(c["azione"])
            } label: {
                Icona(nome: i).font(.body.weight(.bold)).foregroundStyle(Color.suLime).frame(width: 44, height: 44).background(Color.lime, in: Circle())
            }.buttonStyle(.plain).padding(.trailing, 12).accessibilityLabel(c["nome"].testo ?? "")
        } else if let e = c["etichetta"].testo {
            Button(e) { tocca(c["azione"]) }.buttonStyle(StilePulsante(stile: c["pieno"].acceso ? "principale" : "secondario", piccolo: true, largo: false))
                .padding(.trailing, 10).accessibilityLabel(c["nome"].testo ?? e)
        } else {
            TastoIcona(icona: c["icona"].testo ?? "menu", nome: c["nome"].testo ?? "") { tocca(c["azione"]) }.padding(.trailing, 6)
        }
    }
}

private struct Premuta: ButtonStyle {
    func makeBody(configuration c: Configuration) -> some View { c.label.background(c.isPressed ? Color.riempi : .clear) }
}

/// Il filo che unisce i due esercizi di un superset.
private struct Coppia: View {
    let posto: String
    var body: some View {
        GeometryReader { g in
            Path { p in
                let m = g.size.height / 2; p.move(to: CGPoint(x: 6, y: posto == "primo" ? m : 0))
                p.addLine(to: CGPoint(x: 6, y: posto == "secondo" ? m : g.size.height))
            }
            .stroke(Color.gym, style: StrokeStyle(lineWidth: 3, lineCap: .round))
        }
        .frame(width: 10).accessibilityHidden(true)
    }
}

struct MiniAndamento: View {
    let valori: [Double]
    var body: some View {
        GeometryReader { g in
            let a = valori.min() ?? 0, b = valori.max() ?? 1; let d = b - a
            Path { p in
                for (i, v) in valori.enumerated() {
                    let q = CGPoint(
                        x: valori.count > 1 ? g.size.width * CGFloat(i) / CGFloat(valori.count - 1) : 0,
                        y: d == 0 ? g.size.height / 2 : 2 + (g.size.height - 4) * (1 - CGFloat((v - a) / d)))
                    i == 0 ? p.move(to: q) : p.addLine(to: q)
                }
            }
            .stroke(Color.testo2, style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
        }
        .accessibilityHidden(true)
    }
}

// MARK: - Righe con un controllo di sistema

struct ConControllo<S: View>: View {
    let r: Json
    @ViewBuilder let sinistra: S
    @Environment(\.tocca) private var tocca
    @Environment(\.dynamicTypeSize) private var grande

    var body: some View {
        let c = r["controllo"]; let intero = c["tipo"] == "testo" && (r["titolo"].testo ?? "").count > 22 || grande.isAccessibilitySize
        let forma = intero ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(spacing: 12))
        forma {
            sinistra; controllo(c).layoutPriority(c["tipo"] == "testo" ? 0 : 1)
        }.padding(.horizontal, 16).padding(.vertical, 8)
    }
    @ViewBuilder private func controllo(_ c: Json) -> some View {
        switch c["tipo"].testo {
        case "numero": Contatore(c: c, nome: c["nome"].testo ?? r["titolo"].testo ?? "") { tocca(r["azione"], $0) }
        case "scelta":
            let opzioni = c["opzioni"].lista
            // il menu è quello di sistema; l'etichetta è nostra perché con il testo grande va a capo senza tagliarsi
            Menu {
                Picker(
                    r["titolo"].testo ?? "",
                    selection: Binding(
                        get: { opzioni.firstIndex { $0["scelta"].acceso } ?? -1 }, set: { if $0 >= 0 { tocca(r["azione"], .numero(Double($0))) } })
                ) {
                    if !opzioni.contains(where: { $0["scelta"].acceso }) { Text("Scegli").tag(-1) }
                    ForEach(opzioni.indices, id: \.self) { Text(opzioni[$0]["etichetta"].testo ?? "").tag($0) }
                }
                .pickerStyle(.inline).labelsHidden()
            } label: {
                HStack(spacing: 5) {
                    Text(opzioni.first { $0["scelta"].acceso }?["etichetta"].testo ?? "Scegli").multilineTextAlignment(
                        grande.isAccessibilitySize ? .leading : .trailing
                    ).fixedSize(horizontal: false, vertical: true); Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold))
                }
                .foregroundStyle(Color.testo2).frame(minHeight: 36).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityElement(children: .ignore).accessibilityLabel(r["titolo"].testo ?? "").accessibilityValue(
                opzioni.first { $0["scelta"].acceso }?["etichetta"].testo ?? "Scegli"
            ).accessibilityAddTraits(.isButton)
        case "data", "ora": Quando(c: c, titolo: r["titolo"].testo ?? "") { tocca(r["azione"], .testo($0)) }
        default: CampoTesto(c: c, titolo: r["titolo"].testo ?? "", aFine: r["aFine"].acceso) { tocca(r["azione"], .testo($0)) }
        }
    }
}

/// «− 3 +», con il numero che si può anche scrivere. Tenendo premuto continua.
struct Contatore: View {
    let c: Json
    let nome: String
    let cambia: (Json) -> Void
    @State private var testo = ""
    /// Il testo com'era quando si è cominciato a scrivere; nullo appena cambia.
    @State private var partenza: String?
    /// L'ultimo valore mandato con «−» e «+», finché la pagina non torna: i tocchi rapidi si sommano.
    @State private var mandato: Double?
    @FocusState private var scrive: Bool
    private var n: Double? { c["numero"].numero }
    private var passo: Double { c["passo"].numero ?? 1 }

    var body: some View {
        HStack(spacing: 0) {
            tasto("minus", "Meno", -passo, spento: (n ?? c["min"].numero ?? 0) <= (c["min"].numero ?? 0) && n != nil)
            HStack(spacing: 3) {
                TextField("—", text: $testo).keyboardType(.decimalPad).multilineTextAlignment(.center).focused($scrive).font(
                    .system(.body, design: .rounded).weight(.semibold)
                ).monospacedDigit().fixedSize().frame(minWidth: 28)
                    .accessibilityLabel(nome)
                if let u = c["unita"].testo, u != "tempo" { Text(u).font(.footnote).foregroundStyle(Color.testo2) }
            }
            .frame(minWidth: 52).contentShape(Rectangle()).onTapGesture { scrive = true }
            tasto("plus", "Più", passo, spento: n.map { $0 >= (c["max"].numero ?? .infinity) } ?? false)
        }
        .background(Color.riempi, in: Capsule())
        .onChange(of: c["numero"], initial: true) {
            mandato = nil; if !scrive { testo = scritto(n) }
        }
        .onChange(of: testo) { _, t in if scrive, t != partenza { partenza = nil; Scrittura.aspetta { manda(t) } } }
        .onChange(of: scrive) { _, s in
            if s {
                if tempo { testo = n.map { Numeri.scrivi($0) } ?? "" }; partenza = testo
            } else {
                Scrittura.conferma(); let v = Numeri.leggi(testo); testo = scritto(partenza != nil ? n : testo.isEmpty ? nil : v.map(limite) ?? n)
            }
        }
    }
    private var tempo: Bool { c["unita"] == "tempo" }
    private func scritto(_ v: Double?) -> String { guard let v else { return "" }; return tempo ? Numeri.tempo(v) : Numeri.scrivi(v) }
    private func manda(_ t: String) { if t.isEmpty { cambia(.nullo) } else if let v = Numeri.leggi(t) { cambia(.numero(limite(v))) } }
    private func limite(_ v: Double) -> Double { min(max(v, c["min"].numero ?? 0), c["max"].numero ?? .infinity) }
    private func tasto(_ s: String, _ l: String, _ d: Double, spento: Bool) -> some View {
        Button {
            let scritto_ = scrive && partenza == nil ? Numeri.leggi(testo) : nil
            let v = limite((scritto_ ?? mandato ?? n ?? (c["min"].numero ?? 0) - (d > 0 ? d : 0)) + d); testo = scrive && tempo ? Numeri.scrivi(v) : scritto(v)
            partenza = testo; mandato = v; Scrittura.aspetta { cambia(.numero(v)) }; Scrittura.conferma()
        } label: {
            Image(systemName: s).font(.body.weight(.bold)).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).buttonRepeatBehavior(.enabled).disabled(spento).foregroundStyle(spento ? Color.testo3 : .testo).accessibilityLabel("\(l) \(nome)")
        .sensoryFeedback(.selection, trigger: n)
    }
}

enum Numeri {
    static func leggi(_ t: String) -> Double? { Double(t.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")) }
    static func scrivi(_ v: Double) -> String {
        (v == v.rounded() ? String(Int(v)) : String(format: "%g", (v * 100).rounded() / 100)).replacingOccurrences(of: ".", with: ",")
    }
    /// 90 → «1:30»
    static func tempo(_ s: Double) -> String { let n = Int(max(0, s).rounded()); return "\(n / 60):\(n % 60 < 10 ? "0" : "")\(n % 60)" }
}

/// Data o ora con il selettore di sistema. Il motore usa «AAAA-MM-GG» e «HH:MM»; una data facoltativa può restare vuota.
struct Quando: View {
    let c: Json
    let titolo: String
    let cambia: (String) -> Void
    var body: some View {
        let ora = c["tipo"] == "ora"; let v = c["testo"].testo ?? ""; let f = ora ? Self.ore : Self.giorni
        if v.isEmpty, c["facoltativa"].acceso {
            Button("Aggiungi") {
                cambia(
                    f.string(
                        from: ora
                            ? Calendar.current.date(bySettingHour: 18, minute: 30, second: 0, of: Date())!
                            : limiti.contains(Date()) ? Date() : limiti.lowerBound))
            }.buttonStyle(StilePulsante(stile: "secondario", piccolo: true, largo: false)).accessibilityLabel("Aggiungi: \(titolo)")
        } else {
            HStack(spacing: 2) {
                DatePicker(
                    titolo, selection: Binding(get: { f.date(from: v) ?? Date() }, set: { cambia(f.string(from: $0)) }),
                    in: ora ? Date.distantPast...Date.distantFuture : limiti, displayedComponents: ora ? .hourAndMinute : .date
                ).labelsHidden()
                if c["facoltativa"].acceso { TastoIcona(icona: "chiudi", nome: "Togli: \(titolo)", tinta: .testo3) { cambia("") } }
            }
        }
    }
    private var limiti: ClosedRange<Date> {
        let a = c["min"].testo.flatMap(Self.giorni.date) ?? .distantPast
        let b = c["max"].testo.flatMap(Self.giorni.date).map { $0.addingTimeInterval(86_399) } ?? .distantFuture
        return a <= b ? a...b : a...a
    }
    static let giorni = formato("yyyy-MM-dd"), ore = formato("HH:mm")
    private static func formato(_ f: String) -> DateFormatter {
        let d = DateFormatter(); d.locale = Locale(identifier: "en_US_POSIX"); d.calendar = Calendar(identifier: .gregorian); d.dateFormat = f; return d
    }
}

struct CampoTesto: View {
    let c: Json
    let titolo: String
    var aFine = false
    let cambia: (String) -> Void
    @State private var testo = ""
    /// L'ultimo testo mandato: il valore della pagina può essere indietro di qualche lettera.
    @State private var mandato: String?
    @FocusState private var scrive: Bool
    var body: some View {
        let genere = c["genere"].testo ?? "testo"
        Group {
            if genere == "segreto" {
                SecureField(c["segnaposto"].testo ?? "", text: $testo)
            } else {
                TextField(c["segnaposto"].testo ?? "", text: $testo, axis: genere == "testo" ? .vertical : .horizontal).lineLimit(1...4)
            }
        }
        .keyboardType(genere == "intero" ? .numberPad : genere == "decimale" ? .decimalPad : genere == "indirizzo" ? .URL : .default)
        .textInputAutocapitalization(genere == "testo" ? .sentences : .never).autocorrectionDisabled(genere != "testo")
        .multilineTextAlignment(genere == "testo" && titolo.count > 22 ? .leading : .trailing).focused($scrive).submitLabel(.done).foregroundStyle(Color.testo)
        .frame(minHeight: 36).accessibilityLabel(titolo)
        .onChange(of: c["testo"], initial: true) { if !scrive { testo = c["testo"].testo ?? "" } }
        .onChange(of: testo) { _, t in
            if let m = c["max"].intero, t.count > m { testo = String(t.prefix(m)); return }
            if t.contains("\n") { testo = t.replacingOccurrences(of: "\n", with: ""); scrive = false; return }
            guard scrive, t != mandato ?? c["testo"].testo ?? "" else { return }
            if aFine {
                Scrittura.aspetta {
                    mandato = t; cambia(t)
                }
            } else {
                mandato = t; cambia(t)
            }
        }
        .onChange(of: scrive) { _, s in if s { mandato = nil } else { Scrittura.conferma() } }
        .onSubmit { scrive = false }
    }
}
