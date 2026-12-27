import AVFoundation
import Nucleo
import SwiftUI

/// L'analisi di una ripresa: si prepara (da dove è ripresa, il disco), il telefono segue bilanciere e corpo fotogramma per fotogramma, si leggono
/// i risultati. Che cosa farne e come dirlo lo decidono le regole dell'app con una domanda sola (`chiedi`, motore/pagine/analisi.js): qui si misura
/// e si disegna.
struct AnalisiSerie: View {
    let esercizio: String
    let filmato: Filmati.Filmato
    let filmati: Filmati
    let come: Come
    var chiedi: @MainActor (Json) async -> Json = { _ in .nullo }
    /// Mette questa ripresa accanto a un'altra.
    var confronta: (() -> Void)?
    /// Il video, o tutto, non c'è più: si torna all'elenco.
    var tolto: () -> Void = {}
    /// Chiude tutto e torna alla seduta, senza passare dall'elenco dei filmati.
    var fine: () -> Void = {}
    @StateObject private var m = ModelloAnalisi()
    var body: some View {
        Group {
            switch m.fase {
            case .apre: ProgressView("Apro la ripresa").frame(maxWidth: .infinity, maxHeight: .infinity)
            case .prepara: PreparaAnalisi(m: m, come: come)
            case .misura(let quanto): Avanza(m: m, quanto: quanto)
            case .esito: EsitoAnalisi(m: m, come: come, confronta: confronta, tolto: tolto)
            case .guasto(let perche): guasto(perche)
            }
        }
        .background(Color.fondo).navigationTitle("Analisi").navigationBarTitleDisplayMode(.inline)
        .toolbar { if m.fase == .esito { ToolbarItem(placement: .confirmationAction) { Button("Fine") { fine() } } } }
        .task { await m.apri(filmato, filmati, esercizio, come, chiedi) }
        .onDisappear { m.lascia() }
    }
    private func guasto(_ perche: String) -> some View {
        ContentUnavailableView {
            Label("Non sono riuscito a misurare", systemImage: "scope")
        } description: {
            Text(perche)
        } actions: {
            if m.ripresa != nil {
                VStack(spacing: 8) {
                    Button(m.serveDisco ? "Indica di nuovo il disco" : "Riprova") { Task { await m.daCapo() } }
                        .buttonStyle(StilePulsante(stile: "principale", largo: false))
                    if m.serveDisco, come.corpo {
                        Button("Analizza solo il corpo") {
                            m.soloCorpo = true; m.misura()
                        }.buttonStyle(StilePulsante(stile: "testo", largo: false))
                    }
                }
            }
        }
    }
}

/// Lo stato di un'analisi, dall'apertura del filmato ai comandi sulla serie.
@MainActor final class ModelloAnalisi: ObservableObject {
    enum Fase: Equatable { case apre, prepara, misura(Double), esito, guasto(String) }
    @Published var fase = Fase.apre
    @Published private(set) var scheda = SchedaRipresa()
    @Published private(set) var curve = CurveRipresa()
    @Published private(set) var immagine: CGImage?
    @Published var cerchio: Cerchio?
    @Published private(set) var cerca = false
    @Published var dal = 0.0
    @Published var diametro = 0.45
    @Published var kg = ""
    @Published var vista = Vista.lato
    @Published var variante: String?
    /// Il disco non si vede: si rinuncia ai metri e si guarda il corpo.
    @Published var soloCorpo = false
    @Published private(set) var alleggerisce = false
    @Published private(set) var leggera = false
    /// Falso quando si sono tenuti solo i risultati.
    @Published private(set) var video = true
    /// La risposta delle regole a questa misura; vuota finché non arriva.
    @Published private(set) var esito: Json = .nullo
    /// Il disco era lo stesso della serie prima e la misura è partita da sola.
    @Published private(set) var ricordato = false
    @Published private(set) var ripresa: Misuratore.Ripresa?
    private var chiedi: @MainActor (Json) async -> Json = { _ in .nullo }
    private var coda: Task<Void, Never>?
    private var piccole: [QuadroPiccolo] = []
    private(set) var filmato: Filmati.Filmato?
    private var filmati: Filmati?, esercizio = "", come: Come?
    private var lavoro: Task<Void, Never>?
    var dimensioni: CGSize { ripresa?.vista ?? CGSize(width: 9, height: 16) }
    var url: URL? { video ? filmato?.url : nil }
    var peso: Double? { Numeri.leggi(kg).flatMap { $0 > 0 && $0 < 1000 ? $0 : nil } }
    /// Il disco va indicato: è un esercizio con il bilanciere, ripreso di lato.
    var serveDisco: Bool { !soloCorpo && (come?.disco(vista) ?? false) }
    /// Ripresa con la fotocamera dell'app: posizione e variante si sono già scelte lì.
    var daQui: Bool { scheda.vista != nil && !rifatta }
    private var rifatta = false

