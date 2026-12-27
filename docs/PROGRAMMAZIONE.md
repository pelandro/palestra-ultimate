# Programmazione adattiva: come decide l'app

Questo documento spiega **come** l'app propone serie, ripetizioni, carichi e variazioni, e da dove viene ogni numero.
Il codice sta in `public/js/core/`: `carichi.js`, `volume.js`, `progressione.js`, `fase.js`, `prestazione.js`, `superset.js`,
`prescrizione.js`, `qualitaProgramma.js`, `durata.js`, `adattamento.js`, `alternative.js`, `qualitaAtletiche.js` e `generatore.js`, con tutte le
soglie in `parametri.js`. Nessuna di queste funzioni scrive nei dati: restituiscono proposte da mostrare; solo l'utente le applica.

L'idea di fondo: l'app **non genera schede a caso**. Calcola ciò che si può calcolare dai dati reali (sedute svolte, test,
calendario), lo mostra con il perché, e lascia le decisioni all'utente. Quando i dati non bastano, lo dice.

## Serie e volume

- Una **serie di lavoro** è una serie fatta, non annullata, di una seduta completata o parziale. Il **riscaldamento**
  (serie segnata «Riscaldamento») non è mai lavoro: non entra in volume, record, massimali stimati, carichi riproposti né nei
  conteggi «serie fatte».
- **Previste e svolte** si tengono separate: le previste vengono dalla scheda (e dai giorni scelti), le svolte dalle sedute.
- **Unilaterali**: nelle prescrizioni nuove le serie sono **per lato** (3 serie = 3 per gamba = 6 righe nei dati, Dx e Sx a turno).
  Le prescrizioni scritte prima della 0.6 non hanno il segno «per lato» e contano le righe, come sempre. Per il volume, due righe
  (Dx e Sx) sono una serie per lato.
- **Una serie unilaterale comprende Dx e Sx insieme** (0.13.0, `core/lati.js`): in seduta è **una riga, un pannello e un solo «Fatta»**
  («Serie 1 di 3 · Dx e Sx»), con carico e ripetizioni uguali per i due lati. «Valori diversi per Dx e Sx» mostra i due lati
  separati (si apre da solo se i valori sono già diversi). Nei dati nulla cambia: ogni lato resta una riga (`side`), legata all'altra
  dal campo facoltativo `coppia`, quindi volume, record, storico, backup e CSV contano come prima. Le sedute già iniziate, senza
  `coppia`, si riconoscono a due a due (righe 1-2, 3-4…); una serie con un lato solo fatto resta a righe separate. «Aggiungi serie»,
  «Togli questa serie», «Annulla» e «Segna non fatta» agiscono sulla serie intera. Le prescrizioni vecchie (senza «per lato») non
  si accoppiano. Nel conteggio della seduta (`1/6 serie`) Dx + Sx sono una serie; per il volume restano una serie per lato.
