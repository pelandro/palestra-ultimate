# Garmin: collegamento (0.16.0)

**Stato: collegato e provato con dati veri** (le cinque categorie arrivano: HRV, sonno, stress, Body Battery e frequenza cardiaca). L'app ha una schermata **Profilo → Collegamento Garmin** che mostra *quali dati arrivano davvero* e permette di **salvarli nell'app**; i dati si leggono nella card **Recupero** di Progressi (`docs/PROGRAMMAZIONE.md`, sezione «Dati dell'orologio»). Non propongono nulla: non c'è nessun punteggio di prontezza né indicazione di allenamento.

## Come funziona
```
PWA (browser) ──token──▶ Worker Cloudflare (garmin-worker) ──chiave Garmin──▶ Garmin Personal API
```
- La **chiave personale Garmin** sta solo nel Worker, come *secret* di Cloudflare. Non è mai nel browser, nel repository o nei backup.
- Il browser conosce solo l'**indirizzo del Worker** e un **token dell'app** (`GARMIN_APP_TOKEN`: una password lunga scelta dall'utente, diversa dalla chiave Garmin). Restano su questo dispositivo (`localStorage`), fuori dall'archivio che si esporta.
- Il Worker (`garmin-worker/`, pubblicato a parte) accetta solo l'origine della PWA (`APP_ORIGIN`) con il token, risponde senza conservare nulla (`Cache-Control: no-store`) e chiede a Garmin un intervallo di date (massimo 31 giorni): HRV, riepiloghi del sonno, stress, Body Battery, frequenza cardiaca giornaliera e attività (campi ridotti).
- La politica di sicurezza della pagina (`public/_headers`) permette le chiamate solo all'app stessa e ai Worker (`connect-src 'self' https://*.workers.dev`).

## Che cosa mostra la schermata
Per ogni categoria: **ricevuta**, **errore** (con il messaggio), **nessun dato** o **non arrivata**; l'elenco dei campi trovati (percorso, tipo, in quanti elementi hanno un valore, un esempio visibile solo sullo schermo) e un pulsante che copia la **struttura senza valori**, da incollare in chat senza condividere dati personali. «Salva questi giorni nell'app» conserva i dati utili; «Cancella i dati Garmin salvati» li toglie (il collegamento resta).

## Dove si vedono
- **Progressi → «Carico e recupero» → «Recupero»** e la schermata **Recupero** (Progressi → «Grafici e giorno per giorno»): un grafico per ogni dato (14 giorni, 30 giorni o 3 mesi) con la **tua media** (riga tratteggiata) e la tua variazione abituale (fascia, ± 1 deviazione standard), e un elenco giorno per giorno con le tue sensazioni accanto ai numeri dell'orologio.
- **Diario del recupero**: aprendo un giorno si vedono i numeri dell'orologio di quel giorno sopra le sensazioni da scrivere; nella card di Oggi compare la riga dell'orologio.
- **Richiesta a Claude** e **resoconto della scheda**: come contesto (`docs/PROGRAMMAZIONE.md`).

**App nativa (TestFlight, `docs/TESTFLIGHT.md`)**: l'app gira con l'origine `capacitor://localhost`: il Worker deve accettarla oltre a `APP_ORIGIN`.

## La schermata (0.36.0)
Ha due stati. **Non collegato**: indirizzo, token e la prova (un solo pulsante principale). **Collegato**: «Dati dell'orologio» con «Aggiorna ora» e l'ultimo aggiornamento, le attività riconosciute (Ultimate, Corsa o niente), l'interruttore «Scarica i dati quando apri l'app», «Aggiungi le attività al calendario» (prima «Aggiungi da sole al calendario»; se spento, Oggi le propone e le aggiungi con un tocco), «Scollega» e, dietro «Dettagli tecnici», la prova tecnica degli ultimi 7 giorni. La riga «Collegamento Garmin» del Profilo dice lo stato vero.

## Un telefono nuovo (0.72, app nativa)
Sul telefono già collegato: Collegamento Garmin → «Mostra il codice» (chiede Face ID o il codice del telefono). Su quello nuovo: «Leggi il codice da un altro telefono». Il codice contiene indirizzo e token del Worker, si disegna sul telefono, non si salva e non passa da nessun servizio. Accetta solo indirizzi `https`.

## Che cosa si salva
Un record per giorno (`garmin-AAAA-MM-GG` nell'archivio `kv`; riscaricare lo stesso giorno lo aggiorna, mai un duplicato; un valore che manca non cancella quello già salvato). Solo numeri **misurati**:
- frequenza cardiaca a riposo (`heartRate[].data.restingHeartRate`);
- HRV notturna e media settimanale (`hrv.hrvSummaries[].lastNightAvg`, `weeklyAvg`);
- sonno: durata totale e fasi in secondi (`sleep[].sleepTimeSeconds`, `deep/light/rem/awakeSleepSeconds`);
- stress medio (`stress[].values.overallStressLevel`; i valori −1 e 0 = non misurato non contano);
- Body Battery: ricarica e consumo (`bodyBattery[].charged`, `drained`).
- **attività** dell'orologio (dalla 0.23.0, `activities[]`): `activityId`, giorno e ora di inizio locali (`startTimeLocal`), tipo (`activityType.typeKey`), durata in secondi (`duration`, salvata in minuti), distanza (`distance`), frequenza cardiaca media e massima (`averageHR`, `maxHR`), dentro il record del giorno (`attivita`, unite per id). Il Worker riduce già la risposta a questi campi: nome, posizione, commenti e punteggi di Garmin non arrivano nemmeno al browser. Servono a proporre in Oggi gli allenamenti di Ultimate con i minuti misurati (`docs/PROGRAMMAZIONE.md`, «Dati dell'orologio»).

**Attività riconosciute (0.35.0)**: ogni tipo di attività è «Ultimate», «Corsa» o «Non registrare» (scelta nella schermata, impostazione `garminCategorie`; senza scelta l'app lo suppone dal nome della chiave e lo dice). Con «Aggiungi le attività al calendario» (0.36.0; prima «Aggiungi da sole al calendario») (`garminRegistraAuto`, acceso di default) quelle riconosciute degli ultimi 14 giorni diventano attività svolte dell'app, con le misure copiate nell'attività (`orologio`: durata, distanza, battito medio e massimo) e gli id in `garminIds`; si collegano a quelle già nel calendario invece di duplicarle, non sovrascrivono ciò che ha scritto l'utente, non riprendono le attività eliminate. La **fatica (RPE) la scrive sempre l'utente**: Oggi la chiede con le misure. Il passo della corsa si calcola da durata e distanza. Regole complete: `docs/PROGRAMMAZIONE.md`, «Dati dell'orologio».

**Non si salvano** i punteggi e i testi di interpretazione di Garmin (punteggio del sonno, frasi di feedback, stato dell'HRV), né le serie al minuto del battito. I dati dei giorni salvati finiscono nel **backup** come il resto; indirizzo e token del Worker no.

## Che cosa è verificato e che cosa no
- **Verificato con dati veri** (dall'utente, 25 novembre 2026): le cinque categorie arrivano con i campi elencati sopra.
- **Verificato con test** (`tests/garmin.test.js`, prova nel browser con un Worker simulato): controlli dell'indirizzo e del token, lettura della risposta, salvataggio senza duplicati, backup e ripristino, confronto con la propria media, nessuna chiave Garmin nel browser.
- **Attività**: l'endpoint `/activitylist-service/activities/search/activities` (parametri `startDate`, `endDate`, `start`, `limit`) e i campi usati sono **nella pagina Swagger ufficiale** della Personal API (`developer.garmin.com/gc-developer-program/personal/swagger-docs`, letta il 7 dicembre 2026), ma **non ancora provati con l'account dell'utente**: la prima volta conviene usare «Prova» e guardare la scheda «Attività». La chiave del tipo di Ultimate di Garmin non è verificata: per questo i tipi si scelgono nella schermata. La fatica percepita che si può scrivere sull'orologio (`directWorkoutRpe`) sta solo nel dettaglio di ogni attività, con una scala non documentata: non si usa.
- **Non verificato del tutto**: la pagina Swagger ufficiale elenca gli endpoint e i campi (si carica dal JavaScript della pagina, per questo prima non si leggeva), ma che cosa risponde davvero dipende dall'account e dall'orologio: per le cinque categorie si è visto l'account dell'utente, per le attività non ancora. Se un giorno un dato manca, resta mancante e non si sostituisce con un valore inventato.
- Non verificato su un **iPhone vero**.

## Regole
- Nessuna password Garmin salvata; token solo sul dispositivo e fuori dai backup.
- Sincronizzazione senza duplicati (chiave giorno + tipo di dato), con l'ora dell'ultima.
- Dati mancanti dichiarati, mai stimati; errori senza bloccare l'app.
- **Mai un valore solo**: tendenze su più giorni rispetto alla media personale, come contesto del carico (`docs/PROGRAMMAZIONE.md`), senza punteggi di «prontezza» né diagnosi.
- Nessuno scraping, nessuna API non ufficiale, nessun campo manuale al posto dei dati Garmin.

## Pubblicare il Worker
Vedi `garmin-worker/README.md` (anche dal sito Cloudflare, senza installare nulla; la cartella e il ramo di produzione vanno impostati nelle impostazioni dei build). Le attività richiedono la versione del Worker di dicembre 2026 (commit «attività dell'orologio»): con un Worker precedente la categoria «Attività» risulta «non arrivata» e il resto funziona come prima.
