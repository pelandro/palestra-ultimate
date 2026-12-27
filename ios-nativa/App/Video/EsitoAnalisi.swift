import Nucleo
import SwiftUI

/// I risultati: prima quanto fidarsi e che cosa fare, poi i numeri, il video con ciò che si è misurato, come ti sei mosso, le ripetizioni una per
/// una e che cosa farne del filmato.
struct EsitoAnalisi: View {
    @ObservedObject var m: ModelloAnalisi
    let come: Come
    var confronta: (() -> Void)?
    var tolto: () -> Void = {}
    /// Non è osservato qui: il tempo che scorre ridisegna solo il video e il grafico, non tutta la pagina.
    @StateObject private var porta = Porta()
    private var l: Lettore { porta.l }
    @MainActor private final class Porta: ObservableObject { let l = Lettore() }
    @State private var scelta: Double?
    @State private var aperta: Double?
    @State private var spiega = false
    @State private var chiede: Domanda?
    @FocusState private var scrive: Bool
    private enum Domanda: Identifiable { case soloRisultati, elimina; var id: Self { self } }

    /// Una ripetizione, con ciò che ne dicono il bilanciere e il corpo.
    private struct Voce: Identifiable { let n: Int, tratto: TrattoVideo, barra: Ripetizione?, corpo: RipetizioneCorpo?; var id: Double { tratto.inizio } }
    private var misura: MisuraBilanciere? { m.scheda.misura }
    private var voci: [Voce] {
        let corpo = m.scheda.corpo?.ripetizioni ?? []
        if let barra = misura?.ripetizioni {
            return barra.enumerated().map { i, r in
                let t = TrattoVideo(dal: r.inizio - (r.discesa ?? 0) - (r.sosta ?? 0), inizio: r.inizio, fine: r.fine)
                return Voce(n: i + 1, tratto: t, barra: r, corpo: corpo.first { abs($0.inizio - r.inizio) < 0.02 })
            }
        }
        return corpo.enumerated().map { i, r in Voce(n: i + 1, tratto: TrattoVideo(dal: r.dal, inizio: r.inizio, fine: r.fine), barra: nil, corpo: r) }
    }
    private var buone: [Ripetizione] { misura?.ripetizioni.filter(\.certa) ?? [] }
    /// Nei lavori di potenza conta la velocità massima di ogni salita, negli altri la media: lo dicono le regole.
    private var picco: Bool { m.esito["picco"].acceso }
    private func valore(_ r: Ripetizione) -> Double { picco ? r.picco : r.media }
    private var massima: Double { buone.map(valore).max() ?? 1 }

