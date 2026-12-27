import SwiftUI
import Nucleo

/// La seduta: gli esercizi scorrono, la serie da fare resta in basso sotto il pollice. Le regole sono nel motore (pagine/seduta.js).
struct SedutaVista: View {
    let p: Json
    let istanza: String
    @Environment(\.tocca) private var tocca
    @Environment(Regia.self) private var regia
    @Environment(\.accessibilityReduceMotion) private var fermo

    private var s: Json { p["seduta"] }
    var body: some View {
        ScrollViewReader { scorri in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    testa
                    if s["allarme"].esiste { Avvertenza(b: ["icona": "attenzione", "tono": "pericolo", "testo": s["allarme"]["testo"], "blocchi": [["tipo": "bottone", "etichetta": "Riprova", "azione": s["allarme"]["riprova"]]]]) }
                    Blocchi(blocchi: p["blocchi"])
                    if s["vuota"].acceso { Vuoto(b: ["icona": "schede", "titolo": "Nessun esercizio", "testo": "Aggiungi il primo: serie, carichi e recuperi si scrivono da qui."]) }
                    ForEach(s["esercizi"].voci) { e in EsercizioInSeduta(e: e.j, pannello: s["inElenco"].acceso || !s["viva"].acceso ? s["pannello"] : .nullo).id(e.id) }
                    if s["aggiungi"].esiste { Bottone(b: ["etichetta": "Aggiungi esercizio", "icona": "piu", "azione": s["aggiungi"], "stile": .testo(s["vuota"].acceso ? "principale" : "secondario")]) }
                    if s["ripristina"].esiste { Bottone(b: ["etichetta": "Ripristina la seduta", "icona": "ripristina", "azione": s["ripristina"]]) }
                }
                .padding(.horizontal, Misura.bordo).padding(.bottom, 24)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: s["attiva"]) { if let e = corrente { withAnimation(fermo ? nil : .snappy) { scorri.scrollTo(e, anchor: UnitPoint(x: 0.5, y: 0.12)) } } }
            .onAppear { if let e = corrente, s["fatte"].intero ?? 0 > 0 { scorri.scrollTo(e, anchor: UnitPoint(x: 0.5, y: 0.12)) } }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { fondo }
        // un recupero finito da due minuti si chiude da solo
        .task(id: s["recupero"]["fine"]) { guard let f = s["recupero"]["fine"].data else { return }; try? await Task.sleep(for: .seconds(max(0, f.timeIntervalSinceNow + 120))); if !Task.isCancelled { tocca(s["recupero"]["chiudi"]) } }
    }
    private var corrente: String? { s["esercizi"].lista.first { $0["corrente"].acceso }?["id"].testo }

    private var testa: some View {
        VStack(alignment: .leading, spacing: 10) {
            // con la seduta in corso tempo e serie stanno nella barra in alto, sempre in vista
            if !s["viva"].acceso { HStack(spacing: 8) { Text(s["quando"].testo ?? "").foregroundStyle(Color.testo2); if s["stato"].esiste { Stato(s: s["stato"]) } }.font(.subheadline) }
            if s["viva"].acceso, let n = s["previste"].intero, n > 0 {
                HStack(spacing: n > 18 ? 2 : 3) { ForEach(0..<min(n, 40), id: \.self) { i in Capsule().fill(i < s["fatte"].intero ?? 0 ? Color.lime : .riempi).frame(height: 6) } }
                .accessibilityElement(children: .ignore).accessibilityLabel("\(s["fatte"].intero ?? 0) serie fatte su \(n)")
            }
            if let f = s["fase"]["testo"].testo { Button { tocca(s["fase"]["azione"]) } label: { HStack(spacing: 5) { Icona(nome: "partita"); Text(f); Image(systemName: "info.circle") }.font(.footnote.weight(.semibold)).foregroundStyle(Color.tinta("torneo")!).padding(.horizontal, 12).frame(minHeight: 34).background(Color.tinta("torneo")!.opacity(0.16), in: Capsule()) }.buttonStyle(.plain) }
        }
        .padding(.top, 4)
    }

    // ---- la zona fissa in basso
    @ViewBuilder private var fondo: some View {
        let r = s["recupero"]; let pannello = s["pannello"]; let conPannello = pannello.esiste && s["viva"].acceso && !s["inElenco"].acceso
        if r.esiste || conPannello || s["fine"].esiste || s["recupera"].esiste {
            VStack(spacing: 10) {
                if r.esiste { StrisciaRecupero(r: r, suono: s["suono"].acceso) { regia.apriRecupero(istanza) } }
                if s["fine"].esiste {
                    HStack { Label("Hai finito le serie", systemImage: "checkmark.circle.fill").font(.headline).foregroundStyle(Color.positivo); Spacer(); if s["fine"]["annulla"].esiste { Button("Annulla l'ultima") { tocca(s["fine"]["annulla"]) }.font(.subheadline.weight(.semibold)).foregroundStyle(Color.testo).frame(minHeight: 44) } }
                    Bottone(b: ["etichetta": "Termina la seduta", "stile": "principale", "azione": s["fine"]["termina"]])
                } else if conPannello { PannelloSerie(p: pannello, compatto: true) }
                if s["recupera"].esiste { Bottone(b: ["etichetta": "Avvia recupero", "icona": "cronometro", "stile": "testo", "piccolo": true, "azione": s["recupera"]]) }
            }
            .padding(14).vetro(RoundedRectangle(cornerRadius: 30, style: .continuous)).padding(.horizontal, 8).padding(.bottom, 6)
            .background(alignment: .bottom) { LinearGradient(colors: [.fondo.opacity(0), .fondo, .fondo], startPoint: .top, endPoint: .bottom).ignoresSafeArea().allowsHitTesting(false) }
        }
    }
}

