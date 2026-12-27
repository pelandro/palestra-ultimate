# Cronologia delle modifiche

## 0.76.0

- **Analisi della serie, non solo del bilanciere**: dal video l'app segue anche il corpo. Di lato dice quanto pieghi ginocchia e anche, quanto si inclina il busto, quanto scendi e se cambia durante la serie; da davanti se bacino e ginocchia si spostano di lato. Sono stime da una fotocamera sola: si scrivono «circa», di cinque gradi in cinque.
- **Quanto fidarsi, misura per misura**: misurata, stimata o non disponibile, con il perché e come rifare la ripresa. Il disco copre spesso ginocchio, anca o spalle: l'app non si fida di ciò che il riconoscitore immagina lì dietro, ricava ciò che si può (il ginocchio dalla lunghezza della gamba, le spalle dal bilanciere) e lo dice; il resto manca.
- **Più esercizi**: oltre a bilanciere e trap bar, anche manubri, corpo libero e alcune macchine. Senza un disco di misura nota si contano ripetizioni e tempi e si guarda il movimento: mai metri inventati. Maniglie alte e basse, bilanciere alto e basso si scelgono e non si confrontano tra loro.
- **Precisione misurata**: su persone vere con un sistema ottico a marcatori, a corpo libero, il ginocchio sbaglia in media di 4–6 gradi e il busto di 3; tra una ripetizione e l'altra la metà. I conti, con i limiti, sono in `docs/ANALISI_VIDEO.md`. Con un bilanciere vero non è ancora provata.
- **La fotocamera ti guida**: prima di partire controlla che il telefono sia fermo, dritto e con luce, e che ti si veda bene, di lato o da davanti. Un avviso per volta, leggibile da lontano.
- **Video con sopra ciò che si è misurato**: scheletro, angoli e percorso si accendono e si spengono; rallentatore, un fotogramma per volta, una ripetizione per volta, grafico che scorre insieme.
- **Il video è tuo**: tienilo, alleggeriscilo, elimina solo il video tenendo i risultati, o elimina tutto. Resta sul telefono.
- L'app non ricava dal video un massimale, un rischio, gradi di valgo o carichi sulle articolazioni, e il movimento del corpo non cambia mai il peso consigliato.

## 0.75.0

- **Il video ora consiglia il peso**: misurata una serie, l'app dice se salire, scendere, tenere o recuperare di più, con il perché. Mette insieme ripetizioni, fatica, velocità rispetto al tuo solito e scopo della serie (forza, massa, esplosività), e propone solo quando gli indizi non si contraddicono. Un passo alla volta, solo per le serie rimaste di oggi, con un tocco e «Torna al peso di prima».
- **Fasce di velocità per scopo ed esercizio**, dagli studi: un orientamento, da sole non cambiano il peso.
- **Come si muove il bilanciere**: quanto sale dritto, se le ripetizioni sono uguali, se la corsa si accorcia, se la discesa sfugge, con che cosa provare. Le salite si vedono una sull'altra, e i fotogrammi di partenza affiancati.
- **Dalla schermata della misura** si segna la fatica, si conferma la serie con le ripetizioni viste e si allunga il recupero. Dalla seconda serie, se il disco è allo stesso posto, la misura parte da sola.
- **La volta dopo**: se il bilanciere andava più piano del solito il peso non sale; se peso e ripetizioni sono fermi ma il bilanciere è più veloce, non è uno stallo.
- **Tracker più solido**: se qualcosa passa davanti al disco, o il bilanciere prende un colpo di lato, prima la posizione poteva restare sbagliata per il resto della serie. Su 96 scene inventate con questi disturbi gli errori scendono da 66 a 2; dove non c'erano disturbi le misure non cambiano.
- Resta vero che dalla velocità non si ricava un massimale e che l'app guarda il bilanciere, non il corpo.

## 0.74.0

- **Velocità del bilanciere**: riprendi una serie di lato e l'app segue il disco fotogramma per fotogramma. Per ogni ripetizione dice velocità media e massima, corsa, durata di salita e discesa, dove rallenta; per la serie, la più veloce e il calo. Vale per gli esercizi con bilanciere e trap bar.
- **Fotocamera nuova**: fino a 240 fotogrammi al secondo dove il telefono lo permette, posa breve, fuoco ed esposizione bloccati durante la ripresa, livella e consigli su dove mettere il telefono.
- **Quanto fidarsi**: ogni misura dichiara la sua qualità, che cosa l'ha disturbata e di quanto può sbagliare. Le riprese scarse non entrano nei confronti.
- **In seduta** si parte dal menu «⋯» dell'esercizio, con carico e seduta già collegati; nella pagina dell'esercizio c'è l'andamento a parità di carico. I numeri vanno nel backup, i filmati restano sul telefono.
- L'app non ricava un massimale dalla velocità, non giudica l'esecuzione e non cambia la scheda.

## 0.73.0

- **La tua settimana**: la domenica a cose fatte, o il lunedì, una riga in Oggi apre una pagina breve: che cosa hai fatto, che cosa è cambiato, l'unica proposta per la settimana dopo. Si apre anche dalla settimana nel Calendario e si spegne nelle Impostazioni.
- **Filmati della tecnica**: dalla pagina di un esercizio, o dal menu «⋯» in seduta, ti riprendi e metti due riprese una accanto all'altra, anche rallentate. Restano solo sul telefono; l'app non le analizza.
- **Video**: 27 esercizi in più hanno un video verificato (ora 50), a partire da quelli che la creazione guidata usa più spesso.
- **Sforzo in Apple Salute** (facoltativo, da iOS 18): insieme all'allenamento va lo sforzo che hai scritto tu.
- **Più leggera in seduta**: a ogni «Fatta» non si ricalcola più tutta la pagina Oggi per i widget.
- Codice dell'app nativa messo in righe leggibili, senza cambiarne il funzionamento. Nessun cambio al formato dei dati.

## 0.72.0

- **Progressi**: in cima l'esercizio che conta di più, con una frase e un grafico. **Calendario**: si apre sulla settimana. **Recupero**: due misure per volta, ognuna con la sua scala.
- **Grafici** letti anche da VoiceOver, con la scala vicina ai dati.
- **Meno passaggi**: la bozza guidata si salva senza passare dall'editor; una scheda scritta altrove si importa incollando il testo; al ritorno da Claude la risposta copiata si legge con un tocco.
- **Garmin su un telefono nuovo**: si collega con un codice QR, creato sul telefono e protetto da Face ID.

## 0.71.0

- **Sono fermo**: malattia, viaggio o altro si dicono una volta; in quei giorni niente è previsto e niente risulta saltato.
- **Come stai**: se oggi stai peggio del tuo solito, Oggi chiede se togliere una serie agli esercizi secondari.
- **Un'altra palestra**: indichi gli attrezzi e cambiano, solo per quella seduta, gli esercizi che lì non si possono fare.
- **Richieste a parole** più ampie e avviso di fine recupero proposto al primo recupero.

## 0.70.0

- **Dati al sicuro**: copia automatica accesa, anche in una cartella tua (per esempio iCloud Drive); se l'archivio non si apre l'app offre di recuperarlo e non cancella nulla.
- **Test**: un valore strano si conferma prima di salvarlo. **Versione e build** scritte insieme in Profilo.

## 0.69.0

Revisione completa dell'app nativa: la stessa cosa sta sempre nello stesso posto, si legge prima e si fa con meno tocchi.

- **Barra in basso sempre intera**: non si riduce più a un pallino mentre scorri.
- **In seduta**: accanto a ogni serie c'è quella dell'ultima volta; l'avanzamento sta nel titolo, sempre in vista; i comandi della serie occupano meno spazio e fatica, copia, nota e disagio stanno dietro «⋯». Se segni la fatica in una serie, nella successiva la ritrovi già aperta. Gli esercizi da fare sono un elenco solo.
- **Cambiare esercizio prima di approvare**: nella creazione guidata, nell'editor e nella scheda proposta da Claude ogni esercizio si sostituisce prima di salvare, con «Annulla». I controlli si rifanno sulla scheda cambiata.
- **Oggi**: prima ciò che fai oggi, poi i suggerimenti; il giorno di riposo occupa poco.
- **Calendario**: la settimana è un elenco solo, con i giorni a sinistra.
- **Schede**: «Com'è andata», «Progressione» e «Cambia» in alto; il carico proposto accanto a ogni esercizio.
- **Progressi, Recupero, Test, Esercizi**: prima i dati, poi i comandi; il periodo in una riga leggera; i filtri degli esercizi in un pannello.
- **Corretto**: sostituendo un esercizio restavano le indicazioni di quello vecchio (come eseguirlo, come scegliere il carico).
- Nessun cambio al formato dei dati.

## 0.68.0

La scheda che segue l'anno: controllo completo di come cambia con il passare dei mesi, confrontata con gli studi raccolti.

- **Stagione**: quando inizia la stagione l'app propone «Scheda da stagione»: stessi esercizi e carichi, meno serie e meno salti. Quando finisce, le serie tornano. In pausa scende lo sforzo.
- **In stagione restare uguali va bene**: niente più rimedi contro gli stalli mentre stai mantenendo, salvo per i muscoli che vuoi far crescere.
- **La forza resta forza**: un esercizio pesante portato a ripetizioni più alte torna alla sua fascia dopo un blocco.
- **Niente avanti e indietro**: una serie appena aggiunta non viene tolta al blocco dopo.
- **Serie in più solo se c'è posto**: nel tempo della seduta e sotto 20 serie a settimana per muscolo; altrimenti si passa al rimedio seguente.
- **Non sei più all'inizio**: dopo un anno di sedute vere l'app propone dosi da chi ha esperienza e aggiorna il profilo.
- **Dopo una pausa**: circa metà delle serie la prima settimana, tre quarti la seconda (prima era solo una serie in meno).
- Ogni cambio si vede prima, si può spegnere e si annulla. Solo nell'app nativa. Nessun cambio al formato dei dati.

## 0.67.0

Chiedi a parole: scrivi che cosa vuoi e l'app apre la proposta giusta, che cambia solo quello.

- **«Che cosa vuoi cambiare?»** (in Oggi, in alto, e nella scheda): una frase tua o una richiesta già pronta. Muscoli, tempo, giorni, gare, esercizi da cambiare o togliere, stanchezza, obiettivi.
- **Una domanda sola, se serve**: «Ho 45 minuti» può valere oggi, questa settimana o sempre.
- **Prima vedi, poi decidi**: ogni proposta mostra che cosa cambia e si annulla. Il resto della scheda resta identico.
- **Giorni della scheda**: indichi quando puoi e l'app dispone le sedute lontano da partite e campo, spostandone il meno possibile.
- **Meno lavoro dove basta mantenere**: «meno petto» toglie serie dagli esercizi complementari, mai dai principali.
- **Troppo complesso?** La richiesta per Claude è già scritta con le tue parole.
- **Scheda più ordinata**: «Migliora» e «Nuovo blocco» stanno dentro «Che cosa vuoi cambiare?».
- Solo nell'app nativa. Nessun cambio al formato dei dati.

## 0.66.0

La memoria: l'app guarda che cosa è successo dopo i cambi e impara da ciò che accetti e rifiuti. Tutto si vede e si toglie.

