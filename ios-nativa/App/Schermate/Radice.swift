import AudioToolbox
import Nucleo
import SwiftUI

struct Radice: View {
    @Environment(Regia.self) private var regia

    var body: some View {
        Group {
            switch regia.fase {
            case .avvio: Color.fondo.ignoresSafeArea()
            case .passaggio:
                Attesa(
                    titolo: "Porto qui i tuoi dati",
                    testo: "Li copio dalla versione precedente e controllo che ci siano tutti. Quelli di prima restano dove sono.")
            case .guasto(let t): Guasto(testo: t)
            case .pronta: schede
            }
        }
        .preferredColorScheme(regia.schema).tint(.testo)
    }

    private var schede: some View {
        TabView(selection: Binding(get: { regia.scheda }, set: { regia.scegli($0) })) {
            ForEach(Scheda.allCases) { s in
                Pila(scheda: s).tabItem { Label(s.titolo, systemImage: s.simbolo) }.tag(s)
            }
        }
        .modifier(BarraFissa())
        .tint(.gym)
        .modifier(Strati(livello: 0))
        .background { SuonoRecupero(viva: regia.viva) }
        .sensoryFeedback(.selection, trigger: regia.scheda)
    }
}

/// La barra delle schede resta intera anche scorrendo: le cinque voci sono sempre leggibili e a portata di tocco.
private struct BarraFissa: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 26, *) { content.tabBarMinimizeBehavior(.never) } else { content }
    }
}

private struct Attesa: View {
    let titolo: String
    let testo: String
    var body: some View {
        VStack(spacing: 14) {
            ProgressView().controlSize(.large); Text(titolo).font(.title2.weight(.bold)); Text(testo).foregroundStyle(Color.testo2)
        }
        .multilineTextAlignment(.center).padding(32).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.fondo)
    }
}

private struct Guasto: View {
    let testo: String
    @Environment(Regia.self) private var regia
    @State private var conferma: String?
    @State private var errore: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                Image(systemName: "exclamationmark.triangle.fill").font(.system(size: 44)).foregroundStyle(Color.parziale).accessibilityHidden(true)
                Text("Qualcosa non va").font(.title2.weight(.bold)); Text(testo).foregroundStyle(Color.testo2)
                if regia.archivioRotto {
                    recupero
                } else if regia.archivio != nil {
                    Button("Continua senza i dati di prima") { Task { await regia.continuaSenza() } }.buttonStyle(StilePulsante(stile: "secondario")).padding(
                        .top, 12)
                    Text("Non si cancella nulla: potrai importare un backup da Profilo → Backup e dati.").font(.footnote).foregroundStyle(Color.testo2)
                } else {
                    Button("Riprova") { Task { await regia.riprova() } }.buttonStyle(StilePulsante(stile: "principale")).padding(.top, 12)
                }
            }
            .multilineTextAlignment(.center).padding(32).frame(maxWidth: .infinity)
        }
        .defaultScrollAnchor(.center).background(Color.fondo)
        .alert("Ripartire senza dati?", isPresented: Binding(get: { conferma != nil }, set: { if !$0 { conferma = nil } })) {
            Button("Indietro", role: .cancel) {}
            Button("Riparti da vuoto") { riparti(da: nil) }
        } message: {
            Text("L'archivio di adesso resta da parte sul telefono, ma l'app si apre vuota. Prima conviene esportarlo.")
        }
    }

    @ViewBuilder private var recupero: some View {
        let copia = regia.ultimaCopia
        VStack(spacing: 10) {
            Button("Riprova") { Task { await regia.riprova() } }.buttonStyle(StilePulsante(stile: copia == nil ? "principale" : "secondario"))
            if let copia {
                Button("Riprendi dalla copia del \(giorno(copia))") { riparti(da: copia) }.buttonStyle(StilePulsante(stile: "principale"))
                Text("È l'ultima copia automatica. Ciò che hai registrato dopo non c'è, ma l'archivio di adesso resta da parte.").font(.footnote)
                    .foregroundStyle(Color.testo2)
            }
            Button("Salva altrove l'archivio") { Task { _ = await Finestre.condividi(regia.partiArchivio) } }.buttonStyle(StilePulsante(stile: "secondario"))
            Button("Riparti da vuoto") { conferma = "si" }.buttonStyle(StilePulsante(stile: "testo"))
            if let errore { Text(errore).font(.footnote.weight(.semibold)).foregroundStyle(Color.pericolo) }
        }
        .padding(.top, 12)
    }
    private func riparti(da copia: String?) {
        Task {
            if !(await regia.ricomincia(da: copia)) {
                errore = "Non ci sono riuscito e non ho cambiato nulla. Controlla che sul telefono ci sia spazio, poi riprova."
            }
        }
    }
    private func giorno(_ nome: String) -> String {
        let d = String(nome.dropFirst("palestra-backup-".count).dropLast(".json".count))
        return Quando.giorni.date(from: d).map { $0.formatted(.dateTime.day().month(.wide).locale(Locale(identifier: "it"))) } ?? d
    }
}

