import SwiftUI
import Nucleo

/// L'anello di un'attività: pieno se svolta, a metà se parziale, tratteggiato se prevista, con un punto interrogativo se è passata senza esito, vuoto con una riga se saltata.
struct Segno: View {
    let segni: [Json]
    var lato: CGFloat = 34
    var body: some View {
        ZStack {
            if segni.isEmpty { Circle().fill(Color.riempi).frame(width: 5, height: 5) }
            // al massimo due anelli, uno dentro l'altro: la palestra fuori
            ForEach(Array(segni.prefix(2).enumerated()), id: \.offset) { i, s in anello(s).padding(CGFloat(i) * lato * 0.19) }
        }
        .frame(width: lato, height: lato).accessibilityHidden(true)
    }
    @ViewBuilder private func anello(_ s: Json) -> some View {
        let w = lato * 0.13; let c = s["tipo"] == "gym" ? Color.anelloGym : Color.tinta(s["tipo"].testo) ?? .testo2
        ZStack {
            switch s["forma"].testo {
            case "pieno": Circle().stroke(c, lineWidth: w)
            case "partial":
                Circle().stroke(c.opacity(0.25), lineWidth: w)
                Circle().trim(from: 0, to: 0.5).stroke(c, style: StrokeStyle(lineWidth: w, lineCap: .round)).rotationEffect(.degrees(-90))
            case "planned", "previsto": Circle().stroke(c, style: StrokeStyle(lineWidth: w * 0.55, lineCap: .round, dash: [lato * 0.07, lato * 0.13]))
            case "aperto":
                Circle().stroke(Color.parziale, style: StrokeStyle(lineWidth: w * 0.55, lineCap: .round, dash: [lato * 0.07, lato * 0.13]))
                Image(systemName: "questionmark").font(.system(size: lato * 0.36, weight: .heavy, design: .rounded)).foregroundStyle(Color.parziale)
            case "skip", "saltata":
                Circle().stroke(Color.testo3, lineWidth: w * 0.5)
                Rectangle().fill(Color.testo3).frame(width: lato * 0.45, height: 2).rotationEffect(.degrees(-45))
            default: Circle().stroke(c.opacity(0.35), lineWidth: w * 0.6)
            }
        }
        .padding(w / 2)
    }
    static var legenda: some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(
                [
                    ("pieno", "Svolta"), ("partial", "Parziale: qualche serie non è stata fatta"), ("planned", "Prevista"),
                    ("aperto", "Da registrare: è passata e non ha un esito"), ("skip", "Saltata")
                ], id: \.0
            ) { f, t in
                HStack(spacing: 14) {
                    Segno(segni: [["tipo": "gym", "forma": .testo(f)]], lato: 30); Text(t)
                }
            }
            Divider()
            ForEach(
                [
                    ("gym", "Palestra"), ("ultimate", "Ultimate"), ("corsa", "Corsa"), ("torneo", "Partita o torneo"), ("riposo", "Riposo"),
                    ("test", "Test atletici")
                ], id: \.0
            ) { f, t in
                HStack(spacing: 14) {
                    Segno(segni: [["tipo": .testo(f), "forma": "pieno"]], lato: 30); Text(t)
                }
            }
        }
        .font(.body).carta()
    }
}