// MARK: - Un esercizio

struct EsercizioInSeduta: View {
    let e: Json
    let pannello: Json
    @Environment(\.tocca) private var tocca

    var body: some View {
        if e["forma"] == "aperta" { aperto } else { chiuso }
    }
    private var chiuso: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 0) {
                Button { tocca(e["apri"]) } label: {
                    HStack(spacing: 12) {
                        numero
                        VStack(alignment: .leading, spacing: 2) { Text(e["nome"].testo ?? "").font(.body.weight(.semibold)); if let s = e["sotto"].testo { Text(s).font(.footnote).foregroundStyle(Color.testo2) } }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                        if e["delta"].esiste { Delta(d: e["delta"]) }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                TastoIcona(icona: "menu", nome: "Altre azioni: \(e["nome"].testo ?? "")") { tocca(e["menu"]) }
            }
            if e["fatica"].esiste { DomandaFatica(f: e["fatica"]) }
        }
        .padding(.leading, 14).padding(.trailing, 4).padding(.vertical, 8).background(RoundedRectangle(cornerRadius: Misura.carta, style: .continuous).fill(Color.superficie))
    }
    @ViewBuilder private var numero: some View {
        let fatto = e["forma"] == "fatta" || e["esito"] == "completata"
        ZStack {
            if fatto { Circle().fill(Color.lime); Image(systemName: "checkmark").font(.footnote.weight(.black)).foregroundStyle(Color.suLime) }
            else if e["esito"] == "saltata" { Circle().fill(Color.riempi); Image(systemName: "minus").font(.footnote.weight(.bold)).foregroundStyle(Color.testo2) }
            else if e["esito"] == "parziale" { Circle().stroke(Color.parziale, lineWidth: 3).padding(1.5); Text("\(e["posizione"].intero ?? 0)") }
            else { Circle().fill(Color.riempi); Text("\(e["posizione"].intero ?? 0)") }
        }
        .font(.system(.footnote, design: .rounded).weight(.bold)).frame(width: 30, height: 30).accessibilityHidden(true)
    }

    private var aperto: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 0) {
                VStack(alignment: .leading, spacing: 3) {
                    if let s = e["superset"]["etichetta"].testo { Text([s, e["superset"]["testo"].testo].compactMap { $0 }.joined(separator: " · ")).font(.footnote.weight(.semibold)).foregroundStyle(Color.gym) }
                    Button { tocca(e["info"].esiste ? e["info"] : e["chiudi"]) } label: { HStack(alignment: .firstTextBaseline, spacing: 6) { Text(e["nome"].testo ?? "").font(.system(.title3, design: .rounded).weight(.bold)).multilineTextAlignment(.leading); if e["info"].esiste { Image(systemName: "info.circle").font(.subheadline).foregroundStyle(Color.testo2) } } }.buttonStyle(.plain).accessibilityHint("Mostra come si esegue")
                    if let a = e["alPostoDi"].testo { Text(a).font(.footnote).foregroundStyle(Color.testo2) }
                    if let t = e["piano"].testo { Text(t).font(.subheadline).foregroundStyle(Color.testo2) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if e["chiudi"].esiste { TastoIcona(icona: "su", nome: "Chiudi \(e["nome"].testo ?? "")") { tocca(e["chiudi"]) } }
                TastoIcona(icona: "menu", nome: "Altre azioni: \(e["nome"].testo ?? "")") { tocca(e["menu"]) }
            }
            if let u = e["ultimaVolta"]["testo"].testo { HStack(alignment: .firstTextBaseline, spacing: 6) { Image(systemName: "clock.arrow.circlepath"); Text(u).foregroundStyle(Color.testo); Text(e["ultimaVolta"]["quando"].testo ?? "") }.font(.footnote).foregroundStyle(Color.testo2).accessibilityElement(children: .combine).accessibilityLabel("L'ultima volta, \(e["ultimaVolta"]["quando"].testo ?? ""): \(u)") }
            if let n = e["mia"].testo { Label(n, systemImage: "note.text").font(.footnote).foregroundStyle(Color.testo2) }
            if let c = e["criterio"].testo { Text(c).font(.footnote).foregroundStyle(Color.testo2) }
            if let t = e["saltato"].testo { Text(t).font(.subheadline).foregroundStyle(Color.testo2) }
            if e["chiedeCambio"].esiste { Bottone(b: ["etichetta": e["chiedeCambio"]["testo"], "azione": e["chiedeCambio"]["azione"], "piccolo": true]) }
            let serie = e["serie"].voci
            if !serie.isEmpty { VStack(spacing: 6) { ForEach(serie) { RigaSerie(s: $0.j); if pannello.esiste, $0.j["attiva"].acceso { PannelloSerie(p: pannello, compatto: false).padding(12).background(Color.superficie2, in: RoundedRectangle(cornerRadius: 18, style: .continuous)) } } } }
            if let c = e["confronto"].testo { Text(c).font(.footnote).foregroundStyle(Color.testo2) }
            let b: [Json] = [e["riprendi"].esiste ? ["etichetta": "Riprendi l'esercizio", "azione": e["riprendi"], "piccolo": true] : .nullo, e["nuova"].esiste ? ["etichetta": "Serie", "icona": "piu", "nome": "Aggiungi una serie", "azione": e["nuova"], "piccolo": true] : .nullo, e["riscalda"].esiste ? ["etichetta": "Riscaldamento", "icona": "piu", "nome": "Aggiungi un riscaldamento", "azione": e["riscalda"], "piccolo": true] : .nullo].filter(\.esiste)
            if !b.isEmpty { Bottoni(voci: Json.lista(b).voci) }
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: Misura.carta, style: .continuous).fill(Color.superficie).overlay { if e["corrente"].acceso { RoundedRectangle(cornerRadius: Misura.carta, style: .continuous).strokeBorder(Color.anelloGym.opacity(0.55), lineWidth: 1.5) } })
    }
}

