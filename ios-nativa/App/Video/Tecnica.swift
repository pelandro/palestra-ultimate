import AVFoundation
import Nucleo
import PhotosUI
import SwiftUI

/// «Filmati»: le riprese di un esercizio, due riprese una accanto all'altra e, dove c'è un profilo, l'analisi di ognuna. I file restano sul
/// telefono e si analizzano solo quando lo chiede l'utente. Le riprese sono senza audio: niente permesso per il microfono e la musica non si
/// ferma.
struct Tecnica: View {
    let esercizio: String
    let nome: String
    let filmati: Filmati
    /// Come si analizza; nullo se l'esercizio si può solo filmare.
    var come: Come?
    /// Il carico, la seduta e la serie di adesso, se si arriva da lì: valgono solo per ciò che si riprende ora.
    var kg: Double?
    var seduta: String?
    var serie: String?
    /// Apre subito la fotocamera.
    var subito = false
    /// La domanda alle regole dell'app su una misura: che cosa fare del peso, com'è andata.
    var chiedi: @MainActor (Json) async -> Json = { _ in .nullo }
    enum Tappa: Hashable { case guarda(Filmati.Filmato), analizza(Filmati.Filmato) }
    @State private var tappe: [Tappa] = []
    @State private var voci: [Filmati.Filmato] = []
    @State private var schede: [String: SchedaRipresa] = [:]
    @State private var riprende = false
    @State private var scelto: PhotosPickerItem?
    @State private var carica = false
    @State private var guasto: String?
    @State private var via: Filmati.Filmato?
    @State private var aperta = false
    @Environment(\.dismiss) private var chiudi

