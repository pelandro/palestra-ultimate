import AVFoundation
import CoreMotion
import Nucleo
import SwiftUI

/// La fotocamera: tempo per mettersi in posizione, poi al massimo un minuto di ripresa. In «Velocità» usa tutto ciò che serve a misurare
/// (240 fotogrammi al secondo, posa breve, niente stabilizzazione); in «Solo video» un file leggero da riguardare.
struct Fotocamera: View {
    let misurabile: Bool
    let finita: (URL, SchedaRipresa, Bool) -> Void
    @StateObject private var c = Camera()
    @State private var attesa = 5
    @State private var conto: Int?
    @AppStorage("ripresa-velocita") private var velocita = true
    @Environment(\.dismiss) private var chiudi
    @Environment(\.scenePhase) private var fase
    private var veloce: Bool { misurabile && velocita }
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
            VStack(spacing: 10) {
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
                if veloce, c.inizio == nil, c.pronta { consigli }
            }
            .padding(.horizontal, Misura.bordo).foregroundStyle(.white).environment(\.colorScheme, .dark)
        }
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 14) {
                if !attivo {
                    if misurabile {
                        Picker("Che cosa riprendi", selection: $velocita) {
                            Text("Velocità").tag(true); Text("Solo video").tag(false)
                        }.pickerStyle(.segmented)
                            .frame(maxWidth: 300)
                    }
                    Picker("Quando parte", selection: $attesa) {
                        Text("Subito").tag(0); Text("Tra 5 s").tag(5); Text("Tra 10 s").tag(10)
                    }.pickerStyle(.segmented).frame(maxWidth: 300)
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
            .padding(.bottom, 12).environment(\.colorScheme, .dark)
        }
        .task { await c.accendi(veloce: veloce) }
        .task(id: veloce) {
            while !Task.isCancelled {  // luce e inclinazione si guardano ogni mezzo secondo, solo prima di partire
                try? await Task.sleep(for: .milliseconds(500)); if c.inizio == nil { c.guarda() }
            }
        }
        .task(id: conto) {
            guard let n = conto else { return }
            if n == 0 { conto = nil; c.parti(); return }
            Tatto.fai(nil); try? await Task.sleep(for: .seconds(1)); if !Task.isCancelled, conto == n { conto = n - 1 }
        }
        .onChange(of: veloce) { c.cambia(veloce: veloce) }
        .onChange(of: c.fatto) { if let f = c.fatto { finita(f.url, f.scheda, veloce); chiudi() } }
        .onChange(of: fase) { if fase != .active { conto = nil; if c.inizio != nil { c.ferma() } } }
        .onDisappear { c.spegni() }
        .statusBarHidden()
    }
    private var consigli: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Di lato al bilanciere, a circa 3 metri e all'altezza del movimento. Il disco deve restare sempre intero nell'immagine.")
            HStack(spacing: 6) {
                Image(systemName: c.storto ? "exclamationmark.triangle.fill" : "checkmark.circle.fill").foregroundStyle(c.storto ? Color.orange : .green)
                Text(c.storto ? "Il telefono guarda troppo in su o in giù" : "Telefono dritto")
            }.accessibilityElement(children: .combine)
            if c.buio {
                HStack(spacing: 6) {
                    Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Color.orange); Text("C'è poca luce: se puoi, accendine altra")
                }.accessibilityElement(children: .combine)
            }
        }
        .font(.subheadline).padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: Misura.interno, style: .continuous))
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
    struct Fatto: Equatable { let url: URL; let scheda: SchedaRipresa }
    nonisolated(unsafe) let sessione = AVCaptureSession()
    private nonisolated(unsafe) let uscita = AVCaptureMovieFileOutput()
    private let coda = DispatchQueue(label: "ripresa")
    private let moto = CMMotionManager()
    private var giro: AVCaptureDevice.RotationCoordinator?
    private var lente: AVCaptureDevice?
    private var davanti = false, veloce = false
    private var tieni = true
    private var acceso = false  // lo schermo sempre acceso della seduta, da lasciare com'era
    private var scheda = SchedaRipresa()
    @Published var pronta = false
    @Published var inizio: Date?
    @Published var fatto: Fatto?
    @Published var fotogrammi = 30
    @Published var storto = false
    @Published var buio = false

    func accendi(veloce: Bool) async {
        self.veloce = veloce; sessione.automaticallyConfiguresApplicationAudioSession = false
        sessione.beginConfiguration(); if sessione.canAddOutput(uscita) { sessione.addOutput(uscita) }
        uscita.maxRecordedDuration = CMTime(seconds: 60, preferredTimescale: 1); uscita.minFreeDiskSpaceLimit = 600_000_000
        monta(); sessione.commitConfiguration()
        acceso = UIApplication.shared.isIdleTimerDisabled; UIApplication.shared.isIdleTimerDisabled = true
        if moto.isDeviceMotionAvailable { moto.deviceMotionUpdateInterval = 0.1; moto.startDeviceMotionUpdates() }
        await withCheckedContinuation { r in
            coda.async { [self] in
                sessione.startRunning(); r.resume()
            }
        }
        pronta = sessione.isRunning
    }
    func cambia(veloce v: Bool) { guard inizio == nil, v != veloce else { return }; veloce = v; if v { davanti = false }; rimonta() }
    func gira() { davanti.toggle(); rimonta() }
    private func rimonta() { sessione.beginConfiguration(); monta(); sessione.commitConfiguration() }

    private func monta(tetto: Double = 240) {
        sessione.inputs.forEach(sessione.removeInput); buio = false
        // la grandangolare è una lente sola: con quelle combinate iOS potrebbe cambiarla a metà ripresa
        guard let d = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: davanti ? .front : .back) ?? .default(for: .video),
            let i = try? AVCaptureDeviceInput(device: d), sessione.canAddInput(i)
        else { return }
        sessione.sessionPreset = .hd1280x720; sessione.addInput(i); lente = d; giro = AVCaptureDevice.RotationCoordinator(device: d, previewLayer: nil)
        fotogrammi = 30; if veloce { prepara(d, tetto) }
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
    func guarda() {
        guard veloce, pronta, let d = lente else { return }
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

    func parti() {
        guard pronta, inizio == nil, let c = uscita.connection(with: .video) else { return }
        // il verso giusto anche con il telefono appoggiato di lato
        if let g = giro?.videoRotationAngleForHorizonLevelCapture, c.isVideoRotationAngleSupported(g) { c.videoRotationAngle = g }
        scheda = SchedaRipresa()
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
            inizio = nil; blocca(false); if buono && tieni { fatto = Fatto(url: u, scheda: scheda) } else { try? FileManager.default.removeItem(at: u) }
        }
    }
}
