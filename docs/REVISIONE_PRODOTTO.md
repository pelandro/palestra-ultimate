# Revisione di prodotto (versione 0.39.0, dicembre 2026)

Revisione completa di interfaccia, usabilità, funzioni e metodo, con proposte di riprogettazione. **È un documento di progetto: non cambia
il codice.** Ogni proposta indica il motivo, dove si trova e come rispetta le regole di `CLAUDE.md`. Le priorità (P1, P2, P3) sono
suggerimenti da discutere.

---

## 0. In breve

L'app è **solida e onesta**: storico intoccabile, regole chiare, nessuna promessa, programmazione che propone senza imporre, prove
automatiche molto estese. Molte app commerciali non arrivano a questo livello di cura dei dati.

Negli ultimi rilasci però è diventata **un'app che spiega più di quanto aiuti ad allenarsi**:

1. **Troppe parole.** Quasi ogni card ha una nota, una cautela o un «non dimostra che…». Le avvertenze giuste restano, ma ripetute
   ovunque smettono di essere lette.
2. **Le stesse informazioni in più posti, con numeri diversi.** La costanza compare in sei punti con quattro valori (67 %, 79 %, 83 %,
   88 %) perché ognuno usa un periodo diverso. «Sto diventando un atleta migliore?» compare due volte. Tre strumenti di analisi
   («Com'è andata», «Confronto», Progressi → Riepilogo) si sovrappongono.
3. **Progressi è troppo lungo.** Il Riepilogo con 6 settimane di dati è alto circa 3.400 px (oltre quattro schermate di iPhone).
4. **In seduta mancano alcuni strumenti pratici**: conto alla rovescia per le serie a tempo, calcolo dei dischi, riscaldamento
   suggerito, superset raggruppati a colpo d'occhio.
5. **La scheda non ha una dimensione nel tempo.** Non dura un certo numero di settimane, non sa in quale settimana sei, non prevede uno
   scarico e non si chiude con un bilancio. Il documento di partenza descrive invece una progressione a blocchi (MB17).
6. **L'app nativa è poco sfruttata.** Ci sono già la barra di sistema e le vibrazioni, ma mancano le tre cose che solo l'app nativa può
   fare bene: avviso a fine recupero con il telefono bloccato, timer nella schermata di blocco, backup automatico.

**Il salto di qualità non passa da nuove analisi.** Servono una seduta più rapida, una scheda organizzata in blocchi, le analisi raccolte
in un percorso unico con meno testo e un'app nativa che lavori al posto tuo.

### I 10 interventi più utili

| # | Intervento | Perché | Priorità |
|---|---|---|---|
| 1 | Conto alla rovescia per le serie a tempo (tenute, equilibrio, plank), per lato | Oggi chi fa «Equilibrio 20 s per lato» deve cronometrarsi da solo | P1 |
| 2 | Avviso di fine recupero e timer nella schermata di blocco (solo app nativa) | Il telefono sta in tasca o bloccato tra una serie e l'altra | P1 |
| 3 | Backup automatico (app nativa: file in «File»/iCloud Drive) | Oggi il backup è solo manuale e la schermata dice «Nessun backup ancora» | P1 |
| 4 | Progressi → «Panoramica» corta (una schermata e mezza) e un solo posto per ogni numero | Meno scorrimento, nessun numero in contrasto con un altro | P1 |
| 5 | Una sola definizione di costanza per contesto, sempre con il periodo scritto | 67/79/83/88 % nella stessa giornata confondono | P1 |
| 6 | Massimale stimato mai per i lavori balistici (swing, girate, lanci) | «Kettlebell swing +43,8 %, massimale 74,8 kg» non ha significato | P1 |
| 7 | Oggi nel giorno di riposo: «Anticipa la Seduta A» e che cosa c'è domani | Oggi dice solo «prossima seduta lunedì», senza azioni | P1 |
| 8 | Scheda a blocchi: durata in settimane, «settimana 3 di 6», scarico facoltativo, bilancio a fine blocco | Dà un senso al tempo e prepara la scheda successiva | P2 |
| 9 | Calcolo dei dischi e riscaldamento a rampa per gli esercizi principali | Sono le due operazioni mentali più frequenti con il bilanciere | P2 |
| 10 | Richiesta a Claude compatta (oggi circa 154.000 caratteri) | Copiare e incollare un testo così lungo su iPhone è lento e fragile | P2 |

---

## 1. Come è stata fatta la revisione

- **Documenti letti**: `CLAUDE.md`, `docs/DESIGN.md`, `docs/kit/02_specifiche_app_palestra.md`, `docs/AUDIT_PREPARAZIONE.md`,
  `docs/CHANGELOG.md` fino alla 0.39.0, `README.md`, parti di `docs/PROGRAMMAZIONE.md` e il codice delle schermate (`public/js/ui/`) e dei
  moduli coinvolti.
- **App provata** in locale con **dati inventati**: profilo d'esempio (Ultimate, 3 sedute da 60 minuti, priorità salti, frenate e
  prevenzione), scheda generata dalla creazione guidata (tre sedute, lunedì, mercoledì e venerdì), sei settimane di sedute (alcune parziali o
  saltate), Ultimate il martedì e il giovedì, un torneo passato registrato per giornata, un torneo tra 12 giorni, diario del recupero e
  test CMJ e sprint. Ho visto le schermate a 390 × 844 nel tema scuro, sia in un giorno di riposo sia in un giorno con seduta, e ho
  fatto una seduta vera (serie fatte, recupero, avvisi).