/// La settimana di Oggi: quante sedute e un anello per giorno.
struct Settimana: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            // gli anelli dei giorni dicono già quanto è fatto: qui basta il conto
            if let t = b["testo"].testo {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(t).font(.headline); Spacer(minLength: 0); if let s = b["sotto"].testo { Text(s).font(.footnote).foregroundStyle(Color.testo2) }
                }.accessibilityElement(children: .combine)
            }
            HStack(spacing: 2) {
                ForEach(b["giorni"].voci) { g in
                    let oggi = g.j["oggi"].acceso; let scelto = g.j["scelto"].acceso
                    Button {
                        tocca(g.j["azione"])
                    } label: {
                        VStack(spacing: 6) {
                            Text(["L", "M", "M", "G", "V", "S", "D"][min(g.i, 6)]).font(.caption.weight(.semibold)).foregroundStyle(
                                oggi ? Color.testo : .testo2)
                            Segno(segni: g.j["segni"].lista, lato: 34)
                            Text("\(g.j["numero"].intero ?? 0)").font(.system(.footnote, design: .rounded).weight(oggi ? .bold : .medium)).foregroundStyle(
                                oggi ? Color.suLime : .testo2
                            ).padding(.horizontal, 7).padding(.vertical, 2).background { if oggi { Capsule().fill(Color.lime) } }
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 4).background { if scelto { RoundedRectangle(cornerRadius: 14).fill(Color.riempi) } }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain).accessibilityLabel(g.j["descrizione"].testo ?? "").accessibilityAddTraits(scelto ? .isSelected : [])
                }
            }
            .dynamicTypeSize(...DynamicTypeSize.xLarge)  // sette colonne: oltre, i numeri andrebbero a capo (i nomi per esteso li legge VoiceOver)
            if let n = b["nota"].testo { Text(n).font(.footnote).foregroundStyle(Color.testo2) }
        }
        .carta()
    }
}

struct Anello: View {
    let quota: Double
    var spessore: CGFloat = 8
    var tinta = Color.anelloGym
    var body: some View {
        ZStack {
            Circle().stroke(tinta.opacity(0.2), lineWidth: spessore)
            Circle().trim(from: 0, to: min(1, max(0, quota))).stroke(tinta, style: StrokeStyle(lineWidth: spessore, lineCap: .round)).rotationEffect(
                .degrees(-90)
            ).animation(.snappy, value: quota)
        }
        .padding(spessore / 2)
    }
}

struct Mese: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        VStack(spacing: 10) {
            Passo(b: b)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 7), spacing: 4) {
                ForEach(Array(["L", "M", "M", "G", "V", "S", "D"].enumerated()), id: \.offset) {
                    Text($1).font(.caption.weight(.semibold)).foregroundStyle(Color.testo2).accessibilityHidden(true)
                }
                ForEach(b["giorni"].voci) { giorno($0.j) }
            }
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)  // sette colonne: oltre, i numeri andrebbero a capo; il giorno scelto è scritto per intero sotto
        }
        .carta(bordo: 12)
        .contentShape(Rectangle())
        .gesture(
            DragGesture(minimumDistance: 40).onEnded {
                if abs($0.translation.width) > 2 * abs($0.translation.height) { tocca(b[$0.translation.width < 0 ? "dopo" : "prima"]) }
            })
    }
    private func giorno(_ g: Json) -> some View {
        let oggi = g["oggi"].acceso; let scelto = g["scelto"].acceso
        return Button {
            tocca(g["azione"])
        } label: {
            VStack(spacing: 3) {
                Text("\(g["numero"].intero ?? 0)").font(.system(.footnote, design: .rounded).weight(oggi || scelto ? .bold : .medium)).foregroundStyle(
                    oggi ? Color.suLime : .testo
                ).padding(.horizontal, 7).padding(.vertical, 2).background { if oggi { Capsule().fill(Color.lime) } }
                Segno(segni: g["segni"].lista, lato: 28)
                HStack(spacing: 0) {
                    ForEach(g["fasce"].voci) { f in
                        UnevenRoundedRectangle(
                            topLeadingRadius: f.j["inizio"].acceso ? 2 : 0, bottomLeadingRadius: f.j["inizio"].acceso ? 2 : 0,
                            bottomTrailingRadius: f.j["fine"].acceso ? 2 : 0, topTrailingRadius: f.j["fine"].acceso ? 2 : 0
                        ).fill(Color.tinta(f.j["tinta"].testo) ?? .testo2).padding(.leading, f.j["inizio"].acceso ? 5 : 0).padding(
                            .trailing, f.j["fine"].acceso ? 5 : 0)
                    }
                }.frame(height: 4)
            }
            .padding(.vertical, 4).frame(maxWidth: .infinity, minHeight: 62).background {
                if scelto { RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.riempi) }
            }.opacity(g["nelMese"].acceso ? 1 : 0.35).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(g["descrizione"].testo ?? "").accessibilityAddTraits(scelto ? .isSelected : [])
    }
}

