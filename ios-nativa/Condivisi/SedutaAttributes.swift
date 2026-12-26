import ActivityKit
import Foundation

/// Dati della Live Activity: solo ciò che si vede. I conti li fa il sistema dagli orari, anche con l'app ferma.
struct SedutaAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        /// Da quando si conta la durata (già senza le pause).
        var iniziata: Date
        /// Il recupero in corso; vuoti se non si sta recuperando.
        var inizio: Date?
        var fine: Date?
        var esercizio: String
        var dettaglio: String
        var fatte: Int
        var previste: Int
    }
    var seduta: String
}
