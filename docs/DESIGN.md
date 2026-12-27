# Sistema grafico di Palestra Ultimate

Unica fonte di verità per l'aspetto dell'app. I valori stanno nei token in testa a `public/css/app.css` (tema scuro in `:root`,
tema chiaro in `:root[data-theme='chiaro']`); i componenti sono in `public/js/ui/kit.js`. Le schermate **non inventano stili**:
usano token, classi di utilità e componenti. `tests/struttura.test.js` e `tests/contrasto.test.js` lo verificano.

Riferimento: Apple Human Interface Guidelines (Layout, Buttons, Color, Typography, Accessibility, Materials, Tab bars,
Segmented controls, Sheets, Writing, «UI Design Dos and Don'ts»). Le regole HIG applicate sono elencate in fondo.

## Principi

1. **Mostra solo ciò che serve, quando serve.** Un'informazione utile in un momento preciso (criterio di carico, indicazione
   della fase) compare solo lì; le informazioni tecniche (identificativo dei file, misure dello schermo) stanno dietro un tocco.
2. **Elimina il rumore, non il valore.** Niente numeri ripetuti nella stessa schermata, niente testi che ripetono ciò che un
   pulsante o un titolo dicono già. Le spiegazioni importanti restano raggiungibili («Perché?», «Dettagli»).
