#if canImport(JavaScriptCore)
    import Foundation
    import JavaScriptCore

    /// Le regole dell'app (le stesse, provate, della versione web) dentro JavaScriptCore: nessuna pagina, nessuna rete, nessun file.
    /// Il motore può solo mandare messaggi, chiedere una scrittura all'archivio e leggere la copia d'emergenza. Gira sempre sulla stessa coda.
    public final class Motore: @unchecked Sendable {
        private let coda = DispatchQueue(label: "it.palestraultimate.motore", qos: .userInitiated)
        private let contesto: JSContext
        private var palestra: JSValue?
        private let ricevi: @Sendable (Json) -> Void

        /// `ricevi` è chiamato sulla coda del motore, un messaggio alla volta e in ordine.
        public init(archivio: Archivio, copie: Copie, guasto: @escaping @Sendable (String) -> Void = { _ in }, ricevi: @escaping @Sendable (Json) -> Void) {
            self.ricevi = ricevi
            contesto = JSContext(virtualMachine: JSVirtualMachine())
            contesto.name = "Palestra"
            contesto.exceptionHandler = { _, e in guasto(e?.toString() ?? "errore") }
            let g = contesto.globalObject!
            let manda: @convention(block) (String) -> Void = { t in if let m = try? Json(leggi: t) { ricevi(m) } }
            // un errore di scrittura torna alle regole come eccezione: la copia in memoria non cambia e la schermata lo dice
            func disco(_ fn: @escaping (String) throws -> Void) -> @convention(block) (String) -> Void {
                { t in
                    do { try fn(t) } catch { if let c = JSContext.current() { c.exception = JSValue(newErrorFromMessage: error.localizedDescription, in: c) } }
                }
            }
            let casuali: @convention(block) (Int) -> [Int] = { n in
                var r = SystemRandomNumberGenerator(); return (0..<max(0, min(n, 1024))).map { _ in Int(r.next() & 0xFF) }
            }
            let daParte: @convention(block) () -> Any = { copie.leggiEmergenza() ?? NSNull() }
            let metti: @convention(block) (String) -> Bool = { copie.salvaEmergenza($0) }
            let registro: @convention(block) (String) -> Void = { guasto($0) }
            g.setObject(manda, forKeyedSubscript: "__manda" as NSString)
            g.setObject(disco(archivio.scrivi(operazioni:)), forKeyedSubscript: "__scrivi" as NSString)
            g.setObject(disco(archivio.sostituisci(record:)), forKeyedSubscript: "__sostituisci" as NSString)
            g.setObject(casuali, forKeyedSubscript: "__casuali" as NSString)
            g.setObject(daParte, forKeyedSubscript: "__daParte" as NSString)
            g.setObject(metti, forKeyedSubscript: "__mettiDaParte" as NSString)
            g.setObject(["error": registro, "warn": registro, "log": registro], forKeyedSubscript: "console" as NSString)
        }

        /// `testo` è il contenuto di motore.js; `dati` tutto l'archivio.
        public func avvia(testo: String, dati: String) {
            coda.async { [self] in
                contesto.evaluateScript(testo, withSourceURL: URL(string: "motore.js"))
                palestra = contesto.objectForKeyedSubscript("Palestra")
                guard palestra?.isObject == true else { return ricevi(["tipo": "guasto"]) }
                palestra?.invokeMethod("avvia", withArguments: [dati])
            }
        }

        /// Chiama una funzione del motore. I valori passano come testo JSON.
        public func chiama(_ nome: String, _ argomenti: Any...) {
            let a = argomenti.map { $0 as? NSObject ?? NSNull() }
            coda.async { [self] in palestra?.invokeMethod(nome, withArguments: a) }
        }
    }
#endif
