import AVFoundation
import Charts
import Nucleo
import SwiftUI

/// «Velocità»: si indica il disco, il telefono lo segue fotogramma per fotogramma e misura ogni ripetizione. Che cosa farne (peso delle serie
/// rimaste, esecuzione) lo dicono le regole dell'app con una domanda sola (`chiedi`, motore/pagine/velocitaEsito.js): qui si disegna soltanto.
struct Velocita: View {
    let esercizio: String
    let filmato: Filmati.Filmato
    let filmati: Filmati
    var chiedi: @MainActor (Json) async -> Json = { _ in .nullo }
    /// Chiude tutto e torna alla seduta, senza passare dall'elenco dei filmati.
    var fine: () -> Void = {}
    @StateObject private var m = Modello()
    var body: some View {
        Group {
            switch m.fase {
            case .apre: ProgressView("Apro la ripresa").frame(maxWidth: .infinity, maxHeight: .infinity)
            case .disco: ScegliDisco(m: m)
            case .misura(let quanto): Avanza(m: m, quanto: quanto)
            case .esito: if let x = m.scheda.misura { Esito(m: m, misura: x) }
            case .guasto(let perche):
                ContentUnavailableView {
                    Label("Non sono riuscito a misurare", systemImage: "scope")
                } description: {
                    Text(perche)
                } actions: {
                    if m.immagine != nil {
                        Button("Indica di nuovo il disco") { m.fase = .disco }.buttonStyle(StilePulsante(stile: "principale", largo: false))
                    }
                }
            }
        }
        .background(Color.fondo).navigationTitle("Velocità").navigationBarTitleDisplayMode(.inline)
        .toolbar { if m.fase == .esito { ToolbarItem(placement: .confirmationAction) { Button("Fine") { fine() } } } }
        .task { await m.apri(filmato, filmati, esercizio, chiedi) }
        .onDisappear { m.lascia() }
    }

    /// Una velocità si legge con due decimali: «0,62».
    static func due(_ v: Double) -> String { String(format: "%.2f", v).replacingOccurrences(of: ".", with: ",") }
    static func uno(_ v: Double) -> String { String(format: "%.1f", v).replacingOccurrences(of: ".", with: ",") }
}

// MARK: - Il lavoro

@MainActor private final class Modello: ObservableObject {
    enum Fase: Equatable { case apre, disco, misura(Double), esito, guasto(String) }
    @Published var fase = Fase.apre
    @Published var scheda = SchedaRipresa()
    @Published var immagine: CGImage?
    @Published var cerchio: Cerchio?
    @Published var cerca = false
    @Published var dal = 0.0
    @Published var diametro = 0.45
    @Published var kg = ""
    @Published var alleggerisce = false
    @Published var leggera = false
    /// La risposta delle regole a questa misura; vuota finché non arriva.
    @Published var esito: Json = .nullo
    /// Il disco era lo stesso della serie prima e la misura è partita da sola.
    @Published var ricordato = false
    private var chiedi: @MainActor (Json) async -> Json = { _ in .nullo }
    private var coda: Task<Void, Never>?
    private(set) var ripresa: Misuratore.Ripresa?
    private var piccole: [QuadroPiccolo] = []
    private var filmato: Filmati.Filmato?, filmati: Filmati?, esercizio = ""
    private var lavoro: Task<Void, Never>?
    var vista: CGSize { ripresa?.vista ?? CGSize(width: 9, height: 16) }
    var url: URL? { filmato?.url }
    var peso: Double? { Numeri.leggi(kg).flatMap { $0 > 0 && $0 < 1000 ? $0 : nil } }