3. **Una sola azione in evidenza per schermata** (HIG Buttons: «one or two per view»): è il pulsante principale.
4. **Stato con colore e forma**, mai solo colore (HIG Accessibility).
5. **Vetro solo per lo strato di navigazione** (HIG Materials: «Don't use Liquid Glass in the content layer»).

## Spaziature (`--sp-*`)

| Token | Valore | Uso |
|---|---|---|
| `--sp-1` | 4 px | distanza tra titolo e sottotitolo di una riga |
| `--sp-2` | 8 px | distanza tra icona e testo, tra pulsanti piccoli |
| `--sp-3` | 12 px | spazio interno dei controlli, distanza tra blocchi in una card |
| `--sp-4` | 16 px | margine laterale della pagina (`--gut`), spazio interno delle card |
| `--sp-5` | 24 px | distanza tra sezioni |
| `--sp-6` | 32 px | separazione forte (fine pagina, stati vuoti) |

Classi: `mt-*`, `mb-*`, `ml-*`, `mr-*`, `pl-*`, `pr-*`, `gap-*` con 0–6. I blocchi consecutivi (`.card`, `.list`, `.notice`, `.sec`)
non si toccano mai (regole `+` in `app.css`).

## Raggi (`--r-*`)

| Token | Valore | Uso |
|---|---|---|
| `--r-xs` | 8 px | tag, piccoli riquadri, campi interni |
| `--r-sm` | 12 px | pulsanti piccoli, controlli, riquadri delle serie |
| `--r` | 16 px | card, liste, pulsanti normali |
| `--r-xl` | 22 px | avvisi brevi (toast) |
| `--r-pannello` | 34 px | pannelli flottanti (concentrici con gli angoli dello schermo) |
| `--r-pill` | 999 px | capsule: chip, filtri, controlli segmentati, barra delle schede |

## Tipografia (`--fs-*`)

Scala presa dagli stili di testo di iOS; su iPhone segue la dimensione del testo delle Impostazioni (`--u`). I campi restano
≥ 16 px (niente zoom). Pesi: 400 (testo), 500 (chip, filtri), 600 (pulsanti, intestazioni delle card), 700 (titoli e numeri).

| Token | Valore base | Uso | Peso |
|---|---|---|---|
| `--fs-large` | 34 | titolo grande della schermata | 700 |
| `--fs-title1` | 28 | numeri grandi (timer, contatori) | 700 |
| `--fs-title2` | 22 | titoli di sezione (`.sec-head h2`) | 700 |
| `--fs-title3` | 20 | titoli delle card (`.card h3`) | 700 |
| `--fs-body` | 17 | testo, righe, pulsanti normali | 400 / 600 |
| `--fs-sub` | 15 | sottotitoli, pulsanti piccoli, chip | 400 / 500 |
| `--fs-foot` | 13 | note, etichette | 400 |
| `--fs-cap` | 12 | didascalie (minimo) | 400 |

## Colori semantici

Tutti token; contrasto ≥ 4,5:1 nei due temi (`tests/contrasto.test.js`).

| Ruolo | Token | Scuro | Chiaro (vedi `app.css`) |
|---|---|---|---|
| Sfondo pagina | `--bg` | #000000 | #f2f2f7 |
| Superficie (card, liste) | `--surface` | #1c1c1e | #ffffff |
| Riempimento controlli | `--fill`, `--fill-2` | grigio traslucido | grigio traslucido |
| Testo primario / secondario / terziario | `--label`, `--label-2`, `--label-3` | bianco / #a1a1a8 / #6e6e75 | ridefiniti |
| Accento (azione principale, avanzamento, oggi) | `--accent`, testo sopra `--on-accent` | lime #c7f33c | ridefinito |
| Testo nel colore d'accento | `--accent-text` | lime | verde scuro leggibile |
| Scelta selezionata (0.60.0) | `--sel`, testo `--on-sel` | bianco su nero | nero su bianco |
| Palestra / Ultimate / Gare / Riposo / Test | `--c-gym` (dalla 0.60.0 è il lime), `--c-ultimate`, `--c-torneo`, `--c-riposo`, `--c-test` | | |
| Mappa dei muscoli (0.41.0, ridisegnata nella 0.42.0) | `--c-muscolo` (dalla 0.60.0 il lime; verde nel chiaro), sagoma `--mm-corpo`, muscoli a riposo `--mm-riposo`; diretti pieni, indiretti tenui con bordo tratteggiato | #c7f33c / #343437 / #545459 | #b5400f / #e1e1e6 / #c5c5cc |
| Esito: fatto / parziale / saltato | `--ok`, `--partial`, `--skip` (sempre con la forma: ●, ◆, ✕) | | |
| Distruttivo | `--danger` | | |
| Informazione | `--info` | | |

## Pulsanti (`.btn` e varianti)

Bersaglio minimo 44 × 44 px (HIG). Tutti hanno lo stato premuto (scala 0,97 e luce al punto del tocco) e quello disattivato
(opacità 0,4, nessun tocco).

| Categoria | Classe | Altezza | Spazio laterale | Raggio | Testo | Colori | Quando |
|---|---|---|---|---|---|---|---|
| Principale | `.btn.primary` | 50 (sm 44) | 20 (sm 16) | `--r` (sm `--r-sm`) | body 600 (sm sub) | `--accent` / `--on-accent`; pieno nel contenuto, vetro tinto solo nelle barre | una per schermata: «Inizia la seduta», «Fatta», «Mostra la bozza» |
| Secondario | `.btn.gray` | 50 (sm 44) | 20 (sm 16) | come sopra | body 600 | `--fill` / `--label` | azioni accanto alla principale: «Indietro», «Copia», «Altri esercizi» |
| Terziario (tinto) | `.btn` | 50 (sm 44) | 20 (sm 16) | come sopra | body 600 | `--fill` / `--label` | azioni secondarie che portano altrove |
| Testo | `.btn.plain` | 50 (sm 44) | 8 | — | body 600 | nessuno sfondo / `--label` | «Mostra altro», «Aggiungi serie», «Dettagli tecnici» |
| Distruttivo | `.btn.danger` | 50 (sm 44) | 20 | come sopra | body 600 | `--danger` 14% / `--danger` | annullare, eliminare (mai il ruolo principale) |
| Icona | `.iconbtn` | 44 tondo (`.sm` 40 con area di tocco estesa a 46) | — | 50% | — | `--fill` / `--label`; `.ghost` senza sfondo in `--label`; `.ghost.neutro` in `--label-2` per i comandi di riga | menu «…», chiudi, sposta |
| Barra | `.navbtn` (`.strong` = conferma) | 44 | 6 | `--r-sm` | body (600 se strong) | `--label`; vetro nelle barre; «Termina» in seduta `--label` 600 (0.42.0: non più lime) | «Salva», «+», «Termina» |
| Link nel testo | `.linkbtn` | 24 (dentro un paragrafo) | 0 | — | eredita | `--label` 600, sottolineato | collegamenti dentro un testo |

Larghezza: `.block` (100%), `.grow` in una riga. Icone nei pulsanti: 20 px, prima del testo (dopo solo per «Avanti»).

## Controlli di selezione

- **Controllo segmentato** (`segmented()`): capsula con cursore grigio che scivola; per scegliere una vista o un valore (al massimo
  circa 5 voci su iPhone, HIG). Etichette brevi, sostantivi.
- **Periodi** (`segmented(..., { piccolo: true })`, 0.42.0): una capsula sola su `--fill` (pulsanti da 40 px, area di tocco 44), larga
  quanto le voci, che scorre invece di andare a capo; la voce scelta ha lo stato selezionato neutro qui sotto.
- **Filtri** (`.chip`, giorni della scheda, RPE): capsule separate; **stato selezionato
  unico in tutta l'app, neutro** (0.34.0): fondo `--sel-bg` (più chiaro della superficie), filo di 1,5 px `--sel-ring`, testo
  `--label` in peso 600: come i controlli segmentati di iOS. Prima (0.26.0) era la tinta d'accento. **Il lime ha tre usi soli**: il
  pulsante principale (`.btn.primary`, «Fatta», «Inizia»), l'avanzamento (barre e linee che si riempiono) e il giorno di oggi;
  dalla 0.42.0 anche «Termina», l'avatar del Profilo, il bordo del pannello della serie, le linee piccole (sparkline) e l'icona
  degli stati vuoti sono neutri. Link, azioni di testo e voci della barra sono `--label` in
  peso 600 (con link dentro un testo sottolineati): se tutto è lime, niente lo è. Il colore della palestra (`--c-gym`) è un
  verde-giallo spento, solo per icone e punti di categoria. Il contrasto è verificato in `tests/contrasto.test.js`.
- **Spiegazioni a un tocco** (0.26.0, `info()`, `section(titolo, { info })`, `cardHead(…, { info })`, `groupF`): visibile una riga al
  massimo; il resto (come si calcola, da dove viene, che cosa non dice) dietro una «ⓘ» che apre un pannello. Una nota lunga sotto un
  gruppo (`groupF`, oltre 96 caratteri) diventa da sola «ⓘ Come si legge» (dalla 0.58.0 si preferisce la «ⓘ» accanto al titolo: `groupH(titolo, spiegazione)`); `{ visibile: true }` la lascia scritta ed è per le
  avvertenze che cambiano una decisione (una stima, un invito alla prudenza, dati che non bastano, dati sensibili). Mai un dato o un
  avviso di sicurezza solo dentro una «ⓘ».
- **Intestazione di una card** (`cardHead`): icona nel colore della categoria, titolo neutro.
- **Interruttori** (`switchEl`): acceso in verde (`--ok`); **giorni** (`.daypick`, tondi da 44) e **RPE** (`.rpe`): selezione neutra come sopra.
  Nell'editor della scheda (0.42.0) il giorno non scelto è solo un contorno sottile con il testo `--label-2`.

## Liste, card, pannelli

- **Card** (`.card`): superficie piena `--surface`, raggio `--r`, spazio interno 16. Intestazione con `cardHead(icona, titolo,
  { tint, when })`. Una card «hero» per la cosa da fare ora.
- **Liste** (`list()` + `cell()`): righe da 44+ px, icona in un riquadro colorato (`tile`), titolo, sottotitolo, valore e
  freccia se porta altrove.
- **Pannelli** (`openSheet`): dal basso, flottanti, raggio `--r-pannello`, maniglia per trascinare, barra con «Annulla» a
  sinistra e conferma a destra (HIG Sheets); chiusura con modifiche non salvate solo dopo una domanda.
- **Avvisi**: `notice()` nel contenuto (pieno), `toast()` flottante (vetro) con «Annulla» per le cancellazioni.
- **Stati vuoti** (`empty()`): icona, titolo, una frase e l'azione per cominciare (HIG Writing: «clear next steps»).

## Seduta (0.33.0)

La schermata che si usa con una mano, tra una serie e l'altra: deve dire **che cosa fare adesso** senza scorrere né leggere.

- **Un solo esercizio aperto** (quello in corso, o il superset): gli altri sono righe compatte con il **numero d'ordine** (da
  fare) o la **spunta** (fatto). Un tocco li apre.
