import Foundation
#if canImport(SQLite3)
    import SQLite3
#else
    import CSQLite
#endif

public struct ErroreArchivio: LocalizedError, Equatable {
    public let testo: String
    public init(_ testo: String) { self.testo = testo }
    public var errorDescription: String? { testo }
    public static let piuNuovo = ErroreArchivio("L'archivio è di una versione più nuova dell'app: aggiornala")
}

/// Un record: il testo JSON resta quello scritto dalle regole, identico a quello dell'app web e dei backup.
public struct Record: Equatable, Sendable {
    public let archivio: String
    public let id: String
    public let json: String
    public init(archivio: String, id: String, json: String) { self.archivio = archivio; self.id = id; self.json = json }
}

/// L'archivio sul telefono (SQLite di sistema). Ogni scrittura è una transazione: o passa tutta, o non cambia nulla.
/// SwiftData non è stato scelto perché i dati hanno già un formato (dieci archivi di documenti JSON) condiviso con la PWA e con i
/// backup: un secondo modello degli stessi dati obbligherebbe a convertirli avanti e indietro.
public final class Archivio: @unchecked Sendable {
    public static let archivi = ["exercises", "programs", "programVersions", "workouts", "profileHistory", "kv", "events", "tests", "proposals", "recovery"]
    static let schema = 1

    private var db: OpaquePointer?
    private let chiave = NSRecursiveLock()
    public let percorso: String

    public init(percorso: String) throws {
        self.percorso = percorso
        guard sqlite3_open_v2(percorso, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX, nil) == SQLITE_OK else {
            let e = messaggio; sqlite3_close(db); db = nil; throw ErroreArchivio("L'archivio dei dati non si apre: \(e)")
        }
        do {
            sqlite3_busy_timeout(db, 3000)
            try esegui("PRAGMA journal_mode=WAL"); try esegui("PRAGMA synchronous=FULL")
            guard try testo("PRAGMA quick_check(1)") == "ok" else { throw ErroreArchivio("L'archivio dei dati è danneggiato") }
            let v = Int(try testo("PRAGMA user_version") ?? "0") ?? 0
            guard v <= Self.schema else { throw ErroreArchivio.piuNuovo }
            if v == 0 {
                try transazione {
                    try esegui(
                        "CREATE TABLE IF NOT EXISTS record (archivio TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (archivio, id)) WITHOUT ROWID"
                    )
                    try esegui("CREATE TABLE IF NOT EXISTS nota (chiave TEXT PRIMARY KEY NOT NULL, valore TEXT NOT NULL) WITHOUT ROWID")
                    try esegui("PRAGMA user_version=\(Self.schema)")
                }
            }
        } catch { sqlite3_close_v2(db); db = nil; throw error }
    }
    deinit { sqlite3_close_v2(db) }

    // MARK: Lettura

    /// Tutto l'archivio come lo vuole il motore: {"workouts":[…],…}. I record sono già testo JSON: si uniscono e basta.
    public func tutto() throws -> String {
        var pezzi: [String: [String]] = [:]
        try interroga("SELECT archivio, json FROM record ORDER BY archivio, id") { pezzi[Self.colonna($0, 0), default: []].append(Self.colonna($0, 1)) }
        return "{" + pezzi.sorted { $0.key < $1.key }.map { "\"\($0.key)\":[\($0.value.joined(separator: ","))]" }.joined(separator: ",") + "}"
    }
    public func conteggi() throws -> [String: Int] {
        var c: [String: Int] = [:]
        try interroga("SELECT archivio, COUNT(*) FROM record GROUP BY archivio") { c[Self.colonna($0, 0)] = Int(sqlite3_column_int64($0, 1)) }
        return c
    }
    public var vuoto: Bool { ((try? testo("SELECT COUNT(*) FROM record")) ?? "0") == "0" }

    // MARK: Scrittura

