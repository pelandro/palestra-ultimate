import AVFoundation
import CoreMotion
import Nucleo
import SwiftUI
import Visione

/// La fotocamera: tempo per mettersi in posizione, poi al massimo un minuto di ripresa. In «Analisi» usa tutto ciò che serve a misurare (240
/// fotogrammi al secondo, posa breve, niente stabilizzazione) e prima di partire guarda se ti vede bene; in «Solo video» fa un file leggero da
/// riguardare.
struct Fotocamera: View {
    /// Come si analizza; nullo se si può solo filmare.
    let come: Come?
    let finita: (URL, SchedaRipresa, Bool) -> Void
    @StateObject private var c = Camera()
    @State private var attesa = 5
    @State private var conto: Int?
    @State private var vista = Vista.lato
    @State private var variante: String?
    @AppStorage("ripresa-velocita") private var analisi = true
    @Environment(\.dismiss) private var chiudi
    @Environment(\.scenePhase) private var fase
    private var veloce: Bool { come != nil && analisi }
    private var avviso: AvvisoRipresa? {
        guard veloce, let come, c.inizio == nil, c.pronta else { return nil }
        return AvvisoRipresa.scegli(come: come, vista: vista, mosso: c.mosso, storto: c.storto, buio: c.buio, corpo: c.guida)
    }
    var body: some View {
        ZStack {
            Mirino(c: c, scheletro: c.inizio == nil && veloce ? c.scheletro : []).ignoresSafeArea()
            if veloce, let come, c.inizio == nil, c.scheletro.isEmpty { SagomaRipresa(profilo: come.profilo, vista: vista).ignoresSafeArea() }
            if let conto {
                Text("\(conto)").font(.system(size: 140, weight: .bold, design: .rounded)).foregroundStyle(.white).shadow(radius: 12).contentTransition(
                    .numericText()
                ).accessibilityLabel("Si parte tra \(conto)")
            }
        }
        .background(.black)
        // il bordo si vede anche da tre metri, quando il testo non si legge più
        .overlay {
            if let avviso, conto != nil {
                RoundedRectangle(cornerRadius: 44, style: .continuous).strokeBorder(avviso.bene ? Color.green : .orange, lineWidth: 8).ignoresSafeArea()
                    .allowsHitTesting(false).accessibilityHidden(true)
            }
        }
        .safeAreaInset(edge: .top) {
            VStack(spacing: 10) {
                testata
                if let avviso { RiquadroAvviso(a: avviso, grande: conto != nil, dice: come?.viste.first { $0.id == vista }?.dice) }
            }
            .padding(.horizontal, Misura.bordo).foregroundStyle(.white).environment(\.colorScheme, .dark)
        }
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 14) {
                if !attivo { scelte }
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
            .padding(.horizontal, Misura.bordo).padding(.bottom, 12).environment(\.colorScheme, .dark)
        }
        .onAppear { if let come { vista = come.vista; variante = come.variante } }
        .task {
            c.guarda(come?.profilo, vista); await c.accendi(veloce: veloce)
        }
        .task(id: veloce) {
            while !Task.isCancelled {  // luce, inclinazione e tremolio si guardano ogni mezzo secondo, solo prima di partire
                try? await Task.sleep(for: .milliseconds(500)); if c.inizio == nil { c.controlla() }
            }
        }
        .task(id: conto) {
            guard let n = conto else { return }
            if n == 0 { conto = nil; parti(); return }
            Tatto.fai(nil); try? await Task.sleep(for: .seconds(1)); if !Task.isCancelled, conto == n { conto = n - 1 }
        }
        .onChange(of: vista) { c.guarda(come?.profilo, vista) }
        .onChange(of: veloce) { c.cambia(veloce: veloce) }
        .onChange(of: c.fatto) { if let f = c.fatto { finita(f.url, f.scheda, veloce); chiudi() } }
        .onChange(of: fase) { if fase != .active { conto = nil; if c.inizio != nil { c.ferma() } } }
        .onDisappear { c.spegni() }
        .statusBarHidden()
    }
    private var testata: some View {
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
            } else if veloce, c.pronta {
                Text("\(c.fotogrammi) al secondo").font(.footnote.weight(.semibold)).padding(.horizontal, 12).padding(.vertical, 7)
                    .background(.ultraThinMaterial, in: Capsule()).accessibilityLabel("\(c.fotogrammi) fotogrammi al secondo")
            }
            Spacer()
            if veloce {
                Color.clear.frame(width: 44, height: 44)
            } else {
                Button {
                    c.gira()
                } label: {
                    Image(systemName: "arrow.triangle.2.circlepath.camera").font(.headline).frame(width: 44, height: 44).background(
                        .ultraThinMaterial, in: Circle())
                }.accessibilityLabel("Cambia fotocamera").disabled(attivo)
            }
        }
    }
    /// Tutto ciò che si sceglie prima: poche capsule in una riga, così l'immagine resta libera.
    private var scelte: some View {
        VStack(spacing: 12) {
            ACapo(spazio: 8) {
                Scelta(simbolo: "timer", nome: "Quando parte", valore: attesa == 0 ? "Subito" : "Tra \(attesa) s", scelto: $attesa) {
                    Text("Subito").tag(0); Text("Tra 5 secondi").tag(5); Text("Tra 10 secondi").tag(10)
                }
                if veloce, let come {
                    if come.viste.count > 1 {
                        Scelta(simbolo: "iphone.rear.camera", nome: "Da dove riprendi", valore: come.viste.first { $0.id == vista }?.nome ?? "", scelto: $vista)
                        {
                            ForEach(come.viste) { Text($0.nome).tag($0.id) }
                        }
                    }
                    if !come.varianti.isEmpty {
                        Scelta(
                            simbolo: "slider.horizontal.3", nome: "Variante", valore: come.varianti.first { $0.id == variante }?.nome ?? "Variante",
                            scelto: $variante
                        ) {
                            Text("Non indicata").tag(String?.none); ForEach(come.varianti) { Text($0.nome).tag(Optional($0.id)) }
                        }
                    }
                }
            }
            if come != nil {
                Picker("Che cosa riprendi", selection: $analisi) {
                    Text("Analisi").tag(true); Text("Solo video").tag(false)
                }.pickerStyle(.segmented).frame(maxWidth: 300)
            }
        }
    }
    private struct Scelta<V: Hashable, Voci: View>: View {
        let simbolo: String, nome: String, valore: String
        @Binding var scelto: V
        @ViewBuilder let voci: () -> Voci
        var body: some View {
            Menu {
                Picker(nome, selection: $scelto, content: voci)
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: simbolo); Text(valore).lineLimit(1)
                }.font(.subheadline.weight(.semibold)).foregroundStyle(.white).padding(.horizontal, 14).frame(minHeight: 44)
                    .background(.ultraThinMaterial, in: Capsule())
            }.accessibilityLabel(nome).accessibilityValue(valore)
        }
    }
    private var attivo: Bool { c.inizio != nil || conto != nil }
    private func premi() { if c.inizio != nil { c.ferma() } else if conto != nil { conto = nil } else if attesa == 0 { parti() } else { conto = attesa } }
    private func parti() { c.parti(vista: veloce ? vista : nil, variante: veloce ? variante : nil) }
    private func annulla() { c.butta(); chiudi() }

    private struct Mirino: UIViewRepresentable {
        let c: Camera
        /// I segmenti del corpo visto adesso, nelle coordinate del sensore (0–1).
        let scheletro: [[CGPoint]]
        final class Vista: UIView {
            override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
            let ossa = CAShapeLayer()
            func disegna(_ s: [[CGPoint]]) {
                guard let l = layer as? AVCaptureVideoPreviewLayer else { return }; let via = CGMutablePath()
                for t in s { via.addLines(between: t.map(l.layerPointConverted(fromCaptureDevicePoint:))) }; ossa.path = via
            }
        }
        func makeUIView(context: Context) -> Vista {
            let v = Vista(); v.backgroundColor = .black
            if let l = v.layer as? AVCaptureVideoPreviewLayer { l.session = c.sessione; l.videoGravity = .resizeAspect; l.addSublayer(v.ossa) }
            v.ossa.strokeColor = UIColor.white.withAlphaComponent(0.9).cgColor; v.ossa.fillColor = nil; v.ossa.lineWidth = 4; v.ossa.lineCap = .round
            v.ossa.lineJoin = .round; return v
        }
        func updateUIView(_ v: Vista, context: Context) { v.disegna(scheletro) }
    }
}

