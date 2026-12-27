import AVFoundation
import SwiftUI

/// Il filmato, senza comandi di sistema sopra.
struct Schermo: UIViewRepresentable {
    let lettore: AVPlayer
    final class Vista: UIView { override class var layerClass: AnyClass { AVPlayerLayer.self } }
    func makeUIView(context: Context) -> Vista {
        let v = Vista(); v.backgroundColor = .black; if let l = v.layer as? AVPlayerLayer { l.player = lettore; l.videoGravity = .resizeAspect }; return v
    }
    func updateUIView(_ v: Vista, context: Context) {}
}

/// Chi riproduce: a velocità normale, lenta, un fotogramma per volta, tutta la ripresa o una ripetizione sola.
@MainActor final class Lettore: ObservableObject {
    let lettore = AVPlayer()
    @Published private(set) var tempo: Double = 0
    @Published private(set) var durata: Double = 0
    @Published private(set) var va = false
    /// La parte da guardare; nullo = tutta la ripresa.
    var tratto: ClosedRange<Double>?
    private var fps = 30.0
    private var guarda: Any?, cerca = false, meta: Double?
    init() {
        lettore.isMuted = true; lettore.preventsDisplaySleepDuringVideoPlayback = true
        guarda = lettore.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 20), queue: .main) { [weak self] t in
            MainActor.assumeIsolated { self?.segna(t.seconds) }
        }
    }
    deinit { if let guarda { lettore.removeTimeObserver(guarda) } }
    private var fine: Double { min(durata, tratto?.upperBound ?? durata) }
    /// L'istante che si vede adesso: preciso anche al rallentatore, quando `tempo` cambia poche volte al secondo.
    var ora: Double { va ? lettore.currentTime().seconds : tempo }
    private func segna(_ t: Double) { guard va, t.isFinite else { return }; tempo = t; if durata > 0, t >= fine - 0.05 { ferma() } }
    func apri(_ u: URL) {
        ferma(); let e = AVPlayerItem(url: u); lettore.replaceCurrentItem(with: e); tempo = 0; durata = 0; tratto = nil
        Task {
            if let d = try? await e.asset.load(.duration).seconds, d.isFinite, lettore.currentItem === e { durata = d }
            if let t = try? await e.asset.loadTracks(withMediaType: .video).first, let n = try? await t.load(.nominalFrameRate), n > 0 { fps = Double(n) }
        }
    }
    func vai(_ t: Double) { ferma(); tempo = max(0, durata > 0 ? min(durata, t) : t); meta = tempo; insegui() }
    /// Mentre si trascina arrivano più richieste di quante se ne riescano a mostrare: se ne segue una per volta e poi si salta all'ultima.
    private func insegui() {
        guard !cerca, let t = meta else { return }; meta = nil; cerca = true
        lettore.seek(to: CMTime(seconds: t, preferredTimescale: 6000), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
            Task { @MainActor in
                self?.cerca = false; self?.insegui()
            }
        }
    }
    func passo(_ n: Int) { vai(tempo + Double(n) / fps) }
    func parti(_ v: Float) {
        let da = tratto?.lowerBound ?? 0; if durata > 0, tempo >= fine - 0.1 || tempo < da - 0.05 { vai(da) }; va = true; lettore.playImmediately(atRate: v)
    }
    func ferma() {
        lettore.pause(); if va, lettore.currentTime().seconds.isFinite { tempo = lettore.currentTime().seconds }; va = false
    }
}
