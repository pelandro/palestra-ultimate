import SwiftUI
import Combine
import Capacitor

/// La finestra dell'app web, con in più il plugin «Nativo» (feedback tattile e barra delle schede, `Nativo.swift` e `BarraNativa.swift`).
final class PontePalestra: CAPBridgeViewController {
    private let barra = BarraNativa()
    private var ascolto: AnyCancellable?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativoPlugin())
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        barra.installa(in: self)
        // il modello cambia prima di aggiornarsi: si legge un attimo dopo
        ascolto = BarraModello.shared.objectWillChange
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in DispatchQueue.main.async { self?.barra.aggiorna() } }
        barra.aggiorna()
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        PontePalestra()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
