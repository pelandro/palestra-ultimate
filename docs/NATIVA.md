# App iOS nativa

`ios-nativa/` è l'app per iPhone scritta in Swift e SwiftUI. Non è un involucro: **nessuna schermata passa da una vista web**. **Dalla 0.66 è l'app principale** (deciso dall'utente): le novità di interfaccia si fanno solo qui. La PWA (`public/`) resta pubblicata su Cloudflare così com'è e le sue regole (`public/js/core`, `public/js/data`) restano la fonte comune; `ios-app/` (l'involucro Capacitor) resta nel repository finché la nativa non è stata provata su un iPhone vero.

## Com'è fatta

```
 SwiftUI (App/)                      motore (JavaScriptCore)                 SQLite (Nucleo)
 schermate, gesti, grafici   ──►     regole condivise con la PWA     ──►     un record = un testo JSON
 Regia: navigazione, fogli   ◄──     + descrizione delle schermate   ◄──     stesso formato del backup
 Servizi: Salute, blocco,
 avvisi, Garmin, Portachiavi
```

| Parte | Dove | Che cosa fa |
|---|---|---|
| Interfaccia | `App/Schermate`, `App/Componenti`, `App/Tema` | SwiftUI, Swift Charts, componenti di sistema. Vetro di iOS 26 su barre e controlli, materiale di sistema prima |
| Regia | `App/Motore/Regia.swift` | schede, pila di schermate, fogli uno sopra l'altro, avvisi, collegamenti `palestra://`, protezione delle modifiche non salvate |
| Motore | `motore/` → `App/Risorse/motore.js` | le regole di `public/js/core` e `public/js/data/repo.js`, le stesse della PWA, più la descrizione di ogni schermata |
| Archivio | `Nucleo/` | SQLite di sistema, copie, passaggio dei dati, richiesta al Worker Garmin. Si prova anche su Linux |
| Servizi | `App/Servizi` | HealthKit, ActivityKit, notifiche locali, Portachiavi, condivisione e file |
| Widget | `Widget/`, `Condivisi/` | widget «Oggi» (Home e schermata di blocco), Live Activity con pulsanti, Comandi rapidi |

### Le scelte, e perché

- **Le regole non sono riscritte in Swift.** Sono circa 60 moduli con centinaia di prove (volume, progressione, stallo, creazione delle schede, compatibilità dei dati). Due copie in due linguaggi divergerebbero: la stessa seduta avrebbe consigli diversi sul telefono e nel browser. Girano in **JavaScriptCore**, il motore di calcolo di iOS, che non ha pagine, rete, file né memoria del browser: riceve testo e restituisce testo. Costo: un passaggio in più tra tocco e disegno (misurato senza compilazione al volo, come nelle app: sotto 100 ms per schermata con circa quattro anni di sedute) e due linguaggi nel progetto. Si può sostituire un modulo alla volta.
- **Le schermate sono descritte a blocchi** (`motore/pagine`): «una lista con queste righe, questo interruttore». SwiftUI le disegna con i controlli di sistema. Così ogni comando si prova senza telefono, e una correzione vale ovunque. Seduta, calendario, card di Oggi, grafici, recupero e mappa dei muscoli hanno viste scritte su misura.
- **SQLite invece di SwiftData**: i record hanno già un formato (quello del backup) che deve restare identico a quello della PWA. Con SwiftData servirebbero due modelli e due conversioni, cioè due punti in cui perdere un campo.
- **iOS 17** come minimo: Observation, pulsanti nella Live Activity, `containerBackground`.
- **Nessun server**: come la PWA, i dati stanno sul telefono. Vedi «Sincronizzazione».

### Il dialogo tra Swift e il motore

Solo testi JSON. Il motore manda `pagina`, `foglio`, `vai`, `avviso`, `domanda`, `scelta`, `nativo` (una richiesta al telefono)…; Swift risponde con `tocca` (il numero del comando e un valore) e `risposta`. Le funzioni restano nel motore: a Swift arriva solo il loro numero. L'elenco completo è in `motore/nucleo.js`, `motore/indice.js` e `Regia.ricevi`. I blocchi stanno in `motore/blocchi.js` e in `App/Componenti/Blocchi.swift`: una prova controlla che ogni blocco, icona e colore abbia il suo disegno.

### Blocchi aggiunti nella 0.69

- `fondo` di una pagina o di un pannello: blocchi fissi sotto il contenuto (Avanti, Approva, Mostra).
- `scorciatoie(…)`: due o tre comandi brevi affiancati. `periodo(…)`: capsule in una riga per il periodo.
- `chips(…, { forma })`: `riga` scorre in orizzontale, `griglia` incolonna; senza, vanno a capo.
- righe di `lista`: `nota` (testo sotto, su tutta la riga), `giorno` (colonna a sinistra con giorno e numero), `tenue` (riga vuota o passata).
- `misure` accetta `figura` (la sagoma dei muscoli accanto ai numeri).
- righe apribili consecutive finiscono da sole in una card.
- seduta: `serie[].prima` e `ultimaVolta.colonna`/`breve` (l'ultima volta accanto alla serie).
- `scegliAlPosto` (`pagine/esercizi.js`): «Cambia esercizio» in una scheda non ancora approvata.

## Dati

- **Ciò che scrivi**: ogni lettera e cifra arriva al motore anche scrivendo in fretta, e un numero ancora in modifica si manda prima di «Salva».
- **Scrittura**: ogni «Fatta» finisce subito su disco in una transazione. Se la scrittura non riesce la schermata lo dice, e la seduta resta in una copia d'emergenza ripresa all'avvio dopo.
- **Copie**: giornaliera nella cartella File → Palestra (ultime 7, se accesa in Profilo); prima di ogni ripristino, i dati di quel momento.
- **Passaggio dall'app attuale**: stesso identificativo (`it.palestraultimate.app`), quindi l'aggiornamento da TestFlight trova i dati dell'involucro. Al primo avvio, e solo se l'archivio nativo è vuoto, `VecchiaApp.swift` apre **una volta** l'archivio web (IndexedDB) con una vista web nascosta: è l'unico modo che iOS offre per leggerlo. Controlla che ogni record sia leggibile e che i conteggi coincidano, altrimenti non scrive nulla. **L'archivio vecchio non viene mai cancellato**: tornando alla build precedente i dati di allora ci sono ancora (ciò che si registra dopo no: si porta con un backup).
- **Passaggio dalla PWA**: Safari e le app non condividono l'archivio. Si usa il backup: PWA → Profilo → Salva backup; app → Profilo → Ripristina.

### Sincronizzazione

Non c'è, e l'app non finge di averla. Oggi il passaggio tra dispositivi è il backup. Le strade possibili, da decidere insieme perché riguardano dove stanno i dati:

| | Che cosa serve | Chi vede i dati | Limite |
|---|---|---|---|
| iCloud (CloudKit, archivio privato) | attivare iCloud sull'identificativo | solo l'utente, sul proprio iCloud | non arriva alla PWA senza un accesso Apple nel browser |
| Worker Cloudflare dell'utente (come Garmin) | un archivio D1 e un token | l'utente, sul proprio account Cloudflare | un pezzo di server da tenere |

I record hanno già identificativo stabile e `updatedAt`, che servono a entrambe.

### Aggiunte 0.70–0.73

- `nativo('filmati', { esercizio, nome, misurabile, kg, seduta, serie, subito })` apre la schermata «Filmati» (`App/Servizi/Tecnica.swift`; `subito` = direttamente la fotocamera) e risponde con quanti filmati ci sono; `filmati-conta` li conta soltanto. I file stanno in `Filmati/<esercizio>/<millisecondi>.mov` nella cartella dell'app (`Nucleo/Filmati.swift`), fuori dai backup. Fotocamera senza audio: niente permesso per il microfono e la musica non si ferma.
- **Dalla schermata al motore** (0.75): `Regia.chiedi` chiama `Palestra.velocita(id, testo)` con `{ esercizio, misura, azione, valore }`; `motore/pagine/velocitaEsito.js` salva la misura, fa il comando (`sforzo`, `segna`, `applica`, `annulla`, `recupero`) e risponde con `{ tipo: 'esito', id, dati }`. Swift disegna soltanto: testi, pesi e soglie arrivano dal motore. Se il motore non c'è la risposta è vuota e restano i numeri.
- `filmati-misure` { esercizio }: le velocità già misurate, solo numeri. Il motore le chiede al ritorno dalla schermata e aprendo «I tuoi dati» dell'esercizio, così nulla si perde se l'app viene chiusa in mezzo.
- `garmin-qr` e `garmin-leggi-qr` (`App/Servizi/CodiceQR.swift`): il codice nasce sul telefono; il token non passa dal motore.
- `cartella-scegli`, `cartella-togli`: la cartella in cui va anche la copia automatica.
- `Regia.riassumi()`: i widget si ricalcolano quando si lascia la seduta, un secondo e mezzo dopo l'ultima modifica nelle altre schermate, e sempre uscendo dall'app. Mai a ogni «Fatta».
- **Formattazione**: Swift con `swift-format format -i --configuration .swift-format`, JavaScript con Prettier e `motore/.prettierrc.json` (strumenti da usare a mano, non dipendenze). Dopo una passata sul motore il pacchetto minificato deve restare identico.

### Velocità del bilanciere (0.74, consigli 0.75)

La fonte del metodo è Renner 2024 ([10.1371/journal.pone.0313919](https://doi.org/10.1371/journal.pone.0313919)): disco indicato a mano, telefono fermo a 3 metri di lato, filtro a 10 Hz, ripetizione da 0,02 m/s e 10 cm. Nessun modello di intelligenza artificiale, nessuna libreria, nessuna rete: il codice è scritto per l'app (i progetti aperti guardati usano reti neurali o licenze non compatibili, e non sono stati copiati).

| Pezzo | Che cosa fa |
|---|---|
| `App/Servizi/Fotocamera.swift` | 1920×1080 a 240 fotogrammi al secondo, o 120, o 60; posa al massimo 1/480 (con poca luce scende a 120); senza stabilizzazione né HDR; fuoco ed esposizione fermi in ripresa; salva inclinazione e campo visivo in quel momento |
| `App/Servizi/Misuratore.swift` | legge il filmato fotogramma per fotogramma, con i tempi veri, e fa una copia leggera a richiesta |
| `Nucleo/.../Livella.swift` | raddrizza la prospettiva di un telefono inclinato |
| `RicercaDisco.swift` | dal tocco dell'utente al cerchio appoggiato sul bordo; da solo propone un disco solo se è netto e quasi rotondo |
| `Inseguitore.swift` | segue posizione, giro e grandezza del disco sotto il pixel; ignora i punti coperti e lo ritrova dopo una perdita. Se le scritte del disco spariscono di colpo, un pezzo di bordo da solo non basta: deve essere quasi intero o lì sotto deve intravedersi ancora il disco (`somigliaMinimo`, scelto su 48 scene finte e due filmati veri, poi controllato su altre 96: 2 sbagliate contro 66). Resta non risolto un salto di lato che non torna indietro, che un bilanciere non fa |
| `Fermezza.swift` | toglie i movimenti del telefono guardando lo sfondo |
| `Analisi.swift` | scala dal diametro del disco, filtro, ripetizioni, qualità, difetti e margine |
| `App/Servizi/Velocita.swift` | scelta del disco, avanzamento, risultati; ricorda il disco tra una serie e l'altra |
| `App/Servizi/VelocitaEsito.swift` | consiglio, fascia, come si muove il bilanciere, salite sovrapposte, fotogrammi di partenza |

**Progetti aperti confrontati** (dicembre 2026, elenco dell'utente; pagine lette alla fonte):

| Progetto | Che cosa dà | Licenza | Decisione |
|---|---|---|---|
| [Raise The Bar](https://github.com/NeythonLecStreitz/BarbellTrackingCode) | velocità e percorso nello squat da un'etichetta ArUco stampata sul bilanciere, 60 fotogrammi al secondo; nessuna prova di precisione pubblicata | non dichiarata: il codice non si può riusare | no: segue un'etichetta da attaccare, l'app segue il disco senza preparare niente |
| BarPath AI | nessun progetto trovato con questo nome; la velocità in pixel, senza scala, non dice i metri al secondo | — | no: l'app ha la scala dal diametro del disco |
| [RTMDet / MMDetection](https://github.com/open-mmlab/mmdetection/tree/main/configs/rtmdet) | rete da addestrare per trovare oggetti; nessun modello pronto per dischi o bilancieri | Apache 2.0 | non ora: servirebbero molte immagini di dischi annotate a mano e un addestramento; troverebbe il disco da sola ma con un riquadro, meno preciso del cerchio sul bordo. Da riconsiderare se sul telefono vero il disco si trova male |
| [RTMPose](https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose), [MediaPipe Pose](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) | punti del corpo, non il bilanciere | RTMPose Apache 2.0; MediaPipe ha un pacchetto per iOS | no: la velocità non migliora; gli angoli non sono abbastanza precisi (sotto) |
| [Sports2D](https://github.com/davidpagnon/Sports2D) | angoli da un video di lato, su computer; non segue oggetti | BSD-3 | no: è in Python e vale quanto la rete che usa |
| [Pose2Sim](https://github.com/perfanalytics/pose2sim) | movimento in 3D | BSD-3 | no: servono almeno due telecamere calibrate |
| [OpenCap Monocular](https://github.com/utahmobl/opencap-monocular) | movimento in 3D da un telefono; errore medio 4,8° ([arXiv 2603.24733](https://arxiv.org/abs/2603.24733), prove a corpo libero, non con il bilanciere) | PolyForm Noncommercial; modello SMPL solo per ricerca | no: gira su un server con scheda grafica, e i filmati dell'app non lasciano il telefono; vuole la ripresa a 45°, il bilanciere quella di lato |

**Perché il corpo resta fuori.** Con MediaPipe e un solo telefono di lato, in 15 adulti sani, l'angolo del ginocchio nelle prove statiche sbagliava di circa 15° (RMSE) e nello squat l'accordo era ICC 0,77 dopo aver scartato i fotogrammi poco sicuri, 0,43 senza scartarli (Yue 2026, [10.2196/102399](https://doi.org/10.2196/102399)); in profondità (90° e 120°) la piega risultava minore del vero, proprio dove servirebbe per lo squat; con un bilanciere e i dischi davanti alle gambe non è stato provato. Dire «non sei sceso abbastanza» con quell'errore sarebbe inventare: la corsa del bilanciere, misurata al centimetro, dice già se una ripetizione è più corta delle altre.

Accanto a ogni filmato c'è una scheda `<millisecondi>.json` (`SchedaRipresa`): inclinazione, diametro, carico, serie, cerchio indicato, misura e percorso (con avanti e altezza in metri).

**Il disco ricordato.** Nella stessa seduta, se il disco proposto ha il centro entro un raggio da quello confermato nella serie prima e grandezza entro l'8%, la misura parte da sola con lo stesso diametro e lo dice, con «Cambia». Altrimenti si chiede.

**La strada.** `Ripetizione.lato` è l'ampiezza dello spostamento orizzontale nella salita; `Ripetizione.diversa` il massimo scarto dalla strada mediana delle altre salite, tutte fatte partire dallo stesso punto (servono 3 salite certe). `MisuraBilanciere.verticale` dice se la verticale è nota (gravità registrata dalla fotocamera dell'app).

**Quanto è precisa.** Misurato su filmati **costruiti** in prospettiva, dove la velocità vera si conosce (`ProveBilanciere.swift`: disco inclinato, coperto da un montante, poca luce, rumore, telefono storto):

| Caso | Errore sulla velocità media | Altro |
|---|---|---|
| 120–240 fotogrammi al secondo | 0,00–0,02 m/s | massima entro 0,03 (0,06 con un montante davanti), corsa entro 0,3 cm |
| 60 fotogrammi al secondo | fino a 0,02 m/s | |
| 30 fotogrammi al secondo | fino a 0,05 m/s sulle ripetizioni veloci | la qualità scende a «discreta» |
| telefono a terra e inclinato | come sopra | corsa entro 1,3 cm |

Su due filmati **veri** a 30 fotogrammi al secondo (senza una misura di riferimento) il disco è stato seguito per tutte le ripetizioni; uno, ripreso a 45 gradi e con il telefono in mano, è giustamente risultato «scarso». Un cerchio più piccolo del 9% ha fatto perdere una ripetizione: per questo la scelta del disco si fa da vicino. **Mai confrontata con un encoder o un laboratorio, mai provata su un iPhone vero.**

**Regole.** La misura parte solo quando la chiede l'utente. La qualità si dichiara sempre e una «scarsa» non entra nei confronti. I consigli stanno nelle regole (`docs/PROGRAMMAZIONE.md`), mai in Swift. Mai un massimale. Un cambio a inseguitore o analisi si prova con `swift test` (compilazione normale: circa 40 secondi) e non deve peggiorare la tabella.

## Che cosa c'è e quanto è provato

Ogni via della PWA ha la sua schermata nativa e ogni operazione sui dati di `repo.js` usata dalla PWA è usata anche qui (`repo` è lo stesso). «Simulatore» vuol dire aperta e fotografata in scuro (le principali anche in chiaro e con il testo grande); «flusso» vuol dire percorsa con i tocchi, con il controllo del risultato.

| Area | Stato |
|---|---|
| Oggi, Calendario (mese, settimana, elenco), attività, tornei per giornata, diario | simulatore e flusso |
| Seduta: serie, recupero, fine, ripresa dopo la chiusura dell'app | simulatore e flusso |
| Schede, editor con uscita protetta, progressione, com'è andata, guidata, Claude, importazione | simulatore; flusso per l'editor |
| Esercizi, Progressi, confronto, Recupero, test, Profilo, backup, promemoria | simulatore; i comandi li tocca il robot del motore |
| Schermata di blocco e Dynamic Island | simulatore; «Salta» e «Fatta» toccati sulla schermata di blocco registrano la serie ad app chiusa sullo sfondo («+15 s» usa la stessa via, non toccato) |
| Passaggio dei dati dall'involucro | flusso nel simulatore, con un archivio web inventato |
| Widget, Comandi rapidi, Siri, tasto Azione | compilati, **non provati** |
| Apple Salute, notifica di fine recupero, vibrazioni | compilati, **non provati** (servono un iPhone e i permessi) |
| Filmati, confronto, velocità del bilanciere, consiglio in seduta e serie dopo | flussi nel simulatore con filmati costruiti di velocità nota (`testFilmati`, `testConsiglio`: `Prova.finta()` sta al posto della fotocamera) |
| Fotocamera (240 fotogrammi al secondo), codice QR | compilati, **non provati**: il simulatore non ha la fotocamera |
| Garmin | richiesta al Worker provata con risposte inventate, **non** con l'account vero |
| Firma, gruppo di app, caricamento | **non provati**: servono i secrets, si vede alla prima build TestFlight |

Nessuna di queste cose è stata vista su un iPhone vero: l'elenco da seguire è in cima a [`CHECKLIST_IPHONE.md`](CHECKLIST_IPHONE.md).

## Integrazioni

| | Stato |
|---|---|
| Live Activity e Dynamic Island | esercizio, serie, recupero; pulsanti «Fatta», «+15 s», «Salta» senza aprire l'app |
| Widget | «Oggi» piccolo e medio, tre formati sulla schermata di blocco. Servono i gruppi di app nella firma |
| Comandi rapidi, Siri, tasto Azione | «Inizia la seduta» |
| Apple Salute | scrive l'allenamento con inizio e fine (mai calorie), legge peso, corse e frisbee per proporli. Spento finché non si accende |
| Notifiche | fine recupero, programmata sul telefono |
| Garmin | tramite il Worker dell'utente; il token sta nel Portachiavi e non arriva mai al motore |
| Apple Watch | non fatto: richiede un'app a sé. Un Garmin al polso copre già misure e battito |

## Provare e costruire

```bash
cd ios-nativa/motore && npm ci && npm test
```

```bash
cd ios-nativa/Nucleo && swift test
```

Il primo costruisce il motore e fa toccare a un robot ogni comando di ogni schermata. Il secondo prova archivio, copie e passaggio dei dati (Linux o Mac). Per l'app serve un Mac: lo fa GitHub (`.github/workflows/nativa.yml`), con tre misure:

| Quando | Che cosa prova |
|---|---|
| ogni push che tocca `ios-nativa/` o le regole condivise | motore, archivio, compilazione |
| push con `[prove]` nel messaggio | in più il simulatore: percorsi con i tocchi e ogni schermata in scuro |
| pull request, avvio a mano o `[prove complete]` | in più le schermate principali in chiaro e con il testo grande |

Conviene finire il lavoro e provare una volta sola: i Mac di GitHub hanno la coda (dopo 15 minuti annulla) e il simulatore nuovo tiene occupato il Mac per qualche minuto prima di rispondere bene. Le **foto** e i registri sono in fondo alla pagina della run.

Su un Mac:

```bash
cd ios-nativa/motore && npm ci && npm run costruisci && cd .. && bash progetto.sh && open Palestra.xcodeproj
```

Per TestFlight vedi [`TESTFLIGHT.md`](TESTFLIGHT.md).
