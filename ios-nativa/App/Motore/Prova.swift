#if DEBUG
    import AVFoundation
    import Foundation
    import Nucleo
    import os
    import UIKit

    /// Solo nelle build di prova: le prove di interfaccia aprono l'app con dati inventati (motore/prove/dati.mjs), mai con quelli dell'utente.
    @MainActor enum Prova {
        static func prepara(_ a: Archivio) async throws {
            let e = ProcessInfo.processInfo.environment
            guard let modo = e["PROVA"] else { return }
            sentinella()
            if e["ANIMAZIONI"] == "no" { UIView.setAnimationsEnabled(false) }
            if modo == "resta" { return }
            try a.sostituisci(record: "[]"); try a.annota(Migrazione.nota, "prova"); Luoghi.pulisci()
            if e["FILMATI"] == "si" { for g in [40, 2] { await filmato("pull_up", giorniFa: g) } }
            guard modo != "vuoto", let f = e["DATI"], let testo = try? String(contentsOfFile: f, encoding: .utf8) else { return }
            let dati = try Json(leggi: testo)
            let record = Json.lista(dati.oggetto.flatMap { s, v in v.lista.map { ["store": .testo(s), "id": $0["id"], "json": .testo($0.scritto)] } }).scritto
            if modo == "vecchia" {
                guard await VecchiaApp().simula(record: record) else { throw ErroreArchivio("prova: l'archivio finto non si è creato") }
                try a.annota(Migrazione.nota, nil)
            } else {
                try a.sostituisci(record: record)
            }
        }
    }
    extension Prova {
        /// Due secondi di un quadrato che sale e scende: il simulatore non ha la fotocamera, ma il confronto si deve vedere.
        private static func filmato(_ esercizio: String, giorniFa: Int) async {
            let u = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).mov"); let lato = CGSize(width: 360, height: 640)
            guard let w = try? AVAssetWriter(outputURL: u, fileType: .mov) else { return }
            let i = AVAssetWriterInput(
                mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: lato.width, AVVideoHeightKey: lato.height])
            let a = AVAssetWriterInputPixelBufferAdaptor(
                assetWriterInput: i, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB])
            w.add(i); w.startWriting(); w.startSession(atSourceTime: .zero)
            for n in 0..<60 {
                while !i.isReadyForMoreMediaData { try? await Task.sleep(for: .milliseconds(5)) }
                var b: CVPixelBuffer?; CVPixelBufferCreate(nil, Int(lato.width), Int(lato.height), kCVPixelFormatType_32ARGB, nil, &b)
                guard let b else { return }
                CVPixelBufferLockBaseAddress(b, [])
                if let c = CGContext(
                    data: CVPixelBufferGetBaseAddress(b), width: Int(lato.width), height: Int(lato.height), bitsPerComponent: 8,
                    bytesPerRow: CVPixelBufferGetBytesPerRow(b),
                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)
                {
                    c.setFillColor(UIColor.darkGray.cgColor); c.fill(CGRect(origin: .zero, size: lato))
                    c.setFillColor(UIColor.systemTeal.cgColor); c.fill(CGRect(x: 110, y: 60 + 380 * abs(sin(Double(n) / 60 * .pi)), width: 140, height: 140))
                }
                CVPixelBufferUnlockBaseAddress(b, [])
                a.append(b, withPresentationTime: CMTime(value: Int64(n), timescale: 30))
            }
            i.markAsFinished(); await w.finishWriting()
            _ = try? Luoghi.filmati.aggiungi(esercizio, da: u, quando: Date().addingTimeInterval(-86_400 * Double(giorniFa)))
        }
        private static var accesa = false
        /// Scrive nel registro quando l'interfaccia resta ferma più di un secondo: lo legge Prove/simulatore.sh.
        static func sentinella() {
            guard !accesa else { return }; accesa = true
            Thread.detachNewThread {
                let r = Logger(subsystem: "it.palestraultimate.app", category: "sentinella")
                while true {
                    let s = DispatchSemaphore(value: 0); let da = Date(); DispatchQueue.main.async { s.signal() }
                    if s.wait(timeout: .now() + 1) == .timedOut {
                        r.notice("interfaccia ferma"); s.wait()
                        r.notice("interfaccia ripartita dopo \(Date().timeIntervalSince(da), format: .fixed(precision: 1), privacy: .public) s")
                    }
                    Thread.sleep(forTimeInterval: 0.25)
                }
            }
        }
    }
    extension Luoghi {
        static func pulisci() {
            let c = Copie(documenti: .documentsDirectory, interna: interna); c.togliRipristino(); _ = c.salvaEmergenza("");
            try? FileManager.default.removeItem(at: filmati.radice)
        }
    }
#endif
