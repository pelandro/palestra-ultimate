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
- **Riscaldamento** (0.13.0): si **aggiunge** con «Aggiungi riscaldamento» (anche più volte, ognuna con il suo carico: la nuova parte dai
  valori dell'ultimo riscaldamento, o vuota la prima volta) e sta in testa all'esercizio, nell'ordine in cui si fa. **Non toglie mai
  serie di lavoro**: prima della 0.13.0 un tasto nel pannello trasformava una serie di lavoro in riscaldamento, e la scheda ne perdeva una.
  Ora quel tasto non c'è; un riscaldamento messo per sbaglio si riporta tra le serie di lavoro con «Non è un riscaldamento».
- **Gruppo muscolare**: serie *dirette* (gruppo principale dell'esercizio) e *indirette* (altri gruppi coinvolti, solo per spinte e
  tirate): si mostrano separate, mai sommate e senza pesi inventati. Si vede anche il volume **per capacità** (forza, potenza,
  pliometria, core, prevenzione…) e i **contatti pliometrici** (ripetizioni di salto su tutte le righe).
- **Controlli** (segnalazioni, non divieti): troppi esercizi dello stesso movimento nella stessa seduta, salti dopo la forza
  pesante, contatti pliometrici alti, serie dei lavori principali fuori dalla fascia 3–5, capacità senza nessun lavoro diretto,
  salto brusco del volume rispetto alle ultime settimane (solo con dati reali). Il volume «giusto» per gruppo non esiste nelle
  fonti: l'app non lo dichiara.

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
`qualita.squilibrioMinSerie` serie), priorità allenate e frequenza della forza (`qualita.frequenzaForza`, MB32), prevenzione almeno
`qualita.prevenzioneSettimana` volta a settimana (MB38), forza pesante o salti lo stesso giorno del campo (meno di `qualita.oreDistanzaCampo`
ore, MB35) o entro `qualita.orePrimaGara` ore da una partita (MB25), gambe pesanti in giorni consecutivi e le segnalazioni sul volume.

Per proporre un aumento, la progressione richiede allenamenti distinti e confronta le serie svolte sia con la prescrizione storica sia con quella attuale. Se la stessa seduta contiene più voci dello stesso esercizio, il confronto le lascia fuori. La stima del massimale usa una sola stima per allenamento, dalla serie migliore tra tutte le sue voci. Un carico pari o inferiore al passo di regolazione non produce un consiglio numerico di riduzione.

## Durata stimata

`durataSeduta` (`durata.js`) somma riscaldamento (`durata.minutiRiscaldamento`, MB16), lavoro (ripetizioni × `durata.secondiRipetizione`
oppure la durata scritta), preparazione di ogni serie, recuperi scritti (o quello predefinito delle impostazioni) e cambi di esercizio.
Nei lavori unilaterali il lavoro raddoppia (due lati) ma il recupero no; in superset c'è un recupero per giro, il più lungo. I tempi medi
sono **scelte applicate**: la stima serve a capire se una seduta sta nel tempo disponibile, non a cronometrare. Se una seduta supera i
minuti del profilo, `proposteRiduzione` dice che cosa togliere per primo: esercizi complementari che non allenano una priorità, poi una
serie dai complementari prioritari, poi una serie dai principali sopra il minimo (`volume.serieMinPrincipale`). **Mai la prevenzione.**
Sono proposte: le applica l'utente.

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

## Alternative tipizzate

`alternativeTipizzate` (`alternative.js`) divide le alternative di un esercizio per tipo: **molto simile** (equivalenti del catalogo),
**più facile** (regressione), **più difficile** (progressione), **stesso schema** (stesso movimento e, nei salti, stesso piano),
**stessa capacità** (stessa categoria, famiglia e piano), **con altra attrezzatura** e **più leggera** (per una limitazione dichiarata:
sempre senza diagnosi). Si escludono gli esercizi da evitare e, se l'attrezzatura è indicata, quelli che non si possono fare.
La sostituzione in seduta e «Aggiungi alternativa» nell'editor usano lo stesso ordine (`preferitiPerSostituzione`).

## Creazione guidata

«Crea con la guida» (`generatore.js`, `ui/guidata.js`) è facoltativa e non usa l'AI: quattro scelte (sedute a settimana, minuti, priorità,
giorni) e una **bozza** che si apre nell'editor normale, dove si cambia tutto prima di salvarla. La bozza:

