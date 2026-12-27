import AVFoundation
import Nucleo
import PhotosUI
import SwiftUI

/// «La tua tecnica»: le riprese di un esercizio e due riprese una accanto all'altra. I file restano sul telefono; l'app non li analizza
/// e non dà giudizi. Le riprese sono senza audio: niente permesso per il microfono e la musica non si ferma.
struct Tecnica: View {
    let esercizio: String
    let nome: String
    let filmati: Filmati
    @State private var voci: [Filmati.Filmato] = []
    @State private var riprende = false
    @State private var scelto: PhotosPickerItem?
    @State private var carica = false
    @State private var guasto: String?
    @State private var via: Filmati.Filmato?
    @Environment(\.dismiss) private var chiudi

    var body: some View {
        NavigationStack {
            List {
                if voci.isEmpty {
                    ContentUnavailableView(
                        "Ancora nessun filmato", systemImage: "video",
                        description: Text(
                            "Appoggia il telefono di lato, all'altezza del movimento, e riprendi una serie. La prossima volta potrai metterle una accanto all'altra."
                        )
                    )
                    .listRowBackground(Color.clear)
                } else {
                    Section {
                        ForEach(voci) { f in
                            NavigationLink(value: f) { Riga(f: f) }
                                .swipeActions { Button("Elimina", role: .destructive) { via = f } }
                                .contextMenu {
                                    ShareLink(item: f.url) { Label("Condividi", systemImage: "square.and.arrow.up") }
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
            .navigationDestination(for: Filmati.Filmato.self) { f in Confronto(primo: f, tutti: voci) }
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
            .fullScreenCover(isPresented: $riprende, onDismiss: leggi) { Ripresa { url in aggiungi(url, quando: Date()) } }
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
                Text("La ripresa del \(f.data.formatted(date: .long, time: .shortened)) non si può recuperare.")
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
        .tint(Color.testo).onAppear(perform: leggi)
    }
    private func leggi() { voci = filmati.elenco(esercizio) }
    private func aggiungi(_ u: URL, quando: Date) {
        do { try filmati.aggiungi(esercizio, da: u, quando: quando) } catch { guasto = "Il filmato non si è salvato: controlla lo spazio libero sul telefono." }
        leggi()
    }
    private func inizia() {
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
        @State private var quadro: UIImage?
        @State private var secondi: Double?
        var body: some View {
            HStack(spacing: 12) {
                ZStack {
                    Color.superficie2; if let quadro { Image(uiImage: quadro).resizable().scaledToFill() }
                }.frame(width: 54, height: 72).clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous)).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(f.data.formatted(date: .abbreviated, time: .shortened)).font(.body.weight(.semibold))
                    if let secondi { Text("\(Int(secondi.rounded())) secondi").font(.subheadline).foregroundStyle(Color.testo2) }
                }
            }
            .accessibilityElement(children: .combine)
            .task(id: f.id) {
                let a = AVURLAsset(url: f.url); secondi = try? await a.load(.duration).seconds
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
            if altro == nil { scegli(tutti.first { $0.data < primo.data }) }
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
    private struct Schermo: UIViewRepresentable {
        let lettore: AVPlayer
        final class Vista: UIView { override class var layerClass: AnyClass { AVPlayerLayer.self } }
        func makeUIView(context: Context) -> Vista {
            let v = Vista(); v.backgroundColor = .black; if let l = v.layer as? AVPlayerLayer { l.player = lettore; l.videoGravity = .resizeAspect }; return v
        }
        func updateUIView(_ v: Vista, context: Context) {}
    }
}

@MainActor private final class Lettore: ObservableObject {
    let lettore = AVPlayer()
    @Published var tempo: Double = 0
    @Published var durata: Double = 0
    @Published var va = false
    private var guarda: Any?
    init() {
        lettore.isMuted = true; lettore.preventsDisplaySleepDuringVideoPlayback = true
        guarda = lettore.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 20), queue: .main) { [weak self] t in
            MainActor.assumeIsolated { self?.segna(t.seconds) }
        }
    }
    private func segna(_ t: Double) { guard va, t.isFinite else { return }; tempo = t; if durata > 0, t >= durata - 0.05 { ferma() } }
    func apri(_ u: URL) {
        ferma(); let e = AVPlayerItem(url: u); lettore.replaceCurrentItem(with: e); tempo = 0; durata = 0
        Task { if let d = try? await e.asset.load(.duration).seconds, d.isFinite, lettore.currentItem === e { durata = d } }
    }
    func vai(_ t: Double) { ferma(); tempo = t; lettore.seek(to: CMTime(seconds: t, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) }
    func parti(_ v: Float) { if durata > 0, tempo >= durata - 0.1 { vai(0) }; va = true; lettore.playImmediately(atRate: v) }
    func ferma() { va = false; lettore.pause() }
}

/// La fotocamera: tempo per mettersi in posizione, poi al massimo un minuto di ripresa.
private struct Ripresa: View {
    let finita: (URL) -> Void
    @StateObject private var c = Camera()
    @State private var attesa = 5
    @State private var conto: Int?
    @Environment(\.dismiss) private var chiudi
    @Environment(\.scenePhase) private var fase
    var body: some View {
        ZStack {
            Mirino(c: c).ignoresSafeArea()
            if let conto {
                Text("\(conto)").font(.system(size: 140, weight: .bold, design: .rounded)).foregroundStyle(.white).shadow(radius: 12).contentTransition(
                    .numericText()
                ).accessibilityLabel("Si parte tra \(conto)")
            }
        }
        .background(.black)
        .safeAreaInset(edge: .top) {
            HStack {
                Button {
                    annulla()
                } label: {
                    Image(systemName: "xmark").font(.headline).frame(width: 44, height: 44).background(.ultraThinMaterial, in: Circle())
                }.accessibilityLabel("Chiudi")
                Spacer()
                if let i = c.inizio {
                    Text(i, style: .timer).monospacedDigit().font(.headline).padding(.horizontal, 14).padding(.vertical, 8).background(
                        Color.red.opacity(0.85), in: Capsule())
                }
                Spacer()
                Button {
                    c.gira()
                } label: {
                    Image(systemName: "arrow.triangle.2.circlepath.camera").font(.headline).frame(width: 44, height: 44).background(
                        .ultraThinMaterial, in: Circle())
                }.accessibilityLabel("Cambia fotocamera").disabled(c.inizio != nil || conto != nil)
            }
            .padding(.horizontal, Misura.bordo).foregroundStyle(.white)
        }
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 16) {
                if c.inizio == nil && conto == nil {
                    Picker("Quando parte", selection: $attesa) {
                        Text("Subito").tag(0); Text("Tra 5 s").tag(5); Text("Tra 10 s").tag(10)
                    }.pickerStyle(.segmented).frame(maxWidth: 300).environment(\.colorScheme, .dark)
                }
                Button {
                    premi()
                } label: {
                    ZStack {
                        Circle().strokeBorder(.white, lineWidth: 4)
                        RoundedRectangle(cornerRadius: attivo ? 8 : 32, style: .continuous).fill(.red).frame(width: attivo ? 32 : 60, height: attivo ? 32 : 60)
                    }.frame(width: 76, height: 76)
                }.accessibilityLabel(attivo ? "Ferma" : "Riprendi").disabled(!c.pronta)
                Text("Al massimo un minuto, senza audio").font(.footnote).foregroundStyle(.white.opacity(0.85)).shadow(radius: 4)
            }
            .padding(.bottom, 12)
        }
        .task { await c.accendi() }
        .task(id: conto) {
            guard let n = conto else { return }
            if n == 0 { conto = nil; c.parti(); return }
            Tatto.fai(nil); try? await Task.sleep(for: .seconds(1)); if !Task.isCancelled, conto == n { conto = n - 1 }
        }
        .onChange(of: c.file) { if let u = c.file { finita(u); chiudi() } }
        .onChange(of: fase) { if fase != .active { conto = nil; if c.inizio != nil { c.ferma() } } }
        .onDisappear { c.spegni() }
        .statusBarHidden()
    }
    private var attivo: Bool { c.inizio != nil || conto != nil }
    private func premi() { if c.inizio != nil { c.ferma() } else if conto != nil { conto = nil } else if attesa == 0 { c.parti() } else { conto = attesa } }
    private func annulla() { c.butta(); chiudi() }

    private struct Mirino: UIViewRepresentable {
        let c: Camera
        final class Vista: UIView { override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self } }
        func makeUIView(context: Context) -> Vista {
            let v = Vista(); v.backgroundColor = .black
            if let l = v.layer as? AVCaptureVideoPreviewLayer { l.session = c.sessione; l.videoGravity = .resizeAspect }; return v
        }
        func updateUIView(_ v: Vista, context: Context) {}
    }
}

@MainActor private final class Camera: NSObject, ObservableObject, AVCaptureFileOutputRecordingDelegate {
    nonisolated(unsafe) let sessione = AVCaptureSession()
    private nonisolated(unsafe) let uscita = AVCaptureMovieFileOutput()
    private let coda = DispatchQueue(label: "ripresa")
    private var giro: AVCaptureDevice.RotationCoordinator?
    private var davanti = false
    private var tieni = true
    private var acceso = false  // lo schermo sempre acceso della seduta, da lasciare com'era
    @Published var pronta = false
    @Published var inizio: Date?
    @Published var file: URL?

    func accendi() async {
        sessione.automaticallyConfiguresApplicationAudioSession = false
        sessione.beginConfiguration(); sessione.sessionPreset = .hd1280x720
        if sessione.canAddOutput(uscita) { sessione.addOutput(uscita) }
        uscita.maxRecordedDuration = CMTime(seconds: 60, preferredTimescale: 1); uscita.minFreeDiskSpaceLimit = 200_000_000
        lente(); sessione.commitConfiguration()
        acceso = UIApplication.shared.isIdleTimerDisabled; UIApplication.shared.isIdleTimerDisabled = true
        await withCheckedContinuation { r in
            coda.async { [self] in
                sessione.startRunning(); r.resume()
            }
        }
        pronta = sessione.isRunning
    }
    private func lente() {
        sessione.inputs.forEach(sessione.removeInput)
        guard let d = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: davanti ? .front : .back) ?? .default(for: .video),
            let i = try? AVCaptureDeviceInput(device: d), sessione.canAddInput(i)
        else { return }
        sessione.addInput(i); giro = AVCaptureDevice.RotationCoordinator(device: d, previewLayer: nil)
    }
    func gira() { davanti.toggle(); sessione.beginConfiguration(); lente(); sessione.commitConfiguration() }
    func parti() {
        guard pronta, inizio == nil, let c = uscita.connection(with: .video) else { return }
        // il verso giusto anche con il telefono appoggiato di lato
        if let g = giro?.videoRotationAngleForHorizonLevelCapture, c.isVideoRotationAngleSupported(g) { c.videoRotationAngle = g }
        tieni = true; inizio = Date(); uscita.startRecording(to: URL.temporaryDirectory.appending(path: "\(UUID().uuidString).mov"), recordingDelegate: self)
    }
    func ferma() { uscita.stopRecording() }
    func butta() { tieni = false; if inizio != nil { uscita.stopRecording() } }
    func spegni() { if inizio != nil { butta() }; UIApplication.shared.isIdleTimerDisabled = acceso; coda.async { [self] in sessione.stopRunning() } }

    nonisolated func fileOutput(_ o: AVCaptureFileOutput, didFinishRecordingTo u: URL, from c: [AVCaptureConnection], error: Error?) {
        // arrivare al minuto è un «errore» per iOS, ma il file è buono
        let buono = error == nil || ((error as NSError?)?.userInfo[AVErrorRecordingSuccessfullyFinishedKey] as? Bool ?? false)
        Task { @MainActor in
            inizio = nil; if buono && tieni { file = u } else { try? FileManager.default.removeItem(at: u) }
        }
    }
}
