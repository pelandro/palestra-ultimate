import Nucleo
import SwiftUI

/// Una schermata della pila. Nelle cinque schermate principali il titolo grande sta nella barra, accanto ai pulsanti (niente fascia vuota
/// sopra i dati); nelle altre sta nel contenuto, dove un nome lungo va a capo, e passa nella barra quando si scorre.
struct Schermata: View {
    let posto: Posto
    let radice: Bool
    @Environment(Regia.self) private var regia
    @State private var titoloSotto = false

    var body: some View {
        let p = regia.pagine[posto.id] ?? .nullo
        Corpo(p: p, istanza: posto.id, foglio: false, radice: radice, titoloSotto: $titoloSotto)
            .background(Sfondo(tono: p["tono"].testo))
            .toolbarTitleDisplayMode(radice ? .inlineLarge : .inline).navigationTitle(p["titolo"].testo ?? "")
            .toolbar {
                if !radice {
                    ToolbarItem(placement: .principal) {
                        if p["genere"] == "seduta" {
                            TitoloSeduta(p: p)
                        } else {
                            Text(p["titolo"].testo ?? "").font(.headline).lineLimit(1).opacity(titoloSotto || p["compatto"].acceso ? 1 : 0).animation(
                                .easeOut(duration: 0.15), value: titoloSotto
                            ).accessibilityHidden(true)
                        }
                    }
                }
                if p["toccata"].acceso {
                    ToolbarItem(placement: .topBarLeading) {
                        Button {
                            esci(p)
                        } label: {
                            Label("Indietro", systemImage: "chevron.left")
                        }
                    }
                }
                ToolbarItemGroup(placement: .topBarTrailing) { azioni(p) }
            }
            // con modifiche non salvate il gesto «indietro» non deve buttarle via: si passa dalla domanda
            .navigationBarBackButtonHidden(p["toccata"].acceso)
            .toolbar(senzaBarra ? .hidden : .automatic, for: .tabBar)
            .environment(\.tocca, Tocca { regia.tocca(posto.id, $0, $1) })
            .environment(\.spiega, Spiega { regia.spiega($0, $1) })
            .modifier(SchermoAcceso(si: p["seduta"]["schermo"].acceso && p["seduta"]["viva"].acceso))
    }
    private var senzaBarra: Bool {
        !radice && (posto.href.hasPrefix("#/seduta/") || posto.href.contains("/modifica") || posto.href.contains("/guidata") || posto.href.contains("/nuov"))
    }

    @ViewBuilder private func azioni(_ p: Json) -> some View {
        ForEach(p["azioni"].voci) { a in
            Button {
                regia.tocca(posto.id, a.j["azione"].testo ?? "", nil)
            } label: {
                if let i = a.j["icona"].testo { Icona(nome: i) } else { Text(a.j["testo"].testo ?? "") }
            }
            .tint(.testo).accessibilityLabel(a.j["nome"].testo ?? a.j["testo"].testo ?? "")
        }
        if p["fatto"].esiste {
            Button(p["fatto"]["etichetta"].testo ?? "Fatto") {
                fineScrittura(); regia.tocca(posto.id, p["fatto"]["azione"].testo ?? "", nil)
            }.fontWeight(.semibold).tint(.gym).accessibilityIdentifier("salva")
        }
        if p["genere"] == "seduta" {
            let s = p["seduta"]
            if s["menu"].esiste {
                Button {
                    regia.tocca(posto.id, s["menu"].testo ?? "", nil)
                } label: {
                    Icona(nome: "menu")
                }.tint(.testo).accessibilityLabel("Altre azioni della seduta")
            }
            if s["termina"].esiste {
                Button("Termina") {
                    fineScrittura(); regia.tocca(posto.id, s["termina"].testo ?? "", nil)
                }.fontWeight(.semibold).tint(.testo).accessibilityIdentifier("termina")
            }
        }
    }
    private func esci(_ p: Json) {
        fineScrittura()
        Finestre.domanda([
            "titolo": "Uscire senza salvare?", "testo": "Le modifiche fatte qui andranno perse.", "ok": "Esci senza salvare", "annulla": "Resta qui",
            "pericolo": true
        ]) { si in
            if si { let s = regia.scheda; regia.torna(s, a: max(0, (regia.percorsi[s]?.count ?? 1) - 1)) }
        }
    }
}

