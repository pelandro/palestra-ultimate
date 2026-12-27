# Da provare a mano su un iPhone vero

Le prove automatiche (`docs/PROVE_BROWSER.md`) usano il motore WebKit di Playwright: **non sono Safari, non sono iOS e non sono un iPhone fisico**. Gesti, tastiera e area sicura vi sono simulati. Nessuna delle voci qui sotto è stata verificata su un dispositivo reale: vanno provate da chi ha un iPhone, una volta per versione importante (o dopo modifiche a gesti, pannelli, seduta, timer, area sicura). Segna ogni voce come «ok», «difetto» (con una riga di descrizione) o «non applicabile».

Prova **due volte** ogni voce dove indicato: in **Safari** e con l'app **installata sulla schermata Home** (Condividi → Aggiungi alla schermata Home), perché si comportano in modo diverso (barre di Safari, gesto «indietro», area sicura, dati del sito).

Dispositivi consigliati: un iPhone con Dynamic Island (14 Pro o successivi), uno con notch (X–14) e, se possibile, un iPhone SE o altro schermo piccolo (320–375 pt). iOS aggiornato e, se hai la versione precedente, anche quella.

## App nativa in Swift (`docs/NATIVA.md`, da provare per prima quando arriva su TestFlight)
Compilata e provata **solo nel simulatore**. Prima di installarla: Profilo → Dati e backup → Esporta, e conserva il file.

- [ ] **Passaggio dei dati**: aggiornando da TestFlight, al primo avvio compaiono sedute, schede, attività, test e profilo di prima. Confronta i conteggi in Profilo. Se qualcosa manca, importa il backup e segnalalo: i dati vecchi non vengono cancellati.
- [ ] **Una seduta intera**, con il telefono che si blocca tra una serie e l'altra: valori, recupero, segnale di fine recupero, chiusura.
- [ ] **Schermata di blocco e Dynamic Island**: esercizio, serie, tempo; i pulsanti «Fatta», «+15 s» e «Salta» senza aprire l'app; alla fine della seduta la vista sparisce.
- [ ] **Widget** sulla schermata Home e su quella di blocco: seduta di oggi o in corso, si aggiornano dopo una modifica.
- [ ] **Comandi rapidi e Siri**: «Inizia la seduta» con Palestra.
- [ ] **Avviso di fine recupero** (Profilo → Impostazioni): arriva con il telefono bloccato e a volume basso.
- [ ] **Apple Salute**: autorizza, finisci una seduta e guardala in Salute; poi togli il permesso da Impostazioni → Salute e controlla che l'app lo dica senza bloccarsi.
- [ ] **Garmin**: il collegamento già fatto funziona ancora; scarica i dati di oggi.
- [ ] **Backup**: esporta, importa lo stesso file, e controlla la cartella «Palestra» nell'app File.
- [ ] **Vibrazioni, suono, schermo acceso** in seduta; tastiera con «Fatta»; riordino degli esercizi con il dito nell'editor.
- [ ] **VoiceOver** su Oggi e in una seduta; testo molto grande da Impostazioni → Accessibilità.

## Analisi del corpo e guida alla ripresa 0.76 (app nativa, da provare per prima)
Provata nel simulatore con una figura disegnata, e il riconoscimento del corpo su filmati veri **senza bilanciere**. Fotocamera, guida dal vivo e tempi non sono mai stati visti su un iPhone.

- [ ] **La guida**: dalla seduta, «⋯» → «Analizza la serie con un video». Allontanati, avvicinati, girati: gli avvisi sono giusti e non lampeggiano? Lo scheletro segue il corpo? Il bordo colorato si vede da tre metri?
- [ ] In alto si legge ancora **240 al secondo** con la guida accesa. Se scende o l'immagine va a scatti, segnalalo.
- [ ] **Trap bar e squat, di lato**, con i dischi grandi: lo scheletro resta sul corpo o salta quando il disco copre ginocchia e anche? Guardalo al rallentatore.
- [ ] **Le ripetizioni** sono quelle che hai fatto? Prova anche una serie con una ripetizione incompleta.
- [ ] **Profondità**: una serie normale e una con le ultime due ripetizioni volutamente più corte. Le seconde si devono segnalare.
- [ ] **Da davanti**: uno squat normale non deve segnalare niente.
- [ ] **Quanto ci mette** l'analisi di 30 secondi (in «Quanto fidarsi»), se il telefono scalda, se «Annulla» risponde subito.
- [ ] **«Tieni solo i risultati»**: il video sparisce, numeri e grafici restano.
- [ ] Il **misuratore serio**: se in palestra c'è un encoder (GymAware, Vitruve, RepOne), riprendi la stessa serie e annota i due valori di ogni ripetizione.

## Il consiglio dal video 0.75 (app nativa)
Provato solo nel simulatore, con una serie finta di velocità nota.

- [ ] **Tutto il giro in seduta**: «⋯» → «Analizza la serie con un video» → riprendi → «Analizza» → fatica → «Segna la serie» → «Usa … kg» → «Fine». Peso e ripetizioni nella seduta sono giusti.
- [ ] **Seconda serie** con il telefono fermo allo stesso posto: la misura parte da sola. Se sposti il telefono, chiede di nuovo il disco.
- [ ] **Il consiglio ha senso?** Prova una serie volutamente leggera (deve dire di salire o di segnare la fatica) e una dopo poco recupero (deve dire di recuperare).
- [ ] **Quanto sale dritto**: una serie dritta e una con il bilanciere spinto apposta in avanti. La seconda si deve segnalare.
- [ ] Per i primi 2–3 giorni con lo stesso peso il confronto è debole: è normale che dica di tenere.

