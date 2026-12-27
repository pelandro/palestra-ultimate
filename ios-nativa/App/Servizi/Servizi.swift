import AudioToolbox
import Nucleo
import os
import UIKit
import UserNotifications

/// Ciò che il motore può chiedere al telefono. Ogni richiesta ha una risposta: se qualcosa non è disponibile la risposta è vuota,
/// e la schermata lo dice invece di fingere.
@MainActor final class Servizi {
    let registro = Logger(subsystem: "it.palestraultimate.app", category: "app")
    let copie = Copie(documenti: .documentsDirectory, interna: Luoghi.interna)
    let blocco = SchermoBlocco()
    let avvisi = Avvisi()
    let garmin = Garmin()
    /// Una domanda alle regole dell'app, da una schermata del telefono (nome del comando, dati): la mette la regia.
    var chiedi: @MainActor (String, Json) async -> Json = { _, _ in .nullo }

    func esegui(_ nome: String, _ d: Json) async -> Json {
        switch nome {
        case "apri": if let u = d["url"].testo.flatMap(URL.init), u.scheme == "https" { await UIApplication.shared.open(u) }
        case "copia": UIPasteboard.general.string = d["testo"].testo; return ["conto": .numero(Double(UIPasteboard.general.changeCount))]
        case "appunti": return ["conto": .numero(Double(UIPasteboard.general.changeCount)), "testo": .vero(UIPasteboard.general.hasStrings)]  // solo «c'è un testo nuovo»: il contenuto si legge al tocco
        case "incolla": return Json(UIPasteboard.general.string)
        case "condividi": return .vero(await Finestre.condividi([d["testo"].testo ?? ""]))
        case "condividi-file": return .vero(await Finestre.condividi(nome: d["nome"].testo ?? "dati.json", testo: d["testo"].testo ?? ""))
        case "scegli-file": if let t = await Finestre.scegliFile() { return ["testo": .testo(t)] }
        case "copia-salva": let c = copie; let t = d["testo"].testo ?? ""; return .vero(await Task.detached { c.salvaRipristino(t) }.value)
        case "copia-leggi": return Json(copie.leggiRipristino())
        case "copia-togli": copie.togliRipristino()
        case "copia-giornaliera":
            let c = copie; let n = d["nome"].testo ?? "", t = d["testo"].testo ?? ""
            let ok = await Task.detached { c.salvaGiornaliera(nome: n, testo: t) }.value
            await CartellaCopie.salva(giorno: String(n.dropFirst("palestra-backup-".count).dropLast(".json".count)), testo: t); return .vero(ok)
        case "cartella-scegli": if let u = await Finestre.scegliCartella(), CartellaCopie.scegli(u) { return ["nome": .testo(u.lastPathComponent)] }
        case "cartella-togli": CartellaCopie.togli()
        case "preferenza": if let k = d["chiave"].testo { UserDefaults.standard.set(d["valore"].testo, forKey: "pref-\(k)") }
        case "tocco": Tatto.fai(d["genere"].testo)
        case "seduta": seduta(d)
        case "seduta-chiusa": seduta([:])
        case "salute-autorizza":
            return [
                "disponibile": .vero(
                    await Salute.autorizza(scrivi: d["scrivi"].acceso, peso: d["peso"].acceso, attivita: d["attivita"].acceso, sforzo: d["sforzo"].acceso))
            ]
        case "salute-scrivi":
            if let id = d["id"].testo, let i = d["inizio"].data, let f = d["fine"].data {
                return await Salute.scrivi(id: id, inizio: i, fine: f, sforzo: d["sforzo"].numero)
            }
        case "salute-elimina": if let id = d["id"].testo { await Salute.elimina(id: id) }
        case "notifiche-autorizza": return .vero(await avvisi.autorizza())
        case "garmin-stato": return garmin.stato
        case "garmin-salva": garmin.salva(d)
        case "garmin-togli": garmin.togli()
        case "garmin-scarica": return await garmin.scarica(d)
        case "garmin-qr": return .testo(await garmin.mostraQR())
        case "garmin-leggi-qr": return .testo(await garmin.leggiQR())
        case "filmati":
            if let e = d["esercizio"].testo {
                let chiedi = chiedi
                await Finestre.mostra(
                    Tecnica(
                        esercizio: e, nome: d["nome"].testo ?? "", filmati: Luoghi.filmati, misurabile: d["misurabile"].acceso, kg: d["kg"].numero,
                        seduta: d["seduta"].testo, serie: d["serie"].testo, subito: d["subito"].acceso, chiedi: { await chiedi("velocita", $0) }))
                return .numero(Double(Luoghi.filmati.elenco(e).count))
            }
        case "filmati-misure": return Tecnica.misure(d["esercizio"].testo ?? "", Luoghi.filmati)
        case "filmati-conta": return .numero(Double(Luoghi.filmati.elenco(d["esercizio"].testo ?? "").count))
        case "dispositivo":
            let i = Bundle.main.infoDictionary; let g = garmin.stato
            async let peso = d["peso"].acceso ? Salute.peso() : .nullo
            async let attivita = d["dal"].data.map { t in Task { await Salute.attivita(dal: t) } }?.value ?? .nullo
            return [
                "recuperoNascosto": Json(UserDefaults.standard.string(forKey: "pref-recuperoNascosto")), "cartella": Json(CartellaCopie.nome),
                "cartellaErrore": .vero(CartellaCopie.errore), "garmin": .vero(g["url"].esiste && g["token"].acceso), "pesoSalute": await peso,
                "attivitaSalute": await attivita,
                "versione": Json(i?["CFBundleShortVersionString"] as? String), "build": Json(i?["CFBundleVersion"] as? String),
                "ios": .testo(UIDevice.current.systemVersion)
            ]
        default: break
        }
        return .nullo
    }

