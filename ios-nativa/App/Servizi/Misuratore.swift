import AVFoundation
import Nucleo
import UIKit

/// Dal filmato ai numeri: ogni fotogramma con il suo orario vero passa al nucleo, che segue il disco. Tutto sul telefono e solo quando lo
/// chiede l'utente: nessun fotogramma si salva né esce da qui.
enum Misuratore {
    enum Guasto: Error { case illeggibile, interrotto }
    struct Ripresa: @unchecked Sendable {
        let asset: AVURLAsset, traccia: AVAssetTrack
        /// Pixel del sensore, e come si guarda il filmato: dritto e con l'origine in alto a sinistra.
        let larghezza: Int, altezza: Int
        let originale: CGAffineTransform, dritto: CGAffineTransform
        let vista: CGSize
        let durata: Double, fps: Double
    }

    static func apri(_ u: URL) async throws -> Ripresa {
        let a = AVURLAsset(url: u, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
        guard let t = try await a.loadTracks(withMediaType: .video).first else { throw Guasto.illeggibile }
        let (m, f, n) = try await t.load(.naturalSize, .preferredTransform, .nominalFrameRate); let d = try await a.load(.duration).seconds
        let r = CGRect(origin: .zero, size: m).applying(f); guard r.width > 60, r.height > 60, d.isFinite, d > 0.3 else { throw Guasto.illeggibile }
        return Ripresa(
            asset: a, traccia: t, larghezza: Int(m.width), altezza: Int(m.height), originale: f,
            dritto: f.concatenating(CGAffineTransform(translationX: -r.minX, y: -r.minY)), vista: r.size, durata: d, fps: Double(n))
    }

    /// Il fotogramma da mostrare e alcuni altri, piccoli: servono a capire che cosa si muove e quindi a proporre il disco.
    static func scene(_ r: Ripresa, dal: Double) async throws -> (mostrata: CGImage, piccole: [QuadroPiccolo]) {
        let g = AVAssetImageGenerator(asset: r.asset); g.appliesPreferredTrackTransform = true; g.maximumSize = CGSize(width: 1400, height: 1400)
        g.requestedTimeToleranceBefore = .zero; g.requestedTimeToleranceAfter = CMTime(value: 1, timescale: 30)
        let prima = try await g.image(at: CMTime(seconds: dal, preferredTimescale: 600)).image; var p = [piccola(prima, r.vista)].compactMap { $0 }
        g.requestedTimeToleranceBefore = CMTime(value: 1, timescale: 2); g.requestedTimeToleranceAfter = CMTime(value: 1, timescale: 2)
        for i in 1..<7 {
            let t = dal + (r.durata - dal) * Double(i) / 7
            if let i = try? await g.image(at: CMTime(seconds: t, preferredTimescale: 600)).image, let q = piccola(i, r.vista) { p.append(q) }
        }
        return (prima, p)
    }
    private static func piccola(_ i: CGImage, _ vista: CGSize) -> QuadroPiccolo? {
        let k = max(1, max(vista.width, vista.height) / 480); let l = Int(vista.width / k), h = Int(vista.height / k);
        var b = [UInt8](repeating: 0, count: l * h)
        let ok = b.withUnsafeMutableBytes { m -> Bool in
            guard
                let c = CGContext(
                    data: m.baseAddress, width: l, height: h, bitsPerComponent: 8, bytesPerRow: l, space: CGColorSpaceCreateDeviceGray(),
                    bitmapInfo: CGImageAlphaInfo.none.rawValue)
            else { return false }
            c.interpolationQuality = .high; c.draw(i, in: CGRect(x: 0, y: 0, width: l, height: h)); return true
        }
        return ok ? QuadroPiccolo(larghezza: l, altezza: h, riduzione: k, pixel: b.map(Float.init)) : nil
    }

    struct Esito: Sendable {
        let misura: MisuraBilanciere
        /// Tempo, x, y (frazioni del fotogramma dritto), velocità verticale, avanti e altezza in metri: per i disegni.
        let percorso: [[Float]]
    }
    /// Lavora fuori dal thread principale. `cerchio` nei pixel del filmato dritto, `diametro` in metri.
    static func misura(_ r: Ripresa, cerchio: Cerchio, diametro: Double, scheda: SchedaRipresa, dal: Double, avanza: @escaping @Sendable (Double) -> Void)
        throws -> Esito
    {
        let indietro = r.dritto.inverted(); let p = CGPoint(x: cerchio.x, y: cerchio.y).applying(indietro)
        // dov'è il basso nel sensore, secondo il verso del filmato; la gravità misurata vale solo se è d'accordo
        let giu = CGPoint(x: 0, y: 1).applying(CGAffineTransform(a: indietro.a, b: indietro.b, c: indietro.c, d: indietro.d, tx: 0, ty: 0))
        var gravita: (x: Double, y: Double, z: Double)?
        if let g = scheda.gravita, g.count == 3, g[0] * giu.x + g[1] * giu.y > 0.6 * max(1e-6, hypot(g[0], g[1])) { gravita = (g[0], g[1], g[2]) }
        let livella = Livella(larghezza: r.larghezza, altezza: r.altezza, campo: scheda.campo, gravita: gravita, giu: (x: Double(giu.x), y: Double(giu.y)))

        let lettore = try AVAssetReader(asset: r.asset)
        lettore.timeRange = CMTimeRange(start: CMTime(seconds: dal, preferredTimescale: 600), duration: .positiveInfinity)
        let o = AVAssetReaderTrackOutput(
            track: r.traccia, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange])
        o.alwaysCopiesSampleData = false; guard lettore.canAdd(o) else { throw Guasto.illeggibile }; lettore.add(o);
        guard lettore.startReading() else { throw Guasto.interrotto }

        var ins: Inseguitore?, fermo: Fermezza?, campioni: [Campione] = [], sfondo: [Spostamento] = [], prossimo = -1.0, n = 0
        while let s = autoreleasepool(invoking: { o.copyNextSampleBuffer() }) {
            if Task.isCancelled { lettore.cancelReading(); throw CancellationError() }
            guard let b = CMSampleBufferGetImageBuffer(s) else { continue }; let t = CMSampleBufferGetPresentationTimeStamp(s).seconds
            guard t >= dal - 0.001 else { continue }
            CVPixelBufferLockBaseAddress(b, .readOnly); defer { CVPixelBufferUnlockBaseAddress(b, .readOnly) }
            guard let base = CVPixelBufferGetBaseAddressOfPlane(b, 0) else { continue }
            let q = Quadro(
                byte: base.assumingMemoryBound(to: UInt8.self), larghezza: CVPixelBufferGetWidthOfPlane(b, 0), altezza: CVPixelBufferGetHeightOfPlane(b, 0),
                passo: CVPixelBufferGetBytesPerRowOfPlane(b, 0))
            if ins == nil { ins = Inseguitore(livella: livella, disco: RicercaDisco.parti(q, livella, cerchio, centro: (x: Double(p.x), y: Double(p.y)))) }
            guard let passo = ins?.segui(q, tempo: t) else { continue }
            campioni.append(Campione(tempo: t, disco: passo.disco, perso: passo.perso, fiducia: passo.fiducia))
            if t >= prossimo {  // lo sfondo si guarda venti volte al secondo: basta a vedere se il telefono si muove
                prossimo = t + 0.05; let m = QuadroPiccolo(q, latoMassimo: 320)
                if fermo == nil {
                    fermo = Fermezza(m)
                } else if let d = fermo?.guarda(m) {
                    let cx = Double(q.larghezza) / 2, cy = Double(q.altezza) / 2; let a = livella.raddrizza(cx, cy), z = livella.raddrizza(cx + d.x, cy + d.y)
                    sfondo.append(Spostamento(tempo: t, x: z.x - a.x, y: z.y - a.y))
                }
            }
            n += 1; if n % 24 == 0 { avanza(min(1, (t - dal) / max(0.1, r.durata - dal))) }
        }
        guard lettore.status == .completed else { throw Guasto.interrotto }
        guard let a = Analisi(campioni, raggio: diametro / 2, inclinazione: livella.beccheggio, sfondo: sfondo) else { throw Guasto.illeggibile }

        var percorso: [[Float]] = [], ultimo = -1.0; let t0 = a.tempo.first ?? 0, passo = a.tempo.count > 1 ? a.tempo[1] - t0 : 1
        for c in campioni where !c.perso && c.tempo - ultimo >= 1 / 62.0 {
            ultimo = c.tempo; let f = livella.fotogramma(c.disco.x, c.disco.y), v = CGPoint(x: f.x, y: f.y).applying(r.dritto);
            let i = max(0, min(a.velocita.count - 1, Int(((c.tempo - t0) / passo).rounded())))
            percorso.append([c.tempo, v.x / r.vista.width, v.y / r.vista.height, a.velocita[i], a.avanti[i], a.altezza[i]].map { Float($0) })
        }
        return Esito(misura: a.misura, percorso: percorso)
    }

