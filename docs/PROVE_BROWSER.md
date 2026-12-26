# Prove nel browser: WebKit (principale) e Chromium (secondario)

**WebKit è il motore principale**: i comandi senza indicazione (`npm run test:browser`, `test:iphone`, `test:aggiornamento`) lo usano e in CI gira a ogni modifica della PWA. **Chromium è secondario**: serve a scoprire differenze di motore, non a ogni modifica. Si lancia a mano per i cambiamenti maggiori (`test:browser:chromium`, `test:iphone:chromium`, `test:aggiornamento:chromium`) e in CI gira dopo l'unione in `main` (se la PWA è cambiata), ogni lunedì, a richiesta (Actions → Verifica → Run workflow) e sulle pull request con l'etichetta `test-chromium`. Che cosa va provato su un iPhone vero: [`CHECKLIST_IPHONE.md`](CHECKLIST_IPHONE.md).

L'app non ha dipendenze a runtime; Playwright serve solo per queste prove. In CI si installa nel lavoro (versione fissa, `playwright@1.63.0`, senza toccare `package.json`). In locale serve una volta: `npm install --no-save --no-package-lock playwright@1.63.0`.

## Che cosa significa «WebKit superato»

I test con WebKit usano il **motore** di Safari così come lo costruisce Playwright (per Linux). **Non sono Safari, non sono iOS e non sono un iPhone fisico.** Dicono che le pagine, gli stili e gli script dell'app si comportano nello stesso modo in un secondo motore, con le misure e il tocco di un iPhone; non dicono come va l'app su un telefono vero. Restano da provare a mano su un iPhone: la tastiera vera (e il suo scorrimento fino al campo), l'area sicura vera (notch, barra Home, orizzontale), le barre di Safari, i gesti di sistema, la vibrazione, l'installazione sulla schermata Home, le notifiche del Calendario e la dimensione del testo scelta nelle Impostazioni.

I due motori hanno **risultati separati**: ogni prova scrive alla fine `CHROMIUM … SUPERATO` oppure `WEBKIT … SUPERATO`, e in CI sono due lavori distinti.

## Comandi

