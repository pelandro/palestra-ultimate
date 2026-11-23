# Palestra Ultimate — istruzioni per Claude Code

App personale (PWA, mobile-first, pensata per iPhone) per pianificare, registrare e monitorare gli allenamenti in palestra per l'Ultimate Frisbee. In italiano. Sistema ibrido: l'app gestisce diario, dati e statistiche; Claude ragiona sulla programmazione e propone schede, che l'utente approva.
Rispondi sempre in italiano, in modo semplice ma completo. Non sei un medico né un fisioterapista: niente diagnosi.

## Comandi

| Comando | A cosa serve |
|---|---|
| `npm test` | Test su calcoli, dati, backup, schede e controlli statici (pochi secondi, solo Node) |
| `npm start` | Server locale su <http://localhost:8080> (`node tools/serve.js [porta]`) |
| `npm run precache` | **Dopo ogni modifica in `public/`**: rigenera `public/precache.json` e l'impronta in `public/sw.js` (un test lo verifica) |
| `npm run test:browser` | Prova completa in Chromium (320, 375, 390, 430, tablet, desktop; serve Playwright, in CI lo installa il lavoro «browser»). Salva gli screenshot in `prova-schermate/` o dove indica `SHOTS` |
| `npm run test:aggiornamento` | Prova di aggiornamento reale: la versione di `origin/main` crea dati, poi allo stesso indirizzo si serve il ramo e si controlla che nulla vada perso (serve Playwright e git; gira anche in CI) |
| `npm run icone` | Rigenera le icone PNG |

## Com'è fatto

Sito statico in `public/`, **senza build e senza dipendenze a runtime** (moduli ES nativi). Cloudflare (Workers con risorse statiche, `wrangler.toml` → `[assets]`) pubblica la cartella così com'è (`docs/DISTRIBUZIONE.md`). Non usare `pages_build_output_dir`: il progetto è un Worker e il deploy fallirebbe.

- `js/core/`: logica pura. **Non usa `document`, `window`, `localStorage`** (un test lo verifica), così si prova da Node.
  - `calc.js` (statistiche, e1RM), `workout.js` (seduta), `catalog.js`, `programs.js` (schede), `profile.js`, `backup.js`
  - `proposteAI.js` (riepilogo dati, testo della richiesta, validazione della risposta, controlli, confronto), `baseMetodologica.js` (19 punti da `docs/kit/01`, con fonte ed evidenza) e `assistente.js` (interfaccia dei fornitori: oggi solo «manuale»)
  - `eventi.js` (tornei con registrazione per giornata, partite, Ultimate, riposi, test), `recupero.js` (diario del recupero), `promemoria.js` (file .ics), `videoCurati.js` (video verificati), `testAtletici.js`, `pianificazione.js` (sedute previste ed esiti, costanza), `carico.js` (RPE × minuti), `tendenze.js` (tendenze e record), `suggerimenti.js`
- `js/data/`: archivio (`backends.js`: IndexedDB e memoria), `repo.js` (unico punto che legge e scrive), `sessione.js`.
- `js/ui/`: schermate e componenti. `kit.js` contiene i componenti in stile iOS (pagina con titolo grande, celle, liste, segmenti, interruttori, pannelli, conferme, avvisi con «Annulla»); `chart.js` anelli e grafici SVG; `azioni.js` le azioni sulle sedute previste. Si costruisce il DOM con `h()`; **mai innerHTML sui dati** (un test lo verifica).
- `css/app.css`: sistema grafico. **Tutti i colori sono token** (`--label`, `--surface`, `--accent`, `--c-gym`…) ridefiniti per il tema chiaro; `tests/contrasto.test.js` verifica il contrasto (≥ 4,5:1) nei due temi.
- `sw.js`: una cache per versione (`palestra-<impronta>`), installata tutta insieme; la nuova versione si attiva solo con «Aggiorna» o alla chiusura dell'app, mai a metà seduta. `_headers` e `wrangler.toml`: Cloudflare. Dopo ogni modifica a `wrangler.toml` provare con `npx wrangler deploy --dry-run`.
- `docs/kit/`: documenti di partenza. **Leggili prima di toccare programmazione, catalogo o parte AI**: `01_base_scientifica_metodologica.md` (metodo), `02_specifiche_app_palestra.md` (requisiti), `03_prompt_claude_code.md` (ruolo e fasi).

