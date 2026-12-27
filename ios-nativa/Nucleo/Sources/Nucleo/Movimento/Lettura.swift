import Foundation

/// Mette insieme ciò che si è visto in un filmato, senza sapere da dove viene: il disco, il corpo, lo sfondo. Entrano solo posizioni e orari,
/// mai immagini, quindi si prova anche senza un telefono. Il bilanciere e il corpo sono indipendenti: se uno manca, l'altro resta.
public struct Lettura: Sendable {
    public let bilanciere: Analisi?, corpo: AnalisiCorpo?

    /// Tutto in pixel raddrizzati (`Livella`), y in alto. `alta`: altezza dell'immagine nelle stesse unità.
    public init(
        profilo: Profilo, stimatore: String, livella: Livella, disco: [Campione] = [], raggio: Double = 0.225, sfondo: [Spostamento] = [],
        pose: [(tempo: Double, persone: [Posa])] = [], alta: Double
    ) {
        let a = disco.isEmpty ? nil : Analisi(disco, raggio: raggio, inclinazione: livella.beccheggio, sfondo: sfondo); bilanciere = a
        // un telefono che si muove sposta tutto: si toglie lo spostamento dello sfondo, che per gli angoli non conta ma per contare sì
        let mosso = sfondo.map { hypot($0.x, $0.y) }.max() ?? 0; var ferme = pose, dischi = disco
        if mosso > max(2.5, alta * 0.003), sfondo.count > 3 {
            let t = sfondo.map(\.tempo), x = sfondo.map(\.x), y = sfondo.map(\.y)
            let px = Segnale.ricampiona(t, x, pose.map(\.tempo)), py = Segnale.ricampiona(t, y, pose.map(\.tempo))
            for i in ferme.indices {
                for j in ferme[i].persone.indices {
                    for k in ferme[i].persone[j].punti.keys { ferme[i].persone[j].punti[k]!.x -= px[i]; ferme[i].persone[j].punti[k]!.y -= py[i] }
                }
            }
            let dx = Segnale.ricampiona(t, x, disco.map(\.tempo)), dy = Segnale.ricampiona(t, y, disco.map(\.tempo))
            for i in dischi.indices { dischi[i].disco.x -= dx[i]; dischi[i].disco.y -= dy[i] }
        }
        var visti: [DiscoVisto] = [], ultimo = -1.0
        for c in dischi where !c.perso && c.tempo - ultimo >= 1 / 62.0 {
            ultimo = c.tempo;
            visti.append(DiscoVisto(tempo: c.tempo, x: c.disco.x, y: c.disco.y, raggio: c.disco.raggioY, largo: c.disco.raggioX / max(1, c.disco.raggioY)))
        }
        // le ripetizioni le conta il disco, se si è seguito bene: è molto più preciso. Altrimenti il corpo.
        let salite = a.flatMap { $0.misura.qualita == .scarsa || $0.misura.ripetizioni.isEmpty ? nil : $0.misura.ripetizioni }
        corpo = TracciaCorpo(ferme, profilo: profilo, disco: visti, raggio: raggio, fuoco: livella.fuoco).flatMap {
            AnalisiCorpo($0, profilo: profilo, salite: salite, stimatore: stimatore, beccheggio: livella.beccheggio, altezzaVista: alta, mosso: mosso)
        }
    }
}
