import Nucleo
import Observation
import SwiftUI
import WidgetKit

/// Una schermata aperta: il nome che la lega alla sua pagina nel motore, e l'indirizzo.
struct Posto: Hashable, Identifiable { let id: String; var href: String }

enum Scheda: String, CaseIterable, Identifiable {
    case oggi, calendario, schede, progressi, profilo
    var id: String { rawValue }
    var titolo: String { rawValue.prefix(1).uppercased() + rawValue.dropFirst() }
    var simbolo: String {
        switch self {
        case .oggi: "target"
        case .calendario: "calendar"
        case .schede: "dumbbell.fill"
        case .progressi: "chart.line.uptrend.xyaxis"
        case .profilo: "person.crop.circle"
        }
    }
    var href: String { "#/\(rawValue)" }
}

/// Ciò che si apre sopra la schermata.
struct Foglio: Identifiable, Equatable {
    enum Genere: Equatable { case pagina, scelta(Json), spiega(Json), recupero }
    let id: String
    let genere: Genere
    var piccolo = false
}

struct Toast: Equatable { let id = UUID(); let testo: String; let etichetta: String?; let azione: String? }

/// La regia: riceve i messaggi del motore e decide che cosa si vede. Le regole non stanno qui.
@MainActor @Observable
final class Regia {
    enum Fase: Equatable { case avvio, passaggio, pronta, guasto(String) }

    private(set) var fase = Fase.avvio {
        didSet {
            guard case .guasto = fase else { return }
            attese.values.joined().forEach { $0.resume() }; attese = [:]; domande.values.forEach { $0.resume(returning: .nullo) }; domande = [:]
        }
    }
    private(set) var pagine: [String: Json] = [:]
    var scheda = Scheda.oggi { didSet { if riassuntoFermo { riassumi() } } }
    private(set) var radici: [Scheda: Posto] = [:]
    private(set) var percorsi: [Scheda: [Posto]] = [:] { didSet { if riassuntoFermo { riassumi() } } }
    private(set) var fogli: [Foglio] = []
    private(set) var toast: Toast?
    /// La seduta in corso, per la striscia sopra la barra: nome, recupero.
    private(set) var viva: Json = .nullo
    private(set) var tema = UserDefaults.standard.string(forKey: "tema") ?? "auto"

    /// L'archivio non si apre (non è il passaggio dei dati a non essere riuscito): la schermata offre di recuperare.
    private(set) var archivioRotto = false
    @ObservationIgnored private var partenza: Task<Void, Never>?
    @ObservationIgnored private var motore: Motore?
    @ObservationIgnored private(set) var archivio: Archivio?
    @ObservationIgnored let servizi = Servizi()
    @ObservationIgnored private var contatore = 0
    @ObservationIgnored private var quandoPronta: [() -> Void] = []
    @ObservationIgnored private var attese: [String: [CheckedContinuation<Void, Never>]] = [:]
    @ObservationIgnored private var domande: [String: CheckedContinuation<Json, Never>] = [:]

    // MARK: Avvio

    /// L'app si avvia una volta sola, anche se la chiedono insieme la finestra e un pulsante della schermata di blocco.
    func avvia() async {
        if partenza == nil { partenza = Task { await prepara() } }
        await partenza?.value
    }
    private func prepara() async {
        archivioRotto = false
        servizi.chiedi = { [weak self] nome, d in await self?.chiedi(nome, d) ?? .nullo }
        do {
            let archivio = try Archivio(percorso: Luoghi.archivio.path)
            self.archivio = archivio
            #if DEBUG
                try await Prova.prepara(archivio)
            #endif
            if Migrazione.serve(archivio), VecchiaApp.possibile {
                fase = .passaggio
                if case .fallita(let perche) = await VecchiaApp().porta(in: archivio) {
                    servizi.registro.error("passaggio dei dati non riuscito"); fase = .guasto(perche); return
                }
            }
            guard let url = Bundle.main.url(forResource: "motore", withExtension: "js"), let testo = try? String(contentsOf: url, encoding: .utf8) else {
                fase = .guasto("L'app non è completa: reinstallala. I dati restano sul telefono."); return
            }
            let registro = servizi.registro
            let m = Motore(
                archivio: archivio, copie: servizi.copie, guasto: { registro.error("\($0, privacy: .private)") },
                ricevi: { [weak self] j in Task { @MainActor in self?.ricevi(j) } })
            motore = m
            m.avvia(testo: testo, dati: try archivio.tutto())
        } catch {
            archivio = nil; archivioRotto = (error as? ErroreArchivio) != .piuNuovo; servizi.registro.error("archivio non aperto")
            fase = .guasto("\(error.localizedDescription). Niente è stato cancellato.")
        }
    }
    /// Dopo un passaggio dei dati non riuscito: si parte lo stesso, con un archivio vuoto. I dati vecchi restano dove sono.
    func continuaSenza() async { try? archivio?.annota(Migrazione.nota, "rimandata"); await riprova() }
    func riprova() async { archivio = nil; motore = nil; partenza = nil; fase = .avvio; await avvia() }
    /// I file dell'archivio così come sono, da salvare altrove.
    var partiArchivio: [URL] {
        ["", "-wal", "-shm"].map { URL(fileURLWithPath: Luoghi.archivio.path + $0) }.filter { FileManager.default.fileExists(atPath: $0.path) }
    }
    /// Il giorno dell'ultima copia automatica che si può davvero leggere.
    var ultimaCopia: String? { servizi.copie.giornaliere().last { servizi.copie.leggiGiornaliera($0).flatMap(Copie.record) != nil } }
    /// L'archivio che non si apre si mette da parte, intero; al suo posto ne nasce uno nuovo, con i dati della copia o vuoto.
    func ricomincia(da copia: String?) async -> Bool {
        archivio = nil; motore = nil
        do {
            let record = try copia.map { n in
                guard let r = servizi.copie.leggiGiornaliera(n).flatMap(Copie.record) else { throw ErroreArchivio("La copia non si legge") }; return r
            }
            try servizi.copie.mettiDaParte(archivio: Luoghi.archivio)
            let nuovo = try Archivio(percorso: Luoghi.archivio.path); if let record { try nuovo.sostituisci(record: record) }
            try nuovo.annota(Migrazione.nota, "ripartito")
        } catch { servizi.registro.error("ripartenza non riuscita"); return false }
        await riprova(); return true
    }

