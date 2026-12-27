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
            if e["FILMATI"] == "si" { await filmati("back_squat") }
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
        /// Due ripetizioni di un disco di 45 centimetri visto di lato: sale di 50 centimetri in 0,8 e in 1,1 secondi. Il simulatore non ha la
        /// fotocamera, ma l'analisi è quella vera e il risultato si conosce: circa 0,63 e 0,46 m/s.
        private static func filmati(_ esercizio: String) async {
            let u = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).mov"), due = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).mov")
            let l = 720, h = 1280; guard let w = try? AVAssetWriter(outputURL: u, fileType: .mov) else { return }
            let i = AVAssetWriterInput(
                mediaType: .video,
                outputSettings: [
                    AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: l, AVVideoHeightKey: h,
                    AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 8_000_000]
                ])
            let a = AVAssetWriterInputPixelBufferAdaptor(
                assetWriterInput: i, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB])
            w.add(i); w.startWriting(); w.startSession(atSourceTime: .zero); let salite = [0.8, 1.1], durata = 1 + salite.reduce(0) { $0 + $1 + 2.2 }
            for n in 0..<Int(durata * 60) {
                while !i.isReadyForMoreMediaData { try? await Task.sleep(for: .milliseconds(3)) }
                var b: CVPixelBuffer?; CVPixelBufferCreate(nil, l, h, kCVPixelFormatType_32ARGB, nil, &b); guard let b else { return }
                CVPixelBufferLockBaseAddress(b, [])
                if let c = CGContext(
                    data: CVPixelBufferGetBaseAddress(b), width: l, height: h, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b),
                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)
                {
                    palestra(c, sceso: sceso(Double(n) / 60, salite))
                }
                CVPixelBufferUnlockBaseAddress(b, []); a.append(b, withPresentationTime: CMTime(value: Int64(n), timescale: 60))
            }
            i.markAsFinished(); await w.finishWriting(); try? FileManager.default.copyItem(at: u, to: due)
            // il telefono sarebbe a 3 metri, dritto: 120 pixel di raggio sono 22,5 centimetri
            var s = SchedaRipresa(); s.campo = 2 * atan(360.0 / 1600) * 180 / .pi; s.gravita = [0, 1, 0]
            for (f, giorni) in [(u, 40.0), (due, 2.0)] {
                if let x = try? Luoghi.filmati.aggiungi(esercizio, da: f, quando: Date().addingTimeInterval(-86_400 * giorni)) {
                    try? Luoghi.filmati.scrivi(s, x)
                }
            }
        }
        /// Quanto è sceso il bilanciere, in metri: in piedi un secondo, poi giù in 1,2, fermo 0,2, su nel tempo indicato, fermo 0,8.
        private static func sceso(_ t: Double, _ salite: [Double]) -> Double {
            func morbido(_ x: Double) -> Double { let q = max(0, min(1, x)); return q * q * q * (10 - 15 * q + 6 * q * q) }
            var da = 1.0
            for s in salite {
                if t < da + 1.4 + s { return 0.5 * (morbido((t - da) / 1.2) - morbido((t - da - 1.4) / s)) }; da += 2.2 + s
            }
            return 0
        }
        private static func palestra(_ c: CGContext, sceso: Double) {
            func tondo(_ x: Double, _ y: Double, _ r: Double, _ grigio: Double) {
                c.setFillColor(gray: grigio, alpha: 1); c.fillEllipse(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
            }
            c.setFillColor(gray: 0.55, alpha: 1); c.fill(CGRect(x: 0, y: 0, width: 720, height: 1280)); c.setFillColor(gray: 0.32, alpha: 1)
            c.fill(CGRect(x: 0, y: 0, width: 720, height: 210))
            for k in 0..<9 {
                c.setFillColor(gray: 0.45 + 0.04 * Double(k % 4), alpha: 1);
                c.fill(CGRect(x: 80 * k, y: 330 + 97 * (k % 5), width: 62, height: 180 + 40 * (k % 3)))
            }
            tondo(630, 290, 70, 0.2); tondo(630, 290, 16, 0.6)
            let y = 900 - sceso * 120 / 0.225; tondo(360, y, 120, 0.12); tondo(360, y, 112, 0.2); tondo(360, y, 76, 0.5); tondo(360, y, 72, 0.22);
            tondo(360, y, 38, 0.34)
            c.setFillColor(gray: 0.85, alpha: 1)
            for k in 0..<7 where k != 3 {
                let g = Double(k) * 0.82; c.saveGState(); c.translateBy(x: 360, y: y); c.rotate(by: g);
                c.fill(CGRect(x: 80, y: -12, width: 26, height: 24 + 3 * k)); c.restoreGState()
            }
            tondo(360, y, 15, 0.78); tondo(360, y, 7, 0.4)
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