## Versione

Il numero di versione sta in `public/js/core/versione.js` (mostrato in Profilo → Informazioni), in `package.json` e come prima voce di `docs/CHANGELOG.md`: **a ogni pull request che cambia l'app si aumentano tutti e tre** (un test verifica che coincidano). Dopo ogni modifica in `public/` lanciare anche `npm run precache`.

## Regole Git

1. Un ramo per aggiornamento (`agg/<nome-breve>`), dall'ultima `main`. Niente commit su `main`.
2. `main` cambia solo con pull request; si unisce quando la verifica di GitHub è verde e **solo quando l'utente lo chiede**.
3. Prima di integrare: `git fetch origin` e `git merge origin/main` (merge, non rebase). Mai force push.
4. Repository **privato ma da trattare come pubblico**: niente chiavi API, niente dati personali dell'utente, niente backup o allenamenti reali, nemmeno nei messaggi dei commit o negli screenshot.

## Regole che valgono sempre

- **Storico intoccabile**: le sedute non si cancellano (si «annullano»), le serie tolte restano con `deletedAt`, correggere una serie già fatta aggiunge una `revisions`. Le schede già usate non si sovrascrivono: nasce una nuova versione. La prescrizione viene copiata nella seduta (la scheda può cambiare, lo storico no).
- **Conta solo il lavoro svolto**: una seduta `saltata`, `annullata` o `in_corso` non è mai lavoro svolto; una `parziale` conta solo per le serie fatte. Non recuperare automaticamente le sedute saltate.
- **Dati**: ogni record ha ID stabile e timestamp. Gli ID del catalogo non si cambiano mai. Archivi: `exercises`, `programs`, `programVersions`, `workouts`, `profileHistory`, `kv`, `events`, `tests`, `proposals`, `recovery` (IndexedDB versione 4). Un cambio di formato aumenta `FORMATO` in `core/backup.js` (oggi 4) con la conversione in `migrateBackup`; un nuovo archivio si aggiunge a `STORES` e aumenta `DB_VERSION`. `tests/fixtures/backup-formato1.json` (v0.1), `backup-formato2.json` (v0.2) e `backup-formato3.json` (v0.3) devono restare importabili senza perdite; prima di consegnare un cambio dei dati, `npm run test:aggiornamento`.
- **Scritture e coerenza**: le operazioni che toccano più record (scheda attuale, nuova versione, approvazione di una proposta, profilo) passano da `backend.batch` (una transazione) e da `exclusive` in `repo.js`, e sono ripetibili senza duplicati; `repo.verificaIntegrita()` all'avvio ripara schede attuali doppie e versioni attive mancanti. Non scrivere due record collegati con due `put` separati.
- **Durata delle sedute**: conta solo il tempo con la seduta aperta (`activeMs`, `resumedAt`, `finishWorkout`, `reopenedWorkout`); le pause tra chiusura e riapertura non si contano; il carico (RPE × minuti) usa quella durata.
- **Sostituzione di un esercizio**: `replaceEntry` lascia le serie svolte all'originale (la sua prescrizione scende a quelle svolte), il nuovo esercizio prevede le serie rimaste e, se tutte sono svolte, non c'è nulla da sostituire.
- **Peso corporeo e metriche**: il peso corporeo automatico (`autoBodyweight`) non è mai un carico scritto: non entra in record, massimali stimati, confronti o prefill; un carico scritto negli esercizi con peso corporeo è un carico totale (con `bodyKg` del giorno). Ogni serie storica usa una sola metrica (`seriesMetric` in `core/tendenze.js`): mai e1RM, carico e ripetizioni mescolati.
- **Profilo**: i limiti e i formati si controllano nel core (`validaProfilo`, usata da `repo.saveProfile`); la schermata mostra gli errori accanto ai campi, non li sostituisce.
- **Giorno previsto**: una seduta svolta da una seduta prevista ricorda `plannedDate`; cambiare la data effettiva non la rende un allenamento extra (`resolvePlan`).
- **Tornei per giornata**: `dailyActual` ({data: {games, durationMin, rpe, note}}) dà il carico reale di ogni giornata; il blocco unico `actual` di un evento di più giorni è ripartito in parti uguali e va sempre dichiarato «stima» (`loadByDay`, `stimato`). Mai presentare come reale un valore ripartito.
- **Diario del recupero**: record `rec-AAAA-MM-GG` (uno al giorno), sensazioni 1–5 e nota, tutto facoltativo; nessun punteggio complessivo, soglia, consiglio automatico o diagnosi.
- **Promemoria**: solo come file di calendario (`core/promemoria.js`); niente notifiche dell'app (su iPhone una PWA le riceve solo da un server, che qui non c'è). Nel file nessun dato personale oltre ai nomi di sedute e attività.
- **Programmazione**: le sedute previste si **calcolano** (giorni `weekdays` di ogni seduta della scheda × periodi `planPeriods` in cui la scheda è stata quella attuale), non si salvano. Gli esiti sono record in `workouts`: `completata`/`parziale` (svolta), `saltata` (con `skipReason` facoltativo), `spostata` (con `movedTo`). Annullare uno di questi record riporta la seduta prevista «senza esito». Cambiare scheda attuale chiude il periodo della precedente a ieri.
- **Carico e suggerimenti**: il carico è solo RPE × minuti registrati (mai stimato) ed è descrittivo, senza soglie né allarmi. I suggerimenti (`core/suggerimenti.js`) sono proposte con «perché» e incertezza, chiudibili, mai applicate da sole; niente regole rigide («valuta…», non «niente palestra X giorni prima»).
- **Test atletici**: si confrontano solo risultati dello stesso test, lato ed esercizio; protocolli diversi sono segnalati. Il massimale misurato resta separato dall'e1RM stimato.
- **Profilo atleta**: parte vuoto. Non inventare valori, non generare una scheda personale definitiva senza i dati dell'utente. Se mancano dati, si chiede.
- **Scienza**: forza, potenza, pliometria multidirezionale, lavoro unilaterale, decelerazione, core e prevenzione sono capacità complementari. Non attribuire alle fonti ciò che non dicono; non promettere che il lavoro rotazionale migliori il lancio; la palestra non sostituisce il campo. Evidenze dirette sull'Ultimate ≠ evidenze da altri sport. Con dolore o infortuni: nessuna diagnosi né riabilitazione.
- **e1RM** sempre etichettato come stima e calcolato solo fino a 10 ripetizioni; separato dai massimali misurati. **Il tetto di 10 vale solo per la stima, mai per ciò che l'utente registra**: nessun limite basso alle ripetizioni (le serie oltre 10 contano in volume e record). A corpo libero (carico 0 o peso corporeo automatico, `autoBodyweight`) si seguono le ripetizioni della serie migliore, non un massimale. Esercizi con `pesoCorporeo` (trazioni): senza carico indicato la serie prende il peso del profilo (copia nella serie, mai ricalcolata); un carico scritto è sempre il totale. Nessun andamento con meno di 3 misurazioni in giorni diversi.
- **Video**: un link entra nel catalogo (`core/videoCurati.js`) solo se verificato (titolo e canale con l'oEmbed di YouTube; la descrizione, quando non è consultabile, non si dichiara verificata) e porta `verifiedAt`. L'utente può togliere un link curato (`videosHidden`), ripristinarlo e aggiungerne di propri. Mai link inventati o presi a memoria. Senza link curato l'app mostra la ricerca YouTube di ripiego. Solo `https`.
- **AI (Claude)**: flusso manuale, `ui/assistente.js` + `core/proposteAI.js`. Il riepilogo (`buildSummary`, schemaVersion 1) contiene solo dati necessari, **mai il nome**, mostrato per intero all'utente prima della copia; l'utente può escludere blocchi. La risposta si valida con `validaRisposta` (schema, ID del catalogo, limiti, razionale/ipotesi/incertezze/dati mancanti/avvertenze obbligatori; oppure `type: "questions"` per i chiarimenti): **se non passa, non si importa nulla**. I controlli dell'app (`controlliApp`) e il confronto (`confrontaConAttuale`) sono segnalazioni, non divieti. **Solo `repo.approveProposal` trasforma una proposta in scheda** (nuova versione `origin: 'ai'`, che mantiene identità e giorni delle sedute con lo stesso nome, oppure scheda separata) e mai tocca storico né versioni precedenti. Le proposte si archiviano (`proposals`) senza i dati inviati (solo conteggi). **Nessuna chiave API nel client o nel repository e nessuna chiamata di rete in questi moduli** (un test lo verifica); un fornitore futuro con chiamate dirette passerebbe da un server che custodisce la chiave, con costi a consumo a parte (l'abbonamento Claude Pro non li include).
- **Base metodologica**: `core/baseMetodologica.js` riassume `docs/kit/01_base_scientifica_metodologica.md` punto per punto con fonte (Consensus/Perplexity) e livello di evidenza (coach, ricerca, indiretta, applicativa). Riporta solo ciò che il documento dice, mai come verifica indipendente degli studi; i dosaggi sono «orientativi». `tests/baseMetodologica.test.js` verifica che i frammenti compaiano nel documento: se il documento cambia, si aggiorna il file. Non aggiungere punti che il documento non contiene.
- **Interfaccia**: si usano i componenti di `kit.js` (niente stili inventati nella schermata). Bersagli di tocco ≥ 44 px (≥ 40 px solo per i controlli piccoli con area di tocco estesa), testi ≥ 16 px nei campi (niente zoom su iPhone), margini sicuri `--sal/--sar/--sat/--sab`, nessuna `confirm()`/`alert()` (si usa `askConfirm` o `chooseAction`), stato sempre con colore **e** forma, cancellazioni recuperabili (avviso con «Annulla»), stati vuoti curati, niente dati di esempio nelle schermate. `npm run test:browser` controlla 375×667, 390×844, 430×932, tablet e desktop nei due temi.
- **Barre e testi lunghi**: nella barra in alto `.left` e `.right` hanno colonne esplicite (il titolo compatto è assoluto e non occupa una cella); il documento non scorre mai (`#app` è fisso, scorre solo `#view`); i testi dell'utente senza spazi vanno a capo (`overflow-wrap` sui testi, mai sui pulsanti); le griglie a colonne usano `minmax(0, 1fr)`. `npm run test:browser` controlla sovrapposizioni, posizione dei pulsanti e testi lunghi a 320 px.
- **Testi**: italiano semplice. Nessuna scritta che prometta risultati.

## Stato e prossimi passi

Fatto (v0.2): restyling in stile Apple (Salute/Fitness), tema scuro e chiaro; Oggi con anelli della settimana e suggerimenti; calendario mese/settimana/giorno con sedute previste ed esiti; tornei e attività di Ultimate con carico registrato; timer di recupero; riapertura e ripristino delle sedute; progressi per periodo (costanza, volume, carico, tendenze, record); test atletici; backup formato 2; aggiornamento offline per versione.
Fatto (v0.3): «Chiedi una scheda a Claude» in modalità manuale (richiesta, validazione, revisione, approvazione) con base metodologica dalle ricerche dell'utente.
Fatto (v0.4): revisione di affidabilità dei dati (durata, sostituzioni, peso corporeo, validazione, transazioni), tornei per giornata, diario del recupero, video curati, promemoria in calendario, accessibilità delle finestre e dei grafici, prova nel browser in CI.
Da fare: più video curati (anche in italiano); eventuale chiamata diretta all'API tramite server sicuro (fase successiva, con costi).
