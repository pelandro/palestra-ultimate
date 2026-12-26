import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// La chiamata al Worker dell'utente (garmin-worker/). L'app non parla mai con Garmin e non conosce la sua chiave: solo indirizzo e token del Worker.
public enum GarminWorker {
    public static func richiesta(indirizzo: String, token: String, intervallo: Json) -> URLRequest? {
        guard let base = URL(string: indirizzo), base.scheme == "https", base.host?.isEmpty == false, !token.isEmpty,
              let url = URL(string: indirizzo.hasSuffix("/") ? String(indirizzo.dropLast()) + "/api/garmin/sync" : indirizzo + "/api/garmin/sync") else { return nil }
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        r.httpMethod = "POST"
        r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        // il Worker accetta solo le origini scelte dall'utente (APP_ORIGIN): questa è quella dell'app per iPhone, già autorizzata per la versione
        // precedente. A proteggere i dati resta il token.
        r.setValue("capacitor://localhost", forHTTPHeaderField: "Origin")
        r.httpBody = Data(intervallo.scritto.utf8) // {"from":"AAAA-MM-GG","to":"AAAA-MM-GG"}
        return r
    }
}