    private func pronta() {
        for s in Scheda.allCases { let p = posto(s.href); radici[s] = p; percorsi[s] = [] }
        fase = .pronta
        motore?.chiama("apri", radici[scheda]!.href, radici[scheda]!.id)
        motore?.chiama("primoPiano"); motore?.chiama("riassunto")
        quandoPronta.forEach { $0() }; quandoPronta = []
    }
    /// Esegue adesso, o appena l'app è pronta (un collegamento può arrivare mentre si apre).
    func appenaPronta(_ fn: @escaping () -> Void) { if fase == .pronta { fn() } else { quandoPronta.append(fn) } }

    private func posto(_ href: String) -> Posto { contatore += 1; return Posto(id: "s\(contatore)", href: href) }
    private func apri(_ p: Posto) { motore?.chiama("apri", p.href, p.id) }
    private func chiudi(_ id: String) { pagine[id] = nil; motore?.chiama("chiudi", id) }

    // MARK: Comandi delle schermate

    func tocca(_ istanza: String, _ f: String, _ valore: Json?) { Scrittura.conferma(); motore?.chiama("tocca", istanza, f, valore?.scritto ?? "null") }
    func rispondi(_ id: String, _ valore: Json) { motore?.chiama("risposta", id, valore.scritto) }
    func scegli(_ s: Scheda) {
        if s == scheda {
            torna(s, a: 0)
        }  // un tocco sulla scheda attiva riporta all'inizio
        else {
            scheda = s
        }
        if let r = radici[s] { if pagine[r.id] == nil { apri(r) } else { aggiorna(r.id) } }
        if let p = percorsi[s]?.last { aggiorna(p.id) }
    }
    func torna(_ s: Scheda, a n: Int) {
        guard let v = percorsi[s], v.count > n else { return }
        percorsi[s] = Array(v.prefix(n)); v.dropFirst(n).forEach { chiudi($0.id) }
        if let id = percorsi[s]?.last?.id ?? radici[s]?.id { aggiorna(id) }
    }
    private func aggiorna(_ id: String) { motore?.chiama("aggiorna", id, false) }
    private var visibili: [String] { [percorsi[scheda]?.last?.id ?? radici[scheda]?.id].compactMap { $0 } + fogli.filter { $0.genere == .pagina }.map(\.id) }

    func apriRecupero(_ istanza: String) {
        if !fogli.contains(where: { $0.genere == .recupero }) { fogli.append(Foglio(id: "\(istanza)#recupero", genere: .recupero)) }
    }
    func spiega(_ titolo: String, _ testi: [String]) {
        contatore += 1
        fogli.append(Foglio(id: "i\(contatore)", genere: .spiega(["titolo": .testo(titolo), "testi": .lista(testi.map(Json.testo))]), piccolo: true))
    }
    /// Chiude il foglio al livello `i` e tutto ciò che ha sopra. Una scelta chiusa senza risposta vale «niente».
    func chiudiFogli(da i: Int = 0) {
        guard fogli.count > i else { return }
        let via = fogli[i...]; fogli.removeSubrange(i...)
        for f in via.reversed() {
            switch f.genere {
            case .pagina: chiudi(f.id)
            case .scelta: rispondi(f.id, .nullo)
            default: break
            }
        }
    }
    func risposta(_ f: Foglio, _ valore: Json) { guard let i = fogli.firstIndex(of: f) else { return }; fogli.removeSubrange(i...); rispondi(f.id, valore) }
    func toccaToast() { if let a = toast?.azione { tocca("", a, nil) }; toast = nil }
    func togliToast(_ t: Toast) { if toast == t { toast = nil } }

