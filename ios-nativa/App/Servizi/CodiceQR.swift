import AVFoundation
import CoreImage.CIFilterBuiltins
import SwiftUI
import UIKit

/// Il codice da mostrare: disegnato sul telefono (CoreImage), mai salvato.
struct MostraQR: View {
    let testo: String
    @Environment(\.dismiss) private var chiudi
    @Environment(\.scenePhase) private var fase
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    if let i = Self.immagine(testo) {
                        Image(uiImage: i).interpolation(.none).resizable().scaledToFit().padding(20).background(
                            .white, in: RoundedRectangle(cornerRadius: 24, style: .continuous)
                        ).frame(maxWidth: 320).privacySensitive()
                            .opacity(fase == .active ? 1 : 0).accessibilityLabel("Codice QR del collegamento Garmin")
                    } else {
                        Text("Non riesco a disegnare il codice.")
                    }
                    Text("Sul telefono nuovo apri Profilo, Collegamento Garmin, e tocca «Leggi il codice da un altro telefono».").font(.body)
                        .multilineTextAlignment(.center)
                    Text("Contiene la password del tuo Worker: non fotografarlo e non condividerlo.").font(.footnote).foregroundStyle(Color.testo2)
                        .multilineTextAlignment(.center)
                }
                .padding(24).frame(maxWidth: .infinity)
            }
            .background(Color.fondo).navigationTitle("Codice").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fine") { chiudi() } } }
        }
    }
    static func immagine(_ t: String) -> UIImage? {
        let f = CIFilter.qrCodeGenerator(); f.message = Data(t.utf8); f.correctionLevel = "M"
        guard let o = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 10, y: 10)), let c = CIContext().createCGImage(o, from: o.extent) else {
            return nil
        }
        return UIImage(cgImage: c)
    }
}

/// La fotocamera che legge un solo codice QR e si chiude. Nessuna immagine viene salvata.
@MainActor enum LeggiQR {
    enum Esito { case testo(String), negata, assente, chiusa }
    static func leggi() async -> Esito {
        guard let camera = AVCaptureDevice.default(for: .video) else { return .assente }
        guard await AVCaptureDevice.requestAccess(for: .video) else { return .negata }
        guard let ingresso = try? AVCaptureDeviceInput(device: camera) else { return .assente }
        let s = AVCaptureSession(); let uscita = AVCaptureMetadataOutput()
        guard s.canAddInput(ingresso), s.canAddOutput(uscita) else { return .assente }
        s.addInput(ingresso); s.addOutput(uscita)
        guard uscita.availableMetadataObjectTypes.contains(.qr) else { return .assente }
        uscita.metadataObjectTypes = [.qr]
        let letto = Letto(); uscita.setMetadataObjectsDelegate(letto, queue: .main)
        await Finestre.mostra(Mirino(sessione: s, letto: letto))
        let coda = Sessione(s); Task.detached { coda.s.stopRunning() }
        return letto.testo.map(Esito.testo) ?? .chiusa
    }
    fileprivate struct Sessione: @unchecked Sendable { let s: AVCaptureSession; init(_ s: AVCaptureSession) { self.s = s } }

    final class Letto: NSObject, ObservableObject, AVCaptureMetadataOutputObjectsDelegate {
        @Published var testo: String?
        func metadataOutput(_ o: AVCaptureMetadataOutput, didOutput m: [AVMetadataObject], from c: AVCaptureConnection) {
            if testo == nil, let t = (m.first as? AVMetadataMachineReadableCodeObject)?.stringValue {
                testo = t; UINotificationFeedbackGenerator().notificationOccurred(.success)
            }
        }
    }

    private struct Mirino: View {
        let sessione: AVCaptureSession
        @ObservedObject var letto: Letto
        @Environment(\.dismiss) private var chiudi
        var body: some View {
            NavigationStack {
                Anteprima(sessione: sessione).ignoresSafeArea(edges: .bottom)
                    .overlay {
                        RoundedRectangle(cornerRadius: 28, style: .continuous).strokeBorder(.white.opacity(0.9), lineWidth: 3).frame(width: 240, height: 240)
                            .accessibilityHidden(true)
                    }
                    .overlay(alignment: .bottom) {
                        Text("Inquadra il codice sull'altro telefono").font(.body.weight(.semibold)).padding(.horizontal, 16).padding(.vertical, 10).background(
                            .regularMaterial, in: Capsule()
                        ).padding(.bottom, 40)
                    }
                    .navigationTitle("Leggi il codice").navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Annulla") { chiudi() } } }
            }
            .task {
                let c = Sessione(sessione); await Task.detached { c.s.startRunning() }.value
            }
            .onChange(of: letto.testo) { chiudi() }
        }
    }
    private struct Anteprima: UIViewRepresentable {
        let sessione: AVCaptureSession
        final class Vista: UIView { override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self } }
        func makeUIView(context: Context) -> Vista {
            let v = Vista(); v.backgroundColor = .black
            if let l = v.layer as? AVCaptureVideoPreviewLayer { l.session = sessione; l.videoGravity = .resizeAspectFill }; return v
        }
        func updateUIView(_ v: Vista, context: Context) {}
    }
}
