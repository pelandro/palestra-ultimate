import ActivityKit
import Foundation

// Dati della Live Activity della seduta (0.51 solo recupero, dalla 0.58 tutta la seduta). Il file è condiviso: lo compilano sia l'app
// sia l'estensione «RecuperoWidget». Solo ciò che serve: la serie da fare, quante ne sono state fatte e gli orari (i conti li fa il
// sistema, anche con l'app ferma).
@available(iOS 16.2, *)
struct RecuperoAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        /// Da quando si conta la durata della seduta (già senza le pause).
        var iniziata: Date
        /// Inizio e fine del recupero in corso; vuoti se non si sta recuperando.
        var inizio: Date?
        var fine: Date?
        var esercizio: String
        var dettaglio: String
        var fatte: Int
        var previste: Int
    }
    var seduta: String
}
