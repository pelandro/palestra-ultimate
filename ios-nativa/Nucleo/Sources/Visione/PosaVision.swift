#if canImport(Vision)
    import CoreVideo
    import Foundation
    import ImageIO
    import Nucleo
    import Vision

    /// Riconoscimento del corpo con il framework Vision di Apple: gratis, sul dispositivo, nessun modello da portarsi dietro.
    /// Diciannove punti nell'immagine; niente talloni né punte dei piedi, quindi niente angolo della caviglia.
    public final class PosaVision {
        public static let nome = "Apple Vision 2D"
        private let richiesta = VNDetectHumanBodyPoseRequest()
        private static let nomi: [(VNHumanBodyPoseObservation.JointName, PuntoCorpo)] = [
            (.nose, .naso), (.neck, .collo), (.root, .bacino), (.leftShoulder, .spallaS), (.rightShoulder, .spallaD), (.leftElbow, .gomitoS),
            (.rightElbow, .gomitoD), (.leftWrist, .polsoS), (.rightWrist, .polsoD), (.leftHip, .ancaS), (.rightHip, .ancaD), (.leftKnee, .ginocchioS),
            (.rightKnee, .ginocchioD), (.leftAnkle, .cavigliaS), (.rightAnkle, .cavigliaD)
        ]
        public init() {}

        /// Tutte le persone viste. `orientamento`: come va girata l'immagine per vederla dritta; `vista`: le sue misure da dritta, in pixel.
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