private struct RigaSerie: View {
    let s: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        let attiva = s["attiva"].acceso, fatta = s["fatta"].acceso
        Button { tocca(s["azione"]) } label: {
            HStack(spacing: 12) {
                ZStack {
                    Circle().fill(fatta ? Color.lime : .clear).overlay { if !fatta { Circle().strokeBorder(attiva ? Color.anelloGym : .testo3, lineWidth: 2) } }
                    if fatta && !s["riscaldamento"].acceso { Image(systemName: "checkmark").font(.caption.weight(.black)) } else { Text(s["segno"].testo ?? "") }
                }
                .font(.system(.footnote, design: .rounded).weight(.bold)).foregroundStyle(fatta ? Color.suLime : .testo).frame(width: 28, height: 28)
                Text(s["testo"].testo ?? "").font(.system(.body, design: .rounded).weight(attiva ? .bold : .medium)).monospacedDigit().foregroundStyle(s["lasciata"].acceso ? Color.testo3 : .testo).multilineTextAlignment(.leading)
                Spacer(minLength: 4)
                if let d = s["dettagli"].testo { Text(d).font(.footnote).foregroundStyle(Color.testo2).multilineTextAlignment(.trailing) }
            }
            .padding(.horizontal, 10).frame(minHeight: 46).background(attiva ? Color.riempi : .clear, in: RoundedRectangle(cornerRadius: 14, style: .continuous)).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(s["nome"].testo ?? "").accessibilityAddTraits(attiva ? .isSelected : [])
    }
}