    // MARK: Da fuori: collegamenti, widget, Comandi rapidi, schermata di blocco

    func collegamento(_ url: URL) {
        guard url.scheme == "palestra" else { return }
        let via = ([url.host].compactMap { $0 } + url.pathComponents.filter { $0 != "/" }).joined(separator: "/")
        appenaPronta { [self] in
            if via == "avvia" { motore?.chiama("avviaSeduta") } else { vai("#/\(via.isEmpty ? "oggi" : via)", sostituisci: false, chiuse: true) }
        }
    }
    func avviaSeduta() { appenaPronta { [self] in motore?.chiama("avviaSeduta") } }
    /// Una schermata del telefono fa una domanda alle regole: la risposta torna con lo stesso id. Vuota se il motore non c'è.
    private func chiedi(_ nome: String, _ d: Json) async -> Json {
        guard fase == .pronta, let m = motore else { return .nullo }
        contatore += 1; let id = "d\(contatore)"
        return await withCheckedContinuation { c in
            domande[id] = c; m.chiama(nome, id, d.scritto)
        }
    }
    /// Un pulsante sulla schermata di blocco. Finisce quando il motore ha salvato: solo allora iOS può fermare di nuovo l'app.
    func comando(_ nome: String) async {
        await avvia()
        if case .guasto = fase { return }
        await withCheckedContinuation { c in
            attese[nome, default: []].append(c); appenaPronta { [self] in motore?.chiama("comando", nome) }
        }
        await servizi.blocco.fermo()
    }
    /// Il riassunto per i widget ricalcola tutta «Oggi»: non serve a ogni serie. Durante una seduta aspetta che la si lasci; altrove, che le
    /// modifiche siano finite. Uscendo dall'app si fa comunque (`sullosfondo`).
    @ObservationIgnored private var riassuntoFermo = false
    @ObservationIgnored private var riassuntoTra: Task<Void, Never>?
    private func riassumi() {
        riassuntoTra?.cancel(); riassuntoTra = nil
        if (percorsi[scheda]?.last?.href ?? "").hasPrefix("#/seduta/") { riassuntoFermo = true; return }
        riassuntoFermo = false
        riassuntoTra = Task { [weak self] in
            try? await Task.sleep(for: .seconds(1.5)); if !Task.isCancelled { self?.motore?.chiama("riassunto") }
        }
    }
    func primoPiano() { guard fase == .pronta else { return }; motore?.chiama("primoPiano"); visibili.forEach { motore?.chiama("aggiorna", $0, true) } }
    func sullosfondo() { riassuntoTra?.cancel(); riassuntoFermo = false; motore?.chiama("riassunto") }

    // MARK: Messaggi del motore

    private func ricevi(_ m: Json) {
        let istanza = m["istanza"].testo
        switch m["tipo"].testo {
        case "pronto": imposta(tema: m["tema"].testo); pronta()
        case "guasto": fase = .guasto("Le regole dell'app non si aprono. I dati sono al sicuro sul telefono.")
        case "pagina": if let i = istanza, esiste(i) { pagine[i] = m["pagina"] }
        case "foglio": if let i = istanza { fogli.append(Foglio(id: i, genere: .pagina, piccolo: m["misura"] == "media")) }
        case "chiudi":
            if let i = fogli.firstIndex(where: { $0.id == istanza }) {
                let via = fogli[i...]; fogli.removeSubrange(i...); via.dropFirst().forEach { chiudi($0.id) }; pagine[via.first!.id] = nil
            }
        case "vai": vai(m["href"].testo ?? "#/oggi", sostituisci: m["sostituisci"].acceso, chiuse: true)
        case "indietro": chiudiFogli(); let n = percorsi[scheda]?.count ?? 0; if n > 0 { torna(scheda, a: n - 1) }
        case "avviso": toast = Toast(testo: m["testo"].testo ?? "", etichetta: m["etichetta"].testo, azione: m["azione"].testo)
        case "spiega": spiega(m["titolo"].testo ?? "", m["testi"].testi)
        case "scelta": fogli.append(Foglio(id: m["id"].testo ?? "", genere: .scelta(m), piccolo: true))
        case "domanda": Finestre.domanda(m) { [weak self] si in self?.rispondi(m["id"].testo ?? "", .vero(si)) }
        case "cambiati": visibili.forEach(aggiorna); riassumi()
        case "fatto": attese.removeValue(forKey: m["nome"].testo ?? "")?.forEach { $0.resume() }
        case "esito": domande.removeValue(forKey: m["id"].testo ?? "")?.resume(returning: m["dati"])
        case "riassunto": if Riassunto.salva(m["dati"].scritto) { WidgetCenter.shared.reloadAllTimelines() }
        case "nativo": nativo(m)
        default: break
        }
    }
    private func esiste(_ i: String) -> Bool {
        radici.values.contains { $0.id == i } || percorsi.values.contains { $0.contains { $0.id == i } } || fogli.contains { $0.id == i } || i.hasPrefix("p")
    }

