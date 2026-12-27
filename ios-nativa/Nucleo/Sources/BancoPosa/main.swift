// Banco di prova del riconoscimento del corpo su filmati veri con riferimento ottico (REHAB24-6, CC BY-NC 4.0, https://doi.org/10.5281/zenodo.13305826).
// Gira solo su macOS, dove c'è lo stesso Vision dell'iPhone. I filmati si scaricano al momento: mai nel repository.
//
// Due comandi:
//   banco-posa punti <uscita> <video> <tratti> <passo> [3d]   (solo macOS) riconosce il corpo e scrive i punti
//   banco-posa angoli <uscita> <punti.json> <fps> <profilo>   (anche Linux) passa i punti, di qualunque riconoscitore, da `TracciaCorpo`
import Foundation
import Nucleo

if CommandLine.arguments.count == 6, CommandLine.arguments[1] == "angoli" {
    let a = CommandLine.arguments; let fps = Double(a[4])!
    guard let o = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[3]))) as? [String: [String: Any]] else { exit(2) }
    let pose = o.map { k, v -> (tempo: Double, persone: [Posa]) in
        let t = Double(k)! / fps
        return (
            t,
            (v["p"] as? [[String: [Double]]] ?? []).map { q in
                Posa(
                    tempo: t,
                    punti: Dictionary(
                        uniqueKeysWithValues: q.compactMap { n, w in PuntoCorpo(rawValue: n).map { ($0, PuntoVisto(x: w[0], y: -w[1], fiducia: w[2])) } }))
            }
        )
    }
    let profilo = Profilo(id: "banco", attrezzo: .corpo, viste: [.lato, .fronte], angoli: Angolo.allCases, gamba: a[5] == "davanti" ? .davanti : nil)
    guard let c = TracciaCorpo(pose, profilo: profilo) else { print("nessun corpo in \(a[3])"); exit(3) }
    var u: [String: Any] = [
        "dal": c.tempo[0], "fs": c.fs, "vista": c.vista.rawValue, "apertura": c.apertura, "verso": c.verso, "gamba": String(c.gamba), "busto": c.busto,
        "copertura": c.copertura
    ]
    for l in ["S", "D"] as [Character] {
        for g in Angolo.allCases {
            if let v = c.angolo(g, lato: l) {
                u["\(g.rawValue)\(l)"] = v.valori.enumerated().map { v.visto[$0.offset] ? ($0.element * 10).rounded() / 10 : 999 }
            }
        }
    }
    for (k, p) in c.punti { u["x-\(k.rawValue)"] = p.x.map { ($0 * 10).rounded() / 10 }; u["y-\(k.rawValue)"] = p.y.map { ($0 * 10).rounded() / 10 } }
    if let m = AnalisiCorpo(c, profilo: profilo, stimatore: "banco") {
        u["ripetizioni"] = try JSONSerialization.jsonObject(with: JSONEncoder().encode(m.misura.ripetizioni))
    }
    try JSONSerialization.data(withJSONObject: u).write(to: URL(fileURLWithPath: a[2])); exit(0)
}
#if canImport(Vision)
    import AVFoundation
    import Vision
    import Visione

    var a = CommandLine.arguments
    guard a.count >= 6, a.remove(at: 1) == "punti" else { print("uso: banco-posa punti <uscita> <video> <tratti> <passo> [3d]"); exit(2) }
    let tratti = a[3].split(separator: ",").map { $0.split(separator: "-").map { Int($0)! } }, ogni = Int(a[4])!, tre = a.count > 5
    let asset = AVURLAsset(url: URL(fileURLWithPath: a[2])); let traccia = try await asset.loadTracks(withMediaType: .video)[0]
    let (misura, giro) = try await traccia.load(.naturalSize, .preferredTransform)
    let vista = CGRect(origin: .zero, size: misura).applying(giro).size, dritta = CGSize(width: abs(vista.width), height: abs(vista.height))
    let verso: CGImagePropertyOrientation = giro.b == 1 ? .right : giro.b == -1 ? .left : giro.a == -1 ? .down : .up
    let lettore = try AVAssetReader(asset: asset)
    let o = AVAssetReaderTrackOutput(
        track: traccia, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange])
    lettore.add(o); lettore.startReading()
    let posa = PosaVision(); var n = -1, righe: [String] = [], tempi: [Double] = []
    let fine = tratti.map { $0[1] }.max()!
    while n < fine, let s = o.copyNextSampleBuffer() {
        guard let b = CMSampleBufferGetImageBuffer(s) else { continue }; n += 1
        guard n % ogni == 0, tratti.contains(where: { n >= $0[0] && n <= $0[1] }) else { continue }
        let t0 = Date(); let p = try posa.persone(b, orientamento: verso, vista: dritta, tempo: CMSampleBufferGetPresentationTimeStamp(s).seconds);
        tempi.append(Date().timeIntervalSince(t0))
        let corpi = p.map { q in
            "{"
                + q.punti.map {
                    "\"\($0.key.rawValue)\":[\(($0.value.x * 10).rounded() / 10),\(($0.value.y * 10).rounded() / 10),\(($0.value.fiducia * 100).rounded() / 100)]"
                }.joined(separator: ",") + "}"
        }
        var extra = ""
        if tre {
            let r = VNDetectHumanBodyPose3DRequest(); try? VNImageRequestHandler(cvPixelBuffer: b, orientation: verso, options: [:]).perform([r])
            if let c = r.results?.first {
                let nomi: [VNHumanBodyPose3DObservation.JointName] = [
                    .leftShoulder, .rightShoulder, .leftHip, .rightHip, .leftKnee, .rightKnee, .leftAnkle, .rightAnkle, .root, .spine, .centerShoulder
                ]
                let v = nomi.compactMap { k -> String? in
                    guard let q = try? c.recognizedPoint(k), let cam = try? c.cameraRelativePosition(k) else { return nil }
                    let l = q.position.columns.3, w = cam.columns.3; return "\"\(k.rawValue.rawValue)\":[\(l.x),\(l.y),\(l.z),\(w.x),\(w.y),\(w.z)]"
                }
                extra = ",\"tre\":{" + v.joined(separator: ",") + "}"
            }
        }
        righe.append("\"\(n)\":{\"p\":[\(corpi.joined(separator: ","))]\(extra)}")
    }
    tempi.sort();
    print(
        a[2].split(separator: "/").last!, "\(Int(dritta.width))x\(Int(dritta.height))", "fotogrammi", tempi.count, "ms mediani",
        tempi.isEmpty ? 0 : tempi[tempi.count / 2] * 1000)
    try ("{" + righe.joined(separator: ",\n") + "}").write(toFile: a[1], atomically: true, encoding: .utf8)
#else
    print("Serve macOS: il riconoscimento del corpo usa Vision.")
#endif
