# Analisi di un video: bilanciere e corpo

Come l'app misura una serie da un filmato, che cosa significa ogni numero, quanto può sbagliare e che cosa **non** si può sapere. Vale solo per l'app nativa (`ios-nativa/`).

La regola che viene prima di tutte: ogni misura è **misurata**, **stimata** o **non disponibile**, e la schermata lo dice. Un numero che non si può sapere non si scrive.

- [In breve](#in-breve)
- [Come è fatto](#come-è-fatto)
- [Aggiungere un esercizio](#aggiungere-un-esercizio)
- [Le misure, una per una](#le-misure-una-per-una)
- [Quando una misura non vale](#quando-una-misura-non-vale)
- [Come si leggono](#come-si-leggono)
- [Le soglie](#le-soglie)
- [Quanto sbaglia](#quanto-sbaglia)
- [Quale riconoscitore, e perché](#quale-riconoscitore-e-perché)
- [Piano di validazione](#piano-di-validazione)
- [Prestazioni](#prestazioni)
- [Fonti](#fonti)

## In breve

| Che cosa | Da dove viene | Stato migliore possibile |
|---|---|---|
| Ripetizioni, durata di salita, discesa e sosta | orari veri dei fotogrammi | misurata |
| Velocità media, corsa, percorso del bilanciere | disco di diametro noto, telefono di lato | misurata |
| Velocità massima, punto più duro | come sopra, almeno 60 fotogrammi al secondo | misurata |
| Accelerazione | come sopra, almeno 120 fotogrammi al secondo e qualità buona | stimata |
| Angoli di ginocchio, anca, busto, coscia, gamba, gomito | corpo riconosciuto da una fotocamera sola, di lato | stimata |
| Spostamenti di bacino, ginocchia e mani | corpo visto da davanti, in parti della larghezza delle spalle | stimata |
| Gradi di valgo, forze, carico sulla schiena, massimale, rischio di farsi male | — | **non disponibile, mai** |

## Come è fatto

Nove parti separate. Ognuna si cambia senza toccare le altre.

| Parte | Dove | Che cosa fa |
|---|---|---|
| 1. Ripresa | `App/Video/Fotocamera.swift`, `Guida.swift` | 1080p a 240, 120 o 60 fotogrammi al secondo, posa breve, niente stabilizzazione; salva campo visivo e inclinazione. Prima di partire controlla telefono, luce e corpo |
| 2. Corpo | `Nucleo/Sources/Visione/PosaVision.swift` (`StimatorePosa`) | dai fotogrammi ai punti del corpo. Il resto riceve solo punti: il riconoscitore si cambia qui |
| 3. Attrezzo | `Nucleo/.../Bilanciere/RicercaDisco.swift`, `Inseguitore.swift` | trova il disco e lo segue su ogni fotogramma sotto il pixel |
| 4. Scala | `Bilanciere/Livella.swift`, `Fermezza.swift` | raddrizza la prospettiva con la gravità, toglie i movimenti del telefono, converte i pixel in metri |
| 5. Movimento | `Movimento/Segnale.swift`, `TracciaCorpo.swift` | orari veri, passo costante, filtri senza ritardo, quale persona e quale lato, articolazioni coperte, angoli |
| 6. Ripetizioni | `Bilanciere/Analisi.swift`, `Movimento/MisuraCorpo.swift` | salite, discese, soste. Le conta il disco; senza disco, il corpo |
| 7. Tecnica | `motore/movimento/tecnica.js` | che cosa dire, esercizio per esercizio |
| 8. Affidabilità | `motore/movimento/affidabilita.js` | misurata, stimata o non disponibile, con il perché e il rimedio |
| 9. Schermata e storico | `App/Video/`, `motore/pagine/`, record `vel-…` e `mov-…` | video, grafici, serie, confronti |

**Swift misura, JavaScript decide.** Le regole restano una volta sola, nel motore, e si provano in pochi secondi con Node. `Lettura.swift` mette insieme disco, corpo e sfondo ricevendo solo posizioni e orari: tutta la catena si prova senza telefono.

**Bilanciere e corpo sono indipendenti.** Se le ginocchia sono coperte la velocità resta; se il disco non si vede restano ripetizioni, tempi e angoli.

**Niente esce dal telefono.** Nessuna rete, nessun fotogramma salvato a parte. Nel diario vanno solo numeri. Il video si può tenere, alleggerire, togliere tenendo i risultati, o eliminare con tutto.

**Che cosa si guarda e quando.** Il disco su ogni fotogramma: a 240 al secondo i tempi sono precisi. Il corpo 30 volte al secondo (15 se il telefono è molto caldo), su una coda sua con al massimo tre fotogrammi in attesa: i gesti con i pesi stanno sotto i 2–3 Hz. Lo sfondo 20 volte al secondo.

**Il disco copre il corpo.** Con un bilanciere succede sempre. Un'articolazione dentro il cerchio del disco vale «non vista», qualunque sicurezza dichiari il riconoscitore. Tre cose si ricavano, e si dice: una caviglia coperta, se il piede sta fermo; le spalle sotto un bilanciere, che stanno dov'è il suo centro (riportato dal piano del disco a quello del corpo); il ginocchio, dalla distanza tra fianco e caviglia.

## Aggiungere un esercizio

Una riga in `ios-nativa/motore/movimento/profili.js`. Il profilo dice:

- `attrezzo`: `disco` (diametro noto: metri e m/s) o `corpo` (nessuna scala: conteggio, tempi, angoli);
- `viste`, `vedere`: da dove riprendere e che cosa deve stare nell'immagine;
- `angoli`, `guida`: quali angoli hanno senso e quale punto conta le ripetizioni senza disco;
- `parteDalBasso`, `inGiu`, `gamba`, `piediFermi`, `gambaTesa`, `suSpalle`, `sdraiato`: come si riconoscono le fasi e che cosa si può ricavare;
- `osserva`, `varianti`, `limiti`: quali osservazioni valgono, quali varianti non si confrontano tra loro, che cosa la ripresa non può dire.

Serve codice nuovo solo per un'osservazione nuova (una funzione in `tecnica.js`) o un riferimento metrico nuovo. Una prova controlla che ogni campo, vista e angolo esista anche in `Profilo.swift`.

**Esercizi con un profilo:** squat dietro e davanti; stacco con trap bar (maniglie alte e basse), convenzionale, sumo, rumeno; hip thrust; panca con bilanciere, presa stretta e manubri; military press e push press; rematore; bulgaro, affondi, split squat, step up; goblet squat; curl, alzate, trazioni, lat machine, leg press e altri. Un bilanciere senza profilo dà comunque velocità e percorso.

**Perché non gli stessi criteri per tutti.** Nello stacco sumo le ginocchia vanno in fuori: di lato i loro angoli non sono quelli veri, e non si mostrano. Nella panca il corpo sdraiato si riconosce male (fotogrammi usabili 73,6% contro 99,7% nello squat, [Turner 2026](https://arxiv.org/abs/2608.24384)): si misura solo il bilanciere. Con le maniglie alte della trap bar la corsa è più corta del 22% ([Lockie 2018](https://doi.org/10.1519/JSC.0000000000001781)): alte e basse non si confrontano.

## Le misure, una per una

### Bilanciere (serve il disco)

La scala è `raggio vero del disco ÷ raggio in pixel`. Il diametro lo sceglie l'utente (45 cm è solo il valore proposto). Tutto è in **verticale**, salvo dove è scritto altro. Posizioni filtrate a 10 Hz (Butterworth di quarto ordine, senza ritardo; meno se i fotogrammi sono pochi).

| Misura | Unità | Come si calcola |
|---|---|---|
| Salita | s | da quando la velocità verticale supera 0,02 m/s a quando torna sotto, per almeno 10 cm (Renner 2024) |
| Velocità media | m/s | corsa ÷ durata di tutta la salita |
| Velocità massima | m/s | valore più alto della derivata dell'altezza nella salita |
| Corsa | cm | altezza alla fine meno altezza all'inizio della salita |
| Discesa | s, m/s | durata e velocità media del tratto in giù che precede la salita |
| Sosta | s | dalla fine della discesa all'inizio della salita |
| Velocità lungo la strada | m/s | lunghezza vera del percorso ÷ durata: mai più bassa di quella verticale. Resta nel diario, non si mostra accanto all'altra |
| Spostamento avanti e indietro | cm | ampiezza orizzontale nella salita |
| Punto più duro | % della corsa, m/s | minimo di velocità tra due massimi, almeno un decimo sotto il primo. La zona va dal primo massimo al minimo. Può non esserci: nello squat libero si è visto in 10 persone su 15 ([van den Tillaar 2014](https://doi.org/10.2478/hukin-2014-0061)) |
| Accelerazione | m/s² | derivata seconda dell'altezza, valore più alto. Solo a 120 fotogrammi al secondo |
| Calo | % | (più veloce − ultima) ÷ più veloce. Il riferimento è la ripetizione **più veloce**, non la prima |
| Potenza | W | carico × 9,81 × velocità media: solo sul bilanciere, senza il peso del corpo |

È la velocità **del bilanciere**. Quella del corpo non si dà mai in m/s: il corpo non ha una scala.

### Corpo di lato (piano sagittale)

Punti filtrati a 4 Hz. Un salto di un punto solo si scarta. Un buco oltre 0,25 s resta un buco. Un estremo vale solo se si è visto anche subito prima e subito dopo.

| Angolo | Zero | Tra |
|---|---|---|
| Ginocchio | gamba dritta | coscia e gamba |
| Anca | corpo disteso | busto e coscia |
| Gomito | braccio dritto | braccio e avambraccio |
| Busto | verticale vera, positivo in avanti | linea anca–spalla (con il bilanciere sulle spalle: anca–bilanciere) |
| Coscia | orizzontale; sotto zero l'anca è più bassa del ginocchio | linea anca–ginocchio |
| Gamba | verticale, positivo se il ginocchio va avanti | linea caviglia–ginocchio |

**Che cosa si ricava quando non si vede.** Il disco è davanti al corpo, e il riconoscitore mette lo stesso un punto dove non può vedere. Quindi:

- un'articolazione **dentro il cerchio del disco è «non vista»**, qualunque sicurezza dichiari il riconoscitore: il fianco entro 0,6 del raggio (si capisce anche da busto e coscia), il ginocchio entro 0,8, le altre entro 0,97;
- un **piede fermo** è dove lo si è visto prima e dopo; con il bilanciere **sulle spalle**, le spalle sono al centro del disco;
- il **ginocchio** negli squat e negli stacchi si ricava anche dalla distanza tra fianco e caviglia: a gamba tesa quella distanza è coscia + gamba, e quando il ginocchio si piega si accorcia di una quantità nota (coscia e gamba sono lunghe quasi uguali). Oltre 60° vale questo valore, sotto 45° quello visto direttamente, in mezzo una media pesata. Se i due differiscono di oltre 25° il ginocchio manca. Chi in cima non stende del tutto le gambe sposta il valore di poco: a 90°, 2° in meno se resta piegato di 20°;
- da che parte guarda il corpo lo dice il viso, e se non si vede il ginocchio;
- **se la ripresa è di lato lo dice il disco**, quando si segue: è tondo entro 23° (rapporto tra i raggi da 0,92 in su), ed è sullo stesso asse delle spalle. Senza disco lo dice la larghezza delle spalle (0,3 e 0,525 del busto).

Tutto ciò che è ricavato è segnato come tale nel record e detto in «Quanto fidarsi».

Di ogni ripetizione si tengono partenza, arrivo, minimo, massimo e quanto cambia nel primo 40% della salita. Non c'è l'angolo della caviglia: il riconoscitore non dà la punta del piede.

### Corpo da davanti

Niente gradi. Tutto in parti della larghezza delle spalle, che è la misura del proprio corpo.

| Misura | Che cos'è |
|---|---|
| Bacino di lato | quanto il punto in mezzo alle anche si sposta rispetto al punto in mezzo ai piedi |
| Ginocchia vicine | quanto le ginocchia sono più vicine in salita che in discesa **alla stessa altezza** |
| Mani | gradi della linea tra le due mani: se un lato sale prima |

## Quando una misura non vale

| Condizione | Che cosa cade | Che cosa resta |
|---|---|---|
| Nessun disco indicato, o telefono non di lato | metri, m/s, percorso | ripetizioni, tempi, corpo |
| Disco piccolo, coperto, che si avvicina o visto di sbieco | qualità «discreta» o «scarsa». «Scarsa»: fuori da confronti e consigli | il corpo, se si vede |
| Meno di 30 fotogrammi al secondo | velocità | conteggio |
| Meno di 60 | velocità massima, punto più duro | velocità media (sotto i 55 la qualità non è mai «buona») |
| Meno di 120 | accelerazione | tutto il resto |
| Filmato preso da Foto | «quanto sale dritto»: la verticale non è nota | velocità, con il rischio di un rallentato dai tempi cambiati (si avvisa) |
| Corpo di sbieco (circa 45°) | angoli: a quella vista sbagliavano di 14–40° | conteggio, bilanciere |
| Corpo sdraiato | angoli | bilanciere, conteggio |
| Articolazione vista in meno dell'80% del tratto | quell'angolo in quella ripetizione | gli altri angoli |
| Il disco copre un'articolazione | ciò che non si può ricavare (di solito anca e coscia nella trap bar) | busto, ginocchio, bilanciere. Si dice, ma non è un errore della ripresa |
| Altra persona vicina, telefono mosso, corpo piccolo | si segnala, con il rimedio | tutto, come stima |

**Prospettiva e distorsione.** Il telefono inclinato si raddrizza con la gravità misurata alla ripresa. Il disco è 40–50 cm più vicino del corpo: si corregge solo dove serve (spalle ricavate dal bilanciere). La distorsione della lente dell'iPhone non è pubblicata e non si corregge: il controllo è interno, perché un disco che cambia grandezza nel fotogramma abbassa la qualità. L'effetto delle righe lette in tempi diversi è circa lo 0,6% a 240 fotogrammi al secondo.

**Due telefoni** ripresi insieme permetterebbero gli angoli in tre dimensioni (è ciò che fanno Pose2Sim e OpenCap). Oggi non ci sono e non servono per nessuna misura: la struttura non lo impedisce, perché ogni ripresa ha già il suo tempo, la sua inclinazione e i suoi punti.

**Un movimento fuori dal piano** (busto ruotato, ginocchia in fuori) da una fotocamera non si vede: cambia l'angolo mostrato senza che si possa sapere di quanto. Per questo gli angoli restano stime anche con una ripresa perfetta, e per questo niente ricostruzioni in 3D.

## Come si leggono

1. **Il confronto è con sé stessi.** «Da guardare» nasce solo da un cambiamento dentro la serie, più grande dell'errore, che resta fino all'ultima ripetizione. Una tecnica diversa da quella dei libri non è un errore.
2. **Un angolo si dice «circa» e di cinque in cinque.**
3. **Nel tempo** si confrontano solo riprese con stesso esercizio, variante, vista, metodo e riconoscitore, senza difetti che spostano gli angoli; per la velocità anche lo stesso carico.
4. **Dove corpo e bilanciere dicono la stessa cosa** vale il bilanciere, che è in centimetri.
5. **Il corpo non cambia mai il consiglio sul peso** (`docs/PROGRAMMAZIONE.md`): lo decidono ripetizioni, fatica, velocità e percorso del bilanciere.
6. **Mai** diagnosi, rischio, voti, gradi di valgo.

Che cosa c'è dietro le osservazioni:

| Osservazione | Perché così |
|---|---|
| Profondità | si dice qual è e se cala. «Squat profondo» negli studi non ha una definizione unica ([Flores 2020](https://doi.org/10.1519/JSC.0000000000002509)): nessuna profondità è «giusta» |
| Busto inclinato | dipende da leve, carico, posizione del bilanciere e variante. Si segnala solo se cresce nella serie |
| Le anche partono prima | con carichi alti le ginocchia si stendono più in fretta delle anche e il busto si piega all'inizio della salita ([Bakhshinejad 2025](https://doi.org/10.1186/s40798-025-00921-x)): comune, detto come tale |
| Ginocchio oltre la punta del piede | non si segnala: impedirlo sposta il carico su anca e schiena ([Fry 2003](https://doi.org/10.1519/1533-4287(2003)017<0629:eokpoh>2.0.co;2), [List 2013](https://doi.org/10.1519/JSC.0b013e3182736034)) |
| Trap bar | busto più dritto e ginocchia più piegate dello stacco con il bilanciere ([Swinton 2011](https://doi.org/10.1519/JSC.0b013e3181e73f87)); molti non hanno un punto più duro (Lockie 2018): la sua assenza non si segnala |
| Ginocchia che si avvicinano | uno spostamento visto, mai un angolo: i gradi da una fotocamera non seguono quelli veri (ICC 0,03–0,30, [SPLYZA](https://doi.org/10.3390/s26237436); r = 0,20, [Haberkamp 2022](https://doi.org/10.1016/j.jbiomech.2022.111333)) |

## Le soglie

Stanno tutte in `motore/movimento/soglie.js`. «Banco» = misurata qui sotto; «scelta» = regola prudente del progetto, non presa da uno studio.

| Soglia | Valore | Origine | A che cosa serve |
|---|---|---|---|
| `angolo.cambioSerie` | 10 | banco | gradi tra prime e ultime ripetizioni: tra due ripetizioni la misura oscilla di 1,2–3,4° (deviazione standard), 10° è circa tre volte tanto |
| `angolo.cambioSedute` | 15 | banco | gradi tra sedute: si aggiunge la posizione del telefono. Uno studio indipendente trova ±14,7° tra due ripetizioni ([10.3390/sports14120594](https://doi.org/10.3390/sports14120594), riassunto) |
| `angolo.arrotonda` | 5 | scelta | passo con cui si scrivono i gradi |
| `angolo.parallela` | 5 | scelta | gradi attorno all'orizzontale in cui la coscia è «circa parallela» |
| `angolo.fotogrammiMin` | 12 | scelta | sguardi al secondo sul corpo, sotto cui gli estremi possono sfuggire |
| `fronte.spostamento` | 0,15 | banco | parti della larghezza delle spalle. Chi si muove normalmente resta sotto 0,14 (bacino) e 0,13 (ginocchia) in 95 ripetizioni su 100 |
| `fronte.inclinazione` | 8 | banco | gradi della linea tra le mani: l'errore tipico è 4,5° |
| `serie.ripetizioniMin` | 3 | scelta | ripetizioni viste bene per parlare di un cambiamento |
| `serie.giorniSolito` | 6 | scelta | giorni da cui si ricava il proprio solito |
| `serie.giorniMin` | 2 | scelta | giorni che servono perché un solito esista |
| `fps.media` | 30 | banco | fotogrammi al secondo per velocità media, corsa e tempi |
| `fps.picco` | 60 | banco | per velocità massima e punto più duro |
| `fps.accelerazione` | 120 | banco | per l'accelerazione |
| `corpo.copertura` | 0,8 | scelta | parte dei fotogrammi in cui il corpo si deve riconoscere |

Margini scritti accanto agli angoli (errore del valore estremo, arrotondato per eccesso a 5°): ginocchio 10°, anca 10°, busto 5°, coscia 10°, gamba 15°, gomito 15° (il banco non lo copre: vale il peggiore).

## Quanto sbaglia

### Bilanciere: scene costruite

Filmati **disegnati** in prospettiva, dove la velocità vera si conosce (`ProveBilanciere.swift` e undici scene più dure: disco inclinato, montante davanti, poca luce, rumore, telefono storto, lontano). **Non sono riprese vere.**

| Caso | Velocità media | Altro |
|---|---|---|
| 120–240 fotogrammi al secondo | entro 0,02 m/s | massima entro 0,03 (0,06 con un montante), corsa entro 0,3 cm |
| 60 | entro 0,022 m/s | |
| 30 | entro 0,052 m/s sulle ripetizioni veloci | mai «buona» |
| telefono a terra e inclinato | come sopra | corsa entro 1,3 cm |
| accelerazione | — | entro 0,25 m/s² sopra i 100 fotogrammi al secondo, 0,6 sotto |

### Corpo: persone vere con riferimento ottico

REHAB24-6 ([Zenodo 13305826](https://doi.org/10.5281/zenodo.13305826)): dieci persone, telecamere a 30 fotogrammi al secondo e sistema ottico a marcatori. Usati squat (9 riprese) e affondi (9 riprese). I dati sono CC BY-NC: servono solo a misurare l'errore, non entrano nell'app né nel repository. **Limiti:** esercizi a corpo libero, senza bilanciere né dischi, in una stanza ordinata. I punti dei modelli passano dallo stesso codice Swift dell'app (`BancoPosa angoli`).

Vista di lato, errore del valore estremo di ogni ripetizione (RMSE, gradi) e, tra parentesi, quanto oscilla tra due ripetizioni della stessa persona (deviazione standard dell'errore):

Squat, 98 ripetizioni:

| Riconoscitore | Ginocchio | Anca | Busto | Coscia | Gamba |
|---|---|---|---|---|---|
| **Apple Vision (quello dell'app)** | 4,2 (2,5) | 7,9 (3,4) | 2,9 (1,3) | 8,5 (2,4) | 11,1 (1,7) |
| BlazePose, versione pesante | 3,1 (2,3) | 8,8 (3,1) | 2,9 (1,3) | 8,8 (2,6) | 9,5 (1,9) |
| RTMPose-m | 4,4 (2,4) | 7,6 (2,7) | 2,9 (1,5) | 8,7 (2,3) | 11,9 (1,7) |
| RTMPose-s | 4,5 (2,4) | 8,0 (2,8) | 3,4 (1,5) | 9,1 (2,5) | 11,0 (1,8) |
| punti perfetti: i marcatori proiettati | 5,8 (3,4) | 6,7 (1,8) | 1,9 (0,3) | 3,4 (1,3) | 1,9 (1,4) |

Affondi, 88 ripetizioni (qui il ginocchio è solo quello visto):

| Riconoscitore | Ginocchio | Anca | Busto | Coscia | Gamba |
|---|---|---|---|---|---|
| **Apple Vision (quello dell'app)** | 6,2 (2,7) | 6,7 (2,7) | 3,4 (2,1) | 3,9 (1,6) | 8,4 (1,3) |
| BlazePose, versione pesante | 4,3 (2,3) | 9,1 (3,0) | 3,0 (1,7) | 5,5 (1,8) | 8,4 (3,0) |
| RTMPose-m | 5,9 (2,3) | 7,2 (3,2) | 4,0 (2,3) | 4,8 (1,8) | 8,7 (3,3) |
| RTMPose-s | 6,3 (2,9) | 7,3 (3,3) | 3,5 (2,0) | 4,0 (1,7) | 8,2 (4,7) |
| punti perfetti: i marcatori proiettati | 1,5 (1,2) | 6,5 (2,8) | 1,0 (0,5) | 1,8 (0,7) | 1,3 (0,5) |

Vista riconosciuta con Vision negli squat: 9 riprese di lato su 9, 9 a 45° su 9, 8 da davanti su 9 (una letta «di sbieco»: niente numeri, non numeri sbagliati). In cima alla salita l'anca risulta 14° più distesa del vero con ogni riconoscitore, e anche con i punti perfetti: per questo la chiusura si guarda solo come differenza tra le ripetizioni.

L'errore tra ripetizioni è circa la metà di quello assoluto, o meno: **i cambiamenti nella serie sono più affidabili del numero**. Anche con punti perfetti presi dal sistema ottico, proiettati nella stessa inquadratura, resta un errore di circa 6° al ginocchio e 7° all'anca nello squat: è il limite di una fotocamera sola e di come si definisce il centro dell'anca, non del modello.

Vista da davanti (squat, contro i marcatori proiettati). Errore quadratico medio e, tra parentesi, quanto va d'accordo con il vero (correlazione):

| Riconoscitore | Bacino (larghezze di spalle) | Ginocchia vicine (larghezze di spalle) | Mani (gradi) |
|---|---|---|---|
| **Apple Vision**, 87 ripetizioni | 0,060 (0,71) | 0,020 (0,90) | 4,5 (0,56) |
| BlazePose, 96 | 0,049 (0,79) | 0,034 (0,85) | 3,9 (0,63) |
| RTMPose-m, 96 | 0,040 (0,86) | 0,019 (0,93) | 2,9 (0,82) |
| RTMPose-s, 96 | 0,041 (0,85) | 0,020 (0,92) | 3,9 (0,66) |

Con le regole dell'app e i punti di Vision, nessuna delle 8 serie è stata segnalata a torto. Una, con le mani storte di 10°, non è stata vista: le ginocchia da davanti si leggono bene, bacino e mani in modo più grossolano, e l'app preferisce tacere.

A 45° gli angoli sbagliano di 14–40°: la ripresa si riconosce come «di sbieco» e non si mostrano.

**Con un disco davanti.** Le stesse persone, con un disco da 45 cm disegnato sopra il filmato: sulle spalle, come nello squat, o in mano, come nella trap bar. Il disco è finto e troppo pulito, ma la parte coperta è coperta davvero. RMSE del valore più alto, tra ripetizioni, e in quante ripetizioni si è letto:

| Disco | Riconoscitore | Ginocchio alla partenza | Busto massimo | Anca massima | Coscia minima |
|---|---|---|---|---|---|
| nessuno | **Apple Vision** | 4,2 (2,5), 96 su 96 | 2,8 (1,2), 96 su 96 | 7,9 (3,3), 96 su 96 | 8,6 (2,4), 96 su 96 |
| nessuno | BlazePose | 3,1 (2,2), 96 su 96 | 2,9 (1,3), 96 su 96 | 8,8 (3,0), 96 su 96 | 8,8 (2,5), 96 su 96 |
| nessuno | RTMPose-s | 4,6 (2,4), 96 su 96 | 3,3 (1,5), 96 su 96 | 8,0 (2,8), 96 su 96 | 9,2 (2,5), 96 su 96 |
| sulle spalle | **Apple Vision** | 4,6 (2,7), 89 su 96 | 3,3 (1,3), 89 su 96 | 6,7 (2,7), 89 su 96 | 8,0 (2,4), 89 su 96 |
| sulle spalle | BlazePose | 9,3 (4,7), 87 su 96 | 6,2 (2,0), 93 su 96 | 10,0 (4,7), 93 su 96 | 9,7 (3,9), 93 su 96 |
| sulle spalle | RTMPose-s | 5,4 (3,0), 95 su 96 | 2,4 (1,7), 96 su 96 | 9,4 (2,9), 95 su 96 | 9,8 (2,4), 95 su 96 |
| in mano | **Apple Vision** | 7,5 (2,9), 96 su 96 | 3,8 (1,4), 96 su 96 | — (5 su 96) | — (5 su 96) |
| in mano | BlazePose | 3,0 (2,3), 96 su 96 | 2,6 (1,1), 96 su 96 | — (7 su 96) | — (7 su 96) |
| in mano | RTMPose-s | 4,4 (2,3), 96 su 96 | 3,8 (1,7), 96 su 96 | — (6 su 96) | — (6 su 96) |

Con il disco sulle spalle Vision è quello che peggiora meno. Con il disco in mano il ginocchio, ricavato dalla lunghezza della gamba, risulta in media 6° meno piegato del vero (in una persona su nove 13°, più del margine di 10° che l'app dichiara): lo scarto è quasi uguale a ogni ripetizione, quindi i cambiamenti nella serie restano leggibili (2,9°) e il numero è un'indicazione. Anca e coscia con il disco in mano mancano quasi sempre: l'app dice «non disponibile». La ripresa è stata riconosciuta come «di lato» in 18 filmati su 18. In 2 filmati su 18 è stata contata una ripetizione in più: con un bilanciere vero le conta il disco, non il corpo.

Senza la regola «coperto = non visto» il ginocchio nella trap bar sbagliava di 28–31° e nessuno se ne accorgeva: il riconoscitore si dichiarava sicuro.

### Che cosa dicono gli altri

| Fonte | Che cosa ha misurato | Risultato |
|---|---|---|
| [Revisione 2026](https://arxiv.org/abs/2609.18667) | una fotocamera, arti inferiori, piano sagittale | errore mediano circa 5–6° |
| [SPLYZA 2026](https://doi.org/10.3390/s26237436) | squat, contro sistema ottico | anca 5,6°, ginocchio 5,2°, caviglia 2,8° |
| [MoveNet 2026](https://doi.org/10.3389/fspor.2026.1831625) | squat, telefono a 2 m all'altezza dell'anca | anca 11,6°, ginocchio 10,9° |
| [Yue 2026](https://doi.org/10.2196/102399) | MediaPipe, telefono di lato | ginocchio circa 15°; la piega profonda risulta minore del vero |

I nostri numeri stanno nella stessa fascia. Negli studi un errore oltre 5° «può ingannare» chi legge un valore singolo: è il motivo per cui qui gli angoli sono sempre stime.

## Quale riconoscitore, e perché

**Apple Vision.** Sul banco sbaglia quanto i modelli migliori tra quelli con licenza chiara (differenze di 1–2°, meno di quanto oscilla una ripetizione), è già nel telefono, usa il Neural Engine, non aggiunge peso, dipendenze né licenze. Non ci sono studi pubblicati che ne misurino gli angoli: per questo è stato misurato qui, e per questo il riconoscitore sta dietro un protocollo (`StimatorePosa`): se un domani un altro facesse meglio con un bilanciere vero, si cambia un file.

| Candidato | Punti | Codice | Pesi | Decisione |
|---|---|---|---|---|
| Apple Vision (`VNDetectHumanBodyPoseRequest`) | 19 | di sistema | di sistema | **scelto** |
| Apple Vision in tre dimensioni (`VNDetectHumanBodyPose3DRequest`) | 17 | di sistema | di sistema | no: sul banco, a ginocchio piegato, sbaglia di 36° contro i 7° dei punti in due dimensioni negli stessi 753 fotogrammi (RMSE, senza filtro) |
| [BlazePose / MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) | 33, con talloni e punte | Apache 2.0 | Apache 2.0 | riserva: è l'unico altro con licenza chiara anche per uso commerciale (circa 26 MB nella versione pesante) |
| [RTMPose / MMPose](https://github.com/open-mmlab/mmpose) | 17–26 | Apache 2.0 | addestrati anche su dati per sola ricerca: uso commerciale non chiarito | usato solo nel banco, come confronto |
| [RTMDet / MMDetection](https://github.com/open-mmlab/mmdetection) | trova oggetti | Apache 2.0 | nessuno per dischi | no: un riquadro è meno preciso del cerchio sul bordo, e servirebbero migliaia di immagini annotate |
| [Sports2D](https://github.com/davidpagnon/Sports2D) | angoli da un video | BSD-3 | usa RTMPose | non si porta su iPhone (Python); ne segue la stessa logica: persona, lato visibile, filtro, angoli nel piano |
| [Pose2Sim](https://github.com/perfanalytics/pose2sim) | 3D | BSD-3 | usa RTMPose | servono almeno due telecamere calibrate |
| [OpenCap Monocular](https://arxiv.org/abs/2603.24733) | 3D da un telefono | PolyForm Noncommercial | modello SMPL solo per ricerca | escluso per licenza; gira su un server |
| Sapiens, OpenPose, Ultralytics | — | non commerciale o AGPL | — | esclusi per licenza |
| [Raise The Bar](https://github.com/NeythonLecStreitz/BarbellTrackingCode) | bilanciere con etichetta ArUco | non dichiarata | — | codice non riusabile; serve un'etichetta da attaccare |
| BarPath AI, Velocity Lift | bilanciere | nessun codice né prova di precisione trovati | — | niente da riprendere |

Nessuna dipendenza aggiunta all'app: Vision, AVFoundation, Core Motion, Swift Charts e Swift puro.

**Più modelli specializzati, non uno solo.** Il disco si segue con geometria (bordo e trama, sotto il pixel): una rete darebbe un riquadro, dieci volte meno preciso. Il corpo si riconosce con una rete. Il disco aiuta il corpo: dice quale persona solleva, quali articolazioni sono coperte, dove sono le spalle e se la ripresa è davvero di lato.

## Piano di validazione

**Fatto** (e ripetibile): scene costruite per il bilanciere; marcatori ottici per il corpo a corpo libero; simulatore per i percorsi nell'app. **Non fatto**, e quindi non dichiarato: tutto ciò che richiede un iPhone, un bilanciere vero o uno strumento di riferimento.

| Prova | Riferimento | Serve | Accettabile se |
|---|---|---|---|
| Velocità media | encoder lineare, stessa serie | 10 persone, 5 carichi, 240/120/60/30 fotogrammi al secondo | errore medio entro 0,03 m/s, limiti di concordanza entro ±0,06 |
| Velocità massima | encoder | come sopra, da 60 in su | entro 0,06 e ±0,12 m/s |
| Corsa | metro, encoder | trap bar alte e basse, squat, panca | entro 1,5 cm |
| Conteggio | contate a mano | 100 serie, con incomplete e soste | 98% esatte |
| Angoli con il bilanciere | sistema ottico, o fotogrammi annotati da due persone | squat e trap bar, dischi grandi e piccoli | RMSE entro il margine scritto; tra ripetizioni entro 5° |
| Osservazioni «da guardare» | due allenatori che non vedono l'app | 60 serie, metà con deviazioni volute, varianti legittime comprese | falsi allarmi sotto il 10% |
| Ripetibilità | stessa serie, due telefoni a 2 e 4 m | 20 serie | differenza sotto le soglie della tabella |
| Condizioni cattive | nessuno | poca luce, montanti, persone, telefono in mano, vestiti larghi | la qualità scende o la misura manca; mai un numero sbagliato detto «misurato» |

Criteri presi da ciò che serve: nello squat e nella trap bar un 5% del massimale vale circa 0,07 m/s (`velocitaRiferimento.js`): un errore più grande farebbe sbagliare il consiglio. Per ogni confronto si danno errore medio, MAE, RMSE, limiti di Bland-Altman e deviazione tra ripetizioni, nelle unità vere. Se un giorno si addestra un modello, atleti e sedute di prova non devono comparire nell'addestramento.

**Il primo passo lo può fare l'utente in palestra:** una serie di trap bar e una di squat ripresa di lato, contando le ripetizioni a mano e misurando la corsa con un metro (`docs/CHECKLIST_IPHONE.md`).

## Prestazioni

Ogni analisi salva nella scheda della ripresa durata, fotogrammi, millisecondi per ogni sguardo sul corpo e modello del telefono: sul telefono vero si leggono in «Quanto fidarsi».

| Dove | Che cosa | Tempo |
|---|---|---|
| Mac di GitHub (M2 virtuale, senza Neural Engine) | Vision, un fotogramma 1080p | 80–110 ms |
| Contenitore Linux, solo processore | RTMPose-s / RTMPose-m / BlazePose, un fotogramma | 19–26 / 48–55 / 63–87 ms |
| **iPhone vero** | tutto | **mai misurato** |

I tempi di un Mac o del simulatore non dicono quelli di un iPhone, che per Vision usa il Neural Engine.

Scelte per non pesare: il riconoscitore si crea solo quando serve e non per gli esercizi da sdraiati; durante la ripresa la guida si ferma, tutto il telefono è per i fotogrammi; se guida e ripresa insieme sono troppo per il telefono, si rinuncia alla guida; le curve stanno in un file a parte, così l'elenco resta veloce; l'analisi si annulla in ogni momento.

## Fonti

Metodo per il bilanciere: Renner 2024, [10.1371/journal.pone.0313919](https://doi.org/10.1371/journal.pone.0313919). Le altre fonti sono collegate dove servono. Dove è scritto «riassunto», il testo intero non era accessibile. Per lo stacco rumeno non ho trovato uno studio cinematico utile: le sue osservazioni sono scelte del progetto.