/// «‹ Dicembre 2026 ›»
struct Passo: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        HStack(spacing: 0) {
            Text(b["titolo"].testo ?? "").font(.title3.weight(.bold)).accessibilityAddTraits(.isHeader).padding(.leading, 6)
            Spacer()
            if b["oggi"].esiste {
                Button("Oggi") { tocca(b["oggi"]) }.font(.subheadline.weight(.semibold)).foregroundStyle(Color.testo).frame(minWidth: 44, minHeight: 44)
            }
            TastoIcona(icona: "indietro", nome: "Prima", tinta: .testo) { tocca(b["prima"]) }
            TastoIcona(icona: "avanti", nome: "Dopo", tinta: .testo) { tocca(b["dopo"]) }
        }
    }
}

// MARK: - Oggi

/// La card in cima a Oggi: la seduta del giorno, o che cosa è successo.
struct Principale: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View { if b["genere"] == "riposo" { riposo } else { piena } }

    /// Un giorno senza palestra occupa poco: che giorno è, che cosa viene dopo e i due comandi utili.
    private var riposo: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Tondo(icona: "luna", tinta: "riposo", quadro: nil)
                VStack(alignment: .leading, spacing: 2) {
                    Text(b["titolo"].testo ?? "").font(.title3.weight(.bold))
                    if let t = b["testo"].testo { Text(t).font(.subheadline).foregroundStyle(Color.testo2) }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
            .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
            if b["comando"].esiste || b["altro"].esiste {
                HStack(spacing: 8) {
                    if b["altro"].esiste { Button("Vedi la seduta") { tocca(b["altro"]) }.buttonStyle(StilePulsante(stile: "secondario", piccolo: true)) }
                    if b["comando"].esiste {
                        Button("Anticipa a oggi") { tocca(b["azione"]) }.buttonStyle(StilePulsante(stile: "secondario", piccolo: true)).accessibilityLabel(
                            b["comando"].testo ?? ""
                        ).accessibilityIdentifier("comando-principale")
                    }
                }
            }
        }
        .carta()
    }
    private var piena: some View {
        let genere = b["genere"].testo ?? ""
        return VStack(alignment: .leading, spacing: 14) {
            Testata(b: [
                "icona": .testo(genere == "fatto" ? "spunta" : genere == "saltata" ? "salta" : "schede"), "titolo": b["titolo"],
                "tinta": .testo(genere == "saltata" ? "altro" : "gym"), "quando": b["quando"]
            ])
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    if let n = b["nome"].testo { Text(n).font(.system(.title, design: .rounded).weight(.bold)).fixedSize(horizontal: false, vertical: true) }
                    if let e = b["esercizi"].intero {
                        Text([e == 1 ? "1 esercizio" : "\(e) esercizi", b["minuti"].intero.map { "≈ \($0) min" }].compactMap { $0 }.joined(separator: " · "))
                            .font(.subheadline).foregroundStyle(Color.testo2)
                    }
                    if let t = b["testo"].testo { Text(t).font(.subheadline).foregroundStyle(Color.testo2) }
                    if let m = b["scopo"].testo { Text(m).font(.footnote).foregroundStyle(Color.testo2) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if b["muscoli"].esiste { FiguraMuscoli(b: ["gradini": b["muscoli"], "piccola": true]) }
            }
            if let i = b["inizio"].testo {
                Text("Si comincia da: \(i)").font(.subheadline).foregroundStyle(Color.testo2).fixedSize(horizontal: false, vertical: true)
            }
            let righe = b["obiettivi"].voci
            if !righe.isEmpty {
                VStack(spacing: 8) {
                    ForEach(righe) { r in
                        HStack(alignment: .firstTextBaseline, spacing: 12) {
                            Text(r.j["nome"].testo ?? "").font(.subheadline); Spacer(minLength: 4)
                            Text(r.j["valore"].testo ?? "").font(.system(.subheadline, design: .rounded).weight(.semibold)).monospacedDigit()
                                .multilineTextAlignment(.trailing)
                        }.accessibilityElement(children: .combine)
                    }
                    if let n = b["altri"].intero, n > 0 {
                        Text(n == 1 ? "e un altro esercizio" : "e altri \(n) esercizi").font(.footnote).foregroundStyle(Color.testo2).frame(
                            maxWidth: .infinity, alignment: .leading)
                    }
                }
            }
            if b["comando"].esiste {
                Button {
                    tocca(b["azione"])
                } label: {
                    HStack(spacing: 7) {
                        if genere == "seduta" { Icona(nome: "play") }; Text(b["comando"].testo ?? "")
                    }
                }.buttonStyle(StilePulsante(stile: genere == "seduta" ? "principale" : "secondario")).accessibilityIdentifier("comando-principale")
            }
            if b["altro"].esiste { Button("Vedi la seduta") { tocca(b["altro"]) }.buttonStyle(StilePulsante(stile: "testo", piccolo: true)) }
            if let n = b["nota"].testo { Text(n).font(.footnote).foregroundStyle(Color.testo2) }
        }
        .cartaPrincipale()
    }
}