## Velocità del bilanciere 0.74 (app nativa)
Il simulatore non ha la fotocamera: l'analisi è provata solo su filmati costruiti e su due filmati veri a 30 fotogrammi al secondo.

- [ ] **Come riprendere**: telefono fermo, di lato al bilanciere, a circa 3 metri e all'altezza del movimento; il disco sempre intero nell'immagine; bilanciere fermo prima della prima ripetizione e dopo l'ultima.
- [ ] In alto si legge **240 al secondo** (o 120 con poca luce). Il file si vede nel verso giusto, sia con il telefono dritto sia di lato.
- [ ] **In seduta**: «⋯» dell'esercizio → «Analizza la serie con un video». Carico già scritto, recupero che continua, numeri sotto le serie al ritorno.
- [ ] **Scelta del disco**: il cerchio si appoggia sul bordo esterno; trascinarlo e allargarlo è comodo con una mano.
- [ ] **Quanto ci mette** a misurare una serie di 20–30 secondi, e se il telefono scalda.
- [ ] **Controllo con il metro**: misura con un metro quanto sale il bilanciere e confronta con «Salita». Se sbaglia di più di 2–3 cm, controlla il diametro del disco.
- [ ] **Ripetibilità**: due riprese della stessa serie leggera, o due misure dello stesso filmato, danno quasi gli stessi numeri.
- [ ] Un disco da 45 cm va bene; con dischi più piccoli scegli il diametro giusto.
- [ ] «Tieni una copia leggera» riduce il file e i numeri restano.

## Novità 0.70–0.73 (app nativa)
Guardate solo nel simulatore, che non ha fotocamera, Face ID né permessi veri di Salute.

- [ ] **Filmati**: pagina di un esercizio → «La tua tecnica». Riprendi con il telefono dritto e poi appoggiato di lato: il video si vede nel verso giusto. Prova «Tra 5 s», la fotocamera davanti, la musica accesa (non deve fermarsi). Con due riprese, «Insieme» le fa partire nello stesso momento.
- [ ] **Durante la seduta**: «⋯» → «Filma la tua tecnica», poi torna: la seduta è com'era, il recupero continua e lo schermo resta acceso.
- [ ] **La tua settimana**: domenica dopo l'ultima seduta, o lunedì, in Oggi; la riga sparisce dopo averla aperta.
- [ ] **Codice QR di Garmin** tra due telefoni, se ne hai due.
- [ ] **Copia in iCloud Drive**: Profilo → Backup e dati → scegli una cartella; il giorno dopo controlla che ci sia il file.
- [ ] **Sforzo in Salute** (iOS 18): accendilo, chiudi una seduta con lo sforzo scritto e guardala in Salute o Fitness.
- [ ] **Sono fermo**, **altra palestra**, **una serie in meno**: applica e poi «Annulla».
- [ ] **Importa da testo** una scheda copiata dalle Note, e la risposta di Claude dagli appunti.

## Revisione 0.69.0 (app nativa, da provare per prima)
Guardata solo nelle foto del simulatore.

- [ ] **Barra in basso**: scorrendo in Oggi, Schede e Progressi resta intera.
- [ ] **Una seduta intera con una mano**: «Fatta», «⋯», «−» e «+» si raggiungono con il pollice; l'ultima volta accanto alle serie si legge senza avvicinare il telefono.
- [ ] **Fatica**: segnala nella prima serie con «⋯»; nella seconda è già aperta.
- [ ] **Tastiera** aperta su carico e ripetizioni: «Fatta» resta visibile.
- [ ] **Cambia esercizio** in una bozza guidata e in una proposta di Claude, poi «Annulla», poi approva.
- [ ] **Testo grande** (Impostazioni → Accessibilità): seduta e calendario della settimana.

## Novità dalla 0.62.0 in poi (da provare per prime)
Provate solo nel browser simulato, mai su un iPhone vero.