- **Limiti**: la prova è su Chromium, non su Safari né su un iPhone, e senza Garmin né app nativa. Alcuni numeri anomali nelle
  schermate dipendono dai dati inventati, per esempio «durata media 116 min»: il mio script ha contato due volte il tempo. Non li ho considerati
  problemi dell'app.

---

## 2. Che cosa funziona già bene (da non toccare)

- **La seduta di base**: un solo esercizio aperto, gli altri numerati o spuntati, la serie in corso è l'unico blocco in rilievo,
  «Fatta» grande, «Ultima volta» e proposta di carico in un solo riquadro, timer con «Poi: serie 2 di 2 · 6 rip», «Annulla» dopo «Fatta»,
  conteggio «5/22 serie» con barra di avanzamento. È la parte più matura dell'app.
- **Dati affidabili**: storico intoccabile, versioni delle schede, riscaldamento che non conta mai, Dx e Sx con un solo «Fatta», stima
  e misura sempre separate.
- **Il menu «+» unico** (seduta libera, Ultimate, corsa, torneo o partita, test, altro): chiaro e coerente.
- **Il calendario mensile**: punti per tipo, barre dei tornei, esiti con forma e colore, «In arrivo» sotto il giorno scelto.
- **La creazione guidata**: cinque risposte riassunte e modificabili, «Mostra la bozza», bozza spiegata. È un ottimo punto di
  partenza.
- **La pagina unica dell'esercizio** (Come si fa / I tuoi dati) con un record chiaro e un andamento leggibile.
- **Il sistema grafico**: scala di testi e spaziature, un solo pulsante principale, lime usato con disciplina, vetro solo nella
  navigazione.
- **L'onestà**: nessun punteggio di prontezza, nessuna causa inventata, test confrontati solo se omogenei. Va mantenuta, ma **detta in meno
  parole** (sezione 3.1).

---

## 3. I problemi trasversali

### 3.1 Troppe parole

Esempi dalle schermate:

- **Progressi → Riepilogo**: card «Carico registrato» con un paragrafo di cinque righe («Settimana più carica del tuo solito · dal 30
  novembre… Non è un limite: contano anche recupero e sensazioni»), «Recupero» con una nota di tre righe, «Sto diventando un atleta
  migliore?» con un paragrafo di sei righe e una nota in più.
- **Test**: «Le due cose si affiancano, ma non dimostrano che una abbia causato l'altra» e, subito sotto, «I test misurano la
  prestazione fisica, non il gioco…».
- **Recupero**: introduzione di tre righe («Descrivono come stanno cambiando: non dicono se stai bene o male…»).
- **Confronto**: introduzione, avviso, nota per riga («Riscaldamento escluso; nei lavori unilaterali si conta per lato») e nota finale.
- **Seduta**: il riquadro «Gara vicina: mantieni forza e potenza di qualità…» occupa circa 100 px in cima a **ogni** seduta per 14
  giorni. Compare uguale anche in «Progressione».

**Proposta (regola di scrittura):** *numero, significato in tre parole, dettagli dietro ⓘ.*

- Una cautela **di principio** (correlazione non è causa, i test non misurano il gioco, le sensazioni non sono una diagnosi) si spiega
  **una volta**, al primo uso della schermata, con un riquadro chiudibile («Come si leggono questi dati» → «Ho capito»). Poi resta dietro ⓘ.
  `DESIGN.md` lo permette già: lasciare visibili solo le avvertenze che cambiano una decisione.
- Le cautele **che cambiano una decisione** restano visibili, ma in una riga: «Stima», «Pochi dati», «Metodo diverso».
- In seduta l'indicazione della fase diventa un **gettone nella barra in alto** («Gara tra 12 g», con il colore delle gare). Un tocco
  apre il testo. Il testo resta sull'esercizio in corso solo se ne cambia la dose, come già oggi.

### 3.2 Le stesse informazioni in più posti, con numeri diversi

