import Combine
import UIKit
import Capacitor
import UserNotifications

// Parti native dell'app iOS: il feedback tattile di sistema e (in `BarraNativa.swift`) la barra delle schede di sistema, con il vetro liquido di iOS 26.
// Tutto il resto dell'app resta la pagina web. La pagina parla con questo file tramite il plugin «Nativo» (metodi `barra` e `tocco`);
// se qualcosa qui non parte, la pagina tiene la sua barra e le sue vibrazioni e l'app funziona lo stesso.

// MARK: - Modello condiviso tra plugin e vista

final class BarraModello: ObservableObject {
    static let shared = BarraModello()

    struct Scheda: Identifiable, Equatable {
        let id: String
        let titolo: String
        let simbolo: String
    }

    @Published var schede: [Scheda] = []
    @Published var attiva: String = ""
    @Published var visibile: Bool = false
    @Published var ridotta: Bool = false
    /// «scuro», «chiaro» o vuoto (segue il telefono): è il tema scelto nell'app, che può non coincidere con quello di iOS.
    @Published var tema: String = ""

    /// Scrive un comando JavaScript nella pagina (impostato dal plugin quando si carica).
    var scriviNellaPagina: ((String) -> Void)?

    func scegli(_ id: String) {
        guard !id.isEmpty else { return }
        scriviNellaPagina?("window.__schedaNativa && window.__schedaNativa(\(JSONEncoderDiStringa.codifica(id)))")
    }
}

enum JSONEncoderDiStringa {
    /// Una stringa pronta da mettere dentro uno script (con le virgolette e i caratteri speciali protetti).
    static func codifica(_ s: String) -> String {
        guard let dati = try? JSONSerialization.data(withJSONObject: [s], options: []),
              let testo = String(data: dati, encoding: .utf8),
              testo.count >= 2 else { return "\"\"" }
        return String(testo.dropFirst().dropLast())
    }
}

// MARK: - Feedback tattile

enum Tatto {
    private static let leggero = UIImpactFeedbackGenerator(style: .light)
    private static let medio = UIImpactFeedbackGenerator(style: .medium)
    private static let forte = UIImpactFeedbackGenerator(style: .heavy)
    private static let selezione = UISelectionFeedbackGenerator()
    private static let notifica = UINotificationFeedbackGenerator()

    static func fai(_ stile: String) {
        switch stile {
        case "medio": medio.impactOccurred()
        case "forte": forte.impactOccurred()
        case "selezione": selezione.selectionChanged()
        case "successo": notifica.notificationOccurred(.success)
        case "avviso": notifica.notificationOccurred(.warning)
        case "errore": notifica.notificationOccurred(.error)
        default: leggero.impactOccurred()
        }
    }
}

// MARK: - Plugin