- [ ] **Valore scritto male** (0.62): scrivi 1000 al posto di 100 e tocca «Fatta»: arriva la domanda, «Correggo» lascia la serie da fare e la tastiera si riapre senza coprire il campo.
- [ ] **Dopo la prima serie** (0.63): con una prima serie sotto la fascia compare «Prossime serie» sopra i campi; un tocco cambia le serie rimaste, «Annulla» si raggiunge con il pollice e non copre «Fatta».
- [ ] **Durata sui tuoi tempi** (0.63): dopo 5 sedute vere i minuti previsti somigliano a quelli che ci metti davvero? Se no, guarda «ⓘ» accanto alla durata e segnala il numero.
- [ ] **Esercizi che restano indietro** (0.63): da Oggi «Rispondi» apre già le risposte dell'esercizio.
- [ ] **Muscoli da far crescere** (0.64): nella guida, passo «Obiettivo», i muscoli si scelgono con il pollice; scegliendo lo stesso muscolo nell'altro elenco, esce dal primo.
- [ ] **Le prossime settimane** (0.65): con un torneo in calendario le tre righe si leggono per intero nel Calendario; «Applica» e «Annulla» funzionano; la stessa proposta sta nella pagina del torneo.
- [ ] **Sposta e Salta** (0.65): i tre giorni consigliati vanno a capo bene e la nota cambia con il giorno; dopo «Salta» il messaggio lungo si legge tutto prima di sparire.
- [ ] **Dopo i cambi** (0.66): in Progressione le frasi si leggono per intero e la parola a destra («↑ Salito», «? Non si capisce») non le schiaccia.
- [ ] **Preferenze imparate** (0.66): Profilo → Impostazioni, «Togli» si tocca bene; chiudendo in Oggi una proposta già rifiutata due volte compare il messaggio con «Annulla».
- [ ] **Confronta due schede** (0.66): con cinque voci nel selettore («4 sett.» … «Schede») le scritte stanno su una riga.
- [ ] **Che cosa vuoi cambiare?** (0.67): in Oggi l'icona in alto accanto al «+» si tocca bene; scrivendo (anche con la dettatura) la tastiera non copre «Continua»; dopo la risposta si vede «Ho capito…» senza scorrere.
- [ ] **Dalla frase alla proposta** (0.67): prova «ho 45 minuti», «più quadricipiti», «non mi piace» e il nome di un esercizio: il pannello si chiude e si apre quello giusto, senza lampeggiare; «Annulla» rimette tutto.
- [ ] **Scheda da stagione** (0.68): cambia «Fase della stagione» nel Profilo; in Oggi compare la proposta, «Guarda i cambi» apre il pannello e «Annulla» rimette scheda e profilo.
- [ ] **Migliora questa scheda** (0.64; ora dentro «Che cosa vuoi cambiare?» → «Rendila più efficace»): il pannello scorre bene con tre cambi e «Che cosa sposta» aperto; «Annulla» riporta la scheda a prima.

## 0000000000000. Novità della 0.60.0
La schermata di blocco è stata fotografata nel simulatore di iPhone, mai su un telefono vero.

- [ ] **Schermata di blocco** (app da TestFlight): durante il recupero l'anello si svuota da solo e il tempo scende; finito il recupero dovrebbe passare da solo a «Tocca a te». **Nel simulatore non lo fa**: resta «0:00» finché non riapri l'app. Da guardare sul telefono: se resta «0:00» anche lì, è iOS che non ridisegna la vista. Nomi lunghi e pesi si leggono per intero.
- [ ] **Dynamic Island** (iPhone 14 Pro o successivo): piccolo anello a sinistra e tempo o «8/22» a destra; tenendo premuto si apre con esercizio, serie e tacche.
- [ ] **Con lo schermo sempre acceso** (modelli Pro) la scheda resta leggibile quando il telefono si attenua.
- [ ] **Barra delle schede**: la voce attiva è lime (verde scuro nel tema chiaro), non blu.
- [ ] **Scorrimento** in Oggi, nella scheda e nel catalogo: fluido anche con le figure dei muscoli e la luce in alto.
- [ ] **Tema chiaro all'aperto**: testi e anelli si leggono al sole.

## 000000000000. Novità della 0.59.0
Mai provate su un iPhone vero.

- [ ] **Riordino con il dito**: in «Modifica scheda» trascina un esercizio dalla maniglia a destra: la pagina non scorre con lui, le altre righe si spostano, vicino al bordo l'elenco scorre da solo. Con un secondo dito o una notifica il gesto si annulla.
- [ ] **Superset sciolto**: sposta un esercizio in mezzo a una coppia: compare l'avviso e «Annulla» rimette tutto com'era.
- [ ] **«−» e «+»**: nell'editor, nelle attività e a fine seduta i tocchi rapidi non ingrandiscono la pagina; toccando il numero si apre la tastiera e il recupero si scrive in secondi.
- [ ] **Seduta prevista**: da Oggi («⋯» o «e altri N») e dal Calendario si apre lo stesso pannello; «Inizia», «Sposta» e «Salta» si raggiungono con il pollice.
- [ ] **Ordine libero in seduta**: comincia dal terzo esercizio: dopo ogni «Fatta» resta lì fino all'ultima serie, poi torna al primo rimasto indietro (anche sulla schermata di blocco).
- [ ] **Fine seduta e «Come stai oggi?»** stanno in una schermata, senza scorrere, anche con il testo un po' più grande.
- [ ] **Giorni della settimana**: nei sette cerchi (editor, guida, «Questa settimana è diversa») si tocca sempre il giorno giusto.

## 00000000000. Novità della 0.58.0
Mai provate su un iPhone vero: la schermata di blocco è scritta ma qui non si può né compilare né vedere.

- [ ] **Schermata di blocco, tutta la seduta** (solo app da TestFlight, iOS 16.2 o successivo): inizia una seduta e blocca il telefono: ci sono nome della seduta, esercizio, «Serie 1 di …» con peso e ripetizioni, durata che scorre e serie fatte.
- [ ] **Recupero**: dopo «Fatta» compare il conto alla rovescia grande con la serie che viene; il tempo scende da solo; alla fine, senza riaprire l'app, passa a «Tocca a te» con la durata della seduta. −15/+15 e «Chiudi il timer» si vedono subito.
- [ ] **Resta sempre**: passando ad altre app, bloccando e sbloccando più volte e chiudendo l'app del tutto (scorrendola via) la scheda resta; riaprendo l'app è di nuovo aggiornata.
- [ ] **Si toglie**: con «Termina», annullando la seduta e spegnendo Impostazioni → «Schermata di blocco». Mai due schede insieme.
- [ ] **Nomi lunghi**: con un esercizio dal nome lungo («Stacco rumeno su una gamba con manubri») e una serie «Dx e Sx» il testo si accorcia ma il tempo resta intero.
- [ ] **Dynamic Island** (14 Pro o successivi): chiusa mostra manubrio e «3/18» fuori dal recupero, timer e tempo durante; tenendola premuta si vedono esercizio, serie e barra.
- [ ] **Impostazioni**: toccando «Passo di + e −», «Recupero predefinito», «Bilanciere» e «Ricorda il backup» si apre il menu di iOS e il valore scelto resta.
- [ ] **Righe che si aprono** (Progressi, Recupero, esercizio): il tocco apre e chiude senza far saltare la pagina.
- [ ] **Colpo d'occhio**: Oggi, Seduta, Progressi e Recupero si capiscono senza leggere le spiegazioni; annota quello che cerchi e non trovi.