    var body: some View {
        let voci = voci
        ScrollViewReader { salta in
            ScrollView {
                VStack(alignment: .leading, spacing: Misura.tra) {
                    fiducia
                    if m.ricordato { stessoDisco }
                    if m.esito["consiglio"].esiste || m.esito["segna"].esiste || m.esito["sforzo"].esiste {
                        ConsiglioVelocita(esito: m.esito, contate: quante(voci.count)) { m.consulta($0, $1) }
                    }
                    numeri(voci)
                    VideoAnalizzato(
                        l: l, dati: m.curve, tratti: voci.map(\.tratto), curve: curve, arrotonda: m.esito["arrotonda"].numero ?? 5, vista: m.dimensioni,
                        video: m.video, scelta: $scelta
                    ).id("video")
                    movimento(voci) { t in
                        l.vai(t); withAnimation { salta.scrollTo("video", anchor: .top) }
                    }
                    ripetizioni(voci)
                    TitoloParte("Carico e video")
                    file
                }.padding(Misura.bordo)
            }
        }
        .scrollDismissesKeyboard(.interactively).accessibilityIdentifier("esito")
        .toolbar {
            ToolbarItem(placement: .primaryAction) { menu }
            ToolbarItemGroup(placement: .keyboard) {
                Spacer();
                Button("Fine") {
                    scrive = false; m.salvaPeso()
                }
            }
        }
        .onAppear { if let u = m.url { l.apri(u) } }.onDisappear { l.ferma() }
        .onChange(of: m.leggera) { if let u = m.url { l.apri(u) } }
        .onChange(of: scelta) {
            let t = voci.first { $0.id == scelta }?.tratto; l.tratto = t.map { max(0, $0.dal - 0.1)...($0.fine + 0.1) }; if let t { l.vai(max(0, t.dal - 0.1)) }
        }
        .sheet(isPresented: $spiega) { Spiegato(m: m, gruppi: m.esito["affidabilita"].lista).presentationDetents([.medium, .large]) }
        .confirmationDialog(
            chiede == .elimina ? "Eliminare la ripresa?" : "Tenere solo i risultati?",
            isPresented: Binding {
                chiede != nil
            } set: {
                if !$0 { chiede = nil }
            }, titleVisibility: .visible, presenting: chiede
        ) { d in
            Button(d == .elimina ? "Elimina video e risultati" : "Elimina il video", role: .destructive) {
                l.ferma(); if d == .elimina { if m.elimina() { tolto() } } else { m.soloRisultati() }
            }
        } message: { d in
            Text(
                d == .elimina
                    ? "Non si può recuperare. I numeri già nel diario dell'esercizio restano: lì si possono togliere a parte."
                    : "Il video non si può recuperare. Numeri, grafici e osservazioni restano, ma non si potrà analizzarlo di nuovo.")
        }
    }
    private func quante(_ n: Int) -> String { "\(n) ripetizion\(n == 1 ? "e" : "i")" }
    private var menu: some View {
        Menu {
            if m.video {
                Button("Analizza di nuovo", systemImage: "scope") {
                    l.ferma(); Task { await m.daCapo() }
                }
            }
            if m.video, let confronta {
                Button("Metti accanto a un'altra", systemImage: "rectangle.split.2x1") {
                    l.ferma(); confronta()
                }
            }
            if let u = m.url { ShareLink(item: u) { Label("Condividi il video", systemImage: "square.and.arrow.up") } }
            Button("Quanto fidarsi", systemImage: "info.circle") { spiega = true }
        } label: {
            Image(systemName: "ellipsis.circle")
        }.accessibilityLabel("Altro")
    }