    /// Una copia piccola della ripresa (720p, al massimo 60 fotogrammi al secondo) con gli stessi tempi: il percorso già misurato resta giusto.
    static func alleggerisci(_ r: Ripresa, in u: URL) async throws {
        let lettore = try AVAssetReader(asset: r.asset)
        let o = AVAssetReaderTrackOutput(
            track: r.traccia, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange])
        o.alwaysCopiesSampleData = false; let k = min(1, 1280 / Double(max(r.larghezza, r.altezza))); func pari(_ v: Int) -> Int { Int(Double(v) * k / 2) * 2 }
        let i = AVAssetWriterInput(
            mediaType: .video,
            outputSettings: [
                AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: pari(r.larghezza), AVVideoHeightKey: pari(r.altezza),
                AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 6_000_000]
            ])
        i.transform = r.originale; i.expectsMediaDataInRealTime = false; let w = try AVAssetWriter(outputURL: u, fileType: .mov)
        guard lettore.canAdd(o), w.canAdd(i) else { throw Guasto.illeggibile }; lettore.add(o); w.add(i)
        guard lettore.startReading(), w.startWriting() else { throw Guasto.interrotto }; w.startSession(atSourceTime: .zero); var prossimo = -1.0
        while let s = o.copyNextSampleBuffer() {
            if Task.isCancelled { lettore.cancelReading(); w.cancelWriting(); throw CancellationError() }
            let t = CMSampleBufferGetPresentationTimeStamp(s).seconds; guard t >= prossimo else { continue }; prossimo = t + 1 / 62.0
            while !i.isReadyForMoreMediaData && w.status == .writing { try await Task.sleep(for: .milliseconds(3)) }
            guard w.status == .writing, i.append(s) else { throw Guasto.interrotto }
        }
        i.markAsFinished(); guard lettore.status == .completed else { w.cancelWriting(); throw Guasto.interrotto }
        await w.finishWriting(); guard w.status == .completed else { throw Guasto.interrotto }
    }
}