- **Dopo i cambi** (in Progressione): per ogni modifica, che cosa è successo nelle settimane seguenti. «Dopo la modifica è salito di circa il 2%. Prima era fermo. Non è detto che dipenda dalla modifica». Con pochi dati lo dice.
- **Rimetti com'era**: se dopo un cambio un esercizio scende, la prima proposta è tornare indietro, mai con più lavoro.
- **Mai due volte lo stesso rimedio**: una serie in più già provata senza risultati lascia il posto al passo seguente.
- **Preferenze imparate** (Profilo → Impostazioni): lo stesso cambio rifiutato tre volte non torna; «Non mi piace» vale subito. Ogni preferenza si toglie con un tocco. Gli avvisi su cali, stanchezza, fastidi e gare restano.
- **Creazione guidata**: a parità di scopo vengono prima gli esercizi che con te sono già saliti in più periodi, e la bozza lo dice. Senza storico le schede nuove sono uguali a prima.
- **Confronta due schede** (in Progressi e in «Com'è andata»): ognuna con le sue sedute.
- **App nativa**: da questa versione è l'app principale; le schermate della PWA non ricevono più novità.
- Nessun cambio al formato dei dati: schede, sedute e backup restano come sono.

## 0.65.0

Il calendario guarda avanti: gare, campo e palestra visti insieme per tre settimane. L'app propone, tu decidi.

- **Le prossime settimane** (nel Calendario, solo se c'è una gara o una settimana già modificata): tre righe. Dove cambiare ha senso, un tocco mostra giorni, che cosa cambia, perché e quanto fidarsi, e si applica solo a quella settimana.
- **Torneo o gara principale**: al posto di «valuta se alleggerire», un piano pronto. «Oggi Seduta A, giovedì Seduta B, venerdì riposo. Circa metà delle serie, stessi carichi». In Oggi compare negli ultimi 7 giorni.
- **Aggiungi un torneo o una partita**: la sua pagina dice subito che cosa cambierebbe in palestra.
- **Partita o rientro**: si sposta al massimo la seduta che capita male, e solo se il giorno nuovo è davvero migliore.
- **Seduta saltata**: l'app dice per quali muscoli resta poco lavoro. Se ha senso propone uno o due scambi, sempre al posto di esercizi meno importanti. Mai serie in più. Se eri stanco, avevi un fastidio o hai giocato, non propone lavoro.
- **Sposta seduta**: tre giorni consigliati, con ciò che c'è intorno («il giorno dopo sei in campo»). Ogni altra data resta possibile.
- **Molte sedute saltate**: la proposta segue il motivo che hai scritto (impegni, stanchezza, fastidio).
- **Corretto**: «Annulla» dopo aver ritoccato una settimana già modificata riporta a quella, non alla scheda.
- Nessun cambio al formato dei dati: schede, sedute e backup restano come sono.

## 0.64.0

Obiettivi veri: dici che cosa vuoi far crescere e la scheda sposta le serie, spiegando che cosa cede.

- **Muscoli da far crescere o da mantenere** (facoltativo, nel profilo e nella creazione guidata): fino a tre ricevono più serie nello stesso tempo. La bozza dice quanto: «Quadricipiti da 9 a 12 serie a settimana. In cambio…». Senza una scelta le schede nuove sono uguali a prima.
- **Massa in stagione, se la vuoi**: i muscoli scelti possono ancora crescere, gli altri restano al mantenimento.
- **Obiettivi che si toccano**: gambe e campo, crescita e velocità, tempo che non basta. Un tocco e l'app dice come li ha tenuti insieme.
- **«Migliora questa scheda»** (nel dettaglio della scheda): stesse sedute e stessi giorni, al massimo tre cambi con motivo, dati usati, affidabilità e che cosa spostano. Ogni cambio è già stato provato e si può spegnere. Se la scheda va bene, lo dice.
- **Ogni modifica si annulla**: «Annulla» subito dopo, oppure Storia → «Torna a questa versione».
- La richiesta a Claude comprende i muscoli scelti.
- Nessun cambio al formato dei dati: schede, sedute e backup restano come sono.

## 0.63.0

L'app ti segue durante la seduta e impara i tuoi tempi. Tutto resta una proposta: nulla si applica da solo.

- **Dopo la prima serie**: se era molto più dura o molto più facile del previsto, l'app propone un passo in meno o in più per le serie rimaste. Vale solo per oggi: scheda e carico della prossima volta non cambiano. C'è «Annulla».
- **Durata sui tuoi tempi**: dopo 5 sedute i minuti previsti si correggono su quanto ci metti davvero, in tutte le schermate, nella creazione guidata e in «Ho poco tempo». La spiegazione dice di quanto.
- **Esercizi che restano sempre indietro**: saltati, sostituiti o mai finiti. L'app chiede se hanno ancora senso e prepara le risposte («Porta a 2 serie», «Fallo prima», «Toglilo», «Tienilo così»). Una domanda per volta.
- Si può **togliere un esercizio** dalla Progressione: nasce una versione nuova con il motivo, i dati restano.
- **Corretto**: le tenute proposte secondo la situazione (0.57.0) non comparivano mai con sedute vere, perché le sedute della scheda non venivano contate.
- Nessun cambio al formato dei dati.

## 0.62.0

Calcoli e giudizi più giusti, uguali in tutte le schermate. Schede, sedute e backup restano come sono: cambia solo come vengono letti.

- **Fermo, in calo o in crescita**: l'app guarda l'andamento delle ultime 8–12 settimane con il suo margine di errore, invece di contare quattro sedute uguali. Chi migliora lentamente non viene più detto fermo. Se non si capisce, lo dice.
- **Un calo non è uno stallo**: a chi peggiora non si propone mai una serie in più.
- **Stesso consiglio ovunque**: Oggi, Progressione, seduta e nuovo blocco usano la stessa decisione. Se molti esercizi sono fermi insieme c'è un avviso solo, in cima.
- **Carichi diversi tra le serie** (80, 90, 100): sale solo la più pesante. **Destra e sinistra con pesi diversi**: sale prima il lato più indietro, l'altro aspetta.
- **Massimale stimato con il margine**: «circa 107 kg (tra 99 e 114)». Record reale, stima e prestazione isolata sono separati; per la leg press niente stima. Nuovo grafico della forza rispetto al tuo peso.
- **Valori strani**: se scrivi 1000 al posto di 100 l'app te lo chiede subito. Finché non lo confermi non entra in record e proposte.
- **Manubri**: dove se ne usano due il volume li conta tutti e due. Per affondi, bulgaro e simili puoi dire «Uso due manubri» dal menu dell'esercizio; le sedute passate non cambiano.
- **Un solo conteggio delle serie per muscolo** nella scheda, nei progressi, nel resoconto e nella richiesta a Claude.
- **«Com'è andata»** confronta la media delle prime tre e delle ultime tre sedute: una giornata storta non ribalta il risultato.
- Soglie provate su atleti inventati (`docs/PROGRAMMAZIONE.md`, «Andamento»): sono scelte dell'app, non regole scientifiche. Nessun cambio al formato dei dati.

## 0.61.0

Schede nuove più vicine a ciò che dice la ricerca. Le schede già salvate e lo storico **non cambiano**: vale per quelle create da ora con la guida.

- **Con poco tempo** si tagliano prima core, spalla e braccia: da 30 minuti in su resta sempre almeno una spinta e una tirata, e i salti di chi gioca sono tra gli ultimi a ridursi.
- **Salti**: si parte più spesso da almeno 40 contatti a settimana (prima quasi 6 schede di campo su 10 erano sotto, ora 2 su 10) e sempre da salti facili o intermedi, anche con anni di palestra. I più difficili restano se li fai già.
- **Prevenzione secondo la stagione**: adduttori, ischiocrurali ed equilibrio o atterraggi due volte a settimana prima della stagione, una durante. Se non ci stanno, la scheda propone di farli nel riscaldamento in campo.
- **Ultimate e muscoli insieme**: prima petto, dorsali e gambe, poi le braccia. Niente più due curl mentre il petto resta indietro.
- **Forza**: poche serie pesanti e lo stesso esercizio in due sedute, una pesante e una moderata; la panca con il bilanciere diventa un lavoro principale.
- **Chi inizia**: meno esercizi, ripetuti nella settimana, 2 serie nei lavori di contorno, lat machine al posto della sbarra.
- **Età** (se è nel profilo): dai 60 anni equilibrio in due sedute e gambe con salita veloce; sotto i 18 ripetizioni medie e un adulto che segue.
- **La scheda dice ciò che non contiene**: sprint in campo, attività aerobica per la salute.
- Fonti nuove in `docs/kit/09_revisione_motore_fonti.md` (MB62–MB69), risultati prima e dopo in `docs/CONFRONTO_SCHEDE.md`. Quasi tutte le prove vengono da altri sport; ordine dei tagli e soglie sono scelte dell'app. Nessun cambio ai dati salvati.

## 0.60.0

Nuovo aspetto per tutta l'app, sulla linea di Fitness, Salute e Timer di iPhone. Nessun dato e nessuna funzione cambia.

- **Colori vivi e un tono per ogni schermata**: una luce tenue in alto, lime per la palestra, viola per i test, rosa per il recupero, arancio per i tornei. Durata, sforzo e volume hanno sempre lo stesso colore. Tema chiaro ridisegnato allo stesso modo.
- **Esercizi con la figura del muscolo che lavora**: in Oggi, schede, editor, catalogo e progressi ogni esercizio si riconosce a colpo d'occhio; la seduta di oggi mostra il corpo con i muscoli del giorno.
- **Calendario ad anelli**, come in Fitness: anello pieno se la giornata è fatta, a metà se è parziale, tratteggiato se è prevista.
- **Recupero ad anello**, come il Timer di iPhone, sia grande sia nella barra in basso.
- **Fine seduta** con i numeri in grande e la figura dei muscoli allenati.
- **Icone piene**, forme più tonde, pulsanti a capsula, interruttori e scelte come in iOS 26; nel Profilo le icone quadrate colorate delle Impostazioni.
- **Schermata di blocco e Dynamic Island** (app per iPhone): anello che si svuota durante il recupero e si riempie con le serie fatte, tempo grande, una tacca per ogni serie della seduta. La barra delle schede di iOS usa il colore dell'app.

## 0.59.0

Ogni pannello in una schermata, la stessa cosa sempre nello stesso modo, l'ordine degli esercizi lo decidi tu.

- **Seduta prevista**: toccandola, da Oggi o dal Calendario, si apre un pannello solo con tutti gli esercizi, i carichi e la durata; da lì la inizi, la sposti o la salti. Prima erano un menu, un foglio e una schermata diversi.
- **In seduta** si resta sull'esercizio che stai facendo: se ne scegli uno più avanti, dopo «Fatta» non ti riporta indietro finché non lo hai finito. Il riscaldamento ha un comando solo: scegli tra la rampa e una serie con il carico che vuoi.
- **Fine seduta**: per prima cosa quanto è stata dura, poi durata ed esito, senza scorrere.
- **Editor della scheda**: gli esercizi si spostano trascinandoli; serie, ripetizioni e recupero si cambiano con «−» e «+». Se spostando un esercizio si scioglie un superset, l'app lo dice e puoi annullare.
- **Come stai oggi?** sta in una schermata; i numeri dell'orologio sono sotto le domande, per non guidare le risposte.
- **Calendario**: passando da Mese a Settimana resta il giorno che avevi scelto; nel giorno c'è la striscia della settimana per saltare a un altro. «Questa settimana è diversa» sta nella vista Settimana e nel pannello della seduta.
- **Attività**: tutti i tipi in vista, durata e partite con «−» e «+», la stessa scala per lo sforzo in tutta l'app.
- **Schede**: toccando una seduta si apre proprio quella. **Esercizi**: «Archivia» è nel menu «⋯» e non più in rosso in fondo alla pagina. In Progressi → Esercizi è scritto su quali sedute è calcolata la variazione.
- **Crea con la guida**: introduzione e avviso si leggono una volta, non a ogni passo.
- **Testi più leggibili**: niente etichette in maiuscoletto; su schermi piccoli i titoli dei pannelli vanno a capo invece di toccare i pulsanti, i sette giorni ci stanno tutti e le scelte lunghe non sono tagliate.
- Calcoli, dati salvati e formato del backup non cambiano; nessuna funzione è stata tolta. Il trascinamento **non è ancora stato provato su un iPhone vero.**

## 0.58.0

Schermate più semplici, e la seduta sempre sulla schermata di blocco.

- **Schermata di blocco** (app per iPhone): dall'inizio alla fine della seduta vedi l'esercizio, la serie con peso e ripetizioni, quante serie hai fatto e da quanto ti alleni. Durante il recupero c'è il conto alla rovescia; quando finisce passa da solo a «Tocca a te». C'è anche nella Dynamic Island e si spegne in Impostazioni → «Schermata di blocco». iOS la toglie da solo dopo circa 8 ore. **Non ancora provata su un iPhone vero.**
- **Oggi e Calendario**: prima la seduta, poi ciò che riguarda oggi, poi la settimana in una card sola. Da un giorno si passa al precedente e al successivo con le frecce, e sotto ci sono sensazioni e orologio di quel giorno.
- **Seduta**: la barra dice in quale seduta sei, quanto tempo è passato e quante serie hai fatto; una seduta chiusa si legge come un riepilogo, una riga per esercizio, e si apre solo ciò che vuoi correggere.
- **Schede ed esercizi**: «Come si esegue», errori e quando fermarsi stanno in una card sola; le alternative si aprono con un tocco; «Come proporlo» si chiama «Dose di partenza».
- **Progressi**: prima gli allenamenti e il carico, poi recupero, tendenze e record; muscoli, volume e confronti si aprono solo se servono. In Recupero ogni misura dell'orologio è una riga con il suo grafico dentro. I test stanno in un elenco solo.
- **Profilo**: Impostazioni è lunga circa la metà, una riga per scelta come nelle Impostazioni di iPhone. Backup dice per prima cosa quando hai fatto l'ultima esportazione. Garmin e Promemoria hanno meno testo e un solo pulsante principale.
- **In tutta l'app**: numeri, righe che si aprono, spiegazioni («ⓘ») e chiusura dei pannelli (✕) sono uguali dappertutto; i numeri hanno la virgola e il punto delle migliaia.
- **Aggiornamenti più sicuri** (app web): dopo «Aggiorna» la pagina poteva usare ancora alcuni file della versione precedente e, in certi casi, restare vuota finché non si chiudeva l'app. Ora ogni file ha un indirizzo legato al suo contenuto e non può succedere.
- Nessun dato cambia e nessuna funzione è stata tolta.

## 0.57.0

Salti e tenute, secondo la situazione.

- **Salti**: le schede nuove partono intorno a 40–60 salti a settimana e lo dicono. Se li fai bene, l'app propone una ripetizione in più, un salto per volta. Segnala quando sono troppi o crescono troppo in fretta.
- **Gare**: in una settimana con partita o torneo i salti si dimezzano (in «Questa settimana è diversa», o solo per oggi da «Rivedi seduta»). Anche i soli salti vicino alla partita si segnalano, con un giorno in più per chi è alle prime armi.
- **Tenute nuove**: spinte contro i fermi (squat, panca, stacco), contrazioni senza carico per braccia e addome, polpacci a contrazioni di 3 secondi con il conto che dice quando spingere.
- **Proposte, mai obblighi**: polpacci per chi salta, contrazioni senza carico se non hai attrezzi, spinte brevi prima di una gara, spinta contro un fermo se ti blocchi sempre nello stesso punto. Ognuna dice quanto è sostenuta dagli studi.
- Fonti in `docs/kit/08` (MB56–MB61). Nessuna di queste novità è stata provata su un iPhone vero.

## 0.56.0

Cambiare poco, e sapendo perché.

- **Cambia esercizio**: prima tocchi il motivo (attrezzo occupato, non mi piace, fastidio, non progredisco), poi scegli tra poche alternative con una riga che dice che cosa resta uguale e che cosa cambia. Tutto il catalogo resta a un tocco.
- **Nuovo blocco**: la stessa scheda riparte. Resta ciò che progredisce; i pochi cambi proposti hanno un perché e si accendono o si spengono uno per uno.
- **Altre modifiche** in Progressione: fascia di ripetizioni, recupero, posto nella seduta, spostamento in un'altra seduta, sempre con un motivo nel registro.
- **Tenute isometriche per scopo**: massa, forza con meno fatica, polpaccio e tendine, core. I progressi si confrontano solo nella stessa posizione.
- **Una proposta per volta in Oggi** se un esercizio è fermo; se la chiudi, per due settimane non ne arrivano altre.

## 0.55.0

**Questa settimana è diversa.**

- Dal «+», dal menu di una seduta o da un suggerimento: tocchi i giorni in cui riesci ad allenarti e il tempo che hai, leggi che cosa cambia e applichi.
- Con meno sedute restano prima i lavori pesanti principali, poi la prevenzione se giochi, poi il resto. Le serie perse non si accumulano e non si recuperano.
- Tiene conto di partite, tornei, allenamenti di campo e rientro dopo una pausa. «Più leggera» fa circa metà delle serie con gli stessi carichi.
- La scheda non cambia: la modifica vale solo per quella settimana, resta nella storia e nel backup, e si annulla con un tocco.

## 0.54.0

I carichi si correggono prima e uno stallo si spiega.

- **Carico di partenza sbagliato**: dopo una seduta molto facile l'app propone di salire subito, al massimo del 10%; se era molto pesante propone di scendere, al massimo del 15%. Come sempre decidi tu, con un tocco.
- **Giornata storta**: se la volta prima lo stesso carico andava bene, una seduta sola andata male non cambia niente.
- **Rientro**: dopo tre settimane senza un esercizio l'app propone di ripartire più leggeri e di tornare in fretta al carico di prima. Una pausa non viene più scambiata per uno stallo.
- **Perché sei fermo**: poca continuità, sforzo basso, troppa fatica o stimolo esaurito. Una proposta per volta, con quanto l'app ne è sicura. La variante arriva per ultima, dopo una serie in più e un'altra fascia di ripetizioni.
- **Carichi leggeri**: se il peso successivo è un salto grande, prima si fanno due ripetizioni in più.
- In «Progressione» puoi applicare la proposta contro lo stallo con il motivo già scritto.

## 0.53.0

La creazione guidata sceglie gli esercizi per funzione, non per nome.

- **Spinte e tirate hanno una direzione**: orizzontale, inclinata, sopra la testa. Prima una scheda per la massa poteva avere due spinte sopra la testa e nessuna panca.
- **Il nome non conta più**: a parità di tutto l'app segue un ordine scritto a mano e dice quando due esercizi si equivalgono.
- **Più modi di dividere la settimana**: l'app ne confronta alcuni, ne propone uno con tre righe di spiegazione e mostra fino a due alternative, da usare con un tocco.
- **Esercizi in cui vuoi migliorare** (fino a 2, facoltativo): vanno per primi e in due sedute.
- **Cinque o sei sedute** a settimana, solo senza uno sport di campo, con almeno un anno di esperienza e se di solito ne fai già quattro.
- **Si parte da quello che fai già**: con almeno tre settimane registrate il volume della scheda nuova non salta di colpo.
- **Nuovi controlli**: muscoli dell'obiettivo con poche serie, tempo che non basta, esercizi quasi uguali o stesso muscolo in giorni di fila, troppi aumenti insieme.

Le schede che hai già non cambiano: le regole nuove valgono solo per quelle che crei da ora.

## 0.52.0

La scheda può finire da sola.

- **Data di chiusura**: nel dettaglio della scheda attuale, «Durata» fa scegliere tra settimane (4, 6 o 8), una data o nessuna. Con le settimane l'app calcola da sola l'ultimo giorno e te lo mostra prima di salvare.
- **Alla chiusura** la scheda non è più quella attuale e le sue sedute spariscono da Oggi e dal calendario dal giorno dopo. Sedute svolte, versioni e dati restano com'erano; la scheda non viene archiviata.
- **In Oggi** la data si ricorda negli ultimi 7 giorni e, a scheda chiusa, puoi preparare la prossima, vedere com'è andata o riprenderla. L'ultimo giorno compare anche in «In arrivo» nel Calendario.
- **«Così anche per le prossime schede»** (spento di default): ogni scheda che diventa attuale riceve da sola durata e data di chiusura.
- Un tocco sulla pillola del recupero, dato proprio mentre il tempo si aggiornava, poteva andare perso: ora arriva sempre.
- Le schede con un blocco già impostato non cambiano: non si chiudono finché non lo chiedi. Corretta la data di fine del blocco, che indicava il giorno dopo.

## 0.51.0

Due funzioni per l'app da TestFlight. Nella PWA non cambia nulla.

- **Recupero a schermo bloccato** (iOS 16.2 o più recente): il tempo che manca e la prossima serie compaiono nella schermata di blocco e nella Dynamic Island. Si spegne in Profilo → Impostazioni. Solo il tempo e la serie, senza pulsanti.
- **Apple Salute** (spento di default, tre interruttori): a seduta chiusa scrive l'allenamento di forza con inizio e fine, senza calorie e senza raddoppiare quello dell'orologio; in Oggi propone il peso corporeo e le corse o gli allenamenti di frisbee registrati da altre app, che aggiungi con un tocco.
- Cambia una regola del progetto: Apple Salute era escluso.

Correzioni al riquadro fisso di «Fatta» (dalla 0.47):
- con il testo grande o su schermi stretti si allargava oltre lo schermo: ora carico e ripetizioni vanno uno sotto l'altro quando non ci stanno;
- la scritta «kg per manubrio» non viene più tagliata;
- «Prima volta: scegli un carico…» sparisce anche quando il peso si scrive a mano.

Codice nuovo, mai provato su un iPhone vero: finora è verificato solo con prove automatiche e, per la parte Swift, con la build.

## 0.50.0

Più facile trovare e leggere.

- **Catalogo per movimento**: la scheda «Esercizi» si apre su un indice (squat, affondi, anca, spinta, tirata, spalle, braccia, core, salti…) con il numero di esercizi e qualche esempio; l'elenco completo è a un tocco. Ricerca e filtri valgono come prima.
- **Un colore per lo stesso significato**: ciò che si fa fuori dalla palestra è azzurro anche in Progressi, come l'Ultimate nel Calendario.
- **Grafico del volume**: il nome della media sta sopra il grafico, non più sulla prima barra, e dice di che media si tratta (al giorno, a settimana, al mese).
- **Progressi → Esercizi**: la linea dell'andamento è sotto il nome, a tutta larghezza.
- **Recupero**: «Come stai oggi?» è un pulsante secondario.
- **Primo avvio**: l'app chiede subito tutti i file che le servono invece di scoprirli un po' alla volta. In una prova con rete lenta simulata circa un decimo in meno; dopo il primo avvio non cambia nulla.

Non ancora provato su un iPhone vero.

## 0.49.0

La scheda si adatta a come ti alleni.

- **Serie diverse nello stesso esercizio**: le ultime serie possono essere più leggere (per esempio 1 × 3 pesante e poi 3 × 5 al 90%) e l'ultima può essere «libera». In seduta il carico delle leggere segue da solo quello della pesante, e la progressione guarda solo la pesante. Le schede di prima restano identiche. Le piramidi crescenti non sono coperte.
- **«Ho poco tempo»** (menu «⋯» della seduta): dici i minuti che hai e l'app propone che cosa lasciare, prima con superset tra esercizi compatibili, poi con meno serie complementari. Principali, potenza e prevenzione restano; le serie lasciate risultano «non svolte», non vengono cancellate, e c'è «Annulla».
- **Creazione guidata**: con tre sedute le gambe si allenano due volte (ginocchio e anca) e l'hip thrust non è la prima scelta per la forza dell'anca; in campo si preferisce il Nordic curl. Un nuovo suggerimento nel controllo della scheda segnala le gambe allenate meno di due volte.

Non ancora provato su un iPhone vero.

## 0.48.0

Meno cose da inserire e da cercare.

- **Allenamenti di campo nel calendario** (facoltativo, Impostazioni): nei giorni di campo del profilo compaiono come «previsti»; un tocco e li confermi (minuti dell'ultima volta già scritti, fatica facoltativa), li segni saltati o metti una pausa. Sono solo previsti: contano nel carico quando li confermi.
- **Schede**: le sedute della scheda attuale si vedono subito, la prossima in evidenza con «Inizia».
- **Oggi**: per i due esercizi principali c'è l'obiettivo di oggi (carico e ripetizioni), e un solo suggerimento subito sotto la seduta.
- **Ripristino di un backup**: prima di sostituire, i dati attuali vengono messi da parte per 7 giorni, con «Annulla il ripristino».
- **Editor della scheda**: le sedute si chiudono in una riga; «Duplica la seduta» e «Duplica scheda».

Correzioni:
- con i comandi fissi, un secondo «Fatta» dopo + / − / «Copia» ora vale (la protezione dal doppio tocco non si azzerava);
- il riquadro fisso arriva al fondo anche dove la pagina è più corta dello schermo (iPhone installato);
- se la chiusura della seduta non si salva, la schermata resta «in corso» con le modifiche e l'allarme, invece di rileggere la versione vecchia e perderle.

Non ancora provato su un iPhone vero.

## 0.47.0

Recupero e «Fatta» sempre nello stesso punto.

- **Comandi fissi in basso**: carico, ripetizioni e «Fatta» stanno sempre nello stesso posto. Erano un'impostazione di prova, ora sono accesi; si spengono in Profilo → Impostazioni.
- **Vista grande del recupero**: un tocco sul tempo apre cifre grandi, la serie che viene con i dischi, la fatica dell'ultima serie e −15 / +15 / «Salta».
- **Tre vibrazioni diverse**: serie fatta, recupero finito, record di carico (con un avviso a parole).
- La notifica di fine recupero (app nativa) dice la serie che viene: «Poi: Back squat · 5 rip · 72,5 kg».
- La riga della serie in corso non usa più il lime.
- «Prima volta: scegli un carico…» sparisce appena il carico c'è.

Non ancora provato su un iPhone vero.

## 0.46.0

Guida in seduta e numeri coerenti.

**Obiettivo di oggi**
- Sopra i campi della serie una riga sola: «5 rip · 72,5 kg» da toccare. Copre l'aumento o la riduzione di carico, la **ripetizione in più** allo stesso carico (doppia progressione, scelta dell'app), la conferma in cima alla fascia, la ripetizione dopo un disagio o vicino a una gara, la prima volta. Non tocca mai i valori scritti da te.
- Nella testa dell'esercizio resta solo ciò che chiede una scelta (per esempio «Lo hai saltato spesso»).

**Fatica e durata**
- Finito un esercizio che sale di carico, nel recupero si chiede la fatica dell'ultima serie (un tocco, facoltativo).
- Se la seduta è rimasta aperta, alla chiusura si propone la durata fino all'ultima serie fatta, correggibile.

**Numeri**
- Un solo ordine in tutta l'app, serie × ripetizioni · carico («3 × 8 · 20 kg», «8 rip · 20 kg»), con la virgola nei campi.
- Il «+» del carico usa il passo dell'attrezzo (2 kg con manubri e kettlebell), lo stesso delle proposte.
- Negli esercizi con un manubrio per mano il campo dice «kg per manubrio».
- Nelle serie a tempo il pulsante principale è «Avvia».

**Sotto il cofano**
- Foglio dell'esito e riepilogo di fine seduta in un file a parte (`ui/sedutaFine.js`), obiettivo in `ui/sedutaObiettivo.js`.

## 0.45.0

Affidabilità dei dati e della progressione, campionato, fine seduta.

**Dati al sicuro**
- Se iOS chiude l'archivio mentre l'app è aperta, l'app **lo riapre e ripete la scrittura**: prima ogni «riprova» falliva fino al riavvio.
- Una scrittura è riuscita solo quando la transazione è confermata; una lettura o scrittura che non risponde scade invece di restare appesa.
- Se non si riesce a salvare la seduta, compare un avviso fisso con «Riprova» e «Ricarica l'app», e una copia di emergenza resta sul telefono: alla riapertura la seduta si recupera (solo se più recente di quella salvata).

**Progressione**
- Niente più **falsi stalli**: «Varia» compare solo dopo 4 sedute di un lavoro di forza allo stesso carico, senza più ripetizioni per serie né meno fatica. Chi aumenta di carico riparte dal basso senza essere segnalato; prevenzione, core, equilibrio, salti e tenute non vanno mai in stallo.
- **Senza RPE** l'app chiede «quante ripetizioni avevi ancora?» e, se bastano, propone l'aumento da toccare.

**Campionato**
- I 14 giorni di avvicinamento e il rientro valgono per i tornei e le partite «Principale». Una partita normale ferma gli aumenti solo nei 2 giorni prima (scelta dell'app): prima, con una partita a settimana, non si saliva mai.

**Fine seduta**
- Dopo l'ultima serie «Annulla» sta sotto «Termina la seduta», che resta visibile e non coperto da un avviso.
- Dopo «Salva» si torna in cima al riepilogo; «Rispetto all'ultima volta» mostra solo ciò che è cambiato.

**Garmin**
- Il codice del Worker (`garmin-worker/`) sta nello stesso ramo dell'app.

## 0.44.0

Revisione dei grafici: forma scelta in base a ciò che i dati devono dire, scale su numeri tondi, nessun numero ripetuto.

**Grafici**
- **Barre** con l'estremità dei dati arrotondata e la base squadrata, larghe al massimo 24 px, con 2 px tra i pezzi impilati; scala su numeri tondi vicini al massimo (55 → 0, 25, 50, 75: prima saliva a 100 e metà del grafico restava vuota).
- **Media** come riga tratteggiata **con il suo nome e il suo numero** («media 47,8»), anche nella tabella. Nel resoconto della scheda è la stessa media scritta sopra il grafico (prima i due numeri erano diversi).
- **Linee** da 2 px con un'area più tenue; tacche su numeri tondi (mai «48/53» per un arrotondamento); un punto per misura finché sono al massimo 16, oltre solo l'ultimo. La riga della tua media nei grafici dell'orologio ha il suo nome («tua media 52»).
- **Allenamenti per giorno** (Progressi, settimana e 30 giorni): una striscia di pallini, uno per attività (palestra, fuori palestra) e un cerchio vuoto per ogni seduta prevista non svolta, al posto di barre alte uno o due. Per 6 mesi e un anno restano le barre per settimana.
- **Barre orizzontali** per confrontare parti con nome (serie per gruppo muscolare nel resoconto e nell'Analisi della scheda): nome, numero e una barra sottile di un solo colore, in ordine. In «Settimana scorsa» la traccia grigia è il previsto e la barra piena lo svolto, con «41 su 63 serie» in grande.
- **«Tutto insieme»** (Recupero): le linee dell'orologio hanno il colore dei grafici dell'orologio, non quello della palestra; con più di 16 giorni si vedono solo i punti isolati e l'ultimo.
- **Richiamo dei grafici a linee** dell'esercizio e dei test: la variazione dalla prima misura («+20 kg, da 40 a 60 kg»), perché l'ultimo valore è già scritto sopra nella stessa schermata.

**Schermate**
- **Recupero**: «Giorno per giorno» con due righe con il loro nome (Sensazioni, Orologio), i primi 7 giorni e «Tutti i giorni (n)»; note più brevi (le spiegazioni lunghe dietro «ⓘ»); i valori dell'orologio in Progressi su una riga.
- **Resoconto della scheda**: nel Recupero le medie dell'orologio a destra e una sola nota per ciò che vale per tutte (prima «senza abbastanza giorni prima per un confronto» su ogni riga); negli esercizi niente «(0%)» quando il valore non è cambiato.
- **Test → Forza stimata**: l'affidabilità uguale per tutti si scrive una volta sotto l'elenco; i primi 4 esercizi e «Tutti (n)».
- Un avviso informativo con la sua «ⓘ» non ripete l'icona «info» a sinistra (due «i» nella stessa riga, per esempio in «Settimana più carica del solito»).

## 0.43.0

Revisione dopo la 0.42.0: creazione guidata, seduta e pagine dei dati.

**Creazione guidata**
- Per stare nei minuti la prevenzione scende fino alle serie proposte **senza la serie in più della priorità**. Prima il Nordic restava a 4 serie in due sedute mentre squat e salti scendevano a 2; ora, nella scheda di prova, lo squat resta a 4 serie e il Nordic torna a 3 × 4–8, come nel documento di partenza.
- Nel «Perché così» i nomi delle sedute sono quelli finali: le sedute si rinominano dopo il riordino per giorno, e le spiegazioni scritte prima citavano esercizi nella seduta sbagliata (anche le coppie dei superset).
- I tagli per il tempo sono sommati per esercizio («con 2 serie in meno») invece di ripetere la stessa riga.
- Nel riepilogo delle risposte i giorni hanno tre lettere («campo mar, gio»): con una lettera sola «M» voleva dire sia martedì sia mercoledì.

**Seduta**
- Nei lavori la cui prescrizione non prevede un RPE (salti, equilibrio, mobilità) la scala della fatica sta dietro un tocco («Fatica (RPE)»), come con i comandi in basso; si apre da sola se la serie ne ha già una.
- «Altro» e «Fatica» aperti sono `--label` 600, non più lime.

**Dati e grafici**
- Le linee dei grafici (andamento di un esercizio, «Tutto insieme») usano il colore della palestra `--g-palestra`, non il lime.
- «Carico massimo» di un esercizio: un riquadro solo occupa tutta la riga e dice «Sollevato in seduta» invece di «Misurato», che si confondeva con il massimale testato.

**Chiedi a Claude**
- L'obiettivo scritto a parole non è più un «dato importante mancante» quando l'obiettivo principale è già scelto.

## 0.42.0

Revisione di interfaccia, catalogo e mappa dei muscoli.

**Mappa dei muscoli**
- Sagoma ridisegnata: testa, collo, busto e gambe in un'unica forma morbida, braccia staccate dal busto, muscoli divisi nei loro capi (tre capi del quadricipite, retto dell'addome a riquadri e obliqui, deltoide posteriore e cuffia, gluteo medio e grande, gemelli e soleo). I muscoli non coinvolti hanno un tono proprio (`--mm-riposo`), così la sagoma si legge anche quando non c'è nulla di colorato.
- **Muscoli allenati** in Progressi → Riepilogo: la stessa mappa con le serie di lavoro svolte nel periodo scelto, per muscolo (riscaldamento e sedute non svolte esclusi, unilaterali per lato). Sostituisce l'elenco «Serie per gruppo muscolare», che diceva le stesse cose in modo meno preciso. Solo descrizione: nessun punteggio di recupero o prontezza.

**Catalogo**
- «Quando fermarsi» scritto per ogni esercizio (`core/quandoFermarsi.js`): segnali di tecnica concreti al posto della frase generica uguale per tutti. Nei salti: smettere quando calano altezza o qualità dell'atterraggio.
- Termini inglesi tradotti («upper body», «hip hinge») e nota di «Come proporlo» in una riga.

**Interfaccia**
- Seduta: con «Avvia» accanto, «Copia» è solo un'icona e «Fatta» non si accorcia più; «Valori diversi per Dx e Sx» ha un'icona e non sembra un titolo; l'avviso dopo «Fatta» si appoggia sopra il timer di recupero anche con il testo grande.
- Calendario: le righe di «In arrivo» non ripetono il nome della scheda attuale; tolto il link «Elenco» che ripeteva la scheda in alto.
- Schede: «Inizia» al posto di «Inizia la seduta» (non va più a capo).
- Progressi → Esercizi: data breve, misura della percentuale nella riga sotto, niente percentuale né linea quando l'andamento è piatto.
- I tuoi dati dell'esercizio: nell'elenco delle sedute le serie uguali si raggruppano («60 kg × 6 (×2)»).
- Pagina dell'esercizio: «Modifica i link» / «Fine» al posto di «Gestisci i link».

**Revisione estetica** (analisi di tutte le schermate secondo le linee guida Apple; nessun cambio di logica né informazione tolta)
- Lime solo per pulsante principale, avanzamento e giorno di oggi: «Termina», avatar del Profilo, bordo del pannello della serie, linee piccole dei grafici e icona degli stati vuoti diventano neutri.
- Grafici: colori delle barre leggibili anche nel tema chiaro (`--g-palestra`, `--g-fuori`, contrasto ≥ 3:1 verificato), etichette dell'asse che non si accavallano, «Dati in tabella» discreto, linee piccole solo con almeno 3 misure.
- Periodi in una capsula unica che non va a capo; sezioni che si aprono con titolo, sottotitolo e freccia; «Tutte (n)» come ultima riga degli elenchi.
- Progressi: «Sto diventando un atleta migliore?» è una riga in cima al Riepilogo; avviso della settimana più carica su una riga con «ⓘ»; Esercizi con «Ordina: Recenti ⌄»; Test con il valore a destra e la variazione come freccia colorata, senza doppioni («Altri test» solo per i test tuoi fuori dall'analisi), senza la sezione «Costanza in palestra» e con «Giornata dei test» come riga.
- Recupero: scala da 1 a 5 detta una volta; «Come stai oggi?» è una riga con «Non oggi»; introduzione in una riga con «ⓘ».
- «Com'è andata»: totali in grande, costanza nella stessa riga delle sedute, periodi brevi («Tutto», «8 settimane», «4 settimane»).
- Seduta: esercizi chiusi in un elenco solo; «Annulla» nel timer appena partito; gettone della gara più leggero; «⋯» discreto.
- Schede: niente «Apri» né riga «Nuova scheda…» (si tocca la scheda; il «+» in alto crea); stato e blocco come righe; «Inizia» di testo con ▶; superset come A1/A2 con una parentesi; stato vuoto con i quattro modi in un elenco.
- Editor: giorni non scelti solo come contorno; obiettivo che va a capo. Creazione guidata con titolo grande, una frase iniziale e solo la freccia sulle risposte.
- Chiedi a Claude: «Cosa viene copiato» senza il numero di caratteri (resta nel dettaglio), spazi uguali tra avviso, righe e pulsante, campo della risposta in caratteri normali finché è vuoto.
- Esercizi: nel catalogo solo le stelle piene e, sotto l'intestazione del gruppo, solo il movimento; pagina dell'esercizio con una riga delle caratteristiche (resto dietro «ⓘ»), mappa più piccola in alto, «Modifica i link» come riga.
- Calendario (Elenco) senza i kg nelle righe e senza l'etichetta sopra la ricerca; Oggi vuota con le altre strade in un elenco; Profilo con avatar e riquadri neutri e «Dettagli tecnici» come riga; Impostazioni con le spiegazioni lunghe dietro «ⓘ»; Dati atleta con lo storico in righe corte che si aprono.

## 0.41.0

**Mappa dei muscoli** (proposta della revisione del prodotto, `docs/REVISIONE_PRODOTTO.md`, 4.5).
- Pagina e pannello dell'esercizio: una sagoma vista davanti e dietro, disegnata in SVG senza immagini esterne, con i muscoli allenati direttamente (pieni) e indirettamente (tenui e tratteggiati: si distinguono anche senza colori). Sotto, gli stessi muscoli scritti a parole e il testo del catalogo («In dettaglio»).
- Salti, frenate, sprint, equilibrio e lanci, che non hanno volume per muscolo, hanno una mappa **indicativa** (scelta applicata, detta sotto la mappa) che non entra mai in volume, controlli o creazione delle schede. Mobilità e condizionamento restano senza mappa.
- Analisi della scheda: «Muscoli della settimana tipo», le serie frazionarie per muscolo (diretti 1, indiretti metà) in tre gradini di colore rispetto al muscolo con più serie, con i numeri in tabella e i muscoli senza serie. È un modo di leggere il volume, non un giudizio.
- Nuovi token `--c-muscolo` e `--mm-corpo` (contrasto ≥ 3:1 verificato nei due temi), parametro `mappa.livelli`.

## 0.40.0

Revisione del prodotto (documento `docs/REVISIONE_PRODOTTO.md`), in una sola versione.

**Metodo**
- Niente massimale stimato per i lavori balistici (swing, lanci, salti, potenza): la formula del massimale non vale per loro. Lo storico, i record, i carichi proposti, il Test, il resoconto, il confronto tra periodi e la richiesta a Claude usano per loro solo ciò che è misurato (`core/stimabile.js`). Il suggerimento «andamento stabile» riguarda solo la forza principale e complementare.

**Seduta**
- Serie a tempo con conto alla rovescia (preparazione, tenuta, cambio lato per i lavori unilaterali); il tempo si calcola dagli orari, quindi regge lo schermo bloccato. Alla fine scrive la durata e segna «Fatta»; «Ferma» scrive il tempo davvero tenuto.
- Dischi da mettere sul bilanciere sotto il carico (bilanciere e dischi si scelgono in Impostazioni; solo un aiuto visivo, con il resto non componibile dichiarato).
- «Rampa» di riscaldamento (40 · 60 · 80 % del carico di lavoro) per i lavori principali: si aggiunge, non trasforma mai una serie di lavoro e non conta come lavoro.
- «Attrezzo occupato?» come voce del menu dell'esercizio, nota personale per esercizio, superset con indicazione A1/A2 e bordo, «Ultima volta» leggibile per i lavori unilaterali («5 per lato»).
- La fase rispetto alle gare è un gettone nella barra («Gara tra 3 g»), non più un riquadro.
- A seduta chiusa: «Rispetto all'ultima volta», esercizio per esercizio, solo descrittivo.

**Oggi e Calendario**
- Giorno di riposo con «Anticipa» la seduta dei prossimi 3 giorni; la seduta mostra i gruppi muscolari invece dei primi tre esercizi; «Come stai oggi?» in una riga; tolta la percentuale di costanza; «In arrivo» con il giorno della settimana e senza badge superflui.

**Schede a blocchi**
- Durata del blocco in settimane («Settimana 3 di 6»), ultima settimana più leggera (proposta, mai imposta) e a fine blocco una card con «Com'è andata», nuova scheda guidata o richiesta a Claude. Tutto facoltativo, nessun cambio di formato dei dati.

**Progressi e Test**
- «Sto diventando un atleta migliore?» in Riepilogo ridotta a titolo e rimando; periodo scritto nella card della presenza; totali con il punto delle migliaia; Esercizi con ordinamento «Più migliorati» e percentuali che dicono che cosa misurano; confronto tra periodi con un messaggio chiaro se un periodo è vuoto.
- «Giornata dei test»: più prove di seguito con il metodo dell'ultima volta e un recupero tra l'una e l'altra. Peso corporeo nel tempo nella scheda Test (solo valori scritti nel Profilo).
- Pagina dell'esercizio con due gettoni e il resto dietro «Dettagli».

**Richiesta a Claude**
- Stesso contenuto con circa la metà dei caratteri nei dati (serie uguali raggruppate, una riga per voce); il riepilogo resta mostrato per intero e senza il nome.

**App nativa (iOS)**
- Avviso del sistema a fine recupero e copia automatica dei dati nella cartella «File» dell'app (ultime 7 copie), entrambi spenti di default, con interruttore nelle Impostazioni. **Codice nuovo non provato su un iPhone vero** (`docs/CHECKLIST_IPHONE.md`).

**Non fatto in questa versione:** Live Activity e widget (richiedono nuovi target Xcode), mappa dei muscoli, esportazione del bilancio.

## 0.39.0

- Pianificazione coerente tra settimane, anche quando si sposta due volte la stessa seduta. Una seduta diversa si collega al piano con una scelta esplicita.
- Progressione separata per seduta quando un esercizio ricorre nella stessa scheda, con dose di partenza e protezione delle correzioni manuali.
- Sostituzioni che rispettano riscaldamento e serie per lato, registrazione facoltativa della qualità, variante di seduta ridotta a ridosso di una gara.
- Test con metodo di misura riutilizzabile e soglie calcolate prima dell’arrotondamento. Totali del carico con copertura delle registrazioni e ripartizione coerente dei tornei.
- Anteprima della scheda e dei conflitti della prima settimana, stima dei minuti per blocco, comandi della seduta più leggibili e confronto dei dati prima del ripristino.
- Riepilogo per Claude con periodo effettivo e controllo sui testi delle registrazioni. L’abbinamento Garmin su più giorni conserva tutte le tracce e permette di confermare i minuti misurati o inserire quelli effettivi.

## 0.38.3

La barra delle schede nativa diventa il componente vero di iOS (segnalato dalla prova: la 0.38.2 rispondeva al tocco ma non si poteva trascinare e sembrava «una roba buttata lì»). Solo nell'app nativa.

- **`UITabBarController` di sistema** (`BarraNativa.swift`) al posto dell'imitazione in SwiftUI: da iOS 26 è la capsula di vetro liquido di sistema, con «premi e trascina» (la lente segue il dito), animazioni, feedback tattile e VoiceOver del sistema; prima di iOS 26 è la barra standard.
- Le cinque «pagine» sono viste vuote e trasparenti: la pagina web resta sotto e decide tutto (schede, scheda attiva, visibilità, tema, solo icone allo scorrimento). Fuori dalla barra i tocchi vanno solo alla pagina (`PassaTocchi`).
- Resta il ripiego: la barra web sotto quella nativa, invisibile ma toccabile.

## 0.38.2

Seconda correzione della barra delle schede nativa (la 0.38.1 si vedeva ma non rispondeva ai tocchi e altri pulsanti non funzionavano). Solo nell'app nativa.

- **Niente più livello SwiftUI a tutto schermo** sopra la pagina (`App.swift` torna com'era nella 0.37.0): la barra è una piccola vista nativa (`UIHostingController` in `PontePalestra`) grande quanto la capsula, quindi il resto dello schermo tocca solo la pagina.
- **Ogni scheda è un vero `Button`** (tocco e VoiceOver affidabili); «premi e trascina» resta come gesto in più.
- **Ripiego più solido**: la barra web resta sotto quella nativa, invisibile ma toccabile; se i tocchi non arrivassero alla nativa, arriverebbero a quella web.

## 0.38.1

Correzione della barra delle schede nativa (segnalata dalla prova su iPhone con la 0.38.0: la barra non funzionava). Solo nell'app nativa.

- **Elenco delle schede letto in modo robusto** (`Nativo.swift`): si legge l'elenco grezzo inviato dalla pagina invece dei tipi di Capacitor, che potevano non riconoscere i valori e lasciare la barra vuota.
- **La barra web si nasconde solo se quella nativa conferma** di aver ricevuto tutte le schede (`ui/barraNativa.js`): prima, se la barra nativa restava vuota, non c'era più modo di cambiare sezione.
- Il gesto sulla barra nativa è «simultaneo» a quello del vetro interattivo, così non viene assorbito.

## 0.38.0

Elementi nativi nell'app per iPhone: feedback tattile di sistema e barra delle schede in vetro liquido vero (iOS 26). Solo nell'app nativa: la PWA e il browser non cambiano. Nessun cambio del formato dei dati né dell'archivio.

- **Plugin «Nativo»** (`ios-app/ios/App/App/Nativo.swift`, nessuna libreria in più): due metodi, `tocco` (vibrazioni di sistema: leggero, medio, forte, selezione, successo, avviso, errore) e `barra`.
- **Feedback tattile vero** (`tocco()` e `vibra()` in `ui/movimento.js`): «Fatta», avvio del recupero, passaggio tra le schede della barra e fine del recupero usano `UIImpactFeedbackGenerator`/`UINotificationFeedbackGenerator` invece dell'interruttore nascosto. Fuori dall'app nativa resta il ripiego di prima.
- **Barra delle schede nativa** (`BarraSchede` in SwiftUI, `ui/barraNativa.js`): capsula con `glassEffect(.regular.interactive())` su iOS 26 (materiale sfocato di sistema prima), pastiglia che scivola, «premi e trascina» con feedback a ogni scheda, versione ridotta alle sole icone scorrendo, VoiceOver. La pagina decide quali schede, quale attiva e quando nascondere la barra (schermate senza barra, pannelli aperti, tastiera); la barra web resta come ripiego e si vede se il plugin non risponde. Interruttore **Profilo → Impostazioni → «Barra delle schede di iOS»** (acceso) per tornare a quella web.
- **Non verificato**: l'aspetto e i gesti della barra e le vibrazioni su un iPhone vero (`docs/CHECKLIST_IPHONE.md`, «App nativa»); qui si controlla solo che il codice compili (lavoro «compila» di GitHub) e che la pagina parli giusto con il plugin.

## 0.37.0

App per iPhone da TestFlight: la stessa app web dentro un involucro iOS nativo (Capacitor 9). Nessun cambio del formato dei dati né dell'archivio; l'app web su Cloudflare resta com'è.

- **`ios-app/`**: progetto Capacitor con il progetto Xcode pronto, solo iPhone e verticale, icona 1024 e schermata iniziale generate da `npm run icone`. L'app web è copiata nel pacchetto a ogni build: funziona offline e non dipende da Cloudflare. Nessuna dipendenza aggiunta all'app (restano solo nella cartella dell'involucro).
- **Flusso `.github/workflows/testflight.yml`**: «compila» (build senza firma per il simulatore, a ogni pull request che tocca `ios-app/`) e «testflight» (a richiesta: firma con la chiave dell'API di App Store Connect, senza certificati nel repository, e carica la build). Segreti solo come secrets di GitHub.
- **Nell'app nativa** (`ui/piattaforma.js`): backup, CSV e promemoria si condividono con il foglio nativo (file nella cache dell'app); l'app si comporta da «installata» (gesto «indietro», niente inviti ad aggiungerla alla Home); «Controlla aggiornamenti» rimanda a TestFlight. Fuori dall'app nativa non cambia nulla.
- **Istruzioni**: `docs/TESTFLIGHT.md` (una volta sola, ogni build, passaggio dei dati con il backup, limiti). **Non verificato**: firma, caricamento e uso su un iPhone vero (`docs/CHECKLIST_IPHONE.md`, sezione «App nativa»); il Worker Garmin deve accettare l'origine `capacitor://localhost`.

## 0.36.0

Revisione dopo l'audit di funzionalità, utilità, coerenza e qualità: correzioni, semplificazioni e pulizia del codice. Nessun cambio del formato dei dati né dell'archivio; nessuna funzione tolta senza una ragione (le uniche rimozioni sono ripetizioni di numeri, pulsanti doppi e codice mai usato).

- **Oggi**: senza giorni scelti nella scheda, la prossima seduta della scheda è la scheda in alto con «Inizia la seduta» (prima Oggi diceva «nessuna seduta prevista» e la offriva solo sotto «Anche oggi»). Tolto «Registra altro»: per una seduta libera o un'attività c'è il «+» in alto. In «Come stai oggi?» «Registra» è grigio: il pulsante principale resta uno solo.
- **Seduta**: con serie già fatte, «Saltata» chiede conferma e dice che quelle serie non conteranno (si può scegliere «Parziale»). Il cestino della serie sta ora in «Altro» (con nota e disagio), non più accanto al titolo dove si toccava per sbaglio. Icona nuova per il riscaldamento (sole), distinta da quella dello sforzo.
- **Profilo**: la riga «Collegamento Garmin» dice lo stato vero (non collegato, o collegato e l'ultimo aggiornamento). Il pulsante dei promemoria dice «Niente da aggiungere per ora» quando le opzioni sono accese ma non c'è nulla da esportare. Impostazioni: ogni controllo ha il suo titolo sopra (sforzo, passo dei kg, recupero predefinito, promemoria del backup) e non c'è più la riga «Unità di misura».
- **Garmin**: la schermata ha due stati. Prima del collegamento c'è solo la prova; una volta collegato si vedono i dati, «Aggiorna ora», le attività e, dietro «Dettagli tecnici», la prova tecnica. Gli interruttori hanno nomi chiari: «Aggiungi le attività al calendario» e «Scarica i dati quando apri l'app».
- **Progressi**: nel Riepilogo non ci sono più le quattro caselle di numeri che ripetevano quelli delle schede sotto. Le attività «fuori palestra» hanno lo stesso colore in tutti i grafici. I periodi dicono ciò che mostrano («30 giorni», «1 anno»). «Atleta» e «Test» sono una sola scheda: l'analisi «Sto diventando un atleta migliore?» sta in cima a «Test» (il vecchio indirizzo funziona ancora).
- **Chiedi a Claude**: «Cosa viene copiato» è una riga che si apre; «Copia la richiesta» e «Controlla la proposta» non sono mai principali insieme (il secondo lo diventa quando c'è una risposta incollata).
- **Esercizio**: le alternative stanno in un solo gruppo chiuso «Alternative» (con i tipi dentro); dai testi mostrati spariscono i codici interni delle fonti (come «MB6» e «docs/kit/07»).
- **Pulizia**: tolte funzioni mai usate (`addedLoad`, `descriviRiferimento`, `nomeGiorno`, `faticaDi`, `contrazioneDi`, `tipiUltimate`, `ultimateDaOrologio`, `statTile`) e importazioni inutili; aggiornati commenti e prove.
- **Non cambia**: «Comandi della serie in basso» resta un'impostazione di prova, spenta: non si può decidere se renderla predefinita senza provarla su un iPhone vero (`docs/CHECKLIST_IPHONE.md`).

## 0.35.0

Attività dell'orologio riconosciute e aggiunte da sole, ognuna con le sue misure. Nessun cambio del formato del backup né dell'archivio: il tipo «Corsa» e i campi `orologio` e `origine` delle attività sono facoltativi.

- **Nuovo tipo di attività: Corsa** (icona e colore propri, anche nel menu «+»). Conta nel carico «fuori palestra» come le altre attività (fatica × minuti).
- **Riconoscimento del tipo**: ogni tipo di attività di Garmin è «Ultimate», «Corsa» o «Non registrare». Si sceglie in Profilo → Collegamento Garmin → «Attività dell'orologio»; finché non scegli, l'app lo suppone dal nome della chiave di Garmin («ultimate…» → Ultimate, «running», «trail_running», «treadmill_running»… → Corsa) e lo dice («supposto dal nome»). La scelta fatta nelle versioni precedenti resta valida.
- **Aggiunte da sole al calendario** (interruttore «Aggiungi da sole al calendario», acceso): dopo ogni aggiornamento da Garmin e all'apertura dell'app, le attività riconosciute degli ultimi 14 giorni diventano attività svolte con ora, durata, distanza e battito medio e massimo misurati. Le partite di Ultimate dello stesso giorno sono un solo allenamento; ogni corsa è a sé.
- **Niente doppioni e niente sovrascritture**: se nel calendario c'è già l'allenamento di quel giorno (anche solo previsto) le misure si collegano a quello; ciò che hai scritto tu non si cambia; un torneo di più giorni prende solo il collegamento; un'attività segnata «non svolta» non si tocca; un'attività eliminata non torna. Con l'interruttore spento, Oggi propone le attività riconosciute (anche le corse) e «Registra» apre il modulo già compilato.
- **La fatica la scrivi tu**: l'app non la deduce dal battito né dai punteggi di Garmin. Finché manca, Oggi chiede «Corsa di ieri: quanto è stata faticosa?» con le misure (per esempio «42 min · 8,2 km · 5:07 /km · battito medio 152») e un tocco apre «Com'è andata?» con i minuti già scritti; nel dettaglio c'è «Scrivi quanto è stata faticosa».
- **Dettaglio dell'attività**: sezione «Dall'orologio» con distanza, passo medio (solo corsa: calcolato da durata e distanza), battito medio e massimo. Le misure sono copiate nell'attività e restano anche se cancelli i dati Garmin.
- **Carico, confronto e Claude**: «Ultimate e gare» diventa «Fuori palestra» (comprende anche corse e altre attività); il confronto tra periodi conta le corse e, se tutte hanno la distanza, i chilometri; nella richiesta a Claude la corsa porta solo la distanza.

## 0.34.0

Riorganizzazione dell'interfaccia, dalla proposta di riprogettazione («alternativa intermedia»): poche cose cambiano di posto, nessuna funzione si toglie. Nessun cambio del formato dei dati né della logica di calcolo.

- **Pagina unica dell'esercizio**: prima c'erano due pagine (come si fa, nel catalogo; i tuoi dati, in Progressi). Ora è una sola, con due viste, «Come si fa» (video, istruzioni, errori, alternative, nota) e «I tuoi dati» (record, massimali, andamento, sedute). Dal catalogo si apre su «Come si fa», da Progressi e dalle altre schermate di numeri su «I tuoi dati». Gli indirizzi vecchi (`#/esercizi/…` e `#/progressi/esercizio/…`) funzionano ancora. In seduta il pannello dell'esercizio ha due collegamenti, «Pagina completa» e «I tuoi dati».
- **Oggi più corta**: restano la seduta di oggi, la settimana in una riga («2 di 4 sedute», i sette giorni, la gara dei 14 giorni), «Come stai oggi?» e i suggerimenti. L'anello grande, «Attività recenti» e «Prossimi appuntamenti» sono tolti: ripetevano il Calendario, dove ora c'è «In arrivo» (prossimi 14 giorni e gare vicine), sotto il giorno scelto.
- **«Allenamento» diventa «Schede»**: stessa scheda, nome che dice che cosa contiene (schede ed esercizi).
- **Dettaglio della scheda**: «Com'è andata» e «Rivedi la progressione» stanno subito sotto le sedute (prima erano in Storia e in Analisi). **Progressi → Riepilogo**: sotto «Sto diventando un atleta migliore?» ci sono «Scheda attuale: com'è andata» e «Confronta due periodi».
- **Disciplina dell'accento**: il lime serve solo al pulsante principale, all'avanzamento e al giorno di oggi. Link, azioni di testo, pulsanti terziari e voci della barra sono bianchi (nel tema chiaro neri) e in grassetto; filtri, periodi, giorni e RPE selezionati hanno un fondo più chiaro con un filo neutro, come i controlli segmentati di iOS; il colore della palestra (`--c-gym`) è un verde-giallo spento, diverso dal lime. «Termina» resta lime.
- **Comandi in basso (prova)**: nuova impostazione «Comandi della serie in basso». Con l'impostazione attiva, carico, ripetizioni e «Fatta» della serie in corso stanno fissi in fondo allo schermo, sempre nello stesso punto, e sopra scorre l'elenco; la fatica (RPE) e «Nota e disagio» si aprono con un tocco. Il timer di recupero sta nella stessa zona, sopra i comandi (si può sistemare la serie dopo anche durante il recupero). È lo stesso pannello di prima, solo spostato: stessa logica, stessi dati. Dx e Sx con valori diversi restano nell'elenco, dove c'è più spazio. **Di default è spenta**: si decide se tenerla dopo una prova su iPhone vero.
- **Prove**: nuova sezione nella prova «da iPhone» per i comandi in basso, controlli sulla pagina dell'esercizio e su «In arrivo»; i test dell'ordine di Oggi aggiornati.

## 0.33.0

Revisione della schermata della seduta (la parte che si usa con una mano, in palestra). Nessun cambio del formato dei dati né della logica di calcolo: cambiano presentazione e ordine delle informazioni.

- **Si vede sempre che cosa si sta facendo**: dopo «Fatta» la pagina porta in vista la serie successiva insieme al nome dell'esercizio quando ci sta; altrimenti con «Fatta» sopra il timer e l'avviso. Se il nome dell'esercizio esce sotto la barra in alto, la barra mostra quel nome al posto di quello della seduta (come il titolo compatto di iOS). La riga «Ora» misura l'altezza vera della barra (prima 96 px fissi): compare anche quando la serie è nascosta per metà dietro la barra (l'altezza si rimisura appena la schermata è nella pagina).
- **Serie come elenco**: le serie non sono più riquadri impilati ma righe separate da un filo; fatta = spunta verde piena, da fare = numero in un anello con i valori previsti più tenui (senza la scritta «da fare»). L'unico blocco in rilievo è la serie in corso.
- **Pannello della serie più pulito**: i valori stanno su un fondo tenue invece che nero; «Copia» compare solo quando cambierebbe qualcosa (di solito la serie parte già dai valori della precedente), così «Fatta» occupa tutta la riga.
- **Esercizi da fare numerati**: la riga di ogni esercizio non ancora iniziato mostra il suo numero d'ordine nella seduta (si vede dove si è e quanto manca); a esercizio finito la spunta conferma e l'avviso dice «esercizio completato».
- **Ultima volta e proposta di carico in un solo riquadro**: sotto un filo la proposta («Prova 102,5 kg», «Perché?») al posto di tre righe sparse. Il nome dell'esercizio ha una piccola «i»: apre video e istruzioni.
- **Timer di recupero più utile**: «Poi:» dice la serie che viene («serie 2 di 4 · 80 kg × 5») o, se si cambia esercizio, il suo nome.
- **«Aggiungi serie» e «Riscaldamento»** sulla stessa riga.
- **Seduta chiusa**: lo stato di ogni esercizio («Fatto · 3 di 3 serie», «In parte», «Non fatto») sta nella testa della sua card; tolto l'elenco «Previsto e svolto» che ripeteva gli stessi numeri; le serie mai svolte non compaiono più come righe vuote.
- **Correzioni**: nel pannello «Termina seduta» compariva la scritta «null» sotto la durata; nella card «Questa settimana» di Oggi giorni e numeri erano sottolineati come link di una pagina web.
- **Progressi → Esercizi**: con più di quattro esercizi compare «Recenti · Più svolti · A–Z» per ordinare l'elenco.
- **Prove**: un nuovo controllo in tutte le schermate segnala «null», «undefined» o «NaN» scritti come testo; prove di «Copia» aggiornate (compare solo se cambia qualcosa).

## 0.32.0

Revisione dell'interfaccia, gruppo 5, terza tappa: confronto, catalogo e scheda dell'esercizio. Nessun cambio del formato dei dati né della logica di calcolo.

- **Confronto tra periodi**: tre righe per gruppo e «Altre»; le note dei gruppi stanno dietro la «ⓘ» del titolo; un solo avviso anche con più segnalazioni.
- **Catalogo degli esercizi**: «Tutti · Preferiti · Recenti» e «Filtri» sulla stessa riga, filtri attivi sotto; il conteggio compare solo con una ricerca, un filtro o una vista ristretta; l'elenco completo è diviso per gruppo muscolare.
- **Scheda dell'esercizio**: il video sta subito sotto l'intestazione; togliere, ripristinare e aggiungere link sta dietro «Gestisci i link».
- **Seduta già in corso**: il pannello offre «Riprendi quella», «Chiudi quella (esito) e inizia» (la vecchia si chiude con l'esito che le sue serie suggeriscono: completata, parziale o non svolta) e «Tienile aperte tutte e due».
- **Etichette «indietro»** uguali al titolo della pagina a cui si torna (Allenamento, Progressi); il riquadro «Carico» di Progressi non va più a capo; nel menu dell'attività «Segna come non registrata» al posto di «Riporta a "in programma"».
- Prove aggiornate.

## 0.31.0

Revisione dell'interfaccia, gruppo 5, seconda tappa: Profilo e dati. Nessun cambio del formato dei dati né della logica di calcolo.

- **Dati atleta come indice**: sei sezioni (Dati di base, Esperienza, Sport, Obiettivi e disponibilità, Limitazioni, Note) con quanti campi sono compilati; ogni sezione ha la sua pagina con il proprio «Salva», che riporta all'indice. Lo storico delle modifiche sta nell'indice. Indirizzo `profilo/dati/<n>`.
- **Impostazioni a gruppi**: Aspetto · Registrazione delle serie (sforzo e passo dei kg) · Recupero e schermo (timer, suono, schermo acceso, recupero predefinito) · Promemoria e diario · Suggerimenti.
- **Backup e dati**: «Ripristina da backup» sta in una sezione separata dalle esportazioni, con la spiegazione che sostituisce i dati; le finestre del ripristino hanno la barra standard (titolo, «Annulla»/«Chiudi»).
- **Collegamento Garmin in due stati**: finché la prova non riesce si vedono i campi; dopo, una riga «Collegato · indirizzo» con «Modifica», e sotto l'aggiornamento, i giorni salvati, i tipi di attività e «Scollega».
- Prove aggiornate (indice e sezioni dei dati atleta, finestre del ripristino).

## 0.30.0

Revisione dell'interfaccia, gruppo 5 («Progressi e case delle funzioni»), prima tappa: Progressi. Nessun cambio del formato dei dati né della logica di calcolo; i vecchi indirizzi continuano a funzionare.

- **Progressi in quattro viste**: Riepilogo · Esercizi · Test · Recupero (il Recupero non è più una schermata a parte). In cima al Riepilogo quattro numeri (Allenamenti, Costanza, Serie di lavoro, Carico); la card della Costanza compare solo se c'erano sedute previste; «Carico e recupero» è aperto, il volume resta a richiesta.
- **Tendenze e Record**: le prime tre righe, poi «Tutte (n)» / «Tutti (n)».
- **Storico nel Calendario**: l'elenco delle sedute svolte sta in Calendario → «Elenco», con la ricerca per nome (il vecchio indirizzo `progressi/storico` porta lì; in Oggi il collegamento si chiama «Elenco»).
- **«Sto diventando un atleta migliore?»** è una pagina figlia di Progressi («Atleta»), richiamata da una card in cima alla vista Test.
- **Pagina di un esercizio**: un solo grafico alla volta, scelto con il selettore (Carico · Massimale stimato · Volume · RPE, oppure le ripetizioni); le metriche non si mescolano; con meno di 3 sedute un solo messaggio. Le sedute sono le ultime 5, con «Tutte (n)».
- **Test**: «Test disponibili» è chiuso (in cima resta «Registra un risultato»).
- **Profilo**: tolte le voci «Test atletici» e «Diario del recupero» (stanno in Progressi e in Oggi); la card in cima dice quante sezioni dei dati atleta sono compilate.
- **Recupero**: «Come stai oggi?» in cima, grafici dell'orologio uno alla volta con il selettore (Riposo · HRV · Sonno · Stress · Batteria).
- Prove aggiornate (grafici dell'esercizio, sezione «Carico e recupero», vista Recupero).

## 0.29.0

Revisione dell'interfaccia, gruppo 6 di 6 del documento di progettazione («Claude»; il gruppo 5, «Progressi», segue). Nessun cambio del formato dei dati né della logica di calcolo; nessuna chiamata di rete in più (resta il flusso manuale).

- **Chiedi a Claude in due passi**: in cima «Le tue proposte» (prima quelle da rivedere); **1. Prepara la richiesta** (che cosa vuoi, periodo, una riga «Cosa includi · 8 di 10» che apre il pannello con gli interruttori, riquadro «Cosa viene copiato» e «Copia la richiesta»); **2. Incolla la risposta**, che si evidenzia dopo la copia. «Come funziona» si vede la prima volta, poi sta dietro «ⓘ» (`claudeComeVisto` nelle impostazioni, facoltativo).
- **Revisione della proposta**: la decisione è il compito della schermata. In ordine: sintesi («Perché questa scheda» in poche righe con «Leggi tutto» e i contatori «+2 esercizi · −1 · 1 modificati · 0 controlli da guardare»), «Cosa cambia rispetto a…», «La scheda proposta», poi sezioni chiuse con contatore (Controlli dell'app, Incertezze, Ipotesi dati mancanti e avvertenze, Su cosa si appoggia): le avvertenze e i controlli importanti si aprono da soli.
- **Barra «Rifiuta» · «Approva…»** che resta in vista in fondo mentre si scorre; «Approva…» apre il pannello con la scelta «Nuova versione / Scheda separata» e «Imposta come attuale». Come prima, solo l'approvazione trasforma la proposta in scheda.
- Il controllo di impaginazione delle prove tratta la barra della decisione come le altre barre che galleggiano (il contenuto scorre sotto di lei).
- «Annulla» del pulsante di sinistra senza freccia, già dalla 0.28.0; prove aggiornate.

## 0.28.0

Revisione dell'interfaccia, gruppo 4 di 6 («Allenamento»). Nessun cambio del formato dei dati né della logica di calcolo.

- **Elenco schede**: la scheda attuale è una card con «3 sedute · Lun Mer Ven», la prossima seduta e i pulsanti «Inizia la prossima» e «Apri»; le altre schede sono una lista semplice (senza «versione n»); le archiviate stanno dietro «Archiviate (n)». Quando esiste già una scheda, i modi per crearne un'altra sono una sola riga «Nuova scheda…» (e il «+» in alto) che apre un menu: guida, Claude, a mano, importa. Con nessuna scheda restano visibili i tre modi. Una proposta di Claude da rivedere ha un avviso in cima.
- **Dettaglio scheda in tre viste**: **Sedute** (stato in una riga; per ogni seduta i giorni come sette pallini, la durata stimata e «Inizia»), **Analisi** (volume, settimana scorsa, controlli, andamento, progressione; il segmento mostra quanti controlli importanti ci sono: «Analisi · 2») e **Storia** (com'è andata, versioni, archivia o elimina). La vista scelta resta se la pagina si ridisegna.
- **Editor della scheda**: un solo «Salva» (in alto) e «Annulla» come testo, senza la freccia dell'«indietro»; le righe degli esercizi mostrano solo nome e prescrizione (spostare e togliere stanno nel pannello dell'esercizio, le azioni della seduta nel suo menu «⋯»); «Controlli sulla scheda» è una riga di stato aggiornata mentre si modifica («1 importante · 2 avvisi»), un tocco apre il dettaglio.
- **Pannello della prescrizione**: serie e ripetizioni (o durata) in una riga, sforzo e recupero nell'altra; «Serie per lato» e «Superset» solo dove servono; ruolo, intento, criterio di carico, progressione, motivo e note dietro «Dettagli (facoltativi)» con il numero dei campi compilati.
- **Progressione per decisione**: prima «Da cambiare» (sali, scendi, varia, da decidere), poi «Va bene così» chiuso; «Chiedi» diventa «Da decidere»; prescrizione e ruolo stanno nel pannello di dettaglio; la nota lunga è dietro «ⓘ».
- «Annulla» come pulsante di sinistra non ha più la freccia (modulo attività, editor della scheda, esercizio personale).
- Il pannello «Hai già una seduta in corso» ha la sua barra.
- Prove aggiornate (viste del dettaglio, pannello dell'esercizio, menu «Nuova scheda…», progressione).

## 0.27.0

Revisione dell'interfaccia, gruppo 3 di 6 («Aggiungere e registrare»). Nessun cambio del formato dei dati né della logica di calcolo.

- **Un solo menu «+»** (`menuAggiungi` in `azioni.js`) in Oggi e in tutto il Calendario (mese, settimana, giorno): aggiunge al giorno che stai guardando (nel mese, quello selezionato). Seduta libera solo per oggi o un giorno passato. Spariscono i due pulsanti «Attività» e «Seduta libera» sotto il giorno; un giorno vuoto ha la riga «Aggiungi».
- **Un solo menu per la seduta prevista** (`menuOccorrenza`): «Inizia», «Registra la seduta svolta» o «Falla oggi» secondo il giorno, poi «Sposta» e «Segna come saltata».
- **Nuova attività in un passo**: tipo, quando e, per oggi o un giorno passato, «Già svolta» con sforzo e partite nello stesso modulo (senza più il secondo pannello «Com'è andata?»); nome, luogo e note stanno dietro «Altri dettagli» (nei tornei restano in vista). Un solo pulsante «Salva» in alto.
- **Oggi**: la seduta di oggi mostra la durata stimata e non ha più il bordo colorato; striscia dei sette giorni con i pallini (un tocco apre il giorno) e la prossima gara dei 14 giorni con i giorni che mancano; un solo suggerimento in vista e «Altri suggerimenti (n)»; ultima seduta e ultimi record senza aperture; al massimo 3 appuntamenti; gli avvisi non urgenti (backup, installazione) in fondo; se ci sono due sedute aperte si vedono entrambe; benvenuto che porta alla creazione guidata.
- **Calendario**: legenda dei pallini dietro «ⓘ»; settimana con tre numeri (palestra, attività, carico) in una scheda sola e la spiegazione del carico dietro «ⓘ».
- **Dettaglio attività**: «Riporta a in programma», «Annulla» ed «Elimina» (rosso) nel menu «⋯» in alto.
- Il pannello «Hai già una seduta in corso» ha la barra con «Annulla» come gli altri.
- Prove aggiornate (modulo attività in un passo, menu «⋯» dell'attività, menu «+» condiviso).

## 0.26.0

Revisione dell'interfaccia, gruppo 2 di 6 («Spiegazioni e colori»). Nessun cambio del formato dei dati né della logica di calcolo.

- **Spiegazioni a un tocco («ⓘ»)**: nuovo componente `info()` nel kit, usabile nel titolo di una sezione (`section(titolo, { info })`) e di una card (`cardHead(…, { info })`). Le note lunghe sotto i gruppi (`groupF`, oltre 96 caratteri) diventano «ⓘ Come si legge» e si aprono in un pannello; restano scritte solo le avvertenze che cambiano una decisione (stime, prudenza sulla salute, dati sensibili, protocollo diverso nei test, nota sulle cause nel confronto).
- **Colore**: stato selezionato di filtri, periodi, chip e giorni della scheda a tinta d'accento (fondo tenue, filo e testo d'accento) invece del lime pieno, riservato al pulsante principale e alla scheda attiva; titoli delle card neutri con l'icona nel colore della categoria. Il contrasto della tinta è verificato dai test.
- **Testi corretti**: nel resoconto della scheda il grafico del volume dice «Media … a settimana» (prima mostrava il totale con la scritta «per settimana»); la frase «La scheda non aveva giorni scelti» compare una volta sola e dice anche quando la scheda non era quella attuale; lo stesso vale per «Settimana scorsa: svolte e previste».
- Documentazione (`docs/DESIGN.md`, `CLAUDE.md`) e prove aggiornate.

## 0.25.0

Revisione dell'interfaccia, gruppo 1 di 6 («Seduta»), dal documento di progettazione approvato. Nessun cambio del formato dei dati né della logica di calcolo.

- **Un solo «Termina»**: nella barra della seduta è un pulsante di testo (il pulsante pieno è «Fatta»); quando tutte le serie sono fatte compare in fondo «Termina la seduta», pieno. «Termina seduta» e «Annulla questa seduta» non stanno più in fondo alla pagina.
- **Menu «⋯» della seduta**: aggiungi esercizio, cambia esito, sforzo o note, cambia data, riapri, annulla (rosso, ultimo). Una seduta chiusa si consulta e si modifica da qui: niente più «Aggiungi serie» o «Aggiungi riscaldamento» a seduta chiusa.
- **Card compatte**: solo l'esercizio in corso (e quelli iniziati o aperti a mano, e le due metà di un superset) è aperto; quelli fatti sono una riga con la spunta e il riepilogo («Fatto · 4/4 serie · 37,5 kg»), quelli da fare una riga con la prescrizione. Un tocco li apre.
- **Meno ripetizioni**: «Aggiungi serie» e «Aggiungi riscaldamento» solo sulle card aperte (e nel menu dell'esercizio); la proposta di carico compare solo quando c'è qualcosa da fare («Prova 40 kg», «Scendi a…», «Da decidere»), «resta a questo carico» non si scrive più (il «Perché questo carico» sta nel menu dell'esercizio); l'indicazione della fase non si ripete in ogni card (resta l'avviso in cima); «Ultima volta» raggruppa le serie uguali («20 kg × 8 (×3)»).
- **Un solo indicatore di avanzamento**: la riga «Ora: esercizio · serie» diventa una capsula sotto la barra che compare solo quando la serie in corso è fuori schermo. «Salvato» non si mostra più: si vede solo «Salvataggio…» se è lento o «Non salvato · riprova».
- **Fine seduta**: l'esito è un controllo a tre voci con la spiegazione della scelta sotto; con «Saltata» sforzo e durata si nascondono.
- **Schermi stretti**: timer di recupero più basso (sotto 380 px) e, sotto 360 px, la barra della seduta mostra solo la freccia al posto di «‹ Oggi».
- Prove: `tools/prova-browser.cjs` e `tools/prova-iphone.cjs` aggiornate ai nuovi comandi (menu «⋯», card compatte, riga «Ora» solo quando serve).

## 0.24.0

Nuovo protocollo di creazione delle schede, dopo il confronto con una scheda proposta da Claude che aggiungeva sprint e mobilità, toglieva esercizi e accorciava le sedute. Nessun cambio del formato dei dati.

- **Lavori che fai già altrove** (Profilo → Sport, e domanda nella creazione guidata): «Sprint e sprint ripetuti (li faccio già in campo)» e «Mobilità e riscaldamento (li faccio già per conto mio)». Gli esercizi che li rappresentano (sprint di accelerazione, sprint ripetuti, categoria mobilità) non entrano nella bozza, nemmeno come variante di un altro posto, non vanno nell'elenco `allowedExercises` della richiesta a Claude e non contano nel tempo della seduta. Le priorità servite da questi lavori (velocità e resistenza con gli sprint, mobilità con la mobilità) si considerano coperte fuori dalla palestra: il controllo di qualità non le segnala più come «non allenate» e il «Perché così» lo dice. Frenate, salti e cambi di direzione restano in palestra. Se una scheda già contiene un lavoro di questo tipo, il controllo lo segnala come suggerimento (ignorabile).
- **Le sedute non si accorciano da sole**: i superset automatici (0.23.0) si usano ora solo quando la seduta altrimenti supera i minuti disponibili, prima di togliere lavoro; sempre solo se lo si chiede (opzione `superset: true`, con esperienza).
- **Richiesta a Claude**: tre regole nuove o ampliate. La 11 vale ora anche per i complementari (restano, salvo un motivo concreto e scritto in «changes»); la 15 limita i superset a quando servono per stare nei minuti; la 19 dice che i minuti disponibili sono un limite e non un obiettivo da ridurre (non accorciare né togliere esercizi se la seduta sta già nel tempo). Regola 22 «Cambia il meno possibile» (la scheda attuale è il punto di partenza, niente novità non chieste con priorità o obiettivi) e regola 23 «Lavori fatti altrove».

## 0.23.0

Revisione critica del metodo di creazione delle schede, con fonti nuove verificate su PubMed (`docs/kit/07_isometrie_sprint_caviglia.md`, punti MB50–MB55). Nessun cambio del formato dei dati.

- **Caviglia**: nuovo esercizio «Equilibrio su una gamba». Per chi gioca uno sport di campo la creazione guidata lo mette una volta a settimana a inizio seduta (nel calcio gli esercizi di equilibrio riducono le distorsioni di caviglia; nell'Ultimate la caviglia è tra le zone più colpite). Con una sola seduta entra solo se c'è tempo, altrimenti la spiegazione propone di farlo nel riscaldamento in campo.
- **Velocità**: nuovo «Sprint di accelerazione» (10–20 m, uno per serie, recupero completo), proposto solo con la priorità velocità: le meta-analisi dicono che l'accelerazione migliora correndo veloce, con o senza slittino. Dose orientativa, dichiarata tale.
- **Tenute isometriche**: due tenute pesanti nuove («Tenuta in affondo con carico», «Tenuta pesante sulle punte»), utili con poca fatica e per il carico sui tendini; affiancano la forza dinamica e non la sostituiscono: nella creazione guidata stanno tra le alternative, non come prima scelta.
- **Continuità**: la creazione guidata, a parità di scopo, tiene gli esercizi della scheda attuale, così carichi e progressi restano confrontabili (si cambiano con «Altri esercizi» o sostituendoli).
- **Fase della stagione stimata**: se non la indichi, la creazione guidata la stima dal calendario delle gare (in arrivo e recenti = in stagione; solo in arrivo = preparazione) e la dichiara «stimata»; la tua risposta ha sempre la precedenza.
- **Stagione a mesi**: nel profilo (e nella creazione guidata) si possono segnare i mesi in cui si giocano campionato e tornei. Se non indichi la fase, l'app la stima prima dalle gare in calendario e poi da questi mesi (in uno di quei mesi «in stagione», nelle 6 settimane prima «preparazione», altrimenti «fuori stagione»), sempre dichiarata «stimata». Se la fase che hai scritto non torna più con il calendario (per esempio «in stagione» rimasto da novembre), la bozza lo segnala senza cambiarla. I raduni si registrano come «Altra attività» di più giorni.
- **Allenamenti dall'orologio**: con Garmin collegato si salvano anche le attività registrate con l'orologio (solo giorno, ora, tipo, durata, distanza e battito medio e massimo). Nella schermata Garmin scegli quali tipi sono Ultimate; in Oggi l'allenamento compare con i **minuti misurati** e «Registra» apre il modulo già compilato e chiede subito la fatica. Il carico resta fatica × minuti: la fatica la scrivi tu, non la deduce l'app. Serve il Worker aggiornato (ramo `feat/garmin-personal-api`).
- **Promemoria del campo**: il giorno dopo un allenamento di Ultimate abituale (giorni di campo del profilo) non registrato, Oggi propone di scrivere minuti e fatica, così il carico della settimana è completo. Si chiude con la ×.
- **Recupero → «Tutto insieme»**: carico del giorno e numeri dell'orologio uno sotto l'altro sugli stessi giorni (un tocco seleziona il giorno in tutti i grafici, con la tabella dei dati). Nessuna correlazione calcolata: con pochi giorni e tanti fattori un numero sembrerebbe una prova senza esserlo. I grafici prima mettevano i punti in fila senza tenere conto dei giorni mancanti; qui ogni giorno ha il suo posto.
- **Superset nella creazione guidata**: con esperienza la bozza abbina in coppia i lavori complementari compatibili (per esempio un affondo con il core, la panca con i manubri con un lavoro di gambe leggero, spinta e tirata), mai i lavori principali, i salti, la potenza, lo sprint, l'equilibrio o la mobilità. Una meta-analisi (MB55) li trova efficienti: stesso volume e stessi adattamenti in meno tempo, ma la seduta si sente più faticosa. Per chi inizia solo se la seduta non sta nel tempo. Il tempo risparmiato resta alla scheda; nell'editor si separano con l'interruttore. Le regole di compatibilità restano scelte dell'app.
- **Polpacci con due sedute**: chi gioca e si allena due volte a settimana ha di nuovo i polpacci (tendine d'Achille e corsa) nella seconda seduta, se c'è il tempo. Le serie aggiunte per riequilibrare squat e stacco ora restano nel tempo disponibile: prima facevano togliere polpacci e spalla.
- **Catalogo**: sette esercizi d'uso comune che mancavano: stacco rumeno sfalsato, leg curl con fitball (nuovo attrezzo «Fitball»), tuck jump, affondi saltati, power skip, skater e navetta con cambi di direzione. Valori di partenza orientativi.
- **Controlli**: nuova prova del contesto di ogni esercizio (misura, carico, lato, sforzo e recuperi coerenti) e una matrice di 360 scenari (esperienza, obiettivo, sport, sedute, minuti, stagione) senza doppioni, volumi eccessivi, livelli troppo alti o durate taciute.

## 0.22.0

- **Elimina una scheda archiviata** (dettaglio della scheda archiviata → «Elimina scheda»). Le sedute svolte, le serie, i carichi, i record, i test, le attività e il recupero **non si toccano**: stanno in archivi propri e ogni seduta contiene già la sua prescrizione e il nome della scheda. Della scheda resta solo una **traccia minima** (giorni, serie e ripetizioni previste) così calendario, costanza e volume previsto delle settimane passate non cambiano; si perdono motivazioni, note, criteri di carico, alternative e cronologia delle modifiche. Subito dopo c'è «Annulla»; poi non si recupera più (salvo un backup). Si elimina solo una scheda già archiviata e non attuale. Nuovo campo facoltativo `eliminata`: nessun cambio di formato dei dati.

## 0.21.1

- **Richiesta a Claude**: ora dice subito i limiti che l'app controlla alla risposta: al massimo 4 punti della base metodologica in «basis» per esercizio e 300 caratteri per ogni testo breve (2000 per la motivazione generale). Prima il limite compariva solo come errore dopo l'incolla. Nessun cambio dei dati.

## 0.21.0

Revisione dell'interfaccia secondo le linee guida Apple (HIG), senza cambi della logica di allenamento né del formato dei dati.

- **Sistema grafico unico** descritto in `docs/DESIGN.md`: spaziature, raggi, tipografia, colori, sei categorie di pulsanti con misure e stati, controlli di selezione, icone. Stato selezionato dei filtri e dei periodi uguale ovunque (accento pieno). Il pulsante principale è pieno nel contenuto e diventa vetro solo nelle barre e nei controlli flottanti (vetro solo nello strato di navigazione). Raggio dei pannelli corretto, transizioni di avanzamento entro 220 ms.
- **Icone**: un simbolo per significato. Nuove icone per salti, core, prevenzione e orologio (prima riusavano quelle di Oggi, andamento e diario del recupero).
- **Oggi**: «Seduta di oggi» al posto di «Oggi tocca a te»; con una seduta in corso non si ripete più nell'agenda; via la nota fissa sotto i suggerimenti e i kg totali nelle attività recenti. Suggerimento «andamento stabile» corretto («Il ripetizioni…») e non più mostrato per salti, mobilità e potenza a ripetizioni, che progrediscono per qualità; niente «In stagione» fuori stagione.
- **Seduta**: criterio di carico e indicazione della fase solo sull'esercizio in corso (meno testo da scorrere con una mano); la nota della scheda resta sempre.
- **Fase del calendario**: dopo una partita la fase si chiama «Dopo una gara» (prima «Dopo il torneo» anche senza torneo); il giorno di gara «Giorno di gara».
- **Crea con la guida**: cinque passi con avanzamento visibile, Indietro e Avanti; poi tutte le risposte insieme, ognuna con «Modifica»; se il profilo ha già obiettivo, sport, sedute, minuti ed esperienza si parte dalle risposte invece di richiederle.
- **Allenamento**: prima la scheda attuale, poi «Nuova scheda» (Claude, guida, importa) in un'unica sezione.
- **Editor**: comandi di riga grigi; togliere un esercizio si annulla dall'avviso.
- **Progressi**: niente più numeri ripetuti (allenamenti e costanza solo nelle loro card); «Confronta due periodi» in fondo; nell'esercizio una sola stima del massimale (quella con data e affidabilità) e il periodo dentro la sezione «Andamento», sopra i grafici che cambia.
- **Profilo**: i dati dell'atleta si aprono dalla card in cima (nessuna riga doppia); «Chiedi una scheda a Claude» solo in Allenamento; identificativo dei file, formato e misure dello schermo dietro «Dettagli tecnici».
- **Calendario**: nel mese niente «+» in alto, perché «Attività» e «Seduta libera» per il giorno scelto sono già sotto la griglia.

## 0.20.0

Nuovo motore di creazione delle schede («Crea con la guida»), senza AI e senza cambi del formato dei dati.

- **Fonti**: nuovo documento `docs/kit/06_motore_schede_fonti.md` (Pelland 2026 sul volume, frequenza, mantenimento in stagione, periodizzazione, autoregolazione, cambio di direzione, lavoro unilaterale, uomini e donne, carico e variabilità cardiaca), abstract verificati, e nove punti nuovi della base metodologica (MB41–MB49). Ciò che le fonti non dicono è dichiarato scelta dell'app.
- **Questionario adattivo**: obiettivo principale e fino a due secondari, capacità su cui insistere, sport, fase della stagione, giorni di campo e di partita (solo con uno sport di campo), sedute, minuti e giorni disponibili, esperienza, familiarità con l'RPE (solo con un po' di esperienza), zone delicate senza diagnosi. Tutto facoltativo; le risposte partono dal profilo e lo aggiornano solo se lo scegli.
- **Riepilogo dei dati** con l'origine di ognuno: dichiarato, misurato, scelta dell'app o mancante.
- **Motore**: muscoli diretti e indiretti per ogni esercizio, volume per muscolo in serie frazionarie (le indirette contano metà) confrontato con un riferimento per obiettivo e livello; scelta degli esercizi con criteri in ordine e non con punteggi; scopo di ogni esercizio (forza, moderata, massa) con ripetizioni, sforzo e recupero; metodo di progressione per profilo (lineare, doppia, ondulata, mantenimento), sempre con la regola delle 2 sedute; giorni lontani dalle partite; correzioni automatiche spiegate (forza in almeno 2 sedute, equilibrio tra movimenti, volume, tempo).
- **Anteprima**: focus di ogni seduta, «Cambia» su ogni esercizio con alternative dello stesso scopo, «Altri esercizi», volume per muscolo, correzioni, zone delicate e controlli. Le sostituzioni fatte a mano restano anche dopo una rigenerazione.
- **Profilo**: campi facoltativi nuovi (obiettivo principale e secondari, sport, familiarità con l'RPE, giorni disponibili, zone delicate).
- **Richiesta a Claude**: spiega i campi nuovi; le zone delicate seguono la stessa scelta delle limitazioni.
- Prove: profili di prova A–J e casi limite (`tests/motore.test.js`).

## 0.19.0

Revisione della preparazione atletica e del motore delle schede.

- **Base scientifica verificata**: nuovo documento `docs/kit/05_verifica_fonti.md` con 22 fonti controllate su PubMed (abstract, PMID, DOI) e nove punti nuovi della base metodologica (MB32–MB40: ACSM 2026, RIR, sprint e pliometria, allenamento concorrente, taper, scarico, prevenzione, richieste dell'Ultimate, test).
- **Catalogo**: classificazioni corrette (flessione del tronco, abduttori, tibiale, piani di movimento), alternative ripulite e quattro esercizi nuovi (pogo jump, frenata da corsa, push press, sprint ripetuti). Alternative divise per tipo: molto simile, più facile, più difficile, stesso schema, stessa capacità, altra attrezzatura, più leggera.
- **Profilo**: priorità (fino a 3), giorni di campo e di partita, esercizi da evitare. Tutti facoltativi.
- **Prescrizione per scopo e contesto**: serie, ripetizioni e sforzo proposti secondo esperienza, fase, priorità e gara vicina, con «Perché questi numeri» e la fonte di ogni modifica.
- **Controllo di qualità della scheda intera**: livelli importante, avviso e suggerimento, con perché, provenienza e soluzione concreta; un controllo si può ignorare con un motivo e ripristinare. Vale per schede manuali, guidate e proposte di Claude.
- **Durata stimata** di ogni seduta (riscaldamento, lavoro, recuperi, cambi) e proposte su che cosa togliere per primo, mai la prevenzione.
- **Progressione**: salti, lanci senza carico e mobilità si valutano dalla qualità (niente «aggiungi ripetizioni»); dopo alcune sedute complete si propone la variante più impegnativa.
- **Andamento della scheda intera**: aderenza, durata reale, stalli diffusi, sforzo e carico del campo; una settimana più leggera solo con più segnali concordi, mai per una seduta sola né in automatico.
- **Crea con la guida**: bozza di scheda da quattro scelte (sedute, minuti, priorità, giorni), senza AI, che si apre nell'editor per essere modificata e salvata.
- **Test atletici**: sprint lanciato (solo con fotocellule, radar o video) e Yo-Yo IR1 (soglia dal suo coefficiente di variazione, 4,9%).
- **Richiesta a Claude**: priorità, giorni di campo e partita, durata stimata e controlli aperti della scheda attuale; gli esercizi da evitare non vengono offerti. Le proposte passano dallo stesso controllo di qualità.
- Nessun cambio del formato dei dati: i campi nuovi sono facoltativi.

## 0.18.0

- L’editor e gli import controllano la coerenza delle prescrizioni. L’import JSON conserva i giorni settimanali validi.
- Il dettaglio delle schede e le proposte di Claude condividono i controlli su disponibilità, attrezzatura, tempi espliciti e struttura della seduta.
- La progressione verifica anche la prescrizione attuale e richiede sedute distinte. Una riduzione non propone un carico maggiore di quello usato. Il massimale stimato usa un solo valore per allenamento anche con più voci dello stesso esercizio.
- La richiesta per Claude usa soltanto lo storico selezionato, distingue i giorni dopo un torneo da quelli prima della gara e include sempre indicazioni su recupero, distribuzione e confrontabilità dei test.

## 0.17.0

Grafici del recupero, resoconto della scheda e richiesta a Claude con periodo. Nessun cambio di `FORMATO` né di `DB_VERSION`.

- **Schermata Recupero** (Progressi → «Grafici e giorno per giorno»): un grafico per ogni dato dell'orologio (14 giorni, 30 giorni o 3 mesi) con la tua media (riga tratteggiata) e la tua variazione abituale (fascia ± 1 deviazione standard); sotto, giorno per giorno le tue sensazioni accanto ai numeri dell'orologio (tocca un giorno per scrivere o correggere).
- **Diario del recupero**: il foglio di un giorno mostra i numeri dell'orologio di quel giorno; la card di Oggi ne mostra la riga.
- **Com'è andata la scheda**: dal dettaglio di una scheda, con periodo a scelta (tutto, ultime 8 o 4 settimane): sedute svolte e previste, volume con grafico per settimana, sforzo, come sono cambiati i carichi degli esercizi (prima e ultima seduta, stessa misura), test, carico, recupero e orologio rispetto ai giorni prima, variazioni applicate. Descrive, non dà voti e non dice perché.
- **Cambio di scheda**: «Imposta come attuale» mostra prima com'è andata la scheda che si lascia (si può annullare).
- **Richiesta a Claude**: si sceglie il periodo da analizzare (4, 8, 12 settimane o dalla scheda attuale); due blocchi opzionali «Com'è andata la scheda attuale» e «Recupero e orologio» (solo numeri, mai note né nome, già confrontati con la tua media); nuova regola 18: contesto, mai diagnosi.
- Nuove prove in `tests/resoconto.test.js` e nella prova nel browser; **non verificato su un iPhone vero**.

## 0.16.0

Dati Garmin nella card «Recupero» di Progressi. Nessun cambio di `FORMATO` né di `DB_VERSION`: i giorni stanno nell'archivio `kv` (`garmin-AAAA-MM-GG`) e finiscono nel backup; indirizzo e token del Worker no.

- **Salvataggio**: in Profilo → Collegamento Garmin, «Salva questi giorni nell'app» (e «Aggiorna da Garmin» nella card) conserva per giorno solo numeri misurati: frequenza a riposo, HRV notturna, durata del sonno, stress medio, ricarica della Body Battery. Un record per giorno: riscaricare aggiorna senza duplicare; un valore che manca non cancella quello salvato. Punteggi e testi di interpretazione di Garmin non si salvano.
- **Card «Recupero»**: sotto le sensazioni scritte da te, «Dall'orologio (Garmin)»: per ogni dato la media degli ultimi 7 giorni confrontata con la tua media dei 28 giorni precedenti, in parole («in linea», «più alta», «più bassa») e con una piccola linea. Con pochi giorni lo dice invece di concludere. Nessun giudizio, punteggio di prontezza o indicazione di allenamento.
- «Cancella i dati Garmin salvati» toglie solo i giorni salvati; l'ultimo aggiornamento è indicato.
- Parametri `garmin.*` in `parametri.js` e sezione «Dati dell'orologio» in `docs/PROGRAMMAZIONE.md`.
- **Non verificato su un iPhone vero.**

## 0.15.0

Collegamento Garmin **in prova** (`docs/GARMIN.md`). Nessun cambio di `FORMATO` né di `DB_VERSION`: nessun dato di Garmin viene salvato.

- **Profilo → Collegamento Garmin**: si inseriscono l'indirizzo del Worker Cloudflare (`garmin-worker/`) e il token; il pulsante «Prova» scarica gli ultimi 7 giorni e mostra, per HRV, sonno, stress, Body Battery e frequenza cardiaca, se i dati sono arrivati, i campi trovati e gli errori. «Copia la struttura (senza valori)» permette di condividere la forma dei dati senza dati personali.
- Indirizzo e token restano su questo dispositivo, fuori dal backup; la chiave Garmin resta nel Worker.
- La politica di sicurezza della pagina ammette le chiamate ai Worker (`connect-src 'self' https://*.workers.dev`).
- **Non verificato**: gli endpoint del Worker verso Garmin non sono stati provati con dati veri al momento della scrittura.
- Test: `tests/garmin.test.js`; il vecchio controllo «nessun riferimento a Garmin» è diventato «il browser parla solo con il Worker, nessuna chiave Garmin nel codice».

## 0.14.0

Revisione di interfaccia e usabilità quotidiana. Nessun cambio di `FORMATO` né di `DB_VERSION`: l'unico dato nuovo è l'elenco `preferiti` nelle impostazioni (facoltativo, finisce nel backup; un backup senza l'elenco si importa come prima). Il motore dell'allenamento, i calcoli, i carichi e le progressioni non cambiano.

**Oggi**
- Un solo sistema per aggiungere: il «+» in alto apre il menu con seduta libera, Ultimate, torneo o partita, test e altra attività; la griglia «Registra» in fondo, che ripeteva le stesse quattro azioni, non c'è più. Dove non c'è una seduta da iniziare compare «Registra altro», che apre lo stesso menu.
- Ordine delle sezioni: la seduta di oggi (Inizia/Riprendi sempre in cima), ciò che c'è anche oggi, la settimana, il recupero, i suggerimenti, le attività recenti e i prossimi appuntamenti.
- Pagina più corta: un solo suggerimento in vista (l'altro a richiesta), l'ultima seduta in vista con record e altre sedute dietro «Mostra altro», gare e prossimi giorni in un'unica sezione «Prossimi appuntamenti».

**Catalogo e selettore degli esercizi**
- **Preferiti**: stella su ogni esercizio (anche nella sua scheda), salvata nelle impostazioni e nel backup; vista «Preferiti».
- **Recenti**: gli ultimi 12 esercizi usati nelle sedute, senza duplicati (si ricavano dalle sedute: nessun dato in più).
- Catalogo e selettore (schede, seduta, sostituzioni, test) sono lo stesso componente: ricerca sempre in vista, vista Tutti / Preferiti / Recenti, filtri (tipo, muscoli, categoria, attrezzatura) in un pannello compatto, filtri attivi visibili e azzerabili, conteggio dei risultati. La ricerca per testo vale sempre su tutti gli esercizi.
- **Attrezzatura**: «Con la mia attrezzatura» usa quella indicata nel Profilo. Nasconde solo gli esercizi che richiedono attrezzi tutti assenti, mostra quanti ne ha nascosti (con un tocco si rivedono) e segna «forse serve altra attrezzatura» dove ne manca una parte. Con il profilo vuoto, o con attrezzi che il profilo non permette di indicare, non esclude nulla.

**Progressi**
- «Sto diventando un atleta migliore?» è ora in cima alla pagina, con i conteggi dei test (migliorati, stabili, peggiorati, con protocollo diverso, con un solo risultato, non recenti): solo test registrati, mai un punteggio.
- Quattro numeri del periodo in alto; volume, serie per gruppo, carico e recupero si aprono a richiesta.
- **Confronto tra due periodi** (nuova schermata): ultime 4, 8 o 12 settimane contro le precedenti, oppure date a scelta. Sedute, costanza, serie e volume (anche per gruppo muscolare), carichi degli stessi esercizi (sempre la stessa metrica), test atletici e attività di Ultimate, con differenze assolute e percentuali dove hanno senso, dati mancanti e periodi di lunghezza diversa dichiarati e nessuna conclusione sulle cause.

**Schede, riscaldamento e test**
- Nell'editor delle schede «Sposta su» è disattivato sul primo elemento e «Sposta giù» sull'ultimo, per sedute ed esercizi.
- **Riscaldamento** anche per gli esercizi a tempo e a corpo libero di forza, core e prevenzione (una serie più breve o più leggera); mai per mobilità, condizionamento, pliometria e potenza né per esercizi saltati. Come prima non conta in volume, record, stime e conteggio delle serie.
- **Test atletici**: un solo comando «Registra un risultato» (il «+» in alto, che faceva la stessa cosa, è stato tolto).

**Documentazione**
- `README.md` allineato alla 0.14.0 (descriveva la 0.6).

**Prove**
- Nuovi test in `tests/revisioneUx.test.js`; la prova nel browser apre le sedute libere dal menu «+»; il controllo sulla ricerca senza correzione automatica ora riguarda il componente unico dell'elenco.
- Nessuna prova su un iPhone vero: restano da fare le voci nuove della checklist (`docs/CHECKLIST_IPHONE.md`).

## 0.13.0

Correzioni dal telefono (schermo, cursore, serie) e monitoraggio del carico più preciso. Nessun cambio di `FORMATO` né di `DB_VERSION`: i campi nuovi (`coppia`) sono facoltativi.

**Schermo intero su iPhone**
- **Segnalazione**: con l'app installata la pagina finiva circa 60 px prima del fondo dello schermo, con il contenuto tagliato in modo squadrato e una fascia nera sotto. Le misure dalle schermate (barra a 42 px dal bordo della pagina, titolo alla stessa altezza di una simulazione corretta) dicono che l'area di impaginazione (`innerHeight`) è più corta dello schermo di una quantità pari all'area sicura in alto (59 px su un iPhone con Dynamic Island).
- **Correzione**: solo su iPhone installato (`navigator.standalone`, schermo stretto) l'app misura la differenza (`--fondo-extra`) e l'altezza dello schermo (`--schermo-h`); app, livello dei pannelli e documento arrivano al fondo vero e la barra delle schede, il timer e il timer piccolo si ancorano al bordo vero (`--sab-fix`). Si rimisura a ogni rotazione e ritorno in primo piano. La tastiera si misura dallo stesso fondo.
- **Non verificato su un iPhone vero**: le prove simulano la geometria (sezione 28), non il modo in cui iOS dipinge quella fascia. **Profilo → Informazioni → Schermo** ora mostra le misure (pagina, schermo, area sicura, estensione) per capire a distanza che cosa succede se la fascia resta.

**Cursore della barra delle schede**
- Premendo e trascinando, sulla scheda da cui si parte restava la luce del tocco (un alone a pastiglia) mentre la lente era già altrove. Ora la luce si spegne appena inizia la trascinata; resta una sola pastiglia, che segue il dito.

**Serie di riscaldamento**
- **Perché toglievano serie**: nel pannello della serie c'era un tasto «Riscaldamento» che **trasformava** quella serie di lavoro in riscaldamento: la scheda ne perdeva una. Il tasto non c'è più.
- **Aggiungi riscaldamento** (visibile sotto le serie, e nel menu dell'esercizio): aggiunge una serie in più, **quante ne servono**, ognuna con il suo carico (la nuova parte dai valori dell'ultimo riscaldamento). Stanno in testa all'esercizio, nell'ordine in cui si fanno, e non contano nel volume, nei record né nel conteggio «x/y serie».
- Un riscaldamento messo per sbaglio si riporta tra le serie di lavoro con «Non è un riscaldamento».

**Serie unilaterali**
- **Una serie comprende Dx e Sx insieme**: una riga, un pannello, un solo «Fatta» (e un solo recupero). «Valori diversi per Dx e Sx» mostra i due lati separati (si apre da solo se i valori già differiscono). «Aggiungi serie», «Togli questa serie», «Annulla» e «Segna non fatta» agiscono sulla serie intera. Il conteggio è «1/6 serie» e il riepilogo a fine seduta «2 di 3 serie».
- Nei dati ogni lato resta una riga: volume, record, storico, backup e CSV non cambiano. Le due righe di una serie hanno lo stesso `coppia`; le sedute già iniziate si riconoscono a due a due. Le prescrizioni vecchie (senza «per lato») non cambiano.

**Carico complessivo** (analisi: la maggior parte esisteva già — durata automatica, sforzo della seduta facoltativo, Ultimate/partite/tornei per giornata, grafico palestra + campo, fase dal calendario)
- **Lacuna corretta**: «il carico dello sport è più alto del solito» usava la settimana di calendario, che di lunedì, dopo un fine settimana duro, era ancora vuota. Ora confronta gli **ultimi 7 giorni** con la media dei 3 periodi uguali precedenti (parametri `carico.giorniFinestra`, `carico.finestrePrecedenti`), solo con dati sufficienti. Con pochi dati l'app non conclude e non penalizza.
- **Progressi → Carico registrato**: sotto il grafico la scomposizione «Palestra · Ultimate e gare (di cui stimato …)» e, solo se c'è, la settimana più carica rispetto alle tue settimane precedenti, con le gare vicine. È un confronto, non una soglia di rischio. **Calendario → settimana**: stessa scomposizione.
- Nessuna schermata nuova, nessun dato in più da inserire.

**Garmin**: non integrato. `docs/GARMIN.md` riporta che cosa dice la documentazione ufficiale raggiunta e che cosa non si è potuto verificare (dati di salute inclusi, endpoint, token, regole del browser), e che cosa servirebbe.

**Prove**
- Nuove sezioni della prova da iPhone: 28 (pagina più corta dello schermo) e 29 (serie Dx + Sx e riscaldamento con tocchi veri); la 26 controlla l'assenza dell'alone durante la trascinata. La prova completa verifica due riscaldamenti con carichi diversi e le serie di lavoro intatte. Nuovi test: `tests/lati.test.js`, `tests/caricoTotale.test.js`.
- Sezione 22: dopo «indietro» la prova aspetta il ripristino dell'indirizzo prima di controllarlo (la richiesta compare subito, l'indirizzo un attimo dopo; il controllo è lo stesso).
- Prova completa: se «nessuna animazione con Riduci movimento» fallisce, il messaggio dice quali animazioni sono in corso (su Chromium è comparso una volta in CI, senza riprodursi in locale).

## 0.12.1

Correzione emersa dalle prove su `main` dopo la 0.12.0.

**Ricaricamento da solo alla prima apertura**
- Alla prima apertura l'app installa la sua versione offline, che poi prende la pagina. Su un dispositivo lento questo poteva sembrare un aggiornamento: l'app si ricaricava da sola pochi secondi dopo l'apertura, perdendo ciò che si stava scrivendo (un pannello aperto, un campo compilato).
- Ora si guarda **prima** di registrare se la pagina era già servita da una versione precedente: solo in quel caso si offre «Aggiorna» e, dopo il tocco, si ricarica.
- Un test statico lo verifica (`tests/struttura.test.js`).

**Prove più solide su macchine lente** (nessun controllo indebolito)
- Prova da iPhone, sezione 13: prima di trascinare si aspetta che il pannello sia davvero sotto il dito (un'animazione può restare ferma all'inizio per qualche istante).
- Sezione 7: «±15 s» tiene conto del tempo passato davvero tra le due letture; la tolleranza resta di 1 s.
- Sezione 5: si aspetta la fine della dissolvenza del titolo compatto (al massimo 3 s).
- Quando una sezione fallisce, la prova scrive anche la riga in cui si è fermata.

## 0.12.0

Vetro liquido (Liquid Glass di iOS 26) in tutta l'interfaccia, ripreso dall'app Ultimate Frisbee Stats studiandone il codice: `css/05-liquid-glass.css`, `css/12-vetro-liquido.css`, `js/31a-barra-schede.js`, `js/31-effetti.js`, `js/02-molle-ios.js`. Nessun cambio ai dati né alla programmazione, nessuna libreria nuova.

**Barra delle schede**
- **Capsula di vetro flottante**: galleggia 8 px sopra la barra Home, centrata e lontana dai bordi (anche dalle tacche in orizzontale), con le stesse cinque sezioni di prima.
- **Materiale**:
  - tinta traslucida con riflesso dall'alto;
  - il contenuto che scorre sotto è sfocato, più saturo e un po' più luminoso;
  - luci: filo sul bordo alto, rimbalzo sul basso, frange colorate ai lati, bagliore interno e filo speculare;
  - ombra di profondità.
- **Pastiglia di vetro sotto la scheda attiva**: cambiando sezione scivola con una molla «gel» (si allunga e si schiaccia a metà corsa). Si muove solo con `transform`, senza ricalcolo del layout.
- **Premi e trascina**: tenendo il dito sulla barra e spostandolo, la pastiglia si solleva come una lente e segue il dito, e la scheda sotto il dito si accende. Al rilascio si va lì. Tornando sulla scheda di partenza non cambia nulla. Se il sistema interrompe il gesto, nessun cambio. Il tocco semplice resta un tocco.
- **Barra ridotta**: scorrendo verso il basso restano le sole icone (i nomi restano per VoiceOver); risalendo, vicino alla cima o cambiando schermata torna intera.
- **Contenuto sotto la barra**: in fondo alla pagina c'è lo spazio della barra, quindi l'ultimo elemento non resta coperto.
- **iPhone in orizzontale e iPad**: icona e nome affiancati, barra più larga e più bassa.

**Il resto dell'interfaccia** (solo ciò che galleggia sopra il contenuto)
- **Pannelli dal basso**:
  - vetro flottante, staccato dai bordi e dalla barra Home;
  - angoli di 34 px anche in basso, concentrici con quelli dello schermo;
  - quasi pieni, perché i moduli restino leggibili;
  - con la tastiera aperta poggiano sulla tastiera.
- **Barre in alto e barra della seduta**: barre piene con sfocatura e una sfumatura verso il basso quando il contenuto ci scorre sotto, come lo «scroll edge» di iOS 26.
- **Pulsanti nelle barre e nei pannelli**:
  - «indietro», «+», «Annulla» e «Fine» diventano capsule di vetro;
  - l'azione che conclude («Salva», «Fine») è vetro tinto con il colore d'accento.
- **Avvisi, timer di recupero, pillola del recupero, barra sopra la tastiera e avviso di aggiornamento**: stesso vetro.
- **Controlli segmentati**: capsula con un cursore di vetro che scivola dalla scelta vecchia alla nuova.
- **Pulsanti principali**: vetro tinto, cioè riflesso in alto, filo luminoso e ombra del loro colore.
- **Luce al tocco**: sui pulsanti una luce parte dal punto toccato, come riscontro immediato.
- **Restano superfici piene**: card, celle, esercizi, dati e grafici.

**Movimento**
- **Molle stile iOS**: curve `linear()` calcolate dalla fisica di una molla (come SwiftUI), con una cubic-bezier di riserva dove `linear()` non c'è. Il movimento fa quasi tutto nei primi 150 ms e poi si assesta. La coda della molla della pastiglia arriva a circa 550 ms, come in Ultimate Frisbee Stats, ma non blocca nessuna interazione.
- **Riduci movimento**: niente scivolamenti, niente deformazioni né transizioni.

**Accessibilità e compatibilità**
- **Riduci trasparenza**, **Aumenta contrasto** o un browser senza `backdrop-filter`: le superfici di vetro tornano piene e leggibili, senza sfocature.
- **Niente rifrazione con filtro SVG**: in Ultimate Frisbee Stats c'è solo su Chromium; WebKit non la applica, quindi su iPhone non si vedrebbe.

**Fascia nera in fondo**
- Resta la correzione di 0.11.0: l'app dipinge il proprio sfondo e tutto ciò che sta oltre l'app ha il colore della pagina.
- Con la barra flottante, sotto e attorno alla capsula c'è la pagina. L'estensione «sotto la barra» della 0.11.0 è stata tolta: con la capsula sospesa avrebbe dipinto una striscia del colore della barra sotto di lei.
- La prova sui pixel (sezione 21) ora verifica che nella fascia scoperta ci sia lo sfondo della pagina sia con la barra sia senza.

**Prove**
- Nuove sezioni della prova da iPhone:
  - 26: capsula, materiale, pastiglia che scivola, premi e trascina con rilascio, interruzione e ritorno, click ignorato dopo il trascinamento, barra ridotta, ultimo contenuto sopra la barra, movimento ridotto;
  - 27: pannelli flottanti, avvisi e timer in vetro, card piene, luce al tocco, cursore dei segmentati, «indietro» in vetro, contrasto alto, movimento ridotto.
- Il controllo condiviso delle barre ora verifica che la barra delle schede galleggi al suo posto, invece di toccare il fondo.
- `npm run test:browser:ci` ora usa davvero i caratteri di GitHub: con il percorso relativo la configurazione dei caratteri non veniva letta e la prova locale usava caratteri più stretti.
- Così è emerso che con caratteri più larghi «Allenamento» si tagliava nella barra con icona e nome affiancati (tablet, computer, iPhone in orizzontale). Correzioni:
  - barra più larga in quella disposizione (fino a 680 px);
  - etichette a peso 500, come in iOS;
  - negli iPhone piccoli in orizzontale, icona e nome più compatti;
  - ridotta, la barra mostra solo le icone, come sul telefono.
- Con caratteri larghi e testo grande a 320 px:
  - il pulsante del recupero nella barra della seduta non si restringe più sotto i 40 px (i pulsanti tondi non si comprimono);
  - nella settimana del calendario «Apri» va a capo invece di far scorrere la pagina di lato.

## 0.11.0

Revisione completa per iPhone: fascia nera in fondo allo schermo, navigazione con modifiche non salvate, doppio tocco e salvataggi in seduta, piccoli difetti visivi. Nessun cambio ai dati né alla programmazione (archivio versione 4, backup formato 4). Nessuna libreria nuova.

**Fascia nera in fondo allo schermo**
- **Causa**: nel tema scuro lo sfondo della pagina (`--bg`) è nero puro, mentre la barra delle schede è grigio scuro traslucido. Su iPhone l'area visibile può scendere oltre l'app: iOS a volte lascia la vista spostata dopo aver chiuso la tastiera, e con l'app installata l'area della pagina può risultare più corta dello schermo. In quei casi sotto la barra delle schede restava scoperto lo sfondo nero della pagina, cioè una fascia nera. Il tentativo precedente colorava `html` come la barra, ma il nero del `body` lo copriva; senza barra (seduta, moduli) dava invece una fascia grigia sotto una pagina nera. La prova lo misura sui pixel: sul codice di 0.10.0, sotto la barra c'era `0,0,0`.
- **Correzione**:
  - l'app dipinge il proprio sfondo;
  - la barra delle schede continua sotto il proprio bordo con il suo colore;
  - lo sfondo oltre l'app segue ciò che sta in fondo: la barra quando c'è, la pagina quando non c'è;
  - con l'app installata l'app occupa almeno l'altezza intera dello schermo (`100lvh`, solo installata: in Safari la barra finirebbe sotto quelle del browser);
  - la vista si riallinea anche quando è spostata solo la `visualViewport` (mai con la tastiera aperta né con lo zoom a due dita).
- **Barra Home**: sugli schermi senza barra delle schede (seduta, moduli) il fondo della pagina ora tiene conto dell'area sicura, e l'ultimo pulsante non finisce più dentro la zona della barra Home.

**Pannelli e navigazione**
- **Cambio di schermata con modifiche non salvate** (tasto «indietro» di Safari, link, gesto): prima la schermata cambiava e il pannello restava sopra quella nuova. Ora la schermata non cambia e l'app chiede «Scartare le modifiche?». Con «Continua a modificare» si resta nel pannello con quanto scritto; con «Scarta» si arriva alla destinazione. Il passo nella cronologia viene annullato nel verso giusto (indietro, avanti o voce nuova), senza lasciare voci doppie.
- **Una sola richiesta di conferma**: Esc, tocco sullo sfondo e cambio di schermata insieme non ne aprono due. Una domanda già aperta non si chiude da sola: vale la sua risposta.
- **Gesti durante le animazioni**: trascinando un pannello mentre entra, o una schermata appena arrivata con il gesto «indietro», l'animazione d'entrata finisce subito e l'elemento segue il dito invece di saltare.

**Seduta**
- **Doppio tocco su «Fatta»**: il secondo tocco cadeva sul pannello nuovo e segnava fatta anche la serie dopo, oppure riapriva la serie appena fatta. Ora si ignora un secondo tocco entro 400 ms nello stesso punto, se nel frattempo non c'è stata nessun'altra azione: un «Fatta» dopo aver scritto il carico, toccato +, o su un altro esercizio (superset) resta valido.
- **Salvataggio fallito**: «Termina → Salva» diceva «Seduta salvata» anche se la scrittura non era riuscita. Ora dice «Non sono riuscito a salvare: riprova» e la schermata mostra lo stato vero dell'archivio.
- **Uscita e rientro immediati**: la seduta si rilegge solo dopo le scritture ancora in coda, così una scrittura successiva non cancella quella in corso.
- **Avviso della fase** («Settimana di gara», «Gara vicina»…): il titolo compariva due volte («Settimana di gara: Settimana di gara: …»), qui e in Progressione. In seduta si legge solo la prima frase, il resto dietro «Dettagli»: non spinge più gli esercizi di sei righe in basso.

**Usabilità su iPhone durante l'allenamento**
- **Schermo sempre acceso durante la seduta**: tra una serie e l'altra il blocco automatico di iPhone spegneva lo schermo e bisognava sbloccarlo a ogni serie. Ora, mentre la seduta è aperta, il telefono non si blocca. Lo schermo torna a bloccarsi uscendo dalla seduta o chiudendola, e la richiesta si rinnova al ritorno in primo piano. Si può spegnere in Profilo → Impostazioni → «Schermo sempre acceso». Funziona dove il browser lo consente (Safari da iOS 16.4, app sulla schermata Home da iOS 18.4); altrove non succede nulla e l'impostazione lo dice.
- **Barra «Chiudi · Fatta» sopra la tastiera**: il tastierino numerico di iPhone non ha il tasto «Fine», e con la tastiera aperta «Fatta» restava sotto di lei (su un iPhone 14 in Safari restano circa 130 px visibili tra la barra della seduta e la tastiera). Ora, scrivendo carico, ripetizioni o durata, sopra la tastiera compare una barra con «Chiudi» e «Fatta». «Fatta» conclude la serie con il valore appena scritto, «Chiudi» conferma il valore e toglie la tastiera.
- **Ricerca degli esercizi**: tastiera con il tasto «Cerca», senza correzione automatica né maiuscole automatiche, che su iPhone storpiavano i nomi degli esercizi.

**Piccoli difetti**
- A 320 px le etichette della barra in basso si toccavano («CalendarioAllenamento»): passano a 10 px, come nelle app di iOS.
- A 320 px i giorni della settimana nell'editor della scheda erano cerchi da 31 px: ora sono pulsanti alti 44 px, larghi quanto lo spazio.
- Le prescrizioni senza ripetizioni si leggevano «3 × ?»: ora «3 serie».
- **Testo grande su schermo stretto**: nelle righe delle liste lo stato a destra («In programma») schiacciava il titolo, che si spezzava a metà parola («Sed/uta B»). Ora il titolo tiene sempre lo spazio minimo; se non basta, valore, stato e freccia vanno insieme sulla riga sotto, allineati a destra, come in iOS. Con il testo normale non cambia nulla.
- **Pulsante «indietro» con un nome troppo lungo per lo spazio** (320 px, testo grande): resta la freccia, larga 44 px, con il nome completo per VoiceOver, invece di un nome tagliato.

**Prove**
- Prova da iPhone, nuove sezioni:
  - fondo dello schermo verificato sui colori veri dello screenshot (tema scuro e chiaro, con e senza barra);
  - barra Home libera nelle schermate senza barra;
  - riallineamento della vista;
  - cambio di schermata con modifiche non salvate (link, «indietro», Esc);
  - doppio tocco su «Fatta», tocchi rapidi con uscita immediata, archivio che non scrive, avviso della fase.
- Schermate anche a 402 px (iPhone 17) e su iPad. A 320 px con testo normale e grande si controllano tutte le 24 schermate dell'app.
- Altre sezioni nuove della prova da iPhone: schermo acceso durante la seduta (con un blocco schermo finto che conta richieste e rilasci) e barra sopra la tastiera (posizione, bersagli di 44 px, valore salvato con «Fatta» e con «Chiudi», barra tolta uscendo dalla seduta).
- `docs/CHECKLIST_IPHONE.md` aggiornata: fascia inferiore, navigazione con modifiche non salvate, schermo acceso, barra sopra la tastiera, tastiera della ricerca.

## 0.10.0

Revisione di rifinitura dopo il restyling: gesti più affidabili, timer che regge la sospensione dell'app, seduta più chiara, Oggi più diretta. Nessun cambio ai dati né alla programmazione (archivio versione 4, backup formato 4). Nessuna libreria nuova.

**Difetti corretti** (trovati con prove in WebKit, non solo letti nel codice)
- **Pannelli trascinabili**: con un secondo dito durante il trascinamento il pannello restava spostato a metà e lo stato interno si perdeva. Ora torna al suo posto e il gesto successivo parte da zero. Il rilascio di un dito mentre un altro è ancora a contatto non conclude più nulla.
- **`pointercancel`** (mouse e penna): il pannello non tornava al suo posto e i listener sul documento restavano attivi, tanto che un movimento successivo poteva chiuderlo. Ora si annulla e si pulisce, anche se il pannello si chiude mentre si trascina.
- **Gesto «indietro» dal bordo**: stessa gestione del secondo dito; quando riesce, la schermata esce di lato dal punto in cui il dito l'ha lasciata invece di tornare al centro per poi rientrare (scatto visibile). Se la pagina non cambia, torna al suo posto.
- **Doppio tocco su «+»** (e sugli altri pulsanti che aprono un pannello): il secondo tocco cadeva sullo sfondo appena comparso e richiudeva il pannello. Un tocco sullo sfondo nei primi 350 ms viene ignorato.
- **Cambio di schermata con un pannello aperto** (tasto «indietro» di Safari): il pannello della schermata vecchia restava sopra quella nuova. Ora si chiude; se contiene modifiche non salvate resta aperto e chiede prima di scartarle.
- **Barra dei pannelli con testo grande su 320 px**: «Annulla», il titolo e «Salva» si sovrapponevano. Ora i lati prendono lo spazio che serve e il titolo si accorcia con i puntini.
- **Valore scritto e non confermato in seduta**: se iOS sospendeva l'app con la tastiera aperta (schermo bloccato, cambio di app) il carico o le ripetizioni appena scritti potevano andare persi. Ora si salvano quando l'app esce dal primo piano.

**Timer e sospensione**
- Il recupero e il tempo di seduta si ricalcolano **subito** al ritorno in primo piano (`visibilitychange`, `pageshow`), senza aspettare il prossimo giro del timer; vale anche per la pillola fuori dalla seduta. Il tempo si è sempre calcolato dagli orari salvati (mai dal numero di tick), e resta così. Nessun timer duplicato cambiando schermata (verificato contando i timer attivi). L'app non promette notifiche in background: una PWA su iPhone non può garantirle.

**Seduta**
- **Riga «Ora: esercizio · serie X di Y»** nella barra in alto: dice sempre che cosa fare adesso e, toccata, porta alla serie attiva. Con tutto fatto diventa «Tutte le serie fatte». Si nasconde sugli schermi bassi (sotto i 600 px di altezza).
- **Pulsante del recupero nella barra** (cronometro): avvia il recupero senza passare dal menu dell'esercizio; sparisce mentre il timer corre.
- In orizzontale la barra della seduta non resta fissa (occupava metà dell'altezza).

**Oggi**
- La seduta prevista (o «Riprendi») è sempre il primo blocco: gli avvisi di backup e di installazione sulla Home passano dopo «Questa settimana». L'errore «archivio non disponibile» resta in cima perché dice che i dati non vengono conservati.

**Prove**
- **WebKit è il motore principale** (`npm run test:browser`, `test:iphone`, `test:aggiornamento` ora usano WebKit); Chromium è secondario (`test:browser:chromium`, `test:iphone:chromium`, `test:aggiornamento:chromium`). In CI WebKit gira a ogni modifica; Chromium dopo l'unione in main, ogni lunedì, a richiesta e sulle pull request con l'etichetta `test-chromium`.
- Nuove sezioni della prova da iPhone: secondo dito, `pointercancel`, dito fuori dal componente, listener non duplicati (contati su `document` e `window`), doppio tocco, aperture rapide, navigazione con un pannello aperto, timer dopo la sospensione (orologio finto), nessun timer duplicato, navigazione durante la seduta, riga «Ora», recupero rapido, salvataggio dei campi in sospeso, ordine di Oggi, movimento ridotto, 320 px con testo normale e grande, seduta in orizzontale.
- `docs/CHECKLIST_IPHONE.md`: che cosa va provato a mano su un iPhone vero, voce per voce.

## 0.9.1

Seconda prova nel browser con il motore WebKit (quello di Safari), accanto a Chromium, e una correzione trovata proprio da quella prova. Nessun cambio ai dati.

- **Gesto interrotto dal sistema (`touchcancel`)**: se iOS interrompe il dito a metà (una chiamata, il centro di controllo, un gesto di sistema), un pannello trascinato oltre la soglia non si chiude più e il gesto «indietro» dal bordo non cambia più schermata: pannello e schermata tornano al loro posto. Prima l'interruzione veniva trattata come un dito alzato.
- **Prova nel browser con due motori, risultati separati**: `npm run test:browser:chromium` e `npm run test:browser:webkit` eseguono la stessa prova completa; in CI girano in due lavori distinti («browser» per Chromium, «browser-webkit» per WebKit).
- **Nuova prova «da iPhone»** (`npm run test:iphone:webkit` e `test:iphone:chromium`): profili iPhone reali di Playwright (iPhone SE, 14, 15 Pro Max e 14 in orizzontale) con viewport, tocco e scala dello schermo; navigazione, gesti, `touchcancel`, pannelli trascinabili, tastiera, timer di recupero, completamento delle serie, area sicura, scorrimento, finestre, tema chiaro/scuro/automatico; screenshot di tutte le schermate principali nei due temi, con controllo di scorrimento orizzontale, sovrapposizioni, testi tagliati e contenuti coperti dalla barra.
- **Limiti dichiarati**: WebKit di Playwright è il motore di Safari, non Safari né un iPhone fisico. Gesti, tastiera e area sicura sono simulati (eventi touch sintetici, `visualViewport` finta, variabili `--sat/--sab/--sal/--sar` impostate a mano): verificano che l'app usi quei valori, non il comportamento di iOS.
- I controlli di impaginazione della prova nel browser sono ora in un modulo condiviso (`tools/controlli-layout.cjs`), con gli stessi criteri di prima. Gli errori della console dicono in quale sezione sono comparsi.
- Nella prova completa su WebKit l'unico errore ammesso è l'`InvalidStateError … connection is closing` che compare quando la prova cancella di proposito l'archivio (sezione 10); ogni altro errore resta un fallimento. Nel recupero offline di WebKit si spegne il server locale invece della rete del contesto (limite di Playwright con il service worker).

## 0.9.0

Sistema grafico consolidato: le schermate usano tutte la stessa scala di testi, spaziature, angoli e colori. Nessun cambio ai dati né alle funzioni.

- **Testi in una scala sola** (come gli stili di testo di iPhone): titolo grande, titolo, intestazione, testo, nota, didascalia. Prima c'erano 12 grandezze diverse, più altre scritte a mano nelle schermate. Le etichette più piccole (11 px, per esempio «KG» e «RPE» nel pannello della serie) passano a 12.
- **Su iPhone i testi seguono la dimensione scelta nelle Impostazioni** (Schermo e luminosità → Dimensioni testo), entro limiti che non rompono l'impaginazione. I campi restano sempre almeno a 16 px, così iPhone non ingrandisce la pagina quando li tocchi. Da provare su un iPhone vero: il browser di prova non lo simula.
- **Spaziature dalla scala 4 · 8 · 12 · 16 · 24 · 32**: circa 170 stili scritti a mano nelle schermate sono diventati classi della scala; quelli rimasti usano i token. Le distanze tra gli elementi sono uguali in tutta l'app.
- **Angoli in quattro misure** (piccolo, medio, grande, pillola) invece di dieci.
- **Colori fissi diventati token**: fondo dei pannelli nel tema scuro, spunte verdi, manopola degli interruttori, selettore attivo nel tema chiaro.
- **Intestazione delle card in un solo componente** (`cardHead`): icona, titolo e dato a destra uguali in ogni schermata.
- **Una prova impedisce di tornare indietro**: niente grandezze di testo, raggi o colori fuori scala nel CSS e niente pixel scritti a mano per spaziature e testi nelle schermate.
- Calendario a 320 px: caselle dei giorni un po' più larghe da toccare.
- La barra in basso, i controlli segmentati e i testi dei grafici non crescono con la dimensione del testo (come su iPhone): altrimenti non starebbero in una riga. La prova nel browser ora controlla l'app anche con il testo più piccolo e più grande ammessi (15 e 23 px di base) e che i campi restino sempre almeno a 16 px.

## 0.8.0

Revisione dell'interfaccia: più rapida da usare durante l'allenamento e più naturale su iPhone. Nessun dato cambia formato (archivio versione 4, backup formato 4) e nessuna libreria nuova: animazioni e gesti sono fatti con CSS e con le funzioni del browser.

**Seduta**
- **Annulla dopo «Fatta»**: un tocco sbagliato si recupera subito dall'avviso; la serie torna da fare e il recupero appena partito si ferma.
- **Pannello della serie più leggero**: carico, ripetizioni, sforzo e «Fatta» restano in vista; nota, disagio e riscaldamento stanno dietro un tocco (si aprono da soli se la serie ne ha già uno).
- **Riscaldamento riconoscibile anche dalla forma**: riga con contorno tratteggiato, non solo la lettera «R».
- **Timer di recupero più chiaro**: una linea che si riempie e l'esercizio che viene dopo. Se si esce dalla seduta mentre il timer corre, una pillola in basso tiene il tempo e riporta alla seduta con un tocco.
- **Fine seduta**: «Previsto e svolto» esercizio per esercizio, con stato a parole e con la forma.
- Piccolo segno di conferma quando una serie è fatta e, dove il telefono lo permette, un leggero tocco.

**Navigazione e pannelli**
- **Le schermate si muovono nel verso giusto**: andando avanti arrivano da destra, tornando indietro da sinistra, cambiando sezione in dissolvenza.
- **Tornando indietro si ritrova il punto** in cui si era in una lista.
- **Toccare la sezione in cui si è** (in basso) riporta in cima.
- **Gesto «indietro» dal bordo sinistro** con l'app installata sulla schermata Home (in Safari c'è già quello del sistema).
- **I pannelli dal basso si chiudono trascinandoli** verso il basso (dalla maniglia, dalla barra o dal contenuto già in cima) e scendono invece di sparire. Se ci sono modifiche non salvate, il pannello torna su e chiede.
- **Con la tastiera aperta** i pannelli restano sopra la tastiera.
- Lo scheletro di caricamento compare solo se il caricamento è lento (prima lampeggiava a ogni cambio di schermata).

**Oggi**
- Ordine per importanza: prima il prossimo allenamento, poi le altre cose di oggi, la settimana, i **progressi recenti** (nuovi record di carico misurati), il **prossimo impegno sportivo** con i giorni che mancano, il recupero.
- Il «+» in alto apre un menu (seduta libera, allenamento di Ultimate, torneo o partita, test, altra attività).

**Progressi e grafici**
- Il periodo si sceglie con pillole a parole («Settimana», «Mese», «6 mesi», «Anno») invece di lettere, e non sembra più una seconda barra di sezioni.
- Grafici e anelli si animano solo arrivando sulla schermata, non a ogni aggiornamento; le etichette ai bordi dei grafici non vengono più tagliate.

**Altro**
- Spostando un esercizio o una seduta nell'editor della scheda gli elementi scivolano al loro posto.
- Gli avvisi brevi non vanno più a capo a metà schermo e non scivolano di lato quando compaiono.
- **Riduci movimento** (impostazione del telefono): nessuna animazione, in nessuna parte dell'app.

Non verificabile senza un iPhone vero: il leggero tocco (funziona solo da iOS 18 in poi), il gesto dal bordo e la posizione con la tastiera; sono provati in Chromium solo per quello che Chromium può simulare.

## 0.7.0

**Superset**, ma solo tra esercizi che ha senso abbinare. Dati e backup precedenti restano compatibili (archivio versione 4, backup formato 4: il campo `abbinato` è facoltativo).

- **Che cos'è**: due esercizi uno dopo l'altro (una serie del primo, una del secondo) con **un solo recupero** a fine giro. Non è la regola: un esercizio alla volta resta il modo normale e l'app non propone mai superset da sola.
- **Quali sì e quali no**: nessuna ricerca fornita parla di superset, quindi le regole sono **scelte prudenti dell'app**, dichiarate come tali ([`docs/PROGRAMMAZIONE.md`](PROGRAMMAZIONE.md)). Mai salti, potenza o condizionamento; mai due lavori impegnativi (salvo spinta e tirata complementari); mai lo stesso gruppo o movimento; mai due lavori che impegnano molto la presa; mai core pesante dopo squat o stacco; solo coppie. Sì, per esempio, trazioni con mobilità dell'anca o panca con manubri con rematore.
- **Editor della scheda**: nella finestra di un esercizio compare «Superset con…» solo se la coppia è compatibile (altrimenti si legge il perché no). Dopo ogni spostamento, aggiunta, rimozione o cambio di recupero la coppia si ricontrolla e, se non regge più, si scioglie con un avviso.
- **In seduta**: le serie si alternano tra i due esercizi, il recupero parte solo a fine giro (il più lungo dei due), un'etichetta «Superset» e la scritta «Poi: …, senza recupero». Se uno dei due è saltato o sostituito con uno non compatibile, l'altro si fa da solo.
- **Chiedi a Claude e importazione**: la richiesta spiega che i superset sono l'eccezione e a quali condizioni; la risposta può indicare `pairedWithPrevious`. Le coppie valide si tengono, le altre si tolgono **senza bloccare la proposta**, con un avviso. La proposta mostra i superset prima dell'approvazione.
- **Variazioni motivate**: se la sostituzione di un esercizio rende impossibile una coppia, il superset si scioglie e lo si dice.

## 0.6.1

Le ricerche integrative (Consensus e Perplexity, due giri di richieste) entrano nella base di conoscenze e correggono alcune soglie. Dati e backup restano compatibili.

- **Nuovo documento di partenza** `docs/kit/04_ricerche_integrative.md`: forza e volume, pliometria, mantenimento in stagione, RPE/RIR e stime del massimale, progressione e stallo, taper e recupero, affidabilità dei test, infortuni e prevenzione, richieste fisiche e tornei dell'Ultimate, sonno e nutrizione, programmi pubblicati. Dove le ricerche hanno scritto «Non trovato» resta una lacuna dichiarata.
- **Base metodologica da 19 a 31 punti** (MB20–MB31), citabili da Claude nelle schede con la loro fonte e il loro livello di evidenza; un test verifica che ogni punto corrisponda al documento.
- **Soglie corrette con le fonti**:
  - serie dei lavori principali: sotto le 2 serie (prima 3) compare la nota «poche serie», perché per la forza 2–3 serie per esercizio bastano e 4–6 non risultano superiori;
  - contatti pliometrici: la segnalazione parte da 80 a seduta (prima 40); le ricerche non stabiliscono un numero ottimale e più salti non danno effetti maggiori;
  - **test atletici**: «stabile» non è più un 2,5% uguale per tutti: il CMJ usa il suo coefficiente di variazione (5,8%), lo sprint 10 e 20 m con fotocellule la variazione minima rilevabile (0,044 e 0,057 s); per gli altri test resta una soglia di partenza dichiarata non validata. Due test a meno di 7 giorni si segnalano.
- **Nuovo test «RSI da drop jump»** per la reattività, con l'avviso che i protocolli di RSI non sono confrontabili; il CMJ ricorda che i tappetini tipo Just Jump danno valori più alti.
- **Settimana di gara e dopo il torneo**: le indicazioni dicono di evitare forza pesante e salti intensi nelle 48 ore prima della gara (la pratica più comune tra i tecnici, non una regola dimostrata per l'Ultimate) e che dopo una gara il recupero completo può richiedere più di 72 ore.
- **Carico e rischio di infortuni**: le segnalazioni sul volume o sul carico sportivo molto più alto del solito dicono che non sono indicatori validati del rischio di infortunio (il rapporto acuto/cronico è contestato).
- **Chiedi a Claude**: la richiesta ricorda che 2–3 serie per esercizio principale possono bastare, che non esiste un volume ottimale dimostrato per atleti di Ultimate e che si evita la forza pesante nelle 48 ore prima di una gara.

## 0.6.0

Programmazione adattiva: l'app non si limita a registrare, ma propone carichi, progressioni e variazioni **dai dati reali**, con il perché, e lascia sempre l'ultima parola a te. Dati e backup precedenti restano compatibili (archivio versione 4, backup formato 4: i nuovi campi sono tutti facoltativi). Come decide: [`docs/PROGRAMMAZIONE.md`](PROGRAMMAZIONE.md).

**Serie e volume**
- **Riscaldamento**: una serie si può segnare «Riscaldamento» (o aggiungerla dal menu dell'esercizio). Non conta mai come lavoro: né nelle serie fatte, né nel volume, né nei record, né nelle stime, né nel carico riproposto; il CSV ha una colonna apposta.
- **Serie per lato**: nei lavori unilaterali le serie delle prescrizioni nuove sono per lato (3 serie = 3 per gamba = 6 righe, Dx e Sx a turno). Le schede scritte prima restano com'erano (contano le righe).
- **Volume**: nella scheda, il volume della settimana tipo per gruppo muscolare (serie dirette e indirette separate, mai sommate), per capacità e i contatti pliometrici e, per la scheda attuale, la settimana scorsa gruppo per gruppo (svolte e previste a confronto); in Progressi le serie di lavoro per gruppo muscolare del periodo. Controlli informativi: troppi esercizi simili, salti dopo la forza pesante, contatti alti, serie dei principali fuori dalla fascia 3–5, capacità senza lavoro diretto, salto brusco del volume, forza pesante per le gambe nello stesso giorno di un allenamento di Ultimate.

**Massimali e carichi**
- **Testato, stimato, ultimo usato**: tre cose distinte, sempre con data e affidabilità (pagina dell'esercizio e «Perché?» in seduta). Conta la fonte più recente e affidabile; una nuova prova di forza aggiorna i carichi suggeriti; nulla è definitivo.
- **Stima più accurata**: la stima del massimale tiene conto delle ripetizioni in riserva (RPE o RIR) e usa la mediana delle ultime 3 sedute, quindi una serie anomala non la sposta. **Attenzione, i valori cambiano**: le serie con RPE o RIR registrati danno una stima più alta di prima (per esempio 100 × 5 a RPE 8: da 116,7 a 123,3 kg), le serie lontane dal cedimento (RPE 6 o meno) non entrano più nella stima e il riscaldamento non conta. Senza RPE o RIR il valore è quello di prima.
- **Carico proposto in seduta**: dal massimale e dalla prescrizione (RPE obiettivo), arrotondato al salto reale dell'attrezzo; oppure, dalle ultime sedute, «Prova 102,5 kg». Si applica con un tocco e mai da solo: il carico di partenza resta l'ultimo che hai scritto. Ciò che è stato proposto si salva nella seduta.

**Progressione e continuità**
- **Rivedi la progressione** (nella scheda): per ogni esercizio sali, resta, scendi, varia o chiedi, solo dal lavoro svolto: servono almeno 2 sedute coerenti, tutte le serie al massimo della fascia e sforzo registrato non oltre l'obiettivo. Mai un aumento a ogni seduta, mai dopo una sola seduta.
- **Continuità**: ogni esercizio ha un ruolo (principale, potenza, prevenzione, complementare, mobilità). Principale, potenza e prevenzione restano stabili e si cambiano solo con un motivo concreto; ogni variazione applicata crea una **nuova versione** con il registro del perché e non tocca le sedute già svolte.
- **Calendario**: avvicinamento, settimana di gara, torneo in corso (con il carico reale di ogni giornata) e rientro dopo il torneo fermano gli aumenti e danno indicazioni qualitative, senza durate o percentuali fisse. Lo stesso con sforzo percepito molto alto o carico sportivo molto più alto del solito.

**Catalogo**: ogni esercizio, per l'Ultimate o generale, ha la sua proposta di partenza (serie, ripetizioni o durata, RPE dove ha senso, recupero) con la fonte (documento di partenza o orientativa) e il suo ruolo. Aggiunti solo tre esercizi, dove il documento di partenza mostrava lacune vere: salto in lungo su una gamba e bounding (potenza orizzontale) e atterraggio da un gradino (frenata, tappa prima del depth jump). Gli altri esercizi che il documento elenca sono già coperti.

**Prestazione atletica**: «Sto diventando un atleta migliore?» confronta i test dello stesso tipo, lato e protocollo tra periodi, con forza relativa al peso, forza stimata dalle sedute, differenza tra i lati e costanza, senza dire che una cosa causa l'altra e dicendo che cosa l'app non misura.

**Chiedi a Claude**: la richiesta include riferimenti di carico (testato, stimato, ultimo, con data e affidabilità), volume settimanale e fase del calendario; le regole chiedono continuità, carichi solo con dati sufficienti e serie per lato. L'app controlla che un esercizio principale tolto o sostituito sia spiegato.

**Tecnica**: tutte le soglie sono in `parametri.js`, ognuna con la provenienza (documento di partenza, scelta applicata o regola del progetto) e descritta in `docs/PROGRAMMAZIONE.md` (un test lo verifica); nuovi test su stime, carichi, volume, progressione, fase, prestazione, scenario di 8 settimane, backup e schede precedenti.

## 0.5.0

- **Catalogo esteso**: 60 esercizi in più per chi vuole allenarsi anche oltre la preparazione per l'Ultimate. Schiena (rematori, pulley, trazioni supine, pullover, scrollate, estensioni), bicipiti (curl con bilanciere, manubri, martello, panca inclinata, Scott, cavi, concentrato, inverso, polsi), tricipiti (pushdown, sopra la testa, French press, panca presa stretta, dip), spalle (military press, Arnold press, alzate laterali e posteriori), petto (panca piana e inclinata, croci, chest press), gambe e glutei (leg press, leg extension, step-up, split squat, stacco sumo, ponte), core e mobilità.
- **Ogni esercizio ha il suo contesto**: muscoli coinvolti, come si esegue, errori comuni, quando fermarsi, cautele dove servono, versioni più facili e più difficili, esercizi equivalenti e **«Come proporlo»**: serie, ripetizioni o durata, sforzo e recupero di partenza con una nota su dove metterlo nella seduta. Quando aggiungi l'esercizio a una scheda, si parte da quei valori (modificabili).
- **Gli esercizi per l'Ultimate restano distinti** (nucleo originale, scelto dai documenti di partenza): nell'elenco c'è il filtro «Per l'Ultimate / Generali» e nella richiesta a Claude gli esercizi generali **non sono inclusi di default** (interruttore «Anche esercizi generali»), così le schede restano specifiche per l'Ultimate.
- **Trovare gli esercizi**: ricerca anche per muscolo («bicipiti», «dorsali») e per gruppo; filtri per gruppo muscolare (gambe, schiena, petto, spalle, braccia, core, corpo intero) nell'elenco e nel selettore delle schede; nuovo attrezzo «Parallele» e nuovi movimenti (bicipiti, tricipiti, alzate, aperture, avambracci); gruppo muscolare anche negli esercizi personali.
- Trazioni supine e dip alle parallele usano il peso corporeo automatico come le trazioni.
- Test del catalogo: dati coerenti, relazioni tra esercizi esistenti, contesto completo per ogni esercizio generale, copertura dei gruppi richiesti, ricerca e prescrizione di partenza.

## 0.4.1

- **Schede attaccate**: la scheda «Come stai oggi?» era attaccata a «Questa settimana». Ora i blocchi uno sotto l'altro (schede, liste, avvisi) hanno sempre lo stesso respiro e non si toccano mai.
- **Pesi riproposti**: in una seduta, dopo aver segnato «Fatta» una serie con un peso, le serie ancora da fare partono da quel peso (se non l'hai già scelto tu). Nell'allenamento dopo, ogni esercizio riparte dall'ultimo peso usato, anche da seduta libera o con «Aggiungi esercizio»; la prima volta resta vuoto. Il peso proposto si adegua se cambia nelle serie precedenti; uno scritto da te non si tocca; il peso corporeo automatico non si ripropone come carico.
- **Prova nel browser**: nuovo controllo che segnala schede attaccate, pulsanti e campi che si coprono e pulsanti troppo vicini nella stessa riga; nuova prova dei pesi riproposti.

## 0.4.0

Revisione di affidabilità dei dati, tornei per giornata, interfaccia e nuove funzioni. I dati e i backup precedenti restano compatibili (archivio versione 4, backup formato 4).

**Correzioni**
- **Durata delle sedute riaperte**: conta solo il tempo in cui la seduta è stata aperta. Le pause tra chiusura e riapertura non si contano, le riaperture successive si sommano e una correzione fatta a mano diventa la nuova base. Il carico allenante (RPE × minuti) usa la durata effettiva.
- **Sostituire un esercizio con serie già svolte**: le serie fatte restano all'esercizio originale (la sua prescrizione scende a quelle svolte), il nuovo esercizio prevede solo le serie rimaste e i totali previste/svolte/mancanti tornano corretti. Se tutte le serie sono già fatte non c'è nulla da sostituire e l'app lo spiega.
- **Peso corporeo**: il peso corporeo automatico non è più un carico nei record, nei massimali stimati e nei confronti; il valore copiato dalla volta precedente non diventa un carico scritto; un carico scritto su esercizi come le trazioni è dichiarato «carico totale» e ricorda il peso di quel giorno.
- **Grafici e andamenti**: una sola metrica per serie (un massimale stimato non si confronta più con un carico massimo, né un carico con le ripetizioni); etichette chiare sul tipo di valore.
- **Profilo**: i limiti (età, altezza, peso, giorni, durata) sono applicati nel core; virgole e punti accettati; numeri negativi, lettere, esponenti e valori fuori intervallo bloccati con il messaggio accanto al campo.
- **Cambio data di una seduta**: la seduta resta collegata alla seduta prevista (`plannedDate`) e non diventa un allenamento in più; la costanza non cala.
- **Scritture su più record** (cambio scheda attuale, approvazione di una proposta, nuova versione, profilo): un'unica transazione, ripetibili senza duplicati; all'avvio un controllo ripara eventuali schede attuali doppie o versioni attive mancanti.

**Tornei**
- Registrazione per giornata: partite, durata complessiva del gioco, RPE e note, tutto facoltativo. Il carico è la somma dei carichi reali delle giornate; un torneo registrato in un unico blocco (versioni precedenti) continua a funzionare ed è dichiarato «ripartito in parti uguali (stima)».

**Interfaccia**
- Voce «Allenamento» (Schede ed Esercizi). «Oggi» parte da «Oggi tocca a te» con un solo gesto per iniziare, mostra ciò che è già fatto, le gare in arrivo e meno suggerimenti.
- Finestre: sfondo inerte, Tab che resta nella finestra, Esc, fuoco restituito e conferma prima di scartare modifiche non salvate.
- Grafici: lettura del valore con le frecce da tastiera, etichette delle date, alternativa testuale (tabella dei dati).

**Nuove funzioni**
- **Diario del recupero** (facoltativo): sonno, stanchezza, indolenzimento e sensazione di recupero (1–5) e una nota; riepilogo nei progressi, senza punteggi né diagnosi.
- **Video curati** per 23 esercizi (titolo e canale verificati con YouTube il 23 novembre 2026; la descrizione non era consultabile in automatico), sostituibili e ripristinabili; sempre la ricerca di ripiego.
- **Promemoria** come file di calendario (.ics) per sedute, tornei e attività, test e backup: gli avvisi li dà il Calendario del telefono (le notifiche di una PWA su iPhone richiedono un server).

**Verifiche**
- Nuovi test automatici per ogni correzione; prova nel browser a 320, 375, 390, 430, tablet e desktop; la prova nel browser e quella di aggiornamento girano anche in CI.

## 0.3.2

- **Barra in alto**: i pulsanti a destra («Salva», «Modifica», «+») stavano al centro, sopra il titolo (per esempio «Salva» sopra «Nuova attività»). Ora stanno a destra su tutte le schermate.
- **Fascia nera sotto la barra delle schede** (a volte su iPhone): l'app occupa sempre tutto lo schermo e il documento non può più scorrere; se iOS lo sposta (tastiera, ritorno nell'app) viene riportato a posto. Non riproducibile fuori da un iPhone vero: va verificato sul telefono.
- **Date di un torneo**: la fine non può precedere l'inizio. Spostando «Dal» la fine si sposta insieme; una fine anteriore è segnalata subito.
- **Testi lunghi** (nomi o luoghi senza spazi, indirizzi): vanno a capo invece di allargare la pagina; i valori lunghi nelle liste (per esempio il luogo) vanno a capo. Sugli schermi stretti (320 px) le colonne di campi, soprattutto le date, non escono più dallo schermo.
- Etichetta «indietro» meno tagliata sugli schermi piccoli e spazio sopra «Note» nel modulo delle attività.
- La prova nel browser ora controlla sovrapposizioni nelle barre (anche con la pagina scorsa), posizione dei pulsanti, documento che scorre, barra delle schede in fondo e testi lunghi su schermo da 320 px.

## 0.3.1

- **Base metodologica** nella richiesta a Claude: 19 punti ricavati dal documento di partenza (le due ricerche fornite, Consensus e Perplexity), ciascuno con fonte e livello di evidenza (indicazione di coach, sintesi di ricerca, evidenza indiretta, scelta ragionata). Dosaggi riportati come orientativi; dichiarato che non è una verifica indipendente degli studi e che cosa le ricerche non stabiliscono.
- Interruttore «Base metodologica» (inclusa di default, nessun dato personale) e riga nel riepilogo di ciò che viene copiato.
- Ogni esercizio proposto può citare i punti della base su cui si appoggia («basis»): nella revisione compaiono «Su cosa si appoggia» e, nel dettaglio dell'esercizio, i punti con fonte ed evidenza. Se la proposta non li cita, l'app lo segnala.
- Un test controlla che ogni punto della base corrisponda a frasi del documento di partenza.

## 0.3.0

- **Chiedi una scheda a Claude** (Schede → «Chiedi una scheda a Claude», anche dal Profilo). Modalità manuale, senza chiavi né costi: l'app prepara un riepilogo JSON versionato dei tuoi dati (mai il nome; puoi escludere profilo, limitazioni, note, sedute, tornei e test) e ti mostra esattamente cosa viene copiato; lo incolli in Claude, poi incolli qui la risposta.
- La risposta passa da una **validazione rigorosa** (ID del catalogo, limiti di serie, ripetizioni, RPE, recuperi, giorni; razionale, ipotesi, incertezze, dati mancanti e avvertenze obbligatori). Se non è valida non viene importato nulla e ti spiega perché. Se Claude fa domande di chiarimento, le vedi.
- **Revisione**: perché la scheda, controlli dell'app sui tuoi dati (giorni, attrezzatura, volume pliometrico, durata), incertezze, ipotesi, dati mancanti, avvertenze, confronto con la scheda attuale e dettaglio di ogni esercizio.
- **Approvazione o rifiuto**: solo dopo l'approvazione nasce una nuova versione della scheda attuale (le versioni precedenti e le sedute già registrate non cambiano) oppure una scheda separata. Le proposte restano archiviate con il loro esito, si possono riconsiderare ed eliminare con «Annulla».
- Dati: nuovo archivio `proposals` (archivio versione 3) e backup formato 3; i backup dei formati 1 e 2 si importano senza perdite.

## 0.2.4

- Peso corporeo automatico: negli esercizi come le trazioni, se non indichi un carico, vale il tuo peso corporeo (dal Profilo, copiato nella serie: se il peso cambia, lo storico no). Un carico scritto vale sempre così com'è (per una zavorra scrivi il totale). Si può attivare anche sugli esercizi personali.
- Nei progressi il solo peso corporeo automatico conta come «corpo libero» (record e grafico delle ripetizioni) e come carico reale nel volume; le schede di carico compaiono solo se c'è un carico scritto da te.
- Il CSV delle serie ha la colonna «peso_corporeo».

## 0.2.3

- Ripetizioni senza tetto: la «Prova di forza» accetta da 1 a 50 ripetizioni (prima 10). Il limite di 10 resta solo per la **stima** del massimale (e1RM), che oltre quel numero non è affidabile: le serie con più ripetizioni restano registrate e contano in volume e record, e la pagina lo spiega.
- Nuovo test «Ripetizioni massime (a corpo libero)», per esempio le trazioni.
- Esercizi a corpo libero (trazioni, piegamenti…): il record di ripetizioni è sempre visibile e i progressi seguono le ripetizioni della serie migliore; niente schede di carico vuote.
- Niente zoom al doppio tocco (lo zoom con due dita resta, per l'accessibilità).
- Il pulsante «indietro» non si tronca più nelle pagine con titolo lungo.

## 0.2.2

- Moduli rifiniti dopo le prove su iPhone: etichette su una riga (quelle lunghe passano sopra il campo), unità di misura accanto al valore senza segnaposto doppi, frecce dei menu a tendina sempre visibili, contorno sottile del colore d'accento al posto del rettangolo del browser, caselle di spunta di dimensione normale, campi a due colonne allineati.
- Nessuna fascia nera sotto la barra in basso: lo sfondo oltre la pagina ha il colore della barra.
- Spazio extra nello scorrimento perché i campi non finiscano sotto la tastiera.
- Il salvataggio dei dati atleta riporta al Profilo.

## 0.2.1

- Profilo → Informazioni: versione dell'app, identificativo dei file in uso, formato dei dati e pulsante «Controlla aggiornamenti».

## 0.2.0

- Restyling completo ispirato alle app Salute e Fitness: titoli grandi con barra traslucida, liste raggruppate, controlli iOS, anelli e grafici interattivi, tema scuro e chiaro con contrasti verificati.
- Programmazione settimanale: giorni per seduta, sedute previste nel calendario, esiti (completata, parziale, saltata con motivo, spostata), costanza senza recupero automatico degli arretrati.
- Attività sportive: allenamenti di Ultimate, partite, tornei di più giorni, riposi e test, con carico registrato.
- Calendario con vista mese, settimana e giorno.
- Seduta: timer di recupero, tempo trascorso, riepilogo con record, riapertura, cambio data e ripristino.
- Progressi per periodo: costanza, volume, carico, tendenze, record.
- Test atletici con storico e confronti omogenei.
- Suggerimenti motivati sulla programmazione (tornei vicini, rientro, sedute non svolte, sforzo alto, andamento stabile).
- Dati: archivio versione 2, backup formato 2 (i backup della 0.1 si importano senza perdite); aggiornamenti offline per versione, attivati solo su richiesta.

## 0.1.0

Prima versione: navigazione, catalogo esercizi, schede con versioni, seduta con inserimento rapido, storico, progressi di base, calendario delle sedute, profilo vuoto, backup e ripristino, uso offline, configurazione per Cloudflare.