| Comando | Che cosa fa |
|---|---|
| `npm run test:browser` · `test:browser:webkit` | Prova completa su **WebKit** (principale) |
| `npm run test:browser:chromium` | La **stessa prova completa** su **Chromium** (secondario) |
| `npm run test:iphone` · `test:iphone:webkit` | Prova «da iPhone» su **WebKit** |
| `npm run test:iphone:chromium` | Prova «da iPhone» su **Chromium** |
| `npm run test:aggiornamento` · `test:aggiornamento:chromium` | Aggiornamento da `origin/main` (i dati restano intatti, il service worker propone l'aggiornamento): WebKit, poi Chromium |
| `npm run test:browser:ci` | Prova completa (WebKit) con i caratteri di GitHub (DejaVu Sans). Per la prova da iPhone: `FONTCONFIG_FILE=$PWD/tools/fonts-ci.conf npm run test:iphone` (il percorso deve essere assoluto, altrimenti la configurazione non viene letta) |
| `npm run test:principale` | `npm test` + prova completa + prova da iPhone + aggiornamento, tutto su WebKit |

Per eseguire **solo uno** dei due motori basta il comando che lo nomina; non c'è un comando che li lancia insieme, perché l'esito di ciascuno deve restare leggibile da solo. Non ha senso lanciare sempre tutto: durante il lavoro bastano `npm test` e la sezione che serve (`SOLO=13,15 npm run test:iphone`); la prova completa su WebKit si fa prima di aprire la pull request; Chromium per i cambiamenti maggiori.

Installare WebKit in locale (una volta): `npx playwright install --with-deps webkit` (su Linux scarica il browser e le librerie di sistema; serve `sudo`).

Variabili utili: `SHOTS=cartella` (dove salvare gli screenshot; predefinita `prova-schermate/` per la prova completa su WebKit, `prova-schermate/chromium/` per quella su Chromium e `prova-schermate/iphone-<motore>/` per la prova da iPhone), `SOLO=3,6` (solo per la prova da iPhone: ripete soltanto quelle sezioni), `MOTORE=webkit|chromium` (scelta del motore; senza indicazione è WebKit).

## La prova completa (`tools/prova-browser.cjs`)

Gira identica sui due motori: primo avvio, schede, seduta con timer, tornei, calendario, test atletici, backup e ripristino, «Chiedi a Claude», catalogo, programmazione adattiva, superset, movimento e gesti, tema chiaro e scuro, 320/375/390/430/tablet/desktop, testo piccolo e grande, uso offline. Differenze volute, solo dove lo strumento non può fare altro:

- **Appunti**: WebKit non ammette i permessi `clipboard-*` di Playwright, quindi lì non si legge il contenuto copiato (si controlla solo l'avviso «Copiato»). Su Chromium il contenuto è confrontato per intero come prima.
- **Offline**: su Chromium la rete si spegne dal contesto. Con WebKit, rete spenta e service worker danno un errore interno di Playwright al ricaricamento; lì si spegne il server locale e il service worker deve rispondere da solo (prova anche più fedele).
- **Un solo errore di console ammesso**, e solo nella sezione 10: la prova cancella di proposito l'archivio sotto i piedi dell'app, e WebKit può segnalare `InvalidStateError … connection is closing` se qualcosa stava ancora scrivendo. Ogni altro errore fa fallire la prova.

## La prova «da iPhone» (`tools/prova-iphone.cjs`)

Usa i profili iPhone di Playwright (iPhone SE 3ª gen, 14, 15 Pro Max e 14 in orizzontale: viewport, scala dello schermo, user agent, tocco) e controlla, sezione per sezione:

1. **Profili**: viewport, scala dello schermo, tocco (`pointer: coarse`, `hover: none`), `viewport-fit=cover`, nessuno scorrimento orizzontale, un vero tocco che cambia schermata, screenshot con i pixel giusti (larghezza × scala).
2. **Navigazione**: schede in basso con il tocco, «indietro», cronologia, ricarica, una sola schermata alla volta.
3. **Pannelli trascinabili**: chiusura trascinando, trascinamento corto, **`touchcancel`** (il pannello non si chiude), trascinamento verso l'alto, campi che non avviano il gesto, modifiche non salvate.
4. **Finestre**: app dietro inattiva, fuoco dentro il pannello, Tab, Esc, tocco sullo sfondo, conferma sopra un pannello.
5. **Scorrimento**: scorre solo l'area interna, barra delle schede ferma, titolo compatto, documento mai spostato, ritorno al punto della lista.
6. **Seduta**: completamento delle serie con il tocco, «Annulla», «Copia precedente», +2,5 kg, campi ≥ 16 px (niente zoom), timer dentro lo schermo.
7. **Timer di recupero** (con l'orologio finto di Playwright): conto alla rovescia, ±15 s, fine, ricarica della pagina, pillola fuori dalla seduta.
8. **Tema**: chiaro, scuro e automatico che segue l'iPhone anche a pagina aperta; colore della barra del telefono.
9. **Tastiera (simulata)**: pannello sopra la tastiera, campo visibile, documento fermo.
10. **Gesto «indietro» dal bordo** (solo con l'app «installata»): soglie, gesto corto, scorrimento verticale, **`touchcancel`** (non si cambia schermata), nessun effetto in Safari.
11. **Area sicura (simulata)**: notch in alto, barra Home in basso, notch ai lati in orizzontale.
12. **Schermate** su tre iPhone e due temi: screenshot delle schermate principali e di un pannello, e con il testo più grande; controllo di scorrimento orizzontale, controlli piccoli, testi tagliati, barre sovrapposte, blocchi attaccati, elementi fuori schermo e ultimo contenuto coperto dalla barra delle schede.
13. **Gesti robusti**: secondo dito su pannello e su «indietro», `pointercancel`, dito che esce dal componente, listener su `document` e `window` contati prima e dopo (nessuno in più dopo aperture, gesti annullati e cambi di schermata).
14. **Pannelli**: doppio tocco su «+» (resta un pannello, non si richiude) e sugli altri pulsanti, aperture rapide, «indietro» di Safari con un pannello aperto (si chiude; con modifiche non salvate resta), stato sempre coerente.
15. **Timer**: orologio finto che salta in avanti senza far scattare i timer (come Safari che sospende JavaScript): al ritorno in primo piano recupero, tempo di seduta e pillola si ricalcolano subito; nessun timer duplicato dopo cinque andata e ritorno; navigazione durante la seduta.
16. **Seduta**: riga «Ora», pulsante di recupero rapido, valore scritto e non confermato salvato quando l'app esce dal primo piano.
17. **Oggi**: la seduta prevista è il primo blocco, «Inizia la seduta» si vede senza scorrere (SE e 14), la settimana viene prima degli avvisi.
18. **Movimento ridotto**: nessuna animazione in corso su cambio schermata, pannelli, completamento serie.
19. **320 px e testo grande (23 px)**: schermate principali, pannello della serie, «Termina seduta», etichette della barra in basso; nessun taglio, sovrapposizione o scorrimento orizzontale.
21. **Fondo dello schermo** (sui pixel): l'app viene spostata in alto di 60 px, come quando iOS lascia la vista spostata, e nella fascia scoperta si leggono i colori veri dello screenshot. Con la barra delle schede devono essere quelli della barra, senza la barra quelli della pagina (temi scuro e chiaro). Poi: app installata alta quanto lo schermo, ultimo controllo fuori dalla zona della barra Home nelle schermate senza barra, riallineamento della `visualViewport` (non con la tastiera aperta né con lo zoom). Sul codice di 0.10.0 la prova leggeva nero puro (`0,0,0`) sotto la barra.
22. **Modifiche non salvate e cambio di schermata**: link, tasto «indietro» di Safari ed Esc. La schermata non cambia finché non si sceglie, una sola richiesta di conferma; «Continua a modificare» resta con il valore, «Scarta» porta alla destinazione.
23. **Seduta**: doppio tocco su «Fatta» (una sola serie, il pannello passa alla serie dopo); tocchi rapidi e uscita immediata (nulla si perde); archivio che non scrive (niente «Salvato» né «Seduta salvata», poi «riprova» salva); avviso della fase con il titolo una volta sola e «Dettagli».
24. **Schermo acceso durante la seduta**: un `navigator.wakeLock` finto conta richieste e rilasci. Si verifica: chiesto in seduta, tolto uscendo e chiudendo la seduta, chiesto di nuovo al rientro e al ritorno in primo piano dopo che il sistema lo ha tolto, mai più di uno attivo, nessuna richiesta con l'impostazione spenta. Su iPhone vero va provato a mano (checklist).
25. **Barra sopra la tastiera in seduta** (tastiera simulata): compare solo con un campo della serie a fuoco e la tastiera aperta, sta appoggiata sulla tastiera, ha bersagli di 44 px; «Fatta» chiude la serie con il valore appena scritto, «Chiudi» lo conferma e toglie la tastiera; uscendo dalla seduta la barra non resta.
26. **Barra delle schede in vetro** (0.12.0): capsula arrotondata, centrata, lontana dai bordi e staccata dal fondo; sfocatura e luci; pastiglia sotto la scheda attiva che scivola cambiando sezione. Poi:
    - premi e trascina con eventi del puntatore: pastiglia sollevata che segue il dito, scheda sotto il dito accesa, cambio solo al rilascio, click successivo ignorato;
    - `pointercancel` e ritorno sulla scheda di partenza: nessun cambio, nessuno stato rimasto;
    - tocco semplice, barra ridotta scorrendo e intera risalendo o cambiando schermata, ultimo contenuto sopra la barra, movimento ridotto.
27. **Vetro fuori dalla barra**: pannello flottante (staccato da bordi e fondo, angoli concentrici, sfocato ma quasi pieno), avviso e timer in vetro, card piene, luce dal punto del tocco, cursore dei segmentati che scivola e poi sparisce, «indietro» in vetro, «Aumenta contrasto» (superfici piene, dove il motore lo simula), movimento ridotto.
28. **Pagina più corta dello schermo** (0.13.0, segnalato dal telefono): pagina di 792 px su uno schermo di 852 (simulato con `screen.height`), app installata. L'app, il livello dei pannelli e il documento arrivano al fondo vero, la barra delle schede sta 8 px sopra la barra Home vera e un pannello si appoggia allo stesso fondo; Profilo → Informazioni riporta le misure. Senza estensione quando la pagina è alta quanto lo schermo, in Safari (non installata) e su iPad. **Non prova che iOS dipinga quella fascia**: va verificato sul telefono (`docs/CHECKLIST_IPHONE.md`).
29. **Seduta: Dx + Sx e riscaldamento** (0.13.0), con tocchi veri: una serie unilaterale è una riga e un solo «Fatta» chiude i due lati (`1/6 serie`); «Annulla» li riapre; «Valori diversi per Dx e Sx» salva valori diversi sulle due righe; «Aggiungi serie» aggiunge la coppia; «Togli questa serie» e «Annulla» tolgono e rimettono entrambe le righe; due riscaldamenti con carichi diversi non toccano le serie di lavoro né il conteggio; dopo la ricarica i dati sono quelli di prima.
    - **29d. Riordino nell'editor** (0.59.0): la maniglia trascina una riga di due posti e la riporta; un gesto interrotto e un secondo dito rimettono tutto com'era; le frecce spostano di un posto senza perdere il fuoco; l'ordine nuovo si salva. Il dito è simulato con gli eventi del puntatore.
30. Nessun errore nella console.

Le schermate della sezione 12 coprono 375, 390, 402 e 430 px e un iPad; la sezione 19 copre a 320 px, con testo normale e grande, tutte le 24 schermate dell'app.

### Che cosa è simulato

- **Gesti**: Playwright non sa trascinare un dito. I gesti sono eventi `touchstart/touchmove/touchend/touchcancel` costruiti dalla prova. Verificano la logica dell'app (soglie, annullamento, ripristino), non il riconoscimento dei gesti di iOS. Il semplice tocco (`tap`) è invece un tocco vero di Playwright.
- **Tastiera**: una `visualViewport` finta si restringe di 336 px. Verifica che l'app misuri la tastiera e tenga il pannello sopra di lei; che iOS faccia scorrere la pagina fino al campo toccato non è provabile qui.
- **Area sicura**: Playwright non ha notch; la prova imposta a mano `--sat/--sab/--sal/--sar` (da cui l'app legge `env(safe-area-inset-*)`) e controlla che barre, schede, pannelli, timer e contenuti li rispettino.
- **«App installata»**: `navigator.standalone` impostato a vero.

## CI

`.github/workflows/verifica.yml` ha due lavori per le prove nel browser, indipendenti e in parallelo. Partono solo se cambia la PWA (`public/`, comprese le regole condivise con l'app nativa), se cambiano le prove (`tools/`) o il flusso stesso, ogni lunedì e a richiesta; il lavoro `cambia` lo decide e nel dubbio le fa girare. Una modifica alla sola app nativa (`ios-nativa/`) le salta: per lei c'è `nativa.yml`.

- **`browser`** (Chromium): prova completa, prova da iPhone, aggiornamento reale.
- **`browser-webkit`** (WebKit): prova completa, prova da iPhone.

Ogni lavoro ha i suoi passi con il motore nel nome, così si vede subito quale è rosso. Gli screenshot della prova da iPhone sono salvati come artefatti (`schermate-iphone-chromium`, `schermate-iphone-webkit`, 7 giorni); quelli della prova completa solo se fallisce. Tempi misurati in locale: circa 3–4 minuti per la prova completa e 1–2 per quella da iPhone, per motore.