@MainActor
private final class Camera: NSObject, ObservableObject, AVCaptureFileOutputRecordingDelegate,
    AVCaptureVideoDataOutputSampleBufferDelegate
{
    struct Fatto: Equatable { let url: URL; let scheda: SchedaRipresa }
    nonisolated(unsafe) let sessione = AVCaptureSession()
    private nonisolated(unsafe) let uscita = AVCaptureMovieFileOutput()
    private let coda = DispatchQueue(label: "ripresa")
    // ---- la guida: guarda qualche fotogramma al secondo prima di partire, e si ferma durante la ripresa
    private nonisolated(unsafe) let sguardo = AVCaptureVideoDataOutput()
    private let codaSguardo = DispatchQueue(label: "guida", qos: .userInitiated)
    /// Usati solo sulla coda della guida.
    private nonisolated(unsafe) var stima: StimatorePosa?
    private nonisolated(unsafe) var ultimo = 0.0
    /// Come va girata l'immagine del sensore per vederla dritta: lo scrive il thread principale, lo legge la guida.
    private nonisolated(unsafe) var verso = CGImagePropertyOrientation.right
    private var profilo: Profilo?, vista = Vista.lato, occhio = GuidaRipresa(), tremore = 0.0
    private let moto = CMMotionManager()
    private var giro: AVCaptureDevice.RotationCoordinator?
    private var lente: AVCaptureDevice?
    private var davanti = false, veloce = false, senzaGuida = false
    private var tieni = true
    private var acceso = false  // lo schermo sempre acceso della seduta, da lasciare com'era
    private var scheda = SchedaRipresa()
    @Published var pronta = false
    @Published var inizio: Date?
    @Published var fatto: Fatto?
    @Published var fotogrammi = 30
    @Published var storto = false
    @Published var buio = false
    @Published var mosso = false
    /// Che cosa manca per vedere bene chi si allena; nullo se non si può guardare dal vivo.
    @Published var guida: GuidaRipresa.Stato?
    @Published var scheletro: [[CGPoint]] = []

    func accendi(veloce: Bool) async {
        self.veloce = veloce; sessione.automaticallyConfiguresApplicationAudioSession = false
        sessione.beginConfiguration(); if sessione.canAddOutput(uscita) { sessione.addOutput(uscita) }
        sguardo.alwaysDiscardsLateVideoFrames = true; sguardo.setSampleBufferDelegate(self, queue: codaSguardo)
        sguardo.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange]
        uscita.maxRecordedDuration = CMTime(seconds: 60, preferredTimescale: 1); uscita.minFreeDiskSpaceLimit = 600_000_000
        monta(); sessione.commitConfiguration()
        acceso = UIApplication.shared.isIdleTimerDisabled; UIApplication.shared.isIdleTimerDisabled = true
        if moto.isDeviceMotionAvailable { moto.deviceMotionUpdateInterval = 0.1; moto.startDeviceMotionUpdates() }
        await withCheckedContinuation { r in
            coda.async { [self] in
                sessione.startRunning(); r.resume()
            }
        }
        if troppo() {
            await withCheckedContinuation { r in
                coda.async { [self] in
                    if !sessione.isRunning { sessione.startRunning() }; r.resume()
                }
            }
        }
        pronta = sessione.isRunning
    }
    /// La guida è un aiuto: se insieme alla ripresa è troppo per questo telefono, si rinuncia a lei e non alla ripresa.
    private func troppo() -> Bool {
        guard sessione.outputs.contains(sguardo), !sessione.isRunning || sessione.hardwareCost > 1 else { return false }
        senzaGuida = true; sessione.beginConfiguration(); sessione.removeOutput(sguardo); sessione.commitConfiguration(); guida = nil; return true
    }
    /// Che cosa deve vedersi, secondo l'esercizio e la posizione scelti.
    func guarda(_ p: Profilo?, _ v: Vista) { profilo = p; vista = v; occhio = GuidaRipresa(); if guida != nil { guida = .nessuno } }
    func cambia(veloce v: Bool) { guard inizio == nil, v != veloce else { return }; veloce = v; if v { davanti = false }; rimonta() }
    func gira() { davanti.toggle(); rimonta() }
    private func rimonta() { sessione.beginConfiguration(); monta(); sessione.commitConfiguration(); _ = troppo() }

    private func monta(tetto: Double = 240) {
        sessione.inputs.forEach(sessione.removeInput); buio = false
        // la grandangolare è una lente sola: con quelle combinate iOS potrebbe cambiarla a metà ripresa
        guard let d = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: davanti ? .front : .back) ?? .default(for: .video),
            let i = try? AVCaptureDeviceInput(device: d), sessione.canAddInput(i)
        else { return }
        sessione.sessionPreset = .hd1280x720; sessione.addInput(i); lente = d; giro = AVCaptureDevice.RotationCoordinator(device: d, previewLayer: nil)
        fotogrammi = 30; if veloce { prepara(d, tetto) }
        if veloce, profilo != nil, !senzaGuida {
            if !sessione.outputs.contains(sguardo), sessione.canAddOutput(sguardo) { sessione.addOutput(sguardo) }
        } else {
            sessione.removeOutput(sguardo)
        }
        guida = sessione.outputs.contains(sguardo) ? .nessuno : nil; scheletro = []
        if let c = uscita.connection(with: .video) {
            // la stabilizzazione sposta e deforma i fotogrammi: per misurare va spenta
            if c.isVideoStabilizationSupported { c.preferredVideoStabilizationMode = veloce ? .off : .auto }
            if uscita.availableVideoCodecTypes.contains(.hevc) { uscita.setOutputSettings([AVVideoCodecKey: AVVideoCodecType.hevc], for: c) }
        }
    }
    /// 1920×1080 a 240 fotogrammi al secondo, o quanti ne permette il telefono, con la posa più breve possibile: il disco in corsa resta nitido.
    private func prepara(_ d: AVCaptureDevice, _ tetto: Double) {
        func massimo(_ f: AVCaptureDevice.Format) -> Double { f.videoSupportedFrameRateRanges.map(\.maxFrameRate).max() ?? 0 }
        let adatti = d.formats.filter { f in
            let m = CMVideoFormatDescriptionGetDimensions(f.formatDescription), t = CMFormatDescriptionGetMediaSubType(f.formatDescription)
            return m.width == 1920 && m.height == 1080
                && (t == kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange || t == kCVPixelFormatType_420YpCbCr8BiPlanarFullRange)
        }
        for v in [240.0, 120, 60] where v <= tetto {
            guard let f = adatti.filter({ massimo($0) >= v - 0.5 }).min(by: { massimo($0) < massimo($1) }) else { continue }
            guard (try? d.lockForConfiguration()) != nil else { return }; defer { d.unlockForConfiguration() }
            sessione.sessionPreset = .inputPriority; d.activeFormat = f; let passo = CMTime(value: 1, timescale: CMTimeScale(v))
            d.activeVideoMinFrameDuration = passo; d.activeVideoMaxFrameDuration = passo
            if f.isVideoHDRSupported { d.automaticallyAdjustsVideoHDREnabled = false; d.isVideoHDREnabled = false }
            let posa = CMTime(value: 1, timescale: 480);
            d.activeMaxExposureDuration = CMTimeMaximum(f.minExposureDuration, CMTimeMinimum(f.maxExposureDuration, posa))
            d.videoZoomFactor = 1; fotogrammi = Int(v); return
        }
        sessione.sessionPreset = .hd1920x1080
    }
    /// Se la luce non basta si scende a 120: ogni fotogramma ne prende il doppio.
    func controlla() {
        guard veloce, pronta, let d = lente else { return }
        switch giro?.videoRotationAngleForHorizonLevelCapture ?? 90 {
        case 0: verso = .up
        case 180: verso = .down
        case 270: verso = .left
        default: verso = .right
        }
        // un telefono appoggiato gira meno di un grado al secondo; in mano trema sempre
        if let r = moto.deviceMotion?.rotationRate {
            tremore = 0.5 * tremore + 0.5 * (r.x * r.x + r.y * r.y + r.z * r.z).squareRoot(); let m = tremore > 0.05; if m != mosso { mosso = m }
        }
        if let g = moto.deviceMotion?.gravity { let s = abs(g.z) > 0.26; if s != storto { storto = s } }  // circa 15 gradi
        let scuro = d.exposureTargetOffset < -1.3 && d.iso >= d.activeFormat.maxISO * 0.95
        if scuro, fotogrammi == 240 {
            sessione.beginConfiguration(); prepara(d, 120); sessione.commitConfiguration()
            if fotogrammi == 120, (try? d.lockForConfiguration()) != nil {
                let f = d.activeFormat, posa = CMTime(value: 1, timescale: 240)
                d.activeMaxExposureDuration = CMTimeMaximum(f.minExposureDuration, CMTimeMinimum(f.maxExposureDuration, posa)); d.unlockForConfiguration()
            }
        } else if scuro != buio {
            buio = scuro
        }
    }
    /// Durante la ripresa fuoco e luce restano fermi: un cambio a metà somiglia a un movimento.
    private func blocca(_ si: Bool) {
        guard veloce, let d = lente, (try? d.lockForConfiguration()) != nil else { return }; defer { d.unlockForConfiguration() }
        let f: AVCaptureDevice.FocusMode = si ? .locked : .continuousAutoFocus, e: AVCaptureDevice.ExposureMode = si ? .locked : .continuousAutoExposure
        if d.isFocusModeSupported(f) { d.focusMode = f }; if d.isExposureModeSupported(e) { d.exposureMode = e }
    }

    /// Un fotogramma ogni quinto di secondo; gli altri si lasciano andare subito.
    nonisolated func captureOutput(_ o: AVCaptureOutput, didOutput s: CMSampleBuffer, from c: AVCaptureConnection) {
        let t = CMSampleBufferGetPresentationTimeStamp(s).seconds; guard t - ultimo >= 0.2, let b = CMSampleBufferGetImageBuffer(s) else { return }
        ultimo = t; if stima == nil { stima = Misuratore.stimatore() }; let v = verso
        guard let p = try? stima?.persone(b, orientamento: v, vista: CGSize(width: 1, height: 1), tempo: t) else { return }
        let verticale = v == .right || v == .left, l = Double(CVPixelBufferGetWidth(b)), h = Double(CVPixelBufferGetHeight(b))
        Task { @MainActor in visto(p, forma: verticale ? h / l : l / h, verso: v) }
    }
    private func visto(_ persone: [Posa], forma: Double, verso v: CGImagePropertyOrientation) {
        guard inizio == nil, veloce, let profilo else { return }
        let ora = occhio.guarda(persone, profilo: profilo, vista: vista, forma: forma); if ora != guida { guida = ora }
        let grande = persone.max { a, b in alta(a) < alta(b) }; let doppi = ["S", "D"].flatMap { c in Disegno.segmenti.map { ($0.0, $0.1, Character(c)) } }
        func dove(_ n: String, _ c: Character) -> CGPoint? {
            guard let p = PuntoCorpo(n, c).flatMap({ grande?[$0] }), p.fiducia >= TracciaCorpo.fiduciaMinima else { return nil }
            return switch v {  // dall'immagine dritta al sensore
            case .right: CGPoint(x: p.y, y: 1 - p.x)
            case .left: CGPoint(x: 1 - p.y, y: p.x)
            case .down: CGPoint(x: 1 - p.x, y: 1 - p.y)
            default: CGPoint(x: p.x, y: p.y)
            }
        }
        scheletro = doppi.compactMap { a, b, c in dove(a, c).flatMap { p in dove(b, c).map { [p, $0] } } }
    }
    private func alta(_ p: Posa) -> Double {
        let y = p.punti.values.filter { $0.fiducia >= TracciaCorpo.fiduciaMinima }.map(\.y); return (y.max() ?? 0) - (y.min() ?? 0)
    }

    func parti(vista: Vista?, variante: String?) {
        guard pronta, inizio == nil, let c = uscita.connection(with: .video) else { return }
        // il verso giusto anche con il telefono appoggiato di lato
        if let g = giro?.videoRotationAngleForHorizonLevelCapture, c.isVideoRotationAngleSupported(g) { c.videoRotationAngle = g }
        scheda = SchedaRipresa(); scheda.vista = vista; scheda.variante = variante
        sguardo.connection(with: .video)?.isEnabled = false; scheletro = []  // durante la ripresa tutto il telefono è per la ripresa
        if veloce, let d = lente {
            scheda.campo = Double(d.activeFormat.videoFieldOfView)
            // dal sistema del telefono (x a destra, y in alto, z verso chi guarda) a quello del sensore posteriore (colonne, righe, davanti)
            if let g = moto.deviceMotion?.gravity { scheda.gravita = [-g.y, -g.x, -g.z] }
        }
        blocca(true); tieni = true; inizio = Date()
        uscita.startRecording(to: URL.temporaryDirectory.appending(path: "\(UUID().uuidString).mov"), recordingDelegate: self)
    }
    func ferma() { uscita.stopRecording() }
    func butta() { tieni = false; if inizio != nil { uscita.stopRecording() } }
    func spegni() {
        if inizio != nil { butta() }; moto.stopDeviceMotionUpdates(); UIApplication.shared.isIdleTimerDisabled = acceso
        coda.async { [self] in sessione.stopRunning() }
    }

    nonisolated func fileOutput(_ o: AVCaptureFileOutput, didFinishRecordingTo u: URL, from c: [AVCaptureConnection], error: Error?) {
        // arrivare al minuto è un «errore» per iOS, ma il file è buono
        let buono = error == nil || ((error as NSError?)?.userInfo[AVErrorRecordingSuccessfullyFinishedKey] as? Bool ?? false)
        Task { @MainActor in
            inizio = nil; blocca(false); sguardo.connection(with: .video)?.isEnabled = true;
            if buono && tieni { fatto = Fatto(url: u, scheda: scheda) } else { try? FileManager.default.removeItem(at: u) }
        }
    }
}
