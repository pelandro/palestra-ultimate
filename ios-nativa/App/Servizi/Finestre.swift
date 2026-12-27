import LocalAuthentication
import Nucleo
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Le finestre di sistema che SwiftUI non sa aprire dal punto giusto: conferme, foglio di condivisione, scelta di un file.
@MainActor enum Finestre {
    static var inCima: UIViewController? {
        let scena =
            UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
            ?? UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        var v = scena?.keyWindow?.rootViewController
        while let s = v?.presentedViewController, !s.isBeingDismissed { v = s }
        return v
    }
    /// Aspetta che un foglio in chiusura abbia finito, poi mostra.
    private static func mostra(_ c: UIViewController) {
        Task {
            for _ in 0..<40 {
                if let v = inCima, v.presentedViewController == nil, v.transitionCoordinator == nil, !v.isBeingPresented {
                    c.popoverPresentationController.map {
                        $0.sourceView = v.view; $0.sourceRect = CGRect(x: v.view.bounds.midX, y: v.view.bounds.maxY - 80, width: 1, height: 1)
                    }
                    v.present(c, animated: true); return
                }
                try? await Task.sleep(for: .milliseconds(60))
            }
            inCima?.present(c, animated: true)
        }
    }

    static func domanda(_ m: Json, _ fn: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: m["titolo"].testo, message: m["testo"].testo, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: m["annulla"].testo ?? "Annulla", style: .cancel) { _ in fn(false) })
        let ok = UIAlertAction(title: m["ok"].testo ?? "Ok", style: m["pericolo"].acceso ? .destructive : .default) { _ in fn(true) }
        a.addAction(ok); if !m["pericolo"].acceso { a.preferredAction = ok }
        mostra(a)
    }

    static func conferma(titolo: String, testo: String, ok: String) async -> Bool {
        await withCheckedContinuation { c in domanda(["titolo": .testo(titolo), "testo": .testo(testo), "ok": .testo(ok)]) { c.resume(returning: $0) } }
    }
    /// Una schermata nativa a sé: finisce quando si chiude.
    static func mostra<V: View>(_ vista: V) async {
        await withCheckedContinuation { c in mostra(Ospite(rootView: AnyView(vista)) { c.resume() }) }
    }
    private final class Ospite: UIHostingController<AnyView> {
        private var fine: (() -> Void)?
        init(rootView: AnyView, fine: @escaping () -> Void) { self.fine = fine; super.init(rootView: rootView) }
        @available(*, unavailable) required init?(coder: NSCoder) { nil }
        override func viewDidDisappear(_ a: Bool) { super.viewDidDisappear(a); if isBeingDismissed || presentingViewController == nil { fine?(); fine = nil } }
    }
    /// Face ID, Touch ID o codice del telefono. Senza un codice impostato non c'è nulla da chiedere.
    static func sbloccato(_ perche: String) async -> Bool {
        let c = LAContext(); var e: NSError?
        guard c.canEvaluatePolicy(.deviceOwnerAuthentication, error: &e) else { return true }
        return (try? await c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: perche)) ?? false
    }

    /// Vero se l'utente ha davvero condiviso o salvato, falso se ha annullato.
    static func condividi(_ cose: [Any]) async -> Bool {
        await withCheckedContinuation { c in
            let v = UIActivityViewController(activityItems: cose, applicationActivities: nil)
            v.completionWithItemsHandler = { _, fatto, _, _ in c.resume(returning: fatto) }
            mostra(v)
        }
    }
    static func condividi(nome: String, testo: String) async -> Bool {
        let cartella = URL.temporaryDirectory.appending(path: UUID().uuidString); let url = cartella.appending(path: (nome as NSString).lastPathComponent)
        defer { try? FileManager.default.removeItem(at: cartella) }  // il file di passaggio non resta sul telefono
        do {
            try FileManager.default.createDirectory(at: cartella, withIntermediateDirectories: true)
            try testo.write(to: url, atomically: true, encoding: .utf8)
        } catch { return false }
        return await condividi([url])
    }

    static func scegliFile() async -> String? {
        await withCheckedContinuation { c in
            let v = UIDocumentPickerViewController(forOpeningContentTypes: [.json, .plainText], asCopy: true)
            let d = Delegato { url in
                Delegato.vivo = nil
                guard let url, let n = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize, n < 60_000_000 else { return c.resume(returning: nil) }
                c.resume(returning: try? String(contentsOf: url, encoding: .utf8)); try? FileManager.default.removeItem(at: url)
            }
            Delegato.vivo = d; v.delegate = d; mostra(v)
        }
    }
    static func scegliCartella() async -> URL? {
        await withCheckedContinuation { c in
            let v = UIDocumentPickerViewController(forOpeningContentTypes: [.folder])
            let d = Delegato { url in
                Delegato.vivo = nil; c.resume(returning: url)
            }
            Delegato.vivo = d; v.delegate = d; mostra(v)
        }
    }
    private final class Delegato: NSObject, UIDocumentPickerDelegate {
        static var vivo: Delegato?
        let fn: (URL?) -> Void
        init(_ fn: @escaping (URL?) -> Void) { self.fn = fn }
        func documentPicker(_ c: UIDocumentPickerViewController, didPickDocumentsAt u: [URL]) { fn(u.first) }
        func documentPickerWasCancelled(_ c: UIDocumentPickerViewController) { fn(nil) }
    }
}

@MainActor enum Tatto {
    static func fai(_ g: String?) {
        switch g {
        case "record": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "recupero": UINotificationFeedbackGenerator().notificationOccurred(.warning)
        default: UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        }
    }
}