## 0000000000. Novità 0.45–0.56 (da provare per prime)
Mai provate su un iPhone vero. Le prime voci sono solo dell'app da TestFlight.

- [ ] **Contrazioni ripetute (0.57.0)**: sui polpacci il conto dice «Spingi 1 di 4 / Rilassa», la vibrazione segna i cambi e si capisce senza guardare di continuo.
- [ ] **Salti in settimana di gara (0.57.0)**: con una partita in calendario «Rivedi seduta» propone di dimezzare i salti (e, con il rack, le spinte brevi); la scheda resta com'era.
- [ ] **Salute, permessi**: Profilo → Impostazioni → Apple Salute: accendendo un interruttore iOS chiede il permesso giusto (scrittura allenamenti; lettura peso; lettura allenamenti e distanza).
- [ ] **Salute, scrittura**: chiudi una seduta: nell'app Salute c'è un allenamento «Allenamento di forza tradizionale» con gli orari giusti, **senza calorie**. Riaprila, correggi la durata e richiudi: ce n'è ancora uno solo. Annullandola sparisce.
- [ ] **Salute, doppioni con l'orologio**: registra la stessa seduta anche con l'orologio (che scrive in Salute prima di chiudere quella dell'app): l'app avvisa e non ne scrive un secondo. Se l'orologio scrive dopo, restano due: annota quanto spesso succede.
- [ ] **Salute, proposte**: con un peso nuovo in Salute e con una corsa registrata da un'altra app, Oggi li propone; «Aggiorna» e «Aggiungi» funzionano; non ricompaiono dopo la ✕; con Garmin collegato non compaiono doppioni.
- [ ] **Data di chiusura (0.52.0)**: dalla scheda, «Durata»: il calendario di iOS per scegliere la data si apre e si legge bene; il giorno dopo la data, riaprendo l'app senza chiuderla del tutto, Oggi mostra «Scheda conclusa»; «Riprendi questa» la rimette attuale.
- [ ] **Questa settimana è diversa (0.55.0)**: dal «+», togli un giorno: l'anteprima si legge senza scorrere troppo; dopo «Applica» Oggi e Calendario mostrano le sedute giuste; «Torna alla scheda» rimette tutto.
- [ ] **Cambia esercizio (0.56.0)**: in seduta i quattro motivi si toccano bene con una mano; le alternative hanno senso per la tua palestra (annota quelle strane); «Anche nella scheda» si fa in tempo a toccarlo.
- [ ] **Nuovo blocco (0.56.0)**: spegnendo una proposta quell'esercizio non cambia; dopo «Inizia» la scheda dice «Settimana 1».
- [ ] **Comandi in basso**: vedi la sezione 0.34.0 qui sotto (ora sono accesi di default).
- [ ] **Serie diverse e «Ho poco tempo» (0.49.0)**: in una seduta vera le serie leggere hanno il carico giusto; «Ho poco tempo» propone tagli sensati.
- [ ] **Catalogo (0.50.0)**: l'indice per movimento si usa bene con il pollice; «indietro» da un esercizio torna alla lista di partenza.

## 000000000. App nativa da TestFlight (0.37.0, `docs/TESTFLIGHT.md`; da provare per prima)
Mai provata su un iPhone vero: il progetto compila solo nel lavoro «compila» di GitHub (simulatore, senza firma).
- [ ] **Installazione**: la build compare in TestFlight, si installa e si apre; la schermata iniziale è scura con il disco, senza lampi bianchi.
- [ ] **Schermo intero**: la pagina e la barra delle schede arrivano al fondo vero e sotto la Dynamic Island/tacca non c'è una fascia di colore diverso (è il punto più delicato: l'app nativa usa `contentInset: never` e l'area sicura della pagina). **Profilo → Informazioni → Schermo** dice «installata»? Con testo grande e con la tastiera aperta la barra «Chiudi · Fatta» sta sulla tastiera.
- [ ] **Scorrimento**: il documento non si muove (nessun «rimbalzo» della pagina intera), ma le liste scorrono.
- [ ] **Dati**: dopo «Ripristina» da un backup della PWA c'è tutto (sedute, schede, test, recupero, profilo); chiudendo e riaprendo l'app i dati restano.
- [ ] **Backup, CSV e promemoria**: si apre il foglio di condivisione con il file e «Salva su File» lo salva; annullando, il backup NON risulta fatto.
- [ ] **Offline**: in modalità aereo l'app si apre e funziona.
- [ ] **Link esterni** (video, ricerca YouTube): si aprono in Safari e si torna all'app.
- [ ] **Controlla aggiornamenti** dice di usare TestFlight; **Informazioni** non mostra errori.
- [ ] **Garmin** (Worker con `capacitor://localhost` accettata): il collegamento e «Aggiorna ora» funzionano.
- [ ] **Schermo acceso in seduta**: funziona o l'interruttore dice che non è disponibile (non c'è una versione nativa).
- [ ] **Gesto «indietro» dal bordo** e pannelli trascinabili come nella PWA.
- [ ] **Barra delle schede nativa** (0.38.0, iOS 26): è la barra di sistema (vetro liquido, `UITabBarController`), più o meno nello stesso punto della barra web (il contenuto non deve finire sotto né saltare); toccando cambia scheda, tenendo premuto e trascinando la lente segue il dito e sceglie la scheda al rilascio; scorrendo in giù si riduce alle icone; sparisce con un pannello o la tastiera aperti e nelle schermate senza barra (seduta); il tema chiaro/scuro scelto nell'app (anche diverso da quello di iOS) vale anche per la barra; VoiceOver legge «Oggi, pulsante, selezionato». Spegnendo **Profilo → Impostazioni → Barra delle schede di iOS** torna quella web.
- [ ] **Vibrazioni**: un tocco leggero su «Fatta» e sull'avvio del recupero, una vibrazione di successo a fine recupero (con l'app aperta).

