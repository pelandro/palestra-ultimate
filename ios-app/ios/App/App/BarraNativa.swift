import UIKit
import Capacitor

// Barra delle schede nativa: il vero `UITabBarController` di iOS. Da iOS 26 è la capsula di vetro liquido di sistema, con la lente che
// segue il dito («premi e trascina»), le animazioni, il feedback tattile e VoiceOver del sistema; prima è la barra standard.
// Il contenuto delle schede non esiste: le cinque «pagine» sono viste vuote e trasparenti, la pagina web resta sotto. La barra dice solo
// quale scheda è stata scelta (`window.__schedaNativa`) e la pagina, che decide tutto il resto (`ui/barraNativa.js`), la tiene aggiornata.

/// Contenitore a tutto schermo che lascia passare ogni tocco alla pagina, tranne quelli sulla barra.
final class PassaTocchi: UIView {
    weak var barra: UITabBar?

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard let barra = barra, !isHidden, alpha > 0.01 else { return nil }
        guard let toccata = super.hitTest(point, with: event) else { return nil }
        return (toccata === barra || toccata.isDescendant(of: barra)) ? toccata : nil
    }
}

final class BarraNativa: NSObject, UITabBarControllerDelegate {
    private let controller = UITabBarController()
    private let contenitore = PassaTocchi()
    private var ids: [String] = []

    func installa(in padre: UIViewController) {
        controller.delegate = self
        controller.view.backgroundColor = .clear
        controller.view.isOpaque = false
        controller.view.translatesAutoresizingMaskIntoConstraints = false
        contenitore.backgroundColor = .clear
        contenitore.translatesAutoresizingMaskIntoConstraints = false
        contenitore.isHidden = true
        contenitore.barra = controller.tabBar
        // la scheda attiva ha il colore dell'app (lo stesso di --accent-text in app.css): senza, iOS userebbe il blu di sistema
        controller.tabBar.tintColor = UIColor { t in
            t.userInterfaceStyle == .light
                ? UIColor(red: 59 / 255, green: 110 / 255, blue: 0, alpha: 1)
                : UIColor(red: 199 / 255, green: 243 / 255, blue: 60 / 255, alpha: 1)
        }

        padre.addChild(controller)
        contenitore.addSubview(controller.view)
        padre.view.addSubview(contenitore)
        controller.didMove(toParent: padre)
        NSLayoutConstraint.activate([
            contenitore.leadingAnchor.constraint(equalTo: padre.view.leadingAnchor),
            contenitore.trailingAnchor.constraint(equalTo: padre.view.trailingAnchor),
            contenitore.topAnchor.constraint(equalTo: padre.view.topAnchor),
            contenitore.bottomAnchor.constraint(equalTo: padre.view.bottomAnchor),
            controller.view.leadingAnchor.constraint(equalTo: contenitore.leadingAnchor),
            controller.view.trailingAnchor.constraint(equalTo: contenitore.trailingAnchor),
            controller.view.topAnchor.constraint(equalTo: contenitore.topAnchor),
            controller.view.bottomAnchor.constraint(equalTo: contenitore.bottomAnchor),
        ])
    }

    /// Allinea la barra a ciò che ha deciso la pagina (schede, scheda attiva, visibilità, tema).
    func aggiorna() {
        let m = BarraModello.shared
        controller.overrideUserInterfaceStyle = m.tema == "scuro" ? .dark : (m.tema == "chiaro" ? .light : .unspecified)

        let nuovi = m.schede.map { $0.id }
        if nuovi != ids {
            ids = nuovi
            controller.viewControllers = m.schede.map { s in
                let vc = UIViewController()
                vc.view.backgroundColor = .clear
                vc.view.isOpaque = false
                vc.view.isUserInteractionEnabled = false
                let voce = UITabBarItem(title: s.titolo, image: UIImage(systemName: s.simbolo), tag: 0)
                voce.accessibilityLabel = s.titolo
                vc.tabBarItem = voce
                return vc
            }
        }
        // solo icone quando la pagina scorre (come le barre di sistema): il nome resta per VoiceOver
        for (i, vc) in (controller.viewControllers ?? []).enumerated() where m.schede.indices.contains(i) {
            vc.tabBarItem.title = m.ridotta ? nil : m.schede[i].titolo
        }
        if let i = ids.firstIndex(of: m.attiva), controller.selectedIndex != i {
            controller.selectedIndex = i
        }

        let mostra = m.visibile && !ids.isEmpty
        if mostra == !contenitore.isHidden { return }
        if mostra {
            contenitore.alpha = 0
            contenitore.isHidden = false
            UIView.animate(withDuration: 0.25) { self.contenitore.alpha = 1 }
        } else {
            UIView.animate(withDuration: 0.2, animations: { self.contenitore.alpha = 0 }) { _ in
                if !BarraModello.shared.visibile { self.contenitore.isHidden = true }
            }
        }
    }

    // MARK: UITabBarControllerDelegate

    func tabBarController(_ tabBarController: UITabBarController, shouldSelect viewController: UIViewController) -> Bool {
        if let i = tabBarController.viewControllers?.firstIndex(of: viewController), ids.indices.contains(i) {
            BarraModello.shared.scegli(ids[i])
        }
        return true
    }
}