    func apri(_ f: Filmati.Filmato, _ fi: Filmati, _ esercizio: String, _ come: Come, _ chiedi: @escaping @MainActor (Json) async -> Json) async {
        guard filmato == nil else { return }; filmato = f; filmati = fi; self.esercizio = esercizio; self.come = come; self.chiedi = chiedi
        scheda = fi.scheda(f); video = f.video; vista = scheda.vista ?? come.vista; variante = scheda.variante ?? (scheda.analizzata ? nil : come.variante)
        diametro = scheda.diametro ?? (UserDefaults.standard.object(forKey: "disco-\(esercizio)") as? Double) ?? 0.45
        if let k = scheda.kg { kg = Numeri.scrivi(k) }
        if scheda.analizzata { curve = fi.curve(f); if !f.video { fase = .esito; consulta(); return } }
        do { let r = try await Misuratore.apri(f.url); ripresa = r; leggera = r.fps < 70 && max(r.larghezza, r.altezza) <= 1300 } catch {
            fase = .guasto("Questo filmato non si apre."); return
        }
        if scheda.analizzata {
            fase = .esito; consulta()
        } else if serveDisco {
            await mostra(da: 0); if fase == .prepara { await riconosci() }
        } else if daQui {
            misura()
        } else {
            await mostra(da: 0)
        }
    }
    /// Una serie dopo l'altra il telefono resta lì: se il disco è dove l'utente l'ha confermato nella serie prima, e grande uguale, si misura
    /// senza chiedere di nuovo. Basta poco di diverso e si torna a chiedere.
    private func riconosci() async {
        guard let fi = filmati, let seduta = scheda.seduta, let io = filmato, dimensioni.width > 0 else { return }
        let prima = fi.elenco(esercizio).filter { $0.id != io.id && $0.data < io.data }.map { fi.scheda($0) }.first {
            $0.seduta == seduta && $0.cerchio?.count == 5
        }
        guard let s = prima, let q = s.cerchio, let d = s.diametro else { return }
        let largo = Double(dimensioni.width), alto = Double(dimensioni.height); let x = q[0] * largo, y = q[1] * alto, raggio = q[2] * largo
        let p = piccole; var trovato = cerchio
        if trovato == nil {
            cerca = true; trovato = await Task.detached(priority: .userInitiated) { RicercaDisco.disco(p, tocco: (x, y)) }.value; cerca = false
        }
        guard fase == .prepara, dal == 0, let c = trovato, hypot(c.x - x, c.y - y) < raggio, abs(c.raggio / raggio - 1) < 0.08 else { return }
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
        guard dal == t else { return }; immagine = s.mostrata; piccole = s.piccole; if fase == .apre { fase = .prepara }; await proponi()
    }
    /// Una testa o un oggetto tondo dello sfondo possono sembrare un disco: si propone solo ciò che è netto e quasi rotondo.
    func proponi() async {
        guard serveDisco, !piccole.isEmpty else { return }; let t = dal, p = piccole; cerca = true
        let c = await Task.detached(priority: .userInitiated) { RicercaDisco.disco(p) }.value; cerca = false
        if dal == t { cerchio = c.flatMap { $0.voto > 0.6 && $0.largo > 0.86 ? $0 : nil } }
    }
    func tocca(_ x: Double, _ y: Double) {
        let p = piccole; guard !p.isEmpty else { return }; cerca = true; Tatto.fai(nil)
        Task {
            let c = await Task.detached(priority: .userInitiated) { RicercaDisco.disco(p, tocco: (x, y)) }.value; cerca = false
            // se lì non si riconosce niente, un cerchio da sistemare a mano
            cerchio = c ?? Cerchio(x: x, y: y, raggio: Double(min(dimensioni.width, dimensioni.height)) * 0.1)
        }
    }
    func daCapo() async { rifatta = true; ricordato = false; soloCorpo = false; immagine = nil; await mostra(da: 0) }

