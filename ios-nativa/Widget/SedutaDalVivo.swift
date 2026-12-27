import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

// La seduta sulla schermata di blocco, nel banner e nella Dynamic Island, dall'inizio alla fine. La disposizione è sempre la stessa:
// l'anello a sinistra, che cosa fare al centro, il tempo a destra (il recupero che manca, altrimenti la durata della seduta).
// L'anello è ciò che conta adesso: durante il recupero si svuota come il Timer di iPhone, altrimenti si riempie con le serie fatte.
// I pulsanti lavorano senza aprire l'app: «Fatta» segna la serie e fa partire il recupero, con le stesse regole della seduta.

/// Il lime dell'app (`--accent` in app.css) e la sua versione scura per gli sfondi.
private enum Tinta {
    static let lime = Color(red: 199 / 255, green: 243 / 255, blue: 60 / 255)
    static let fondoAlto = Color(red: 44 / 255, green: 56 / 255, blue: 16 / 255)
    static let fondoBasso = Color(red: 14 / 255, green: 16 / 255, blue: 10 / 255)
}

private typealias Stato = SedutaAttributes.ContentState

private extension SedutaAttributes.ContentState {
    /// Intervallo del recupero, solo se ha senso (un intervallo rovesciato farebbe cadere l'estensione).
    var intervallo: ClosedRange<Date>? {
        guard let inizio, let fine, fine > inizio else { return nil }
        return inizio...fine
    }
    var quota: Double { previste > 0 ? min(1, Double(fatte) / Double(previste)) : 0 }
}

struct SedutaDalVivo: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SedutaAttributes.self) { context in
            BloccoSchermo(seduta: context.attributes.seduta, stato: context.state, recupero: recupero(context))
                .activityBackgroundTint(Tinta.fondoBasso.opacity(0.9))
                .activitySystemActionForegroundColor(Tinta.lime)
                .widgetURL(URL(string: "palestra://avvia"))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Anello(stato: context.state, recupero: recupero(context), spessore: 5, simbolo: 18)
                        .frame(width: 46, height: 46)
                        .padding(.leading, 8)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Tempo(stato: context.state, recupero: recupero(context))
                        .font(.system(size: 30, weight: .bold, design: .rounded))
                        .foregroundStyle(recupero(context) ? Tinta.lime : .white)
                        .frame(maxWidth: 92, minHeight: 46, alignment: .trailing)
                        .padding(.trailing, 8)
                }
                // lo spazio al centro è sotto la fotocamera: il testo sta tutto nella parte bassa, a tutta larghezza
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(alignment: .firstTextBaseline) {
                            Text(context.state.esercizio).font(.system(.title3, design: .rounded).weight(.bold)).minimumScaleFactor(0.75)
                            Spacer(minLength: 8)
                            Text(etichetta(context)).font(.subheadline.weight(.semibold))
                                .foregroundStyle(context.state.fine != nil ? Tinta.lime : .secondary)
                                .layoutPriority(context.state.fine != nil ? 1 : 0)  // «Recupero» e «Tocca a te» sempre per intero
                        }
                        HStack(alignment: .firstTextBaseline) {
                            Text(context.state.dettaglio).fontWeight(.medium).minimumScaleFactor(0.75)
                            Spacer(minLength: 8)
                            Conteggio(stato: context.state).layoutPriority(1)
                        }
                        .font(.subheadline)
                        Pulsanti(stato: context.state, recupero: recupero(context)).padding(.top, 8)
                    }
                    .lineLimit(1)
                    .padding(.horizontal, 8)
                    .padding(.top, 2)
                    .padding(.bottom, 6)
                }
            } compactLeading: {
                Anello(stato: context.state, recupero: recupero(context), spessore: 3, simbolo: 9)
                    .frame(width: 23, height: 23)
            } compactTrailing: {
                Group {
                    // in una seduta libera ancora vuota non ci sono serie da contare: si vede la durata
                    if recupero(context) || context.state.previste == 0 {
                        Tempo(stato: context.state, recupero: recupero(context)).frame(maxWidth: 46)
                    } else {
                        Text("\(context.state.fatte)/\(context.state.previste)").monospacedDigit()
                    }
                }
                .font(.system(.subheadline, design: .rounded).weight(.bold))
                .foregroundStyle(Tinta.lime)
            } minimal: {
                Anello(stato: context.state, recupero: recupero(context), spessore: 3, simbolo: 9)
                    .frame(width: 23, height: 23)
            }
            .keylineTint(Tinta.lime)
            .widgetURL(URL(string: "palestra://avvia"))
        }
    }

    // finito il recupero la vista è «scaduta» e si torna alla serie da fare. Quando ridisegnarla lo decide iOS (nel simulatore non lo fa):
    // fino ad allora resta «0:00» con l'anello vuoto, che si capisce lo stesso
    private func recupero(_ context: ActivityViewContext<SedutaAttributes>) -> Bool {
        context.state.intervallo != nil && !context.isStale
    }

    private func etichetta(_ context: ActivityViewContext<SedutaAttributes>) -> String {
        if recupero(context) { return "Recupero" }
        return context.state.fine != nil ? "Tocca a te" : context.attributes.seduta
    }
}

/// L'anello: il recupero che si svuota (lo muove il sistema, anche con l'app ferma) oppure le serie fatte sul totale.
private struct Anello: View {
    let stato: Stato
    let recupero: Bool
    let spessore: CGFloat
    let simbolo: CGFloat