private struct DomandaFatica: View {
    let f: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(f["titolo"].testo ?? f["nome"].testo ?? "").font(.footnote.weight(.semibold)).foregroundStyle(Color.testo2)
            HStack(spacing: 6) {
                ForEach(f["opzioni"].lista.compactMap(\.numero), id: \.self) { n in
                    let si = f["numero"].numero == n
                    Button { tocca(f["azione"], .numero(n)) } label: { Text(Numeri.scrivi(n)).font(.system(.body, design: .rounded).weight(.semibold)).frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(si ? Color.fondo : .testo).background(si ? Color.testo : .riempi, in: Capsule()) }.buttonStyle(.plain).accessibilityAddTraits(si ? .isSelected : [])
                }
            }
        }
        .sensoryFeedback(.selection, trigger: f["numero"])
    }
}

// MARK: - La serie da fare

struct PannelloSerie: View {
    let p: Json
    let compatto: Bool
    @Environment(\.tocca) private var tocca
    @State private var bloccata = false
    @FocusState private var campo: String?

    var body: some View {
        VStack(spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                VStack(alignment: .leading, spacing: 1) {
                    if compatto { Text(p["esercizio"].testo ?? "").font(.subheadline.weight(.semibold)).lineLimit(1) }
                    Text([p["nome"].testo, p["sotto"].testo].compactMap { $0 }.joined(separator: " · ")).font(.footnote).foregroundStyle(Color.testo2)
                }
                Spacer(minLength: 4)
                if let o = p["obiettivo"]["valore"].testo { obiettivo(o) }
            }
            if !p["obiettivo"]["valore"].esiste, let t = p["obiettivo"]["testo"].testo { domanda(t) }
            if let n = p["nota"].testo { Text(n).font(.footnote).foregroundStyle(Color.testo2).frame(maxWidth: .infinity, alignment: .leading) }
            if p["tenuta"].esiste { TenutaInCorso(t: p["tenuta"]) } else { valori }
            if let d = p["dischi"].testo { Text(d).font(.footnote).foregroundStyle(Color.testo2).frame(maxWidth: .infinity, alignment: .leading).accessibilityLabel("Dischi: \(d)") }
            if let c = p["corpo"].testo, p["altro"]["aperto"].acceso { Text(c).font(.footnote).foregroundStyle(Color.testo2).frame(maxWidth: .infinity, alignment: .leading) }
            if p["fatica"]["aperta"].acceso { DomandaFatica(f: p["fatica"]) }
            if p["altro"]["aperto"].acceso { altro }
            HStack(spacing: 0) {
                extra(p["fatica"]["etichetta"].testo ?? "Fatica", "cronometro", p["fatica"]["apri"])
                if p["lati"].esiste { extra(p["lati"]["etichetta"].testo ?? "", p["lati"]["icona"].testo ?? "dividi", p["lati"]["azione"]) }
                if p["copia"].esiste { extra("Copia", "copia", p["copia"]["azione"], nome: p["copia"]["nome"].testo) }
                extra("Altro", "menu", p["altro"]["apri"])
            }
            comandi
            if let t = p["poi"].testo { Text(t).font(.footnote).foregroundStyle(Color.testo2) }
        }
        .toolbar { if compatto { ToolbarItemGroup(placement: .keyboard) { Button("Chiudi") { campo = nil }; Spacer(); if p["fatto"].esiste { Button("Fatta") { campo = nil; fatta() }.fontWeight(.bold) } } } }
    }
    // «Prossime serie» e «Solo per oggi» (correzione dopo la prima serie) si leggono per esteso; per l'obiettivo basta il bersaglio.
    private func dettoObiettivo(_ o: String) -> String { let t = p["obiettivo"]["titolo"].testo ?? "Obiettivo"; return t == "Obiettivo" ? o : "\(t): \(o)" }
    private func obiettivo(_ o: String) -> some View {
        HStack(spacing: 2) {
            Button { tocca(p["obiettivo"][p["obiettivo"]["applica"].esiste ? "applica" : "perche"]) } label: {
                HStack(spacing: 5) { Image(systemName: p["obiettivo"]["gia"].acceso ? "checkmark" : "target"); Text(dettoObiettivo(o)).monospacedDigit() }.font(.system(.subheadline, design: .rounded).weight(.semibold)).foregroundStyle(Color.gym).padding(.horizontal, 12).frame(minHeight: 36).background(Color.luceGym.opacity(0.18), in: Capsule())
            }
            .buttonStyle(.plain).accessibilityLabel("\(p["obiettivo"]["titolo"].testo ?? "Obiettivo") \(o)\(p["obiettivo"]["applica"].esiste ? ": tocca per scriverlo nelle serie" : "")")
            if p["obiettivo"]["perche"].esiste { Button { tocca(p["obiettivo"]["perche"]) } label: { Image(systemName: "info.circle").foregroundStyle(Color.testo2).frame(width: 36, height: 44) }.buttonStyle(.plain).accessibilityLabel("Perché questo obiettivo") }
        }
    }
    private func domanda(_ t: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(t).font(.footnote).foregroundStyle(Color.testo2)
            if p["obiettivo"]["opzioni"].esiste { HStack(spacing: 6) { ForEach(p["obiettivo"]["opzioni"].voci) { o in Button(o.j["etichetta"].testo ?? "") { tocca(p["obiettivo"]["rispondi"], .numero(Double(o.i))) }.buttonStyle(StilePulsante(stile: "secondario", piccolo: true)) } } }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    private var valori: some View {
        VStack(spacing: 8) {
            ForEach(p["gruppi"].voci) { g in
                HStack(spacing: 8) {
                    if let t = g.j["titolo"].testo { Text(t).font(.footnote.weight(.semibold)).foregroundStyle(Color.testo2).frame(width: 52, alignment: .leading) }
                    ForEach(g.j["campi"].voci) { c in ValoreSerie(c: c.j, campo: $campo, stretto: g.j["titolo"].esiste && g.j["campi"].lista.count > 1) { tocca(c.j["azione"], $0) } }
                }
            }
        }
    }
    private func extra(_ t: String, _ i: String, _ a: Json, nome: String? = nil) -> some View {
        Button { tocca(a) } label: { HStack(spacing: 5) { Icona(nome: i); Text(t).lineLimit(1).minimumScaleFactor(0.8) }.font(.footnote.weight(.semibold)).foregroundStyle(Color.testo2).frame(maxWidth: .infinity, minHeight: 40).contentShape(Rectangle()) }.buttonStyle(.plain).accessibilityLabel(nome ?? t)
    }
    private var altro: some View {
        let a = p["altro"]
        return VStack(spacing: 8) {
            Nota(b: ["valore": a["nota"], "segnaposto": "Nota della serie", "azione": a["scriviNota"], "max": 200])
            if a["qualita"].esiste { Segmenti(b: ["nome": "Qualità", "opzioni": a["qualita"]["opzioni"], "azione": a["qualita"]["azione"]]) }
            Bottoni(voci: Json.lista([["etichetta": .testo(a["disagio"].acceso ? "Togli disagio" : "Segna disagio"), "azione": a["segnaDisagio"], "piccolo": true], a["nonRiscaldamento"].esiste ? ["etichetta": "Non è un riscaldamento", "azione": a["nonRiscaldamento"], "piccolo": true] : .nullo, ["etichetta": "Togli", "icona": "cestino", "stile": "pericolo", "nome": "Togli la serie", "azione": a["togli"], "piccolo": true]].filter(\.esiste)).voci)
        }
    }
    private var comandi: some View {
        HStack(spacing: 8) {
            if p["avvia"].esiste, !p["tenuta"].esiste { Bottone(b: ["etichetta": "Avvia", "icona": "cronometro", "stile": "principale", "nome": "Avvia il conto alla rovescia", "azione": p["avvia"]]) }
            if p["fatto"].esiste {
                Button { campo = nil; fatta() } label: { HStack(spacing: 7) { Icona(nome: "spunta"); Text("Fatta") } }.buttonStyle(StilePulsante(stile: p["avvia"].esiste && !p["tenuta"].esiste ? "secondario" : "principale")).disabled(bloccata).accessibilityIdentifier("fatta").accessibilityLabel("Fatta: \(p["nome"].testo ?? "")")
            }
            if p["nonFatta"].esiste { Bottone(b: ["etichetta": "Segna non fatta", "azione": p["nonFatta"]]) }
            if p["ok"].esiste { Bottone(b: ["etichetta": "Ok", "stile": "principale", "azione": p["ok"]]) }
        }
    }
    // due tocchi veloci non segnano due serie
    private func fatta() { guard !bloccata else { return }; bloccata = true; tocca(p["fatto"]); Task { try? await Task.sleep(for: .milliseconds(450)); bloccata = false } }
}