    func misura() {
        guard let r = ripresa, let f = filmato, let fi = filmati, let come else { return }; let c = serveDisco ? cerchio : nil
        guard c != nil || !serveDisco else { return }
        var s = scheda; s.kg = peso; s.vista = vista; s.variante = variante; s.diametro = c == nil ? s.diametro : diametro; fase = .misura(0); esito = .nullo
        s.misura = nil; s.corpo = nil; s.percorso = nil; s.tolte = nil; s.tolteCorpo = nil
        if let c {
            s.cerchio = [c.x / Double(dimensioni.width), c.y / Double(dimensioni.height), c.raggio / Double(dimensioni.width), c.largo, c.piega]
            UserDefaults.standard.set(diametro, forKey: "disco-\(esercizio)")
        }
        let acceso = UIApplication.shared.isIdleTimerDisabled; UIApplication.shared.isIdleTimerDisabled = true
        let q = Misuratore.Richiesta(profilo: come.profilo, cerchio: c, diametro: diametro, scheda: s, dal: dal)
        lavoro = Task {
            defer { UIApplication.shared.isIdleTimerDisabled = acceso }
            let conto = Task.detached(priority: .userInitiated) {
                try Misuratore.misura(r, q) { [weak self] quanto in
                    Task { @MainActor in if let m = self, case .misura = m.fase { m.fase = .misura(quanto) } }
                }
            }
            do {
                let e = try await withTaskCancellationHandler {
                    try await conto.value
                } onCancel: {
                    conto.cancel()
                }
                s.misura = e.bilanciere.flatMap { $0.ripetizioni.isEmpty ? nil : $0 }; s.corpo = e.corpo.flatMap { $0.ripetizioni.isEmpty ? nil : $0 }
                guard s.analizzata else { fase = .guasto(perche(e)); return }
                s.lavoro = e.lavoro; s.quando = Date().timeIntervalSince1970 * 1000
                try fi.scrivi(e.curve, f); try fi.scrivi(s, f); scheda = s; curve = e.curve; fase = .esito; Tatto.fai("record"); consulta()
            } catch is CancellationError {
                if immagine == nil { await mostra(da: 0) } else { fase = .prepara }
            } catch {
                fase = .guasto("La ripresa non si è letta fino in fondo. Riprova; se succede ancora, rifai la ripresa.")
            }
        }
    }
    private func perche(_ e: Misuratore.Esito) -> String {
        if serveDisco {
            return
                "Ho seguito il disco, ma non ho visto ripetizioni complete: il bilanciere deve partire fermo, salire di almeno 10 centimetri e fermarsi prima che la ripresa finisca. Controlla anche che il cerchio fosse sul disco giusto."
        }
        let serve = come?.vedere.lowercased() ?? ""
        return e.corpo == nil
            ? "Non ho riconosciuto il corpo. Nell'immagine deve stare: \(serve). Aiutano una buona luce e nessun altro vicino."
            : "Ti ho visto, ma non ho riconosciuto ripetizioni complete. Parti fermo, fai la serie e fermati un attimo prima che la ripresa finisca. Nell'immagine deve stare: \(serve)."
    }
    func ferma() { lavoro?.cancel() }
    func lascia() { lavoro?.cancel(); salvaPeso() }

