import AppIntents
import SwiftUI
import WidgetKit

@main
struct PalestraWidget: WidgetBundle {
    var body: some Widget { OggiWidget(); SedutaDalVivo() }
}

/// La seduta di oggi e la settimana, sulla schermata Home e su quella di blocco. Le parole le prepara l'app: qui non si calcola nulla.
struct OggiWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "oggi", provider: Fornitore()) { VistaOggi(v: $0) }
            .configurationDisplayName("Oggi").description("La seduta di oggi e quante ne hai fatte questa settimana.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct Momento: TimelineEntry { let date: Date; let r: Riassunto? }

struct Fornitore: TimelineProvider {
    func placeholder(in c: Context) -> Momento {
        Momento(
            date: .now,
            r: Riassunto(data: "", inCorso: nil, titolo: "Seduta di oggi", nome: "Seduta A", sotto: "6 esercizi", svolte: 1, previste: 3, giorni: []))
    }
    func getSnapshot(in c: Context, completion: @escaping (Momento) -> Void) {
        completion(c.isPreview ? placeholder(in: c) : Momento(date: .now, r: valido(.now)))
    }
    func getTimeline(in c: Context, completion: @escaping (Timeline<Momento>) -> Void) {
        // a mezzanotte le parole di ieri non valgono più: si invita ad aprire l'app invece di mostrare una seduta sbagliata
        let domani = Calendar.current.startOfDay(for: .now).addingTimeInterval(86_400 + 60)
        completion(Timeline(entries: [Momento(date: .now, r: valido(.now)), Momento(date: domani, r: nil)], policy: .atEnd))
    }
    private func valido(_ d: Date) -> Riassunto? {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        return Riassunto.leggi().flatMap { $0.data == f.string(from: d) ? $0 : nil }
    }
}

private struct VistaOggi: View {
    let v: Momento
    @Environment(\.widgetFamily) private var famiglia
    private let lime = Color(red: 199 / 255, green: 243 / 255, blue: 60 / 255)
    private var quota: Double { v.r.map { $0.previste > 0 ? min(1, Double($0.svolte) / Double($0.previste)) : 0 } ?? 0 }
    private var nome: String { v.r?.inCorso?.nome ?? v.r?.nome ?? v.r?.titolo ?? "Apri Palestra" }
    private var titolo: String { v.r?.inCorso != nil ? "In corso" : v.r?.titolo ?? "Oggi" }

    var body: some View {
        Group {
            switch famiglia {
            case .accessoryInline: Label(nome, systemImage: "dumbbell.fill")
            case .accessoryCircular:
                Gauge(value: quota) {
                    Image(systemName: "dumbbell.fill")
                } currentValueLabel: {
                    Text(v.r.map { "\($0.svolte)/\($0.previste)" } ?? "–")
                }.gaugeStyle(.accessoryCircularCapacity)
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    Label(titolo, systemImage: "dumbbell.fill").font(.caption.weight(.semibold)); Text(nome).font(.headline).lineLimit(1)
                    if let s = v.r?.sotto { Text(s).font(.caption).foregroundStyle(.secondary) }
                }.frame(maxWidth: .infinity, alignment: .leading)
            default: casa
            }
        }
        .widgetURL(URL(string: v.r?.inCorso != nil ? "palestra://avvia" : "palestra://oggi"))
        .containerBackground(for: .widget) {
            LinearGradient(
                colors: [Color(red: 44 / 255, green: 56 / 255, blue: 16 / 255), Color(red: 14 / 255, green: 16 / 255, blue: 10 / 255)],
                startPoint: .topTrailing, endPoint: .bottomLeading)
        }
    }
    private var casa: some View {
        HStack(spacing: 16) {
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Label(titolo, systemImage: "dumbbell.fill").font(.caption.weight(.semibold)).foregroundStyle(lime).lineLimit(1); Spacer(minLength: 0)
                    if famiglia == .systemSmall { anello(26) }
                }
                Spacer(minLength: 0)
                Text(nome).font(.system(.title3, design: .rounded).weight(.bold)).lineLimit(2).minimumScaleFactor(0.8)
                if let s = v.r?.sotto { Text(s).font(.caption).foregroundStyle(.white.opacity(0.7)).lineLimit(2) }
                if famiglia == .systemMedium, v.r?.sotto != nil {
                    Button(intent: IniziaSeduta()) {
                        Text(v.r?.inCorso != nil ? "Riprendi" : "Inizia").font(.footnote.weight(.bold)).foregroundStyle(.black).padding(.horizontal, 6)
                    }.buttonStyle(.borderedProminent).buttonBorderShape(.capsule).tint(lime).padding(.top, 4)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if famiglia == .systemMedium, let r = v.r {
                VStack(spacing: 10) {
                    anello(58).overlay { Text("\(r.svolte)/\(r.previste)").font(.system(.subheadline, design: .rounded).weight(.bold)) }; giorni(r.giorni)
                }
            }
        }
        .foregroundStyle(.white)
    }
    private func anello(_ l: CGFloat) -> some View {
        ZStack {
            Circle().stroke(lime.opacity(0.22), lineWidth: l * 0.13)
            Circle().trim(from: 0, to: quota).stroke(lime, style: StrokeStyle(lineWidth: l * 0.13, lineCap: .round)).rotationEffect(.degrees(-90))
        }.padding(l * 0.065).frame(width: l, height: l).accessibilityHidden(true)
    }
    private func giorni(_ g: [Riassunto.Giorno]) -> some View {
        HStack(spacing: 5) {
            ForEach(Array(g.enumerated()), id: \.offset) { i, x in
                VStack(spacing: 3) {
                    Text(["L", "M", "M", "G", "V", "S", "D"][min(i, 6)]).font(.system(size: 9, weight: .bold)).foregroundStyle(
                        x.oggi ? lime : .white.opacity(0.6))
                    Circle().fill(["pieno", "partial"].contains(x.stato ?? "") ? lime : .white.opacity(0.14)).overlay {
                        if x.stato == "planned" { Circle().strokeBorder(lime, style: StrokeStyle(lineWidth: 1.2, dash: [2, 2])) }
                    }.frame(width: 10, height: 10)
                }
            }
        }
        .accessibilityHidden(true)
    }
}