    // ---- quanto fidarsi, in una riga
    private var fiducia: some View {
        let g = m.esito["affidabilita"].lista, conta = { (s: String) in g.filter { $0["stato"].testo == s }.count }
        let conti = [("misurata", "misurata", "misurate"), ("stimata", "stimata", "stimate"), ("assente", "non disponibile", "non disponibili")]
            .compactMap { s, una, tante in conta(s) > 0 ? "\(conta(s)) \(conta(s) == 1 ? una : tante)" : nil }
        let (simbolo, colore, titolo): (String, Color, String) =
            switch misura?.qualita {
            case .buona: ("checkmark.circle.fill", .positivo, "Misura buona")
            case .discreta: ("circle.lefthalf.filled", .parziale, "Misura discreta")
            case .scarsa: ("exclamationmark.triangle.fill", .pericolo, "Misura scarsa")
            case nil: ("circle.lefthalf.filled", .parziale, "Stima dal corpo, senza velocità")
            }
        return Button {
            spiega = true
        } label: {
            HStack(spacing: 8) {
                Image(systemName: simbolo).foregroundStyle(colore)
                VStack(alignment: .leading, spacing: 1) {
                    Text(titolo).font(.subheadline.weight(.semibold)).foregroundStyle(Color.testo)
                    Text(
                        misura?.qualita == .scarsa
                            ? "Guarda il movimento, ma non usare questi numeri per i confronti."
                            : conti.isEmpty ? "Che cosa si è potuto misurare" : conti.joined(separator: " · ")
                    ).font(.footnote).foregroundStyle(Color.testo2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 4); Image(systemName: "info.circle").foregroundStyle(Color.testo2)
            }.carta(bordo: 14)
        }.buttonStyle(.plain).accessibilityHint("Spiega quanto fidarsi di ogni misura")
    }
    private var stessoDisco: some View {
        HStack(alignment: .firstTextBaseline) {
            Text("Ho seguito lo stesso disco della serie prima.").font(.footnote).foregroundStyle(Color.testo2); Spacer(minLength: 8)
            Button("Cambia") {
                l.ferma(); Task { await m.daCapo() }
            }.buttonStyle(StilePulsante(stile: "testo", piccolo: true, largo: false)).padding(.vertical, -8)
        }
    }

    // ---- i tre numeri
    @ViewBuilder private func numeri(_ voci: [Voce]) -> some View {
        if let misura {
            let cima = buone.map(valore).max(), ultima = misura.ripetizioni.last.flatMap { $0.certa ? valore($0) : nil }
            let calo: Double? = buone.count > 1 ? cima.flatMap { c in ultima.map { max(0, (c - $0) / c) } } : nil
            VStack(alignment: .leading, spacing: 14) {
                Numeri3 {
                    Numero(nome: "Più veloce", valore: cima.map(Cifre.due) ?? "–", unita: "m/s")
                    Numero(nome: "Ultima", valore: ultima.map(Cifre.due) ?? "–", unita: "m/s")
                    Numero(nome: "Calo", valore: calo.map { "\(Int(($0 * 100).rounded()))" } ?? "–", unita: "%")
                }
                if m.esito["fascia"].esiste { FasciaVelocita(f: m.esito["fascia"]) }
                if picco { Text("Qui conta la velocità massima di ogni ripetizione.").font(.footnote).foregroundStyle(Color.testo2) }
            }.carta()
        } else {
            Numeri3 {
                Numero(nome: "Ripetizioni", valore: "\(voci.count)", unita: "")
                Numero(nome: "Salita", valore: Segnale.mediana(voci.compactMap { $0.corpo?.salita }).map(Cifre.uno) ?? "–", unita: "s")
                Numero(nome: "Discesa", valore: Segnale.mediana(voci.compactMap { $0.corpo?.discesa }).map(Cifre.uno) ?? "–", unita: "s")
            }.carta()
        }
    }
    /// In riga; con i testi molto grandi uno sotto l'altro, perché un numero tagliato non è più un numero.
    private struct Numeri3<C: View>: View {
        @ViewBuilder let dentro: C
        @Environment(\.dynamicTypeSize) private var testo
        var body: some View {
            let come =
                testo.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(alignment: .top, spacing: 8))
            come { dentro }
        }
    }
    private struct Numero: View {
        let nome: String, valore: String, unita: String
        @Environment(\.dynamicTypeSize) private var testo
        var body: some View {
            let come =
                testo.isAccessibilitySize
                ? AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 8)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
            come {
                Text(nome).font(.footnote).foregroundStyle(Color.testo2).frame(maxWidth: testo.isAccessibilitySize ? .infinity : nil, alignment: .leading)
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text(valore).font(.system(.title2, design: .rounded).weight(.bold)).monospacedDigit();
                    Text(unita).font(.footnote).foregroundStyle(Color.testo2)
                }.lineLimit(1).minimumScaleFactor(0.7)
            }.frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
        }
    }

    // ---- le curve da guardare con il video: la velocità se c'è, poi gli angoli scelti dalle regole
    private var curve: [CurvaVideo] {
        var o: [CurvaVideo] = []
        if misura != nil, let p = m.curve.percorso, p.count > 1 {
            let punti = stride(from: 0, to: p.count, by: max(1, p.count / 600)).compactMap { i in
                p[i].count > 3 ? CurvaVideo.Punto(t: Double(p[i][0]), v: Double(p[i][3])) : nil
            }
            o.append(
                CurvaVideo(
                    id: "velocita", nome: "Velocità", unita: "m/s", spiega: "In metri al secondo: sopra lo zero sale, sotto scende. Le fasce sono le salite.",
                    margine: 0, punti: punti))
        }
        for c in m.esito["curve"].lista {
            guard let id = c["id"].testo, let d = m.curve.corpo else { continue }; let v = d.curva(id); guard v.count > 1 else { continue }
            let margine = c["margine"].numero ?? 10
            o.append(
                CurvaVideo(
                    id: id, nome: c["nome"].testo ?? id, unita: "°",
                    spiega: "\(Self.significa[id] ?? "In gradi.") È una stima: può sbagliare di circa \(Int(margine))°.",
                    margine: margine, punti: v.map { .init(t: $0.t, v: $0.v) }))
        }
        return o
    }
    private static let significa = [
        "ginocchio": "Quanto è piegato il ginocchio: 0° è la gamba dritta.", "anca": "Quanto è piegata l'anca: 0° è il corpo disteso.",
        "gomito": "Quanto è piegato il gomito: 0° è il braccio dritto.",
        "tronco": "Quanto è inclinato il busto dalla verticale: 0° è dritto, sopra zero in avanti.",
        "coscia": "La coscia rispetto a terra: 0° è parallela, sotto zero l'anca è più bassa del ginocchio.",
        "gamba": "Quanto il ginocchio va avanti rispetto alla caviglia: 0° è la gamba verticale."
    ]

    // ---- come ti sei mosso
    @ViewBuilder private func movimento(_ voci: [Voce], _ guarda: @escaping (Double) -> Void) -> some View {
        let osservazioni = m.esito["voci"].lista
        if !osservazioni.isEmpty {
            TitoloParte("Come ti muovi")
            if let s = m.esito["solito"].testo { Text(s).font(.subheadline).fixedSize(horizontal: false, vertical: true) }
            VociMovimento(voci: osservazioni).padding(.horizontal, Misura.bordo)
                .background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
            Text(m.esito["limite"].testo ?? "").font(.footnote).foregroundStyle(Color.testo2).fixedSize(horizontal: false, vertical: true)
        }
        if let misura, misura.qualita != .scarsa, misura.verticale == true, let p = m.curve.percorso, StradeBilanciere.ce(p), !buone.isEmpty {
            StradeBilanciere(punti: p, ripetizioni: misura.ripetizioni, scelta: scelta)
        }
        if voci.count > 1, let u = m.url { PartenzeSalite(url: u, istanti: voci.map(\.tratto.inizio), vai: guarda) }
    }

    // ---- una per una
    @ViewBuilder private func ripetizioni(_ voci: [Voce]) -> some View {
        TitoloParte("Ripetizioni")
        VStack(spacing: 0) {
            ForEach(voci) { v in
                if v.n > 1 { Divider() }; riga(v)
            }
        }.padding(.horizontal, Misura.bordo).background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
        if m.tolte { Button("Rimetti le ripetizioni tolte") { m.rimetti() }.buttonStyle(StilePulsante(stile: "testo", piccolo: true, largo: false)) }
    }
    private func riga(_ v: Voce) -> some View {
        let r = v.barra
        return VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(.snappy(duration: 0.2)) { aperta = aperta == v.id ? nil : v.id }; scelta = v.id
            } label: {
                HStack(spacing: 12) {
                    Text("\(v.n)").font(.subheadline.weight(.semibold)).foregroundStyle(Color.testo2).monospacedDigit().frame(minWidth: 18, alignment: .leading)
                    if let r {
                        GeometryReader { g in
                            Capsule().fill(Color.riempi).overlay(alignment: .leading) {
                                if r.certa { Capsule().fill(Color.anelloGym).frame(width: max(8, g.size.width * min(1, valore(r) / massima))) }
                            }
                        }.frame(height: 8).accessibilityHidden(true)
                        if r.certa {
                            Text("\(Cifre.due(valore(r))) m/s").font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Color.testo)
                        } else {
                            Text("coperta").font(.subheadline).foregroundStyle(Color.testo2)
                        }
                    } else {
                        Text("Salita").foregroundStyle(Color.testo); Spacer(minLength: 8)
                        Text("\(Cifre.uno(v.corpo?.salita ?? 0)) s").font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Color.testo)
                    }
                    Image(systemName: "chevron.down").font(.caption.weight(.semibold)).foregroundStyle(Color.testo3).rotationEffect(
                        .degrees(aperta == v.id ? 180 : 0))
                }.frame(minHeight: 50).contentShape(Rectangle())
            }.buttonStyle(.plain).accessibilityLabel("Ripetizione \(v.n), \(aVoce(v))").accessibilityValue(aperta == v.id ? "aperta" : "chiusa")
            if aperta == v.id {
                VStack(alignment: .leading, spacing: 7) {
                    ForEach(dettagli(v), id: \.0) { d in
                        HStack(alignment: .firstTextBaseline) {
                            Text(d.0).foregroundStyle(Color.testo2); Spacer(minLength: 12); Text(d.1).monospacedDigit().multilineTextAlignment(.trailing)
                        }.font(.subheadline).accessibilityElement(children: .combine)
                    }
                    Button("Non è una ripetizione", systemImage: "minus.circle") {
                        withAnimation {
                            scelta = nil; m.togli(v.id)
                        }
                    }.buttonStyle(StilePulsante(stile: "testo", piccolo: true, largo: false)).padding(.leading, -4)
                }.padding(.bottom, 4)
            }
        }
    }
    private func aVoce(_ v: Voce) -> String {
        guard let r = v.barra else { return "salita in \(Cifre.uno(v.corpo?.salita ?? 0)) secondi" }
        return r.certa ? "\(Cifre.due(valore(r))) metri al secondo" : "il disco era coperto"
    }
    private func dettagli(_ v: Voce) -> [(String, String)] {
        var d: [(String, String)] = []
        if let r = v.barra {
            if r.certa {
                d.append((picco ? "Velocità media" : "Velocità massima", "\(Cifre.due(picco ? r.media : r.picco)) m/s"))
                d.append(("Salita", "\(Int((r.corsa * 100).rounded())) cm in \(Cifre.uno(r.salita)) s"))
                if let g = r.discesa { d.append(("Discesa", "\(Cifre.uno(g)) s" + (r.giuMedia.map { " a \(Cifre.due($0)) m/s" } ?? ""))) }
                if let s = r.sosta, s >= 0.1 { d.append(("Fermata prima di salire", "\(Cifre.uno(s)) s")) }
                if let q = r.puntoLento, let l = r.velocitaLenta {
                    let da = r.zonaDa.map { "dal \(Int(($0 * 100).rounded()))% al " } ?? "al "
                    d.append(("Dove rallenta", "\(da)\(Int((q * 100).rounded()))% della salita, fino a \(Cifre.due(l)) m/s"))
                }
                d.append(("Spostamento avanti e indietro", r.lato < 0.01 ? "< 1 cm" : "\(Int((r.lato * 100).rounded())) cm"))
                if let k = m.scheda.kg, k > 0 { d.append(("Potenza media sul solo bilanciere", "\(Int((k * 9.81 * r.media).rounded())) W")) }
            } else {
                d.append(("In questo tratto qualcosa copriva il disco", ""))
            }
        } else if let c = v.corpo {
            if let g = c.discesa { d.append(("Discesa", "\(Cifre.uno(g)) s")) };
            if let s = c.sosta, s >= 0.1 { d.append(("Fermata prima di salire", "\(Cifre.uno(s)) s")) }
        }
        let gesto = m.esito["gesti"].lista.first { abs(($0["inizio"].numero ?? -9) - v.id) < 0.02 }
        for q in gesto?["righe"].lista ?? [] { if let a = q.lista.first?.testo, let b = q.lista.last?.testo { d.append((a, b)) } }
        return d
    }

    // ---- il carico, e che cosa farne del video: lo decide sempre l'utente
    private var file: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Carico"); Spacer()
                TextField("–", text: $m.kg).keyboardType(.decimalPad).multilineTextAlignment(.trailing).focused($scrive).frame(maxWidth: 90).onChange(
                    of: scrive
                ) {
                    if !scrive { m.salvaPeso() }
                }
                Text("kg").foregroundStyle(Color.testo2)
            }.frame(minHeight: 48)
            if m.video, !m.leggera {
                Divider()
                voce(
                    "Tieni una copia leggera", "Il video occupa molto meno. I numeri restano, ma non si potrà misurare di nuovo con la stessa precisione.",
                    "arrow.down.right.and.arrow.up.left", lavora: m.alleggerisce
                ) {
                    l.ferma(); Task { await m.alleggerisci() }
                }
            }
            if m.video {
                Divider();
                voce("Tieni solo i risultati", "Elimina il video e tiene numeri, grafici e osservazioni.", "chart.xyaxis.line") { chiede = .soloRisultati }
            }
            Divider()
            voce("Elimina la ripresa", m.video ? "Toglie dal telefono il video e i suoi risultati." : "Toglie dal telefono questi risultati.", "trash") {
                chiede = .elimina
            }
        }.padding(.horizontal, Misura.bordo).background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
    }
    private func voce(_ nome: String, _ dice: String, _ simbolo: String, lavora: Bool = false, _ fai: @escaping () -> Void) -> some View {
        Button(action: fai) {
            HStack {
                VStack(alignment: .leading, spacing: 1) {
                    Text(nome).foregroundStyle(Color.testo); Text(dice).font(.footnote).foregroundStyle(Color.testo2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 8); if lavora { ProgressView() } else { Image(systemName: simbolo).foregroundStyle(Color.testo2) }
            }.padding(.vertical, 10).frame(minHeight: 48).contentShape(Rectangle())
        }.buttonStyle(.plain).disabled(lavora)
    }
}