/// Un numero scritto e non ancora confermato. Prima di qualunque comando («Salva», «Avanti», «Fatta») si manda: se si aspettasse la chiusura
/// della tastiera, arriverebbe dopo.
@MainActor enum Scrittura {
    private static var sospesa: (() -> Void)?
    static func aspetta(_ fn: @escaping () -> Void) { sospesa = fn }
    static func conferma() { let fn = sospesa; sospesa = nil; fn?() }
}
/// Chiude la tastiera.
@MainActor func fineScrittura() { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }

private struct SchermoAcceso: ViewModifier {
    let si: Bool
    func body(content: Content) -> some View {
        content.onAppear { UIApplication.shared.isIdleTimerDisabled = si }.onDisappear { UIApplication.shared.isIdleTimerDisabled = false }.onChange(of: si) {
            UIApplication.shared.isIdleTimerDisabled = si
        }
    }
}

/// Il contenuto di una pagina, uguale nella pila e nei fogli.
struct Corpo: View {
    let p: Json
    let istanza: String
    let foglio: Bool
    var radice = false
    @Binding var titoloSotto: Bool
    @Environment(Regia.self) private var regia

    var body: some View {
        if !p.esiste {
            Color.clear.frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if p["genere"] == "seduta" {
            SedutaVista(p: p, istanza: istanza)
        } else {
            ScrollViewReader { s in
                ScrollView {
                    VStack(alignment: .leading, spacing: Misura.tra) {
                        testa.id("cima")
                        if p["schede"].esiste { SchedeInterne(s: p["schede"], istanza: istanza) }
                        Blocchi(blocchi: p["blocchi"])
                    }
                    .padding(.horizontal, Misura.bordo).padding(.top, foglio ? 8 : radice ? 4 : 0).padding(.bottom, 32)
                    .frame(maxWidth: 700).frame(maxWidth: .infinity)  // su iPad il testo non si allarga oltre la lettura comoda
                }
                .scrollDismissesKeyboard(.interactively)
                // `fondo`: la decisione della pagina (Avanti, Approva) resta sotto il pollice mentre si legge
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    if p["fondo"].esiste {
                        Blocchi(blocchi: p["fondo"]).padding(.horizontal, Misura.bordo).padding(.vertical, 10).frame(maxWidth: 700).frame(maxWidth: .infinity)
                            .background(.bar)
                    }
                }
                .onChange(of: p["cima"]) { s.scrollTo("cima", anchor: .top) }
                .overlay(alignment: .bottom) { if !foglio, !p["fondo"].esiste { Velo() } }
            }
        }
    }
    @ViewBuilder private var testa: some View {
        if radice {
            if let o = p["occhiello"].testo ?? p["sotto"].testo { Text(o).font(.subheadline.weight(.medium)).foregroundStyle(Color.testo2) }
        } else if !foglio, !p["compatto"].acceso {
            VStack(alignment: .leading, spacing: 2) {
                if let o = p["occhiello"].testo { Text(o).font(.subheadline.weight(.semibold)).foregroundStyle(Color.testo2) }
                Text(p["titolo"].testo ?? "").font(.system(.largeTitle, design: .rounded).weight(.bold)).fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                if let s = p["sotto"].testo { Text(s).font(.subheadline).foregroundStyle(Color.testo2) }
            }
            .background(GeometryReader { g in Color.clear.onChange(of: g.frame(in: .global).maxY < 100) { titoloSotto = $1 } })
        } else if let s = p["sotto"].testo {
            Text(s).font(.subheadline).foregroundStyle(Color.testo2)
        }
    }
}

/// Tema chiaro: il testo che scorre dietro la barra in vetro si legge a metà e disturba. Una sfumatura leggera lo spegne; nel tema scuro non serve.
private struct Velo: View {
    @Environment(\.colorScheme) private var schema
    var body: some View {
        if schema == .light {
            LinearGradient(colors: [Color.fondo.opacity(0), Color.fondo.opacity(0.9)], startPoint: .top, endPoint: .bottom).frame(height: 28)
                .background(alignment: .top) { Color.fondo.opacity(0.9).frame(height: 160).offset(y: 28) }.allowsHitTesting(false).accessibilityHidden(true)
        }
    }
}

