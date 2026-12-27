import Foundation

/// Le poche parole per i widget, scritte dall'app nella cartella condivisa. Nessun dato di salute, nessun carico.
struct Riassunto: Codable {
    struct Giorno: Codable, Hashable { var breve: String?; var numero: Int; var stato: String?; var oggi: Bool }
    struct Corso: Codable, Hashable { var nome: String }
    var data: String
    var inCorso: Corso?
    var titolo: String
    var nome: String?
    var sotto: String?
    var svolte: Int
    var previste: Int
    var giorni: [Giorno]

    static let gruppo = "group.it.palestraultimate.app"
    private static var file: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: gruppo)?.appending(path: "riassunto.json") }
    /// Vero se è cambiato qualcosa.
    static func salva(_ t: String) -> Bool {
        guard let f = file, (try? String(contentsOf: f, encoding: .utf8)) != t else { return false }
        return (try? t.write(to: f, atomically: true, encoding: .utf8)) != nil
    }
    static func leggi() -> Riassunto? { file.flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode(Riassunto.self, from: $0) } }
}
