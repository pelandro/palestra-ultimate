import Foundation
import Nucleo

/// Come si analizza un esercizio: arriva dal motore (`perIlTelefono` in motore/movimento/profili.js), qui si esegue. Nullo se si può solo filmare.
struct Come {
    struct Variante: Identifiable, Hashable { let id: String, nome: String }
    struct Posto: Identifiable, Hashable { let id: Vista, nome: String, dice: String }
    let profilo: Profilo, varianti: [Variante], viste: [Posto]
    /// Dove mettere il telefono, e che cosa deve stare nell'immagine.
    let ripresa: String, vedere: String
    /// Quelle dell'ultima volta: di solito sono le stesse.
    let variante: String?, vista: Vista

    init?(_ j: Json) {
        guard j["profilo"].esiste, let p = try? JSONDecoder().decode(Profilo.self, from: Data(j["profilo"].scritto.utf8)) else { return nil }
        profilo = p; varianti = j["varianti"].lista.compactMap { v in v["id"].testo.map { Variante(id: $0, nome: v["nome"].testo ?? $0) } }
        viste = j["viste"].lista.compactMap { v in
            v["id"].testo.flatMap(Vista.init).map { Posto(id: $0, nome: v["nome"].testo ?? "", dice: v["dice"].testo ?? "") }
        }
        ripresa = j["ripresa"]["testo"].testo ?? ""; vedere = j["ripresa"]["vedere"].testo ?? ""; variante = j["variante"].testo
        vista = j["vista"].testo.flatMap(Vista.init) ?? p.viste.first ?? .lato
    }
    /// Solo di lato, con un disco di diametro noto, i pixel diventano metri.
    func disco(_ v: Vista) -> Bool { profilo.attrezzo == .disco && v == .lato }
    /// Il corpo dice qualcosa anche da solo?
    var corpo: Bool { profilo.sdraiato != true && (!profilo.angoli.isEmpty || viste.count > 1) }
}

/// Come si scrivono i numeri di questa parte dell'app.
enum Cifre {
    /// Una velocità si legge con due decimali: «0,62».
    static func due(_ v: Double) -> String { String(format: "%.2f", v).replacingOccurrences(of: ".", with: ",") }
    static func uno(_ v: Double) -> String { String(format: "%.1f", v).replacingOccurrences(of: ".", with: ",") }
    /// Un angolo è una stima: di cinque in cinque (il passo lo dà il motore).
    static func gradi(_ v: Double, _ passo: Double) -> String { let p = max(1, passo); return "\(Int((v / p).rounded() * p))°" }
}
