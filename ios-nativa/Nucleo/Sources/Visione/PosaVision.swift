#if canImport(Vision)
    import CoreVideo
    import Foundation
    import ImageIO
    import Nucleo
    import Vision

    /// Chi riconosce il corpo in un fotogramma. Tutto il resto dell'analisi riceve solo punti: cambiare riconoscitore (un modello Core ML, una
    /// versione nuova di Vision) vuol dire scrivere un altro tipo che fa questo, e misurarlo con lo stesso banco (`BancoPosa`).
    public protocol StimatorePosa: AnyObject {
        /// Finisce nel diario con ogni misura: due riprese lette da riconoscitori diversi non si confrontano.
        var nome: String { get }
        /// Tutte le persone viste. `orientamento`: come va girata l'immagine per vederla dritta; `vista`: le sue misure da dritta, nell'unità in
        /// cui si vogliono i punti (origine in alto a sinistra).
        func persone(_ immagine: CVPixelBuffer, orientamento: CGImagePropertyOrientation, vista: CGSize, tempo: Double) throws -> [Posa]
    }

    /// Il framework Vision di Apple: gratis, sul dispositivo, nessun modello da portarsi dietro. Quindici dei suoi punti servono qui; niente
    /// talloni né punte dei piedi, quindi niente angolo della caviglia.
    public final class PosaVision: StimatorePosa {
        public let nome = "vision"
        private let richiesta = VNDetectHumanBodyPoseRequest()
        private static let nomi: [(VNHumanBodyPoseObservation.JointName, PuntoCorpo)] = [
            (.nose, .naso), (.neck, .collo), (.root, .bacino), (.leftShoulder, .spallaS), (.rightShoulder, .spallaD), (.leftElbow, .gomitoS),
            (.rightElbow, .gomitoD), (.leftWrist, .polsoS), (.rightWrist, .polsoD), (.leftHip, .ancaS), (.rightHip, .ancaD), (.leftKnee, .ginocchioS),
            (.rightKnee, .ginocchioD), (.leftAnkle, .cavigliaS), (.rightAnkle, .cavigliaD)
        ]
        public init() {
            #if targetEnvironment(simulator)
                // il simulatore non ha il Neural Engine: senza questo la richiesta fallisce
                if let fasi = try? richiesta.supportedComputeStageDevices {
                    for (fase, dove) in fasi {
                        if let cpu = dove.first(where: { if case .cpu = $0 { true } else { false } }) { richiesta.setComputeDevice(cpu, for: fase) }
                    }
                }
            #endif
        }

        public func persone(_ immagine: CVPixelBuffer, orientamento: CGImagePropertyOrientation, vista: CGSize, tempo: Double) throws -> [Posa] {
            try VNImageRequestHandler(cvPixelBuffer: immagine, orientation: orientamento, options: [:]).perform([richiesta])
            return try (richiesta.results ?? []).map { o in
                let visti = try o.recognizedPoints(.all); var p: [PuntoCorpo: PuntoVisto] = [:]
                for (n, q) in Self.nomi {
                    if let v = visti[n], v.confidence > 0 {
                        p[q] = PuntoVisto(x: v.location.x * vista.width, y: (1 - v.location.y) * vista.height, fiducia: Double(v.confidence))
                    }
                }
                return Posa(tempo: tempo, punti: p)
            }
        }
    }
#endif
