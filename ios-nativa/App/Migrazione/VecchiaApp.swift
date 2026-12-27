import Foundation
import Nucleo
import WebKit

/// L'unico punto in cui si usa una vista web, e non è una schermata: iOS non dà altro modo di aprire l'archivio (IndexedDB) lasciato dalla
/// versione precedente, che era un involucro web con lo stesso identificativo. Si legge una volta, si controlla e si butta via la vista;
/// l'archivio vecchio non si tocca.
@MainActor final class VecchiaApp: NSObject, WKURLSchemeHandler, WKNavigationDelegate {
    /// Senza i dati di WebKit non c'è mai stata una versione precedente: non si crea nessuna vista.
    static var possibile: Bool { FileManager.default.fileExists(atPath: URL.libraryDirectory.appending(path: "WebKit").path) }

    private var vista: WKWebView?
    private var caricata: CheckedContinuation<Bool, Never>?

    func porta(in archivio: Archivio) async -> Migrazione.Esito {
        guard await apri() else { return .fallita("non riesco ad aprire i dati della versione precedente") }
        defer { vista = nil }
        guard let t = try? await vista?.callAsyncJavaScript(Self.lettura, contentWorld: .page) as? String, let j = try? Json(leggi: t) else {
            return .fallita("non riesco a leggere i dati della versione precedente")
        }
        let esito = Migrazione.applica(j, a: archivio)
        if case .fallita = esito { return esito }
        // indirizzo e token del Worker Garmin: dalla memoria della pagina al Portachiavi
        if let g = j["garmin"].testo, let v = try? Json(leggi: g) { Garmin().salva(v) }
        if let e = j["emergenza"].testo { _ = Copie(documenti: .documentsDirectory, interna: Luoghi.interna).salvaEmergenza(e) }
        return esito
    }

    private func apri() async -> Bool {
        let c = WKWebViewConfiguration(); c.websiteDataStore = .default(); c.setURLSchemeHandler(self, forURLScheme: "capacitor")
        let v = WKWebView(frame: .zero, configuration: c); v.navigationDelegate = self; vista = v
        return await withCheckedContinuation {
            caricata = $0; v.load(URLRequest(url: URL(string: "capacitor://localhost/passaggio.html")!))
            Task {
                try? await Task.sleep(for: .seconds(45)); finita(false)
            }
        }
    }
    private func finita(_ ok: Bool) { caricata?.resume(returning: ok); caricata = nil }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { finita(true) }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { finita(false) }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { finita(false) }
    // una pagina vuota nello stesso «luogo» della vecchia app: basta a rivedere il suo archivio
    func webView(_ w: WKWebView, start t: WKURLSchemeTask) {
        t.didReceive(
            HTTPURLResponse(url: t.request.url!, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/html; charset=utf-8"])!)
        t.didReceive(Data("<!doctype html><title>Passaggio</title>".utf8)); t.didFinish()
    }
    func webView(_ w: WKWebView, stop t: WKURLSchemeTask) {}

    private static let lettura = """
        const memoria = (k) => { try { return localStorage.getItem(k); } catch { return null; } }
        const altro = { garmin: memoria('pu-garmin-collegamento'), emergenza: memoria('palestra-seduta-emergenza') }
        const elenco = await indexedDB.databases()
        if (!elenco.some((d) => d.name === 'palestra-ultimate')) return JSON.stringify({ trovato: false, ...altro })
        const attesa = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })
        const db = await attesa(indexedDB.open('palestra-ultimate'))
        const nomi = [...db.objectStoreNames]; const record = []; const conteggi = {}
        if (nomi.length) {
          const t = db.transaction(nomi, 'readonly')
          for (const s of nomi) { const o = t.objectStore(s); const [v, n] = await Promise.all([attesa(o.getAll()), attesa(o.count())]); conteggi[s] = n; for (const x of v) record.push({ store: s, id: x.id, json: JSON.stringify(x) }); }
        }
        db.close()
        return JSON.stringify({ trovato: true, conteggi, record, ...altro })
        """

    #if DEBUG
        /// Solo per le prove nel simulatore: scrive un archivio come lo lasciava la versione precedente.
        func simula(record: String) async -> Bool {
            guard await apri() else { return false }
            defer { vista = nil }
            return
                (try? await vista?.callAsyncJavaScript(
                    """
                    const attesa = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })
                    const r = indexedDB.open('palestra-ultimate', 4); const v = JSON.parse(testo); const nomi = ['exercises', 'programs', 'programVersions', 'workouts', 'profileHistory', 'kv', 'events', 'tests', 'proposals', 'recovery']
                    r.onupgradeneeded = () => nomi.forEach((s) => r.result.createObjectStore(s, { keyPath: 'id' }))
                    const db = await attesa(r); const t = db.transaction(nomi, 'readwrite'); for (const x of v) t.objectStore(x.store).put(JSON.parse(x.json))
                    await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = () => no(t.error); }); db.close(); return true
                    """, arguments: ["testo": record], contentWorld: .page) as? Bool) ?? false
        }
    #endif
}