    private func vai(_ href: String, sostituisci: Bool, chiuse: Bool) {
        if chiuse { chiudiFogli() }
        let via = percorso(href)
        // la prima schermata di una scheda: si va a quella scheda
        if let s = Scheda.allCases.first(where: { $0.href == via }) {
            scheda = s; let v = percorsi[s] ?? []; percorsi[s] = []; v.forEach { chiudi($0.id) }
            if let r = radici[s], r.href == href, pagine[r.id] != nil { aggiorna(r.id) } else { cambiaRadice(s, href) }
            return
        }
        // la seduta è una sola: se è già aperta altrove, si torna lì
        if via.hasPrefix("#/seduta/") {
            for s in Scheda.allCases { if let i = percorsi[s]?.firstIndex(where: { percorso($0.href) == via }) { scheda = s; torna(s, a: i + 1); return } }
        }
        var v = percorsi[scheda] ?? []
        // da «Riepilogo» a «Recupero»: è una vista sorella della schermata principale, non una pagina sopra (niente «indietro» in più)
        if v.isEmpty, !sostituisci, let r = radici[scheda],
            pagine[r.id]?["schede"]["voci"].lista.contains(where: { percorso($0["href"].testo ?? "") == via }) ?? false
        {
            return cambiaRadice(scheda, href)
        }
        if sostituisci {
            if v.isEmpty { return cambiaRadice(scheda, href) }
            let tolta = v.removeLast()
            // dopo un salvataggio si torna alla schermata da cui si era partiti, senza averla due volte
            if let i = v.lastIndex(where: { percorso($0.href) == via }) { v[i...].forEach { chiudi($0.id) }; v.removeSubrange(i...) }
            let p = posto(href); v.append(p); apri(p); percorsi[scheda] = v; chiudi(tolta.id)
        } else {
            if let u = v.last, u.href == href { return aggiorna(u.id) }
            let p = posto(href); apri(p); percorsi[scheda] = v + [p]
        }
    }
    /// Mese, Settimana, Elenco: la vista sorella prende il posto di quella aperta, nella scheda in cui si trova.
    func sorella(_ istanza: String, _ href: String) {
        if radici[scheda]?.id == istanza { cambiaRadice(scheda, href) } else { vai(href, sostituisci: true, chiuse: false) }
    }
    private func percorso(_ h: String) -> String { String(h.split(separator: "?", maxSplits: 1).first ?? "") }
    private func cambiaRadice(_ s: Scheda, _ href: String) {
        let vecchia = radici[s]; let p = posto(href); if let v = vecchia { pagine[p.id] = pagine[v.id] }; radici[s] = p; apri(p)
        if let v = vecchia { chiudi(v.id) }
    }

    // MARK: Ciò che il motore chiede al telefono

    private func nativo(_ m: Json) {
        let d = m["dati"]; let nome = m["nome"].testo ?? ""
        switch nome {
        case "tema": imposta(tema: d["tema"].testo); return
        case "seduta": viva = d["viva"]
        case "seduta-chiusa": viva = .nullo
        default: break
        }
        Task {
            let r = await servizi.esegui(nome, d); if let id = m["id"].testo { rispondi(id, r) }
        }
    }
    private func imposta(tema t: String?) {
        tema =
            switch t {
            case "scuro", "dark": "scuro"
            case "chiaro", "light": "chiaro"
            default: "auto"
            }
        UserDefaults.standard.set(tema, forKey: "tema")
    }
    var schema: ColorScheme? { tema == "scuro" ? .dark : tema == "chiaro" ? .light : nil }
}

/// Dove stanno i dati. L'archivio è nella cartella dell'app (entra nel backup di iPhone) e si legge solo dopo il primo sblocco.
enum Luoghi {
    static let interna: URL = {
        let u = URL.applicationSupportDirectory.appending(path: "Palestra", directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(
            at: u, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
        return u
    }()
    static let archivio = interna.appending(path: "palestra.sqlite")
    static let filmati = Filmati(radice: interna.appending(path: "Filmati", directoryHint: .isDirectory))
}