    /// Schermata di blocco, notifica di fine recupero e schermo acceso seguono la seduta.
    private func seduta(_ d: Json) {
        blocco.mostra(d["blocco"])
        avvisi.recupero(fine: d["avviso"]["fine"].data, testo: d["avviso"]["testo"].testo ?? "")
    }
}

/// La cartella dove finisce anche la copia automatica: la sceglie l'utente (per esempio in iCloud Drive) e l'app ricorda solo quella.
@MainActor enum CartellaCopie {
    private static var d: UserDefaults { .standard }
    static var nome: String? { d.string(forKey: "cartella-nome") }
    static var errore: Bool { d.bool(forKey: "cartella-errore") }
    static func scegli(_ u: URL) -> Bool {
        let aperta = u.startAccessingSecurityScopedResource(); defer { if aperta { u.stopAccessingSecurityScopedResource() } }
        guard let b = try? u.bookmarkData() else { return false }
        d.set(b, forKey: "cartella"); d.set(u.lastPathComponent, forKey: "cartella-nome"); d.set(false, forKey: "cartella-errore"); return true
    }
    static func togli() { ["cartella", "cartella-nome", "cartella-errore"].forEach(d.removeObject) }
    static func salva(giorno: String, testo: String) async {
        guard let b = d.data(forKey: "cartella") else { return }
        let r: (ok: Bool, nuovo: Data?) = await Task.detached {
            var vecchio = false; guard let u = try? URL(resolvingBookmarkData: b, bookmarkDataIsStale: &vecchio) else { return (false, nil) }
            let aperta = u.startAccessingSecurityScopedResource(); defer { if aperta { u.stopAccessingSecurityScopedResource() } }
            return (Copie.salva(fuori: u, giorno: giorno, testo: testo), vecchio ? try? u.bookmarkData() : nil)
        }.value
        if let n = r.nuovo { d.set(n, forKey: "cartella") }
        d.set(!r.ok, forKey: "cartella-errore")
    }
}

/// La notifica di fine recupero: programmata sul telefono, nessun server.
@MainActor final class Avvisi {
    private let id = "recupero"
    func autorizza() async -> Bool { (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) ?? false }
    func recupero(fine: Date?, testo: String) {
        let c = UNUserNotificationCenter.current(); c.removePendingNotificationRequests(withIdentifiers: [id])
        guard let fine, fine.timeIntervalSinceNow > 1 else { return }
        c.removeDeliveredNotifications(withIdentifiers: [id])
        let n = UNMutableNotificationContent(); n.title = "Recupero finito"; n.body = testo; n.sound = .default; n.interruptionLevel = .active
        n.userInfo = ["via": "palestra://avvia"]
        c.add(
            UNNotificationRequest(
                identifier: id, content: n, trigger: UNTimeIntervalNotificationTrigger(timeInterval: fine.timeIntervalSinceNow, repeats: false)))
    }
}