## 00000000. Novità della 0.35.0 (da provare per prime, con l'account Garmin vero)
Non provato con un account Garmin vero né su un iPhone vero (solo con un Worker simulato).

- [ ] **Tipi**: Profilo → Collegamento Garmin → «Attività dell'orologio»: compaiono i tipi delle tue attività; quello delle corse è «Corsa» e quello dell'Ultimate è «Ultimate» (se Garmin usa una chiave senza «ultimate», sceglila tu).
- [ ] **Aggiunte da sole**: dopo una corsa e un allenamento con l'orologio, aprendo l'app le due attività sono nel calendario, una volta sola, con ora, durata, distanza e battito giusti (confronta con Garmin Connect).
- [ ] **Fatica**: in Oggi «Corsa di …: quanto è stata faticosa?» apre «Com'è andata?» con i minuti già scritti; dopo il salvataggio il carico compare nella settimana.
- [ ] **Passo**: il passo medio mostrato è vicino a quello di Garmin Connect (l'app lo calcola da durata e distanza: con le pause può differire un po').
- [ ] **Allenamento già in calendario**: con un allenamento di Ultimate previsto quel giorno, l'attività dell'orologio lo completa invece di crearne un altro.
- [ ] **Eliminata**: eliminando un'attività aggiunta dall'orologio, al prossimo aggiornamento non ricompare.

## 0000000. Novità della 0.34.0
Nessuna di queste voci è stata provata su un iPhone vero (solo simulazione).
- [ ] **App nativa, 0.40.0 (codice nuovo, mai provato)**: Impostazioni → «Notifica alla fine» (la prima volta iOS chiede il permesso): avvia un recupero di 30 secondi, blocca lo schermo o passa a un'altra app: arriva la notifica a fine tempo; chiudendo il timer prima, la notifica non arriva. Impostazioni → «Copia automatica dei dati»: riapri l'app e controlla nell'app File (Su iPhone → Palestra) che compaia `palestra-backup-AAAA-MM-GG.json` (al massimo 7). Se qualcosa non funziona, la pagina continua a usare il suo timer e i backup manuali.
- [ ] **Serie a tempo (0.40.0)**: su un lavoro a tempo (es. plank) «Avvia» fa il conto alla rovescia (3 s di preparazione, la tenuta, il cambio lato di 5 s per i lavori unilaterali), suona/vibra e alla fine segna «Fatta»; con lo schermo bloccato a metà e riaperto il tempo è quello giusto; «Ferma» scrive i secondi tenuti.
- [ ] **Comandi in basso** (predefiniti dalla 0.47.0; si spengono in Profilo → Impostazioni → «Comandi fissi in basso»): in seduta la zona fissa con carico, ripetizioni e «Fatta» sta sopra la barra Home senza fascia sotto, in Safari e con l'app installata, nei due temi. Fai due sedute intere così e una con l'impostazione spenta: **«Fatta» è davvero più comodo con il pollice?** Annota dove il dito esita e quante serie dell'elenco si vedono sopra la zona fissa su un iPhone piccolo (320–375 pt) e con il testo grande.
- [ ] **Comandi in basso e tastiera**: toccando il carico, la zona fissa sale sopra la barra «Chiudi · Fatta» (che sta sopra la tastiera) e non copre il campo; dopo «Chiudi» torna in fondo. Con il timer acceso, il timer sta sopra i comandi.
- [ ] **Comandi in basso: casi particolari**: un superset alterna i due esercizi nella zona fissa; una serie Dx e Sx con «Valori diversi per Dx e Sx» si compila nell'elenco (nella zona fissa resta il timer); «Annulla» dopo «Fatta» riporta la serie nella zona fissa.
- [ ] **Vista grande del recupero (0.47.0)**: toccando il tempo si apre a tutto schermo; dalla panca si legge il tempo a un paio di metri; la serie che viene e i dischi sono giusti; −15, +15, «Salta» e la fatica funzionano; chiudendo si torna dove si era.
- [ ] **Tre segnali diversi (0.47.0, app nativa)**: serie fatta, recupero finito e record di carico si riconoscono senza guardare (anche in tasca); con la vibrazione di sistema spenta non succede nulla di strano. Nella notifica di fine recupero compare la prossima serie («Poi: esercizio · 5 rip · 72,5 kg»).
- [ ] **Pagina dell'esercizio**: dal catalogo si apre su «Come si fa», da Progressi su «I tuoi dati»; il selettore in alto passa dall'una all'altra senza perdere il punto; dalla seduta il nome dell'esercizio apre il pannello con «Pagina completa» e «I tuoi dati».
- [ ] **Oggi** più corta: la settimana è una riga con i sette giorni; «In arrivo» è nel Calendario, sotto il giorno scelto.
- [ ] **Colori**: link e azioni di testo (bianchi, in grassetto) si riconoscono come toccabili anche senza il lime; i filtri e i giorni selezionati si distinguono dagli altri al sole e con poca luce; il lime resta solo su «Inizia»/«Fatta», sull'avanzamento e su «oggi».