| Informazione | Dove compare oggi | Valori visti con gli stessi dati |
|---|---|---|
| Costanza | Oggi («67 %, 2 su 3»), Calendario («Costanza 88 %»), Progressi → Presenza («83 %, 10 su 12»), Test → «Costanza in palestra 15 su 19», «Sto diventando…» («15 su 19»), Com'è andata («79 %») | 67, 79, 83, 88 % |
| «Sto diventando un atleta migliore?» | Progressi → Riepilogo (in fondo) e Progressi → Test (in cima) | uguale |
| Andamento della forza per esercizio | Progressi → Esercizi, Test → «Forza stimata dalle sedute», Riepilogo → «Tendenze», Com'è andata → «Esercizi» | quattro elenchi |
| Recupero (sensazioni) | Riepilogo → card «Recupero», schermata Recupero, Com'è andata → «Recupero» | |

Ogni numero è corretto per il suo periodo, ma chi legge vede soltanto che non tornano.

**Proposta:**

- **Ogni numero ha una casa sola**: la costanza sta in Calendario (mese) e in Progressi (periodo scelto). Oggi mostra soltanto
  «2 di 3 sedute», senza percentuale. Nelle analisi la costanza compare dentro il bilancio della scheda.
- **Il periodo è sempre scritto accanto al numero** («83 % · 30 giorni»), mai solo nel selettore in alto.
- «Sto diventando un atleta migliore?» resta solo in **Test** (che si può rinominare «Atleta»). Il Riepilogo ne mostra una riga che porta lì.
- «Forza stimata dalle sedute» va in **Esercizi** (l'ordinamento «Più migliorati» lo sostituisce). Le «Tendenze» del Riepilogo si
  riducono ai **3 record del periodo**.

### 3.3 Progressi è un contenitore troppo grande

Oggi ha quattro segmenti (Riepilogo, Esercizi, Test, Recupero), un selettore del periodo, sotto-schermate (Confronto, Volume per gruppo,
Recupero) e, dal dettaglio scheda, «Com'è andata» e «Progressione». La proposta di riorganizzazione è nella sezione 6.

### 3.4 In seduta mancano strumenti pratici

Sono le cose che si fanno a mano, in palestra, con il telefono in una mano (dettagli nella sezione 4.2):

- **serie a tempo senza timer**: per «Equilibrio su una gamba 3 × 20–30 s per lato» o «Copenhagen plank 4 × 20–40 s per lato» si
  scrivono i secondi, ma bisogna cronometrarsi da soli;
- **calcolo dei dischi**: «62,5 kg» va tradotto ogni volta in dischi per lato;
- **riscaldamento**: si aggiunge una serie alla volta, senza una proposta di rampa;
- **superset**: nella scheda è scritto «superset con l'esercizio prima», ma non si vede il gruppo (A1/A2).

### 3.5 La scheda non ha una dimensione nel tempo

Una scheda ha sedute, giorni ed esercizi, ma **non ha una durata**. Mancano «settimana 3 di 6», uno scarico previsto e un momento in cui
si chiude e si fa il bilancio. La fase viene dal calendario delle gare, ma la scheda non la conosce. Conseguenze:

- «Com'è andata» e «Progressione» si usano solo se uno se ne ricorda;
- l'adattamento della scheda intera (`adattamento.js`) non ha un momento naturale in cui proporsi;
- il passaggio alla scheda successiva (manuale, guidata o Claude) non ha un punto di partenza chiaro.

### 3.6 Problemi di metodo visti nei dati

- **Massimale stimato sui lavori balistici.** «Kettlebell swing: 52 → 74,8 kg (+43,8 %) · Migliorato» e «Hang power clean: 57 →
  72 kg» compaiono in «Forza stimata dalle sedute», nelle Tendenze e in Com'è andata. La formula delle ripetizioni (e1RM) non ha senso per
  lavori eseguiti alla massima velocità, in cui si smette quando cala la velocità (lo dice anche la proposta del catalogo per lo swing). Per
  potenza e pliometria la metrica giusta è **carico × ripetizioni con qualità mantenuta** (la registrazione facoltativa della qualità
  della 0.39.0 va in questa direzione), mai una stima del massimale. `seriesMetric` (`core/tendenze.js`) oggi sceglie il massimale stimato
  quando ci sono carichi: per gli esercizi con ruolo `potenza` dovrebbe scegliere il carico.
- **Suggerimenti di «stallo» su core e prevenzione.** Oggi mostrava «Dead bug: andamento stabile… se vuoi progredire, valuta di
  cambiare una variabile». Per core, prevenzione, equilibrio e mobilità un andamento piatto è normale: i suggerimenti di stallo
  andrebbero limitati ai ruoli `principale` e `complementare`.
- **Densità delle sedute generate.** Con 60 minuti la Seduta A ha 9 esercizi (stima «≈ 60 min»). Sta nel tempo, ma senza margine, e la
  Nordic compare 4 × 4–8 in due sedute su tre. Non dico che sia sbagliato (servirebbe la fonte), ma il **controllo di qualità** potrebbe
  segnalare come suggerimento: «seduta al limite del tempo» quando la stima supera il 95 % dei minuti, e il volume settimanale dei lavori
  eccentrici pesanti in fase di gara. Sarebbero scelte applicate da dichiarare tali, con i parametri in `parametri.js`.

### 3.7 L'app nativa è poco sfruttata

La 0.37 e la 0.38 hanno portato l'app su TestFlight con barra e vibrazioni di sistema. Le regole attuali («niente notifiche», «mai
notifiche in background promesse») sono nate per la PWA, che su iPhone non può programmarle. **L'app nativa può farlo senza alcun
server**, con le notifiche locali e le Live Activity. Sono le funzioni che la renderebbero davvero migliore della PWA (sezione 5).