@objc(NativoPlugin)
public class NativoPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativoPlugin"
    public let jsName = "Nativo"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "barra", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tocco", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "avvisoRecupero", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "annullaAvviso", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "salvaBackup", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "attivitaSeduta", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "chiudiAttivita", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saluteAutorizza", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saluteScrivi", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saluteElimina", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "salutePeso", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saluteAttivita", returnType: CAPPluginReturnPromise)
    ]

    @objc override public func load() {
        BarraModello.shared.scriviNellaPagina = { [weak self] js in
            DispatchQueue.main.async { self?.bridge?.webView?.evaluateJavaScript(js, completionHandler: nil) }
        }
    }

    /// Imposta la barra: `schede` [{id, titolo, simbolo}], `attiva`, `visibile`, `ridotta`, `tema`.
    @objc func barra(_ call: CAPPluginCall) {
        // Si legge l'elenco grezzo: i tipi di Capacitor (JSObject) potrebbero non riconoscere i valori e lasciare la barra vuota senza dire nulla.
        let grezzo = (call.options["schede"] as? [Any]) ?? []
        let elenco = grezzo.compactMap { voce -> BarraModello.Scheda? in
            guard let o = voce as? [String: Any],
                  let id = o["id"] as? String, let titolo = o["titolo"] as? String, let simbolo = o["simbolo"] as? String else { return nil }
            return BarraModello.Scheda(id: id, titolo: titolo, simbolo: simbolo)
        }
        let attiva = call.getString("attiva") ?? ""
        let visibile = call.getBool("visibile") ?? false
        let ridotta = call.getBool("ridotta") ?? false
        let tema = call.getString("tema") ?? ""
        DispatchQueue.main.async {
            let m = BarraModello.shared
            if m.schede != elenco { m.schede = elenco }
            if m.tema != tema { m.tema = tema }
            if m.visibile != visibile { m.visibile = visibile }
            if m.ridotta != ridotta { m.ridotta = ridotta }
            if m.attiva != attiva { m.attiva = attiva }
            // la pagina nasconde la sua barra solo se questa ha davvero ricevuto tutte le schede
            call.resolve(["schede": elenco.count])
        }
    }

    /// Feedback tattile: `stile` = leggero, medio, forte, selezione, successo, avviso, errore.
    @objc func tocco(_ call: CAPPluginCall) {
        let stile = call.getString("stile") ?? "leggero"
        DispatchQueue.main.async {
            Tatto.fai(stile)
            call.resolve()
        }
    }

    /// Notifica locale a fine recupero: `secondi` da adesso, `titolo` e `testo`. Si programma sul telefono (nessun server) e suona anche
    /// con l'app in secondo piano. Il permesso si chiede la prima volta; se è negato non succede nulla e la pagina tiene il suo timer.
    @objc func avvisoRecupero(_ call: CAPPluginCall) {
        let secondi = call.getDouble("secondi") ?? 0
        guard secondi >= 1 else { call.resolve(["programmato": false]); return }
        let titolo = call.getString("titolo") ?? "Recupero finito"
        let testo = call.getString("testo") ?? ""
        let centro = UNUserNotificationCenter.current()
        centro.requestAuthorization(options: [.alert, .sound]) { concesso, _ in
            guard concesso else { call.resolve(["programmato": false]); return }
            let contenuto = UNMutableNotificationContent()
            contenuto.title = titolo
            contenuto.body = testo
            contenuto.sound = UNNotificationSound.default
            let quando = UNTimeIntervalNotificationTrigger(timeInterval: secondi, repeats: false)
            let richiesta = UNNotificationRequest(identifier: "recupero", content: contenuto, trigger: quando)
            centro.removePendingNotificationRequests(withIdentifiers: ["recupero"])
            centro.add(richiesta) { errore in
                call.resolve(["programmato": errore == nil])
            }
        }
    }

    /// Toglie l'avviso di fine recupero (recupero chiuso o cambiato).
    @objc func annullaAvviso(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["recupero"])
        call.resolve()
    }

    /// Copia automatica dei dati: scrive il file di backup nella cartella dell'app, visibile nell'app «File» (Su iPhone → Palestra).
    /// Si tengono solo le ultime 7 copie. È una copia sullo stesso telefono: non sostituisce il backup salvato altrove.
    @objc func salvaBackup(_ call: CAPPluginCall) {
        guard let nome = call.getString("nome"), let testo = call.getString("testo"),
              nome.hasPrefix("palestra-backup-"), nome.hasSuffix(".json"), !nome.contains("/") else {
            call.reject("Dati del backup non validi")
            return
        }
        DispatchQueue.global(qos: .utility).async {
            do {
                let gestore = FileManager.default
                let cartella = try gestore.url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
                try testo.write(to: cartella.appendingPathComponent(nome), atomically: true, encoding: .utf8)
                let copie = ((try? gestore.contentsOfDirectory(atPath: cartella.path)) ?? [])
                    .filter { $0.hasPrefix("palestra-backup-") && $0.hasSuffix(".json") }
                    .sorted()
                if copie.count > 7 {
                    for vecchia in copie.prefix(copie.count - 7) {
                        try? gestore.removeItem(at: cartella.appendingPathComponent(vecchia))
                    }
                }
                call.resolve(["salvato": true])
            } catch {
                call.reject("Non riesco a salvare la copia dei dati")
            }
        }
    }

    // MARK: Live Activity della seduta (iOS 16.2+)

    /// Lo stato arriva dalla pagina (core/schermoBlocco.js). Orari in millisecondi dal 1970; `fine` a 0 fuori dal recupero.
    @objc func attivitaSeduta(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["mostrata": false]); return }
        func data(_ chiave: String) -> Date? {
            guard let ms = call.getDouble(chiave), ms > 0 else { return nil }
            return Date(timeIntervalSince1970: ms / 1000)
        }
        var inizio = data("inizio")
        var fine = data("fine")
        // un intervallo rovesciato farebbe chiudere l'estensione: senza un recupero valido si mostra la serie
        if let i = inizio, let f = fine, f > i { } else { inizio = nil; fine = nil }
        let stato = RecuperoAttributes.ContentState(
            iniziata: data("iniziata") ?? Date(),
            inizio: inizio,
            fine: fine,
            esercizio: call.getString("esercizio") ?? "",
            dettaglio: call.getString("dettaglio") ?? "",
            fatte: call.getInt("fatte") ?? 0,
            previste: call.getInt("previste") ?? 0
        )
        let seduta = call.getString("seduta") ?? "Seduta"
        Task { @MainActor in
            let mostrata = await AttivitaRecupero.mostra(stato, seduta: seduta)
            call.resolve(["mostrata": mostrata])
        }
    }

    @objc func chiudiAttivita(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        Task { @MainActor in
            await AttivitaRecupero.chiudi()
            call.resolve()
        }
    }

    // MARK: Apple Salute

    @objc func saluteAutorizza(_ call: CAPPluginCall) {
        Salute.autorizza(scrivi: call.getBool("scrivi") ?? false, peso: call.getBool("peso") ?? false, attivita: call.getBool("attivita") ?? false) { ok in
            call.resolve(["disponibile": Salute.disponibile, "ok": ok])
        }
    }

    @objc func saluteScrivi(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let inizio = call.getDouble("inizio"), let fine = call.getDouble("fine") else {
            call.reject("Dati dell'allenamento non validi")
            return
        }
        Salute.scrivi(id: id, inizio: Date(timeIntervalSince1970: inizio / 1000), fine: Date(timeIntervalSince1970: fine / 1000)) { call.resolve($0) }
    }

    @objc func saluteElimina(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject("Manca l'identificativo"); return }
        Salute.elimina(id: id) { call.resolve() }
    }

    @objc func salutePeso(_ call: CAPPluginCall) {
        Salute.peso { call.resolve($0) }
    }

    @objc func saluteAttivita(_ call: CAPPluginCall) {
        let dal = Date(timeIntervalSince1970: (call.getDouble("dal") ?? 0) / 1000)
        Salute.attivita(dal: dal) { call.resolve(["attivita": $0]) }
    }
}