    func apri(_ f: Filmati.Filmato, _ fi: Filmati, _ esercizio: String, _ chiedi: @escaping @MainActor (Json) async -> Json) async {
        guard ripresa == nil else { return }; filmato = f; filmati = fi; self.esercizio = esercizio; self.chiedi = chiedi; scheda = fi.scheda(f)
        diametro = scheda.diametro ?? (UserDefaults.standard.object(forKey: "disco-\(esercizio)") as? Double) ?? 0.45
        if let k = scheda.kg { kg = Numeri.scrivi(k) }
        do {
            let r = try await Misuratore.apri(f.url); ripresa = r; leggera = r.fps < 70 && max(r.larghezza, r.altezza) <= 1300
            if scheda.misura != nil {
                fase = .esito; consulta()
            } else {
                await mostra(da: 0); if fase == .disco { await riconosci() }
            }
        } catch { fase = .guasto("Questo filmato non si apre.") }
    }
    /// Una serie dopo l'altra il telefono resta lì: se il disco è dove l'utente l'ha confermato nella serie prima, e grande uguale, si misura
    /// senza chiedere di nuovo. Basta poco di diverso e si torna a chiedere.
    private func riconosci() async {
        guard let fi = filmati, let seduta = scheda.seduta, let io = filmato, vista.width > 0 else { return }
        let prima = fi.elenco(esercizio).filter { $0.id != io.id && $0.data < io.data }.map { fi.scheda($0) }.first {
            $0.seduta == seduta && $0.cerchio?.count == 5
        }
        guard let s = prima, let q = s.cerchio, let d = s.diametro else { return }
        let largo = Double(vista.width), alto = Double(vista.height); let x = q[0] * largo, y = q[1] * alto, raggio = q[2] * largo
        let p = piccole; var trovato = cerchio
        if trovato == nil {
            cerca = true; trovato = await Task.detached(priority: .userInitiated) { RicercaDisco.disco(p, tocco: (x, y)) }.value; cerca = false
        }
        guard fase == .disco, dal == 0, let c = trovato, hypot(c.x - x, c.y - y) < raggio, abs(c.raggio / raggio - 1) < 0.08 else { return }
        cerchio = c; diametro = d; ricordato = true; misura()
    }
    /// Una domanda alle regole, o un comando (`azione`): in fila, così due tocchi veloci non si scavalcano.
    func consulta(_ azione: String? = nil, _ valore: Json = .nullo) {
        guard let f = filmato, let voce = Tecnica.voce(f, scheda) else { return }; let prima = coda, es = esercizio, chiedi = chiedi
        if azione != nil { Tatto.fai(azione == "segna" ? "serie" : nil) }
        coda = Task {
            await prima?.value; let r = await chiedi(["esercizio": .testo(es), "misura": voce, "azione": Json(azione), "valore": valore])
            if r.esiste { withAnimation(.snappy(duration: 0.24)) { esito = r } }
        }
    }
    /// Il fotogramma da cui si parte, con il disco proposto se si riconosce bene; altrimenti lo si chiede.
    func mostra(da t: Double) async {
        guard let r = ripresa else { return }; dal = t; if immagine == nil { fase = .apre }
        guard let s = try? await Misuratore.scene(r, dal: t) else { fase = .guasto("Questo filmato non si legge."); return }
        guard dal == t else { return }; immagine = s.mostrata; piccole = s.piccole; if fase == .apre { fase = .disco }; cerca = true
        let p = s.piccole; let c = await Task.detached(priority: .userInitiated) { RicercaDisco.disco(p) }.value; cerca = false
        // una testa o un oggetto tondo dello sfondo possono sembrare un disco: si propone solo ciò che è netto e quasi rotondo
        if dal == t, let c, c.voto > 0.6, c.largo > 0.86 { cerchio = c } else if dal == t { cerchio = nil }
    }
    func tocca(_ x: Double, _ y: Double) {
        let p = piccole; guard !p.isEmpty else { return }; cerca = true; Tatto.fai(nil)
        Task {
            let c = await Task.detached(priority: .userInitiated) { RicercaDisco.disco(p, tocco: (x, y)) }.value; cerca = false
            // se lì non si riconosce niente, un cerchio da sistemare a mano
            cerchio = c ?? Cerchio(x: x, y: y, raggio: Double(min(vista.width, vista.height)) * 0.1)
        }
    }

    func misura() {
        guard let r = ripresa, let c = cerchio, let f = filmato, let fi = filmati else { return }
        var s = scheda; s.diametro = diametro; s.kg = peso; s.misura = nil; s.percorso = nil; s.tolte = nil; let d = dal, largo = diametro; fase = .misura(0);
        esito = .nullo
        s.cerchio = [c.x / Double(vista.width), c.y / Double(vista.height), c.raggio / Double(vista.width), c.largo, c.piega]
        let acceso = UIApplication.shared.isIdleTimerDisabled; UIApplication.shared.isIdleTimerDisabled = true
        let prima = s; UserDefaults.standard.set(diametro, forKey: "disco-\(esercizio)")
        lavoro = Task {
            defer { UIApplication.shared.isIdleTimerDisabled = acceso }
            let conto = Task.detached(priority: .userInitiated) {
                try Misuratore.misura(r, cerchio: c, diametro: largo, scheda: prima, dal: d) { [weak self] q in
                    Task { @MainActor in if let s = self, case .misura = s.fase { s.fase = .misura(q) } }
                }
            }
            do {
                let e = try await withTaskCancellationHandler {
                    try await conto.value
                } onCancel: {
                    conto.cancel()
                }
                if e.misura.ripetizioni.isEmpty {
                    fase = .guasto(
                        "Ho seguito il disco, ma non ho visto ripetizioni complete: il bilanciere deve partire fermo, salire di almeno 10 centimetri e fermarsi prima che la ripresa finisca. Controlla anche che il cerchio fosse sul disco giusto."
                    )
                    return
                }
                s.misura = e.misura; s.percorso = e.percorso; s.quando = Date().timeIntervalSince1970 * 1000; try fi.scrivi(s, f); scheda = s; fase = .esito
                Tatto.fai("record"); consulta()
            } catch is CancellationError { fase = .disco } catch {
                fase = .guasto("La ripresa non si è letta fino in fondo. Riprova; se succede ancora, rifai la ripresa.")
            }
        }
    }
    func ferma() { lavoro?.cancel() }
    func lascia() { lavoro?.cancel(); salvaPeso() }