/// Il collegamento con il Worker dell'utente. Il token sta solo nel Portachiavi e non arriva mai alle schermate.
@MainActor final class Garmin {
    private let campi = ["ultimaProva", "ultimoTentativo"]
    var stato: Json {
        var o: [String: Json] = [
            "url": Json(Portachiavi.leggi("garmin-url")), "token": .vero(Portachiavi.leggi("garmin-token") != nil),
            "auto": .vero(UserDefaults.standard.object(forKey: "garmin-auto") as? Bool ?? true)
        ]
        for c in campi { o[c] = Json(UserDefaults.standard.string(forKey: "garmin-\(c)")) }
        return .oggetto(o.filter { $0.value.esiste })
    }
    func salva(_ d: Json) {
        if let u = d["url"].testo { Portachiavi.scrivi("garmin-url", u) }
        if let t = d["token"].testo, !t.isEmpty { Portachiavi.scrivi("garmin-token", t) }
        if case .vero(let a) = d["auto"] { UserDefaults.standard.set(a, forKey: "garmin-auto") }
        for c in campi { if let v = d[c].testo { UserDefaults.standard.set(v, forKey: "garmin-\(c)") } }
    }
    func togli() {
        ["garmin-url", "garmin-token"].forEach(Portachiavi.togli); (campi + ["auto"]).forEach { UserDefaults.standard.removeObject(forKey: "garmin-\($0)") }
    }
    // Un codice QR porta il collegamento su un altro telefono. Si disegna e si legge qui, senza rete e senza servizi: alle schermate arriva solo l'esito.
    func mostraQR() async -> String {
        guard let u = Portachiavi.leggi("garmin-url"), let t = Portachiavi.leggi("garmin-token"), let testo = CollegamentoQR(indirizzo: u, token: t).testo
        else { return "assente" }
        guard await Finestre.sbloccato("Mostrare il codice del collegamento Garmin") else { return "annullato" }
        await Finestre.mostra(MostraQR(testo: testo)); return "ok"
    }
    func leggiQR() async -> String {
        switch await LeggiQR.leggi() {
        case .negata: return "negata"
        case .assente: return "assente"
        case .chiusa: return "annullato"
        case .testo(let s):
            guard let c = CollegamentoQR(testo: s) else { return "altro" }
            guard
                await Finestre.conferma(
                    titolo: "Collegare Garmin?", testo: "Il codice contiene il collegamento a \(c.host). Continua solo se è il tuo Worker.", ok: "Collega")
            else { return "annullato" }
            Portachiavi.scrivi("garmin-url", c.indirizzo); Portachiavi.scrivi("garmin-token", c.token); return "ok"
        }
    }
    func scarica(_ intervallo: Json) async -> Json {
        guard let u = Portachiavi.leggi("garmin-url"), let t = Portachiavi.leggi("garmin-token"),
            let r = GarminWorker.richiesta(indirizzo: u, token: t, intervallo: intervallo)
        else { return ["errore": "indirizzo"] }
        do {
            let (dati, x) = try await URLSession.shared.data(for: r)
            return ["stato": .numero(Double((x as? HTTPURLResponse)?.statusCode ?? 0)), "testo": .testo(String(decoding: dati, as: UTF8.self))]
        } catch { return ["errore": (error as? URLError)?.code == .timedOut ? "tempo" : "rete"] }
    }
}

enum Portachiavi {
    private static func base(_ k: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "it.palestraultimate.app", kSecAttrAccount: k]
    }
    static func leggi(_ k: String) -> String? {
        var q = base(k); q[kSecReturnData] = true; var r: CFTypeRef?
        return SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess ? (r as? Data).map { String(decoding: $0, as: UTF8.self) } : nil
    }
    static func scrivi(_ k: String, _ v: String) {
        togli(k); var q = base(k); q[kSecValueData] = Data(v.utf8); q[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }
    static func togli(_ k: String) { SecItemDelete(base(k) as CFDictionary) }
}