    var body: some View {
        NavigationStack(path: $tappe) {
            List {
                if voci.isEmpty {
                    ContentUnavailableView(
                        "Ancora nessun filmato", systemImage: "video",
                        description: Text(
                            come != nil
                                ? "Appoggia il telefono e riprendi una serie: conto le ripetizioni, seguo il movimento e ti dico che cosa ho potuto misurare e che cosa no."
                                : "Appoggia il telefono di lato, all'altezza del movimento, e riprendi una serie. La prossima volta potrai metterle una accanto all'altra."
                        )
                    )
                    .listRowBackground(Color.clear)
                } else {
                    Section {
                        ForEach(voci) { f in
                            let analizzata = schede[f.id]?.analizzata ?? false
                            NavigationLink(value: come != nil && analizzata ? Tappa.analizza(f) : .guarda(f)) {
                                Riga(f: f, scheda: schede[f.id] ?? SchedaRipresa())
                            }
                            .swipeActions { Button("Elimina", role: .destructive) { via = f } }
                            .contextMenu {
                                if come != nil {
                                    Button(analizzata ? "Apri l'analisi" : "Analizza", systemImage: "figure.strengthtraining.traditional") {
                                        tappe.append(.analizza(f))
                                    }
                                }
                                if f.video {
                                    Button("Guarda", systemImage: "play") { tappe.append(.guarda(f)) }
                                    ShareLink(item: f.url) { Label("Condividi", systemImage: "square.and.arrow.up") }
                                }
                                Button("Elimina", systemImage: "trash", role: .destructive) { via = f }
                            }
                        }
                    } footer: {
                        Text(
                            "Occupano \(Int64(voci.reduce(0) { $0 + $1.byte }).formatted(.byteCount(style: .file))). Restano solo su questo telefono: non entrano nel backup dell'app né in quello di iCloud. Per tenerne uno altrove, condividilo."
                        )
                    }
                }
            }
            .scrollContentBackground(.hidden).background(Color.fondo)
            .navigationDestination(for: Tappa.self) { t in
                switch t {
                case .guarda(let f):
                    Confronto(
                        primo: f, tutti: voci.filter(\.video), analisi: come == nil ? nil : schede[f.id]?.analizzata == true ? "Apri l'analisi" : "Analizza"
                    ) {
                        // dall'analisi si torna indietro, non se ne apre un'altra sopra
                        if tappe.count > 1, tappe[tappe.count - 2] == .analizza(f) { tappe.removeLast() } else { tappe.append(.analizza(f)) }
                    }
                case .analizza(let f):
                    if let come {
                        AnalisiSerie(
                            esercizio: esercizio, filmato: f, filmati: filmati, come: come, chiedi: chiedi,
                            confronta: voci.filter(\.video).count > 1 ? { tappe.append(.guarda(f)) } : nil, tolto: { tappe = [] }, fine: { chiudi() })
                    }
                }
            }
            .navigationTitle(nome).navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fine") { chiudi() } } }
            .safeAreaInset(edge: .bottom) {
                HStack(spacing: Misura.tra) {
                    Button {
                        inizia()
                    } label: {
                        Label("Riprendi", systemImage: "video.fill").frame(maxWidth: .infinity)
                    }.buttonStyle(StilePulsante(stile: "principale"))
                    PhotosPicker(selection: $scelto, matching: .videos) {
                        if carica { ProgressView() } else { Label("Dalle Foto", systemImage: "photo.on.rectangle") }
                    }.buttonStyle(StilePulsante(stile: "secondario", largo: false)).disabled(carica)
                }
                .padding(.horizontal, Misura.bordo).padding(.vertical, 10).background(.bar)
            }
            .fullScreenCover(isPresented: $riprende, onDismiss: leggi) {
                Fotocamera(come: come) { ripresa($0, $1, $2) }
            }
            .onChange(of: scelto) { importa() }
            .confirmationDialog(
                "Eliminare questo filmato?",
                isPresented: Binding {
                    via != nil
                } set: {
                    if !$0 { via = nil }
                }, titleVisibility: .visible, presenting: via
            ) { f in
                Button("Elimina", role: .destructive) {
                    filmati.elimina(esercizio, f); leggi()
                }
            } message: { f in
                Text("La ripresa del \(f.data.formatted(date: .long, time: .shortened)) non si può recuperare. I numeri già nel diario restano.")
            }
            .alert(
                "Non riuscito",
                isPresented: Binding {
                    guasto != nil
                } set: {
                    if !$0 { guasto = nil }
                }
            ) {
                Button("Va bene") {}
            } message: {
                Text(guasto ?? "")
            }
        }
        .tint(Color.testo).onAppear {
            leggi(); if subito, !aperta { aperta = true; inizia() }
        }
        .onChange(of: tappe) { leggi() }
    }
    private func leggi() {
        voci = filmati.elenco(esercizio); schede = Dictionary(uniqueKeysWithValues: voci.map { ($0.id, filmati.scheda($0)) })
    }
    /// Ciò che si è misurato, solo numeri, per il diario dell'app: resta lì anche se il filmato si elimina.
    static func misure(_ esercizio: String, _ filmati: Filmati) -> Json { .lista(filmati.elenco(esercizio).compactMap { voce($0, filmati.scheda($0)) }) }
    static func voce(_ f: Filmati.Filmato, _ s: SchedaRipresa) -> Json? {
        guard s.analizzata else { return nil }
        var o: [String: Json] = [
            "ripresa": .numero((f.data.timeIntervalSince1970 * 1000).rounded()), "misurata": Json(s.quando), "seduta": Json(s.seduta), "serie": Json(s.serie),
            "kg": Json(s.kg), "variante": Json(s.variante)
        ]
        if let m = s.misura {
            let barra: [String: Json] = [
                "disco": Json(s.diametro), "fps": .numero(m.fps), "qualita": .testo(m.qualita.rawValue),
                "difetti": .lista(m.difetti.map { .testo($0.rawValue) }),
                "verticale": m.verticale.map(Json.vero) ?? .nullo, "margine": .numero(m.margine), "ripetizioni": .lista(m.ripetizioni.map(ripetizione))
            ]
            o.merge(barra) { $1 }
        }
        // il corpo ha già i nomi che il motore si aspetta (motore/movimento/record.js)
        if let c = s.corpo, let d = try? JSONEncoder().encode(c), let j = try? Json(leggi: String(decoding: d, as: UTF8.self)) { o["corpo"] = j }
        return .oggetto(o)
    }
    private static func ripetizione(_ r: Ripetizione) -> Json {
        let prima: [String: Json] = [
            "media": .numero(r.media), "picco": .numero(r.picco), "corsa": .numero(r.corsa), "salita": .numero(r.salita), "discesa": Json(r.discesa),
            "sosta": Json(r.sosta), "lato": .numero(r.lato), "diversa": Json(r.diversa), "quota": Json(r.puntoLento), "lenta": Json(r.velocitaLenta),
            "certa": .vero(r.certa)
        ]
        let dopo: [String: Json] = [
            "giuMedia": Json(r.giuMedia), "giuPicco": Json(r.giuPicco), "lungo": Json(r.lungo), "deriva": Json(r.deriva),
            "accelerazione": Json(r.spintaMassima),
            "zona": Json(r.zonaDa)
        ]
        return .oggetto(prima.merging(dopo) { $1 })
    }
    @discardableResult private func aggiungi(_ u: URL, quando: Date) -> Filmati.Filmato? {
        defer { leggi() }
        do { return try filmati.aggiungi(esercizio, da: u, quando: quando) } catch {
            guasto = "Il filmato non si è salvato: controlla lo spazio libero sul telefono."; return nil
        }
    }
    /// La ripresa appena fatta entra tra i filmati con il carico e la serie di adesso.
    private func ripresa(_ url: URL, _ scheda: SchedaRipresa, _ analizza: Bool) {
        guard let f = aggiungi(url, quando: Date()) else { return }; var s = scheda; s.kg = kg; s.seduta = seduta; s.serie = serie
        try? filmati.scrivi(s, f); if analizza, come != nil { tappe = [.analizza(f)] }
    }
    private func inizia() {
        #if DEBUG
            if let (u, s) = Prova.finta() { ripresa(u, s, true); leggi(); return }
        #endif
        Task {
            guard AVCaptureDevice.default(for: .video) != nil else { guasto = "Qui non c'è una fotocamera."; return }
            if await AVCaptureDevice.requestAccess(for: .video) {
                riprende = true
            } else {
                guasto = "La fotocamera è spenta per questa app: accendila in Impostazioni di iPhone → Palestra."
            }
        }
    }
    private func importa() {
        guard let s = scelto else { return }; scelto = nil; carica = true
        Task {
            defer { carica = false }
            guard let v = try? await s.loadTransferable(type: Scelto.self) else { guasto = "Questo filmato non si apre."; return }
            // la data vera della ripresa, se il file la porta
            let quando = try? await AVURLAsset(url: v.url).load(.creationDate)?.load(.dateValue)
            aggiungi(v.url, quando: quando ?? Date())
        }
    }
    private struct Scelto: Transferable {
        let url: URL
        static var transferRepresentation: some TransferRepresentation {
            FileRepresentation(contentType: .movie) {
                SentTransferredFile($0.url)
            } importing: { r in
                let u = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).mov"); try FileManager.default.copyItem(at: r.file, to: u)
                return Scelto(url: u)
            }
        }
    }
    private struct Riga: View {
        let f: Filmati.Filmato
        let scheda: SchedaRipresa
        @State private var quadro: UIImage?
        @State private var secondi: Double?
        private var sotto: String? {
            guard scheda.analizzata else { return nil }; let n = scheda.misura?.ripetizioni.count ?? scheda.corpo?.ripetizioni.count ?? 0
            let veloce = scheda.misura?.ripetizioni.filter(\.certa).map(\.media).max()
            return [
                scheda.kg.map { "\(Numeri.scrivi($0)) kg" }, "\(n) ripetizion\(n == 1 ? "e" : "i")", veloce.map { "\(Cifre.due($0)) m/s" },
                f.video ? nil : "solo risultati"
            ].compactMap { $0 }.joined(separator: " · ")
        }
        var body: some View {
            HStack(spacing: 12) {
                ZStack {
                    Color.superficie2
                    if let quadro {
                        Image(uiImage: quadro).resizable().scaledToFill()
                    } else if !f.video {
                        Image(systemName: "chart.xyaxis.line").font(.title3).foregroundStyle(Color.testo2)
                    }
                }.frame(width: 54, height: 72).clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous)).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(f.data.formatted(date: .abbreviated, time: .shortened)).font(.body.weight(.semibold))
                    if let sotto {
                        Text(sotto).font(.subheadline).foregroundStyle(Color.testo2)
                    } else if let secondi {
                        Text("\(Int(secondi.rounded())) secondi").font(.subheadline).foregroundStyle(Color.testo2)
                    }
                }
            }
            .accessibilityElement(children: .combine)
            .task(id: f.id) {
                guard f.video else { return }; let a = AVURLAsset(url: f.url); secondi = try? await a.load(.duration).seconds
                let g = AVAssetImageGenerator(asset: a); g.appliesPreferredTrackTransform = true; g.maximumSize = CGSize(width: 220, height: 220)
                if let i = try? await g.image(at: .zero).image { quadro = UIImage(cgImage: i) }
            }
        }
    }
}

