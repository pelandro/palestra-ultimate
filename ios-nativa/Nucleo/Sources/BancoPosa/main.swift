// Banco di prova del riconoscimento del corpo su filmati veri con riferimento ottico (REHAB24-6, CC BY-NC 4.0, https://doi.org/10.5281/zenodo.13305826).
// Gira solo su macOS, dove c'è lo stesso Vision dell'iPhone. I filmati si scaricano al momento: mai nel repository.
//
// Tre comandi:
//   banco-posa punti <uscita> <video> <tratti> <passo> [3d | <disco.json>]   (solo macOS) riconosce il corpo e scrive i punti; con un disco
//       lo disegna sopra il filmato: persone vere, disco finto, per vedere che cosa succede quando copre un'articolazione
//   banco-posa disco <uscita> <punti.json> <larghezza> <altezza> spalle|terra   dove sarebbe un disco da 45 cm sulle spalle o in mano
//   banco-posa angoli <uscita> <punti.json> <fps> <profilo> [<disco.json> <larghezza> <altezza> spalle|terra]
//       (anche Linux) passa i punti, di qualunque riconoscitore, da `TracciaCorpo`; con un disco (`{fotogramma: [x, y, raggio]}`), anche quello
import Foundation
import Nucleo

if CommandLine.arguments.count >= 6, CommandLine.arguments[1] == "angoli" {
    let a = CommandLine.arguments; let fps = Double(a[4])!
    guard let o = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[3]))) as? [String: [String: Any]] else { exit(2) }
    // con un disco le coordinate partono dal centro dell'immagine, come dopo `Livella`
    let cx = a.count > 9 ? Double(a[7])! / 2 : 0, cy = a.count > 9 ? Double(a[8])! / 2 : 0; var disco: [DiscoVisto] = []
    if a.count > 9, let q = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[6]))) as? [String: [Double]] {
        disco = q.map { k, c in DiscoVisto(tempo: Double(k)! / fps, x: c[0] - cx, y: cy - c[1], raggio: c[2]) }.sorted { $0.tempo < $1.tempo }
    }
    let pose = o.map { k, v -> (tempo: Double, persone: [Posa]) in
        let t = Double(k)! / fps
        return (
            t,
            (v["p"] as? [[String: [Double]]] ?? []).map { q in
                Posa(
                    tempo: t,
                    punti: Dictionary(
                        uniqueKeysWithValues: q.compactMap { n, w in PuntoCorpo(rawValue: n).map { ($0, PuntoVisto(x: w[0] - cx, y: cy - w[1], fiducia: w[2])) }
                        }))
            }
        )
    }
    let profilo = Profilo(
        id: "banco", attrezzo: .corpo, viste: [.lato, .fronte], angoli: Angolo.allCases, gamba: a[5] == "davanti" ? .davanti : nil,
        piediFermi: a[5] != "davanti", gambaTesa: a[5] != "davanti", suSpalle: a.last == "spalle")
    // la focale per cui il corpo sta 50 cm dietro il disco e appare il 15% più piccolo, come nelle scene con il disco disegnato
    let fuoco = disco.first.map { 0.5 / 0.15 * $0.raggio / 0.225 }
    guard let c = TracciaCorpo(pose, profilo: profilo, disco: disco, fuoco: fuoco) else { print("nessun corpo in \(a[3])"); exit(3) }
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
if CommandLine.arguments.count == 7, CommandLine.arguments[1] == "disco" {
    let a = CommandLine.arguments, cx = Double(a[4])! / 2, cy = Double(a[5])! / 2
    guard let o = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[3]))) as? [String: [String: Any]] else { exit(2) }
    let uno = o.compactMapValues { ($0["p"] as? [[String: [Double]]])?.max { $0.count < $1.count } }
    func mezzo(_ q: [String: [Double]], _ n: String) -> (x: Double, y: Double)? {
        guard let s = q[n + "S"], let d = q[n + "D"], min(s[2], d[2]) >= 0.3 else { return nil }; return ((s[0] + d[0]) / 2, (s[1] + d[1]) / 2)
    }
    // la gamba dal ginocchio alla caviglia è circa 42 cm: dà la scala; il disco sta mezzo metro più vicino al telefono, quindi appare più grande
    let stinchi = uno.values.compactMap { q in mezzo(q, "ginocchio").flatMap { g in mezzo(q, "caviglia").map { hypot(g.x - $0.x, g.y - $0.y) } } }
    guard let stinco = Segnale.mediana(stinchi) else { exit(3) }; let metro = stinco / 0.42, vicino = 1.15
    let dischi = uno.compactMapValues { q in
        mezzo(q, "spalla").map { s in
            [cx + (s.x - cx) * vicino, cy + (s.y + (a[6] == "terra" ? 0.6 * metro : 0) - cy) * vicino, 0.225 * metro * vicino]
        }
    }
    try JSONSerialization.data(withJSONObject: dischi).write(to: URL(fileURLWithPath: a[2])); exit(0)
}
#if canImport(Vision)
    import AVFoundation
    import Vision
    import Visione

    var a = CommandLine.arguments
    guard a.count >= 6, a.remove(at: 1) == "punti" else { print("uso: banco-posa punti <uscita> <video> <tratti> <passo> [3d | <disco.json>]"); exit(2) }
    let tratti = a[3].split(separator: ",").map { $0.split(separator: "-").map { Int($0)! } }, ogni = Int(a[4])!, tre = a.count > 5 && a[5] == "3d"
    let dischi =
        a.count > 5 && !tre ? try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[5]))) as? [String: [Double]] ?? [:] : [:]
    let asset = AVURLAsset(url: URL(fileURLWithPath: a[2])); let traccia = try await asset.loadTracks(withMediaType: .video)[0]
    let (misura, giro) = try await traccia.load(.naturalSize, .preferredTransform)
    let vista = CGRect(origin: .zero, size: misura).applying(giro).size, dritta = CGSize(width: abs(vista.width), height: abs(vista.height))
    let verso: CGImagePropertyOrientation = giro.b == 1 ? .right : giro.b == -1 ? .left : giro.a == -1 ? .down : .up
    let lettore = try AVAssetReader(asset: asset)
    let o = AVAssetReaderTrackOutput(
        track: traccia,
        outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: dischi.isEmpty ? kCVPixelFormatType_420YpCbCr8BiPlanarFullRange : kCVPixelFormatType_32BGRA
        ])
    lettore.add(o); lettore.startReading()
    /// Un disco scuro con il bordo, i cerchi e il foro. Le misure sono quelle del filmato dritto: si riportano a com'è salvato.
    let daDritto = giro.concatenating(
        CGAffineTransform(
            translationX: -CGRect(origin: .zero, size: misura).applying(giro).minX, y: -CGRect(origin: .zero, size: misura).applying(giro).minY)
    ).inverted()
    func disegna(_ b: CVPixelBuffer, _ d: [Double]) {
        CVPixelBufferLockBaseAddress(b, []); defer { CVPixelBufferUnlockBaseAddress(b, []) }; let alto = CVPixelBufferGetHeight(b)
        guard
            let c = CGContext(
                data: CVPixelBufferGetBaseAddress(b), width: CVPixelBufferGetWidth(b), height: alto, bitsPerComponent: 8,
                bytesPerRow: CVPixelBufferGetBytesPerRow(b), space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
        else { return }
        let m = CGPoint(x: d[0], y: d[1]).applying(daDritto)
        for (parte, grigio) in [(1.0, 0.27), (0.95, 0.11), (0.65, 0.18), (0.6, 0.11), (0.2, 0.47), (0.1, 0.75)] {
            let r = d[2] * parte; c.setFillColor(CGColor(gray: grigio, alpha: 1))
            c.fillEllipse(in: CGRect(x: m.x - r, y: Double(alto) - m.y - r, width: 2 * r, height: 2 * r))
        }
    }
    let posa = PosaVision(); var n = -1, righe: [String] = [], tempi: [Double] = []
    let fine = tratti.map { $0[1] }.max()!
    while n < fine, let s = o.copyNextSampleBuffer() {
        guard let b = CMSampleBufferGetImageBuffer(s) else { continue }; n += 1
        guard n % ogni == 0, tratti.contains(where: { n >= $0[0] && n <= $0[1] }) else { continue }
        if let d = dischi["\(n)"] { disegna(b, d) }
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