- **Le serie sono un elenco**, non riquadri: righe da 48 px separate da un filo. Fatta = spunta verde piena; da fare = numero in
  un anello e valori tenui (sono quelli previsti); riscaldamento = «R» in un anello tratteggiato. Stato sempre con forma e colore.
- **La serie in corso è l'unico blocco in rilievo** (`.panel`: superficie più chiara e filo d'accento). Dentro: carico e
  ripetizioni con − e + da 64 px, sforzo, «Nota e disagio» dietro un tocco e **«Fatta»**, l'unico pulsante pieno (56 px). I
  pulsanti secondari compaiono solo quando servono («Copia» solo se cambierebbe i valori).
- **Il contesto è un solo riquadro** (`.last`): l'ultima volta e, sotto un filo, la proposta di carico con «Perché?».
- **Dopo «Fatta»** (`mostraAttiva`): la pagina scorre quanto basta per mostrare la serie successiva con il nome
  dell'esercizio; se non ci sta, «Fatta» resta sopra timer e avviso, a portata di pollice. Se il nome esce sotto la barra,
  il titolo della barra diventa quel nome (titolo compatto, una riga con i puntini: la barra non cambia altezza).
- **Timer di recupero** flottante in vetro: tempo grande, linea che si riempie, «Poi:» con la serie che viene, −15/+15/chiudi.
  L'avviso «Serie n fatta · Annulla» sta sopra il timer.
- **A seduta chiusa** la pagina è un resoconto: quattro numeri, record, e per ogni esercizio lo stato nella testa della card e
  solo le serie svolte.

## Comandi in basso in seduta (predefiniti dalla 0.47.0)

Impostazione «Comandi fissi in basso» (`comandiFissi`, accesa di default; chi vuole la spegne). Il problema che risolve:
«Fatta» cambia posizione a ogni serie e la pagina deve scorrere per ritrovarlo. Con l'impostazione accesa:

- **Zona fissa** in basso (`.dock-serie`, vetro, sopra l'area sicura, circa 210–260 px): nome dell'esercizio e «Serie n di N»,
  carico e ripetizioni affiancati (− e + da 44 × 52), una riga con «Fatica (RPE)» e «Nota e disagio» che si aprono con un tocco,
  «Fatta» (56 px). È lo stesso `panel()` di sempre con la variante `dock`: stessa logica, stessi dati, nessun codice duplicato.
- **Il timer** di recupero sta nella stessa zona, sopra i comandi (resta possibile sistemare la serie dopo durante il recupero).
- **L'elenco** scorre sopra; la serie in corso è una riga evidenziata con «in corso» (`mostraRigaAttiva` la porta tra la barra e la
  zona fissa). Il titolo della barra è sempre l'esercizio in corso; la riga «Ora» non serve.