/// Una ripresa, o due affiancate: ognuna si porta al punto giusto con il suo cursore, poi partono insieme.
private struct Confronto: View {
    let primo: Filmati.Filmato
    let tutti: [Filmati.Filmato]
    var analisi: String?
    var analizza: () -> Void = {}
    @StateObject private var a = Lettore()
    @StateObject private var b = Lettore()
    @State private var altro: Filmati.Filmato?
    @State private var lento = false
    @Environment(\.dynamicTypeSize) private var testo
    private var va: Bool { a.va || b.va }
    var body: some View {
        VStack(spacing: Misura.tra) {
            HStack(alignment: .top, spacing: 8) {
                if let altro { Riquadro(l: b, titolo: altro.data) }  // il più vecchio a sinistra, come si legge
                Riquadro(l: a, titolo: primo.data)
            }
            HStack(spacing: Misura.tra) {
                Button {
                    va ? ferma() : parti()
                } label: {
                    Label(va ? "Ferma" : altro == nil ? "Guarda" : "Insieme", systemImage: va ? "pause.fill" : "play.fill").frame(maxWidth: .infinity)
                }.buttonStyle(StilePulsante(stile: "principale"))
                Button {
                    lento.toggle(); if va { parti() }
                } label: {
                    Text(lento ? "Lento" : "Normale")
                }.buttonStyle(StilePulsante(stile: "secondario", largo: false)).accessibilityLabel("Velocità").accessibilityValue(lento ? "metà" : "normale")
            }
            if let analisi, altro == nil {
                Button(analisi, systemImage: "figure.strengthtraining.traditional") {
                    ferma(); analizza()
                }.buttonStyle(StilePulsante(stile: "secondario"))
            }
            if altro != nil && !testo.isAccessibilitySize {
                Text("Porta ogni ripresa all'inizio della ripetizione, poi falle partire insieme.").font(.footnote).foregroundStyle(Color.testo2)
                    .multilineTextAlignment(.center)
            }
        }
        .padding(Misura.bordo).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.fondo)
        .navigationTitle(altro == nil ? "Ripresa" : "Confronto").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    ForEach(tutti.filter { $0.id != primo.id }) { f in Button(f.data.formatted(date: .abbreviated, time: .shortened)) { scegli(f) } }
                    if altro != nil { Divider(); Button("Solo questa", systemImage: "rectangle") { scegli(nil) } }
                } label: {
                    Image(systemName: "rectangle.split.2x1")
                }.accessibilityLabel("Con quale confrontarla").disabled(tutti.count < 2)
            }
        }
        .onAppear {
            try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers); a.apri(primo.url)
            // dove si può analizzare è la prima cosa; il confronto è in alto a destra
            if altro == nil, analisi == nil { scegli(tutti.first { $0.data < primo.data }) }
        }
        .onDisappear(perform: ferma)
    }
    private func scegli(_ f: Filmati.Filmato?) { ferma(); altro = f; if let f { b.apri(f.url) } }
    private func parti() { a.parti(lento ? 0.5 : 1); if altro != nil { b.parti(lento ? 0.5 : 1) } }
    private func ferma() { a.ferma(); b.ferma() }

    private struct Riquadro: View {
        @ObservedObject var l: Lettore
        let titolo: Date
        var body: some View {
            VStack(spacing: 6) {
                Schermo(lettore: l.lettore).clipShape(RoundedRectangle(cornerRadius: Misura.carta, style: .continuous)).accessibilityLabel(
                    "Ripresa del \(titolo.formatted(date: .long, time: .omitted))")
                Text(titolo.formatted(date: .abbreviated, time: .omitted)).font(.footnote.weight(.semibold)).foregroundStyle(Color.testo2)
                Slider(
                    value: Binding {
                        min(l.tempo, l.durata)
                    } set: {
                        l.vai($0)
                    }, in: 0...max(l.durata, 0.1)
                ).tint(Color.testo).accessibilityLabel("Punto della ripresa").accessibilityValue("\(Int(l.tempo.rounded())) secondi")
            }
        }
    }
}