### 3.8 Sicurezza dei dati

I dati stanno solo sul telefono e il backup è manuale (Profilo → Backup: «Nessun backup ancora»). Con Safari che può cancellare i dati dei
siti non usati e con il passaggio PWA → app nativa fatto a mano, **il rischio maggiore per l'utente è perdere lo storico**. Con l'app
nativa si può scrivere un backup automatico in una cartella visibile nell'app «File» (e quindi in iCloud Drive o nel backup del telefono),
senza server e senza account (F3).

### 3.9 «Chiedi a Claude»: richiesta troppo lunga

Con sei settimane di dati la richiesta è di **153.884 caratteri**. Su iPhone selezionare, copiare e incollare un testo così lungo è lento.
In più la risposta JSON va copiata da Claude e incollata di nuovo. Proposte nella sezione 5 (F15).

---

## 4. Schermata per schermata

### 4.1 Oggi

**Giorno con seduta.** Card principale chiara: «Seduta A · 9 esercizi · circa 60 min: Equilibrio su una gamba, Affondi saltati, Balzo
laterale con stabilizzazione…», «Inizia la seduta» e «…».

- L'elenco troncato degli esercizi dice poco. Meglio **lo scopo della seduta** («Salti · forza gambe · prevenzione»), che il
  generatore calcola già (`sedute[].focus`), e la riga del contesto: «Ultimate domani» o «Gara tra 12 giorni».

**Giorno di riposo.** Si legge «Oggi nessuna seduta prevista. Prossima seduta: Seduta A, lunedì 21 dicembre. Per registrare… usa il
«+»». Non ci sono azioni.

- Proposta: card «Riposo» con **«Anticipa la Seduta A»** come pulsante secondario (succede spesso: la seduta di lunedì fatta
  domenica). Il collegamento al piano esiste già: la seduta svolta ricorda `plannedDate`, quindi non diventa un allenamento in più. Sotto:
  «Domani: Seduta A · martedì Ultimate».

**Questa settimana**: buona. Togliere la riga «Costanza della settimana: 67 % (2 su 3 fino a oggi)», che ripete i numeri sopra (3.2).

**«Come stai oggi?»** occupa una card intera ogni giorno, con tre righe di spiegazione e due pulsanti.

- Proposta: una **riga compatta** con quattro mini-scale (sonno, stanchezza, indolenzimento, recupero) toccabili direttamente
  sulla card, senza aprire un pannello. In alternativa la domanda si sposta **alla chiusura della seduta**, nel pannello «Termina», dove
  si è già fermi. La spiegazione va dietro ⓘ.

**Suggerimenti**: uno solo in vista, ed escludere quelli poco utili (3.6).

**Promemoria del backup**: «Esporta ora» è in lime, ma il lime ha solo tre usi (pulsante principale, avanzamento, oggi). Va usato il
colore dei link (`--label` 600).

### 4.2 Seduta

Va già bene (sezione 2). Proposte, dalla più utile:

1. **Conto alla rovescia per le serie a tempo** (`time`, `kg_time`). Nel pannello della serie: «Avvia 20 s». Partono 3 secondi di
   preparazione, poi il conto alla rovescia grande, una vibrazione e un suono alla fine. Il tempo svolto si scrive da solo nella serie (si
   può correggere). Nei lavori unilaterali: «Dx… cambia lato (5 s)… Sx», poi un solo «Fatta». Il calcolo è dagli orari salvati come per il
   recupero (`visibilitychange`), con `anima()` e senza animazioni continue (va bene un numero che cambia ogni secondo, come il timer di
   recupero).
2. **Calcolo dei dischi** per gli esercizi con il bilanciere: sotto il carico, una riga tenue «20 + 15 + 5 + 1,25 per lato». Peso del
   bilanciere (20, 15, 10) e dischi disponibili vanno nelle Impostazioni. Si mostra solo dove ha senso (`attrezzatura` comprende
   `bilanciere` o `trap-bar`).