## 000000. Recupero, resoconto e richiesta a Claude (0.17.0)
- [ ] Progressi → card «Recupero» → «Grafici e giorno per giorno»: i grafici si leggono a 320–390 pt (riga della tua media e fascia), il tocco legge il valore, l'elenco giorno per giorno non esce dallo schermo e ogni giorno si apre.
- [ ] Dettaglio di una scheda → «Com'è andata»: il grafico delle serie per settimana e le righe si leggono con testo grande; il cambio di scheda («Imposta come attuale») mostra il riassunto e si può annullare.
- [ ] Chiedi a Claude: «Periodo da analizzare» e i due interruttori nuovi si toccano con una mano; «Cosa viene copiato» riporta le righe del resoconto e del recupero.

## 00000. Dati Garmin nella card Recupero (0.16.0)
- [ ] Progressi → «Carico e recupero» → card «Recupero»: sotto le sensazioni c'è «Dall'orologio (Garmin)» con cinque righe leggibili a 320–390 pt e con testo grande; «Aggiorna da Garmin» scarica e mostra l'ora dell'ultimo aggiornamento; con pochi giorni compare il testo «ne servono almeno…»; nessuna riga dice «meglio/peggio».
- [ ] Profilo → Collegamento Garmin: «Salva questi giorni nell'app» e «Cancella i dati Garmin salvati» funzionano; il backup esportato non contiene token né indirizzo.

## 0000. Collegamento Garmin (0.15.0)
- [ ] Profilo → Collegamento Garmin: i campi si compilano con la tastiera senza zoom; il token è nascosto; «Prova» mostra lo stato di ogni categoria; se manca la rete o il token è sbagliato compare un messaggio chiaro; «Copia la struttura» incolla il testo senza valori; «Scollega» toglie indirizzo e token.

## 000. Novità della 0.14.0 (da provare per prime)
Interfaccia rivista: nessuna di queste voci è stata provata su un iPhone vero (solo WebKit simulato).
- [ ] **Oggi**: «Inizia»/«Riprendi» è la prima cosa che si vede; il «+» in alto apre il menu (seduta libera, Ultimate, torneo o partita, test, altro) e si raggiunge con una mano sola; senza giorni scelti la prossima seduta della scheda è comunque in alto con «Inizia la seduta»; «Mostra altro» e «Mostra un altro suggerimento» aprono e chiudono senza scatti; la pagina non è troppo lunga a 320–390 pt e con testo grande.
- [ ] **Catalogo e selettore**: la stella si tocca senza aprire l'esercizio (bersaglio ≥ 44 pt), resta dopo aver chiuso e riaperto l'app; «Preferiti» e «Recenti» funzionano anche aggiungendo un esercizio a una seduta o a una scheda; la ricerca con la tastiera aperta non copre l'elenco; il pannello «Filtri» si apre e si chiude senza far perdere il testo cercato; «Con la mia attrezzatura» (con attrezzatura nel Profilo) dice quanti esercizi nasconde.
- [ ] **Progressi**: la card «Sto diventando un atleta migliore?» è in cima e leggibile; «Confronta due periodi» mostra A e B, le date si scelgono con il selettore di data di iOS, le righe lunghe vanno a capo senza uscire dallo schermo.
- [ ] **Editor schede**: le frecce su/giù appaiono spente sul primo e sull'ultimo elemento e non si toccano per sbaglio.
- [ ] **Riscaldamento a tempo**: in un esercizio a tempo (per esempio plank) «Aggiungi riscaldamento» aggiunge una serie con durata; non cambia il conteggio «x/y serie».

## 00. Novità della 0.13.0 (da provare per prime)
- [ ] **Schermo intero** (app installata, tema scuro e chiaro, e anche dopo tastiera, cambio app, blocco schermo, rotazione): la pagina e la barra delle schede arrivano fino al fondo vero dello schermo, **senza taglio squadrato e senza fascia nera** sotto le card; la barra galleggia sopra la barra Home. Apri **Profilo → Informazioni → Schermo** e annota (o fotografa) la riga: «Pagina 393×792 · schermo 393×852 · area sicura 59/34 · estesa di 60 · installata» dice se l'app ha riconosciuto la pagina più corta dello schermo. Se la fascia resta, fotografa **anche** quella riga.
- [ ] **Cursore della barra** (premi e trascina): mentre sposti il dito la lente segue il dito e **sulla scheda di partenza non resta nessun alone**; rilasciando si va alla scheda sotto il dito.
- [ ] **Serie unilaterali**: in una seduta con un esercizio per lato (per esempio split squat bulgaro) ogni serie è **una riga sola** («Serie 1 di 3 · Dx e Sx»), un solo «Fatta» chiude destra e sinistra, il recupero parte una volta; «Valori diversi per Dx e Sx» permette ripetizioni o carico diversi; «Annulla» dopo «Fatta» riapre la serie intera.
- [ ] **Riscaldamento**: «Aggiungi riscaldamento» sotto le serie aggiunge una serie in più (anche due o tre, con carichi diversi); le serie di lavoro restano **tutte** e il contatore «x/y serie» non cambia.
- [ ] **Carico**: dopo qualche settimana di dati, Progressi → «Carico registrato» mostra la scomposizione palestra / Ultimate e gare; solo se una settimana è più carica del tuo solito compare un avviso informativo.