    /// Il carico si può scrivere anche dopo.
    func salvaPeso() { if scheda.analizzata, scheda.kg != peso { scheda.kg = peso; salva() } }
    /// Toglie una ripetizione dal bilanciere e dal corpo insieme: per tutti e due è lo stesso pezzo di filmato.
    func togli(_ inizio: Double) {
        let via = { (t: Double) in abs(t - inizio) < 0.02 }
        scheda.tolte = (scheda.tolte ?? []) + (scheda.misura?.ripetizioni.filter { via($0.inizio) } ?? [])
        scheda.tolteCorpo = (scheda.tolteCorpo ?? []) + (scheda.corpo?.ripetizioni.filter { via($0.inizio) } ?? [])
        scheda.misura?.ripetizioni.removeAll { via($0.inizio) }; scheda.corpo?.ripetizioni.removeAll { via($0.inizio) }; salva()
    }
    var tolte: Bool { scheda.tolte?.isEmpty == false || scheda.tolteCorpo?.isEmpty == false }
    func rimetti() {
        scheda.misura?.ripetizioni = ((scheda.misura?.ripetizioni ?? []) + (scheda.tolte ?? [])).sorted { $0.inizio < $1.inizio }
        scheda.corpo?.ripetizioni = ((scheda.corpo?.ripetizioni ?? []) + (scheda.tolteCorpo ?? [])).sorted { $0.inizio < $1.inizio }
        scheda.tolte = nil; scheda.tolteCorpo = nil; salva()
    }
    private func salva() {
        guard let f = filmato else { return }; scheda.quando = Date().timeIntervalSince1970 * 1000; try? filmati?.scrivi(scheda, f); consulta()
    }

    // ---- che cosa farne del video
    func alleggerisci() async {
        guard let r = ripresa, let f = filmato, let fi = filmati, !alleggerisce else { return }; alleggerisce = true; defer { alleggerisce = false }
        let u = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).mov")
        do { try await Misuratore.alleggerisci(r, in: u); try fi.sostituisci(f, con: u); ripresa = try await Misuratore.apri(f.url); leggera = true } catch {
            try? FileManager.default.removeItem(at: u)
        }
    }
    /// Il video se ne va, i numeri e i grafici restano.
    func soloRisultati() { if let f = filmato, filmati?.tieniSoloRisultati(esercizio, f) == true { withAnimation(.snappy(duration: 0.24)) { video = false } } }
    func elimina() -> Bool { filmato.map { filmati?.elimina(esercizio, $0) ?? false } ?? false }
}

/// Quanto manca, e come interrompere.
private struct Avanza: View {
    @ObservedObject var m: ModelloAnalisi
    let quanto: Double
    var body: some View {
        VStack(spacing: Misura.bordo) {
            ProgressView(value: quanto) {
                Text(m.serveDisco ? "Seguo il bilanciere e il corpo" : "Seguo il corpo").font(.headline)
            } currentValueLabel: {
                Text("\(Int(quanto * 100))%").monospacedDigit()
            }.tint(Color.gym)
            Text("Guardo la ripresa fotogramma per fotogramma, sul telefono. Più è lunga, più ci vuole.").font(.footnote)
                .foregroundStyle(Color.testo2).multilineTextAlignment(.center)
            Button("Annulla") { m.ferma() }.buttonStyle(StilePulsante(stile: "secondario", largo: false))
        }.padding(Misura.bordo * 2).frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