/// Carico, ripetizioni o durata: «−», il numero che si può scrivere, «+».
private struct ValoreSerie: View {
    let c: Json
    let campo: FocusState<String?>.Binding
    let stretto: Bool
    let cambia: (Json) -> Void
    @State private var testo = ""
    /// L'ultimo valore mandato: scrivendo in fretta quello della pagina è ancora il precedente.
    @State private var mandato: Json?
    private var chiave: String { c["chiave"].testo ?? "" }
    private var n: Double? { c["numero"].numero }
    var body: some View {
        HStack(spacing: 0) {
            tasto("minus", "Meno", -1)
            VStack(spacing: -2) {
                TextField(c["segnaposto"].testo ?? "—", text: $testo).keyboardType(c["dec"].acceso ? .decimalPad : .numberPad).multilineTextAlignment(.center).focused(campo, equals: chiave)
                    .font(.system(stretto ? .title3 : .title2, design: .rounded).weight(.bold)).monospacedDigit().minimumScaleFactor(0.5).accessibilityLabel(c["nome"].testo ?? "").accessibilityIdentifier("campo-\(chiave)")
                Text(c["unita"].testo ?? "").font(.caption).foregroundStyle(Color.testo2).accessibilityHidden(true)
            }
            .contentShape(Rectangle()).onTapGesture { campo.wrappedValue = chiave }
            tasto("plus", "Più", 1)
        }
        .frame(maxWidth: .infinity, minHeight: 58).background(Color.riempi, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .onChange(of: c, initial: true) { mandato = nil; if campo.wrappedValue != chiave { testo = n.map(Numeri.scrivi) ?? "" } }
        .onChange(of: testo) { _, t in guard campo.wrappedValue == chiave else { return }; let v: Json; if t.isEmpty { v = .nullo } else if let x = Numeri.leggi(t), x >= 0 { v = .numero(x) } else { return }; if v != mandato ?? n.map(Json.numero) ?? .nullo { mandato = v; cambia(v) } }
        .onChange(of: campo.wrappedValue) { if campo.wrappedValue != chiave { testo = n.map(Numeri.scrivi) ?? "" } }
    }
    private func tasto(_ s: String, _ l: String, _ verso: Double) -> some View {
        Button { let passo = c["passo"].numero ?? 1; let v = max(0, (mandato?.numero ?? n ?? c["segnaposto"].testo.flatMap(Numeri.leggi) ?? 0) + verso * passo); mandato = .numero(v); testo = Numeri.scrivi(v); cambia(.numero(v)) } label: { Image(systemName: s).font(.body.weight(.bold)).frame(width: stretto ? 36 : 46, height: 58).contentShape(Rectangle()) }
            .buttonStyle(.plain).buttonRepeatBehavior(.enabled).accessibilityLabel("\(l) \(c["nome"].testo ?? "")").sensoryFeedback(.selection, trigger: n)
    }
}

/// Una serie a tempo: preparati, tenuta, cambio lato. Il conto parte dagli orari, quindi resta giusto anche dopo il blocco schermo.
private struct TenutaInCorso: View {
    let t: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        let inizio = t["inizio"].data ?? .now; let passi = t["passi"].lista; let tot = passi.reduce(0) { $0 + ($1["sec"].numero ?? 0) }
        TimelineView(.periodic(from: inizio, by: 0.25)) { x in
            let (i, resta) = posto(passi, x.date.timeIntervalSince(inizio)); let q = passi.indices.contains(i) ? passi[i] : .nullo; let lavoro = q["lavoro"].acceso
            VStack(spacing: 4) {
                Text(fase(q, resta)).font(.subheadline.weight(.semibold)).foregroundStyle(lavoro ? Color.gym : .testo2)
                Text(Numeri.tempo(resta.rounded(.up))).font(.system(size: 52, weight: .bold, design: .rounded)).monospacedDigit().contentTransition(.numericText(countsDown: true)).foregroundStyle(lavoro ? Color.gym : .testo)
                Capsule().fill(Color.riempi).frame(height: 6).overlay(alignment: .leading) { GeometryReader { g in Capsule().fill(Color.lime).frame(width: g.size.width * CGFloat(1 - resta / max(q["sec"].numero ?? 1, 1))) } }
            }
            .sensoryFeedback(.impact(weight: .heavy), trigger: i).accessibilityElement(children: .combine)
        }
        .task(id: t["inizio"]) { try? await Task.sleep(for: .seconds(max(0, inizio.addingTimeInterval(tot).timeIntervalSinceNow))); if !Task.isCancelled { tocca(t["finita"]) } }
        Bottone(b: ["etichetta": "Ferma", "icona": "pausa", "azione": t["ferma"], "piccolo": true])
    }
    private func posto(_ p: [Json], _ passati: Double) -> (Int, Double) {
        var r = max(0, passati); for (i, q) in p.enumerated() { let s = q["sec"].numero ?? 0; if r < s { return (i, s - r) }; r -= s }
        return (p.count - 1, 0)
    }
    /// Contrazioni a ritmo: «Contrai» e «Rilascia» dentro la stessa tenuta.
    private func fase(_ q: Json, _ resta: Double) -> String {
        let nome = q["nome"].testo ?? ""; guard q["lavoro"].acceso, let su = t["ritmo"]["su"].numero, let giu = t["ritmo"]["giu"].numero, su + giu > 0 else { return nome }
        return ((q["sec"].numero ?? 0) - resta).truncatingRemainder(dividingBy: su + giu) < su ? "Contrai" : "Rilascia"
    }
}