## 0. Vetro liquido (0.12.0)
- [ ] **Barra delle schede**, in Safari e installata, nei temi chiaro e scuro:
  - è una capsula che galleggia sopra la barra Home, senza fascia sotto né bordo spezzato;
  - il contenuto che scorre dietro si vede sfocato e più saturo;
  - icone e nomi restano leggibili su fondi chiari, scuri e colorati.
- [ ] **Pastiglia**: toccando un'altra scheda scivola con un leggero allungamento; tenendo il dito e trascinando si solleva e segue il dito; al rilascio va sulla scheda scelta; tornando sulla scheda di partenza non cambia nulla; la pagina non scorre mentre trascini.
- [ ] **Barra ridotta**: scorrendo una lista verso il basso restano solo le icone; risalendo torna intera.
- [ ] **Pannelli**: galleggiano staccati dai bordi e dalla barra Home, con angoli arrotondati anche in basso; il testo dei moduli si legge bene; con la tastiera aperta poggiano sulla tastiera.
- [ ] **Accessibilità → Schermo e dimensioni testo → Riduci trasparenza**: barra, pannelli, avvisi e pulsanti tornano pieni; **Aumenta contrasto**: superfici piene con bordo; **Riduci movimento**: niente scivolamenti.
- [ ] **Fluidità**: scorrendo liste lunghe e grafici con la barra sopra non ci sono scatti; nessun riscaldamento anomalo o calo della batteria in una seduta di un'ora.

## 1. Area sicura e barre
- [ ] **Dynamic Island / notch**: in Safari e installata, il titolo e i pulsanti in alto non finiscono sotto l'isola o il notch (Oggi, Calendario, Seduta, un pannello aperto).
- [ ] **Home Indicator**: la barra delle schede e i pulsanti dei pannelli restano sopra la barra Home; il timer di recupero non la tocca.
- [ ] **Barre di Safari** (solo in Safari): scorrendo, le barre si riducono e l'app riempie lo schermo senza fasce vuote né salti; la barra delle schede resta attaccata al fondo.
- [ ] **Fascia nera in fondo** (corretta in 0.11.0, da confermare su iPhone), tema **scuro** e **chiaro**, in Safari e installata:
  - all'apertura dell'app, su Oggi (con la barra delle schede) e sulla seduta (senza barra): lo sfondo arriva fino al bordo inferiore, senza bande di colore diverso;
  - dopo aver aperto e chiuso la tastiera (per esempio scrivendo un carico in seduta o un risultato in un pannello): nessuna fascia sotto la barra delle schede o sotto la pagina;
  - dopo essere passati a un'altra app e tornati, e dopo aver bloccato e sbloccato lo schermo;
  - dopo aver ruotato il telefono in orizzontale e di nuovo in verticale;
  - in Safari: scorrendo una lista lunga mentre la barra degli indirizzi si riduce e si allarga.
  Se una fascia compare ancora, annota quando (schermata, tema, Safari o installata, dopo quale azione) e fai uno screenshot.
- [ ] **Orizzontale**: ruotando il telefono (Oggi, Seduta) nulla finisce sotto il notch ai lati, la barra della seduta non occupa metà schermo, «Fatta» si raggiunge.

## 2. Tastiera
- [ ] Toccando **carico** o **ripetizioni** in seduta la tastiera numerica compare, la pagina non zooma (campi ≥ 16 px) e il campo resta visibile; chiusa la tastiera la pagina torna al suo posto.
- [ ] In un **pannello** con un campo (per esempio «Registra un risultato») il pannello sale sopra la tastiera e il campo si vede.
- [ ] Scrivi un carico, **blocca il telefono** senza toccare altro, riaprilo: il valore c'è ancora (e dopo aver chiuso del tutto l'app dalla lista delle app, anche).
- [ ] Il pulsante «Fatta» si tocca al primo colpo anche con la tastiera aperta (il valore scritto viene salvato).