/// Il titolo di una parte della pagina.
struct TitoloParte: View {
    let t: String
    init(_ t: String) { self.t = t }
    var body: some View { Text(t).font(.title3.bold()).padding(.top, Misura.sezione - 4).accessibilityAddTraits(.isHeader) }
}

/// Quanto fidarsi di ogni misura, e come leggere i numeri.
private struct Spiegato: View {
    @ObservedObject var m: ModelloAnalisi
    let gruppi: [Json]
    @Environment(\.dismiss) private var chiudi
    var body: some View {
        NavigationStack {
            List {
                if !gruppi.isEmpty {
                    Section {
                        Affidabilita(gruppi: gruppi)
                    } header: {
                        Text("In questa ripresa")
                    } footer: {
                        Text(piede)
                    }
                }
                Section("Come si legge") {
                    if m.scheda.misura != nil {
                        Text("La velocità è quella media di ogni salita, in verticale, da quando il bilanciere parte a quando si ferma.")
                        Text(
                            "Il consiglio sul peso mette insieme ripetizioni, fatica e velocità rispetto al tuo solito con lo stesso peso, e propone solo quando non si contraddicono. I valori medi degli studi sono un orientamento: da soli non cambiano il peso. Il movimento del corpo non lo cambia mai."
                        )
                        Text(
                            "Il calo va dalla ripetizione più veloce all'ultima. Negli studi fermarsi con poco calo aiuta di più salto e scatto, rallentare di più aiuta un po' la massa e la forza cresce in modo simile. Non dice quante ripetizioni ti restavano."
                        )
                        Text("La potenza riguarda solo il bilanciere: negli squat e nei salti sposti anche il tuo corpo, che qui non si conta.")
                    }
                    if m.scheda.corpo != nil {
                        Text(
                            "Gli angoli sono stime da una sola fotocamera e si arrotondano. Contano i cambiamenti nella stessa serie e rispetto alle tue riprese fatte allo stesso modo, più del numero in sé. Non c'è una tecnica giusta per tutti: dipende da proporzioni, variante e carico."
                        )
                    }
                    Text(
                        "Due riprese si confrontano solo se sono fatte allo stesso modo: stesso esercizio, variante, posizione del telefono e, per la velocità, stesso peso."
                    )
                }
                Section {
                    Text("Da qui non si ricavano un massimale, il rischio di farsi male o le forze sulle articolazioni.")
                }
            }.scrollContentBackground(.hidden).background(Color.fondo).navigationTitle("Quanto fidarsi").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fine") { chiudi() } } }
        }.tint(Color.testo)
    }
    private var piede: String {
        let q = m.scheda.misura; let fps = q.map { "Bilanciere: \(Int($0.fps.rounded())) fotogrammi al secondo" }
        let corpo = m.scheda.corpo.map { "corpo: \(Int($0.fps.rounded())) al secondo" }
        let tempo = m.scheda.lavoro.map { "analisi in \(Int($0.secondi.rounded())) secondi" }
        return [fps, corpo, tempo].compactMap { $0 }.joined(separator: ", ") + "."
    }
}