/// Le viste sorelle in testa a una scheda (Mese, Settimana, Elenco…).
private struct SchedeInterne: View {
    let s: Json
    let istanza: String
    @Environment(Regia.self) private var regia
    var body: some View {
        let v = s["voci"].lista; let attiva = v.indices.first { s["attiva"].intero == $0 || (s["attiva"].testo != nil && v[$0]["id"] == s["attiva"]) } ?? -1
        Picker("Vista", selection: Binding(get: { attiva }, set: { if v.indices.contains($0), let h = v[$0]["href"].testo { regia.sorella(istanza, h) } })) {
            ForEach(v.indices, id: \.self) { Text(v[$0]["etichetta"].testo ?? "").tag($0) }
        }
        .pickerStyle(.segmented).controlSize(.large)
    }
}

// MARK: - Fogli e avvisi

/// Un livello di fogli: ognuno apre il successivo. L'avviso in basso si vede solo sul livello più alto.
struct Strati: ViewModifier {
    let livello: Int
    @Environment(Regia.self) private var regia
    private var inSeduta: Bool {
        guard livello == 0, let p = regia.percorsi[regia.scheda]?.last else { return false }; return regia.pagine[p.id]?["seduta"]["viva"].acceso ?? false
    }
    func body(content: Content) -> some View {
        content
            // in seduta la zona in basso è dei comandi della serie: l'avviso scende dall'alto e non li copre
            .overlay(alignment: inSeduta ? .top : .bottom) {
                if let t = regia.toast, regia.fogli.count == livello {
                    Avviso(t: t, dallAlto: inSeduta).padding(inSeduta ? .top : .bottom, inSeduta ? 56 : livello == 0 ? 64 : 12)
                }
            }
            .animation(.snappy(duration: 0.25), value: regia.toast)
            .sheet(
                item: Binding(
                    get: { regia.fogli.indices.contains(livello) ? regia.fogli[livello] : nil }, set: { if $0 == nil { regia.chiudiFogli(da: livello) } })
            ) { f in
                VistaFoglio(f: f).modifier(Strati(livello: livello + 1)).environment(regia).preferredColorScheme(regia.schema).tint(.testo)
            }
    }
}

private struct Avviso: View {
    let t: Toast
    var dallAlto = false
    @Environment(Regia.self) private var regia
    var body: some View {
        HStack(spacing: 12) {
            Text(t.testo).font(.subheadline.weight(.medium)).frame(maxWidth: .infinity, alignment: .leading)
            if let e = t.etichetta { Button(e) { regia.toccaToast() }.font(.subheadline.weight(.bold)).foregroundStyle(Color.gym).frame(minHeight: 44) }
        }
        .padding(.horizontal, 18).frame(minHeight: 52).vetro(RoundedRectangle(cornerRadius: 26, style: .continuous)).padding(.horizontal, 14)
        .transition(.move(edge: dallAlto ? .top : .bottom).combined(with: .opacity)).accessibilityElement(children: .contain)
        .task(id: t.id) {
            UIAccessibility.post(notification: .announcement, argument: t.testo); try? await Task.sleep(for: .seconds(t.azione == nil ? 3 : 7))
            if !Task.isCancelled { regia.togliToast(t) }
        }
    }
}

private struct VistaFoglio: View {
    let f: Foglio
    @Environment(Regia.self) private var regia
    var body: some View {
        switch f.genere {
        case .pagina: FoglioPagina(f: f)
        case .scelta(let m): Scelta(f: f, m: m)
        case .spiega(let m): Spiegazione(m: m)
        case .recupero:
            let i = String(f.id.split(separator: "#").first ?? "")
            RecuperoGrande(r: regia.pagine[i]?["seduta"]["recupero"] ?? .nullo).environment(\.tocca, Tocca { regia.tocca(i, $0, $1) })
        }
    }
}