// MARK: - Recupero

struct StrisciaRecupero: View {
    let r: Json
    let suono: Bool
    let apri: () -> Void
    @Environment(\.tocca) private var tocca
    var body: some View {
        let fine = r["fine"].data ?? .now; let durata = r["durata"].numero ?? 90
        VStack(spacing: 8) {
            HStack(spacing: 10) {
                Button(action: apri) {
                    TimelineView(.periodic(from: fine, by: 0.5)) { x in
                        let resta = fine.timeIntervalSince(x.date); let finito = resta <= 0
                        HStack(spacing: 12) {
                            Anello(quota: finito ? 1 : resta / max(durata, 1), spessore: 5, tinta: finito ? .positivo : .anelloGym).frame(width: 40, height: 40)
                            VStack(alignment: .leading, spacing: 0) {
                                Text(finito ? "Vai!" : Numeri.tempo(resta.rounded(.up))).font(.system(.title2, design: .rounded).weight(.bold)).monospacedDigit().foregroundStyle(finito ? Color.positivo : .testo)
                                Text(r["poi"].testo.map { "Poi: \($0)" } ?? "Recupero").font(.footnote).foregroundStyle(Color.testo2).lineLimit(1)
                            }
                        }
                        .accessibilityElement(children: .ignore).accessibilityLabel(finito ? "Recupero finito" : "Recupero: mancano \(Int(resta.rounded(.up))) secondi")
                    }
                    .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                }
                .buttonStyle(.plain).accessibilityHint("Apre il recupero a tutto schermo").accessibilityIdentifier("recupero")
                Button("+15 s") { tocca(r["sposta"], 15) }.buttonStyle(StilePulsante(stile: "secondario", piccolo: true, largo: false)).accessibilityLabel("Aggiungi 15 secondi")
                TastoIcona(icona: "chiudi", nome: "Chiudi il recupero", tinta: .testo) { tocca(r["chiudi"]) }
            }
            if r["fatica"].esiste { DomandaFatica(f: r["fatica"]) }
            if r["annulla"].esiste { Annulla(a: r["annulla"]) }
        }
    }
}

