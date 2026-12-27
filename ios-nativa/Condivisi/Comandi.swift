import AppIntents
import os

/// Il ponte tra i pulsanti (schermata di blocco, Comandi rapidi) e l'app: lo imposta l'app quando si avvia.
@MainActor enum Ponte {
    static var comando: ((String) async -> Void)?
    static var avvia: (() -> Void)?
    /// Dal pulsante all'app, con una riga nel registro: se un tocco si perde si vede dove.
    static func premi(_ nome: String) async {
        Logger(subsystem: "it.palestraultimate.app", category: "pulsanti").notice(
            "\(nome, privacy: .public): \(comando == nil ? "app non pronta" : "arrivato", privacy: .public)")
        await comando?(nome)
    }
}

/// I pulsanti della Live Activity. iOS li esegue nel processo dell'app, anche con l'app chiusa.
struct SerieFatta: LiveActivityIntent {
    static let title: LocalizedStringResource = "Segna la serie fatta"
    static let isDiscoverable = false
    func perform() async throws -> some IntentResult { await Ponte.premi("fatta"); return .result() }
}
struct PiuRecupero: LiveActivityIntent {
    static let title: LocalizedStringResource = "Aggiungi 15 secondi al recupero"
    static let isDiscoverable = false
    func perform() async throws -> some IntentResult { await Ponte.premi("piu15"); return .result() }
}
struct SaltaRecupero: LiveActivityIntent {
    static let title: LocalizedStringResource = "Salta il recupero"
    static let isDiscoverable = false
    func perform() async throws -> some IntentResult { await Ponte.premi("salta"); return .result() }
}

/// «Inizia la seduta» in Comandi Rapidi, Spotlight, Siri e sul tasto Azione.
struct IniziaSeduta: AppIntent {
    static let title: LocalizedStringResource = "Inizia la seduta"
    static let description = IntentDescription("Apre la seduta in corso o quella prevista oggi.")
    static let openAppWhenRun = true
    @MainActor func perform() async throws -> some IntentResult { Ponte.avvia?(); return .result() }
}
