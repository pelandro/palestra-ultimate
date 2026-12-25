import ActivityKit
import SwiftUI

// Avvia la Live Activity con valori inventati, nello stato chiesto dalla prova (variabile STATO).
@main
struct AnteprimaApp: App {
    var body: some Scene {
        WindowGroup {
            Color.black.ignoresSafeArea().task { await avvia(ProcessInfo.processInfo.environment["STATO"] ?? "serie") }
        }
    }

    private func avvia(_ nome: String) async {
        for a in Activity<RecuperoAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
        let ora = Date()
        let recupero = nome == "recupero"
        let finito = nome == "finito"
        let stato = RecuperoAttributes.ContentState(
            iniziata: ora.addingTimeInterval(-24 * 60),
            inizio: recupero ? ora.addingTimeInterval(-60) : finito ? ora.addingTimeInterval(-60) : nil,
            fine: recupero ? ora.addingTimeInterval(120) : finito ? ora.addingTimeInterval(30) : nil, // «finito»: scade da solo, come nell'app
            esercizio: finito ? "Stacco rumeno a una gamba" : "Back squat",
            dettaglio: finito ? "Serie 1 di 3 · 26,5 kg × 8 per lato" : "Serie 3 di 4 · 87,5 kg × 6",
            fatte: finito ? 14 : 8,
            previste: 22)
        _ = try? Activity.request(
            attributes: RecuperoAttributes(seduta: "Seduta A"),
            content: ActivityContent(state: stato, staleDate: stato.fine))
    }
}