- **Riscaldamento** (0.13.0): si **aggiunge** con «Aggiungi riscaldamento» (dalla 0.59.0 lo stesso comando propone la rampa, quando ha senso, o una serie con il carico scelto da te; anche più volte, ognuna con il suo carico: la nuova parte dai
  valori dell'ultimo riscaldamento, o vuota la prima volta) e sta in testa all'esercizio, nell'ordine in cui si fa. **Non toglie mai
  serie di lavoro**: prima della 0.13.0 un tasto nel pannello trasformava una serie di lavoro in riscaldamento, e la scheda ne perdeva una.
  Ora quel tasto non c'è; un riscaldamento messo per sbaglio si riporta tra le serie di lavoro con «Non è un riscaldamento».
- **Volume per muscolo, un conteggio solo** (0.62, `contaMuscoli` in `core/muscoli.js`): una serie vale 1 per i muscoli che allena
  direttamente e `volume.pesoIndiretto` per quelli coinvolti. È lo stesso numero nella scheda, in Progressi, nei controlli, nel
  resoconto e nella richiesta a Claude; prima c'erano due conteggi (dirette e indirette, oppure pesate) che potevano dare risposte
  diverse. Si vede anche il volume **per capacità** (forza, potenza, pliometria, core, prevenzione…) e i **contatti pliometrici**
  (ripetizioni di salto su tutte le righe).
- **Controlli** (segnalazioni, non divieti): troppi esercizi dello stesso movimento nella stessa seduta, salti dopo la forza
  pesante, contatti pliometrici alti, serie dei lavori principali fuori dalla fascia 3–5, capacità senza nessun lavoro diretto,
  salto brusco del volume rispetto alle ultime settimane (solo con dati reali). Il volume «giusto» per gruppo non esiste nelle
  fonti: l'app non lo dichiara.

## Serie differenziate (0.49)

Una prescrizione può avere le **ultime serie più leggere** (per esempio 1 × 3 a RPE 8 e poi 3 × 5 al 90%) e/o l'**ultima serie
libera** (quante ripetizioni riescono con buona tecnica). È una **scelta applicata**: l'app non le propone da sola.

- Nei dati `sets` resta il **totale** delle serie; i campi facoltativi sono `leggere: { sets, repsMin, repsMax, pct }` (serie
  leggere comprese nel totale, al `pct` % del carico della pesante, tra `serie.leggeraPctMin` e `serie.leggeraPctMax`) e
  `ultimaLibera`. Volume, durata, superset e schede già salvate non cambiano; nessun cambio di `FORMATO`.
- In seduta le righe portano `leggera` o `libera`. Il carico della pesante passa alle leggere in percentuale, arrotondato al
  salto dell'attrezzo; un carico scritto a mano non si sovrascrive.
- **Progressione, ultimo carico usato e domanda sulla fatica guardano solo le serie pesanti**: saltare le leggere (per
  tempo) non ferma la progressione. L'ultima serie libera non entra nella media dello sforzo.
- Cambiando il numero di serie restano le pesanti e si tolgono (o aggiungono) le leggere; in una giornata alleggerita si tolgono
  prima le leggere e niente serie libera; sostituendo un esercizio restano le serie non ancora svolte.
- Valgono per gli esercizi con carico e ripetizioni (`ultimaLibera` anche per quelli a sole ripetizioni). **Le piramidi
  crescenti non sono coperte.**

## Controllo della scheda

Un solo controllo di qualità (`controlliProgramma` in `qualitaProgramma.js`) vale per le schede scritte a mano (editor, «Controlla la scheda»),
per quelle salvate (dettaglio della scheda), per le bozze della creazione guidata e per le proposte di Claude: nessuna ha sconti.
Ogni voce ha:

- un **livello**: *importante* (la scheda così non si può fare come scritta: giorno senza seduta possibile, attrezzo che manca,
  esercizio che hai scelto di evitare), *avviso* (probabile incongruenza: seduta troppo lunga, forza pesante il giorno prima di una
  partita, livello tecnico alto per un principiante) o *suggerimento* (una possibilità di miglioramento: equilibrio spinta/tirata,
  prevenzione assente in settimana, priorità poco allenata);
- il **perché**, la **provenienza** (documento di partenza con il punto MB, oppure «scelta applicata») e una **soluzione concreta**
  (per esempio le alternative con l'attrezzatura che hai, o che cosa togliere per stare nel tempo);
- se la cosa può essere voluta, una frase che lo dice (una scheda solo per la parte alta, per esempio).

Un controllo si può **ignorare con un motivo** (almeno qualche parola): resta nell'elenco «ignorati», con il motivo, e si ripristina
quando si vuole (`repo.ignoraControllo`, campo facoltativo `controlliIgnorati` sulla scheda, senza nuova versione). I controlli sono
segnalazioni, mai divieti: si può salvare una scheda con avvisi aperti.

Che cosa si controlla: giorni (seduta senza giorno, due sedute lo stesso giorno, giorni oltre quelli disponibili), attrezzatura,
esercizi da evitare, livello tecnico rispetto all'esperienza, ordine della seduta (core pesante prima dei lavori principali, MB16),
durata stimata, equilibrio tra spinta e tirata e tra ginocchio e anca (rapporto oltre `qualita.squilibrioRapporto`, con almeno
`qualita.squilibrioMinSerie` serie), priorità allenate e frequenza della forza (`qualita.frequenzaForza`, MB32), forza per le gambe
con almeno `qualita.seduteGambe` sedute (due esposizioni, una di ginocchio e una d'anca; solo per chi gioca o punta sulla forza), prevenzione almeno
`qualita.prevenzioneSettimana` volta a settimana (MB38), forza pesante o salti lo stesso giorno del campo (meno di `qualita.oreDistanzaCampo`
ore, MB35) o entro `qualita.orePrimaGara` ore da una partita (MB25), gambe pesanti in giorni consecutivi e le segnalazioni sul volume.

Dalla 0.53 anche: muscoli dell'obiettivo sotto `qualita.coperturaPct` del riferimento (solo con un obiettivo dichiarato); volume di
riferimento che non può entrare nel tempo indicato (con `qualita.secondiSerie` per ogni serie che manca); muscoli molto sopra il volume
abituale; esercizi quasi uguali in giorni consecutivi; stesso muscolo con almeno `qualita.serieDistretto` serie in due giorni
consecutivi; più cose che aumentano insieme (sedute, serie, lavoro fuori dalla palestra). Sono scelte applicate.

Per proporre un aumento, la progressione richiede allenamenti distinti e confronta le serie svolte sia con la prescrizione storica sia con quella attuale. Se la stessa seduta contiene più voci dello stesso esercizio, il confronto le lascia fuori. La stima del massimale usa una sola stima per allenamento, dalla serie migliore tra tutte le sue voci. Un carico pari o inferiore al passo di regolazione non produce un consiglio numerico di riduzione.

## Durata stimata

`durataSeduta` (`durata.js`) somma riscaldamento (`durata.minutiRiscaldamento`, MB16), lavoro (ripetizioni × `durata.secondiRipetizione`
oppure la durata scritta), preparazione di ogni serie, recuperi scritti (o quello predefinito delle impostazioni) e cambi di esercizio.
Nei lavori unilaterali il lavoro raddoppia (due lati) ma il recupero no; in superset c'è un recupero per giro, il più lungo. I tempi medi
sono **scelte applicate**: la stima serve a capire se una seduta sta nel tempo disponibile, non a cronometrare. Se una seduta supera i
minuti del profilo, `proposteRiduzione` dice che cosa togliere per primo: esercizi complementari che non allenano una priorità, poi una
serie dai complementari prioritari, poi una serie dai principali sopra il minimo (`volume.serieMinPrincipale`). **Mai la prevenzione.**
Sono proposte: le applica l'utente.

**I tuoi tempi (0.63, `ritmo.js`).** La stima usa tempi medi, ma c'è chi ci mette un quarto in più e chi un quinto in meno. Per ogni
seduta svolta si divide il tempo vero (con la seduta aperta) per la stima delle serie **fatte**. Dopo `durata.minSedute` sedute utili la
**mediana** delle ultime `durata.sedutePersonali` corregge ogni durata prevista: schede, Oggi, creazione guidata, settimana diversa,
«Ho poco tempo», controlli e richiesta a Claude (tutti con `repo.tempi()`, quindi lo stesso numero ovunque). Non si usano le sedute
inserite in un altro giorno, quelle con meno del `durata.quotaSerie`% delle serie e quelle con una durata poco credibile (sotto il
`durata.rapportoMinPct`% o oltre il `durata.rapportoMaxPct`% della stima: di solito dimenticate aperte). Il numero si ricalcola ogni
volta, non si salva, e la spiegazione della durata dice di quanto è stata corretta e su quante sedute. Limiti: scelte applicate.

## Prescrizione per scopo e contesto

Quando si aggiunge un esercizio a una scheda, `prescrizioneConsigliata` (`prescrizione.js`) parte dalla proposta del catalogo e la adatta:

- **esperienza** (dal profilo): da principiante RPE al massimo `prescrizione.rpeMaxPrincipiante` e al massimo
  `prescrizione.serieMaxPrincipiante` serie nei lavori principali (MB32); un esercizio di livello tecnico alto riceve un avviso;
- **fase** del profilo: «In stagione» una serie in meno (`prescrizione.riduzioneSerieStagione`, minimo 2): scelta applicata ispirata al mantenimento con meno volume e intensità mantenuta (MB22, MB36: calciatori, trasferimento all'Ultimate non stabilito);
- **priorità**: una serie in più (`prescrizione.seriePriorita`, al massimo 5) negli esercizi che allenano una priorità (`qualitaAtletiche.js`);
- **gara vicina** (fase del calendario «avvicinamento» o «settimana di gara»): serie ridotte di `prescrizione.riduzioneVolumeGaraPct`%
  mantenendo carico e ripetizioni (taper, MB36), tranne la prevenzione;
- **potenza con carico**: serie × ripetizioni entro `prescrizione.ripetizioniMaxPotenza` (MB32).

Ogni modifica ha il suo motivo con la fonte, visibile nell'editor in «Perché questi numeri», e un'affidabilità complessiva
(«documento» o «orientativo»). I valori restano modificabili.

## Profilo strutturato

Campi facoltativi nuovi del profilo, controllati nel core (`validaProfilo`): `priorita` (fino a `PRIORITA_MAX` tra forza, potenza,
velocità, frenata, resistenza, prevenzione, massa e mobilità), `giorniCampo` e `giorniPartita` (giorni della settimana) ed
`eserciziEvitati` (ID del catalogo: non vanno alla richiesta per Claude e il controllo di qualità li segnala). Nessun cambio di formato.

**Lavori fatti altrove** (0.24.0, `fattoAltrove`: `sprint`, `mobilita`). È una dichiarazione dell'utente, mai dedotta; senza di essa
non cambia nulla. Con `sprint` si escludono lo sprint di accelerazione (pattern `sprint`) e gli sprint ripetuti; con `mobilita` la
categoria mobilità (`giaFattoAltrove` in `core/profile.js`). Gli esercizi esclusi non entrano nella creazione guidata (nemmeno come
variante di un altro posto), non vanno in `allowedExercises` della richiesta per Claude e non contano nel tempo; i posti del modello
che li prevedono (`accelerazione`, `sprint`, `mobilita`) non si riempiono. Le priorità servite altrove (`PRIORITA_ALTROVE`: velocità e
resistenza con gli sprint, mobilità con la mobilità) non si segnalano come «non allenate» e il «Perché così» dice che restano
affidate a ciò che si fa fuori. Salti, frenate e cambi di direzione non sono compresi: restano in palestra. Una scheda che contiene
comunque un lavoro di questo tipo riceve un suggerimento ignorabile (`altrove:`). Il tempo della seduta continua a contare il
riscaldamento generico (`durata.js`), perché non è un esercizio della scheda.

## Alternative tipizzate

`alternativeTipizzate` (`alternative.js`) divide le alternative di un esercizio per tipo: **molto simile** (equivalenti del catalogo),
**più facile** (regressione), **più difficile** (progressione), **stesso schema** (stesso movimento e, nei salti, stesso piano),
**stessa capacità** (stessa categoria, famiglia e piano), **con altra attrezzatura** e **più leggera** (per una limitazione dichiarata:
sempre senza diagnosi). Si escludono gli esercizi da evitare e, se l'attrezzatura è indicata, quelli che non si possono fare.
La sostituzione in seduta e «Aggiungi alternativa» nell'editor usano lo stesso ordine (`preferitiPerSostituzione`).

## Creazione guidata (motore di creazione)

«Crea con la guida» (`obiettivi.js`, `muscoli.js`, `generatore.js`, `ui/guidata.js`) è facoltativa e non usa l'AI. Produce una
**bozza** che si apre nell'editor normale, dove si cambia tutto prima di salvarla. Le fonti nuove sono in
`docs/kit/06_motore_schede_fonti.md` (MB41–MB49, abstract verificati); ciò che le fonti non dicono è dichiarato **scelta applicata**.

**Questionario adattivo.** Poche domande, tutte facoltative, in cinque passi (Obiettivo, Sport e stagione, Tempo, Esperienza,
Attenzioni) con l'avanzamento visibile, Indietro e Avanti; poi tutte le risposte insieme, ognuna con «Modifica», prima della bozza.
Se il profilo ha già obiettivo principale, sport, sedute, minuti ed esperienza si parte dalle risposte (non si richiede ciò che si
sa). Le risposte partono dal profilo e lo aggiornano solo con «Salva le risposte nel profilo» (si salvano solo le risposte cambiate,
con `repo.saveProfile`). Ogni domanda decide qualcosa:

| Domanda | Che cosa decide |
|---|---|
| Obiettivo principale (`obiettivoPrimario`) | volume di riferimento, ripetizioni, sforzo, recuperi, metodo di progressione |
| Obiettivi secondari (`obiettiviSecondari`, fino a 2) | metà del volume di riferimento (`dose.secondarioPct`) |
| Capacità su cui insistere (`priorita`) | un posto e una serie in più dove servono |
| Sport (`sport`) | salti, frenate, sprint e prevenzione per chi corre solo con uno sport di campo; senza sport di campo il controllo di copertura per l'Ultimate non compare |
| Fase della stagione (`faseStagione`, nascosta senza sport) | mantenimento in stagione e in pausa (MB43), sforzo limitato in pausa |
| Giorni di campo e di partita (nascosti senza sport di campo) | giorni delle sedute: niente forza pesante o salti nelle 48 ore prima di una partita, niente gambe pesanti il giorno prima del campo |
| Sedute, minuti, giorni disponibili | struttura della settimana, quanto lavoro entra, distribuzione |
| Esperienza (`esperienzaPalestra`) | livello degli esercizi e metodo di progressione |
| RPE e ripetizioni in riserva (`familiaritaRpe`, chiesta solo con un po' di esperienza) | sforzo come obiettivo o solo come guida |
| Zone delicate (`zoneDelicate`) | a parità di scopo si preferiscono esercizi che le caricano meno; quelli che le caricano molto si segnalano (mai una diagnosi) |

Una domanda nascosta non decide nulla (il suo valore nel profilo resta, ma la bozza non lo usa). Il riepilogo mostra ogni dato con
l'**origine**: dichiarato, misurato, stimato, scelta dell'app (valore predefinito) o mancante. Il sesso non si chiede: le differenze di
adattamento relativo tra uomini e donne sono piccole o nulle (MB48). Massimali e test non decidono la bozza (il carico si propone in
seduta, `carichi.js`).

**Attributi degli esercizi** (`muscoli.js`, ricavati dal catalogo senza cambiarne gli ID): muscoli allenati direttamente e
indirettamente (da movimento, gruppo e piano, con eccezioni per esercizio), monoarticolare o multiarticolare, fatica (alta, media,
bassa), tipo di contrazione, zone caricate.

**Mappa dei muscoli** (0.41.0, `muscoliPerMappa`, `livelliMuscoli`, `ui/mappaMuscoli.js`): una sagoma davanti e dietro disegnata in
SVG, senza immagini esterne. Nella pagina dell'esercizio colora i muscoli diretti (pieni) e indiretti (tenui e tratteggiati) di
`muscoliDi`; per salti, frenate, sprint, equilibrio e lanci, che non hanno volume per muscolo, usa una classificazione **indicativa**
(scelta applicata, dichiarata sotto la mappa) che non entra mai in volume, controlli o creazione; mobilità e condizionamento non hanno
mappa. Nell'Analisi della scheda colora le serie frazionarie della settimana tipo (`volumeFrazionario`) in `mappa.livelli` gradini
rispetto al muscolo con più serie: è un modo di disegnare i numeri (sempre scritti accanto), non un giudizio né un confronto con il
riferimento. In Progressi → Riepilogo (0.42.0, «Muscoli allenati», `muscoliSvolti`) la stessa mappa disegna le serie di lavoro
**svolte** nel periodo, con lo stesso conteggio frazionario: solo sedute svolte (delle parziali le serie fatte), mai il riscaldamento,
nei lavori unilaterali una serie per lato. Descrive ciò che è registrato: nessun «muscolo da allenare», nessun recupero o prontezza
stimati per muscolo.

**Volume per muscolo.** Si conta in serie **frazionarie**: 1 per i muscoli diretti, `volume.pesoIndiretto` per gli indiretti (MB41);
una serie unilaterale vecchia (senza `perLato`) vale metà. Il riferimento minimo a settimana (`volumeRiferimento`) dipende
dall'obiettivo: massa `dose.ipertrofiaMin` (MB32) o `dose.ipertrofiaAllenato` con almeno un anno di esperienza (scelta); forza e
forma `dose.forzaEsposizioni` × `dose.forzaSerieEsposizione` per gambe e parte alta; sport e potenza lo stesso per le gambe e metà
per la parte alta; in stagione o in pausa non oltre `dose.mantenimentoSerie` (MB43). È un **minimo orientativo**, non un obbligo, e
non conta il lavoro in campo.

**Strutture a confronto (0.53).** Le distribuzioni della settimana sono dati (`strutture.js`): corpo intero, parte alta e bassa, miste,
spinta/tirata/gambe, con una versione per la massa e una per chi gioca. Il motore le riempie tutte quelle con il numero di sedute
giusto e le confronta con criteri in ordine, mai con un punteggio: (1) meno problemi importanti, sedute nel tempo e posti riempiti;
(2) meno serie mancanti ai muscoli dell'obiettivo; (3) meno conflitti con campo e partite; (4) più esercizi della scheda attuale; (5)
meno lavoro perso se si salta una seduta (**ipotesi dell'app**); (6) meno esercizi diversi. Le quote si guardano a scalini di
`motore.confrontoPassoPct`. Con le stesse serie una divisione vale l'altra (MB42): per questo decidono cose pratiche. La bozza si spiega in tre
righe (perché questa struttura, che cosa riceve più lavoro, che cosa resta sotto) e mostra fino a `motore.struttureAlternative`
«Altre strutture», ognuna con che cosa cambia.

**Cinque o sei sedute (0.53).** Fino a `motore.seduteSenzaStoria` per chiunque; fino a `motore.seduteMassime` solo senza sport di campo,
con almeno un anno di esperienza e se la mediana delle ultime settimane è di almeno quattro sedute svolte. Se se ne chiedono di
più, il riepilogo lo dice.

**Volume abituale (0.53, `sostenuto.js`).** Mediana delle serie per muscolo nelle ultime `sostenuto.settimane` settimane complete (almeno
`sostenuto.minSettimane` con sedute svolte), calcolata ogni volta e mai salvata. Una scheda nuova non parte oltre
`volume.saltoSettimana` volte quel volume (mai sotto `dose.mantenimentoSerie`): il riferimento pieno resta scritto accanto. È una
descrizione di ciò che si è fatto, non una capacità di recupero.

**Identità degli esercizi (0.53, `identita.js`).** Direzione di spinte e tirate (orizzontale, inclinata, sopra la testa; orizzontale,
verticale), funzione (principale, sviluppo, rifinitura), lavoro in allungamento, stabilità richiesta, fatica generale, esercizi di
ripiego e un ordine curato a mano per ogni posto. Sono giudizi del catalogo (scelte applicate): servono a scegliere e a spiegare,
mai a vietare. I posti di spinta e tirata chiedono una direzione: prima una scheda per la massa poteva avere due spinte sopra la
testa e nessuna panca.

**Esercizi obiettivo (0.53).** Fino a `dose.eserciziObiettivo` esercizi in cui si vuole migliorare (`eserciziObiettivo` nel profilo,
facoltativo): primo lavoro di forza della seduta, in due sedute, con ruolo principale se multiarticolari. Se l'attrezzo manca o
l'esercizio è tra quelli da evitare, il «Perché così» lo dice.

**Selezione senza punteggi.** Per ogni posto i candidati (attrezzatura, esercizi da evitare, livello massimo per esperienza) si
ordinano con criteri in ordine, dove il primo che distingue decide: esercizio obiettivo; per chi inizia e per la forza principale lo stesso esercizio già scelto in un'altra seduta (0.61.0); non già nella scheda né di ripiego; non carica
una zona delicata; allena direttamente un muscolo ancora sotto il riferimento; nella direzione del posto; del nucleo per l'Ultimate se
lo sport è di campo; movimento dinamico prima della tenuta isometrica (MB50); già nella **scheda attuale** (continuità); adatto
alla funzione del posto; per la massa, non un secondo lavoro molto faticoso dello stesso tipo; per chi gioca, nel posto
ischiocrurali prima il Nordic (MB13, MB38); preferito; livello più vicino a quello adatto all'esperienza (a pari distanza il più
semplice, salvo la forza principale di chi ha almeno un anno di esperienza); per chi inizia, meno equilibrio richiesto; per la massa,
accessori che lavorano in allungamento (preferenza leggera); del catalogo prima dei personali; ordine curato. **Il nome non decide
mai** (0.53: prima a parità di criteri vinceva l'ordine alfabetico, e bastava rinominare un esercizio per cambiare scheda). Se due
esercizi sono pari su tutto, «Cambia» lo dice. «Altri esercizi» ruota le scelte. **L'ordine dei criteri è una scelta applicata.**

**Ordine e prescrizione.** Ordine del documento di partenza (salti e potenza, forza principale, una gamba, parte alta, core,
prevenzione: MB16). Gli esercizi nei posti di forza principale sono `ruolo: 'principale'`. Lo scopo di ogni esercizio
(`scopoEsercizio`) dà ripetizioni, sforzo e recupero (`SCOPI` in `prescrizione.js`): forza `scopo.forzaRepsMin`–`scopo.forzaRepsMax`
a `scopo.forzaRpe` con `scopo.forzaRecuperoSec`; massa `scopo.ipertrofiaRepsMin`–`scopo.ipertrofiaRepsMax` a `scopo.ipertrofiaRpe`
(`scopo.ipertrofiaRpeIsolamento` per i monoarticolari) con `scopo.ipertrofiaRecuperoSec` o `scopo.isolamentoRecuperoSec`. Mai il
cedimento come regola (MB7, MB33). Con obiettivo principale forza le spinte e le tirate con carico che non sono il lavoro
principale vanno nella fascia moderata (scelta dell'app). In pausa lo sforzo non supera `stagione.rpeMaxPausa`.

**Revisione del motore (0.61.0, `docs/kit/09`, confronto in `docs/CONFRONTO_SCHEDE.md`).** Dieci cambi, misurati sulle stesse 242
schede prima e dopo:

- **Salti**: una scheda nuova parte con salti fino al livello `plio.livelloPartenza`, anche per chi ha anni di palestra; i più difficili
  entrano solo se sono nella scheda attuale, tra i preferiti o tra gli esercizi obiettivo (MB62).
- **Prevenzione secondo la fase**: fuori stagione e in preparazione (e se la fase non è indicata) adduttori, ischiocrurali ed equilibrio
  o atterraggi in `motore.prevenzioneSedute` sedute, da `motore.prevenzioneSerieBreve` serie; in stagione e in pausa una volta (MB63).
  La seconda volta entra solo nel tempo che resta, togliendo al massimo la terza serie ai lavori di contorno; se non ci sta, il «Perché
  così» propone di farla nel riscaldamento in campo.
- **Forza**: 2–3 serie per seduta sui lavori principali, fino a `motore.forzaSerieUnica` se il movimento compare in una seduta sola. Chi
  chiede forza ripete **lo stesso** squat e lo stesso stacco in due sedute, una pesante e una moderata; con obiettivo principale forza
  anche la panca con il bilanciere, che diventa un lavoro principale (MB64).
- **Chi inizia**: stessi esercizi ripetuti nella settimana (con 3 sedute la terza è uguale alla prima, `giorniInizio`), `motore.serieInizio`
  serie nei lavori complementari, niente trazioni alla sbarra se c'è un'altra tirata, RPE al massimo quello dei principianti anche in
  prevenzione e core (MB65). Ripetere gli esercizi è una scelta di buon senso.
- **Massa insieme allo sport**: niente posti fissi per braccia e spalle. Gli esercizi si aggiungono dove il volume manca, prima petto,
  dorsali e gambe, poi le braccia, finché c'è tempo. Se restano minuti, polpacci in piedi (MB68) e core.
- **Petto e dorsali di chi gioca**: riferimento di almeno `dose.minimoMuscolo` serie (MB64).
- **Età** (dal profilo, facoltativa): sotto `eta.adulto` anni la scheda ricorda l'adulto competente e chi inizia fa 6–8 ripetizioni
  (MB66); da `eta.anziano` anni equilibrio in 2 sedute, squat con salita veloce a RPE `eta.salitaVeloceRpe`, esercizi stabili, salti solo
  facili e solo per chi gioca (MB67).
- **Ciò che manca si dice**: sprint in campo, attività aerobica per chi cerca salute (MB69), supervisione, parere del medico.

**Metodo di progressione** (`metodoProgressione`): mantenimento in stagione o in pausa (MB43); lineare per chi inizia o non ha
indicato l'esperienza, con ripetizioni fisse `metodo.repsLineareForza` o `metodo.repsLineareIpertrofia` (MB44); ondulata con almeno un
anno di esperienza, obiettivo di forza o atletico e almeno 2 sedute (seconda seduta dello stesso movimento a
`scopo.moderataRepsMin`–`scopo.moderataRepsMax`, MB44); altrimenti doppia progressione. In tutti i casi il carico sale solo con la
regola delle 2 sedute (`progressione.js`): mai aumenti automatici a ogni seduta.

**Caviglia e sprint (0.23.0, `docs/kit/07`).** Per chi gioca uno sport di campo i modelli da 2, 3 e 4 sedute mettono
l'**equilibrio su una gamba** una volta a settimana, a inizio seduta (MB53: nel calcio gli esercizi di equilibrio riducono le
distorsioni; nell'Ultimate c'è solo uno studio piccolo sull'equilibrio). Con una seduta sola si aggiunge fino a
`motore.cavigliaSedute` solo se c'è tempo, altrimenti il «Perché così» propone di farlo nel riscaldamento in campo: non si toglie
altro lavoro. La priorità velocità aggiunge lo **sprint di accelerazione** (10–20 m, una ripetizione per serie con recupero
completo) in al massimo `dose.forzaEsposizioni` sedute: l'accelerazione migliora correndo veloce, con o senza slittino (MB52); la
dose è orientativa. Senza priorità velocità non si propone: l'allenamento di campo contiene già molti sprint.

**Fase della stagione stimata.** Se l'utente non indica la fase e pratica uno sport di campo, la si stima dal calendario
(`gareVicine` in `fase.js`): tornei o partite nei prossimi `motore.stagioneFuturaGiorni` giorni e anche negli ultimi
`motore.stagionePassataGiorni` = «in stagione», solo in arrivo = «preparazione», nessuna = mancante. Il riepilogo la dichiara
«stimato» con il numero di gare, la spiegazione dice come cambiarla; la risposta dell'utente ha sempre la precedenza.
Se in calendario non ci sono gare vicine, la stima viene dai **mesi della stagione** del profilo (`mesiStagione`, facoltativo,
`faseDaMesi` in `fase.js`): in uno di quei mesi «in stagione», se uno di quei mesi comincia entro `motore.stagioneFuturaGiorni`
giorni «preparazione», altrimenti «fuori stagione». Serve alle stagioni a blocchi (per esempio un campionato in autunno e uno
in primavera, con la pausa d'inverno): una fase scritta a novembre non resta valida a gennaio. Una risposta dichiarata che il
calendario o i mesi contraddicono **non si cambia**: si segnala nel riepilogo e nel «Perché così» («se è cambiata, aggiorna la
risposta»); «fuori stagione» e «pausa» sono compatibili. Le gare in calendario vincono sui mesi perché sono date vere. Nella
richiesta a Claude i mesi vanno con il profilo (regola 21). Non c'è una fase «pausa» stimata: dopo la fine della stagione la
scelta tra recupero e lavoro di base resta all'utente.

**Correzioni automatiche** (ognuna scritta nel «Perché così»): con obiettivo forza e almeno 2 sedute, forza a dominante di ginocchio
e d'anca in almeno `dose.forzaEsposizioni` sedute (MB32); prevenzione per chi corre una volta a settimana; serie aggiunte dove un
muscolo è sotto il riferimento, prima ai complementari e monoarticolari, fino a `dose.serieMaxComplementare` per esercizio e
`dose.serieMaxMuscoloSeduta` per muscolo e seduta, mai alla prevenzione, mai oltre il tempo; con obiettivo massa un esercizio in più
per il muscolo scoperto; equilibrio tra spinta e tirata e tra ginocchio e anca e serie fuori fascia con lo stesso controllo di qualità
delle schede manuali, al massimo `motore.iterazioniCorrezione` passaggi. Anche le serie per riequilibrare restano **nel tempo
disponibile** (0.23.0): prima facevano togliere polpacci e spalla per una quarta o quinta serie di stacco; lo squilibrio che resta si
vede nei controlli, come segnalazione.

**Superset automatici** (0.23.0, MB55). Il motore abbina in coppia **solo lavori complementari compatibili** (le regole di
`compatibili()`, sezione «Superset»), preferendo spinta e tirata e poi l'esercizio più vicino nell'ordine della seduta. Non abbina
mai i lavori principali, i salti, la potenza, lo sprint, l'equilibrio su una gamba e la mobilità. solo se lo si chiede (`superset: true`) e c'è esperienza; **di default solo se la seduta non sta nel tempo** (per tutti), prima di
togliere lavoro: le sedute non si accorciano da sole (0.24.0). Per chi inizia gestire due esercizi insieme è una cosa in più da imparare. Dopo ogni aggiunta, taglio o sostituzione le coppie si rifanno da capo e
si ricontrollano con `normalizza` (una coppia non più valida si scioglie, mai un blocco). Il tempo risparmiato resta alla scheda
(volume di riferimento, caviglia, prevenzione), sempre entro i minuti. Il «Perché così» elenca le coppie e dice che la seduta si
sente più faticosa; nell'editor si separano con l'interruttore. Il modello a 2 sedute per chi gioca ha ora anche i **polpacci**
nella seconda seduta (posto facoltativo: tendine d'Achille e corsa, MB51).

**Superset per il volume (0.53).** Con obiettivo massa e almeno un anno di esperienza, se un muscolo resta sotto il riferimento perché
manca il tempo, i superset compatibili si usano prima di rinunciare alle serie (MB55), solo nelle sedute che lavorano quel muscolo.

**Tempo** (ordine rivisto nella 0.61.0; è una scelta applicata). Per stare nei minuti, nell'ordine: superset compatibili; posti
facoltativi che non servono a priorità od obiettivi, poi gli altri tenendone uno; meno serie a core, spalla e monoarticolari; quarta e
quinta serie dei principali; meno serie agli altri; salti fino a `plio.serieMinTempo` serie; prevenzione fino a
`motore.prevenzioneSerieBreve`; principali fino al minimo. Solo dopo esercizi interi: il core che c'è anche in un'altra seduta, i muscoli già
coperti, l'unico core, il resto. **Mai l'ultima spinta né l'ultima tirata della settimana** (`motore.minimoSpintaTirata`), mai la
prevenzione, mai una priorità o un esercizio obiettivo. Solo nelle sedute brevissime (sotto la mezz'ora circa) può uscire uno dei due
lavori pesanti per le gambe. La serie in più della priorità alla prevenzione non vale più delle serie dei lavori principali (0.43.0). Se
non basta lo dice. Alla fine i minuti rimasti si usano di nuovo per prevenzione, salti e volume.
Nel «Perché così» i tagli sono sommati per esercizio («con 2 serie in meno») e i nomi delle sedute sono quelli finali, dopo il
riordino per giorno.

**Giorni.** Si provano tutte le combinazioni dei giorni disponibili e si sceglie con un confronto in ordine: meno sedute pesanti o
esplosive il giorno della partita o nelle 48 ore prima; meno gambe pesanti il giorno del campo o prima; meno gambe in giorni
consecutivi; sedute più distanziate. Ciò che resta inevitabile finisce nei controlli.

**Interfaccia.** Riepilogo dei dati con origine; bozza con focus di ogni seduta e durata stimata; «Cambia» su ogni esercizio
(alternative con lo stesso posto e gli stessi filtri, fino a `motore.alternativePosto`); «Altri esercizi»; volume per muscolo con
stato (✓ raggiunto, ▲ sotto, colore e forma); metodo di progressione; correzioni; zone delicate; controlli. **Le sostituzioni fatte a
mano restano** anche dopo «Altri esercizi» o dopo aver cambiato una risposta; quelle non più valide si dichiarano. La bozza dichiara
i posti non riempiti invece di inventare.

**Limiti dichiarati.** Nessuna fonte dice come combinare più obiettivi, quale volume sia ottimale per livello, quale ordine di criteri
usare o quanti esercizi mettere per seduta: sono scelte applicate. Le evidenze sull'Ultimate sono indirette (altri sport di squadra:
MB43, MB46). La velocità del bilanciere si conosce solo se l'utente filma la serie; la creazione guidata non la usa.

### Muscoli da far crescere o da mantenere (0.64)

Nel profilo e nella creazione guidata si possono indicare, senza obbligo, fino a `priorita.muscoliMax` muscoli da far crescere e quelli che basta mantenere (`core/priorita.js`, `volumeRiferimento` in `core/obiettivi.js`). Sono **scelte applicate**: le ricerche dicono che più serie fanno crescere di più e che poche serie bastano a mantenere (MB41, MB43), non quanto spostare da un muscolo all'altro.

- **Riferimento.** Un muscolo scelto ha quello della massa (`dose.ipertrofiaAllenato`, per chi inizia `dose.ipertrofiaMin`); se la massa è già l'obiettivo principale sale a `priorita.crescitaConMassa` e gli altri scendono a `dose.ipertrofiaMin`. Un muscolo da mantenere non supera `dose.mantenimentoSerie`.
- **In stagione** può ancora crescere (`dose.ipertrofiaMin`), se tempo e partite lo permettono: gli altri restano al mantenimento. **In pausa** niente crescita.
- **Da dove viene il tempo.** Prima le serie in più di chi resta comunque al proprio riferimento, poi il posto di **un** esercizio di contorno. Mai salti, priorità, esercizi obiettivo, prevenzione di ischiocrurali e adduttori; un principale solo se l'utente ha detto che quei muscoli basta mantenerli.
- **Mai togliere senza dare.** Se nessun muscolo scelto ci guadagna, o le sedute supererebbero il tempo, la bozza resta quella di prima e lo dice.
- **Che cosa cambia, a parole.** La bozza confronta le serie con la stessa scheda senza la scelta: «Quadricipiti da 9 a 12 serie a settimana. In cambio…». Gli obiettivi che si toccano (gambe e campo, crescita e velocità, stagione, tempo) si spiegano dietro un tocco; i minuti in più che servirebbero sono provati davvero (`priorita.minutiProva`), non stimati.
- Le serie per le gambe scelte (da `priorita.serieGambeCariche` in su nella stessa seduta) vanno, se si può, lontano dal campo.

### Migliora questa scheda (0.64)

`core/migliora.js` parte dalla scheda che c'è: sedute, giorni e lavori principali restano, e si propongono al massimo `migliora.cambiMax` cambi, in quest'ordine:

1. esercizi che non si possono fare (attrezzatura) o da evitare, cambiati ovunque con lo stesso;
2. esercizi in calo: una serie in meno;
3. sedute oltre il tempo: una serie alla volta dai complementari, poi un complementare intero, prima dove il muscolo resta coperto. Se non basta, si dice che serve una scheda pensata per quel tempo;
4. muscoli da far crescere sotto il riferimento, poi muscoli dell'obiettivo quasi scoperti: al massimo `migliora.serieCrescita` serie a settimana per volta, nello stesso tempo. Prima di `migliora.attesaGiorni` giorni lo stesso muscolo non ne riceve altre;
5. esercizi fermi: il passo della diagnosi dello stallo;
6. serie mai finite o esercizi che di solito si sostituiscono.

**Ogni cambio si prova prima di mostrarlo**: entra solo se risolve ciò che promette, non allunga una seduta oltre il tempo (o oltre quanto durava già) e non apre controlli importanti o avvisi nuovi. Un esercizio cambia una volta sola. Con una gara vicina o in pausa niente lavoro in più. Se non c'è nulla da migliorare lo si dice: «tienila così».

Ogni cambio porta motivo, dati usati, affidabilità e che cosa sposta (serie per muscolo e minuti). Applicando nasce una versione nuova. «Annulla» la toglie se non è ancora stata usata (`repo.annullaVersione`); più tardi si torna indietro da Storia → «Torna a questa versione» (`repo.ripristinaVersione`: una versione nuova uguale a quella vecchia; le modifiche fatte dopo non contano più nelle decisioni).

## Adattamento della scheda intera

`adattamentoScheda` (`adattamento.js`, card «Andamento della scheda» nel dettaglio) guarda le ultime `adattamento.settimane` settimane
e propone, senza applicare nulla:

- **aderenza** sotto `adattamento.aderenzaBassaPct`% (con almeno `adattamento.minSedutePreviste` sedute previste): una scheda più
  sostenibile (meno sedute o più brevi), **mai** di recuperare le sedute saltate;
- **durata** reale in mediana oltre il `adattamento.durataOltrePct`% del tempo disponibile: accorciare dai complementari;
- **stalli** diffusi (almeno `adattamento.quotaStalliPct`% dei principali): rivedere il blocco, partendo da recupero e carico del campo;
- **settimana più leggera** solo se almeno `adattamento.segnaliConcordi` segnali vanno nella stessa direzione (sforzo alto diffuso,
  stalli, carico di Ultimate più alto del solito). Lo scarico **non è automatico**: le ricerche non ne fissano frequenza e durata (MB37);
- **gara vicina**: ridurre il volume mantenendo i carichi (MB36).

Una seduta sola non fa scattare nulla; i segnali descrivono ciò che è registrato, non ne spiegano la causa.

## Settimana diversa (0.55)

`core/settimana.js`, `ui/settimana.js`. Quando una settimana ha meno giorni, meno tempo, una gara o un rientro, l'utente tocca i giorni
disponibili e i minuti; l'app mostra la settimana adattata e **che cosa cambia**, e la applica solo con «Applica».

- **La scheda non si tocca**: la settimana modificata è un record a parte (`kv`, `settimana-<scheda>-<lunedì>`, nessun cambio di
  formato) che vale dal giorno scelto alla domenica. Le sedute tengono i loro ID; quelle svolte copiano la prescrizione adattata
  (`adattamento: 'settimana'`). Annullarla riporta la scheda; le sedute già fatte restano.
- **Priorità** (scelta applicata): lavoro pesante dei principali, anche con 2 serie (MB20) → prevenzione se si gioca → potenza e
  salti se il campo non li dà già → complementari. Con meno sedute si tengono quelle i cui principali coprono più famiglie (gambe,
  spinta, tirata) e si porta dalle altre ciò che manca; un esercizio portato (`daSeduta`) continua la propria storia di carichi.
- **Il tempo**: superset tra complementari compatibili, meno serie complementari, meno complementari, poi meno serie principali (non
  sotto `volume.serieMinPrincipale` finché si può). Una seduta non dura mai più del solito per recuperare quella persa.
- **Quanto lavoro**: «Più leggera» fa circa metà delle serie con gli stessi carichi; è già scelta prima di un torneo (MB36) e si può
  togliere. Dopo una pausa di `rientro.giorni` giorni si propone circa `rientro.seriePct`% delle serie la prima settimana e
  `rientro.serieDopoPct`% la seconda.
- **I giorni**: gambe pesanti e salti fuori dalle `qualita.orePrimaGara` ore prima di una gara e, se si può, dalle
  `settimana.oreDopoTorneo` dopo un torneo; poi lontano dal campo e non in giorni consecutivi; poi il giorno della scheda.
- Le serie perse **non si accumulano** e non si recuperano la settimana dopo.
- Con una partita o un torneo nei giorni scelti o poco dopo (`fase.giorniSettimanaGara`), anche di campionato, i **salti si dimezzano** (stessa intensità) e il resto resta com'è.

## Le prossime settimane (0.65)

`core/orizzonte.js`, approvato dall'utente. Tre domande, sempre con una proposta e mai con una modifica automatica. La scheda non si tocca: al massimo nasce una «settimana diversa» o si sposta una seduta.

**Come sistemare i giorni attorno a una gara** (`orizzonte`). Questa settimana e le due dopo. Il tipo si decide in ordine: gara (torneo o priorità «Principale»), rientro da un torneo, partita, avvicinamento, normale. Una gara «Secondaria» non cambia nulla.

- *Gara*: circa metà delle serie con gli stessi carichi (come nella «settimana diversa»), giorno prima libero, gambe e salti lontani dalla gara. Prima i giorni in cui puoi; un altro giorno solo se così si salva una seduta, e si dice «se riesci».
- *Partita e rientro*: si sposta al massimo una seduta, nella stessa settimana. Se il giorno nuovo ha un altro problema (campo lo stesso giorno, gambe due giorni di fila) non si sposta: «tienila leggera».
- *Avvicinamento*: solo un'indicazione. *Normale*: niente.
- Una settimana già modificata non si ripropone, salvo che resti una seduta troppo vicina alla gara.
- Si vede nel Calendario (solo se c'è qualcosa di diverso dal solito), nella pagina della gara e, negli ultimi giorni, in Oggi al posto del consiglio generico.

**Che cosa resta scoperto saltando una seduta** (`conseguenzeSalto`). Si sommano le serie già fatte e quelle delle sedute rimaste. Un muscolo è scoperto se gli resta meno di metà di ciò che era previsto e meno del mantenimento.

- Se il resto copre, l'app dice che non c'è niente da recuperare.
- Altrimenti può proporre uno o due scambi: un esercizio importante al posto di uno o due complementari. Le serie non superano quelle che escono, il tempo resta nei minuti del profilo, i muscoli già coperti restano coperti, prevenzione, potenza e principali non escono.
- Con «Stanchezza», «Dolore o disagio» o «Partita o torneo» non si propone lavoro. Vicino a un torneo nemmeno.
- Se poi togli l'esito «saltata», lo scambio si annulla da solo (`scelte.salto`).
- «Va bene così» è sempre una risposta giusta: con una seduta a settimana la forza si mantiene (MB43).

**Dove spostare una seduta** (`giorniPerSpostare`). I prossimi 14 giorni in ordine: lontano dalle gare, giorno libero, niente campo lo stesso giorno né gambe consecutive, niente campo il giorno dopo, stessa settimana, giorno disponibile, vicinanza. È un ordine, non un punteggio, e nessun giorno è vietato.

Limiti: le 48 ore (MB25) sono la pratica dei tecnici, non una soglia sperimentale; le 72 ore dopo un torneo e il giorno libero prima sono scelte dell'app. L'app non prevede come starai.

## La scheda nel tempo: stagione, esperienza, stalli (0.68)

Revisione chiesta dall'utente: la scheda deve cambiare con senso, seguendo gli studi, anche dopo mesi. Metodo: un anno intero simulato in cui l'atleta accetta **ogni** proposta, confrontando la scheda con `docs/ricerca` ogni quattro settimane. Che cosa non andava e che cosa cambia:

| Difetto trovato | Che cosa dicono gli studi (`docs/ricerca`) | Regola |
|---|---|---|
| Cambiando fase nel profilo la scheda restava uguale | in stagione si mantiene con poche serie e carico invariato (`stag-mantenere`), pochi salti | `core/adattaFase.js`, «Scheda da stagione» |
| Una serie aggiunta contro uno stallo veniva tolta dal blocco seguente | uno stimolo va tenuto per settimane prima di giudicarlo (`prog-stallo`) | «Di solito ne fai 3 su 4» conta solo le sedute dopo l'aumento |
| I lavori di forza scivolavano da 3–6 a 6–12 ripetizioni | la forza massima chiede carichi alti (`forza-carico`) | `altraFascia` torna da dove era partita; `ritornoAllaForza` dopo un blocco |
| Serie in più oltre il tempo della seduta e oltre 20 a settimana per muscolo | rendimenti decrescenti (`massa-volume`) | `postoPer`: prima di aggiungere una serie si guarda se c'è posto |
| Chi iniziava restava «principiante» per sempre | con dosi minime si cresce molto il primo anno, poi meno (`prog-stallo`) | «Non sei più all'inizio» |
| Al rientro si toglieva solo una serie | 50–60% delle serie la prima settimana, 75% la seconda (`stag-rientro`) | `statoRientro` in `core/settimana.js` |

**La stagione** (`cambioStagione`). Un solo cambio per tutta la scheda, dentro «Migliora questa scheda», in Oggi quando la fase cambia e in «Che cosa vuoi cambiare?». Mai da solo.

- *In stagione*: `prescrizione.riduzioneSerieStagione` serie in meno ai lavori di forza (minimo `volume.serieMinPrincipale`), stessi carichi e ripetizioni; i salti cresciuti tornano verso `plio.contattiSettimanaMin` contatti; la prevenzione resta. I muscoli da far crescere scelti da te non calano.
- *Fuori stagione e preparazione*: tornano le serie tolte e, se ci sta, la seconda seduta di prevenzione.
- *Pausa*: sforzo fino a `stagione.rpeMaxPausa`.
- Ogni ritocco è provato: resta fuori se allunga la seduta oltre il tempo, apre un problema o porta un muscolo sotto il riferimento.
- **Per quale fase è fatta la scheda?** L'ultimo passaggio applicato, oppure la fase del profilo quando è nata (o quando l'hai riscritta a mano). Senza una fase, né scelta né ricavata dal calendario, non si propone nulla. Il registro della versione porta il campo facoltativo `stagione`.
- In stagione e in pausa restare uguali è l'obiettivo: niente proposte contro lo stallo, salvo per i muscoli da far crescere. I cali si segnalano sempre. Nemmeno le schede nuove aggiungono serie di forza per le priorità in stagione: annullavano la riduzione.

**L'esperienza** (`cambioLivello`). Con `esperienza.giorni` giorni dalla prima seduta e almeno `esperienza.settimane` settimane con una seduta svolta: sforzo fino a `scopo.forzaRpe`, una fascia al posto delle ripetizioni fisse, una serie in più dove il volume è basso e c'è tempo. Il profilo passa a «1–3 anni» solo applicando il cambio, e «Annulla» rimette anche quello.

**Dopo una pausa**. Due settimane come foglio sopra la scheda: circa `rientro.seriePct`% delle serie (i principali ne tengono di più), poi `rientro.serieDopoPct`%, poi la scheda. Si propone, non si applica da sola.

Limiti: tetti, percentuali e soglie di pratica sono scelte applicate ispirate agli studi, non limiti dimostrati. L'atleta della simulazione è inventato: serve a trovare incoerenze, non a prevedere quanto si migliora. Con poco tempo alcuni muscoli restano sotto il riferimento.

**Prove**. `tests/adattaFase.test.js`, `tests/anno.test.js`, `tests/settimana.test.js`.

## Richieste a parole (0.67)

«Che cosa vuoi cambiare?» (da Oggi e dalla scheda, solo nell'app nativa). `core/richieste.js`, approvato dall'utente. Dalle parole a **una delle azioni che l'app sa già fare**: nessuna intelligenza artificiale, nessuna rete, il testo non si salva (salvo se scegli di metterlo nella richiesta per Claude).

**Tre esiti possibili**

- **Un'azione**: si apre la sua proposta, con che cosa cambia prima di applicarla e «Annulla» dopo.
- **Una domanda**, solo quando la frase è ambigua e le risposte portano a scelte diverse. «Ho 45 minuti» vale per oggi, per questa settimana o sempre?
- **La richiesta per Claude** con le tue parole, quando non si capisce o si chiedono più di `richieste.insiemeMax` cose insieme. Fino a quel numero l'app chiede da quale partire.

| Che cosa si dice | Che cosa si apre |
|---|---|
| «Voglio far crescere i quadricipiti», «meno petto» | `miglioraScheda` con `solo`: soltanto quei muscoli, e la scelta nel profilo |
| «Ho un torneo» | la settimana della gara (`orizzonte`); se la gara non è in calendario, la pagina per aggiungerla |
| «Ho soltanto 45 minuti» | «Ho poco tempo» in seduta, la settimana diversa, oppure la scheda più corta |
| «Mantenere la forza senza arrivare stanco alle partite» | domanda: la settimana della gara, giorni lontani dalle partite, settimana più leggera o scheda da stagione |
| «Questo esercizio non mi piace», «togli il curl» | sostituzione per motivo o esercizio tolto, ovunque compaia, con l'anteprima |
| «Renderla più efficace» | «Migliora questa scheda» |
| «Posso solo martedì e giovedì» | settimana diversa oppure giorni della scheda |
| «Sono fermo in panca», «è troppo facile» | Progressione |
| «Mi fa male il ginocchio» | gli esercizi che caricano di più quella zona, per cambiarne uno: nessuna diagnosi, e si parla solo di quello |
| «Sono malato», «la palestra è chiusa», «parto per due settimane» | «Sono fermo», con il motivo e la data già scritti (0.71) |
| «La palestra non ha il bilanciere», «in hotel» | «Altra palestra» sulla prossima seduta; con «da ora in poi» anche la scheda con quegli attrezzi |
| «Più recupero tra le serie», «meno serie di squat», «squat 5x5», «sposta lo stacco al giovedì», «sostituisci A con B» | l'anteprima di quella sola modifica, con gli effetti e «Annulla» |
| «Non riesco a fare le trazioni» | le versioni più facili di quell'esercizio |
| «Quanto carico metto?» | i dati dell'esercizio |
| «Più forza», «inizia la preparazione», «nuova scheda» | domanda: una bozza nuova con la guida già compilata, o tenere questa scheda |

**Regole**

- **Una modifica locale resta locale.** `solo` propone solo ciò che è stato chiesto. Misura: 432 richieste su 24 schede inventate, nessuna ha toccato altro o aperto un problema nuovo.
- Le negazioni si leggono per intero: «non mi alleno il venerdì» libera il venerdì, «troppo volume di gambe» lo riduce.
- «Meno petto»: una serie alla volta dai complementari, mai dai principali e mai sotto il mantenimento. Se non c'è altro da togliere lo si dice.
- Le sedute saltate non si recuperano: è scritto nella risposta.
- Un esercizio che torna in più sedute si cambia ovunque con lo stesso.

**Giorni della scheda** (`core/giorniScheda.js`). Cambiano solo i giorni. Criteri in ordine, gli stessi del controllo della scheda: partite, campo e gambe pesanti di fila, meno sedute spostate, più distanza. Con meno giorni delle sedute non si inventa: si propone una scheda pensata per quei giorni.

**Prove**. `tests/richieste.test.js` (frasi comuni, negazioni, richieste doppie) e `tests/quattordici.test.js`: i 14 scenari chiesti dall'utente e la modifica locale che resta locale.

## Sono fermo (0.71)

`core/fermo.js`. Quando non ti alleni per qualche giorno (malattia, viaggio, infortunio, altro) lo dici una volta sola, con il primo e l'ultimo giorno. In quei giorni le sedute e gli allenamenti di campo **non sono previsti**: non diventano sedute saltate, non pesano sulla costanza e Oggi non propone nulla sulla scheda. Al ritorno valgono le regole del rientro (`statoRientro`). Il motivo serve solo a te: nessuna diagnosi né consiglio medico. I periodi stanno nelle impostazioni (`ferme`, facoltativo), si correggono e si tolgono; ciò che hai già svolto non cambia.

## La seduta secondo «Come stai» (0.71)

`core/giornata.js`, deciso dall'utente. Se le sensazioni che scrivi oggi sono peggiori del **tuo** solito (mediana di `giornata.giorniSolito` giorni, con almeno `giornata.registrazioniMin` registrazioni) Oggi **chiede** se togliere una serie agli esercizi secondari.

- Conta solo una sensazione negativa anche in assoluto (`giornata.valoreBrutto`), e ne servono `giornata.sensazioniMin`; senza una storia ne servono `giornata.sensazioniSenzaStoria`.
- Principali, potenza, prevenzione e mobilità restano uguali, e così tutti i carichi. Vale solo per quella seduta; «No, resta così» è una risposta normale e non viene richiesta di nuovo.
- Nessun punteggio, nessuna somma, nessun dato dell'orologio. È una scelta applicata: le ricerche sull'autoregolazione non dimostrano questa dose precisa.

## Oggi sono in un'altra palestra (0.71)

`core/palestre.js`. Dici quali attrezzi ci sono: cambiano **solo** gli esercizi che lì non si possono fare, con il sostituto scelto dalle regole di «Sostituzione» (stesso lavoro, altro attrezzo) e le stesse serie. Se il catalogo non ha un sostituto l'esercizio si salta, e lo si dice. Ogni sostituto si può cambiare a mano prima di iniziare. La scheda non cambia e la seduta non entra nelle durate abituali. Le palestre si possono ricordare con un nome (`palestre` nelle impostazioni, facoltativo).

## La tua settimana (0.73)

`core/riepilogoSettimana.js`. Una pagina facoltativa (`riepilogoSettimana` nelle impostazioni, accesa se assente) che **descrive** la settimana: sedute svolte e previste, serie, tempo, attività; per ogni esercizio l'ultima volta della settimana accanto all'ultima di prima, con la stessa misura; le modifiche alla scheda. Prevenzione, core, mobilità e salti non si confrontano: lì restare uguali è normale.

- Nessun voto, nessuna causa, nessun recupero delle sedute saltate; la pagina dice che una settimana sola dice poco e rimanda all'andamento.
- **La proposta è una sola ed è quella che Oggi mostrerebbe comunque** (gara vicina o proposta sulla scheda): il riepilogo non ne crea di nuove. Se non c'è, dice «Niente da cambiare».
- In Oggi la riga compare la domenica, solo se non resta una seduta da fare, o il lunedì; un tocco la toglie.

## Velocità del bilanciere (0.74, consigli dalla 0.75)

Il telefono segue il disco nella ripresa e misura (`ios-nativa/Nucleo/.../Bilanciere`, metodo e precisione in `docs/ANALISI_VIDEO.md`); `core/velocita.js` conserva i numeri e li confronta. Dalla 0.75, su richiesta dell'utente, dalla misura nascono anche un consiglio sul peso e una lettura di come si muove il bilanciere. L'app **propone, non applica mai da sola**: un consiglio solo, con il perché, per le serie rimaste di oggi.

- **Quali esercizi**: bilanciere o trap bar con carico e ripetizioni (`misurabile`). Non le tenute, non la landmine (il bilanciere gira attorno a un punto), non i manubri.
- **Che cosa si salva**: un record per ripresa in `kv` (`vel-<momento della ripresa>`, `tipo: 'velocita'`), solo numeri: velocità media e massima, corsa, durate, spostamento di lato, differenza dalle altre ripetizioni, punto più lento, carico, serie, disco, fotogrammi al secondo, qualità, difetti, margine. Rimisurare la stessa ripresa aggiorna il record; una misura eliminata non torna da sola; il record resta anche se il filmato si cancella. Nessun cambio di `FORMATO`.
- **Quale velocità conta** (`grandezza`): la massima nei lavori di potenza, la media negli altri.
- **Riassunto**: la ripetizione più veloce, l'ultima e il calo tra le due. Le ripetizioni in cui il disco era coperto si vedono ma non contano; se è coperta l'ultima, il calo non si calcola.
- **Il proprio solito** (`confrontoVelocita`): la mediana degli ultimi `velocita.giorniSolito` giorni con lo stesso esercizio e lo stesso peso. Se quel peso non è mai stato misurato, la propria linea tra carico e velocità, mai oltre i carichi già provati. Sotto `velocita.differenza` (`velocita.differenzaPicco` per la massima), o sotto l'errore delle riprese se è più grande, si dice «come al solito». Le riprese «scarse» non entrano, e nemmeno quelle di un'altra **variante** (maniglie alte o basse, bilanciere alto o basso: `stessoModo`): la corsa cambia, e con lei la velocità.
- **Nessun massimale**: le stime dalla velocità sbagliano in media del 9,8% e tendono a essere troppo alte (Greig 2023, `velocita1rm` nella banca dati). Nemmeno le ripetizioni «rimaste»: gli studi si contraddicono.

### Il consiglio dalla velocità

`core/consiglioVelocita.js`. Mette insieme quattro indizi, in ordine di peso, e decide **solo quando non si contraddicono**:

1. **le ripetizioni e la fatica** della serie, con le regole che c'erano già (`core/correzioneSerie.js`): ciò che l'utente ha segnato vale più di ciò che ha contato il video;
2. **la velocità rispetto al proprio solito** con lo stesso peso;
3. **la fascia media degli studi** per lo scopo della serie;
4. **come si è mosso il bilanciere**: se la corsa si accorcia o la strada non è dritta, il peso non sale.

| Che cosa si vede | Che cosa si propone |
|---|---|
| più veloce del solito, con almeno `velocita.giorniMin` giorni di confronto o con la fatica che lo conferma | un passo in più |
| più veloce della fascia **e** fatica bassa | un passo in più |
| più lento del solito, prima volta | stesso peso, `velocita.recuperoExtraSec` secondi di recupero in più, rimisura |
| ancora più lento, o più lento con fatica alta | un passo in meno |
| ripetizioni sotto la fascia prevista | un passo in meno, qualunque sia la velocità |
| velocità e fatica dicono cose opposte | stesso peso, e lo si spiega |
| fastidio segnato, gara vicina, rientro, salto di peso troppo grande | mai un aumento |

- **Un passo al giorno.** Se dopo un aumento il bilanciere rallenta, si propone di tornare al peso di prima. Il consiglio si applica con un tocco e si annulla. La scheda e il carico della volta dopo non cambiano: si riparte dal peso scritto (`corretta.da`).
- **Una proposta sola**: se c'è il consiglio dal video, la correzione dopo la prima serie non parla.
- **La volta dopo** (`core/progressione.js`): se per ripetizioni si potrebbe salire ma l'ultima volta il bilanciere andava chiaramente più piano del solito, si aspetta; se peso e ripetizioni sono fermi ma il bilanciere sale più veloce, non è uno stallo.
- **La velocità conta solo se si spinge sempre con la massima intenzione**: l'app lo ricorda nel «Perché?».

**Le fasce per scopo.** Lo scopo viene dalla prescrizione (le stesse fasce della creazione guidata). Da ripetizioni e sforzo si ricava la percentuale del massimale, dalla percentuale la velocità media pubblicata (`core/velocitaRiferimento.js`: Thompson 2025, Gantois 2023, Kasovic 2019, Weakley 2026). Per lo squat, per esempio, 3–6 ripetizioni a RPE 8 corrispondono a circa 0,45–0,55 m/s e 8–12 a circa 0,6–0,7 m/s. Per la girata conta la massima: circa 1,8–2,2 m/s. **Sono medie di altre persone** e cambiano molto (8–28% nello squat, Thompson 2021): da sole non cambiano mai il peso, e dove non esistono valori affidabili (per esempio stacco rumeno e hip thrust) il confronto è solo con sé stessi.

**Il calo nella serie** si legge secondo lo scopo e consiglia ripetizioni, mai un obbligo: esplosività oltre `velocita.caloPotenza`%, forza oltre `velocita.caloForza`%, massa sotto `velocita.caloMassa`%. Fonti: Hickmott 2022, Jukic 2023, Włodarczyk 2021 e Zhang 2026 (`vbtautoreg`, `velocita`, `vbtsalto` nella banca dati).

**Quanto sbaglia.** Prova su atleti **simulati** (squat all'80%, variazione normale tra un giorno e l'altro; `tests/consiglioVelocita.test.js` ne tiene fermi i limiti): se la forza è quella di sempre il consiglio di cambiare peso arriva nel 2–5% dei casi; se è salita dell'8% propone di salire in circa 8 casi su 10 con la fatica segnata e in circa 6 su 10 senza; se è scesa dell'8% propone di scendere in circa 5–6 casi su 10. Nel verso sbagliato quasi mai (meno di 1 su 200). Senza fatica e senza giorni di confronto non propone aumenti.

### Come si muove il bilanciere

`core/esecuzione.js`. Queste voci guardano **solo il bilanciere**. Ogni voce è «regolare» o «da guardare», con che cosa provare: niente voti e niente percentuali di «esecuzione corretta».

- **Quanto sale dritto**: lo spostamento orizzontale in centimetri, a confronto con la verticale che il telefono conosce dalla gravità. Si segnala oltre `esecuzione.scartoPct`% della corsa (mai sotto `esecuzione.scartoCm` cm) in almeno una ripetizione ogni `esecuzione.unaOgni`. Se capita più di rado resta «regolare», ma la frase dice in quale ripetizione. Vale per squat, stacchi e scrollate. Nella panca, sopra la testa e nella girata una curva è normale: il numero si mostra, senza dire che è sbagliato.
- **Ripetizioni uguali**: quanto la strada di una ripetizione si scosta da quella delle altre.
- **Corsa**: se si accorcia nella serie, o se oggi è più corta del solito. In quel caso il peso non sale: con meno strada sembra più facile.
- **Discesa** che sfugge nell'ultima ripetizione; non negli stacchi, dove il peso si riappoggia.
- **Punto più duro**: solo un'informazione.

**Il corpo** (0.76, solo app nativa, `docs/ANALISI_VIDEO.md`) aggiunge osservazioni su profondità, busto, anche e ginocchia: stime da una fotocamera sola, confrontate con la serie stessa. **Non cambiano mai il consiglio sul peso né la scheda.** Dove dicono la stessa cosa del bilanciere (per esempio la corsa che si accorcia) vale il bilanciere, che è in centimetri.

Se il telefono non era di lato, si è mosso, o il filmato viene da un'altra app (senza la verticale), ciò che non si può dire non si dice. **Negli studi non esiste un numero di centimetri «giusto»**: le soglie sono scelte del progetto, più larghe dell'errore di misura. I fotogrammi di partenza affiancati mostrano la posizione del corpo a ogni ripetizione.

## Memoria: che cosa è successo e che cosa preferisci (0.66)

`core/memoria.js`, approvato dall'utente. L'app usa ciò che è già registrato: niente di nuovo da scrivere. Ogni cosa imparata si vede e si toglie.

**Com'è andata dopo un cambio** (`esitiModifiche`, in Progressione → «Dopo i cambi»). Per i cambi di serie, ripetizioni, recupero ed esercizio nei lavori di forza si confronta il periodo prima con quello dopo, con lo stesso andamento e lo stesso margine usati ovunque.

- Se ne parla dopo `memoria.giorniEsito` giorni, con almeno `memoria.sedute` sedute. Il periodo dopo finisce al cambio seguente, a una pausa lunga o dopo `memoria.giorniDopo` giorni.
- Risposte possibili: salito, uguale, sceso, «non si capisce», presto, pochi dati. Dopo 4 settimane «non si capisce» è la risposta più comune ed è giusta: con atleti inventati che non cambiano, l'app dice «salito» o «sceso» per sbaglio nel 3–9% dei casi.
- Dice che cosa è successo, **mai** che è merito o colpa del cambio.
- Se dopo è sceso si può rimettere com'era, solo quando tornare indietro **non aggiunge lavoro**. Se un esercizio cala subito dopo un cambio, è la prima proposta.
- Una serie in più o una fascia diversa già provate senza risultati non sono di nuovo la prima proposta: si passa al passo seguente.

**Preferenze imparate** (Profilo → Impostazioni). Lo stesso cambio rifiutato `memoria.rifiuti` volte in giorni diversi, nell'ultimo anno, non torna. «Non mi piace», scelto sostituendo un esercizio nella scheda, vale subito. È un rifiuto chiudere la proposta in Oggi, oppure spegnere un cambio in «Migliora» e nel «Nuovo blocco» mentre si applica il resto.

- Valgono allo stesso modo in Oggi, Progressione, «Migliora», nuovo blocco, sostituzioni, creazione guidata e richiesta a Claude.
- Valgono solo per le proposte: l'utente può sempre scegliere quell'esercizio. Una scelta aperta (preferito, esercizio obiettivo, esercizio già nella scheda) vince su una imparata.
- **Non si spengono**: calo, troppa fatica, fastidi, gare, consigli senza una modifica (`chiaveDecisione` non dà una chiave).
- Accettare un cambio cancella i suoi rifiuti; «Annulla» rimette tutto com'era.

**Esercizi che con te salgono** (`rispostaEsercizi`). L'ultimo anno a periodi separati: «bene» se è salito in almeno `memoria.periodiMin`, «poco» se in almeno altrettanti non è mai salito. Nella creazione guidata è un criterio dopo i preferiti, a parità di funzione, e il «Perché così» lo dice. Un periodo solo non basta: la risposta si ripete solo in parte (Räntilä 2025, `docs/ANALISI_INTELLIGENZA.md`, fonte 9). **Senza storico la bozza non cambia.**

**Confronto tra due schede** (Progressi → Confronta → Schede). Ognuna con le sue sedute, anche se le date si toccano. Descrive differenze, mai quale scheda è «migliore».

Nei dati: `rifiuti` e `preferenzeImparate` nelle impostazioni, facoltativi e nel backup. Tutti i numeri sono scelte del progetto.

## Salti nella settimana (0.57)

Fonti: `docs/kit/08` (MB56–MB57) e `docs/kit/09` (MB62). Nessuno studio stabilisce una dose ideale: fascia, passi e tetti sono **scelte applicate**.

- **Contatti**: serie × ripetizioni dei lavori pliometrici (`contattiSettimana`); i salti fatti in campo non si contano.
- **Partenza**: la creazione guidata porta i salti tra `plio.contattiSettimanaMin` e `plio.contattiSettimanaMax` a settimana muovendo prima le ripetizioni dei salti facili (fino a `plio.ripetizioniPartenza`) e poi le serie, nei limiti di seduta e di tempo, e lo dice nel «Perché così» (anche quando il tempo non basta).
- **Crescita**: una ripetizione per serie, **un salto per volta**, solo se le ultime `plio.sedutePerCrescita` sedute sono complete, senza disagio e con qualità «mantenuta»; al massimo `plio.passoMassimoPct`% per volta e non prima di `plio.giorniTraCrescite` giorni; fino a `plio.contattiObiettivo` contatti o `plio.ripetizioniMaxSerie` per serie. Mai salti in più e più difficili insieme. Solo proposta.
- **Controlli**: oltre `plio.contattiTettoSettimana` a settimana si segnala; si segnala anche una salita netta rispetto al massimo già registrato.
- **Prima di una gara**: salti e gambe pesanti fuori dalle `qualita.orePrimaGara` ore, `gara.orePrimaNonAbituato` per chi ha poca esperienza. Con una gara in settimana Oggi permette di dimezzare i salti solo per quella seduta.

## Sostituzione, variazioni e nuovo blocco (0.56)

`core/sostituzione.js`, `core/nuovoBlocco.js`, `applicaVariazioni` in `core/progressione.js`. Tutte **scelte applicate**: criteri in ordine, mai punteggi; nulla si applica da solo.

- **Sostituire per motivo** (`alternativePerMotivo`): «Attrezzo occupato» tiene direzione e funzione e cambia attrezzo (vale per oggi); «Non mi piace» tiene la funzione; «Fastidio o disagio» tiene l'obiettivo della seduta e propone lavori che caricano meno le stesse zone, con meno fatica generale o più facili, mai salti e mai come cura; «Non progredisco» tiene direzione e modo di misurare. Ogni alternativa ha una riga che dice che cosa resta e che cosa cambia. Il motivo resta sull'esercizio nuovo della seduta (`motivoSostituzione`, facoltativo); tranne che per l'attrezzo occupato, l'avviso offre «Anche nella scheda» (nuova versione, con motivo). Se era un esercizio obiettivo si ricorda che la forza cresce soprattutto nel gesto allenato.
- **Variazioni**: oltre a sostituzione, serie e ripetizioni ci sono recupero (`recupero`), posto nella seduta (`ordine`) e spostamento in un'altra seduta (`sposta`; mai se lascia vuota la seduta o crea un doppione). Sostituendo un lavoro a tempo con uno a ripetizioni (o viceversa) le serie restano e la dose è quella del nuovo esercizio. Tutte chiedono un motivo, creano una versione nuova e si leggono allo stesso modo (`testoVariazione`). Prima di applicare si ricontrolla la settimana (`controlliProgramma`) e si dice solo ciò che prima del cambio non c'era.
- **Nuovo blocco** (`preparaNuovoBlocco`): resta ciò che progredisce. Un complementare fermo per stimolo esaurito si può cambiare, al massimo `blocco.sostituzioniMax` per volta e mai tornando a un esercizio già lasciato; per i principali si seguono i passi della diagnosi (serie, fascia, variante); se le serie previste di solito non si finiscono si riparte da quelle svolte, viste almeno `blocco.sedutePerSerie` sedute. Ogni proposta si accende o si spegne; con nessuna accesa la versione non cambia e ripartono solo le settimane.
- **Una proposta in Oggi** (`propostaScheda`): al massimo una, prima gli esercizi principali, solo per uno stallo con una diagnosi. Chiusa una, per `suggerimenti.giorniRifiuto` giorni non ne arrivano altre; le indicazioni restano in «Progressione».

## Tenute isometriche per scopo (0.56)

`core/isometrie.js`, `core/tenuteProposte.js`. Campo facoltativo `tenuta: { scopo, posizione, ritmo }` sulla prescrizione (nessun cambio di `FORMATO`). Lo scopo propone la dose, la posizione si scrive perché la forza isometrica dipende dall'angolo. `ritmo` (0.57) descrive le contrazioni ripetute (`n`, secondi forti, secondi di pausa): in seduta il conto alla rovescia dice quando spingere e quando rilassare.

| Scopo | Dose proposta | Provenienza |
|---|---|---|
| Massa | 4 × 15–30 s, RPE 8 | orientativa: durata e tempo totale nelle fasce di Lum e Barbosa 2019 (`docs/kit/07`) |
| Forza con meno fatica | 6 × 3–5 s, RPE 9 | orientativa: stessa revisione (1–5 s, 30–90 s in tutto) |
| Polpaccio e tendine | 5 × 4 contrazioni da 3 s con 3 s di pausa, RPE 9 | dal documento (MB58); studiata con 4 sedute a settimana |
| Forza in un punto debole (spinta contro i fermi) | 4 × 3–5 s, RPE 9 | orientativa (MB59) |
| Settimana di gara (spinta contro i fermi) | 3 × 4 s, RPE 8 | scelta applicata (MB61, un solo studio) |
| Core e controllo | 3 × 15–40 s | scelta applicata |

**Quando una tenuta si propone da sola** (0.57, `tenuteProposte.js`; condizioni di progetto): al massimo una per volta, con il motivo e quanto è sostenuta, sempre da approvare.

| Situazione | Proposta | Quanto vale |
|---|---|---|
| Partita o torneo entro `tenute.giorniPrimaGara` giorni, seduta con squat principale, chi non è alle prime armi, con il rack | «Rivedi seduta»: metà delle serie di squat e spinte contro i fermi a metà, solo per oggi | un piccolo studio su una seduta |
| Chi salta o fa uno sport di campo | polpacci con contrazioni ripetute, al posto delle alzate o in più | buono per il tendine con 4 sedute, con 1–2 non si sa |
| Nessun attrezzo dichiarato oltre a corpo libero e box, nessun lavoro di braccia o tirata | contrazioni senza carico | piccoli studi |
| Squat, panca o stacco in stallo | nella Progressione, «Ti blocchi sempre nello stesso punto?»: il punto lo sceglie l'utente | effetto vicino all'angolo sì, passaggio al sollevamento incerto |

Le proposte che cambiano la scheda arrivano dopo `progressione.sedute` sedute, non vicino a una gara o dopo un torneo, e un esercizio aggiunto o tolto non si ripropone (`changeLog`, tipo `aggiungi`). La creazione guidata non sceglie mai le tenute d'integrazione (`soloSuProposta`), che non contano nel volume, nella mappa e nella progressione.

- Progressi e confronti solo **a parità di posizione** (`seduteEsercizio`); senza posizione nella scheda si guardano tutte le sedute.
- Prima si allunga la tenuta dentro la fascia, poi si aumenta il carico (la stessa doppia progressione). Mai nella stima del massimale.
- Trasporti, slittino, mobilità, equilibrio e condizionamento non hanno questi scopi. Con dolore a un tendine le tenute **non** sono una terapia proposta dall'app.
- Claude vede la posizione della scheda attuale (`holdPosition`); se l'esercizio resta, resta anche lo scopo scelto dall'utente.

## Durata e chiusura della scheda (0.52)

Una scheda può avere una durata (`blocco`) e una **chiusura** (`chiusura`): alla fine delle settimane (`tipo: 'blocco'`, data calcolata)
o in una data scelta (`tipo: 'data'`). È l'unico caso in cui la scheda attuale cambia da sola, e succede **solo se l'utente l'ha chiesto**.

- L'ultimo giorno è compreso. Dal giorno dopo le sedute non si prevedono più (`periodiEffettivi`), anche se l'app non è stata riaperta.
- Alla prima apertura `chiudiSchedeScadute` toglie «attuale», ferma il periodo a quel giorno e scrive `conclusa`. Versioni, sedute svolte
  e una seduta in corso non si toccano; la scheda non si archivia e la costanza non conta sedute mancate dopo la chiusura.
- Riprendendola nasce un periodo nuovo: le settimane ripartono da quel giorno, una data ormai passata si toglie.
- `chiusuraAutomatica` nelle impostazioni (settimane, o spento) dà durata e chiusura alle schede che diventano attuali e non hanno già una scelta.
- Una data nel passato è rifiutata: cambierebbe il calendario dei giorni trascorsi. I blocchi di prima, senza `chiusura`, non chiudono nulla.

## Massimali e carichi

Tre cose distinte, sempre con data, origine e affidabilità, mai mescolate:

1. **Massimale testato**: dato misurato da una «Prova di forza» (carico, ripetizioni, data, protocollo). Fino a 10 ripetizioni si
   converte in massimale equivalente (formula di Epley); oltre resta un dato misurato ma non si usa per calcolare i carichi.
2. **Massimale stimato**: calcolato dalle serie di lavoro normali con la formula di Epley su «ripetizioni + riserva». La riserva
   viene da RIR o RPE (10 − RPE); senza sforzo registrato la serie è trattata come vicina al cedimento (la stima può risultare
   per difetto, mai per eccesso). Non entrano serie lontane dal cedimento, oltre 10 ripetizioni, né il peso corporeo automatico.
   Ogni seduta dà la sua migliore stima; la stima attuale è la **mediana delle ultime 3 sedute** (con 2 sedute vale la più bassa,
   con 1 sola è solo indicativa), così una serie o una seduta anomala non la sposta. Dopo 12 settimane è «datata».
   **Margine** (0.62): la stima si mostra come «circa 107 kg (tra 99 e 114)». Il margine cresce con le ripetizioni
   (`stima.margineBasePct` + `stima.marginePerRipPct` per ripetizione), senza sforzo registrato (`stima.margineSforzoIgnotoPct`) e con una
   seduta sola (`stima.margineSingolaPct`). La **leg press** non ha un massimale stimato: il numero dipende troppo dalla macchina.
3. **Ultimo carico usato**: l'ultimo carico di lavoro scritto, con ripetizioni e sforzo di quella seduta.

**Gerarchia**: conta la fonte più recente e affidabile. Una prova recente guida i calcoli finché non c'è una stima solida
(almeno 2 sedute e affidabilità non bassa) più nuova; una prova datata viene usata con bassa affidabilità e si invita a ripeterla;
se prova e stima divergono di almeno il 10% lo si dice. Nessun massimale è definitivo e il carico di ogni serie si può sempre cambiare.

**Tre record distinti** (0.62): il peso sollevato, la stima con il suo margine e la **prestazione isolata** (una stima oltre il
`record.isolatoPct`% sopra tutte le altre, mai avvicinata nelle `valori.minSedute` sedute successive), che si mostra a parte e non guida i carichi. La
**forza rispetto al peso** (stima divisa per il peso corporeo) usa il peso scritto in quel periodo, mai quello di oggi per il passato.

**Valori strani** (0.62, `core/normalizza.js`): un carico oltre `valori.fattoreCarico` volte il solito (e almeno
`valori.differenzaKg` kg sopra), o `valori.fattoreBasso` volte sotto, oppure ripetizioni oltre `valori.fattoreRipetizioni` volte (almeno
`valori.differenzaRipetizioni` in più) si chiede a «Fatta»: «Hai scritto 1000. Di solito usi circa 100». Se non è confermato resta nello
storico com'è scritto, ma non entra in record, stime e proposte. Con meno di `valori.minSedute` altre sedute non si giudica.

**Manubri** (0.62): dove si usano due manubri insieme (panca, spalle, alzate) si scrive il peso di uno e il volume ne conta due. Negli
esercizi in cui non è ovvio (affondi, bulgaro, step up, rematore con appoggio) il numero scritto vale come peso totale, finché
l'utente non dice «Uso due manubri» dal menu dell'esercizio (`dueManubri` nelle impostazioni, `manubri: 2` nelle sedute da lì in poi: quelle passate non cambiano).

**Carico suggerito** (solo dove la prescrizione ha un RPE obiettivo e il riferimento è affidabile): il carico con cui, all'RPE
obiettivo, si fanno le ripetizioni minime della prescrizione (inverso di Epley su «ripetizioni + riserva»), arrotondato al salto
reale dell'attrezzo (2,5 kg bilanciere/macchine, 2 kg manubri e kettlebell, oppure il «passo dei kg» scelto nelle impostazioni).
Senza dati sufficienti non si calcola nessun carico e si indica il criterio di sforzo.

**In seduta** il carico di partenza resta l'ultimo scritto dall'utente (vuoto la prima volta: nessun valore inventato). L'app
mostra la proposta («Prova 102,5 kg», «Suggerito 120 kg») con il perché e la applica solo con un tocco; ciò che è stato proposto
si salva nella riga della seduta (`caricoProposto`) insieme ai dati su cui si basava.

## Progressione

Si guarda il lavoro **svolto**, esercizio per esercizio (`progressione.js`):

- **Sali**: almeno 2 sedute di fila allo stesso carico, tutte le serie fatte al massimo della fascia di ripetizioni, sforzo
  registrato e non oltre l'obiettivo, nessun disagio, fase del calendario che lo consente. Il passo è uno solo. Se il passo è più di
  `progressione.passoGrandePct`% del carico (carichi leggeri) prima si arriva `progressione.repsExtraPassoGrande` ripetizioni oltre la fascia.
- **Resta**: in tutti gli altri casi (ripetizioni sotto il massimo della fascia: si sale di ripetizioni prima del carico; sforzo non
  registrato; carico appena cambiato; fase di gara).
- **Scendi**: 2 sedute di fila con sforzo oltre l'obiettivo o ripetizioni sotto la fascia.
- **Taratura (0.54)**: il carico di partenza può essere sbagliato, e correggerlo di un passo ogni due sedute richiedeva mesi. Una seduta
  **molto facile** (tutte le serie in cima alla fascia e sforzo di almeno `taratura.rpeMeno` punti sotto l'obiettivo) basta per
  proporre un carico ricalcolato dalla prima serie, al massimo +`taratura.suMaxPct`%; non se la volta prima lo stesso carico era
  giusto. Una seduta **molto pesante** (prima serie più di `taratura.sottoReps` ripetizioni sotto la fascia) propone di scendere, al
  massimo −`taratura.giuMaxPct`%; se la volta prima lo stesso carico andava bene è una **giornata storta** e si ripete. Vale solo per i
  lavori di forza con un carico scritto e lo sforzo registrato. Lo stesso calcolo adegua il carico quando cambia la fascia della scheda.
- **Rientro (0.54)**: dopo `rientro.giorni` giorni senza l'esercizio (contando tutte le sedute in cui compare) si riparte da circa
  −`rientro.menoPct`% e con circa metà delle serie la prima settimana e tre quarti la seconda (0.68); oltre `rientro.giorniLunga` giorni fino a −`taratura.giuMaxPct`% e
  per due settimane. Nelle prime `rientro.sedute` sedute si risale di circa `rientro.risalitaPct`% per volta, mai oltre il carico di
  prima. Le sedute prima della pausa e quelle della ripresa non contano per lo stallo. Dopo un infortunio l'app non decide: chiedere
  a chi segue l'atleta.
- **Fermo o in calo**: lo dice l'andamento delle ultime settimane, non il numero di sedute (sezione «Andamento»). Si guarda solo per i
  lavori di forza principali e complementari: in prevenzione, core, equilibrio, salti e tenute restare uguali è normale. Nelle fasi
  che fermano gli aumenti (gara vicina, partita tra poco, torneo, rientro, sforzo molto alto) l'esito è «resta»: niente novità.
- **In calo (0.62)**: non è uno stallo e non si propone **mai lavoro in più**. Cause in ordine: molti esercizi insieme → settimana più
  leggera; poca continuità; più attività fuori palestra del solito; altrimenti si dice che dai dati non si capisce e si propone la
  riduzione più piccola (una serie in meno, da riguardare dopo due settimane). Un esercizio fermo la cui stima punta in giù di almeno
  `stallo.caloDubbioPct`% a settimana resta com'è per altre due settimane: potrebbe essere l'inizio di un calo.
- **Ripetizioni che scendono** allo stesso carico di almeno `progressione.caloRipetizioni` per serie, quando le sedute sono ancora poche
  per parlare di calo: si ripete il carico e non si aggiunge nulla.
- **Perché è fermo (0.54, `stallo.js`)**: cause controllate in ordine, una proposta sola per volta e quanto l'app è sicura.
  (1) *poca continuità*: in media più di `stallo.giorniTraSedute` giorni tra le sedute → non si cambia la scheda; (2) *sforzo basso*
  (almeno `stallo.sforzoBasso` punti sotto l'obiettivo) o non registrato → lavorare più vicino all'obiettivo, o registrarlo; (3)
  *troppa fatica*: sforzo oltre l'obiettivo di `stallo.sforzoAlto` → una serie in meno per una o due settimane; almeno
  `stallo.diffusaMin` esercizi fermi insieme con sforzo pieno → settimana più leggera, non esercizi da cambiare; (4) *stimolo
  esaurito*, solo se il resto è a posto e i numeri non puntano in giù → prima una serie, poi un'altra fascia, la variante per ultima (gli interventi degli ultimi
  `stallo.interventiGiorni` giorni si leggono dal `changeLog`). Dopo un intervento il conteggio riparte. È un ragionamento sui dati
  registrati, non una prova della causa: ordine e soglie sono **scelte applicate**.
- **Obiettivo di oggi** (`core/obiettivoSerie.js`): sopra i campi della serie una riga sola, da toccare. Aumento o riduzione
  decisi (vedi sopra) → il nuovo carico; altrimenti, stesso carico dell'ultima volta e **una ripetizione in più** della serie più
  corta, finché si è nella fascia (doppia progressione; la ripetizione in più è una scelta applicata). Si ripete soltanto dopo un
  disagio, serie non finite, sforzo oltre l'obiettivo o quando la fase ferma gli aumenti; in cima alla fascia si conferma per la
  seconda seduta. Con carichi diversi serie per serie la proposta riguarda **solo la serie più pesante** (80, 90, 100 in cima alla
  fascia → la terza a 102,5, le altre restano). Su un lato alla volta con pesi diversi (Dx 20, Sx 18) sale prima il lato con il
  peso più basso e l'altro aspetta che i pesi siano pari. Il tocco aggiorna solo le serie ancora da fare e mai i
  valori scritti dall'utente.
- **Senza RPE** non si decide al posto dell'utente: quando il massimo della fascia è raggiunto per le sedute richieste ma manca lo
  sforzo, in seduta si chiede «quante ripetizioni avevi ancora?». Con un RPE obiettivo servono le ripetizioni di riserva
  corrispondenti (RPE 8 → 2), senza obiettivo almeno `progressione.margineMinimo`; solo allora compare la proposta, da toccare. La
  risposta si conserva nella seduta di oggi (`caricoProposto.margineRisposta`): lo storico delle sedute precedenti non si tocca.
- **Chiedi** (`restaIndietro.js`, 0.63): un esercizio che resta sempre indietro. Tre casi: **saltato** in `saltato.sedute` delle ultime
  `saltato.finestra` sedute, **sostituito** altrettanto spesso, **mai finito** nelle ultime `saltato.nonFinite` volte (serie fatte contro
  serie previste *quel* giorno). L'app chiede se ha ancora senso tenerlo e prepara le risposte: metti nella scheda quello che fai
  davvero, porta le serie a quelle che finisci, fallo prima (dopo i lavori principali), toglilo, sostituiscilo, **«Tienilo così»** (la
  domanda tace per `saltato.tieniGiorni` giorni). In Oggi compare solo se non c'è un calo o uno stallo, sempre una proposta per volta.
  Togliere un esercizio crea una versione nuova con il motivo; sedute e dati restano.
- **Correzione dopo la prima serie** (`correzioneSerie.js`, 0.63; eccezione alla regola delle due sedute decisa dall'utente): se la
  **prima** serie pesante finisce sotto la fascia, o è così dura che le altre ci finirebbero (`correzione.scartoReps`), l'app propone **un
  passo in meno** per le serie rimaste; se arriva in cima alla fascia con almeno `taratura.rpeMeno` punti di sforzo sotto l'obiettivo, **un
  passo in più**. Mai aumenti vicino a una gara, al rientro o se il passo è più di `progressione.passoGrandePct`%; mai con disagio, mai su
  salti e potenza, mai sopra carichi scritti a mano o piramidi. Vale **solo per oggi**, con un tocco e «Annulla»: le righe portano
  `corretta: { da }` e la seduta `correzione`, scheda e carico della volta dopo restano quelli di partenza e la progressione guarda le
  serie non corrette. Quanto correggere non è studiato: in simulazione le serie lontane dallo sforzo previsto scendono da circa il 45%
  al 39%, un vantaggio modesto. Per questo l'app la dichiara «affidabilità bassa».
- Le sedute saltate non si recuperano; quelle parziali contano solo per le serie fatte.

### Andamento (0.62)

`core/andamento.js` è l'**unica definizione** dell'app di «sale», «è fermo», «cala» e «non si capisce ancora». La usano
Progressione, Oggi, seduta, andamento della scheda, nuovo blocco e grafici, sempre con gli stessi dati (`core/contestoDecisione.js`:
fase del calendario, modifiche già fatte, salto dell'attrezzo): due schermate non possono più dare consigli diversi.

- Ogni seduta dà un **indice** (carico × ripetizioni possibili, stessa formula della stima, media delle serie pesanti): serve solo a
  confrontare un esercizio con sé stesso e non si mostra. Per questo vale anche oltre le 10 ripetizioni.
- Si calcola la **pendenza** (in % a settimana) delle ultime `andamento.giorni` giorni, fino a `andamento.giorniRadi` se le sedute sono
  meno di `andamento.sedutePiene`, con il suo **margine** (intervallo al 90%, mai più stretto di quanto permette una variazione
  di `andamento.rumoreMinPct`% tra un giorno e l'altro). Servono almeno `andamento.minSedute` sedute su `andamento.minGiorni` giorni.
- **Fermo**: anche la previsione più ottimista è sotto `andamento.crescitaMinPct`% a settimana. **In calo**: tutto il margine è sotto
  zero e la perdita stimata è di almeno `andamento.caloMinPct`% a settimana. Tutti e due valgono solo se lo confermano le ultime
  `andamento.conferme` sedute. Se il margine è troppo largo la risposta è «ancora incerto».
- **Perché non si contano più le sedute**: la regola di prima (quattro sedute uguali) con due allenamenti a settimana vuol dire due
  settimane, meno del tempo che serve per guadagnare una ripetizione: chi migliorava lentamente era detto fermo.
- **Provato su atleti inventati** di cui si conosce la crescita vera (variazione del 2,5% tra un giorno e l'altro, due sedute a
  settimana, 20 settimane; `tests/andamento.test.js`): chi cresce dello 0,6% a settimana è detto fermo al massimo 5 volte su 100, chi è
  fermo davvero si riconosce almeno 90 volte su 100, chi cala dell'1% almeno 95. Finestra, soglie e conferme sono **scelte
  applicate**: una definizione di stallo condivisa non esiste, e un atleta vero può essere diverso da quelli inventati.

### Continuità degli esercizi principali

Ogni esercizio ha un **ruolo**: *principale* (forza), *potenza* (salti, lanci), *prevenzione*, *complementare*, *mobilità*.
Principale, potenza e prevenzione restano gli stessi tra le versioni della scheda: si cambiano solo per un motivo concreto
(cambio di fase, nuova capacità, stallo documentato, tolleranza o tecnica, attrezzatura, esigenze dell'atleta). Gli esercizi
complementari possono variare di più, sempre con un motivo. Ogni variazione applicata dalla revisione della progressione:

- richiede un motivo scelto e scritto dall'utente;
- crea una **nuova versione** della scheda (la precedente resta) con il registro del perché (`changeLog`);
- non tocca le sedute già svolte né le prescrizioni che si portano dietro.

Anche le proposte di Claude sono controllate: un principale tolto o sostituito senza spiegazione nei cambiamenti è un'attenzione.

## Calendario

`fase.js` deduce la fase dagli eventi reali: *lontano dalle gare*, *avvicinamento*, *settimana di gara*, *durante il torneo*,
*prima di una partita*, *dopo il torneo*, *nessuna gara in calendario* (la fase non si può dedurre).

**Tornei e campionato.** Avvicinamento (`fase.giorniAvvicinamento`), settimana di gara e rientro valgono per i **tornei** e per le
partite segnate come «Principale». Le altre partite (campionato) contano solo nei `fase.giorniPrimaPartita` giorni prima (niente
aumenti, poche serie pesanti): altrimenti con una partita a settimana non si salirebbe mai per tutta la stagione. Prima di una
partita l'invito a ridurre le serie compare in Oggi solo se l'hai segnata come «Principale» o «Importante». È una **scelta
applicata**; una gara «Secondaria» non cambia nulla. Nessuna durata o percentuale fissa per fase: le
indicazioni sono qualitative («valuta di…») e l'unico effetto automatico è che **non è il momento di aumentare i carichi**.
Lo stesso vale con sforzo percepito molto alto nelle ultime sedute o carico sportivo registrato molto più alto del solito.
Nei tornei si usa il carico reale di ogni giornata (mai un valore ripartito presentato come reale). Il **diario del recupero** è
solo contesto: nessuna soglia, nessun consiglio automatico.

### Carico complessivo (palestra + Ultimate + partite + tornei)

Tutto sta già nelle schermate esistenti; non c'è una schermata nuova. Il **carico** è sempre sforzo (RPE) × minuti, **solo se
l'utente li ha registrati**: durata e sforzo della seduta, o durata e sforzo dell'attività (per i tornei, giornata per giornata).

- **Durata** delle sedute: automatica (solo il tempo con la seduta aperta, `activeMs`); alla chiusura è già scritta e si può
  correggere. **Sforzo della seduta**: un valore facoltativo, distinto dall'RPE delle singole serie.
- **Registrato, stimato, mancante** restano distinti: il registrato è un dato dell'utente; un torneo registrato in un unico blocco
  su più giorni è **ripartito** in parti uguali e dichiarato «stimato» (lo si vede anche come «di cui stimato» sotto il grafico);
  le sedute o attività senza durata o sforzo **non si stimano**, si contano a parte e non entrano nei totali né nelle medie.
- **Ogni giornata conta una volta**, nella sua settimana (un torneo a cavallo di due settimane si divide tra le due).
- **Finestra mobile, non settimana di calendario** (0.13.0): «il carico dello sport degli ultimi giorni è più alto del solito»
  confronta gli ultimi **7 giorni** con la media dei **3** periodi uguali precedenti (parametri `carico.giorniFinestra` e
  `carico.finestrePrecedenti`), e solo con almeno 2 periodi precedenti con carico registrato (`fase.settimaneMinime`). Prima si usava
  la settimana di calendario: di lunedì, dopo un fine settimana duro, risultava ancora vuota e non diceva nulla. Con troppo pochi
  dati l'app **non conclude e non penalizza**.
- La soglia («oltre 1,5 volte», `fase.saltoCarico`) è una **scelta applicata** dichiarata tale, **non un indicatore validato del
  rischio** (MB28); l'unico effetto è che *non è il momento di aumentare i carichi* e che compare un «valuta di ridurre il volume».
- **Progressi → Carico registrato**: grafico a barre (palestra e Ultimate/gare), sotto la scomposizione per fonte e, solo se c'è, la
  **settimana più carica rispetto alle tue settimane precedenti** (stessa regola), con le gare vicine; è un confronto, non un limite.
  **Calendario → settimana**: il totale con la scomposizione palestra / fuori palestra (Ultimate, gare, corse).

## Prestazione atletica

«Sto diventando un atleta migliore?» (`prestazione.js`): si confronta l'ultimo risultato del periodo con il precedente **dello
stesso test, lato, esercizio e protocollo**. Con protocolli diversi o un solo risultato non si dice né meglio né peggio; sotto il
2,5% di variazione è «stabile». Si affiancano forza (testata, relativa al peso corporeo, stimata dalle sedute), differenza tra i
lati e costanza in palestra, senza dire che una cosa causa l'altra. L'app non misura il gioco né le decisioni in campo.

Soglie per test: CMJ dal coefficiente di variazione (`prestazione.cmjVariabilitaPct`), sprint 10 e 20 m con fotocellule dalla variazione
minima rilevabile (MB26), **Yo-Yo IR1** dal suo coefficiente di variazione (`prestazione.cvYoyo`, 4,9%, MB40). Lo **sprint lanciato**
(velocità massima) è valido solo con fotocellule, radar o video (il GPS di solito no, MB40) e usa la soglia di partenza non validata
`prestazione.cambioMinimoPct`, come 505, pro-agility e salti in lungo. Per gli sprint ripetuti conterebbe il tempo totale, mai la
percentuale di calo (non affidabile): per ora non c'è un test dedicato.

## Catalogo

Ogni esercizio, per l'Ultimate o generale, ha la stessa informazione: **proposta di partenza** (serie, ripetizioni o durata,
RPE dove ha senso, recupero) con la sua **fonte** — «documento» se cade dentro una fascia del documento di partenza (punto MB
citato) oppure «orientativo» — e il suo **ruolo**. La proposta è un riferimento modificabile, non la prescrizione personale.
Un test controlla la coerenza del contesto di ogni esercizio: la proposta usa la stessa misura dell'esercizio, un carico in kg ha
attrezzi o il peso corporeo, gli unilaterali dicono il lato, mobilità e salti non hanno RPE, i lavori esplosivi e i principali hanno
recuperi lunghi. Le **tenute isometriche** del catalogo sono di due tipi: leggere e lunghe (plank, Copenhagen, squat profondo:
resistenza locale e controllo) e **pesanti** (tenuta in affondo con carico, tenuta pesante sulle punte: forza con poca fatica e
carico sui tendini, MB50–MB51).

## Superset

Un **superset** è una coppia di esercizi fatti uno dopo l'altro: una serie del primo, una serie del secondo, e **un solo recupero** a fine giro. Serve a risparmiare tempo, non a fare di più. Nelle schede scritte a mano li sceglie l'utente; la creazione guidata li propone solo tra lavori complementari compatibili (sezione «Creazione guidata»), sempre separabili.

**Che cosa dicono le ricerche.** Una meta-analisi (Zhang 2025, MB55, `docs/kit/07`) trova che i superset danno ripetizioni e volume simili in meno tempo e adattamenti simili di forza e massa, con sforzo percepito e carico interno più alti; con muscoli opposti si fanno più ripetizioni, con lo stesso muscolo il volume cala. **Le regole di compatibilità qui sotto restano scelte prudenti dell'app**: la ricerca conferma solo quella sullo stesso gruppo e movimento, e nessuno studio riguarda salti, potenza o l'Ultimate. Il principio: il superset può togliere tempo ai lavori leggeri e complementari, mai qualità alla forza, ai salti e alla potenza (MB17 dice solo che i complessi e il contrasto sono un'opzione, non un obbligo).

Si possono abbinare solo due esercizi che stanno uno dopo l'altro nella scheda e soddisfano **tutte** queste condizioni (le calcola `compatibili()` in `core/superset.js` dai dati del catalogo e dal recupero scelto):

- **Mai** salti e pliometria, potenza (lanci, kettlebell swing, power clean e simili) o condizionamento: richiedono recupero completo e qualità massima.
- **Mai** due lavori «impegnativi» (principali, o con recupero di almeno 120 secondi, parametro `superset.recuperoEsigenteSec`). Unica eccezione: spinta e tirata complementari su gruppi diversi (per esempio panca con manubri e rematore con petto appoggiato), perché usano muscoli opposti.
- **Mai** due esercizi dello stesso gruppo muscolare o dello stesso movimento: il secondo partirebbe già stanco.
- **Mai** due esercizi che impegnano molto la presa (trazioni, stacchi, rematori, trasporti): le mani si stancano e il secondo si rovina.
- **Mai** un core pesante per il tronco (ruota addominale, trasporti, sollevamenti alla sbarra) dopo uno squat o uno stacco pesante.
- **Solo coppie**: tre esercizi di fila non si abbinano.
- **Sì**, per esempio: un lavoro principale con un esercizio di mobilità o di prevenzione leggera di un altro gruppo (trazioni + mobilità dell'anca), spinta + tirata complementari, un lavoro di spalla leggero con uno di gambe.

**Come funziona in seduta.** Le serie si alternano (una di A, una di B). Il recupero parte solo a fine giro e dura quanto il più lungo dei due esercizi. I riscaldamenti si fanno prima, i due esercizi uno dopo l'altro. Nei lavori unilaterali «per lato» una serie sono le due righe Dx e Sx. Le serie in più dell'esercizio più lungo si fanno da sole. Se uno dei due è saltato o sostituito con un esercizio non compatibile, l'altro si fa da solo e il superset si scioglie, con un avviso. Nell'editor (0.59.0) una coppia resta solo se i due esercizi sono ancora vicini, anche scambiati: spostarne uno, o metterne un altro in mezzo, la scioglie con un avviso e «Annulla»; riordinare non crea mai coppie nuove.

**Dove è controllato.** Nell'editor della scheda l'interruttore compare solo per le coppie compatibili (altrimenti si legge il perché no) e dopo ogni spostamento, aggiunta, rimozione o cambio di recupero la coppia si ricontrolla. L'importazione e la proposta di Claude tengono le coppie valide e tolgono le altre, **senza bloccare la scheda**, con un avviso. Il campo è `abbinato: true` sulla seconda prescrizione (facoltativo: nessun cambio di formato dei dati).

## Cambiare un esercizio prima di approvare (0.69)

Vale per la bozza della creazione guidata, per l'editor e per la proposta di Claude, finché non è approvata. Non si chiede un motivo: non c'è ancora una scheda da tenere stabile.

- L'esercizio nuovo prende **la prescrizione del posto** (`conAltroEsercizio` in `core/progressione.js`): restano serie, recupero e ruolo; le indicazioni scritte per l'esercizio di prima (esecuzione, scelta del carico, progressione, carico proposto) si tolgono, perché sul nuovo sarebbero sbagliate. Se cambia il modo di misurarlo, le dosi vengono dal catalogo.
- Un superset che con il nuovo esercizio non è più compatibile si scioglie, con un avviso.
- Nella proposta di Claude (`sostituisciInProposta`, `repo.modificaProposta`) i controlli si rifanno sulla scheda cambiata e la proposta ricorda quale esercizio c'era. La scheda approvata dice quanti esercizi hai scelto tu. Il testo di Claude non si riscrive.

## Parametri

Ogni numero è in `parametri.js` con la provenienza: *documento di partenza* (con il punto MB), *scelta applicata* (scelta prudente
dell'app, non una verità scientifica) o *regola del progetto*. Un test verifica che ogni parametro sia descritto qui e che i moduli del motore (`carichi`, `volume`, `progressione`, `fase`, `prestazione`, `superset`, `prescrizione`, `adattamento`, `durata`, `qualitaProgramma`, `muscoli`, `obiettivi`, `generatore`, `andamento`, `normalizza`, `tendenze`, `suggerimenti`…) non contengano confronti con soglie numeriche o finestre fisse.

| Parametro | Valore | Provenienza | Significato |
|---|---|---|---|
| `plio.contattiSettimanaMin` | 40 | scelta applicata | Partenza dei salti: almeno 40 contatti a settimana (MB56). |
| `plio.contattiSettimanaMax` | 60 | scelta applicata | Partenza dei salti: non più di 60 contatti a settimana. |
| `plio.livelloPartenza` | 2 | documento di partenza (MB62) | Una scheda nuova parte con salti fino al livello 2, qualunque sia l'esperienza in palestra: gli anni di pesi non sono esperienza di salti. I più difficili (salti in basso, balzi) entrano se li fai già o li scegli tu. |
| `plio.ripetizioniPartenza` | 5 | scelta applicata | Per arrivare ai contatti di partenza i salti semplici salgono prima fino a 5 ripetizioni per serie (costa pochi secondi), poi di serie. |
| `plio.serieMinTempo` | 3 | scelta applicata | Quando manca il tempo i salti di chi gioca non scendono sotto 3 serie finché si può ridurre altro: sono pochi minuti e il lavoro più specifico della seduta. |
| `plio.contattiObiettivo` | 80 | scelta applicata | La crescita proposta si ferma intorno a 80 contatti. |
| `plio.contattiTettoSettimana` | 120 | scelta applicata | Oltre 120 contatti a settimana la scheda lo segnala; non è un limite di sicurezza dimostrato. |
| `plio.passoMassimoPct` | 15 | scelta applicata | Ogni aumento di salti è al massimo il 15% (la revisione sul calcio indica circa il 10% a settimana). |
| `plio.giorniTraCrescite` | 7 | scelta applicata | Tra un aumento di salti e l'altro passa almeno una settimana. |
| `plio.sedutePerCrescita` | 2 | scelta applicata | Servono 2 sedute di salti complete e con qualità mantenuta. |
| `plio.ripetizioniMaxSerie` | 10 | scelta applicata | Non si propongono serie di salti oltre 10 ripetizioni. |
| `tenute.giorniPrimaGara` | 3 | scelta applicata | Con una gara entro 3 giorni si può sostituire metà squat con spinte brevi, per quella seduta. |
| `gara.orePrimaNonAbituato` | 72 | scelta applicata | Con poca esperienza salti e gambe pesanti stanno ad almeno 72 ore dalla gara. |
| `stima.maxRep` | 10 | regola del progetto | Oltre 10 ripetizioni la stima del massimale è troppo incerta (regola del progetto: il tetto vale solo per la stima, mai per ciò che si registra). Le formule sono più accurate con 3–6 ripetizioni e peggiorano oltre le 10 (MB23). |
| `stima.maxRiserva` | 3 | scelta applicata | Serie con più di 3 ripetizioni in riserva non entrano nella stima: sarebbe una congettura. |
| `stima.maxRepEffettive` | 12 | scelta applicata | Ripetizioni + riserva oltre 12: la formula non è più ragionevole. |
| `stima.sedute` | 3 | scelta applicata | La stima è la mediana delle migliori delle ultime 3 sedute: una seduta anomala non la sposta. |
| `stima.minSedute` | 2 | scelta applicata | Servono almeno 2 sedute con carico per una stima usabile nel proporre un carico; con 1 sola è solo indicativa. |
| `stima.giorniDatata` | 84 | scelta applicata | Una stima più vecchia di 12 settimane è «datata»: vale meno e va rivista. |
| `prova.giorniValida` | 90 | scelta applicata | Una prova di forza più vecchia di circa 3 mesi è «datata»: si usa con cautela e si invita a ripeterla. |
| `riferimento.divergenzaPct` | 10 | scelta applicata | Se la stima dalle sedute e la prova di forza differiscono di almeno il 10% lo si dice: conta la più recente. |
| `carico.passoKg` | 2,5 | scelta applicata | Salto minimo tra due carichi con bilanciere, trap bar, cavi e macchine. |
| `carico.passoManubriKg` | 2 | scelta applicata | Salto minimo con manubri e kettlebell. |
| `serie.leggeraPctMin` | 50 | scelta applicata | Percentuale minima del carico della serie pesante che si può indicare per le serie leggere. |
| `serie.leggeraPctMax` | 100 | scelta applicata | Percentuale massima: al 100% le serie cambiano solo per le ripetizioni. |
| `serie.leggeraPctProposta` | 90 | scelta applicata | Valore che compare accendendo le serie leggere. |
| `progressione.sedute` | 2 | scelta applicata | Servono almeno 2 sedute coerenti prima di proporre un aumento; una sola basta solo se era molto facile (taratura). |
| `progressione.eccessoRpe` | 1 | scelta applicata | Sforzo oltre l'obiettivo di almeno 1 punto in due sedute di fila: si propone di ridurre. |
| `progressione.caloRipetizioni` | 1,5 | scelta applicata | Tre sedute di seguito allo stesso carico con almeno 1,5 ripetizioni per serie in meno: prima di avere dati per parlare di calo si invita a ripetere senza aggiungere lavoro. |
| `progressione.margineMinimo` | 2 | scelta applicata | Senza un RPE obiettivo, dopo la domanda «quante ripetizioni avevi ancora?» servono almeno 2 ripetizioni di riserva per proporre un aumento. |
| `progressione.seduteQualita` | 4 | scelta applicata | Salti, lanci senza carico e mobilità: dopo 4 sedute con tutte le serie completate si propone una variante più impegnativa (da semplice a complesso). Si valutano dalla qualità, non dalle ripetizioni: le ricerche non danno un numero di sedute. |
| `valori.fattoreCarico` | 2 | scelta applicata | Un carico oltre il doppio del più alto mai usato nelle altre sedute (e di almeno 20 kg in più) sembra un errore di scrittura: si chiede conferma e, finché non c'è, non entra in record e stime. |
| `valori.fattoreBasso` | 4 | scelta applicata | Un carico sotto un quarto di quello solito (10 al posto di 100) si fa confermare. Resta comunque com'è scritto. |
| `valori.differenzaKg` | 20 | scelta applicata | Con carichi piccoli raddoppiare è normale: sotto 20 kg di differenza non si chiede nulla. |
| `valori.minSedute` | 2 | scelta applicata | Per dire che un carico già registrato è sospetto servono almeno 2 altre sedute dello stesso esercizio. |
| `valori.fattoreRipetizioni` | 3 | scelta applicata | Più del triplo delle ripetizioni solite (80 al posto di 8) si fa confermare. |
| `valori.differenzaRipetizioni` | 20 | scelta applicata | Sotto 20 ripetizioni di differenza non si chiede nulla: le serie lunghe sono permesse. |
| `stima.margineBasePct` | 3 | scelta applicata | Margine di partenza del massimale stimato, in più o in meno: la variazione di giornata (il massimale misurato due volte varia in genere del 4,2%, Grgic 2020) attenuata dalla mediana di più sedute. |
| `stima.marginePerRipPct` | 0,6 | scelta applicata | Il margine cresce con le ripetizioni: all'80% del massimale le persone differiscono di circa 2,5 ripetizioni (Nuzzo 2024), quasi il 7% sul risultato. |
| `stima.margineSforzoIgnotoPct` | 4 | scelta applicata | Senza RPE o RIR il margine si allarga ancora: non si sa quante ripetizioni mancavano. |
| `stima.margineSingolaPct` | 3 | scelta applicata | Con una sola seduta il margine si allarga ancora: può essere una giornata particolare. |
| `tendenza.minSedute` | 4 | regola del progetto | Tendenze in Progressi: sedute minime con la stessa misura per disegnare un andamento. |
| `tendenza.minGiorni` | 3 | regola del progetto | Tendenze in Progressi: giorni diversi minimi (nessun andamento con meno di 3 misurazioni in giorni diversi). |
| `tendenza.quotaStimaPct` | 80 | scelta applicata | Si segue il massimale stimato solo se almeno questa parte delle sedute con carico ce l'ha; altrimenti si segue il carico massimo, che c'è sempre. |
| `resoconto.seduteConfronto` | 3 | scelta applicata | «Com'è andata» confronta la media delle prime 3 sedute di un esercizio con quella delle ultime 3 (con meno di 6 sedute se ne usano meno): una seduta particolare da sola non ribalta il risultato. |
| `record.isolatoPct` | 4 | scelta applicata | Una stima che supera di oltre il 4% tutte le altre sedute è una prestazione isolata: si dice che non è ancora stata ripetuta (4,2% è la variazione tipica di un massimale misurato due volte). |
| `andamento.giorni` | 56 | scelta applicata | L'andamento di un esercizio si guarda sulle ultime 8 settimane: abbastanza per distinguere un miglioramento normale dalla variazione di giornata. |
| `andamento.giorniRadi` | 84 | scelta applicata | Se nelle ultime 8 settimane le sedute sono poche (per esempio una a settimana) si guarda fino a 12 settimane: con pochi punti il margine sarebbe troppo largo. |
| `andamento.sedutePiene` | 12 | scelta applicata | Con almeno 12 sedute la finestra di 8 settimane basta da sola. |
| `andamento.minSedute` | 6 | scelta applicata | Con meno di 6 sedute non si parla di andamento: si dice che i dati sono pochi. |
| `andamento.minGiorni` | 35 | scelta applicata | Servono almeno 5 settimane tra la prima e l'ultima seduta: in meno tempo un miglioramento normale vale meno di una ripetizione. |
| `andamento.crescitaMinPct` | 0,3 | scelta applicata | Un esercizio è «fermo» se anche la previsione più ottimista cresce meno dello 0,3% a settimana (circa 1% al mese). |
| `andamento.caloMinPct` | 0,5 | scelta applicata | Un esercizio è «in calo» se perde almeno lo 0,5% a settimana (circa 2% al mese) e il margine esclude che sia fermo: cali più piccoli si trattano come «fermo». |
| `andamento.conferme` | 2 | scelta applicata | «Fermo» e «in calo» devono risultare in 2 sedute di seguito: una giornata sola non cambia il giudizio. |
| `andamento.rumoreMinPct` | 1,5 | scelta applicata | Variazione di giornata minima considerata nel margine, anche quando i numeri registrati sono tutti uguali: il massimale misurato due volte varia in genere del 4,2% (Grgic 2020), ripetizioni e RPE sono arrotondati. |
| `andamento.margineStabilePct` | 0,8 | scelta applicata | Nei grafici «stabile» si dice solo se il margine resta entro lo 0,8% a settimana per parte; altrimenti «non si capisce ancora». |
| `stallo.sedute` | 4 | scelta applicata | Quante sedute recenti si mostrano nella spiegazione di un esercizio fermo o in calo, e si guardano per dire quante serie si finiscono di solito. Se un esercizio è fermo lo dice l'andamento delle settimane, non il numero di sedute. |
| `saltato.finestra` | 3 | scelta applicata | Finestra delle ultime 3 sedute in cui era previsto l'esercizio, per contare quante volte è stato saltato. |
| `saltato.nonFinite` | 5 | scelta applicata | Esercizio mai finito nelle ultime 5 volte: si chiede se tutte quelle serie servono ancora. |
| `saltato.tieniGiorni` | 84 | scelta applicata | Dopo «Tienilo così» la domanda su quell'esercizio non torna per 84 giorni (12 settimane). |
| `saltato.sedute` | 2 | scelta applicata | Esercizio saltato in 2 delle ultime 3 sedute in cui era previsto: si chiede il perché. |
| `volume.contattiPlioSeduta` | 80 | scelta applicata | Oltre 80 contatti pliometrici in una seduta si segnala di partire più bassi e salire gradualmente. È il valore più basso di una linea guida (80–100 per i principianti, MB31), non uno studio: le ricerche non stabiliscono un numero ottimale e più salti non danno effetti maggiori (MB21). |
| `volume.serieMinPrincipale` | 2 | documento di partenza (MB20) | Riferimento orientativo per i lavori principali. Lo stimolo sotto le 2 serie dipende dallo scopo, dal volume totale e dal periodo. |
| `volume.serieMaxPrincipale` | 5 | documento di partenza (MB6) | Il documento di partenza riporta fino a 5 serie. MB20 riassume confronti su adulti allenati, con effetti simili in alcuni confronti a dosi diverse. |
| `volume.saltoSettimana` | 1,5 | scelta applicata | Serie di un muscolo oltre 1,5 volte la media delle 3 settimane precedenti: si chiede se è voluto. Non è un indicatore validato del rischio di infortunio (il rapporto acuto/cronico è contestato, MB28). |
| `volume.mediaMinimaSalto` | 3 | scelta applicata | Il salto del volume si segnala solo se la media delle settimane precedenti è di almeno 3 serie per quel muscolo. |
| `volume.settimanePrecedenti` | 3 | scelta applicata | Settimane precedenti usate come confronto per il volume. |
| `volume.similiSeduta` | 4 | scelta applicata | Quattro o più esercizi dello stesso movimento nella stessa seduta: probabile ripetizione inutile. |
| `durata.minSedute` | 5 | scelta applicata | Dopo almeno 5 sedute con un tempo attendibile la durata prevista si corregge sui tempi reali della persona. |
| `durata.sedutePersonali` | 12 | scelta applicata | Si usa la mediana delle ultime 12 sedute: una giornata lenta o veloce non sposta la stima. |
| `durata.quotaSerie` | 50 | scelta applicata | Una seduta con meno del 50% delle serie previste non dice quanto ci si mette di solito. |
| `durata.rapportoMinPct` | 50 | scelta applicata | Una durata sotto il 50% della stima non è credibile (serie scritte tutte alla fine): non si usa. |
| `durata.rapportoMaxPct` | 200 | scelta applicata | Una durata oltre il 200% della stima di solito è una seduta dimenticata aperta: non si usa. |
| `superset.recuperoEsigenteSec` | 120 | scelta applicata | Un esercizio con recupero di almeno 120 secondi (o principale) è «impegnativo»: ha bisogno del suo recupero completo e non si abbina a un altro impegnativo. La meta-analisi sui superset (MB55) non dà una soglia: è una scelta dell'app. |
| `durata.pausaFinaleMin` | 20 | scelta applicata | Se dall'ultima serie fatta sono passati più di 20 minuti, alla chiusura si propone la durata fino all'ultima serie (correggibile). |
| `fase.giorniAvvicinamento` | 14 | scelta applicata | Una gara A o B nei prossimi 14 giorni sposta l'attenzione sull'avvicinamento. |
| `fase.giorniSettimanaGara` | 4 | scelta applicata | Con la gara entro 4 giorni è la «settimana di gara». |
| `fase.giorniPrimaPartita` | 2 | scelta applicata | Una partita non «Principale» non apre i 14 giorni di avvicinamento: conta solo nei 2 giorni prima (niente aumenti), coerente con le 48 ore di MB25. Altrimenti con una partita a settimana non si salirebbe mai. |
| `fase.giorniDopoTorneo` | 4 | scelta applicata | Nei 4 giorni dopo un torneo si valuta il rientro. |
| `carico.giorniFinestra` | 7 | scelta applicata | Il carico recente si guarda sugli ultimi 7 giorni (non sulla settimana di calendario): di lunedì, dopo un fine settimana duro, la settimana di calendario sarebbe ancora vuota. |
| `carico.finestrePrecedenti` | 3 | scelta applicata | Il «solito» dell'atleta è la media dei 3 periodi di 7 giorni precedenti (o delle 3 settimane precedenti nei Progressi), contando solo quelli con carico registrato. |
| `fase.saltoCarico` | 1,5 | scelta applicata | Carico sportivo della settimana oltre 1,5 volte la media delle precedenti: si invita a ridurre la palestra. Non è un indicatore validato del rischio di infortunio (il rapporto acuto/cronico è contestato, MB28). |
| `fase.minSerieRpe` | 4 | scelta applicata | Servono almeno 4 serie con RPE registrato nelle ultime sedute per parlare di sforzo medio. |
| `fase.caricoAltoSedute` | 2 | scelta applicata | Sforzo medio (RPE) molto alto nelle ultime 2 sedute: niente aumenti. |
| `fase.rpeAlto` | 9 | scelta applicata | RPE medio da 9 in su: il documento invita a evitare il cedimento sistematico (MB7) ma non dà una soglia. |
| `variazione.passoRecuperoSec` | 30 | scelta applicata | «Più recupero» e «Meno recupero» cambiano la pausa di 30 secondi per volta. |
| `variazione.motivoMinCaratteri` | 5 | scelta applicata | Il motivo di una variazione si scrive in almeno 5 caratteri: non può essere vuoto. |
| `fase.settimaneMinime` | 2 | scelta applicata | Servono almeno 2 settimane precedenti con carico sportivo registrato per dire che questa è più alta del solito. |
| `garmin.giorniRecenti` | 7 | scelta applicata | I dati dell'orologio recenti si guardano sugli ultimi 7 giorni, come il carico: mai un valore solo. |
| `garmin.giorniBase` | 28 | scelta applicata | La «tua media» è quella dei 28 giorni che precedono gli ultimi 7. |
| `garmin.minimoRecenti` | 4 | scelta applicata | Servono almeno 4 giorni con il dato negli ultimi 7 per parlarne. |
| `garmin.minimoBase` | 7 | scelta applicata | Servono almeno 7 giorni precedenti con il dato per confrontare con la tua media. |
| `garmin.sogliaDeviazioni` | 1 | scelta applicata | Una media recente entro 1 deviazione standard dalla tua media è «in linea»; oltre si dice più alta o più bassa, senza giudizio. |
| `garmin.oreAggiornamento` | 6 | scelta applicata | L'aggiornamento automatico parte solo se l'ultimo è più vecchio di 6 ore. |
| `garmin.minutiTraTentativi` | 30 | scelta applicata | Dopo un tentativo, riuscito o no, non se ne fa un altro prima di 30 minuti. |
| `garmin.giorniAttivita` | 7 | scelta applicata | Allenamento di Ultimate registrato dall'orologio e non ancora nell'app: proposto in Oggi per 7 giorni (oggi compreso), con i minuti misurati; la fatica la scrive l'utente. |
| `garmin.giorniRegistrazione` | 14 | scelta applicata | Con la registrazione automatica si guardano le attività dell'orologio degli ultimi 14 giorni (oggi compreso), gli stessi di ogni aggiornamento; le più vecchie non si aggiungono da sole. Per gli stessi giorni Oggi chiede la fatica di quelle che ne sono senza. |
| `garmin.giorniAggiornamento` | 14 | scelta applicata | Ogni aggiornamento scarica gli ultimi 14 giorni (il Worker ne ammette fino a 31). |
| `prestazione.minimoMisure` | 2 | scelta applicata | Per dire «migliorato» o «peggiorato» servono almeno 2 risultati dello stesso test. |
| `prestazione.giorniLatiVicini` | 14 | scelta applicata | Destra e sinistra dello stesso test si confrontano solo se misurate a non più di 14 giorni di distanza. |
| `prestazione.periodoBreveGiorni` | 21 | scelta applicata | Sotto 21 giorni il periodo è breve: i risultati possono variare per errore di misura o per il giorno. |
| `prestazione.giorniDaGara` | 2 | scelta applicata | Un test a non più di 2 giorni da una gara è meno affidabile. |
| `prestazione.testVecchioGiorni` | 120 | scelta applicata | Con l'ultimo test di oltre 120 giorni fa si invita a ripeterli. |
| `prestazione.cmjVariabilitaPct` | 5,8 | documento di partenza (MB26) | Per l'altezza del CMJ il coefficiente di variazione è del 3,8–5,8%: sotto il limite alto una variazione non si distingue dalla variabilità. |
| `prestazione.mdcSprint10` | 0,044 | documento di partenza (MB26) | Variazione minima rilevabile (MDC95) dello sprint 0–10 m con fotocellule, in secondi. |
| `prestazione.mdcSprint20` | 0,057 | documento di partenza (MB26) | Variazione minima rilevabile (MDC95) dello sprint 0–20 m con fotocellule, in secondi. |
| `prestazione.giorniMinimiTest` | 7 | documento di partenza (MB26) | La finestra tra due test dello stesso tipo più usata negli studi è di 7 giorni: più ravvicinati si segnalano. |
| `prestazione.cambioMinimoPct` | 2,5 | scelta applicata | Soglia di partenza per i test senza dati di affidabilità (505, pro-agility, squat jump, salto in lungo): sotto il 2,5% un risultato è «stabile», ma non è una soglia validata. |
| `prescrizione.rpeMaxPrincipiante` | 7 | scelta applicata | Con esperienza breve (meno di 1 anno) lo sforzo obiettivo di forza e potenza non supera RPE 7, circa 3 ripetizioni in riserva. Scelta prudente: i guadagni di forza risultano simili con riserve diverse (MB33) e la priorità è la tecnica. |
| `prescrizione.serieMaxPrincipiante` | 3 | documento di partenza (MB32) | Con esperienza breve i lavori principali partono da al massimo 3 serie: per la forza 2–3 serie per esercizio bastano (position stand ACSM 2026, adulti sani). |
| `prescrizione.livelloAvanzato` | 3 | scelta applicata | Esercizi di livello 3 (avanzati) con esperienza breve: si suggerisce una versione più facile, senza toglierli. |
| `prescrizione.riduzioneSerieStagione` | 1 | scelta applicata | In stagione i lavori principali e complementari perdono una serie (mai sotto 2), con stessi carichi e ripetizioni. Scelta applicata ispirata al mantenimento con meno volume e intensità mantenuta (MB36, calciatori: trasferimento all'Ultimate non stabilito). |
| `prescrizione.seriePriorita` | 1 | scelta applicata | Un esercizio che allena una priorità del profilo riceve una serie in più (fino al massimo di 5). Le ricerche non dicono come distribuire le priorità: è una scelta dell'app. |
| `prescrizione.riduzioneVolumeGaraPct` | 50 | documento di partenza (MB36) | Vicino a una gara le serie scendono circa della metà, senza ridurre carico né ripetizioni: nel taper il volume scende del 41–60% mantenendo intensità e frequenza (sport prevalentemente individuali; trasferimento all'Ultimate non stabilito). |
| `prescrizione.ripetizioniMaxPotenza` | 24 | documento di partenza (MB32) | Negli esercizi di potenza con carico al massimo circa 24 ripetizioni in tutto per esercizio (volume basso-moderato e fase concentrica veloce, ACSM 2026). |
| `qualita.oreDistanzaCampo` | 3 | documento di partenza (MB35) | Palestra esplosiva e allenamento di campo nello stesso giorno: si suggerisce di separarli di almeno 3 ore. Nello studio l'interferenza con la forza esplosiva non era significativa con almeno 3 ore di distanza; l'aerobico studiato non equivale a un allenamento di Ultimate. |
| `qualita.orePrimaGara` | 48 | documento di partenza (MB25) | Tra una seduta di forza o potenza per le gambe e una partita si lasciano almeno 48 ore: è il recupero più usato dai tecnici, non una soglia sperimentale. |
| `qualita.seduteGambe` | 3 | scelta applicata | Con almeno 3 sedute, per chi gioca o punta sulla forza, si segnala se la forza per le gambe non ha almeno 2 esposizioni, una di ginocchio e una d'anca (le 2 esposizioni da MB32; la soglia delle 3 sedute è una scelta dell'app). |
| `qualita.frequenzaForza` | 2 | documento di partenza (MB32) | Se la forza è una priorità, la scheda la allena in almeno 2 sedute a settimana (ACSM 2026: almeno 2 sedute a settimana per la forza). |
| `qualita.prevenzioneSettimana` | 1 | documento di partenza (MB38) | Almeno una seduta a settimana con un lavoro per ischiocrurali o adduttori: i protocolli studiati in stagione scendono a 1 volta a settimana e funzionano con la continuità. |
| `qualita.squilibrioRapporto` | 2 | scelta applicata | Serie di spinta oltre il doppio di quelle di tirata (o viceversa), o di ginocchio oltre il doppio di quelle d'anca: si chiede se è voluto. Non è un limite: le ricerche fornite non danno un rapporto ideale. |
| `qualita.squilibrioMinSerie` | 6 | scelta applicata | Lo squilibrio si guarda solo se le due parti insieme hanno almeno 6 serie nella settimana: con pochi esercizi il rapporto non dice nulla. |
| `durata.secondiRipetizione` | 4 | scelta applicata | Tempo stimato per una ripetizione (discesa controllata e salita), per stimare la durata di una seduta. |
| `durata.secondiPreparazioneSerie` | 20 | scelta applicata | Tempo stimato per prepararsi a ogni serie (posizione, carico, respirazione). |
| `durata.secondiCambioEsercizio` | 90 | scelta applicata | Tempo stimato per passare da un esercizio al successivo (attrezzi e carichi). |
| `durata.minutiRiscaldamento` | 10 | documento di partenza (MB16) | Riscaldamento e mobilità inclusi nella durata stimata: il documento di partenza indica 8–12 minuti (indicazione di coach). |
| `durata.recuperoPredefinitoSec` | 90 | scelta applicata | Recupero usato nella stima quando la prescrizione non lo indica (come il recupero predefinito delle impostazioni). |
| `adattamento.settimane` | 4 | scelta applicata | L'andamento della scheda si guarda sulle ultime 4 settimane: abbastanza per non reagire a una seduta sola. |
| `adattamento.minSedutePreviste` | 4 | scelta applicata | Servono almeno 4 sedute previste nel periodo per parlare di aderenza. |
| `adattamento.aderenzaBassaPct` | 60 | scelta applicata | Meno del 60% delle sedute previste svolte: si propone una scheda più sostenibile (meno sedute o più brevi), mai di recuperare quelle saltate. |
| `adattamento.minSeduteDurata` | 3 | scelta applicata | Servono almeno 3 sedute svolte con la durata registrata per confrontarla con il tempo disponibile. |
| `adattamento.durataOltrePct` | 15 | scelta applicata | Durata mediana delle sedute oltre il tempo disponibile del 15%: si propone di accorciare partendo da ciò che non è prioritario. |
| `adattamento.quotaStalliPct` | 50 | scelta applicata | Almeno metà degli esercizi principali in stallo nello stesso periodo: si propone di rivedere il blocco (non lo si cambia da soli). |
| `adattamento.quotaSforzoAltoPct` | 50 | scelta applicata | Sforzo oltre l'obiettivo nella maggior parte (almeno metà) delle sedute del periodo: si propone una settimana più leggera, solo se anche un altro segnale va nella stessa direzione. |
| `adattamento.segnaliConcordi` | 2 | scelta applicata | Una settimana più leggera si propone solo se almeno 2 segnali vanno nella stessa direzione (sforzo alto, progressione ferma, campo più carico): mai per un segnale solo. |
| `volume.pesoIndiretto` | 0,5 | documento di partenza (MB41) | Nel volume per muscolo una serie conta 1 per i muscoli allenati direttamente e 0,5 per quelli coinvolti indirettamente: il conteggio «frazionario» ha avuto l'evidenza più forte nelle meta-regressioni di Pelland 2026. |
| `dose.ipertrofiaMin` | 10 | documento di partenza (MB32) | Con obiettivo massa muscolare il riferimento minimo è di 10 serie (frazionarie) a settimana per muscolo: ACSM 2026 indica volumi più alti (≥ 10 serie a settimana) per l'ipertrofia; la dose-risposta è graduale (MB41). |
| `dose.ipertrofiaAllenato` | 14 | scelta applicata | Per chi si allena da almeno un anno il riferimento sale a 14 serie a settimana per muscolo: più volume dà più crescita ma con rendimenti decrescenti (MB41). Il valore preciso è una scelta dell'app: le ricerche non danno un volume ottimale per livello. |
| `dose.forzaEsposizioni` | 2 | documento di partenza (MB32) | Con obiettivo forza ogni movimento principale (squat, stacco, spinta, tirata) compare in almeno 2 sedute a settimana, se le sedute sono almeno 2 (ACSM 2026; a parità di volume la frequenza serve soprattutto a distribuirlo, MB42). |
| `dose.forzaSerieEsposizione` | 3 | documento di partenza (MB32) | Per la forza 2–3 serie per esercizio e per seduta: con 2 esposizioni il riferimento per i gruppi principali è di circa 6 serie a settimana. |
| `dose.mantenimentoSerie` | 6 | documento di partenza (MB43) | In stagione o in pausa il volume di riferimento dei gruppi principali non supera circa 6 serie a settimana: in calciatori professionisti circa una seduta a settimana di circa 6 serie per le gambe ha mantenuto sprint, salto e forza (un solo studio, trasferimento all'Ultimate non stabilito). |
| `dose.secondarioPct` | 50 | scelta applicata | Un obiettivo secondario riceve metà del volume di riferimento del primario; per lo sport e la potenza la parte alta del corpo è trattata come secondaria. Le ricerche non dicono come combinare più obiettivi: è una scelta dell'app. |
| `dose.serieMaxComplementare` | 4 | scelta applicata | Per avvicinarsi al volume di riferimento il motore aggiunge serie agli esercizi complementari e monoarticolari fino a 4 per seduta; oltre, conviene un secondo esercizio o un'altra seduta (rendimenti decrescenti, MB41). |
| `dose.serieMaxMuscoloSeduta` | 10 | scelta applicata | Il motore non mette più di 10 serie (frazionarie) per lo stesso muscolo nella stessa seduta: il resto va in un'altra seduta. Le ricerche indicano rendimenti decrescenti (MB41) ma non un limite per seduta: è una scelta dell'app. |
| `dose.serieMaxMuscoloSettimana` | 20 | scelta applicata | Contro uno stallo non si aggiunge una serie se il muscolo supera le 20 serie (frazionarie) a settimana: tra 11 e 18 si cresce ancora ma ogni serie rende meno, oltre 20 solo per periodi brevi (docs/ricerca, massa-volume). Non è un limite di sicurezza. |
| `esperienza.giorni` | 365 | scelta applicata | Chi ha indicato un'esperienza breve non è più all'inizio dopo almeno 365 giorni dalla prima seduta registrata: con dosi minime la forza sale molto il primo anno e poi rallenta (docs/ricerca, prog-stallo). |
| `esperienza.settimane` | 36 | scelta applicata | In quell'anno servono almeno 36 settimane con una seduta svolta: conta la pratica vera, non il calendario. |
| `priorita.muscoliMax` | 3 | scelta applicata | Al massimo 3 muscoli da far crescere: con di più nessuno avrebbe davvero la precedenza. |
| `priorita.crescitaConMassa` | 18 | scelta applicata | Se l'obiettivo principale è già la massa e c'è almeno un anno di esperienza, i muscoli scelti puntano a 18 serie e gli altri scendono al minimo per crescere (dose.ipertrofiaMin). In Pelland 2026 tra 11 e 18 serie si guadagna ancora, con una resa minore per ogni serie: il valore è una scelta dell'app. |
| `priorita.serieGambeCariche` | 6 | scelta applicata | Una seduta con almeno 6 serie per le gambe da far crescere conta come carica: si tiene lontana dal campo, se i giorni lo permettono, e se non si può lo si dice. |
| `priorita.mancaMinSerie` | 2 | scelta applicata | Si spiega perché un muscolo da far crescere resta sotto il riferimento solo se mancano almeno 2 serie. |
| `priorita.minutiProva` | 15 | scelta applicata | Se manca il tempo l'app rifà la scheda con 15 minuti in più per seduta e dice quante serie ci starebbero davvero. |
| `migliora.cambiMax` | 3 | scelta applicata | «Migliora questa scheda» propone al massimo 3 cambi per volta: con di più non si capirebbe che cosa ha funzionato e non sarebbe più la stessa scheda. |
| `migliora.serieCrescita` | 2 | scelta applicata | Al massimo 2 serie a settimana in più per muscolo a ogni miglioramento: si sale per gradi e poi si riguarda. |
| `migliora.attesaGiorni` | 21 | scelta applicata | Un muscolo che ha appena ricevuto serie in più non ne riceve altre prima di 21 giorni: serve il tempo di vedere come va. |
| `scopo.forzaRepsMin` | 3 | documento di partenza (MB6) | Lavori principali con scopo forza: 3–6 ripetizioni con carichi alti (documento di partenza; ACSM 2026 indica carichi ≥ 80% 1RM per la forza, MB32). |
| `scopo.forzaRepsMax` | 6 | documento di partenza (MB6) | Limite alto della fascia di forza (3–6 ripetizioni). |
| `scopo.forzaRpe` | 8 | documento di partenza (MB33) | Per la forza sforzo obiettivo RPE 8 (circa 2 ripetizioni in riserva): i guadagni di forza sono simili con riserve diverse, quindi non serve avvicinarsi al cedimento. |
| `scopo.forzaRecuperoSec` | 180 | scelta applicata | Recupero di 3 minuti tra le serie dei lavori di forza: i recuperi lunghi sono prudenti per i lavori principali (Grgic 2017, docs/kit/05); il valore è una scelta applicata. |
| `scopo.moderataRepsMin` | 6 | scelta applicata | Nella progressione ondulata la seconda seduta dello stesso movimento è «moderata»: 6–8 ripetizioni. La fascia è una scelta dell'app; l'ondulata ha dato più forza della lineare nelle persone allenate (MB44). |
| `scopo.moderataRepsMax` | 8 | scelta applicata | Limite alto della seduta moderata (6–8 ripetizioni). |
| `scopo.ipertrofiaRepsMin` | 6 | scelta applicata | Esercizi con scopo massa muscolare: 6–12 ripetizioni. Con carichi diversi l'ipertrofia risulta simile (Currier 2023, docs/kit/05): la fascia è una scelta pratica dell'app. |
| `scopo.ipertrofiaRepsMax` | 12 | scelta applicata | Limite alto della fascia per la massa muscolare (6–12 ripetizioni); le stime dello sforzo sono più precise sotto le 12 ripetizioni (Halperin 2022). |
| `scopo.ipertrofiaRpe` | 8 | scelta applicata | Per la massa muscolare negli esercizi multiarticolari sforzo obiettivo RPE 8: più vicino al cedimento l'ipertrofia aumenta (MB33), ma il cedimento sistematico va evitato (MB7). Scelta dell'app. |
| `scopo.ipertrofiaRpeIsolamento` | 9 | scelta applicata | Negli esercizi monoarticolari, poco affaticanti, lo sforzo obiettivo sale a RPE 9 (circa 1 ripetizione in riserva), mai al cedimento come regola. Scelta dell'app basata su MB33. |
| `scopo.ipertrofiaRecuperoSec` | 120 | scelta applicata | Recupero di 2 minuti negli esercizi multiarticolari con scopo massa muscolare (recuperi lunghi con un possibile vantaggio negli allenati, Grgic 2017). |
| `scopo.isolamentoRecuperoSec` | 90 | scelta applicata | Recupero di 90 secondi negli esercizi monoarticolari. |
| `metodo.repsLineareForza` | 5 | scelta applicata | Progressione lineare (per chi inizia): stesse ripetizioni in tutte le serie, 5 per i lavori di forza. Il carico sale solo dopo 2 sedute coerenti (regola del progetto). Nei non allenati lineare e ondulata danno risultati simili (MB44). |
| `metodo.repsLineareIpertrofia` | 10 | scelta applicata | Progressione lineare con scopo massa muscolare: 10 ripetizioni in tutte le serie. |
| `stagione.rpeMaxPausa` | 7 | scelta applicata | In pausa o recupero lo sforzo obiettivo non supera RPE 7: si mantiene l'abitudine senza cercare il limite. Scelta dell'app. |
| `motore.iterazioniCorrezione` | 4 | scelta applicata | Il motore corregge la bozza al massimo 4 volte (controllo, correzione, nuovo controllo): ciò che resta si mostra all'utente con la soluzione. |
| `motore.alternativePosto` | 6 | scelta applicata | Per sostituire un esercizio della bozza si mostrano fino a 6 alternative con lo stesso scopo. |
| `campo.giorniPromemoria` | 2 | scelta applicata | Allenamento di Ultimate abituale (giorni di campo) non registrato: promemoria in Oggi nei 2 giorni successivi, per scrivere minuti e fatica. |
| `salute.pesoGiorniMax` | 30 | scelta applicata | Una pesata di Apple Salute più vecchia di 30 giorni non si propone per il profilo. |
| `salute.pesoDifferenzaKg` | 0,5 | scelta applicata | Il peso di Salute si propone se differisce di almeno 0,5 kg da quello del profilo. |
| `salute.giorniAttivita` | 7 | scelta applicata | Corse e allenamenti di frisbee di Apple Salute non ancora nell'app si propongono in Oggi per 7 giorni (oggi compreso). |
| `salute.stessoInizioMin` | 20 | scelta applicata | Una corsa di Salute che inizia entro 20 minuti da una già registrata quel giorno è la stessa: non si propone. |
| `motore.stagioneFuturaGiorni` | 42 | scelta applicata | Fase della stagione non indicata: si stima dal calendario se ci sono tornei o partite nei prossimi 42 giorni. Stima dichiarata, la risposta dell'utente la sostituisce. |
| `motore.stagionePassataGiorni` | 28 | scelta applicata | Con gare anche negli ultimi 28 giorni la stagione stimata è «in corso», con gare solo in arrivo «preparazione». |
| `motore.cavigliaSedute` | 1 | scelta applicata (MB53) | Sport di campo: equilibrio su una gamba in almeno 1 seduta a settimana (prove dal calcio, docs/kit/07). |
| `motore.prevenzioneSedute` | 2 | documento di partenza (MB63) | Fuori stagione e in preparazione adduttori, ischiocrurali ed equilibrio (o atterraggi) compaiono in 2 sedute a settimana, se ci stanno; in stagione in 1. I programmi studiati fanno 2–3 volte a settimana prima della stagione e 1 durante. |
| `motore.prevenzioneSerieBreve` | 2 | scelta applicata (MB54) | Con due sedute di prevenzione a settimana bastano 2 serie per volta: per il Nordic poche serie hanno dato aumenti di forza simili a molte (MB54). |
| `motore.forzaSerieUnica` | 4 | scelta applicata | Se un movimento principale compare in una sola seduta a settimana può arrivare a 4 serie; con due sedute restano 3 per seduta (MB20, MB32). |
| `motore.serieInizio` | 2 | documento di partenza (MB65) | Chi inizia parte da 2 serie nei lavori complementari, nel core e nella prevenzione: nei primi mesi bastano poche serie. |
| `motore.minimoSpintaTirata` | 1 | scelta applicata | Quando manca il tempo resta sempre almeno 1 esercizio di spinta e 1 di tirata nella settimana: si toglie prima il core. |
| `dose.minimoMuscolo` | 4 | documento di partenza (MB64) | Per chi gioca petto e dorsali hanno un riferimento di almeno 4 serie a settimana: è il volume più basso con un effetto misurabile sulla massa nella meta-regressione di Pelland 2026. |
| `eta.adulto` | 18 | scelta applicata (MB66) | Sotto i 18 anni la scheda ricorda che serve un adulto competente a seguire la tecnica e, per chi inizia, usa 6–8 ripetizioni al posto di quelle basse. |
| `eta.anziano` | 60 | scelta applicata (MB67) | Dai 60 anni la creazione guidata aggiunge equilibrio in 2 sedute e una salita veloce con carico moderato, evita gli esercizi più instabili e, senza sport di campo, non propone salti. |
| `eta.salitaVeloceRpe` | 6 | scelta applicata (MB67) | Dai 60 anni l'esercizio con la salita veloce si fa con un carico moderato (RPE 6): serve la velocità, non lo sforzo massimo. |
| `prestazione.cvYoyo` | 4,9 | documento di partenza (MB40) | Yo-Yo intermittent recovery test livello 1: coefficiente di variazione test-retest 4,9%. Sotto questa variazione un risultato non si distingue dalla variabilità della misura. |
| `riscaldamento.percentuale1` | 40 | scelta applicata | Rampa di riscaldamento, serie 1: carico al 40% del carico di lavoro. Scelta pratica dell'app, non una prescrizione delle ricerche; il riscaldamento non conta mai come lavoro. |
| `riscaldamento.percentuale2` | 60 | scelta applicata | Rampa di riscaldamento, serie 2: carico al 60% del carico di lavoro. Scelta pratica dell'app, non una prescrizione delle ricerche; il riscaldamento non conta mai come lavoro. |
| `riscaldamento.percentuale3` | 80 | scelta applicata | Rampa di riscaldamento, serie 3: carico al 80% del carico di lavoro. Scelta pratica dell'app, non una prescrizione delle ricerche; il riscaldamento non conta mai come lavoro. |
| `riscaldamento.ripetizioni1` | 8 | scelta applicata | Ripetizioni della serie 1 della rampa di riscaldamento (8): poche, per non stancarsi prima della serie di lavoro. |
| `riscaldamento.ripetizioni2` | 5 | scelta applicata | Ripetizioni della serie 2 della rampa di riscaldamento (5): poche, per non stancarsi prima della serie di lavoro. |
| `riscaldamento.ripetizioni3` | 3 | scelta applicata | Ripetizioni della serie 3 della rampa di riscaldamento (3): poche, per non stancarsi prima della serie di lavoro. |
| `riscaldamento.caricoMinimoKg` | 30 | scelta applicata | Sotto 30 kg di carico di lavoro la rampa non si propone: basta il bilanciere o un carico leggero. |
| `tempo.preparazioneSec` | 3 | scelta applicata | Secondi di preparazione prima di una serie a tempo (conto alla rovescia prima di iniziare la tenuta). |
| `tempo.cambioLatoSec` | 5 | scelta applicata | Secondi di pausa per cambiare lato nelle tenute unilaterali a tempo. |
| `pianificazione.anticipoMaxGiorni` | 3 | scelta applicata | Nel giorno di riposo si propone «Anticipa» la prossima seduta solo se è entro 3 giorni. |
| `blocco.settimaneMin` | 2 | scelta applicata | Durata minima di un blocco di scheda che l'utente può impostare, in settimane. |
| `blocco.settimaneMax` | 16 | scelta applicata | Durata massima di un blocco di scheda che l'utente può impostare, in settimane. |
| `motore.seduteMassime` | 6 | scelta applicata | Il motore propone al massimo 6 sedute a settimana. Le ricerche non danno un massimo: a parità di volume la frequenza serve soprattutto a distribuirlo (MB42). |
| `motore.seduteSenzaStoria` | 4 | scelta applicata | Fino a 4 sedute a settimana si propongono a chiunque le chieda; 5 e 6 solo a chi non gioca uno sport di campo, ha almeno un anno di esperienza e nelle ultime settimane ne ha già svolte almeno 4 (mediana). |
| `motore.struttureAlternative` | 2 | scelta applicata | Oltre alla struttura proposta si mostrano al massimo 2 alternative: di più sarebbe una scelta scaricata sull'utente. |
| `motore.confrontoPassoPct` | 10 | scelta applicata | Nel confronto tra strutture le quote (muscoli scoperti, esercizi persi, lavoro perso saltando una seduta) si guardano a scalini del 10%: differenze più piccole non contano. |
| `sostenuto.settimane` | 4 | scelta applicata | Il volume «abituale» è la mediana delle ultime 4 settimane complete: una settimana anomala non lo sposta. |
| `sostenuto.minSettimane` | 3 | scelta applicata | Con meno di 3 settimane con sedute svolte il volume abituale non si calcola: troppo pochi dati. |
| `qualita.coperturaPct` | 50 | scelta applicata | Un muscolo dell'obiettivo sotto metà del volume di riferimento si segnala. La soglia è una scelta dell'app: il riferimento stesso è un orientamento, non un obbligo. |
| `qualita.secondiSerie` | 150 | scelta applicata | Tempo medio di una serie in più, recupero compreso (150 secondi): serve solo a dire se il volume che manca potrebbe entrare nel tempo indicato. |
| `qualita.serieDistretto` | 5 | scelta applicata | Stesso muscolo con almeno 5 serie in due giorni consecutivi: si segnala. Le ricerche non danno una soglia; è un invito a distribuire. |
| `dose.eserciziObiettivo` | 2 | scelta applicata | Al massimo 2 esercizi obiettivo (per esempio «voglio alzare la panca»): con di più nessuno avrebbe davvero la precedenza. |
| `stallo.giorniTraSedute` | 10 | scelta applicata | Se tra una seduta e l'altra dello stesso esercizio passano in media più di 10 giorni, la causa più semplice dello stallo è la poca continuità. |
| `correzione.scartoReps` | 1 | scelta applicata | Correzione dopo la prima serie: con la fatica segnata si propone un passo in meno se le serie dopo, allo stesso carico e con lo sforzo previsto, finirebbero almeno 1 ripetizione sotto la fascia. Un passo solo, solo per oggi: quanto correggere non è studiato. |
| `stallo.caloDubbioPct` | 0,3 | scelta applicata | Un esercizio fermo la cui stima punta in giù di almeno questa percentuale a settimana può essere all'inizio di un calo: per ora non si propone lavoro in più. Provato su atleti simulati che perdono l'1% a settimana: senza questa cautela circa 2 su 100 ricevevano come prima risposta «aggiungi una serie». |
| `stallo.sforzoBasso` | 1 | scelta applicata | Stallo con uno sforzo medio sotto l'obiettivo di almeno 1 punto RPE: si propone di lavorare più vicino all'obiettivo, non di cambiare esercizio. |
| `stallo.sforzoAlto` | 0,5 | scelta applicata | Stallo con uno sforzo medio sopra l'obiettivo di almeno mezzo punto RPE: si propone una serie in meno per una o due settimane. |
| `stallo.diffusaMin` | 3 | scelta applicata | Con almeno 3 esercizi di forza fermi insieme e con sforzo pieno (e almeno metà di quelli valutati) si parla di stanchezza generale, non di esercizi da cambiare. |
| `stallo.interventiGiorni` | 84 | scelta applicata | Gli interventi contro lo stallo degli ultimi 84 giorni (12 settimane) contano per decidere il passo successivo: prima una serie, poi la fascia, la variante per ultima. |
| `settimana.oreDopoTorneo` | 72 | scelta applicata | Nella settimana modificata, dopo un torneo le gambe pesanti e i salti aspettano circa 72 ore se i giorni lo permettono. Le ricerche mostrano un recupero lento dopo più partite, senza un numero valido per tutti. |
| `taratura.rpeMeno` | 2 | scelta applicata | Una seduta è «molto facile» se tutte le serie sono in cima alla fascia e lo sforzo medio è almeno 2 punti RPE sotto l'obiettivo: solo così basta una seduta per proporre di salire. |
| `taratura.suMaxPct` | 10 | scelta applicata | Dopo una seduta molto facile il carico proposto sale al massimo del 10% (almeno un passo). |
| `taratura.sottoReps` | 2 | scelta applicata | Una seduta è «molto pesante» se la prima serie finisce più di 2 ripetizioni sotto il minimo della fascia. |
| `taratura.giuMaxPct` | 15 | scelta applicata | Dopo una seduta molto pesante, o una pausa molto lunga, il carico proposto scende al massimo del 15%. |
| `orizzonte.settimane` | 3 | scelta applicata | Il calendario guarda insieme questa settimana e le 2 dopo: abbastanza per preparare una gara, non tanto da fare finta di sapere come andrà. |
| `orizzonte.giorniAvviso` | 7 | scelta applicata | Oggi propone come sistemare i giorni prima di un torneo (o di una gara segnata come principale) negli ultimi 7 giorni; prima lo si vede nel Calendario. |
| `orizzonte.riposoPrima` | 1 | scelta applicata | Il giorno prima di un torneo la proposta lascia riposo dalla palestra. Le 48 ore di MB25 valgono per gambe pesanti e salti; il giorno libero è una scelta dell'app. |
| `orizzonte.quotaScoperto` | 0,5 | scelta applicata | Dopo una seduta saltata un muscolo è «scoperto» se nella settimana gli resta meno della metà delle serie previste, e meno del mantenimento. |
| `orizzonte.scambiMax` | 2 | scelta applicata | Dopo una seduta saltata si possono spostare al massimo 2 esercizi importanti, sempre al posto di altri: niente arretrati da recuperare. |
| `orizzonte.giorniSposta` | 14 | scelta applicata | Spostando una seduta si confrontano i prossimi 14 giorni. |
| `orizzonte.giorniProposti` | 3 | scelta applicata | Spostando una seduta si propongono i 3 giorni migliori; il calendario resta per tutti gli altri. |
| `memoria.giorniEsito` | 28 | scelta applicata | Dopo una modifica si aspettano almeno 28 giorni (4 settimane) prima di dire com'è andata: in meno tempo un miglioramento normale non si distingue dalla differenza tra due giornate. |
| `memoria.giorniDopo` | 84 | scelta applicata | Gli effetti di una modifica si guardano per 84 giorni (12 settimane) al massimo, o fino alla modifica successiva dello stesso esercizio. |
| `memoria.sedute` | 4 | scelta applicata | Servono almeno 4 sedute dell'esercizio dopo la modifica. |
| `memoria.rifiuti` | 3 | regola del progetto | Lo stesso cambio rifiutato 3 volte, in giorni diversi, diventa una preferenza visibile e cancellabile (deciso dall'utente). Gli avvisi su calo, disagio, stanchezza e gare non si spengono così. |
| `memoria.giorniStorico` | 365 | scelta applicata | Rifiuti, modifiche già provate e risposta agli esercizi si guardano sull'ultimo anno. |
| `richieste.insiemeMax` | 2 | scelta applicata | Fino a 2 cose diverse nella stessa richiesta l'app chiede da quale partire; oltre propone per prima la richiesta per Claude. |
| `richieste.scelteMax` | 6 | scelta applicata | Quanti esercizi simili si mostrano quando il nome scritto ne indica più di uno. |
| `memoria.periodiMin` | 2 | scelta applicata | Un esercizio «funziona con te» solo se è salito in almeno 2 periodi distinti di 8 settimane: la risposta è personale e si ripete solo in parte, quindi un periodo solo non basta (docs/ANALISI_INTELLIGENZA.md, fonte 9). |
| `rientro.giorni` | 21 | scelta applicata | Dopo 21 giorni senza un esercizio si parla di rientro: prima si riprende da dove si era. |
| `rientro.giorniLunga` | 56 | scelta applicata | Oltre 56 giorni (8 settimane) la pausa è lunga: riduzione del carico più ampia. |
| `rientro.seriePct` | 55 | scelta applicata | Nella prima settimana dopo una pausa si fa circa il 55% delle serie: forza e massa tornano in fretta, ma i muscoli non sono più abituati (docs/ricerca, stag-rientro: 50–60%, scelta prudente). |
| `rientro.serieDopoPct` | 75 | scelta applicata | Nella seconda settimana dopo una pausa si fa circa il 75% delle serie, poi torna la scheda (docs/ricerca, stag-rientro: scelta prudente). |
| `rientro.menoPct` | 10 | scelta applicata | Al rientro il carico proposto è circa il 10% in meno. Le ricerche non fissano un valore: è una partenza prudente che si corregge dopo la prima seduta. |
| `rientro.risalitaPct` | 5 | scelta applicata | Nelle sedute di ripresa si risale di circa il 5% per volta (almeno un passo), mai oltre il carico di prima della pausa. |
| `rientro.sedute` | 4 | scelta applicata | Le prime 4 sedute dopo una pausa sono di ripresa: si risale più in fretta e non contano per lo stallo. |
| `progressione.passoGrandePct` | 10 | scelta applicata | Se il passo di carico è più del 10% del carico attuale, prima si aggiungono ripetizioni oltre la fascia. |
| `progressione.repsExtraPassoGrande` | 2 | scelta applicata | Quante ripetizioni oltre la cima della fascia servono prima di un salto di peso grande. |
| `blocco.sostituzioniMax` | 2 | scelta applicata | Tra un blocco e l'altro si propongono al massimo 2 esercizi sostituiti: continuità prima della varietà. |
| `blocco.sedutePerSerie` | 3 | scelta applicata | Servono almeno 3 sedute dell'esercizio per dire quante serie si fanno di solito. |
| `suggerimenti.giorniGara` | 3 | scelta applicata | Da 3 giorni prima di una gara (e fino a 3 dopo un torneo) Oggi guarda le sedute vicine e propone di alleggerirle o spostarle. |
| `suggerimenti.giorniPrimaGara` | 2 | scelta applicata | Sono «a ridosso» della gara le sedute dei 2 giorni prima (la pratica più comune tra i tecnici è lasciare 48 ore, MB25). |
| `suggerimenti.giorniRientro` | 4 | scelta applicata | Dopo un torneo si parla di rientro per la prima seduta entro 4 giorni. |
| `suggerimenti.giorniSaltate` | 14 | scelta applicata | Le sedute saltate o senza esito si guardano su 2 settimane. |
| `suggerimenti.saltateMin` | 3 | scelta applicata | Con 3 sedute non svolte in 2 settimane si chiede se i giorni previsti sono troppi. |
| `suggerimenti.giorniRifiuto` | 14 | scelta applicata | Una proposta sulla scheda chiusa dall'utente non ricompare in Oggi per 14 giorni. |
| `variazione.rpeMax` | 10 | regola del progetto | Lo sforzo obiettivo si scrive sulla scala RPE, che arriva a 10. |
| `variazione.recuperoMaxSec` | 600 | regola del progetto | Un recupero tra le serie si può scrivere fino a 600 secondi (10 minuti). |
| `chiusura.avvisoGiorni` | 7 | scelta applicata | Oggi ricorda la data di chiusura della scheda negli ultimi 7 giorni (scelta pratica: il tempo di pensare alla scheda dopo). |
| `blocco.settimanePredefinite` | 6 | scelta applicata | Durata proposta per un blocco quando l'utente non ne ha scelta una (scelta pratica dell'app, modificabile). |
| `mappa.livelli` | 3 | scelta applicata | Intensità di colore della mappa dei muscoli della scheda: tre gradini in proporzione al muscolo con più serie. Serve solo a disegnare i numeri, che restano scritti accanto. |
| `test.recuperoTraProveSec` | 120 | scelta applicata | Recupero proposto tra un test atletico e il successivo nella giornata dei test (protocolli diversi chiedono recuperi diversi: si può cambiare). |
| `test.valoreLontano` | 1.6 | scelta applicata | Un risultato di un test oltre 1,6 volte (o sotto 1/1,6) dal proprio ultimo risultato è quasi sempre un errore di battitura: si chiede conferma, non si rifiuta. |
| `giornata.giorniSolito` | 28 | scelta applicata | Come stai «di solito» è la mediana delle sensazioni scritte nei 28 giorni prima. |
| `giornata.registrazioniMin` | 5 | scelta applicata | Con meno di 5 registrazioni il «solito» non si conosce. |
| `giornata.valoreBrutto` | 4 | scelta applicata | Una sensazione conta solo se è negativa in assoluto: 4 o 5 di stanchezza e indolenzimento, 1 o 2 di sonno e recupero (scala da 1 a 5). |
| `giornata.sensazioniMin` | 2 | scelta applicata | Servono almeno 2 sensazioni peggiori del solito perché l'app chieda se togliere una serie agli esercizi secondari: una sola è normale variabilità. |
| `velocita.differenza` | 0,08 | scelta applicata | Tra due giorni, a parità di carico, la velocità media del bilanciere si dice cambiata solo se la differenza è di almeno 0,08 m/s (o più, se le riprese erano meno precise): negli studi la stessa persona varia da sola di circa 0,06–0,11 m/s. |
| `velocita.differenzaPicco` | 0,15 | scelta applicata | Lo stesso per la velocità massima, che si usa nei lavori di potenza e varia di più (circa 0,11–0,19 m/s nello squat, Weakley 2020). |
| `velocita.giorniSolito` | 3 | scelta applicata | Il proprio «solito» è la mediana degli ultimi 3 giorni con lo stesso carico: un giorno storto non lo sposta. |
| `velocita.giorniMin` | 2 | scelta applicata | Con almeno 2 giorni il proprio solito può bastare da solo per un consiglio; con uno solo serve che la fatica lo confermi. |
| `velocita.rettaGiorni` | 56 | scelta applicata | Con un carico mai misurato si usa la propria linea tra carico e velocità, dalle misure delle ultime 8 settimane: più indietro la forza può essere cambiata. |
| `velocita.rettaPunti` | 3 | scelta applicata | Per la propria linea servono almeno 3 misure. |
| `velocita.rettaDistanzaPct` | 15 | scelta applicata | I carichi misurati devono distare almeno il 15%: con carichi vicini la linea è decisa dal caso. L'app non va mai oltre i carichi già misurati. |
| `velocita.margineGenerale` | 0,1 | scelta applicata | Quanto si deve uscire dalla fascia media degli studi perché conti qualcosa: 0,10 m/s, circa quanto le tabelle dello stesso esercizio differiscono tra loro. |
| `velocita.marginePicco` | 0,24 | scelta applicata | Lo stesso per la velocità massima nella girata: due deviazioni standard tra i pesisti di Weakley 2026. |
| `velocita.potenzaPctMin` | 40 | scelta applicata | Per l'esplosività la fascia della girata va dalla velocità al 40% a quella all'80% del massimale. |
| `velocita.potenzaPctMax` | 80 | scelta applicata | Oltre l'80% del massimale la girata allena più la forza che la velocità. |
| `velocita.sforzoScarto` | 1 | scelta applicata | La fatica conferma la velocità se è almeno 1 punto RPE sopra o sotto l'obiettivo. Sforzo e velocità insieme dicono di più della sola velocità (Balsalobre 2021). |
| `velocita.recuperoExtraSec` | 30 | scelta applicata | Se la prima serie misurata è più lenta del solito si aggiungono 30 secondi di recupero e si rimisura prima di togliere peso: è la regola proposta da Weakley 2020. |
| `velocita.caloRipetizioni` | 3 | scelta applicata | Il calo nella serie si commenta solo da 3 ripetizioni in su. |
| `velocita.caloPotenza` | 10 | scelta applicata | Esplosività: oltre il 10% di calo si consiglia di fare meno ripetizioni (per salto e scatto è meglio fermarsi con poco calo: Jukic 2023, Włodarczyk 2021). |
| `velocita.caloForza` | 25 | scelta applicata | Forza: oltre il 25% di calo non serve andare (Hickmott 2022: fino al 25% i risultati di forza sono migliori). |
| `velocita.caloMassa` | 20 | scelta applicata | Massa muscolare: sotto il 20% di calo si può fare una ripetizione in più (Hickmott 2022: sopra il 20–25% il muscolo cresce di più). |
| `esecuzione.scartoPct` | 10 | scelta applicata | Negli esercizi che salgono in verticale lo spostamento orizzontale si segnala oltre il 10% della corsa. Negli studi non c'è un valore «giusto»: è una scelta del progetto. |
| `esecuzione.scartoCm` | 5 | scelta applicata | E comunque mai sotto i 5 cm: la misura può sbagliare di circa 1 cm. |
| `esecuzione.unaOgni` | 3 | scelta applicata | Una ripetizione storta su tre basta per segnalarlo; una su cinque no. |
| `esecuzione.formaCm` | 3 | scelta applicata | Una ripetizione è diversa dalle altre se il bilanciere se ne discosta di oltre 3 cm. |
| `esecuzione.ripetizioniMin` | 3 | scelta applicata | Per dire se le ripetizioni sono uguali, o se la discesa cambia, ne servono almeno 3. |
| `esecuzione.corsaPct` | 10 | scelta applicata | La corsa si è accorciata se perde almeno il 10% (con la fatica nello squat si scende meno: Hooper 2014). |
| `esecuzione.corsaCm` | 4 | scelta applicata | E comunque almeno 4 cm, più di ciò che la misura può sbagliare. |
| `esecuzione.discesaPct` | 35 | scelta applicata | La discesa «sfugge» se l'ultima dura almeno il 35% in meno delle altre (con la fatica si tende a scendere più in fretta: van den Tillaar 2014). |
| `giornata.sensazioniSenzaStoria` | 3 | scelta applicata | Senza abbastanza registrazioni per conoscere il «solito» ne servono 3 su 4 negative. |

## Che cosa dicono le ricerche (e che cosa no)

Le fonti verificate su PubMed (`docs/kit/05_verifica_fonti.md`, punti MB32–MB40: abstract letti, con PMID e DOI) aggiungono
raccomandazioni ACSM 2026, RIR, sprint e pliometria, allenamento concorrente, taper, deload, prevenzione settimanale, richieste
fisiche dell'Ultimate e affidabilità di Yo-Yo e velocità massima.

Le ricerche integrative (`docs/kit/04_ricerche_integrative.md`, punti MB20–MB31) confermano alcune scelte e ne correggono altre:
- **Confermato:** carichi alti e poche serie per la forza, niente cedimento sistematico, RPE/RIR utili ma sottostimati lontano dal cedimento, stima del massimale affidabile con 3–6 ripetizioni e meno oltre le 10, una seduta settimanale che mantiene la forza in stagione, 48 ore tra forza o potenza e gara.
- **Corretto:** 2–3 serie per esercizio principale bastano e 4–6 non sono superiori (la nota «poche serie» parte sotto le 2); i contatti pliometrici non hanno un numero ottimale dimostrato (la segnalazione parte da 80); la variazione minima dei test dipende dal test (CMJ 5,8%, sprint con fotocellule 0,044 e 0,057 s).
- **Non stabilito dalle ricerche** (quindi resta «scelta applicata»): volume settimanale ottimale per atleti di Ultimate, durata del taper per tornei di più giorni, definizione di stallo, deload, valori di riferimento dei test per maschi di 18–25 anni, protocolli ufficiali WFDF o USA Ultimate di prevenzione e recupero.
- **Rapporto acuto/cronico (ACWR):** contestato; l'app non lo usa per prevedere infortuni e lo dice nelle segnalazioni sul volume.

Il documento `docs/kit/07_isometrie_sprint_caviglia.md` (MB50–MB55, dicembre 2026) aggiunge: tenute isometriche pesanti e
allungate utili con poca fatica ma non sostitutive della forza dinamica (MB50); tendini che si adattano all'intensità del carico, non
al tipo di contrazione (MB51); sprint normali efficaci quanto quelli con slittino per l'accelerazione (MB52); equilibrio su una gamba
per la caviglia, con prove dal calcio e una sola prova diretta, piccola, nell'Ultimate (MB53); Nordic a volume basso sufficiente per
la forza eccentrica, con risultati discordanti sull'architettura del muscolo (MB54); superset efficienti a parità di volume, con
più fatica percepita, meglio tra muscoli opposti (MB55).

Il documento `docs/kit/09_revisione_motore_fonti.md` (MB62–MB69, dicembre 2026) aggiunge: pochi salti e facili all'inizio, prevenzione
secondo la fase, serie e frequenza per forza e massa, chi inizia, ragazzi, persone anziane, polpacci e attività aerobica. Accanto a ogni
fonte è scritto se è stato letto il testo intero o il riassunto.

**Pratica dei preparatori** (non una fonte scientifica). Alcune schede reali di preparazione per l'Ultimate, viste come esempi e non
come regola, hanno confermato scelte già presenti (potenza e salti per primi, prevenzione per ischiocrurali, adduttori e core in ogni
settimana) e suggerito tre cambiamenti: superset tra i lavori complementari per stare in un'ora, polpacci anche con due sedute,
esercizi comuni che mancavano nel catalogo. Non sono stati presi: scarico e blocchi fissi (le ricerche non danno una durata, l'app usa
la fase verso i tornei e i segnali concordi), sedute di campo con salti e sprint fatte dall'app (si possono comporre a mano dal
catalogo).

## Limiti noti

- I massimali stimati sono stime: senza RPE o RIR registrati possono risultare per difetto.
- Per i lavori unilaterali la stima e il carico suggerito usano i due lati insieme (non uno per lato).
- In stagione, con tornei entro 14 giorni, «Sali» compare di rado: è voluto.
- Il passo dei carichi è 2 kg solo per esercizi con manubri o kettlebell senza alternative a dischi o cavi; altrimenti 2,5 kg, o il «passo dei kg» scelto nelle impostazioni.
- Per gli esercizi con manubri il carico è quello che scrivi (per esempio per manubrio): la stima è nella stessa unità.
- Il volume «giusto» per gruppo muscolare e le durate delle fasi non esistono nelle fonti: l'app non li inventa.
- L'app non misura la prestazione di gioco; la velocità di corsa solo se la registri con uno strumento valido. La velocità del bilanciere viene da un video: mai confrontata con un encoder, le soglie dei consigli sono scelte del progetto.
- Esercizi e dosaggi di decelerazione (frenata da corsa, atterraggi) restano orientativi: le ricerche fornite non danno dosaggi.
- Equilibrio, sprint di accelerazione e tenute isometriche hanno dosi orientative: le ricerche (docs/kit/07) dicono che cosa funziona, non quanto ne serve a chi gioca già due volte a settimana.
- Modelli della creazione guidata, tempi medi della durata e soglie di equilibrio e adattamento sono scelte applicate, dichiarate in `parametri.js`.
- Nessuna diagnosi né riabilitazione: con dolore o infortuni ci si rivolge a un professionista.

## Dati dell'orologio (Garmin)

Nella card «Recupero» di Progressi, sotto le sensazioni scritte dall'utente, compaiono cinque dati che arrivano dal suo account Garmin (tramite il Worker, `docs/GARMIN.md`): **frequenza a riposo**, **HRV notturna**, **durata del sonno**, **stress medio** e **ricarica della Body Battery**. Si salvano per giorno (`garmin-AAAA-MM-GG`, un solo record per giorno: riscaricare lo stesso giorno aggiorna, non duplica) e **non vengono mai stimati**: un dato che Garmin non manda resta mancante.

- **Mai un valore solo, mai un giudizio** (`core/garmin.js`, `confrontoRecupero`): si confronta la media degli **ultimi 7 giorni** con la **media personale** dei 28 giorni precedenti; con la deviazione standard di quei giorni si dice «in linea», «più alta» o «più bassa» della propria media. Non si dice «meglio» o «peggio», non c'è un punteggio di prontezza o di rischio e non si dà nessuna indicazione di allenamento.
- **Pochi dati**: sotto i minimi dei parametri `garmin.*` si dice che servono più giorni invece di concludere.
- I punteggi e i testi di interpretazione di Garmin (punteggio del sonno, frasi di feedback) **non si salvano né si mostrano**: l'app usa solo i numeri misurati.
- Il diario del recupero (sensazioni 1–5) resta separato e solo contesto.
- **Allenamenti dall'orologio** (attività di Garmin): con i giorni si salvano anche le attività registrate con l'orologio, solo
  giorno e ora di inizio, tipo di Garmin, durata, distanza e frequenza cardiaca media e massima (mai nome, posizione o punteggi
  come «training effect» o carico di Garmin). L'utente sceglie nella schermata Garmin quali tipi contano come Ultimate (finché
  non sceglie, quelli con «ultimate» nella chiave, dichiarati come supposizione). Un'attività di quei tipi che non è già
  nell'app (nessun allenamento di Ultimate, partita, torneo o altra attività in quel giorno) compare in **Oggi** per
  `garmin.giorniAttivita` giorni con i **minuti misurati**; «Registra» apre il modulo già compilato (ora, durata, id delle
  attività in `garminIds`, campo facoltativo) e, salvato, chiede subito la **fatica**. Il carico resta RPE × minuti: i minuti
  sono misurati, la fatica la scrive l'utente, **mai** dedotta dalla frequenza cardiaca o da un punteggio. Nei tornei si
  registra per giornata come prima. Più attività nello stesso giorno si sommano.
- **Riconoscimento e registrazione automatica** (0.35.0, `categoriaTipo`, `pianoRegistrazione`, `repo.registraDaOrologio`): ogni
  tipo di attività di Garmin è **Ultimate**, **Corsa** oppure «Non registrare». Vince la scelta dell'utente nella schermata
  Garmin (`garminCategorie`; la scelta delle versioni precedenti, `garminTipiUltimate`, resta valida); senza scelta l'app
  **suppone** dal nome della chiave («ultimate» → Ultimate; «running», «trail_running», «treadmill_running», «virtual_run»… →
  Corsa) e lo dice («supposto dal nome»). Con «Aggiungi le attività al calendario» (0.36.0; prima «Aggiungi da sole al calendario») (`garminRegistraAuto`, acceso di default) le
  attività riconosciute degli ultimi `garmin.giorniRegistrazione` giorni entrano nel calendario da sole, dopo ogni
  aggiornamento e all'apertura dell'app: stato «svolto», ora e minuti misurati, misure dell'orologio copiate nell'attività
  (`orologio`: durata, distanza, battito medio pesato sui minuti e massimo; restano anche se si cancellano i dati Garmin),
  `origine: 'orologio'`. Regole: le attività di Ultimate dello stesso giorno sono **un** allenamento, ogni corsa è a sé; se nel
  calendario c'è già l'attività di quel giorno (Ultimate o partita di un giorno, corsa senza orologio) le misure si
  **collegano** a quella (una prevista diventa svolta con i minuti misurati; ciò che l'utente ha scritto non si sovrascrive mai);
  un torneo o un'attività di più giorni prende solo il collegamento (le giornate le registra l'utente); una «saltata» non si
  tocca; un'attività dell'orologio già legata a un'attività dell'app, **anche eliminata**, non si riprende (eliminarla vuol dire
  «non la voglio»). Ripetibile senza doppioni, in una transazione. La **fatica non si deduce mai**: finché manca, il carico manca
  (non si stima) e Oggi chiede «quanto è stata faticosa?» con le misure. Nella corsa il **passo medio** si calcola da durata e
  distanza (detto «calcolato»); distanza e battito si mostrano solo se li hanno tutte le attività sommate. Con l'interruttore
  spento Oggi propone le attività riconosciute non ancora nell'app (Ultimate e corsa) e «Registra» apre il modulo già compilato; al
  salvataggio le misure si copiano nell'attività come nella registrazione automatica. Il carico «fuori palestra» comprende Ultimate, gare, corse
  e altre attività; il confronto tra periodi conta le corse e, se tutte hanno la distanza, i chilometri; nella richiesta a
  Claude la corsa porta solo la distanza (`distanceKm`).
- **Aggiornamento automatico**: all'apertura dell'app e al ritorno in primo piano, se Garmin è collegato, l'opzione è attiva e l'ultimo aggiornamento ha più di 6 ore, i dati si scaricano da soli (ultimi 14 giorni, senza duplicati). Senza rete o con un errore non succede nulla di visibile e si riprova non prima di 30 minuti. Una PWA **non può aggiornarsi con l'app chiusa** (iPhone non lo permette senza un server): i dati si aggiornano quando l'app si apre.

## Apple Salute (app nativa, 0.51)

`core/salute.js`, `ui/salute.js`, `ios-app/ios/App/App/Salute.swift`. Tutto **spento di default** (Profilo → Impostazioni → Apple Salute) e solo nell'app iOS; le regole sono le stesse del resto dell'app: si scrive ciò che è successo, si propone ciò che arriva.

- **Scrittura**: una seduta completata o parziale, chiusa lo stesso giorno a cui è registrata, diventa un allenamento di forza con inizio e fine (fine = chiusura, inizio = fine meno la durata con la seduta aperta). **Mai calorie**, che l'app non misura. Riaprendo e richiudendo si sostituisce; annullando si toglie. Se un'altra app ha già un allenamento di forza negli stessi orari (almeno metà della durata) non si scrive. Le sedute di prima dell'accensione non si aggiungono. Una seduta inserita a memoria in un altro giorno non si scrive: gli orari sarebbero inventati.
- **Peso corporeo**: si propone in Oggi se la pesata ha al massimo `salute.pesoGiorniMax` giorni, è più recente dell'ultimo peso scritto dall'utente e differisce di almeno `salute.pesoDifferenzaKg`. Cambia il profilo solo con un tocco.
- **Corse e frisbee** registrati da altre app negli ultimi `salute.giorniAttivita` giorni si propongono in Oggi; accettando nasce un'attività «svolta» con i minuti misurati e **senza fatica**, che la scrive l'utente. Niente doppioni: mai due volte la stessa attività, né un Ultimate in un giorno che ha già un allenamento o una gara, né una corsa entro `salute.stessoInizioMin` minuti da una già registrata; con Garmin collegato ciò che Garmin scrive in Salute non si ripropone.
- **Sforzo** (0.73, `saluteSforzo`, facoltativo e spento, da iOS 18): insieme all'allenamento si può scrivere lo sforzo della seduta (1–10) **scritto dall'utente**. Senza un valore scritto non si scrive niente: mai dedotto dalle serie o dal battito.
- HealthKit non dice a un'app se la lettura è stata rifiutata: con il permesso negato semplicemente non arriva niente.

## Com'è andata la scheda (resoconto)

`core/resoconto.js`. Per una scheda e un periodo (di norma da quando è stata seguita fino a oggi, o fino all'ultimo giorno in cui è stata la scheda attuale) descrive **solo ciò che è stato registrato**: sedute svolte, parziali, saltate e fuori scheda; costanza (svolte su previste, se la scheda aveva giorni scelti); serie di lavoro e serie per muscolo (a settimana); RPE medio e durata; per ogni esercizio la **media delle prime e delle ultime `resoconto.seduteConfronto` sedute** (con meno di sei se ne usano meno: una giornata particolare non ribalta il risultato) con **la stessa misura** (carico, ripetizioni o durata; mai misure mescolate); esercizi sempre saltati; test dello stesso tipo e protocollo; carico RPE × minuti (palestra e Ultimate, stimato dichiarato); sensazioni di recupero e dati dell'orologio nel periodo **confrontati in parole con i giorni prima** («in linea», «più alta», «più bassa», stesse regole e stessi parametri `garmin.*`); variazioni applicate alla scheda con il loro motivo.

- **Niente voti e niente cause**: il resoconto non dice se la scheda «è andata bene» né perché i numeri sono cambiati. Il riscaldamento non conta; i dati mancanti si dichiarano e non si stimano.
- **Dove compare**: dal dettaglio della scheda («Com'è andata»); in forma breve quando si cambia scheda attuale (si può annullare il cambio); nella richiesta a Claude (`previousProgramReport`).
- **Richiesta a Claude**: si sceglie il **periodo da analizzare** (4, 8 o 12 settimane, oppure da quando si segue la scheda attuale, da 4 settimane a un anno). Due blocchi opzionali, sempre visibili nel riepilogo prima della copia: «Com'è andata la scheda attuale» e «Recupero e orologio» (`recentRecovery`: sensazioni degli ultimi 14 giorni e medie dell'orologio degli ultimi 7 giorni contro i 28 precedenti). Solo numeri: **mai le note**, mai il nome, mai punteggi o testi di Garmin. La regola 18 della richiesta dice a Claude di usarli come **contesto**, mai come diagnosi né giudizio sulla salute.