/// «Serie 2 fatta · Annulla», per pochi secondi.
private struct Annulla: View {
    let a: Json
    @Environment(\.tocca) private var tocca
    @State private var via = false
    var body: some View {
        if !via, (a["fino"].data ?? .distantPast) > .now {
            HStack { Text(a["testo"].testo ?? "").font(.footnote).foregroundStyle(Color.testo2); Spacer(); Button("Annulla") { tocca(a["azione"]) }.font(.footnote.weight(.bold)).foregroundStyle(Color.testo).frame(minHeight: 32) }
                .task(id: a["fino"]) { try? await Task.sleep(for: .seconds(max(0, (a["fino"].data ?? .now).timeIntervalSinceNow))); withAnimation { via = true } }
        }
    }
}

/// Il recupero a tutto schermo: si legge da lontano, con il telefono appoggiato.
struct RecuperoGrande: View {
    let r: Json
    @Environment(\.tocca) private var tocca
    @Environment(\.dismiss) private var chiudi
    var body: some View {
        ScrollView { VStack(spacing: 22) {
            Conto(inizio: (r["fine"].data ?? .now).addingTimeInterval(-(r["durata"].numero ?? 90)), fine: r["fine"].data ?? .now, nome: "Recupero").frame(maxWidth: 320, maxHeight: 320)
            if r["prossima"].esiste {
                VStack(spacing: 4) {
                    Text("Poi").font(.subheadline).foregroundStyle(Color.testo2)
                    Text(r["prossima"]["nome"].testo ?? "").font(.system(.title2, design: .rounded).weight(.bold))
                    Text([r["prossima"]["serie"].testo, r["prossima"]["valori"].testo].compactMap { $0 }.joined(separator: " · ")).font(.body).foregroundStyle(Color.testo2)
                    if let d = r["prossima"]["dischi"].testo { Text(d).font(.footnote).foregroundStyle(Color.testo2) }
                }
                .multilineTextAlignment(.center).accessibilityElement(children: .combine)
            }
            if r["faticaUltima"].esiste { DomandaFatica(f: r["faticaUltima"]) }
            HStack(spacing: 10) {
                Button("−15 s") { tocca(r["sposta"], -15) }.accessibilityLabel("Togli 15 secondi")
                Button("+15 s") { tocca(r["sposta"], 15) }.accessibilityLabel("Aggiungi 15 secondi")
            }
            .buttonStyle(StilePulsante(stile: "secondario"))
            Button("Salta il recupero") { tocca(r["chiudi"]); chiudi() }.buttonStyle(StilePulsante(stile: "testo"))
        }.padding(24).padding(.top, 12) }
        .scrollBounceBehavior(.basedOnSize).onChange(of: r.esiste) { if !r.esiste { chiudi() } }
        .presentationDetents([.large]).presentationDragIndicator(.visible).background(Sfondo(tono: "gym"))
    }
}