- **Dx e Sx con valori diversi** restano nell'elenco (come senza l'impostazione): il dock mostra solo il timer. Superset: il dock
  segue la serie in corso (alternando i due esercizi). Con la tastiera aperta il dock sale sopra la barra «Chiudi · Fatta» e
  nasconde fatica, nota e timer.
- La riga in corso ha fondo e filo neutri (`--sel-ring`), mai il lime (il lime è di «Fatta»).
- **Recupero**: nel dock il timer mostra tempo, «Annulla», −15, +15 e chiudi (la serie che viene è già scritta sotto). Un tocco sul tempo
  apre la **vista grande** (`ui/sedutaRecupero.js`, pannello a fondo pieno, non vetro): cifre grandi, serie che viene per intero con i
  dischi, fatica della serie appena fatta, −15 / +15 / «Salta». Si apre solo se la si tocca, mai da sola.
- **Tre segnali diversi** (`segnale` in `ui/movimento.js`): un colpo per la serie fatta, due per il recupero finito, una sequenza per un
  record di carico (una volta a esercizio per seduta, con un avviso a parole). Su iPhone sono vibrazioni di sistema nell'app nativa.
- **Non provati su un iPhone vero** (`docs/CHECKLIST_IPHONE.md`).

## Revisione 0.40.0

- **Regola di scrittura**: prima il numero o la cosa da fare, poi in tre parole che cos'è; il resto dietro «ⓘ» o «Dettagli». Una schermata non ripete lo stesso numero.
- **Gettone della fase** (`.gettone-fase`, nella barra della seduta): «Gara tra 3 g», «Giorno di gara», «Dopo la gara»; il testo lungo si apre toccandolo. Niente riquadro in più in seduta.
- **Serie a tempo** (`.tenuta`): nome del passo (Preparati, Tenuta, Cambia lato) e tempo grande al posto di «Fatta» finché corre; un solo pulsante secondario, «Ferma».
- **Superset in seduta**: bordo a sinistra con `--sel-ring` e tag A1/A2 (mai il lime). **Dischi** (`.dischi`): una riga tenue sotto il carico.
- **Oggi**: giorno di riposo con una frase e «Anticipa»; «Come stai oggi?» è una sola riga con «Non oggi».

## Icone

Un solo sistema: tratti di 2 px su griglia 24 × 24, angoli arrotondati (`icon()` in `kit.js`, mappa `ICONE`), dimensioni 20 px
nei pulsanti, 24 nelle barre, 26 per «indietro». **Un simbolo per significato**:

| Significato | Icona |
|---|---|
| Oggi (scheda) | `oggi` (tre cerchi) |
| Palestra, schede, forza | `schede` (bilanciere) |
| Ultimate | `disco` |
| Gare | `trofeo` |
| Test, durata | `cronometro` |
| Potenza, sforzo (RPE) | `fiamma` |
| Riscaldamento | `riscalda` (sole, nuova 0.36.0) |
| Salti e pliometria | `salto` (nuova) |
| Core | `core` (nuova) |
| Prevenzione | `scudo` (nuova) |
| Mobilità, impostazioni, filtri | `regola` |
| Recupero (diario delle sensazioni) | `cuore` |
| Orologio Garmin | `polso` (nuova) |
| Promemoria | `orologio` |
| Andamento | `tendenza` |
| Record | `medaglia` |

## Vetro liquido

Solo barra delle schede, barre in alto, pannelli, avvisi brevi, timer e barra sopra la tastiera, e i pulsanti dentro di
esse. Card, righe, dati, grafici e pulsanti nel contenuto restano pieni. Con «Riduci trasparenza», «Aumenta contrasto» o
senza `backdrop-filter` tutto torna pieno.

## Movimento

Solo con `anima()` (Web Animations API) e transizioni CSS da `--dur-s` (120 ms) e `--dur` (220 ms); nessuna animazione
continua; con «Riduci movimento» non si anima. Le molle della barra delle schede sono l'unica eccezione documentata.

## Regole HIG applicate in questa revisione

