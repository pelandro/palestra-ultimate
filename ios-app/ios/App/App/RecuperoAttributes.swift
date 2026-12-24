import ActivityKit
import Foundation

// Dati della Live Activity del recupero (0.51). Il file è condiviso: lo compilano sia l'app sia l'estensione «RecuperoWidget».
// Solo ciò che serve a mostrare il timer: gli orari di inizio e di fine (il conto lo fa il sistema, anche con l'app ferma)
// e, a parole, la serie che viene dopo.
@available(iOS 16.2, *)
struct RecuperoAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var inizio: Date
        var fine: Date
        var prossima: String
        var dettaglio: String
    }
    var seduta: String
}