struct Conto: View {
    let inizio: Date
    let fine: Date
    let nome: String
    var body: some View {
        TimelineView(.periodic(from: fine, by: 0.2)) { x in
            let resta = fine.timeIntervalSince(x.date); let finito = resta <= 0
            Anello(quota: finito ? 1 : resta / max(fine.timeIntervalSince(inizio), 1), spessore: 18, tinta: finito ? .positivo : .anelloGym)
                .overlay { Text(finito ? "Vai!" : Numeri.tempo(resta.rounded(.up))).font(.system(size: 76, weight: .bold, design: .rounded)).monospacedDigit().minimumScaleFactor(0.4).lineLimit(1).padding(36).foregroundStyle(finito ? Color.positivo : .testo) }
                .aspectRatio(1, contentMode: .fit)
                .accessibilityElement(children: .ignore).accessibilityLabel(finito ? "\(nome): finito" : "\(nome): mancano \(Int(resta.rounded(.up))) secondi")
        }
    }
}

/// Nome, durata e serie fatte nella barra in alto: restano visibili mentre si scorre.
struct TitoloSeduta: View {
    let p: Json
    var body: some View {
        let s = p["seduta"]
        VStack(spacing: 0) {
            Text(p["titolo"].testo ?? "").font(.headline).lineLimit(1)
            if let i = s["iniziata"].data { HStack(spacing: 4) { Text(i, style: .timer); if let n = s["previste"].intero, n > 0 { Text("· \(s["fatte"].intero ?? 0)/\(n) serie") } }.font(.footnote.weight(.medium)).monospacedDigit().foregroundStyle(Color.testo2).lineLimit(1).fixedSize() }
        }
        .dynamicTypeSize(...DynamicTypeSize.xxLarge).accessibilityElement(children: .combine)
    }
}
