import SwiftUI
import Combine
import Capacitor

/// La finestra dell'app web, con in più il plugin «Nativo» (feedback tattile e barra delle schede, `Nativo.swift`).
/// La barra è una piccola vista nativa messa sopra la pagina, grande quanto la capsula: fuori da lì i tocchi arrivano solo alla pagina.
final class PontePalestra: CAPBridgeViewController {
    private var barra: UIHostingController<BarraSchede>?
    private var altezza: NSLayoutConstraint?
    private var tetto: NSLayoutConstraint?
    private var ascolto: AnyCancellable?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativoPlugin())
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        installaBarra()
    }

    private func installaBarra() {
        let host = UIHostingController(rootView: BarraSchede())
        host.view.backgroundColor = .clear
        host.view.translatesAutoresizingMaskIntoConstraints = false
        host.view.isHidden = true
        if #available(iOS 16.4, *) { host.safeAreaRegions = [] }
        addChild(host)
        view.addSubview(host.view)
        host.didMove(toParent: self)

        let guida = view.safeAreaLayoutGuide
        let larga = host.view.widthAnchor.constraint(equalTo: guida.widthAnchor, constant: -30)
        larga.priority = .defaultHigh
        let alt = host.view.heightAnchor.constraint(equalToConstant: 64)
        let max = host.view.widthAnchor.constraint(lessThanOrEqualToConstant: 440)
        NSLayoutConstraint.activate([
            host.view.centerXAnchor.constraint(equalTo: guida.centerXAnchor),
            host.view.bottomAnchor.constraint(equalTo: guida.bottomAnchor, constant: -8),
            larga, alt, max,
        ])
        barra = host
        altezza = alt
        tetto = max
        // il modello cambia prima di aggiornarsi: si legge un attimo dopo
        ascolto = BarraModello.shared.objectWillChange
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in DispatchQueue.main.async { self?.aggiorna() } }
        aggiorna()
    }

    private func aggiorna() {
        guard let host = barra else { return }
        let m = BarraModello.shared
        let mostra = m.visibile && !m.schede.isEmpty
        host.overrideUserInterfaceStyle = m.tema == "scuro" ? .dark : (m.tema == "chiaro" ? .light : .unspecified)
        altezza?.constant = m.ridotta ? 50 : 64
        tetto?.constant = m.ridotta ? 280 : 440
        if mostra == !host.view.isHidden {
            UIView.animate(withDuration: 0.3, delay: 0, usingSpringWithDamping: 0.85, initialSpringVelocity: 0, options: [.allowUserInteraction]) {
                self.view.layoutIfNeeded()
            }
            return
        }
        if mostra {
            host.view.alpha = 0
            host.view.isHidden = false
            UIView.animate(withDuration: 0.25) { host.view.alpha = 1 }
        } else {
            UIView.animate(withDuration: 0.2, animations: { host.view.alpha = 0 }) { _ in
                if !(BarraModello.shared.visibile) { host.view.isHidden = true }
            }
        }
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        PontePalestra()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