    var body: some View {
        ZStack {
            if recupero, let intervallo = stato.intervallo {
                ProgressView(timerInterval: intervallo, countsDown: true) {
                    EmptyView()
                } currentValueLabel: {
                    EmptyView()
                }
                .progressViewStyle(.circular)
                .tint(Tinta.lime)
            } else {
                Circle().stroke(Tinta.lime.opacity(0.22), lineWidth: spessore).padding(spessore / 2)
                Circle().trim(from: 0, to: stato.quota)
                    .stroke(Tinta.lime, style: StrokeStyle(lineWidth: spessore, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .padding(spessore / 2)
            }
            Image(systemName: recupero ? "timer" : "dumbbell.fill")
                .font(.system(size: simbolo, weight: .bold))
                .foregroundStyle(Tinta.lime)
        }
        .accessibilityHidden(true)
    }
}

/// Il tempo che conta adesso: quello che manca alla fine del recupero, altrimenti la durata della seduta.
private struct Tempo: View {
    let stato: Stato
    let recupero: Bool

    var body: some View {
        Group {
            if recupero, let intervallo = stato.intervallo {
                Text(timerInterval: intervallo, countsDown: true)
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

private struct Conteggio: View {
    let stato: Stato

    var body: some View {
        if stato.previste > 0 {
            Text("\(stato.fatte) di \(stato.previste) serie")
                .monospacedDigit()
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
    }
}

/// Tutta la seduta in una riga: una capsula per serie, accese quelle fatte. Con troppe serie per distinguerle resta una barra sola.
private struct Serie: View {
    let stato: Stato

    var body: some View {
        if stato.previste > 0 && stato.previste <= 30 {
            HStack(spacing: stato.previste > 18 ? 3 : 4) {
                ForEach(0..<stato.previste, id: \.self) { i in
                    Capsule()
                        .fill(i < stato.fatte ? Tinta.lime : Color.white.opacity(i == stato.fatte ? 0.45 : 0.18))
                        .frame(height: 5)
                }
            }
            .accessibilityHidden(true)
        } else if stato.previste > 0 {
            ProgressView(value: stato.quota).tint(Tinta.lime).accessibilityHidden(true)
        }
    }
}

private struct BloccoSchermo: View {
    let seduta: String
    let stato: Stato
    let recupero: Bool

    // «Tocca a te» solo quando un recupero è appena finito; altrimenti il nome della seduta
    private var titolo: String {
        if recupero { return "Recupero, poi" }
        return stato.fine != nil ? "Tocca a te" : seduta
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {  // iOS taglia oltre i 160 punti: con i pulsanti ci si sta appena
            HStack(alignment: .center, spacing: 12) {
                Anello(stato: stato, recupero: recupero, spessore: 5, simbolo: 18)
                    .frame(width: 48, height: 48)
                VStack(alignment: .leading, spacing: 1) {
                    Text(titolo).font(.footnote.weight(.semibold)).lineLimit(1)
                        .foregroundStyle(stato.fine != nil ? Tinta.lime : .white.opacity(0.7))
                    // i nomi lunghi vanno su due righe più piccole: tagliati non si riconoscono
                    ViewThatFits(in: .horizontal) {
                        Text(stato.esercizio).font(.system(.title3, design: .rounded).weight(.bold)).lineLimit(1)
                        Text(stato.esercizio).font(.system(.headline, design: .rounded).weight(.bold)).lineLimit(1)
                        Text(stato.esercizio).font(.system(.subheadline, design: .rounded).weight(.bold)).lineLimit(2).minimumScaleFactor(0.85)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)  // altrimenti l'altezza dell'anello rimpicciolisce il nome
                .frame(maxWidth: .infinity, alignment: .leading)
                Tempo(stato: stato, recupero: recupero)
                    .font(.system(size: recupero ? 38 : 30, weight: .bold, design: .rounded))
                    .foregroundStyle(recupero ? Tinta.lime : .white)
                    .frame(width: recupero ? 108 : 96, alignment: .trailing)  // larghezza fissa: altrimenti divide lo spazio con il nome e si rimpicciolisce
            }
            HStack(alignment: .firstTextBaseline) {
                Text(stato.dettaglio).fontWeight(.semibold).minimumScaleFactor(0.75)
                Spacer(minLength: 8)
                Conteggio(stato: stato).layoutPriority(1)
            }
            .font(.subheadline)
            .lineLimit(1)
            .fixedSize(horizontal: false, vertical: true)
            Serie(stato: stato)
            Pulsanti(stato: stato, recupero: recupero)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 16).padding(.vertical, 12)
        .background(LinearGradient(colors: [Tinta.fondoAlto, Tinta.fondoBasso], startPoint: .topTrailing, endPoint: .bottomLeading))
        .environment(\.colorScheme, .dark)
    }
}

/// Durante il recupero «+15 s» e «Salta», altrimenti «Fatta». Con le serie finite non c'è nulla da premere: si chiude nell'app.
private struct Pulsanti: View {
    let stato: Stato
    let recupero: Bool

    var body: some View {
        HStack(spacing: 8) {
            if recupero {
                Button(intent: PiuRecupero()) { etichetta("+15 s") }.tint(.white.opacity(0.16)).accessibilityLabel("Aggiungi 15 secondi")
                Button(intent: SaltaRecupero()) { etichetta("Salta") }.tint(.white.opacity(0.16)).accessibilityLabel("Salta il recupero")
            } else if stato.fatte < stato.previste {
                Button(intent: SerieFatta()) { etichetta("Fatta", "checkmark").foregroundStyle(.black) }.tint(Tinta.lime).accessibilityLabel(
                    "Segna la serie fatta")
            }
        }
        .buttonStyle(.borderedProminent).buttonBorderShape(.capsule)
    }
    private func etichetta(_ t: String, _ i: String? = nil) -> some View {
        HStack(spacing: 5) {
            if let i { Image(systemName: i) }; Text(t)
        }.font(.subheadline.weight(.bold)).frame(maxWidth: .infinity, minHeight: 24)
    }
}