3. **Riscaldamento a rampa suggerito** per gli esercizi `principale` con carico: «Aggiungi riscaldamento: 20 × 8 · 35 × 5 · 50 × 3» in un
   tocco, usando `addRiscaldamento` più volte. Le percentuali sono una scelta applicata in `parametri.js`. Il riscaldamento resta
   aggiunto, non conta e non trasforma mai una serie di lavoro.
4. **Fase della gara come gettone nella barra** (3.1) invece del riquadro in cima.
5. **«Ultima volta» leggibile per i lavori unilaterali.** Oggi: «Ultima volta · Dx · 5 rip · Sx · 5 rip · Dx · 5 rip …». Meglio:
   «Ultima volta (14 dic): 2 × 5 per lato». Se i lati erano diversi: «Dx 5 · Sx 4».
6. **Un solo strato in basso**: l'avviso «Serie 1 fatta · Annulla» oggi galleggia sopra il timer, quindi gli strati sono due. Proposta:
   «Annulla» dentro il timer per i primi secondi («Serie 1 fatta · Annulla», poi «Poi: serie 2 di 2»).
7. **La tua nota dell'esercizio visibile nella card** («sedile 4, presa larga»), sotto «Ultima volta», se c'è. Oggi si vede solo
   aprendo la «i».
8. **Superset raggruppati**: le due card con una linea a sinistra e le etichette A1/A2. Il recupero è a fine giro, come già oggi.
9. **«Attrezzo occupato?»** nel menu «…» dell'esercizio, come voce in cima: apre subito le alternative dello stesso tipo
   (`alternative.js`), senza passare dalla ricerca.
10. **Fine seduta**: c'è già «Nuovi record misurati». Si possono aggiungere «Rispetto all'ultima volta: +2,5 kg nel back squat, stessa fatica»
    (descrittivo, mai un voto) e, se scelto in 4.1, le sensazioni.
11. **Comandi in basso**: risolvono il problema vero («Fatta» che cambia posto). Raccomando di provarli su iPhone come prima cosa della
    checklist e, se vanno, di **renderli predefiniti**.

### 4.3 Calendario

- **Mese**: bello. I punti di palestra (verde-giallo spento) e Ultimate (azzurro) sono piccoli e a 6 px quasi uguali per chi vede poco
  i colori. La forma c'è solo per gli esiti. Proposta: un tocco sulla ⓘ mostra la legenda, che però compare **scritta una volta** al primo
  uso. Si può valutare un quadratino per le attività fuori palestra.
- Il piede «7 sedute svolte · 7 attività svolte · Costanza 88 %» è utile. La costanza deve dire «nel mese» (3.2).
- **In arrivo**: ogni riga ha «○ In programma», che è vero per tutte le righe future. Va tolto e sostituito con il giorno della
  settimana («lun 21»), che oggi manca.
- **Elenco** (storico): buono, con ricerca e filtri.

### 4.4 Schede

- **Elenco**: «Inizia la prossima» va a capo su due righe nel pulsante; «Inizia» basta. Con la scheda a blocchi (F6) la card mostra
  «Settimana 3 di 6».
- **Dettaglio della scheda**: chiaro. Le lettere dei giorni sotto ogni seduta sono piccolissime e poco contrastate: un'etichetta
  «Lunedì» accanto al titolo è più leggibile. Il superset è solo testo (vedi 4.2, punto 8).
- **Editor**: completo ma lungo (tre sedute = tre schermate). Proposte: sedute **chiudibili** (aperta solo quella che si modifica),
  «Duplica seduta» nel menu «…» e trascinamento per riordinare (oggi «Sposta» con i comandi: tenerli come alternativa accessibile).
- **Creazione guidata**: ottima. Unico appunto: due frasi introduttive quasi uguali («Cinque passi brevi…» e «Le risposte vengono dal
  tuo profilo…»). Ne basta una.

### 4.5 Esercizio

- **Come si fa**: buono. Sei gettoni in testa (gruppo, categoria, schema, lateralità, livello, ruolo) più una riga di attrezzatura fanno
  molto rumore. Ne basterebbero due (gruppo e livello); gli altri vanno in «Dettagli».
- Mancano **immagini**: solo link YouTube, quando ci sono. Senza video curato resta la ricerca. Proposta a basso costo: una
  **mappa dei muscoli** (sagoma con i muscoli diretti e indiretti già in `muscoli.js`) disegnata in SVG, senza immagini esterne.
- **I tuoi dati**: ottimo. Per i lavori balistici niente massimale stimato (3.6).

### 4.6 Progressi

- **Riepilogo**: troppo lungo (3.3). Nuova struttura nella sezione 6.
- **Esercizi**: buono. Le percentuali in verde misurano cose diverse (massimale stimato o ripetizioni), quindi va scritto che cosa
  misurano: «+23,7 % stima» oppure «= rip».
- **Test**: «Forza stimata dalle sedute» e «Costanza in palestra» vanno spostate (3.2). Proposta nuova: **«Giornata dei test»**, una
  batteria scelta (CMJ, 10 m, 505…) in sequenza, con il protocollo ricordato dall'ultima volta e il recupero tra le prove (F10).