    /// Il carico si può scrivere anche dopo.
    func salvaPeso() { if scheda.misura != nil, scheda.kg != peso { scheda.kg = peso; salva() } }
    func togli(_ r: Ripetizione) { scheda.misura?.ripetizioni.removeAll { $0 == r }; scheda.tolte = (scheda.tolte ?? []) + [r]; salva() }
    func rimetti() {
        scheda.misura?.ripetizioni = ((scheda.misura?.ripetizioni ?? []) + (scheda.tolte ?? [])).sorted { $0.inizio < $1.inizio }; scheda.tolte = nil; salva()
    }
    private func salva() {
        guard let f = filmato else { return }; scheda.quando = Date().timeIntervalSince1970 * 1000; try? filmati?.scrivi(scheda, f); consulta()
    }

    func alleggerisci() async {
        guard let r = ripresa, let f = filmato, let fi = filmati, !alleggerisce else { return }; alleggerisce = true; defer { alleggerisce = false }
        let u = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).mov")
        do { try await Misuratore.alleggerisci(r, in: u); try fi.sostituisci(f, con: u); ripresa = try await Misuratore.apri(f.url); leggera = true } catch {
            try? FileManager.default.removeItem(at: u)
        }
    }
}

// MARK: - Quale disco

private struct ScegliDisco: View {
    @ObservedObject var m: Modello
    @State private var vicino = false
    @State private var parte: (cerchio: Cerchio, raggio: Bool)?
    @FocusState private var scrive: Bool
    private static let dischi: [(String, Double)] = [
        ("45 cm", 0.45), ("40 cm", 0.40), ("35 cm", 0.35), ("32 cm", 0.32), ("28 cm", 0.28), ("23 cm", 0.23)
    ]
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Misura.tra) {
                Text(m.cerchio == nil ? "Tocca il disco più vicino al telefono" : "Il cerchio deve toccare il bordo esterno del disco")
                    .font(.headline).frame(maxWidth: .infinity, alignment: .leading)
                quadro
                if m.cerchio != nil {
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
                VStack(spacing: 0) {
                    HStack {
                        Text("Diametro del disco"); Spacer()
                        Picker("Diametro del disco", selection: $m.diametro) { ForEach(Self.dischi, id: \.1) { Text($0.0).tag($0.1) } }.labelsHidden()
                            .tint(Color.testo2)
                    }.frame(minHeight: 48)
                    Divider()
                    HStack {
                        Text("Carico sul bilanciere"); Spacer()
                        TextField("facoltativo", text: $m.kg).keyboardType(.decimalPad).multilineTextAlignment(.trailing).focused($scrive).frame(maxWidth: 120)
                        Text("kg").foregroundStyle(Color.testo2)
                    }.frame(minHeight: 48)
                }.padding(.horizontal, Misura.bordo).background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
                if let r = m.ripresa, r.durata > 2 {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Da dove comincio a guardare").font(.subheadline)
                        Slider(value: $m.dal, in: 0...(r.durata - 1.5)) { muove in if !muove { let t = m.dal; m.cerchio = nil; Task { await m.mostra(da: t) } }
                        }
                        .tint(Color.testo).accessibilityValue("\(Int(m.dal.rounded())) secondi")
                        Text("Spostalo solo se all'inizio il disco è coperto.").font(.footnote).foregroundStyle(Color.testo2)
                    }.padding(Misura.bordo).background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
                }
                Text(
                    m.scheda.campo == nil
                        ? "Questa ripresa non viene dalla modalità «Velocità»: la misura può essere meno precisa. Un rallentato preso da Foto può avere i tempi cambiati."
                        : "La misura dipende dal diametro. 45 cm è quello dei dischi grandi da 20 kg e dei bumper: se il tuo è più piccolo, sceglilo tu."
                ).font(.footnote).foregroundStyle(Color.testo2)
            }.padding(Misura.bordo)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) {
            Button("Misura") { m.misura() }.buttonStyle(StilePulsante(stile: "principale")).disabled(m.cerchio == nil || m.cerca)
                .padding(.horizontal, Misura.bordo).padding(.vertical, 10).background(.bar)
        }
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer(); Button("Fine") { scrive = false }
            }
        }
        .onChange(of: m.cerca) { if !m.cerca, m.cerchio != nil { withAnimation(.snappy(duration: 0.24)) { vicino = true } } }
    }
    private func scala(_ k: Double) { m.cerchio?.raggio *= k }

    /// Il fotogramma con sopra il cerchio. «Da vicino» il disco riempie il riquadro: il bordo si appoggia molto meglio.
    private var quadro: some View {
        GeometryReader { g in
            let p = Posto(vista: m.vista, spazio: g.size, fuoco: vicino ? parte?.cerchio ?? m.cerchio : nil)
            ZStack(alignment: .topLeading) {
                Color.black
                if let i = m.immagine {
                    Image(decorative: i, scale: 1).resizable().interpolation(.high).frame(width: m.vista.width * p.k, height: m.vista.height * p.k)
                        .offset(x: p.ox, y: p.oy)
                }
                if let c = m.cerchio {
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
            .gesture(DragGesture(minimumDistance: 6, coordinateSpace: .named("quadro")).onChanged { d in sposta(d, p) }.onEnded { _ in parte = nil })
        }
        .frame(height: 380).clipShape(RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
        .accessibilityElement(children: .ignore).accessibilityLabel(m.cerchio == nil ? "Fotogramma della ripresa, nessun disco indicato" : "Disco indicato")
        .accessibilityAdjustableAction { d in scala(d == .increment ? 1.015 : 0.985) }.accessibilityIdentifier("fotogramma")
    }
    private func tocca(_ q: CGPoint, _ p: Posto) {
        let o = p.originale(q); if o.x > 0, o.y > 0, o.x < Double(m.vista.width), o.y < Double(m.vista.height) { m.tocca(o.x, o.y) }
    }
    private func sposta(_ d: DragGesture.Value, _ p: Posto) {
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

private struct Avanza: View {
    @ObservedObject var m: Modello
    let quanto: Double
    var body: some View {
        VStack(spacing: 18) {
            ProgressView(value: quanto) {
                Text("Seguo il disco").font(.headline)
            } currentValueLabel: {
                Text("\(Int(quanto * 100))%").monospacedDigit()
            }.tint(Color.gym)
            Text("Guardo ogni fotogramma sul telefono: per un minuto di ripresa può servire circa un minuto.").font(.footnote).foregroundStyle(Color.testo2)
                .multilineTextAlignment(.center)
            Button("Annulla") { m.ferma() }.buttonStyle(StilePulsante(stile: "secondario", largo: false))
        }.padding(32).frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

// MARK: - I risultati

private struct Esito: View {
    @ObservedObject var m: Modello
    let misura: MisuraBilanciere
    @StateObject private var l = Lettore()
    @State private var aperta: Double?
    @State private var spiega = false
    @FocusState private var scrive: Bool
    private var buone: [Ripetizione] { misura.ripetizioni.filter(\.certa) }
    /// Nei lavori di potenza conta la velocità massima di ogni salita, negli altri la media: lo dicono le regole.
    private var picco: Bool { m.esito["picco"].acceso }
    private func valore(_ r: Ripetizione) -> Double { picco ? r.picco : r.media }
    private var massima: Double { buone.map(valore).max() ?? 1 }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Misura.tra) {
                qualita
                if m.ricordato {
                    HStack(alignment: .firstTextBaseline) {
                        Text("Ho seguito lo stesso disco della serie prima.").font(.footnote).foregroundStyle(Color.testo2); Spacer(minLength: 8)
                        Button("Cambia") { daCapo() }.buttonStyle(StilePulsante(stile: "testo", piccolo: true, largo: false))
                    }
                }
                if m.esito["consiglio"].esiste { ConsiglioVelocita(esito: m.esito) { m.consulta($0, $1) } }
                numeri
                ripresa
                movimento
                andamento
                titolo("Ripetizioni")
                VStack(spacing: 0) {
                    ForEach(Array(misura.ripetizioni.enumerated()), id: \.element.inizio) { i, r in
                        if i > 0 { Divider() }; riga(i + 1, r)
                    }
                }.padding(.horizontal, Misura.bordo).background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
                if m.scheda.tolte?.isEmpty == false {
                    Button("Rimetti le ripetizioni tolte") { m.rimetti() }.buttonStyle(StilePulsante(stile: "testo", piccolo: true, largo: false))
                }
                altro
            }.padding(Misura.bordo)
        }
        .scrollDismissesKeyboard(.interactively).accessibilityIdentifier("esito")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Button("Indica di nuovo il disco", systemImage: "scope") { daCapo() }
                } label: {
                    Image(systemName: "ellipsis.circle")
                }.accessibilityLabel("Altro")
            }
            ToolbarItemGroup(placement: .keyboard) {
                Spacer();
                Button("Fine") {
                    scrive = false; m.salvaPeso()
                }
            }
        }
        .onAppear { if let u = m.url { l.apri(u) } }.onDisappear { l.ferma() }
        .onChange(of: m.leggera) { if let u = m.url { l.apri(u) } }
        .sheet(isPresented: $spiega) { Spiegato(misura: misura).presentationDetents([.medium, .large]) }
    }

    // ---- come si è mosso: le voci, le strade a confronto e il fotogramma di partenza di ogni salita
    @ViewBuilder private var movimento: some View {
        if let v = m.esito["esecuzione"]["voci"].lista.first, v.esiste {
            titolo("Come si muove il bilanciere")
            EsecuzioneBilanciere(e: m.esito["esecuzione"]).padding(.horizontal, Misura.bordo)
                .background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
            Text(m.esito["esecuzione"]["limite"].testo ?? "").font(.footnote).foregroundStyle(Color.testo2)
        }
        if misura.qualita != .scarsa, misura.verticale == true, let p = m.scheda.percorso, StradeBilanciere.ce(p), !buone.isEmpty {
            StradeBilanciere(punti: p, ripetizioni: misura.ripetizioni, scelta: aperta)
        }
        if misura.ripetizioni.count > 1, let u = m.url { PartenzeBilanciere(url: u, ripetizioni: misura.ripetizioni) { l.vai($0) } }
    }
    private func titolo(_ t: String) -> some View { Text(t).font(.title3.bold()).padding(.top, Misura.sezione - 4).accessibilityAddTraits(.isHeader) }
    private func daCapo() {
        l.ferma(); m.ricordato = false
        Task {
            m.immagine = nil; await m.mostra(da: 0)
        }
    }
    private var qualita: some View {
        Button {
            spiega = true
        } label: {
            HStack(spacing: 8) {
                Image(
                    systemName: misura.qualita == .buona
                        ? "checkmark.circle.fill" : misura.qualita == .discreta ? "circle.lefthalf.filled" : "exclamationmark.triangle.fill"
                )
                .foregroundStyle(misura.qualita == .buona ? Color.positivo : misura.qualita == .discreta ? .parziale : .pericolo)
                VStack(alignment: .leading, spacing: 1) {
                    Text("Misura \(misura.qualita.rawValue)").font(.subheadline.weight(.semibold)).foregroundStyle(Color.testo)
                    Text(
                        misura.qualita == .scarsa
                            ? "Guarda il movimento, ma non usare questi numeri per i confronti."
                            : "Ogni velocità può sbagliare di circa \(Velocita.due(max(0.01, misura.margine))) m/s."
                    ).font(.footnote).foregroundStyle(Color.testo2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 4); Image(systemName: "info.circle").foregroundStyle(Color.testo2)
            }.carta(bordo: 14)
        }.buttonStyle(.plain).accessibilityHint("Spiega da che cosa dipende")
    }
    private var numeri: some View {
        let cima = buone.map(valore).max(), ultima = misura.ripetizioni.last.flatMap { $0.certa ? valore($0) : nil }
        let calo: Double? = buone.count > 1 ? cima.flatMap { c in ultima.map { max(0, (c - $0) / c) } } : nil
        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 8) {
                Numero(nome: "Più veloce", valore: cima.map(Velocita.due) ?? "–", unita: "m/s")
                Numero(nome: "Ultima", valore: ultima.map(Velocita.due) ?? "–", unita: "m/s")
                Numero(nome: "Calo", valore: calo.map { "\(Int(($0 * 100).rounded()))" } ?? "–", unita: "%")
            }
            if m.esito["fascia"].esiste { FasciaVelocita(f: m.esito["fascia"]) }
            if picco { Text("Qui conta la velocità massima di ogni ripetizione.").font(.footnote).foregroundStyle(Color.testo2) }
        }.carta()
    }
    private struct Numero: View {
        let nome: String, valore: String, unita: String
        var body: some View {
            VStack(alignment: .leading, spacing: 2) {
                Text(nome).font(.footnote).foregroundStyle(Color.testo2)
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text(valore).font(.system(.title2, design: .rounded).weight(.bold)).monospacedDigit();
                    Text(unita).font(.footnote).foregroundStyle(Color.testo2)
                }.lineLimit(1).minimumScaleFactor(0.7)
            }.frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
        }
    }

    // ---- la ripresa con il percorso del disco sopra
    private var ripresa: some View {
        VStack(spacing: 10) {
            Schermo(lettore: l.lettore).overlay { Percorso(punti: m.scheda.percorso ?? [], ripetizioni: misura.ripetizioni, tempo: l.tempo) }
                .aspectRatio(m.vista.width / m.vista.height, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: Misura.interno, style: .continuous))
                .frame(maxWidth: .infinity, maxHeight: 420).accessibilityLabel("Ripresa con il percorso del bilanciere")
            HStack(spacing: 10) {
                Button(l.va ? "Ferma" : "Guarda", systemImage: l.va ? "pause.fill" : "play.fill") { l.va ? l.ferma() : l.parti(1) }
                Button("Lento", systemImage: "tortoise.fill") { l.parti(0.25) }
            }.buttonStyle(StilePulsante(stile: "secondario", piccolo: true))
        }.carta(bordo: 12)
    }
    private struct Percorso: View {
        let punti: [[Float]], ripetizioni: [Ripetizione], tempo: Double
        var body: some View {
            Canvas { c, s in
                // solo la ripetizione che si sta guardando, con la discesa prima: tutte insieme sarebbero un groviglio
                let r = ripetizioni.last { $0.inizio - ($0.discesa ?? 0) - ($0.sosta ?? 0) - 0.15 <= tempo } ?? ripetizioni.first; guard let r else { return }
                let da = r.inizio - (r.discesa ?? 0) - (r.sosta ?? 0)
                func via(_ a: Double, _ b: Double) -> Path {
                    var p = Path(), primo = true
                    for k in punti where k.count >= 3 && Double(k[0]) >= a && Double(k[0]) <= b {
                        let q = CGPoint(x: Double(k[1]) * s.width, y: Double(k[2]) * s.height); primo ? p.move(to: q) : p.addLine(to: q); primo = false
                    }
                    return p
                }
                func segna(_ p: Path, _ colore: Color) {
                    c.stroke(p, with: .color(.black.opacity(0.55)), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
                    c.stroke(p, with: .color(colore), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
                }
                if da < r.inizio { segna(via(da, r.inizio), .white.opacity(0.8)) }; segna(via(r.inizio, r.fine), Color(esa: 0xC7F33C))
                if let k = punti.min(by: { abs(Double($0[0]) - tempo) < abs(Double($1[0]) - tempo) }), k.count >= 3, abs(Double(k[0]) - tempo) < 0.3 {
                    let o = CGRect(x: Double(k[1]) * s.width - 6, y: Double(k[2]) * s.height - 6, width: 12, height: 12);
                    c.fill(Path(ellipseIn: o.insetBy(dx: -2, dy: -2)), with: .color(.black.opacity(0.55)))
                    c.fill(Path(ellipseIn: o), with: .color(.white))
                }
            }.allowsHitTesting(false)
        }
    }

    // ---- la velocità nel tempo: si tocca per portare lì la ripresa
    private var andamento: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Velocità in salita e in discesa").font(.subheadline.weight(.semibold))
            Linea(punti: Self.punti(m.scheda.percorso ?? []), salite: misura.ripetizioni, tempo: l.tempo) { t in l.vai(max(0, min(l.durata, t))) }
            Text("In metri al secondo. Le fasce sono le salite: tocca un punto per vederlo nella ripresa.").font(.footnote).foregroundStyle(Color.testo2)
        }.carta()
    }
    private static func punti(_ p: [[Float]]) -> [Linea.Punto] {
        stride(from: 0, to: p.count, by: max(1, p.count / 500)).compactMap { i in p[i].count > 3 ? Linea.Punto(t: Double(p[i][0]), v: Double(p[i][3])) : nil }
    }
    private struct Linea: View {
        struct Punto: Identifiable { let t: Double, v: Double; var id: Double { t } }
        let punti: [Punto], salite: [Ripetizione], tempo: Double, vai: (Double) -> Void
        var body: some View {
            Chart {
                ForEach(salite, id: \.inizio) { r in
                    RectangleMark(xStart: .value("Da", r.inizio), xEnd: .value("A", r.fine)).foregroundStyle(Color.gym.opacity(0.14))
                }
                RuleMark(y: .value("Fermo", 0.0)).foregroundStyle(Color.separa)
                ForEach(punti) { q in
                    LineMark(x: .value("Secondi", q.t), y: .value("Velocità", q.v)).foregroundStyle(Color.anelloGym)
                        .lineStyle(StrokeStyle(lineWidth: 2, lineCap: .round))
                }
                RuleMark(x: .value("Adesso", tempo)).foregroundStyle(Color.testo3)
            }
            .chartXAxis { AxisMarks(values: .automatic(desiredCount: 5)) { x in AxisValueLabel { Cifra(x: x, dopo: " s") } } }
            .chartYAxis {
                AxisMarks(position: .trailing, values: .automatic(desiredCount: 4)) { x in
                    AxisGridLine().foregroundStyle(Color.separa.opacity(0.5)); AxisValueLabel { Cifra(x: x) }
                }
            }
            .chartXSelection(value: Binding<Double?>(get: { nil }, set: { t in if let t { vai(t) } }))
            .frame(height: 170).accessibilityLabel("Velocità del bilanciere nel tempo, in metri al secondo")
        }
    }

    private func riga(_ n: Int, _ r: Ripetizione) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(.snappy(duration: 0.2)) { aperta = aperta == r.inizio ? nil : r.inizio };
                l.vai(max(0, r.inizio - (r.discesa ?? 0) - (r.sosta ?? 0) - 0.1))
            } label: {
                HStack(spacing: 12) {
                    Text("\(n)").font(.subheadline.weight(.semibold)).foregroundStyle(Color.testo2).monospacedDigit().frame(minWidth: 18, alignment: .leading)
                    GeometryReader { g in
                        Capsule().fill(Color.riempi).overlay(alignment: .leading) {
                            if r.certa { Capsule().fill(Color.anelloGym).frame(width: max(8, g.size.width * min(1, valore(r) / massima))) }
                        }
                    }.frame(height: 8).accessibilityHidden(true)
                    if r.certa {
                        Text("\(Velocita.due(valore(r))) m/s").font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Color.testo)
                    } else {
                        Text("coperta").font(.subheadline).foregroundStyle(Color.testo2)
                    }
                    Image(systemName: "chevron.down").font(.caption.weight(.semibold)).foregroundStyle(Color.testo3).rotationEffect(
                        .degrees(aperta == r.inizio ? 180 : 0))
                }.frame(minHeight: 50).contentShape(Rectangle())
            }.buttonStyle(.plain).accessibilityLabel(
                "Ripetizione \(n), " + (r.certa ? "\(Velocita.due(valore(r))) metri al secondo" : "il disco era coperto"))
            if aperta == r.inizio {
                VStack(alignment: .leading, spacing: 7) {
                    ForEach(dettagli(r), id: \.0) { d in
                        HStack(alignment: .firstTextBaseline) {
                            Text(d.0).foregroundStyle(Color.testo2); Spacer(minLength: 12); Text(d.1).monospacedDigit().multilineTextAlignment(.trailing)
                        }
                        .font(.subheadline).accessibilityElement(children: .combine)
                    }
                    Button("Non è una ripetizione", systemImage: "minus.circle") { withAnimation { m.togli(r) } }.buttonStyle(
                        StilePulsante(stile: "testo", piccolo: true, largo: false))
                }.padding(.bottom, 10)
            }
        }
    }
    private func dettagli(_ r: Ripetizione) -> [(String, String)] {
        guard r.certa else { return [("In questo tratto qualcosa copriva il disco", "")] }
        var d = [
            (picco ? "Velocità media" : "Velocità massima", "\(Velocita.due(picco ? r.media : r.picco)) m/s"),
            ("Salita", "\(Int((r.corsa * 100).rounded())) cm in \(Velocita.uno(r.salita)) s")
        ]
        if let g = r.discesa { d.append(("Discesa", "\(Velocita.uno(g)) s")) }
        if let s = r.sosta, s >= 0.1 { d.append(("Fermata prima di salire", "\(Velocita.uno(s)) s")) }
        if let q = r.puntoLento, let v = r.velocitaLenta { d.append(("Dove rallenta", "\(Int((q * 100).rounded()))% della salita, \(Velocita.due(v)) m/s")) }
        d.append(("Spostamento avanti e indietro", r.lato < 0.01 ? "< 1 cm" : "\(Int((r.lato * 100).rounded())) cm"))
        if let k = m.scheda.kg, k > 0 { d.append(("Potenza media sul solo bilanciere", "\(Int((k * 9.81 * r.media).rounded())) W")) }
        return d
    }

    private var altro: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Carico sul bilanciere"); Spacer()
                TextField("–", text: $m.kg).keyboardType(.decimalPad).multilineTextAlignment(.trailing).focused($scrive).frame(maxWidth: 90).onChange(
                    of: scrive
                ) {
                    if !scrive { m.salvaPeso() }
                }
                Text("kg").foregroundStyle(Color.testo2)
            }.frame(minHeight: 48)
            if !m.leggera {
                Divider()
                Button {
                    l.ferma(); Task { await m.alleggerisci() }
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 1) {
                            Text("Tieni una copia leggera").foregroundStyle(Color.testo)
                            Text("I numeri restano. Il filmato occupa molto meno, ma non si potrà misurare di nuovo con la stessa precisione.").font(.footnote)
                                .foregroundStyle(Color.testo2).multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 8);
                        if m.alleggerisce { ProgressView() } else { Image(systemName: "arrow.down.right.and.arrow.up.left").foregroundStyle(Color.testo2) }
                    }.padding(.vertical, 10).contentShape(Rectangle())
                }.buttonStyle(.plain).disabled(m.alleggerisce)
            }
        }.padding(.horizontal, Misura.bordo).background(Color.superficie, in: RoundedRectangle(cornerRadius: Misura.carta, style: .continuous))
    }
}

