import SwiftUI
import Capacitor

/// La finestra dell'app web, con in più il plugin «Nativo» (feedback tattile e barra delle schede, `Nativo.swift`).
final class PontePalestra: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativoPlugin())
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        PontePalestra()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