- **Recupero**: senza Garmin la card «Dall'orologio» occupa mezzo schermo per dire che non ci sono dati: basta una riga. «Giorno per
  giorno» è testo fitto («Sensazioni: Sonno 3/5 · Stanchezza 3/5 · Indolenzimento 2/5 · Recupero 4/5 · Orologio: nessun dato») ripetuto
  per ogni giorno. Proposta: **quattro piccole strisce colorate per giorno** (una per sensazione, valore 1–5 con altezza e numero, mai solo
  il colore) e il testo nel dettaglio del giorno.
- **Confronto**: con «8 + 8» il periodo A era vuoto (la scheda è iniziata dopo), ma la pagina mostrava comunque «+309 serie», «+86690» e
  così via, sotto un avviso. Proposta: se un periodo è vuoto, **un solo messaggio** e la proposta di un periodo che abbia dati («dall'inizio
  della scheda»), senza numeri. Inoltre «86690 kg» senza separatore delle migliaia: «86.690 kg».

### 4.7 «Com'è andata» e «Progressione»

- **Com'è andata**: ottima come bilancio. Va resa il **momento di fine blocco** (F6) e unita al Confronto in una sola schermata
  «Analisi» (sezione 6).
- **Progressione**: con dati regolari mostra «Per ora nulla da cambiare» e «Va bene così (23)». Va bene, ma il riquadro «Gara vicina»
  sopra è ripetuto (3.1).

### 4.8 Chiedi a Claude

- Il flusso è corretto e sicuro. Il riquadro «Come funziona» (quattro passi) serve la prima volta: poi va chiuso in una riga.
- Lunghezza della richiesta: F15.

### 4.9 Profilo e Impostazioni

- **Profilo**: pulito. Sotto «Dettagli tecnici» si leggono già due paragrafi: andrebbero chiusi davvero.
- **Impostazioni**: ordinate. Con le proposte nuove servono «Bilanciere e dischi» (F4) e «Backup automatico» (F3).

---

## 5. Funzionalità nuove e da migliorare

Sforzo: S = piccolo (una schermata o un modulo), M = medio, L = grande (dati, prove, più schermate).