/// Da che cosa dipende la qualità, e come leggere i numeri.
private struct Spiegato: View {
    let misura: MisuraBilanciere
    @Environment(\.dismiss) private var chiudi
    var body: some View {
        NavigationStack {
            List {
                if !misura.difetti.isEmpty { Section("In questa ripresa") { ForEach(misura.difetti, id: \.self) { Text(Self.testo($0, misura)) } } }
                Section("Come si legge") {
                    Text(
                        "La velocità è quella media di ogni salita, da quando il bilanciere parte a quando si ferma. Ho guardato \(Int(misura.fps.rounded())) fotogrammi al secondo."
                    )
                    Text(
                        "Il consiglio sul peso mette insieme ripetizioni, fatica e velocità rispetto al tuo solito con lo stesso peso, e propone solo quando non si contraddicono. I valori medi degli studi sono un orientamento: da soli non cambiano il peso. Vale per le serie rimaste di oggi, un passo alla volta, e solo se lo tocchi."
                    )
                    Text(
                        "Il calo va dalla ripetizione più veloce all'ultima. Negli studi fermarsi con poco calo aiuta di più salto e scatto, rallentare di più aiuta un po' la massa e la forza cresce in modo simile. Non dice quante ripetizioni ti restavano."
                    )
                    Text("Due sedute si confrontano solo a parità di esercizio, carico e intenzione di spingere forte. Piccole differenze sono normali.")
                    Text("La potenza riguarda solo il bilanciere: negli squat e nei salti sposti anche il tuo corpo, che qui non si conta.")
                }
                Section { Text("Non ricavo un massimale dalla velocità: negli studi sbaglia troppo per essere utile a una persona sola.") }
            }.scrollContentBackground(.hidden).background(Color.fondo).navigationTitle("Quanto fidarsi").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fine") { chiudi() } } }
        }.tint(Color.testo)
    }
    static func testo(_ d: MisuraBilanciere.Difetto, _ m: MisuraBilanciere) -> String {
        switch d {
        case .pochiFotogrammi: "Pochi fotogrammi al secondo: \(Int(m.fps.rounded())). Con la modalità «Velocità» diventano fino a 240."
        case .lontano: "Il disco è piccolo nell'immagine: avvicina il telefono."
        case .coperto: "Per un tratto qualcosa ha coperto il disco."
        case .profondita: "Il disco si è avvicinato o allontanato dal telefono: riprendi bene di lato."
        case .sbieco: "Il disco si vede di sbieco: riprendi bene di lato, non da davanti o da dietro."
        case .storto: "Il telefono guardava troppo in su o in giù: mettilo all'altezza del movimento."
        case .mosso: "Il telefono si è mosso. L'ho corretto, ma appoggiato fermo misura meglio."
        }
    }
}
