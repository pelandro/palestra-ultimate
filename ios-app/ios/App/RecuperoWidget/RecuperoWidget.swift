import ActivityKit
import SwiftUI
import WidgetKit

// Estensione del recupero: schermata di blocco, banner e Dynamic Island. Solo tempo e prossima serie, senza pulsanti.

@main
struct RecuperoWidgetBundle: WidgetBundle {
    var body: some Widget {
        RecuperoLiveActivity()
    }
}

struct RecuperoLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RecuperoAttributes.self) { context in
            BloccoSchermo(stato: context.state, finito: context.isStale)
                .padding(16)
                .activityBackgroundTint(Color.black.opacity(0.85))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(context.isStale ? "Finito" : "Recupero").font(.footnote).foregroundColor(.secondary)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Conto(stato: context.state, finito: context.isStale).font(.title2.weight(.semibold))
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text([context.state.prossima, context.state.dettaglio].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.headline).lineLimit(2)
                }
            } compactLeading: {
                Image(systemName: "timer")
            } compactTrailing: {
                Conto(stato: context.state, finito: context.isStale).frame(maxWidth: 52)
            } minimal: {
                Image(systemName: "timer")
            }
        }
    }
}

struct Conto: View {
    let stato: RecuperoAttributes.ContentState
    let finito: Bool

    var body: some View {
        if finito || stato.fine <= stato.inizio {
            Text("0:00").monospacedDigit()
        } else {
            Text(timerInterval: stato.inizio...stato.fine, countsDown: true)
                .monospacedDigit()
                .multilineTextAlignment(.trailing)
        }
    }
}

struct BloccoSchermo: View {
    let stato: RecuperoAttributes.ContentState
    let finito: Bool
    // il lime dell'app: qui indica solo l'avanzamento del recupero
    private let avanzamento = Color(red: 199 / 255, green: 243 / 255, blue: 60 / 255)

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(finito ? "Recupero finito" : "Recupero").font(.footnote).foregroundColor(.white.opacity(0.7))
                    Text(stato.prossima).font(.headline).lineLimit(1)
                    if !stato.dettaglio.isEmpty {
                        Text(stato.dettaglio).font(.title3.weight(.semibold)).lineLimit(1)
                    }
                }
                Spacer(minLength: 8)
                Conto(stato: stato, finito: finito)
                    .font(.system(size: 40, weight: .bold, design: .rounded))
                    .frame(maxWidth: 130, alignment: .trailing)
            }
            if !finito && stato.fine > stato.inizio {
                ProgressView(timerInterval: stato.inizio...stato.fine, countsDown: false) {
                    EmptyView()
                } currentValueLabel: {
                    EmptyView()
                }
                .tint(avanzamento)
            }
        }
        .foregroundColor(.white)
    }
}