## 3. Gesti
- [ ] **«Indietro» dal bordo** (solo installata): da una scheda esercizio, trascina dal bordo sinistro oltre un terzo dello schermo → torna alla lista, con la schermata che esce di lato senza scatti. Un trascinamento corto la fa tornare al suo posto.
- [ ] **Interruzione di sistema**: durante il trascinamento dal bordo o di un pannello, fai comparire il Centro di controllo o una notifica trascinando dall'alto: la schermata o il pannello **tornano al loro posto** e non si chiudono. (È il caso `touchcancel`.)
- [ ] **Secondo dito**: durante il trascinamento di un pannello appoggia un secondo dito: il pannello torna su e resta aperto.
- [ ] **Pannelli**: trascinare dalla maniglia o dalla barra in alto verso il basso li chiude; da un campo o da un contatore no; con modifiche non salvate chiede conferma.
- [ ] **Scorrimento**: la lista scorre fluida, senza rimbalzo che sposti la pagina intera; scorrendo dentro un pannello non scorre la pagina dietro.
- [ ] **Gesto «indietro» di Safari** (in Safari): torna alla schermata precedente; se c'è un pannello aperto senza modifiche, il pannello si chiude.
- [ ] **Modifiche non salvate**: apri «Registra un risultato», scrivi un valore, poi usa il gesto «indietro» di Safari (o tocca una scheda in basso, se visibile): la schermata **non cambia** e compare «Scartare le modifiche?». «Continua a modificare» lascia il pannello con il valore; «Scarta» porta alla schermata precedente. Una sola domanda alla volta.
- [ ] **Doppio tocco** su «+» o su «Inizia la seduta»: un solo pannello, che non si richiude.
- [ ] **Ricerca degli esercizi**: la tastiera ha il tasto «Cerca» e non corregge né mette maiuscole a quello che scrivi (prova «goblet», «rdl»).

## 4. Seduta e timer
- [ ] **Schermo sempre acceso** (Profilo → Impostazioni, attivo di serie): con il blocco automatico a 30 secondi, apri una seduta e aspetta un minuto senza toccare: lo schermo resta acceso. Esci dalla seduta (o chiudila): lo schermo torna a bloccarsi. Passa a un'altra app e torna: resta acceso di nuovo. Prova in Safari e installata; se iOS non lo consente, l'impostazione deve dirlo.
- [ ] **Barra sopra la tastiera**: in seduta tocca il carico, scrivi un valore: sopra la tastiera compaiono «Chiudi» e «Fatta». «Fatta» chiude la serie con il valore scritto; «Chiudi» toglie la tastiera e il valore resta. La barra non copre il campo che stai scrivendo.
- [ ] **Serie attiva** riconoscibile a colpo d'occhio; la riga «Ora» in alto dice esercizio e serie e, toccata, porta alla serie.
- [ ] **Fatta**: tocco, rimbalzo breve, leggero feedback tattile (solo iOS 18 o successivi), «Annulla» dall'avviso riporta la serie da fare.
- [ ] **Doppio tocco su «Fatta»**: segna una sola serie e il pannello passa alla serie dopo (non riapre quella appena fatta).
- [ ] **Ultimo pulsante** in fondo alla seduta («Annulla questa seduta») e ai moduli: si tocca senza finire sulla barra Home.
- [ ] **Recupero**: parte da solo (se attivo nelle Impostazioni) e si avvia anche dal pulsante cronometro in alto; il pulsante sparisce mentre il timer corre.
- [ ] **Sospensione**: avvia un recupero di 1′30, blocca lo schermo per ~1 minuto, riaccendilo: il tempo rimasto è quello giusto **subito**, senza aspettare. Ripeti passando a un'altra app per qualche minuto: al ritorno si legge «Recupero finito» con i secondi passati.
- [ ] **Chiusura dell'app** dalla lista delle app durante un recupero e riapertura: la seduta è com'era e il recupero (se non è finito) continua dal punto giusto.
- [ ] **Suono e vibrazione** a fine recupero: con l'app in primo piano possono esserci (la vibrazione su iPhone non esiste in Safari); **con lo schermo bloccato non arriva nessun avviso**, e l'app non lo promette.
- [ ] **Una mano**: «Fatta», +/− e RPE si raggiungono col pollice; «Termina» in alto è lontano ma c'è anche in fondo alla pagina.

## 5. Testo grande e accessibilità
- [ ] Impostazioni → Schermo e luminosità → Dimensioni testo: prova la più piccola e la più grande (e, in Accessibilità, i testi ancora più grandi): niente testi tagliati, sovrapposizioni o scorrimento orizzontale in Oggi, Seduta, Calendario, Progressi, Profilo e nei pannelli. Le etichette della barra in basso restano di misura fissa (come nelle app di iOS).
- [ ] **VoiceOver**: le schede in basso, i pulsanti «Fatta», +/−, RPE, il timer e i pannelli si leggono e si attivano; con un pannello aperto la pagina dietro non si raggiunge.
- [ ] **Movimento ridotto** (Accessibilità → Movimento): niente animazioni di schermata, pannelli o timer; tutto funziona lo stesso.
- [ ] **Aspetto**: tema Scuro, Chiaro e Automatico (cambia l'aspetto di sistema con l'app aperta): i colori seguono subito; la barra di stato è leggibile in tutti i casi.

## 6. Dati e ciclo di vita
- [ ] **Persistenza**: aggiungi dati, chiudi l'app dalla lista delle app, riaprila: tutto c'è. Dopo qualche giorno senza usarla (solo installata) i dati ci sono ancora.
- [ ] **Offline**: modalità aereo, apri l'app installata: parte e funziona.
- [ ] **Aggiornamento**: con una versione nuova pubblicata compare «Aggiornamento disponibile» e si attiva solo con «Aggiorna» o alla successiva apertura, mai a metà seduta.
- [ ] **Backup** (Profilo → Backup e dati): esporta e ripristina un file di prova.

## Segnala
Per ogni difetto: modello di iPhone, versione di iOS, Safari o installata, che cosa hai fatto e che cosa è successo (uno screenshot o una registrazione dello schermo aiuta). Non allegare backup né dati personali.