- segue modelli di seduta per 1–4 sedute nell'ordine del documento di partenza (salti e potenza, forza principale, una gamba, parte
  alta, core, prevenzione: MB16) e copre le capacità complementari (MB4, MB11). **Modelli e distribuzione sono scelte applicate**, non
  risultati di ricerca;
- sceglie dal catalogo solo esercizi compatibili con attrezzatura, esercizi da evitare ed esperienza (fino al livello 2 per chi inizia
  o non l'ha indicata, preferendo i più semplici);
- aggiunge un posto per ogni priorità (al massimo in due sedute);
- prende serie e ripetizioni da `prescrizioneConsigliata` (con il perché di ogni numero);
- per stare nei minuti toglie prima i posti facoltativi che non allenano una priorità, poi serie dei complementari e dei principali
  sopra il minimo; mai la prevenzione. Se non basta lo dice;
- assegna i giorni scelti evitando, se possibile, i giorni di partita e quelli prima;
- dichiara i posti che non ha potuto riempire invece di inventare, e passa dal controllo di qualità.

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

## Massimali e carichi

Tre cose distinte, sempre con data, origine e affidabilità, mai mescolate:

1. **Massimale testato**: dato misurato da una «Prova di forza» (carico, ripetizioni, data, protocollo). Fino a 10 ripetizioni si
   converte in massimale equivalente (formula di Epley); oltre resta un dato misurato ma non si usa per calcolare i carichi.
2. **Massimale stimato**: calcolato dalle serie di lavoro normali con la formula di Epley su «ripetizioni + riserva». La riserva
   viene da RIR o RPE (10 − RPE); senza sforzo registrato la serie è trattata come vicina al cedimento (la stima può risultare
   per difetto, mai per eccesso). Non entrano serie lontane dal cedimento, oltre 10 ripetizioni, né il peso corporeo automatico.
   Ogni seduta dà la sua migliore stima; la stima attuale è la **mediana delle ultime 3 sedute** (con 2 sedute vale la più bassa,
   con 1 sola è solo indicativa), così una serie o una seduta anomala non la sposta. Dopo 12 settimane è «datata».
3. **Ultimo carico usato**: l'ultimo carico di lavoro scritto, con ripetizioni e sforzo di quella seduta.

**Gerarchia**: conta la fonte più recente e affidabile. Una prova recente guida i calcoli finché non c'è una stima solida
(almeno 2 sedute e affidabilità non bassa) più nuova; una prova datata viene usata con bassa affidabilità e si invita a ripeterla;
se prova e stima divergono di almeno il 10% lo si dice. Nessun massimale è definitivo e il carico di ogni serie si può sempre cambiare.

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
  registrato e non oltre l'obiettivo, nessun disagio, fase del calendario che lo consente. Il passo è uno solo.
- **Resta**: in tutti gli altri casi (ripetizioni sotto il massimo della fascia: si sale di ripetizioni prima del carico; sforzo non
  registrato; carico appena cambiato; fase di gara).
- **Scendi**: 2 sedute di fila con sforzo oltre l'obiettivo o ripetizioni sotto la fascia.
- **Varia**: stallo documentato, cioè 4 sedute senza miglioramento della stessa misura; nelle fasi che fermano gli aumenti (gara vicina, torneo, rientro, sforzo molto alto) l'esito è «resta»: niente novità.
- **Chiedi**: esercizio saltato in 2 delle ultime 3 sedute: l'app chiede il perché e offre alternative, non lo presume.
- Le sedute saltate non si recuperano; quelle parziali contano solo per le serie fatte.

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
*dopo il torneo*, *nessuna gara in calendario* (la fase non si può dedurre). Nessuna durata o percentuale fissa per fase: le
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
  **Calendario → settimana**: il totale con la scomposizione palestra / Ultimate e gare.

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

## Superset

Un **superset** è una coppia di esercizi fatti uno dopo l'altro: una serie del primo, una serie del secondo, e **un solo recupero** a fine giro. Serve a risparmiare tempo, non a fare di più. L'app non li propone mai da sola e non sono la regola: un esercizio alla volta resta il modo normale.

**Nessuna delle ricerche fornite parla di superset** (né i documenti di partenza, né i punti MB1–MB31). Le regole qui sotto sono quindi **scelte prudenti dell'app**, non risultati di studi, e sono dichiarate come tali. Il principio: il superset può togliere tempo ai lavori leggeri e complementari, mai qualità alla forza, ai salti e alla potenza (MB17 dice solo che i complessi e il contrasto sono un'opzione, non un obbligo).