| ID | Funzione | Che cosa fa | Regole da rispettare | Sforzo | Priorità |
|---|---|---|---|---|---|
| F1 | **Conto alla rovescia per le serie a tempo** | Vedi 4.2, punto 1 | Tempi dagli orari salvati; il valore misurato è modificabile; nessuna animazione continua oltre al numero | M | P1 |
| F2 | **Avviso di fine recupero e Live Activity** (solo app nativa) | Notifica locale programmata all'avvio del recupero e cancellata con −15/+15/chiudi; timer nella schermata di blocco e nella Dynamic Island | Solo app nativa: nella PWA resta com'è, senza promesse. Plugin «Nativo» con lo schema già usato (la pagina comanda, ripiego web, interruttore in Profilo). Aggiornare la regola su notifiche e promemoria in `CLAUDE.md` | M/L | P1 |
| F3 | **Backup automatico** | App nativa: a ogni chiusura di seduta (o al giorno) un file JSON nella cartella dell'app visibile in «File», tenendo gli ultimi N. PWA: promemoria più deciso dopo N sedute senza backup | Nessun server, nessun account; il formato resta quello del backup (FORMATO 4) | M | P1 |
| F4 | **Calcolo dei dischi** | Vedi 4.2, punto 2 | Solo un aiuto visivo, non cambia i dati | S | P2 |
| F5 | **Riscaldamento a rampa** | Vedi 4.2, punto 3 | Il riscaldamento non conta mai; si aggiunge con `addRiscaldamento`; percentuali in `parametri.js` come scelta applicata | M | P2 |
| F6 | **Scheda a blocchi** | Campi facoltativi `settimane` (per esempio 6) e `scarico` (nessuno, o l'ultima settimana) sulla versione; «Settimana 3 di 6» in Oggi e Schede; nella settimana di scarico la seduta propone meno serie (prescrizione con motivo); a fine blocco Oggi propone «Com'è andata» e «Prepara la prossima scheda» (guidata, Claude o copia) | Campi facoltativi, nessun cambio di `FORMATO`; propone e non applica; lo scarico è una scelta dell'utente, non dedotta; valori in `parametri.js`; dire che MB17 descrive la sequenza ma non le durate | L | P2 |
| F7 | **Anticipa dal giorno di riposo** | Vedi 4.1 | Usa `plannedDate`: nessun allenamento in più | S | P1 |
| F8 | **Superset raggruppati** | Vedi 4.2, punto 8 | Solo presentazione | S | P2 |
| F9 | **Fine seduta più ricca** | Confronto con l'ultima volta e, a scelta, le sensazioni | Descrittivo, mai voti né cause | S | P2 |
| F10 | **Giornata dei test** | Batteria scelta, protocollo e strumento ricordati, ordine (prima salti e sprint, poi forza), recuperi | Confronti solo omogenei, come oggi | M | P2 |
| F11 | **Widget e Comandi rapidi** (solo app nativa) | Widget «Prossima seduta / settimana»; «Inizia la seduta» con Siri e Comandi rapidi | Stesso schema del plugin; nessun dato fuori dal telefono | L | P3 |
| F12 | **Nota dell'esercizio in seduta** | Vedi 4.2, punto 7 | — | S | P2 |
| F13 | **Peso corporeo nel tempo** | Piccolo grafico dalle modifiche del profilo (`profileHistory`), utile per la forza relativa e per le trazioni | Mai mescolato ai carichi | S | P3 |
| F14 | **«Attrezzo occupato?»** | Vedi 4.2, punto 9 | Le alternative restano un aiuto, non un divieto | S | P2 |
| F15 | **Richiesta a Claude compatta** | (a) solo il catalogo dei candidati (filtrati per attrezzatura ed esclusioni) con ID e nome, non le schede intere; (b) lo storico come sintesi per esercizio invece che seduta per seduta; (c) la base metodologica con i soli codici e una riga; (d) «Condividi» con il foglio di iOS verso l'app Claude invece di copiare; (e) obiettivo dichiarato: sotto i 40.000 caratteri | Il riepilogo resta mostrato per intero prima dell'invio, mai il nome, l'utente esclude i blocchi; la validazione della risposta non cambia | M | P2 |
| F16 | **Esportazione del bilancio di blocco** | Un'immagine o un PDF di «Com'è andata» da mandare a chi ti segue | Solo numeri, mai note; azione esplicita | M | P3 |

**Da non aggiungere** (contro le regole del progetto o di poco valore): punteggio di prontezza, serie di giorni consecutivi e medaglie che spingono ad allenarsi
comunque, classifiche, nutrizione, applicazione automatica delle proposte, HealthKit o Apple Salute (escluso dalle regole), stime
del carico sportivo dai battiti.

---

## 6. Nuova disposizione delle schermate

Le cinque schede della barra restano (Oggi, Calendario, Schede, Progressi, Profilo): sono giuste e ormai familiari. Cambia ciò che
contengono.

### 6.1 Mappa

| Oggi | Proposta |
|---|---|
| Oggi: seduta, settimana con costanza, «Come stai oggi?» (card intera), suggerimenti, backup | Oggi: seduta **o** riposo con «Anticipa», contesto in una riga (domani, gara), settimana senza percentuale, sensazioni in una riga, un suggerimento |
| Progressi: Riepilogo (lungo) · Esercizi · Test · Recupero | Progressi: **Panoramica** (corta) · Esercizi · Atleta (test) · Recupero |
| Riepilogo → Tendenze, Record, «Sto diventando…», «Scheda attuale: com'è andata», «Confronta due periodi» | Panoramica → un riquadro «Analisi» che apre **una sola schermata** con due modi: «Scheda o periodo» (l'attuale Com'è andata) e «Due periodi» (l'attuale Confronto) |
| Test → «Forza stimata dalle sedute», «Costanza in palestra» | Spostati in Esercizi («Più migliorati») e nella Panoramica |
| Scheda: Sedute · Analisi · Storia; Com'è andata e Progressione sotto le sedute | Scheda: in testa «Settimana 3 di 6» (F6); Com'è andata apre l'Analisi della scheda |
| Seduta: riquadro della fase in cima | Gettone della fase nella barra |

### 6.2 Oggi (schizzo)

```
LUNEDÌ 21 DICEMBRE                         (+)
Oggi
┌──────────────────────────────────────────┐
│ ▮▮ Seduta A · settimana 3 di 6           │
│ Salti · forza gambe · prevenzione        │
│ 9 esercizi · circa 60 min                │
│ [   ▶ Inizia la seduta   ]  [ … ]        │
│ Domani Ultimate · gara tra 12 giorni      │
└──────────────────────────────────────────┘
Questa settimana                  Dettagli
┌──────────────────────────────────────────┐
│ 0 di 3 sedute · 0 di 2 fuori palestra     │
│ L  M  M  G  V  S  D   (punti per tipo)    │
└──────────────────────────────────────────┘
Come stai?  Sonno ①②③④⑤  Stanchezza ①…⑤  ⓘ
(un suggerimento, chiudibile)
```

Nel giorno di riposo la card principale diventa «Riposo · prossima: Seduta A lunedì» con **[Anticipa la Seduta A]** (secondario).

### 6.3 Progressi → Panoramica (schizzo)

