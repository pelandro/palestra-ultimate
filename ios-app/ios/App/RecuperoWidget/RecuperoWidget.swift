import ActivityKit
import SwiftUI
import WidgetKit

// La seduta sulla schermata di blocco, nel banner e nella Dynamic Island, dall'inizio alla fine. La disposizione è sempre la stessa:
// a sinistra che cosa fare, a destra un tempo (il recupero che manca, altrimenti la durata della seduta), sotto l'avanzamento.
// Senza pulsanti: un tocco apre l'app.

@main
struct RecuperoWidgetBundle: WidgetBundle {
    var body: some Widget {
        RecuperoLiveActivity()
    }
}

struct RecuperoLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RecuperoAttributes.self) { context in
            BloccoSchermo(seduta: context.attributes.seduta, stato: context.state, recupero: recupero(context))
                .padding(16)
                .activityBackgroundTint(Color.black.opacity(0.85))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(etichetta(context)).font(.footnote).foregroundColor(.secondary).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Tempo(stato: context.state, recupero: recupero(context)).font(.title2.weight(.semibold))
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(context.state.esercizio).font(.headline).lineLimit(1)
                        Text(context.state.dettaglio).font(.subheadline).foregroundColor(.secondary).lineLimit(1)
                        Avanzamento(stato: context.state, recupero: recupero(context))
                    }
                }
            } compactLeading: {
                Image(systemName: recupero(context) ? "timer" : "dumbbell.fill")
            } compactTrailing: {
                // in una seduta libera ancora vuota non ci sono serie da contare: si vede la durata
                if recupero(context) || context.state.previste == 0 {
                    Tempo(stato: context.state, recupero: recupero(context)).frame(maxWidth: 52)
                } else {
                    Text("\(context.state.fatte)/\(context.state.previste)").monospacedDigit()
                }
            } minimal: {
                Image(systemName: recupero(context) ? "timer" : "dumbbell.fill")
            }
        }
    }

    // finito il recupero la vista è «scaduta»: si torna alla serie da fare senza aspettare l'app
    private func recupero(_ context: ActivityViewContext<RecuperoAttributes>) -> Bool {
        context.state.fine != nil && !context.isStale
    }

    private func etichetta(_ context: ActivityViewContext<RecuperoAttributes>) -> String {
        if recupero(context) { return "Recupero" }
        return context.state.fine != nil ? "Tocca a te" : context.attributes.seduta
    }
}

/// Il tempo che conta adesso: quello che manca alla fine del recupero, altrimenti la durata della seduta.
struct Tempo: View {
    let stato: RecuperoAttributes.ContentState
    let recupero: Bool

    var body: some View {
        Group {
            if recupero, let inizio = stato.inizio, let fine = stato.fine, fine > inizio {
                Text(timerInterval: inizio...fine, countsDown: true)
            } else {
                Text(stato.iniziata, style: .timer)
            }
        }
        .monospacedDigit()
        .multilineTextAlignment(.trailing)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
    }
}

/// La barra: durante il recupero il tempo, altrimenti le serie fatte sul totale.
struct Avanzamento: View {
    let stato: RecuperoAttributes.ContentState
    let recupero: Bool
    // il lime dell'app: qui indica solo l'avanzamento
    private let colore = Color(red: 199 / 255, green: 243 / 255, blue: 60 / 255)

    var body: some View {
        if recupero, let inizio = stato.inizio, let fine = stato.fine, fine > inizio {
            ProgressView(timerInterval: inizio...fine, countsDown: false) {
                EmptyView()
            } currentValueLabel: {
                EmptyView()
            }
            .tint(colore)
        } else if stato.previste > 0 {
            ProgressView(value: Double(min(stato.fatte, stato.previste)), total: Double(stato.previste))
                .tint(colore)
        }
    }
}

struct BloccoSchermo: View {
    let seduta: String
    let stato: RecuperoAttributes.ContentState
    let recupero: Bool

    // «Tocca a te» solo quando un recupero è appena finito; altrimenti il nome della seduta
    private var titolo: String {
        if recupero { return "Recupero, poi" }
        return stato.fine != nil ? "Tocca a te" : seduta
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(titolo).font(.footnote).foregroundColor(.white.opacity(0.7)).lineLimit(1)
                    Text(stato.esercizio).font(.headline).lineLimit(1)
                    Text(stato.dettaglio).font(.subheadline).foregroundColor(.white.opacity(0.85)).lineLimit(1).minimumScaleFactor(0.8)
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 0) {
                    Tempo(stato: stato, recupero: recupero)
                        .font(.system(size: recupero ? 40 : 28, weight: .bold, design: .rounded))
                        .frame(maxWidth: 130, alignment: .trailing)
                    if stato.previste > 0 {
                        Text("\(stato.fatte) di \(stato.previste) serie").font(.footnote).foregroundColor(.white.opacity(0.7)).lineLimit(1)
                    }
                }
            }
            Avanzamento(stato: stato, recupero: recupero)
        }
        .foregroundColor(.white)
    }
}