    /// Applica un elenco di operazioni del motore: [{store, id, json}] scrive, [{store, id}] toglie.
    public func scrivi(operazioni testo: String) throws { let ops = try Self.leggi(testo); try transazione { try applica(ops) } }

    /// Sostituisce tutto (ripristino, migrazione) nella stessa transazione: se qualcosa non va restano i dati di prima.
    public func sostituisci(record testo: String) throws {
        let ops = try Self.leggi(testo)
        try transazione {
            try esegui("DELETE FROM record"); try applica(ops)
        }
    }

    private static func leggi(_ testo: String) throws -> [(String, String, String?)] {
        try Json(leggi: testo).lista.map {
            guard let a = $0["store"].testo, archivi.contains(a), let id = $0["id"].testo, !id.isEmpty else { throw ErroreArchivio("Scrittura non valida") }
            return (a, id, $0["json"].testo)
        }
    }
    private func applica(_ ops: [(String, String, String?)]) throws {
        for (a, id, json) in ops {
            if let json {
                try esegui(
                    "INSERT INTO record (archivio, id, json) VALUES (?, ?, ?) ON CONFLICT (archivio, id) DO UPDATE SET json = excluded.json", a, id, json)
            } else {
                try esegui("DELETE FROM record WHERE archivio = ? AND id = ?", a, id)
            }
        }
    }

    // MARK: Note dell'app (stato della migrazione, versione): non fanno parte dei dati dell'utente

    public func nota(_ chiave: String) -> String? {
        var v: String?; try? interroga("SELECT valore FROM nota WHERE chiave = ?", chiave) { v = Self.colonna($0, 0) }; return v
    }
    public func annota(_ chiave: String, _ valore: String?) throws {
        if let valore {
            try esegui("INSERT INTO nota (chiave, valore) VALUES (?, ?) ON CONFLICT (chiave) DO UPDATE SET valore = excluded.valore", chiave, valore)
        } else {
            try esegui("DELETE FROM nota WHERE chiave = ?", chiave)
        }
    }

    // MARK: SQLite

    public func transazione(_ corpo: () throws -> Void) throws {
        chiave.lock(); defer { chiave.unlock() }
        try esegui("BEGIN IMMEDIATE")
        do { try corpo(); try esegui("COMMIT") } catch { sqlite3_exec(db, "ROLLBACK", nil, nil, nil); throw error }
    }
    private var messaggio: String { db.flatMap { sqlite3_errmsg($0) }.map { String(cString: $0) } ?? "errore sconosciuto" }
    private static func colonna(_ s: OpaquePointer, _ i: Int32) -> String { sqlite3_column_text(s, i).map { String(cString: $0) } ?? "" }
    private func testo(_ sql: String) throws -> String? { var v: String?; try interroga(sql) { if v == nil { v = Self.colonna($0, 0) } }; return v }
    private func esegui(_ sql: String, _ valori: String...) throws { try passo(sql, valori) { _ in } }
    private func interroga(_ sql: String, _ valori: String..., riga: (OpaquePointer) -> Void) throws { try passo(sql, valori, riga) }

    private func passo(_ sql: String, _ valori: [String], _ riga: (OpaquePointer) -> Void) throws {
        chiave.lock(); defer { chiave.unlock() }
        var s: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &s, nil) == SQLITE_OK, let s else { throw ErroreArchivio(messaggio) }
        defer { sqlite3_finalize(s) }
        let copia = unsafeBitCast(-1, to: sqlite3_destructor_type.self)  // SQLITE_TRANSIENT: SQLite tiene una copia del testo
        for (i, v) in valori.enumerated() { guard sqlite3_bind_text(s, Int32(i + 1), v, -1, copia) == SQLITE_OK else { throw ErroreArchivio(messaggio) } }
        while true {
            switch sqlite3_step(s) {
            case SQLITE_ROW: riga(s)
            case SQLITE_DONE: return
            default: throw ErroreArchivio(messaggio)
            }
        }
    }
}
