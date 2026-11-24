# Prove nel browser: Chromium e WebKit

L'app non ha dipendenze a runtime; Playwright serve solo per queste prove. In CI si installa nel lavoro (versione fissa, `playwright@1.63.0`, senza toccare `package.json`). In locale serve una volta: `npm install --no-save --no-package-lock playwright@1.63.0`.

## Che cosa significa «WebKit superato»

I test con WebKit usano il **motore** di Safari così come lo costruisce Playwright (per Linux). **Non sono Safari, non sono iOS e non sono un iPhone fisico.** Dicono che le pagine, gli stili e gli script dell'app si comportano nello stesso modo in un secondo motore, con le misure e il tocco di un iPhone; non dicono come va l'app su un telefono vero. Restano da provare a mano su un iPhone: la tastiera vera (e il suo scorrimento fino al campo), l'area sicura vera (notch, barra Home, orizzontale), le barre di Safari, i gesti di sistema, la vibrazione, l'installazione sulla schermata Home, le notifiche del Calendario e la dimensione del testo scelta nelle Impostazioni.

I due motori hanno **risultati separati**: ogni prova scrive alla fine `CHROMIUM … SUPERATO` oppure `WEBKIT … SUPERATO`, e in CI sono due lavori distinti.

## Comandi

| Comando | Che cosa fa |
|---|---|
| `npm run test:browser` | Prova completa su **Chromium** (come sempre) |
| `npm run test:browser:chromium` | Uguale, con il motore scritto per esteso |
| `npm run test:browser:webkit` | La **stessa prova completa** su **WebKit** (stessi flussi, stesse dimensioni di schermo, stessi controlli) |
| `npm run test:iphone:chromium` | Prova «da iPhone» su **Chromium** |
| `npm run test:iphone:webkit` | Prova «da iPhone» su **WebKit** |
| `npm run test:browser:ci` | Prova completa su Chromium con i caratteri di GitHub (DejaVu Sans) |
| `npm run test:aggiornamento` | Aggiornamento da `origin/main` (solo Chromium: riguarda i dati e il service worker, non il motore grafico) |

Per eseguire **solo uno** dei due motori basta il comando che lo nomina; non c'è un comando che li lancia insieme, perché l'esito di ciascuno deve restare leggibile da solo.

Installare WebKit in locale (una volta): `npx playwright install --with-deps webkit` (su Linux scarica il browser e le librerie di sistema; serve `sudo`).

Variabili utili: `SHOTS=cartella` (dove salvare gli screenshot; predefinita `prova-schermate/` per la prova completa su Chromium, `prova-schermate/webkit/` per quella su WebKit e `prova-schermate/iphone-<motore>/` per la prova da iPhone), `SOLO=3,6` (solo per la prova da iPhone: ripete soltanto quelle sezioni), `MOTORE=chromium|webkit` (scelta del motore, impostata dai comandi sopra).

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
13. Nessun errore nella console.

### Che cosa è simulato

- **Gesti**: Playwright non sa trascinare un dito. I gesti sono eventi `touchstart/touchmove/touchend/touchcancel` costruiti dalla prova. Verificano la logica dell'app (soglie, annullamento, ripristino), non il riconoscimento dei gesti di iOS. Il semplice tocco (`tap`) è invece un tocco vero di Playwright.
- **Tastiera**: una `visualViewport` finta si restringe di 336 px. Verifica che l'app misuri la tastiera e tenga il pannello sopra di lei; che iOS faccia scorrere la pagina fino al campo toccato non è provabile qui.
- **Area sicura**: Playwright non ha notch; la prova imposta a mano `--sat/--sab/--sal/--sar` (da cui l'app legge `env(safe-area-inset-*)`) e controlla che barre, schede, pannelli, timer e contenuti li rispettino.
- **«App installata»**: `navigator.standalone` impostato a vero.

## CI

`.github/workflows/verifica.yml` ha due lavori per le prove nel browser, indipendenti e in parallelo:

- **`browser`** (Chromium): prova completa, prova da iPhone, aggiornamento reale.
- **`browser-webkit`** (WebKit): prova completa, prova da iPhone.

Ogni lavoro ha i suoi passi con il motore nel nome, così si vede subito quale è rosso. Gli screenshot della prova da iPhone sono salvati come artefatti (`schermate-iphone-chromium`, `schermate-iphone-webkit`, 7 giorni); quelli della prova completa solo se fallisce. Tempi misurati in locale: circa 3–4 minuti per la prova completa e 1–2 per quella da iPhone, per motore.