Si possono abbinare solo due esercizi che stanno uno dopo l'altro nella scheda e soddisfano **tutte** queste condizioni (le calcola `compatibili()` in `core/superset.js` dai dati del catalogo e dal recupero scelto):

- **Mai** salti e pliometria, potenza (lanci, kettlebell swing, power clean e simili) o condizionamento: richiedono recupero completo e qualità massima.
- **Mai** due lavori «impegnativi» (principali, o con recupero di almeno 120 secondi, parametro `superset.recuperoEsigenteSec`). Unica eccezione: spinta e tirata complementari su gruppi diversi (per esempio panca con manubri e rematore con petto appoggiato), perché usano muscoli opposti.
- **Mai** due esercizi dello stesso gruppo muscolare o dello stesso movimento: il secondo partirebbe già stanco.
- **Mai** due esercizi che impegnano molto la presa (trazioni, stacchi, rematori, trasporti): le mani si stancano e il secondo si rovina.
- **Mai** un core pesante per il tronco (ruota addominale, trasporti, sollevamenti alla sbarra) dopo uno squat o uno stacco pesante.
- **Solo coppie**: tre esercizi di fila non si abbinano.
- **Sì**, per esempio: un lavoro principale con un esercizio di mobilità o di prevenzione leggera di un altro gruppo (trazioni + mobilità dell'anca), spinta + tirata complementari, un lavoro di spalla leggero con uno di gambe.

**Come funziona in seduta.** Le serie si alternano (una di A, una di B). Il recupero parte solo a fine giro e dura quanto il più lungo dei due esercizi. I riscaldamenti si fanno prima, i due esercizi uno dopo l'altro. Nei lavori unilaterali «per lato» una serie sono le due righe Dx e Sx. Le serie in più dell'esercizio più lungo si fanno da sole. Se uno dei due è saltato o sostituito con un esercizio non compatibile, l'altro si fa da solo e il superset si scioglie, con un avviso.

**Dove è controllato.** Nell'editor della scheda l'interruttore compare solo per le coppie compatibili (altrimenti si legge il perché no) e dopo ogni spostamento, aggiunta, rimozione o cambio di recupero la coppia si ricontrolla. L'importazione e la proposta di Claude tengono le coppie valide e tolgono le altre, **senza bloccare la scheda**, con un avviso. Il campo è `abbinato: true` sulla seconda prescrizione (facoltativo: nessun cambio di formato dei dati).

## Parametri

Ogni numero è in `parametri.js` con la provenienza: *documento di partenza* (con il punto MB), *scelta applicata* (scelta prudente
dell'app, non una verità scientifica) o *regola del progetto*. Un test verifica che ogni parametro sia descritto qui e che i moduli del motore (`carichi`, `volume`, `progressione`, `fase`, `prestazione`, `superset`) non contengano confronti con soglie numeriche o finestre fisse.

| Parametro | Valore | Provenienza | Significato |
|---|---|---|---|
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
| `progressione.sedute` | 2 | scelta applicata | Servono almeno 2 sedute coerenti prima di proporre un aumento: mai una sola. |
| `progressione.eccessoRpe` | 1 | scelta applicata | Sforzo oltre l'obiettivo di almeno 1 punto in due sedute di fila: si propone di ridurre. |
| `progressione.seduteQualita` | 4 | scelta applicata | Salti, lanci senza carico e mobilità: dopo 4 sedute con tutte le serie completate si propone una variante più impegnativa (da semplice a complesso). Si valutano dalla qualità, non dalle ripetizioni: le ricerche non danno un numero di sedute. |
| `stallo.sedute` | 4 | scelta applicata | Quattro sedute senza miglioramento della stessa misura sono uno stallo documentato. Una definizione operativa di stallo non esiste nelle ricerche; il primo aumento di forza si vede verso la quarta settimana e il plateau tra l'ottava e la dodicesima (MB24). |
| `saltato.finestra` | 3 | scelta applicata | Finestra delle ultime 3 sedute in cui era previsto l'esercizio, per contare quante volte è stato saltato. |
| `saltato.sedute` | 2 | scelta applicata | Esercizio saltato in 2 delle ultime 3 sedute in cui era previsto: si chiede il perché. |
| `volume.contattiPlioSeduta` | 80 | scelta applicata | Oltre 80 contatti pliometrici in una seduta si segnala di partire più bassi e salire gradualmente. È il valore più basso di una linea guida (80–100 per i principianti, MB31), non uno studio: le ricerche non stabiliscono un numero ottimale e più salti non danno effetti maggiori (MB21). |
| `volume.serieMinPrincipale` | 2 | documento di partenza (MB20) | Riferimento orientativo per i lavori principali. Lo stimolo sotto le 2 serie dipende dallo scopo, dal volume totale e dal periodo. |
| `volume.serieMaxPrincipale` | 5 | documento di partenza (MB6) | Il documento di partenza riporta fino a 5 serie. MB20 riassume confronti su adulti allenati, con effetti simili in alcuni confronti a dosi diverse. |
| `volume.saltoSettimana` | 1,5 | scelta applicata | Serie dirette di un gruppo oltre 1,5 volte la media delle 3 settimane precedenti: si chiede se è voluto. Non è un indicatore validato del rischio di infortunio (il rapporto acuto/cronico è contestato, MB28). |
| `volume.mediaMinimaSalto` | 3 | scelta applicata | Il salto del volume si segnala solo se la media delle settimane precedenti è di almeno 3 serie dirette per quel gruppo. |
| `volume.settimanePrecedenti` | 3 | scelta applicata | Settimane precedenti usate come confronto per il volume. |
| `volume.similiSeduta` | 4 | scelta applicata | Quattro o più esercizi dello stesso movimento nella stessa seduta: probabile ripetizione inutile. |
| `superset.recuperoEsigenteSec` | 120 | scelta applicata | Un esercizio con recupero di almeno 120 secondi (o principale) è «impegnativo»: ha bisogno del suo recupero completo e non si abbina a un altro impegnativo. Nessuna ricerca fornita riguarda i superset. |
| `fase.giorniAvvicinamento` | 14 | scelta applicata | Una gara A o B nei prossimi 14 giorni sposta l'attenzione sull'avvicinamento. |
| `fase.giorniSettimanaGara` | 4 | scelta applicata | Con la gara entro 4 giorni è la «settimana di gara». |
| `fase.giorniDopoTorneo` | 4 | scelta applicata | Nei 4 giorni dopo un torneo si valuta il rientro. |
| `carico.giorniFinestra` | 7 | scelta applicata | Il carico recente si guarda sugli ultimi 7 giorni (non sulla settimana di calendario): di lunedì, dopo un fine settimana duro, la settimana di calendario sarebbe ancora vuota. |
| `carico.finestrePrecedenti` | 3 | scelta applicata | Il «solito» dell'atleta è la media dei 3 periodi di 7 giorni precedenti (o delle 3 settimane precedenti nei Progressi), contando solo quelli con carico registrato. |
| `fase.saltoCarico` | 1,5 | scelta applicata | Carico sportivo della settimana oltre 1,5 volte la media delle precedenti: si invita a ridurre la palestra. Non è un indicatore validato del rischio di infortunio (il rapporto acuto/cronico è contestato, MB28). |
| `fase.minSerieRpe` | 4 | scelta applicata | Servono almeno 4 serie con RPE registrato nelle ultime sedute per parlare di sforzo medio. |
| `fase.caricoAltoSedute` | 2 | scelta applicata | Sforzo medio (RPE) molto alto nelle ultime 2 sedute: niente aumenti. |
| `fase.rpeAlto` | 9 | scelta applicata | RPE medio da 9 in su: il documento invita a evitare il cedimento sistematico (MB7) ma non dà una soglia. |
| `variazione.motivoMinCaratteri` | 5 | scelta applicata | Il motivo di una variazione si scrive in almeno 5 caratteri: non può essere vuoto. |
| `fase.settimaneMinime` | 2 | scelta applicata | Servono almeno 2 settimane precedenti con carico sportivo registrato per dire che questa è più alta del solito. |
| `garmin.giorniRecenti` | 7 | scelta applicata | I dati dell'orologio recenti si guardano sugli ultimi 7 giorni, come il carico: mai un valore solo. |
| `garmin.giorniBase` | 28 | scelta applicata | La «tua media» è quella dei 28 giorni che precedono gli ultimi 7. |
| `garmin.minimoRecenti` | 4 | scelta applicata | Servono almeno 4 giorni con il dato negli ultimi 7 per parlarne. |
| `garmin.minimoBase` | 7 | scelta applicata | Servono almeno 7 giorni precedenti con il dato per confrontare con la tua media. |
| `garmin.sogliaDeviazioni` | 1 | scelta applicata | Una media recente entro 1 deviazione standard dalla tua media è «in linea»; oltre si dice più alta o più bassa, senza giudizio. |
| `garmin.oreAggiornamento` | 6 | scelta applicata | L'aggiornamento automatico parte solo se l'ultimo è più vecchio di 6 ore. |
| `garmin.minutiTraTentativi` | 30 | scelta applicata | Dopo un tentativo, riuscito o no, non se ne fa un altro prima di 30 minuti. |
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
| `prestazione.cvYoyo` | 4,9 | documento di partenza (MB40) | Yo-Yo intermittent recovery test livello 1: coefficiente di variazione test-retest 4,9%. Sotto questa variazione un risultato non si distingue dalla variabilità della misura. |

## Che cosa dicono le ricerche (e che cosa no)

Le fonti verificate su PubMed (`docs/kit/05_verifica_fonti.md`, punti MB32–MB40: abstract letti, con PMID e DOI) aggiungono
raccomandazioni ACSM 2026, RIR, sprint e pliometria, allenamento concorrente, taper, deload, prevenzione settimanale, richieste
fisiche dell'Ultimate e affidabilità di Yo-Yo e velocità massima.

Le ricerche integrative (`docs/kit/04_ricerche_integrative.md`, punti MB20–MB31) confermano alcune scelte e ne correggono altre:
- **Confermato:** carichi alti e poche serie per la forza, niente cedimento sistematico, RPE/RIR utili ma sottostimati lontano dal cedimento, stima del massimale affidabile con 3–6 ripetizioni e meno oltre le 10, una seduta settimanale che mantiene la forza in stagione, 48 ore tra forza o potenza e gara.
- **Corretto:** 2–3 serie per esercizio principale bastano e 4–6 non sono superiori (la nota «poche serie» parte sotto le 2); i contatti pliometrici non hanno un numero ottimale dimostrato (la segnalazione parte da 80); la variazione minima dei test dipende dal test (CMJ 5,8%, sprint con fotocellule 0,044 e 0,057 s).
- **Non stabilito dalle ricerche** (quindi resta «scelta applicata»): volume settimanale ottimale per atleti di Ultimate, durata del taper per tornei di più giorni, definizione di stallo, deload, valori di riferimento dei test per maschi di 18–25 anni, protocolli ufficiali WFDF o USA Ultimate di prevenzione e recupero.
- **Rapporto acuto/cronico (ACWR):** contestato; l'app non lo usa per prevedere infortuni e lo dice nelle segnalazioni sul volume.

## Limiti noti

- I massimali stimati sono stime: senza RPE o RIR registrati possono risultare per difetto.
- Per i lavori unilaterali la stima e il carico suggerito usano i due lati insieme (non uno per lato).
- In stagione, con tornei entro 14 giorni, «Sali» compare di rado: è voluto.
- Il passo dei carichi è 2 kg solo per esercizi con manubri o kettlebell senza alternative a dischi o cavi; altrimenti 2,5 kg, o il «passo dei kg» scelto nelle impostazioni.
- Per gli esercizi con manubri il carico è quello che scrivi (per esempio per manubrio): la stima è nella stessa unità.
- Il volume «giusto» per gruppo muscolare e le durate delle fasi non esistono nelle fonti: l'app non li inventa.
- L'app non misura velocità del bilanciere né prestazione di gioco; la velocità massima solo se la registri con uno strumento valido.
- Esercizi e dosaggi di decelerazione (frenata da corsa, atterraggi) restano orientativi: le ricerche fornite non danno dosaggi.
- Modelli della creazione guidata, tempi medi della durata e soglie di equilibrio e adattamento sono scelte applicate, dichiarate in `parametri.js`.
- Nessuna diagnosi né riabilitazione: con dolore o infortuni ci si rivolge a un professionista.

## Dati dell'orologio (Garmin)

Nella card «Recupero» di Progressi, sotto le sensazioni scritte dall'utente, compaiono cinque dati che arrivano dal suo account Garmin (tramite il Worker, `docs/GARMIN.md`): **frequenza a riposo**, **HRV notturna**, **durata del sonno**, **stress medio** e **ricarica della Body Battery**. Si salvano per giorno (`garmin-AAAA-MM-GG`, un solo record per giorno: riscaricare lo stesso giorno aggiorna, non duplica) e **non vengono mai stimati**: un dato che Garmin non manda resta mancante.

- **Mai un valore solo, mai un giudizio** (`core/garmin.js`, `confrontoRecupero`): si confronta la media degli **ultimi 7 giorni** con la **media personale** dei 28 giorni precedenti; con la deviazione standard di quei giorni si dice «in linea», «più alta» o «più bassa» della propria media. Non si dice «meglio» o «peggio», non c'è un punteggio di prontezza o di rischio e non si dà nessuna indicazione di allenamento.
- **Pochi dati**: sotto i minimi dei parametri `garmin.*` si dice che servono più giorni invece di concludere.
- I punteggi e i testi di interpretazione di Garmin (punteggio del sonno, frasi di feedback) **non si salvano né si mostrano**: l'app usa solo i numeri misurati.
- Il diario del recupero (sensazioni 1–5) resta separato e solo contesto.
- **Aggiornamento automatico**: all'apertura dell'app e al ritorno in primo piano, se Garmin è collegato, l'opzione è attiva e l'ultimo aggiornamento ha più di 6 ore, i dati si scaricano da soli (ultimi 14 giorni, senza duplicati). Senza rete o con un errore non succede nulla di visibile e si riprova non prima di 30 minuti. Una PWA **non può aggiornarsi con l'app chiusa** (iPhone non lo permette senza un server): i dati si aggiornano quando l'app si apre.

## Com'è andata la scheda (resoconto)

`core/resoconto.js`. Per una scheda e un periodo (di norma da quando è stata seguita fino a oggi, o fino all'ultimo giorno in cui è stata la scheda attuale) descrive **solo ciò che è stato registrato**: sedute svolte, parziali, saltate e fuori scheda; costanza (svolte su previste, se la scheda aveva giorni scelti); serie di lavoro e serie per gruppo (a settimana); RPE medio e durata; per ogni esercizio il valore migliore della **prima e dell'ultima seduta** con **la stessa misura** (carico, ripetizioni o durata; mai misure mescolate); esercizi sempre saltati; test dello stesso tipo e protocollo; carico RPE × minuti (palestra e Ultimate, stimato dichiarato); sensazioni di recupero e dati dell'orologio nel periodo **confrontati in parole con i giorni prima** («in linea», «più alta», «più bassa», stesse regole e stessi parametri `garmin.*`); variazioni applicate alla scheda con il loro motivo.

- **Niente voti e niente cause**: il resoconto non dice se la scheda «è andata bene» né perché i numeri sono cambiati. Il riscaldamento non conta; i dati mancanti si dichiarano e non si stimano.
- **Dove compare**: dal dettaglio della scheda («Com'è andata»); in forma breve quando si cambia scheda attuale (si può annullare il cambio); nella richiesta a Claude (`previousProgramReport`).
- **Richiesta a Claude**: si sceglie il **periodo da analizzare** (4, 8 o 12 settimane, oppure da quando si segue la scheda attuale, da 4 settimane a un anno). Due blocchi opzionali, sempre visibili nel riepilogo prima della copia: «Com'è andata la scheda attuale» e «Recupero e orologio» (`recentRecovery`: sensazioni degli ultimi 14 giorni e medie dell'orologio degli ultimi 7 giorni contro i 28 precedenti). Solo numeri: **mai le note**, mai il nome, mai punteggi o testi di Garmin. La regola 18 della richiesta dice a Claude di usarli come **contesto**, mai come diagnosi né giudizio sulla salute.