```
Progressi
[Panoramica] Esercizi  Atleta  Recupero
Periodo: 30 giorni ▾
┌ Allenamenti · 30 giorni ──────────────────┐
│ 10 sedute · 83 % delle previste           │
│ 10 fuori palestra                          │
│ (grafico a barre per settimana)            │
└───────────────────────────────────────────┘
┌ Carico · 30 giorni ───────────────── ▸ ───┐
│ Settimana più carica del solito (ⓘ)        │
└───────────────────────────────────────────┘
┌ Record del periodo ─────────────────── ▸ ─┐
│ Hip thrust 65 kg · Affondi 65 kg · …       │
└───────────────────────────────────────────┘
┌ Atleta ────────────────────────────── ▸ ──┐
│ 1 test migliorato, 1 stabile (3 mesi)      │
└───────────────────────────────────────────┘
[ Analisi: com'è andata la scheda / confronta ]
```

Obiettivo: **al massimo una schermata e mezza** con sei settimane di dati. Tutto il resto è a un tocco.

### 6.4 Seduta: barra in alto (schizzo)

```
‹ Oggi        Seduta A        ⏱  …  Termina
0:24 · 5/22 serie · [Gara tra 12 g]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## 7. Che cosa semplificare o togliere

- Il riquadro della fase in cima alla seduta e alla Progressione (diventa un gettone).
- La percentuale di costanza in Oggi e le sue copie in Test e in «Sto diventando…».
- Il doppione di «Sto diventando un atleta migliore?» nel Riepilogo (resta una riga che porta ad Atleta).
- «Forza stimata dalle sedute» in Test (va in Esercizi).
- «○ In programma» su ogni riga di «In arrivo».
- I suggerimenti di stallo per core, prevenzione, equilibrio e mobilità.
- Il massimale stimato per gli esercizi di potenza.
- Le introduzioni ripetute (Recupero, Confronto, Creazione guidata, Chiedi a Claude dopo il primo uso).
- La card «Dall'orologio» vuota in Recupero (diventa una riga).
- I gettoni in eccesso nella pagina dell'esercizio.

---

## 8. Piano a tappe

Ogni tappa è una pull request con versione aumentata, `npm run precache`, prove aggiornate (Node, WebKit, «da iPhone») e
CHANGELOG, come chiede `CLAUDE.md`.

| Versione | Tema | Contenuto |
|---|---|---|
| 0.40.0 | **Seduta più pratica** | F1 conto alla rovescia, F4 dischi, F8 superset raggruppati, F12 nota in seduta, F14 «Attrezzo occupato?», gettone della fase, «Ultima volta» unilaterale leggibile, «Annulla» nel timer; correzioni di metodo: niente massimale stimato per i lavori di potenza e niente suggerimenti di stallo su core e prevenzione |
| 0.41.0 | **Meno parole, una casa per ogni numero** | Progressi → Panoramica, costanza unificata, Analisi unica (Com'è andata e Confronto), Recupero compatto, Confronto con periodo vuoto, Oggi con riposo e «Anticipa» (F7), sensazioni in una riga, regola di scrittura (3.1) aggiunta a `DESIGN.md` |
| 0.42.0 | **La scheda nel tempo** | F6 blocchi, settimana di scarico facoltativa, fine blocco con bilancio e «Prepara la prossima scheda», F5 riscaldamento a rampa, F9 fine seduta |
| 0.43.0 | **App nativa che lavora per te** | F2 avviso di fine recupero e Live Activity, F3 backup automatico, poi F11 widget; aggiornare `CLAUDE.md` (notifiche solo nell'app nativa) |
| 0.44.0 | **Claude e test** | F15 richiesta compatta e condivisione, F10 giornata dei test |

Prima della 0.40.0 conviene chiudere la checklist su iPhone vero (`docs/CHECKLIST_IPHONE.md`): barra nativa, vibrazioni e soprattutto
**comandi in basso**. Se vanno bene, renderli predefiniti cambia il disegno della seduta e conviene saperlo prima di toccarla.

---

## 9. Domande aperte per l'utente

1. **App nativa o PWA?** Se userai soprattutto TestFlight, F2 e F3 salgono in cima; se resterà la PWA, il backup automatico va pensato
   diversamente (promemoria e condivisione).
2. **Lavori a blocchi?** Le tue schede durano un numero preciso di settimane (per esempio 6–8) con uno scarico? F6 dipende da questo.
3. **Bilanciere e dischi**: ti servirebbe il calcolo dei dischi? Quali dischi ha la tua palestra?
4. **Meno testo**: va bene spostare le spiegazioni di principio dietro ⓘ dopo la prima lettura, lasciando visibili solo le cautele che
   cambiano una decisione?
5. **«Come stai oggi?»**: la preferisci in Oggi (una riga) o alla fine della seduta?
6. **Claude**: quanto spesso chiedi una scheda? Se è una volta ogni blocco, F15 può aspettare; se è più spesso, sale.
