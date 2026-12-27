import Foundation
#if canImport(FoundationNetworking)
    import FoundationNetworking
#endif

/// La chiamata al Worker dell'utente (garmin-worker/). L'app non parla mai con Garmin e non conosce la sua chiave: solo indirizzo e token del Worker.
public enum GarminWorker {
    public static func richiesta(indirizzo: String, token: String, intervallo: Json) -> URLRequest? {
        guard let base = URL(string: indirizzo), base.scheme == "https", base.host?.isEmpty == false, !token.isEmpty,
            let url = URL(string: indirizzo.hasSuffix("/") ? String(indirizzo.dropLast()) + "/api/garmin/sync" : indirizzo + "/api/garmin/sync")
        else { return nil }
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        r.httpMethod = "POST"
        r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        // il Worker accetta solo le origini scelte dall'utente (APP_ORIGIN): questa è quella dell'app per iPhone, già autorizzata per la versione
        // precedente. A proteggere i dati resta il token.
        r.setValue("capacitor://localhost", forHTTPHeaderField: "Origin")
        r.httpBody = Data(intervallo.scritto.utf8)  // {"from":"AAAA-MM-GG","to":"AAAA-MM-GG"}
        return r
    }
}

/// Il collegamento dentro un codice QR, per passarlo a un altro telefono. Si accettano solo codici scritti così, con un indirizzo https.
public struct CollegamentoQR: Equatable {
    public let indirizzo: String
    public let token: String
    private static let tipo = "palestra-garmin-1"
    public init(indirizzo: String, token: String) { self.indirizzo = indirizzo; self.token = token }
    public init?(testo: String) {
        guard testo.utf8.count < 2048, let o = try? JSONSerialization.jsonObject(with: Data(testo.utf8)) as? [String: String], o["tipo"] == Self.tipo,
            let i = o["indirizzo"], let t = o["token"], !t.contains(where: \.isWhitespace),
            GarminWorker.richiesta(indirizzo: i, token: t, intervallo: [:]) != nil
        else { return nil }
        self.init(indirizzo: i, token: t)
    }
    public var testo: String? {
        guard let d = try? JSONSerialization.data(withJSONObject: ["tipo": Self.tipo, "indirizzo": indirizzo, "token": token], options: [.sortedKeys]) else {
            return nil
        }
        return String(decoding: d, as: UTF8.self)
    }
    public var host: String { URL(string: indirizzo)?.host ?? indirizzo }
}