struct InCorso: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Testata(b: ["icona": "play", "titolo": "Seduta in corso", "tinta": "gym", "quando": b["quando"]])
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(b["nome"].testo ?? "").font(.system(.title2, design: .rounded).weight(.bold))
                    Text(b["testo"].testo ?? "").font(.subheadline).foregroundStyle(Color.testo2)
                    if let s = b["sotto"].testo { Text(s).font(.footnote).foregroundStyle(Color.testo2) }
                }
                Spacer(minLength: 0)
                Anello(quota: b["quota"].numero ?? 0, spessore: 8).frame(width: 64, height: 64).overlay {
                    Text("\(Int(((b["quota"].numero ?? 0) * 100).rounded()))%").font(.system(.footnote, design: .rounded).weight(.bold)).monospacedDigit()
                }.accessibilityHidden(true)
            }
            Button {
                tocca(b["azione"])
            } label: {
                HStack(spacing: 7) {
                    Icona(nome: "play"); Text("Riprendi")
                }
            }.buttonStyle(StilePulsante(stile: "principale")).accessibilityIdentifier("riprendi")
        }
        .cartaPrincipale()
    }
}

struct Suggerimento: View {
    let b: Json
    @Environment(\.tocca) private var tocca
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 6) {
                Icona(nome: b["attenzione"].acceso ? "attenzione" : "lampadina").font(.body.weight(.semibold)).foregroundStyle(
                    Color.tinta(b["attenzione"].acceso ? "attenzione" : "tempo")!
                ).frame(width: 24).padding(.top, 2)
                VStack(alignment: .leading, spacing: 4) {
                    Text(b["titolo"].testo ?? "").font(.body.weight(.semibold))
                    if let t = b["testo"].testo { Text(t).font(.subheadline).foregroundStyle(Color.testo2) }
                }.fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                Info(titolo: b["titolo"].testo ?? "", testi: b["info"].testi)
                if b["chiudi"].esiste {
                    Button {
                        tocca(b["chiudi"])
                    } label: {
                        Image(systemName: "xmark").font(.footnote.weight(.bold)).foregroundStyle(Color.testo2).frame(width: 32, height: 32).contentShape(
                            Rectangle().inset(by: -6))
                    }.buttonStyle(.plain).accessibilityLabel("Chiudi il suggerimento")
                }
            }
            if b["bottoni"].esiste { Bottoni(voci: b["bottoni"].voci) }
        }
        .carta()
    }
}