| Regola (HIG) | Dove |
|---|---|
| Bersagli ≥ 44 × 44 pt (Buttons, Accessibility, Design tips) | tutti i pulsanti; `.iconbtn.sm` con area estesa |
| Uno o due pulsanti in evidenza per vista; lo stile, non la dimensione, distingue la scelta preferita (Buttons) | Oggi, seduta, creazione guidata (un solo pulsante principale per passo) |
| Mai il ruolo principale a un'azione distruttiva (Buttons) | «Togli», «Annulla seduta» restano neutri o rossi |
| Ordina per importanza e raggruppa ciò che è collegato (Layout) | Oggi: prima la seduta di oggi; Progressi: periodo sopra i numeri che cambia |
| Controlli vicini al contenuto che modificano (Design tips) | selettore del periodo dentro la sezione «Andamento» |
| Liquid Glass solo nello strato di navigazione, mai nel contenuto (Materials) | pulsante principale pieno nel contenuto |
| Informazione non solo con il colore (Accessibility) | esiti con forma, ▲/✓ nel volume |
| Riduci movimento (Accessibility) | `anima()` e transizioni ≤ 220 ms |
| Segmentato: ≤ 5 voci, scelte strettamente collegate; per sezioni separate la barra delle schede (Segmented controls) | Mese/Settimana, periodi, Riepilogo/Esercizi/Test/Storico |
| Barra delle schede per navigare, non per azioni; etichette di una parola (Tab bars) | cinque schede con una parola |
| Pannelli brevi; per flussi lunghi un'alternativa al pannello (Sheets) | creazione guidata come pagina a passi, non pannello |
| Meno parole; verbi sui pulsanti; prossimi passi chiari negli stati vuoti (Writing) | revisione dei testi, «Avanti», «Controlla le risposte», «Mostra la bozza» |
| Errori accanto al campo (Writing) | profilo: errori sotto i campi |

## Revisione estetica 0.42.0

Dalla revisione estetica (analisi di tutte le schermate secondo le HIG), senza cambiare logica né togliere informazioni.