/// La pila di schermate di una scheda, con il gesto «indietro» di sistema.
private struct Pila: View {
    let scheda: Scheda
    @Environment(Regia.self) private var regia
    var body: some View {
        let percorso = Binding(get: { regia.percorsi[scheda] ?? [] }, set: { nuovo in regia.torna(scheda, a: nuovo.count) })
        NavigationStack(path: percorso) {
            Group { if let r = regia.radici[scheda] { Schermata(posto: r, radice: true).id(r.id) } else { Color.fondo } }
                .navigationDestination(for: Posto.self) { Schermata(posto: $0, radice: false).id($0.id) }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if regia.viva["id"].esiste, !(regia.percorsi[scheda]?.contains { $0.href.hasPrefix("#/seduta/") } ?? false) { StrisciaSeduta(v: regia.viva) }
        }
    }
}

/// La seduta in corso, sempre raggiungibile dalle altre schermate.
private struct StrisciaSeduta: View {
    let v: Json
    @Environment(\.openURL) private var apri
    @Environment(Regia.self) private var regia
    var body: some View {
        Button {
            if let id = v["id"].testo { regia.collegamento(URL(string: "palestra://seduta/\(id)")!) }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: "dumbbell.fill").foregroundStyle(Color.gym)
                VStack(alignment: .leading, spacing: 0) {
                    Text(v["nome"].testo ?? "Seduta").font(.subheadline.weight(.semibold)).lineLimit(1)
                    Text("Seduta in corso").font(.footnote).foregroundStyle(Color.testo2)
                }
                Spacer()
                if let f = v["fine"].data {
                    TimelineView(.periodic(from: f, by: 0.5)) { x in
                        let r = f.timeIntervalSince(x.date)
                        Text(r > 0 ? Numeri.tempo(r.rounded(.up)) : "Vai!").font(.system(.title3, design: .rounded).weight(.bold)).monospacedDigit()
                            .foregroundStyle(r > 0 ? Color.testo : .positivo)
                    }
                }
                Text("Riprendi").font(.subheadline.weight(.bold)).foregroundStyle(Color.suLime).padding(.horizontal, 14).padding(.vertical, 8).background(
                    Color.lime, in: Capsule())
            }
            .padding(.leading, 18).padding(.trailing, 8).frame(minHeight: 58).vetro()
        }
        .buttonStyle(.plain).padding(.horizontal, 12).padding(.bottom, 6).accessibilityIdentifier("striscia-seduta")
    }
}

/// Il segnale di fine recupero con l'app aperta, in qualunque schermata ci si trovi.
private struct SuonoRecupero: View {
    let viva: Json
    var body: some View {
        Color.clear.task(id: viva["fine"]) {
            guard let f = viva["fine"].data, f.timeIntervalSinceNow > 0.2 else { return }
            try? await Task.sleep(for: .seconds(f.timeIntervalSinceNow))
            guard !Task.isCancelled, UIApplication.shared.applicationState == .active else { return }
            Tatto.fai("recupero"); if viva["suono"].acceso { AudioServicesPlaySystemSound(1013) }
        }
    }
}