private struct FoglioPagina: View {
    let f: Foglio
    @Environment(Regia.self) private var regia
    @State private var sotto = false
    @State private var prima: Json?
    var body: some View {
        let p = regia.pagine[f.id] ?? .nullo; let protetto = p["guardia"].acceso && toccato(p)
        NavigationStack {
            Corpo(p: p, istanza: f.id, foglio: true, titoloSotto: $sotto).background(Color.fondo)
                .navigationTitle(p["titolo"].testo ?? "").navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        let a = p["annulla"].testo ?? "chiudi"
                        Button {
                            protetto ? esci() : regia.chiudiFogli(da: indice)
                        } label: {
                            if a == "chiudi" { Image(systemName: "xmark").fontWeight(.semibold) } else { Text(a) }
                        }.tint(.testo).accessibilityLabel(a == "chiudi" ? "Chiudi" : a).accessibilityIdentifier("chiudi-foglio")
                    }
                    ToolbarItemGroup(placement: .confirmationAction) {
                        ForEach(p["azioni"].voci) { a in
                            Button {
                                regia.tocca(f.id, a.j["azione"].testo ?? "", nil)
                            } label: {
                                if let i = a.j["icona"].testo { Icona(nome: i) } else { Text(a.j["testo"].testo ?? "") }
                            }.tint(.testo).accessibilityLabel(a.j["nome"].testo ?? "")
                        }
                        if p["fatto"].esiste {
                            Button(p["fatto"]["etichetta"].testo ?? "Salva") {
                                fineScrittura(); regia.tocca(f.id, p["fatto"]["azione"].testo ?? "", nil)
                            }.fontWeight(.semibold).tint(.gym).accessibilityIdentifier("salva")
                        }
                    }
                }
        }
        .environment(\.tocca, Tocca { regia.tocca(f.id, $0, $1) }).environment(\.spiega, Spiega { regia.spiega($0, $1) })
        .presentationDetents(f.piccolo ? [.medium, .large] : [.large]).presentationDragIndicator(.visible).presentationCornerRadius(34)
        .interactiveDismissDisabled(protetto)
        .onChange(of: p, initial: true) { if prima == nil, p.esiste { prima = Self.valori(p["blocchi"]) } }
    }
    private var indice: Int { regia.fogli.firstIndex(of: f) ?? regia.fogli.count }
    private func toccato(_ p: Json) -> Bool { prima.map { $0 != Self.valori(p["blocchi"]) } ?? false }
    private func esci() {
        Finestre.domanda([
            "titolo": "Uscire senza salvare?", "testo": "Le modifiche fatte qui andranno perse.", "ok": "Esci senza salvare", "annulla": "Resta qui",
            "pericolo": true
        ]) { if $0 { regia.chiudiFogli(da: indice) } }
    }
    /// La pagina senza i numeri dei comandi, che cambiano a ogni disegno: serve solo a capire se l'utente ha cambiato qualcosa.
    static func valori(_ j: Json) -> Json {
        switch j {
        case .lista(let l): .lista(l.map(valori))
        case .oggetto(let o): .oggetto(o.filter { !["azione", "applica", "perche", "apri", "chiudi", "sposta", "aperto"].contains($0.key) }.mapValues(valori))
        default: j
        }
    }
}

private struct Scelta: View {
    let f: Foglio
    let m: Json
    @Environment(Regia.self) private var regia
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(m["titolo"].testo ?? "").font(.title3.weight(.bold)).accessibilityAddTraits(.isHeader)
                    if let t = m["testo"].testo { Text(t).font(.subheadline).foregroundStyle(Color.testo2) }
                }.padding(.horizontal, 4)
                Lista(b: [
                    "righe": .lista(
                        m["voci"].lista.map { v in
                            [
                                "titolo": v["etichetta"], "icona": v["icona"], "pericolo": v["pericolo"], "tinta": v["pericolo"].acceso ? "pericolo" : "altro",
                                "azione": .testo(String(v["valore"].intero ?? 0)), "freccia": false
                            ]
                        })
                ])
            }
            .padding(Misura.bordo).padding(.top, 14)
        }
        .scrollBounceBehavior(.basedOnSize).background(Color.fondo).environment(
            \.tocca, Tocca { i, _ in regia.risposta(f, Double(i).map(Json.numero) ?? .nullo) }
        )
        .presentationDetents(m["voci"].lista.count > 7 ? [.large] : [.medium, .large]).presentationDragIndicator(.visible).presentationCornerRadius(34)
    }
}

private struct Spiegazione: View {
    let m: Json
    @Environment(\.dismiss) private var chiudi
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(m["testi"].testi, id: \.self) { Text($0).font(.body).fixedSize(horizontal: false, vertical: true) }
                }.frame(maxWidth: .infinity, alignment: .leading).padding(20)
            }
            .background(Color.fondo).navigationTitle(m["titolo"].testo ?? "").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button {
                        chiudi()
                    } label: {
                        Image(systemName: "xmark").fontWeight(.semibold)
                    }.accessibilityLabel("Chiudi").accessibilityIdentifier("chiudi-foglio")
                }
            }
        }
        .presentationDetents([.medium, .large]).presentationDragIndicator(.visible).presentationCornerRadius(34)
    }
}