- **Grafici**: barre della palestra `--g-palestra` e di ciò che si fa fuori `--g-fuori` (nel tema chiaro più scuri del colore di
  categoria: contrasto ≥ 3:1 sulla superficie, verificato in `tests/contrasto.test.js`); etichette dell'asse che non si accavallano
  (una ogni tante, ancorate all'ultima); «Dati in tabella» piccolo e a destra; linee piccole (`sparkline`) neutre e solo con almeno 3 punti.
  Dalla 0.50.0 `--g-fuori` è l'azzurro dell'Ultimate (`--c-ultimate`, un colore per un significato); il nome della media sta sopra il
  grafico e dice il periodo («media al giorno»); in Progressi → Esercizi la linea sta sotto il nome, a tutta larghezza.
- **Sezioni che si aprono**: dalla 0.58.0 sono righe (`apribile`, vedi in fondo).
- **Elenchi lunghi** (`elencoConResto` in `kit.js`): le prime righe e, come ultima riga dello stesso elenco, «Tutte (n)» / «Mostra
  tutti (n)» / «Mostra meno» (`.cell.altre`, `--label` 600). Mai una scritta staccata sotto.
- **Azioni riconoscibili**: «Giornata dei test», «Controlla aggiornamenti», «Mostra di nuovo i suggerimenti chiusi», «Modifica i link»,
  «Blocco» della scheda e le strade di Oggi vuota sono righe con icona; «Ordina: Recenti ⌄» apre le scelte in un pannello.
- **Variazioni nei test** (`.delta`): la freccia segue il numero (↑ sale, ↓ scende, = entro la variabilità), il colore dice se è un passo
  avanti (verde) o indietro (rosso); l'etichetta completa («Migliorato»…) resta nel `title` e per i lettori di schermo.
- **Seduta**: gli esercizi chiusi uno dopo l'altro formano un elenco solo con i separatori; «⋯» discreto (`--label-2`, 20 px, area 44);
  dopo «Fatta», se parte il recupero, «Annulla» sta nel timer per 5 secondi (senza un avviso sopra); il gettone della gara è
  un'etichetta grigia bassa (26 px) dentro un'area di tocco di 40.
- **Scheda**: stato e blocco come righe; «Inizia» di ogni seduta è un comando di testo con ▶; i superset sono A1/A2 (B1/B2…) nel
  sottotitolo con una parentesi a sinistra (`.cell.ss`).
- **Pagina dell'esercizio**: gruppo, ruolo e attrezzatura in una riga (il resto dietro «ⓘ»), mappa alta circa 200 px subito sotto.
  Nel catalogo solo le stelle piene (il preferito si mette dalla stella in alto nella pagina dell'esercizio); il selettore degli
  esercizi le mostra tutte.
- **Testi lunghi**: una riga e «ⓘ» (avviso della settimana più carica, introduzione di Recupero e di «Com'è andata», interruttori
  delle Impostazioni).

## Revisione 0.43.0

- **Grafici a linee**: colore della palestra `--g-palestra` (come le barre), mai il lime.
- **Seduta**: nei lavori senza RPE previsto la fatica sta dietro «Fatica (RPE)», nella stessa riga di «Altro» (come nel dock); i due comandi aperti sono `--label` 600.
- **Riquadri a due colonne** (`.grid2`): un riquadro solo occupa tutta la riga.

## Revisione 0.44.0 (grafici)

Ogni grafico parte dal compito dei dati, poi viene il colore.

- **Forma**: eventi da contare per giorno → pallini (`strisciaGiorni`); quantità per periodo → barre verticali (`barChart`); parti con nome da confrontare → barre orizzontali in ordine, un solo colore (`barreOrizzontali`); andamento di una misura → linea (`lineChart`); più misure sugli stessi giorni → piccoli grafici uno sotto l'altro con un solo asse ciascuno (`graficiInsieme`), mai due scale nello stesso grafico.
- **Barre**: al massimo 24 px, estremità dei dati arrotondata (4 px) e base squadrata sulla linea dello zero, 2 px tra i pezzi impilati.
- **Linee**: 2 px, area al 10%, punti di 8 px con l'anello del colore di fondo, al massimo 16 punti (oltre, solo l'ultimo e i giorni isolati).
- **Riferimenti** (media, tua media): riga tratteggiata 6/4 da 1,5 px nel testo secondario, sempre con nome e numero (`ref-nome`).
- **Scale**: tacche su numeri tondi vicine ai dati (`tacche`); con numeri interi, tacche intere.
- **Richiamo**: il numero grande sopra il grafico non ripete un numero già scritto nella schermata (`sommarioVariazione`: variazione dalla prima misura).
- **Colori**: palestra `--g-palestra`, fuori palestra `--g-fuori`, orologio `--c-ultimate`, test `--c-test`; mai il lime. Testi dei grafici nei colori del testo, mai in quello della serie.
- Tabella dei dati sempre disponibile («Dati in tabella»); legenda da due serie in su.

## Revisione 0.58.0 (tutte le schermate)

Una domanda per ogni schermata: che cosa serve sapere o fare qui? Quello sta in vista; il resto è a un tocco, mai tolto.

- **Numeri** (`misure(...)` = card, `numeri(...)` = dentro una card): da due a quattro valori con la loro etichetta sulla stessa riga. Sostituisce le griglie scritte a mano in Oggi, attività, resoconto, test e Progressi.
- **Righe che si aprono** (`apribile(titolo, contenuto, { valore, sub, icon })`; più righe nello stesso elenco: `elencoApribile`): la riga dice già il dato principale, il dettaglio compare sotto. Un solo modo di aprire in tutta l'app, con `aria-expanded`. Niente titoli di sezione che si aprono.
- **Spiegazioni**: «ⓘ» accanto al titolo (`section(…, { info })`, `cardHead(…, { info })`, `groupH(titolo, spiegazione)`). Le avvertenze che cambiano una decisione restano scritte.
- **Pannelli**: da consultare → «✕» (`sheetBar(titolo, { onClose })`); da compilare → «Annulla» e la conferma con il suo nome.
- **Impostazioni**: una riga per scelta. Interruttore per sì/no, menu del telefono (`select.scelta`) per tre o più valori, controllo segmentato piccolo per due valori che si vogliono vedere insieme. Una sola scelta a tutta larghezza: il tema.
- **Oggi**: seduta, un suggerimento, ciò che riguarda oggi (agenda e sensazioni), settimana in una card.
- **Seduta**: in corso la barra è una riga sola (nome, tempo, serie); la fase della gara sta in testa all'elenco; a seduta chiusa ogni esercizio è una riga con il risultato e si apre per correggerlo.
- **Confronti e andamenti**: «70 → 87,5 kg» con la variazione a destra; la direzione la dà il segno, il colore solo dove «meglio» ha un significato (i test).
- **Grafici**: legenda e «Dati in tabella» sulla stessa riga; il nome della media in alto a destra, mai sopra la linea.
- **Numeri scritti** (`kgFmt`): virgola per i decimali, punto per le migliaia, al massimo un decimale (i test tengono i loro).
- **Schermata di blocco** (app per iPhone, `RecuperoWidget.swift`): stessa disposizione per tutta la seduta, a sinistra che cosa fare, a destra un tempo, sotto l'avanzamento in lime. Nessun pulsante.
- Due prove statiche in più: ogni icona usata esiste, ogni componente di `kit.js` usato è importato.

## Revisione 0.59.0 (flussi e pannelli)

Tre regole: **ogni pannello sta in una schermata, la stessa cosa si fa sempre nello stesso modo, l'ordine degli esercizi lo decide chi si allena.**

- **Righe dei moduli** (`kit.js`): `riga(etichetta, controllo, { sub, spiega })`, `rigaInterruttore`, `rigaNumero` («− valore +», il valore si può anche scrivere). Una scelta per riga; la spiegazione dietro «ⓘ» accanto all'etichetta. Per i tempi `tempoBreve` («1′30») a riposo e secondi mentre si scrive.
- **Sforzo** (`scalaSforzo`): la stessa domanda da 1 a 10, con gli stessi estremi e la stessa spiegazione, in fine seduta, attività, giornate di torneo e allenamento di campo. Il nome accessibile dice sempre «Sforzo…».
- **Scelte multiple**: chip con la spunta (`.checks`) o cerchio a destra negli elenchi (`.scelta-cerchio`); mai i quadratini del browser. Nei moduli le chip vanno a capo (`.chips.wrap`): la riga che scorre resta solo ai filtri.
- **Pannello della seduta prevista** (`ui/sedutaPrevista.js`): unico punto per vedere, iniziare, spostare o saltare una seduta prevista; il «⋯» di Oggi, «e altri N» e il Calendario aprono lo stesso.
- **Riordino** (`ui/riordina.js`): maniglia a destra della riga, trascinamento con gli eventi del puntatore, scorrimento ai bordi, frecce da tastiera; un gesto interrotto annulla. Restano «Sposta su/giù» nel pannello dell'esercizio per chi non può trascinare.
- **Azioni rare e distruttive** nel menu «⋯» in alto (seduta, attività, esercizio), mai in rosso in fondo a una pagina che si consulta.
- **Titoli dei pannelli**: fino a due righe, mai a contatto con i pulsanti. Niente maiuscoletto.
- **Moduli a passi**: introduzione e avvisi solo all'inizio e nel riepilogo.

## Revisione 0.60.0 (aspetto)

**Dove dice cose diverse dalle sezioni precedenti, vale questa.** Riferimenti: Fitness, Salute, Timer e Impostazioni di iPhone. Il contenuto resta web: nessuna imitazione di parti di sistema dove il sistema non c'è.

- **Tono della schermata** (`page({ tono })` → `data-tono`, variabile `--tono`): una luce tenue in alto, dello stesso colore dell'argomento. Senza tono: palestra. Mai sotto il testo lungo, sparisce scorrendo.
- **Lime**: pulsante principale, avanzamento, oggi e **tutto ciò che è palestra** (icone, barre, muscoli, voce attiva della barra). Le scelte (chip, giorni, sforzo, spunte) restano neutre ma **invertite**: `--sel` con testo `--on-sel`. I controlli segmentati restano come in iOS.
- **Un colore per misura**, uguale ovunque: durata `--c-tempo`, sforzo `--c-sforzo`, volume `--c-volume`, sensazioni e battito `--c-cuore`. Nei numeri si passa come quarto elemento: `numeri(['Durata', '68', 'min', 't-tempo'])`. Il colore non dice mai «bene» o «male».
- **Card in evidenza** (`.evidenza`): una per schermata, la cosa che conta adesso (seduta di oggi, riepilogo di fine seduta, scheda attuale, mappa dell'esercizio).
- **Anelli** (`ui/anelli.js`): `anello()` per una quota (settimana, seduta, recupero), `anelloGiorno()` per un giorno del calendario: pieno = svolto, metà = parziale o in corso, tratteggiato = previsto. Lo stato è sempre anche nel nome accessibile.
- **Figure** (`ui/mappaMuscoli.js`): `miniatura(ex)` nelle righe degli esercizi (un ritaglio della sagoma, o il simbolo del movimento per salti, sprint, equilibrio, lanci), `miniMappa(muscoli)` nella seduta di oggi e a fine seduta. Sempre decorative: nome e muscoli sono scritti.
- **Icone piene** (`icon(nome, classe, { piena: true })`): dentro i tondi, nelle intestazioni e nella voce attiva della barra; a contorno nei menu e nei comandi. Tondi `t-*` per gli argomenti, quadrati pieni `q-*` solo in Profilo e nelle sue pagine.
- **Forme**: card 26, pannelli 30, campi 16, pulsanti a capsula. «Indietro» è solo la freccia nel cerchio di vetro (il nome accessibile resta).
- **Schermata di blocco e Dynamic Island** (`RecuperoWidget.swift`): anello a sinistra, che cosa fare al centro, tempo a destra, una capsula per serie sotto (fino a 30 serie, poi una barra). In recupero l'anello si svuota da solo, altrimenti mostra le serie fatte. Nessun pulsante. A recupero finito la vista scade e passa a «Tocca a te», ma il momento lo sceglie iOS (nel simulatore non accade): perciò anche «0:00» con l'anello vuoto deve restare chiaro. **Per vederla davvero** senza un iPhone: flusso «App iOS (TestFlight)» con «anteprima» acceso (`ios-app/anteprima`), che la fotografa nel simulatore.

## Revisione 0.69.0 (app nativa)

Vale solo per `ios-nativa/` e **sopra le sezioni più vecchie**. Il principio: *prima il dato o l'azione del momento, poi il resto; la stessa cosa sempre nello stesso posto*.

**Misure** (`Misura` in `Tema/Colori.swift`, mai numeri sparsi): bordo della pagina 16, tra i blocchi 12, prima di una sezione 14 in più, raggio delle card 22 e della card principale 28, interno 14, tocco minimo 44.

**Un contenitore per gruppo.** Righe che si leggono insieme stanno in una card sola con i divisori: righe apribili consecutive (`Apribili`), giorni della settimana, esercizi chiusi della seduta. Una card per ogni riga allunga la pagina e fa sembrare tutto ugualmente importante.

**Livelli di scelta.** Le schede della pagina sono un controllo segmentato; il periodo da guardare è `periodo(…)`, capsule leggere in una riga che scorre; mai due controlli segmentati uno sotto l'altro. Le scelte di un modulo con parole simili stanno in `chips(…, { forma: 'griglia' })`.

**Comandi.** Azioni brevi e affiancate con `scorciatoie`; «aggiungi» in alto a destra; la decisione di una pagina lunga (Avanti, Approva, Mostra) in `fondo`, sotto il pollice. Un solo pulsante principale.

**Barra delle schede**: sempre intera (`BarraFissa`), scelta dell'utente.

**Seduta.** L'avanzamento è una barra sottile sotto il titolo (`TitoloSeduta`), non nel contenuto. L'ultima volta sta nella riga della serie, allineata a destra; con il testo molto grande, a seduta chiusa o se l'altra volta le serie erano di più torna una riga sola. Il pannello ha una riga di comandi: «⋯», eventuale conto alla rovescia, «Fatta». Dietro «⋯» stanno fatica, lati diversi, copia, nota, qualità, disagio e «Togli». La fatica resta aperta da sola se la serie prima l'aveva. Nessuna riga compare o sparisce mentre si toccano «−» e «+».

**Avvisi.** Il colore d'attenzione solo quando c'è qualcosa da fare o da cui guardarsi; un dato che manca è un'informazione.

## Analisi di un video 0.76 (app nativa)

Vale sopra la sezione che segue. Che cosa si misura e quanto fidarsi: [`ANALISI_VIDEO.md`](ANALISI_VIDEO.md).

**L'ordine della pagina**: quanto fidarsi in una riga (forma, colore, parola), che cosa fare, tre numeri, video, «Come ti muovi», ripetizioni, carico e video. Un solo pulsante lime. Tutto il resto dietro «ⓘ» e «⋯».

**Tre stati, sempre gli stessi segni.** Misurata: cerchio pieno con la spunta, verde. Stimata: cerchio mezzo pieno, arancio. Non disponibile: cerchio con il trattino, grigio. Mai una percentuale di affidabilità.

**Il video** porta sopra tre strati che si accendono e si spengono (Corpo, Angoli, Bilanciere). Scheletro bianco con bordo scuro, percorso lime in salita e bianco in discesa. Il grafico sotto scorre insieme al video: un tocco sul grafico porta lì il video. Una ripetizione scelta restringe tutto.

**Una curva per volta**, scelta con le capsule. Gli angoli si scrivono «circa 95°», di cinque in cinque, con il margine sotto il grafico.

**La fotocamera** dice una cosa sola per volta. Durante il conto alla rovescia la dice in grande, con un bordo verde o arancio che si vede da tre metri. Prima che il corpo si veda c'è una sagoma tratteggiata; poi lo scheletro.

**Eliminare**: si dice sempre che cosa resta.

## Velocità del bilanciere 0.74 e 0.75 (app nativa)

**Prima che cosa fare.** Il consiglio è una frase grande («Prova 82,5 kg»), una riga di motivo e al massimo un pulsante principale: «Segna la serie» finché la serie non è segnata, poi «Usa 82,5 kg». Fatica con i numeri della scala, dati dietro «Perché?». Il simbolo accompagna sempre il testo; nessun rosso per «scendi».

**La fascia** è una striscia: la media per lo scopo in lime tenue, il proprio solito come una tacca, la serie di adesso come un punto. I tre valori sono sempre scritti sotto.

**Come si muove il bilanciere**: un segno di spunta o un triangolo, il titolo che dice già la risposta, il numero a destra, che cosa provare sotto. Le salite una sull'altra partono dallo stesso punto, con la verticale tratteggiata; lo spostamento di lato è ingrandito e lo si dichiara.

**Prima quanto fidarsi, poi i numeri.** In cima ai risultati c'è la qualità della misura, con forma, colore e testo; i motivi stanno dietro «ⓘ». Una misura scarsa mostra il movimento e dice di non usarla per i confronti.

**Tre numeri, poi il resto.** Più veloce, ultima, calo. Poi la ripresa con il percorso della ripetizione che si sta guardando (salita lime, discesa bianca: qui il lime è avanzamento), l'andamento e le ripetizioni: un tocco apre i dettagli e porta lì la ripresa.

**Il disco si sceglie da vicino.** Un tocco sul disco, poi l'immagine si avvicina da sola: cerchio da trascinare, pallino per la grandezza, «−» e «+». Il pulsante principale è uno: «Analizza».

**Velocità** sempre con due decimali e «m/s»; «più veloce» e «più lenta», mai «meglio» o «peggio».

## Revisione 0.72 e 0.73 (app nativa)

**Prima la risposta.** Progressi apre con una frase, il suo numero e un grafico (`evidenza`); il resto sta in «Altri dati». Il Calendario apre sulla settimana; mese ed elenco a un tocco.

**Grafici.** La scala finisce poco sopra il valore più alto; la media sta nella legenda, non sopra le barre; ogni grafico ha una descrizione per VoiceOver. «Tutto insieme» mostra al massimo due misure, ognuna con il suo colore, la sua scala e una frase: mai una correlazione.

**Un pannello di sistema solo dove serve.** Fotocamera, codice QR e confronto dei filmati sono schermate native a sé (`Finestre.mostra`): un solo pulsante lime, le altre azioni neutre.

**Riepilogo della settimana.** Numeri, poi differenze, poi una proposta. Mai festeggiamenti, serie di giorni o confronti con altri.
