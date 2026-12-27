import SwiftUI
import Nucleo

/// La sagoma dei muscoli (davanti e dietro): stesse forme della PWA (figure.json, generato), disegnate con i tracciati di SwiftUI.
/// È un aiuto per gli occhi: i nomi dei muscoli sono sempre scritti accanto, quindi per VoiceOver è nascosta.
enum Figure {
    struct Forma { let muscolo: String?; let spalla: String?; let centro: Bool; let path: Path }
    static let dati: Json =
        Bundle.main.url(forResource: "figure", withExtension: "json").flatMap { try? String(contentsOf: $0, encoding: .utf8) }.flatMap { try? Json(leggi: $0) }
        ?? .nullo
    static let corpo = forme("corpo"), davanti = forme("davanti"), dietro = forme("dietro")
    static let specchio = CGAffineTransform(a: -1, b: 0, c: 0, d: 1, tx: 100, ty: 0)

    private static func forme(_ n: String) -> [Forma] {
        dati[n].lista.map { f in
            let a = f["a"]; func v(_ k: String) -> CGFloat { CGFloat(a[k].numero ?? 0) }
            let p: Path =
                switch f["e"].testo {
                case "ellipse": Path(ellipseIn: CGRect(x: v("cx") - v("rx"), y: v("cy") - v("ry"), width: 2 * v("rx"), height: 2 * v("ry")))
                case "rect": Path(roundedRect: CGRect(x: v("x"), y: v("y"), width: v("width"), height: v("height")), cornerRadius: v("rx"))
                default: tracciato(f["d"].testo ?? "")
                }
            return Forma(muscolo: f["m"].testo, spalla: f["spalla"].testo, centro: f["centro"].acceso, path: p)
        }
    }
    /// Le forme usano solo comandi assoluti M, L, C e Z.
    static func tracciato(_ d: String) -> Path {
        var p = Path(); var n: [CGFloat] = []; var c: Character = " "
        func chiudi() {
            switch c {
            case "M": if n.count >= 2 { p.move(to: CGPoint(x: n[0], y: n[1])) }
            case "L": for i in stride(from: 0, to: n.count - 1, by: 2) { p.addLine(to: CGPoint(x: n[i], y: n[i + 1])) }
            case "C":
                for i in stride(from: 0, to: n.count - 5, by: 6) {
                    p.addCurve(to: CGPoint(x: n[i + 4], y: n[i + 5]), control1: CGPoint(x: n[i], y: n[i + 1]), control2: CGPoint(x: n[i + 2], y: n[i + 3]))
                }
            case "Z": p.closeSubpath()
            default: break
            }
            n = []
        }
        var cifra = ""
        func numero() { if let v = Double(cifra) { n.append(CGFloat(v)) }; cifra = "" }
        for x in d {
            if x.isLetter { numero(); chiudi(); c = x } else if x == " " || x == "," { numero() } else { cifra.append(x) }
        }
        numero(); chiudi()
        return p
    }
}

struct Sagoma: View {
    let dietro: Bool
    /// Quanto è acceso un muscolo: 0 spento, 1–3 i gradini; negativo = coinvolto in modo indiretto (tenue e tratteggiato).
    let acceso: (Figure.Forma) -> Int
    /// Riquadro della sagoma da mostrare, nelle sue unità (100 × 232).
    var ritaglio = CGRect(x: 0, y: 0, width: 100, height: 232)

    var body: some View {
        Canvas { g, s in
            let k = min(s.width / ritaglio.width, s.height / ritaglio.height)
            g.translateBy(x: (s.width - ritaglio.width * k) / 2, y: (s.height - ritaglio.height * k) / 2)
            g.scaleBy(x: k, y: k); g.translateBy(x: -ritaglio.minX, y: -ritaglio.minY)
            for f in Figure.corpo { disegna(g, f, .corpoSagoma) }
            for f in dietro ? Figure.dietro : Figure.davanti {
                let l = acceso(f)
                switch l {
                case 1...: disegna(g, f, .luceGym.opacity([0.4, 0.7, 1][min(l, 3) - 1]))
                case ..<0: disegna(g, f, .luceGym.opacity(0.3), tratto: true)
                default: disegna(g, f, .corpoRiposo)
                }
            }
        }
        .accessibilityHidden(true)
    }
    private func disegna(_ g: GraphicsContext, _ f: Figure.Forma, _ c: Color, tratto: Bool = false) {
        for p in f.centro ? [f.path] : [f.path, f.path.applying(Figure.specchio)] {
            g.fill(p, with: .color(c))
            if tratto { g.stroke(p, with: .color(.gym), style: StrokeStyle(lineWidth: 0.8, dash: [1.8, 1.4])) }
        }
    }
}

struct FiguraMuscoli: View {
    let b: Json
    var body: some View {
        let piccola = b["piccola"].acceso
        HStack(alignment: .top, spacing: piccola ? 6 : 28) {
            ForEach([false, true], id: \.self) { dietro in
                VStack(spacing: 6) {
                    Sagoma(dietro: dietro, acceso: livello).aspectRatio(100 / 232, contentMode: .fit)
                    if !piccola { Text(dietro ? "Dietro" : "Davanti").font(.caption).foregroundStyle(Color.testo2) }
                }
            }
        }
        .frame(maxWidth: piccola ? nil : .infinity).frame(height: piccola ? 104 : 270)
        .accessibilityHidden(true)
    }
    private func livello(_ f: Figure.Forma) -> Int {
        guard let m = f.muscolo else { return 0 }
        if let s = f.spalla, let solo = b["soloSpalla"].testo, s != solo { return 0 }
        if let l = b["gradini"][m].intero, l > 0 { return l }
        return b["indiretti"].testi.contains(m) ? -1 : 0
    }
}

/// Il tondo davanti a un esercizio: il pezzo di corpo che lavora, oppure l'icona del tipo di lavoro.
struct Miniatura: View {
    let m: Json
    @ScaledMetric(relativeTo: .body) private var lato: CGFloat = 36
    var body: some View {
        let r = m["muscolo"].testo.map { Figure.dati["ritagli"][$0].lista } ?? []
        if r.count == 4, let x = r[1].numero, let y = r[2].numero, let l = r[3].numero {
            let accesi = Set(m["accesi"].testi)
            Sagoma(
                dietro: m["dietro"].acceso || r[0] == "dietro", acceso: { accesi.contains($0.muscolo ?? "") ? 3 : 0 },
                ritaglio: CGRect(x: x, y: y, width: l, height: l)
            )
            .frame(width: min(lato, 50), height: min(lato, 50)).background(Color.luceGym.opacity(0.14), in: Circle()).clipShape(Circle())
        } else {
            Tondo(icona: Simboli.categorie[m["categoria"].testo ?? ""] ?? "schede", tinta: "gym")
        }
    }
}
