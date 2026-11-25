# Garmin: collegamento in prova (0.15.0)

**Stato: in prova.** L'app ha una schermata **Profilo → Collegamento Garmin** che mostra *quali dati arrivano davvero* da Garmin. Non salva nulla di Garmin, non calcola nulla e non propone nulla basato su questi dati: serve a vedere i campi veri prima di decidere che cosa farne.

## Come funziona
```
PWA (browser) ──token──▶ Worker Cloudflare (garmin-worker) ──chiave Garmin──▶ Garmin Personal API
```
- La **chiave personale Garmin** sta solo nel Worker, come *secret* di Cloudflare. Non è mai nel browser, nel repository o nei backup.
- Il browser conosce solo l'**indirizzo del Worker** e un **token dell'app** (`GARMIN_APP_TOKEN`: una password lunga scelta dall'utente, diversa dalla chiave Garmin). Restano su questo dispositivo (`localStorage`), fuori dall'archivio che si esporta.
- Il Worker (`garmin-worker/`, pubblicato a parte) accetta solo l'origine della PWA (`APP_ORIGIN`) con il token, risponde senza conservare nulla (`Cache-Control: no-store`) e chiede a Garmin un intervallo di date (massimo 31 giorni): HRV, riepiloghi del sonno, stress, Body Battery e frequenza cardiaca giornaliera.
- La politica di sicurezza della pagina (`public/_headers`) permette le chiamate solo all'app stessa e ai Worker (`connect-src 'self' https://*.workers.dev`).

## Che cosa mostra la schermata
Per ogni categoria: **ricevuta**, **errore** (con il messaggio), **nessun dato** o **non arrivata**; l'elenco dei campi trovati (percorso, tipo, in quanti elementi hanno un valore, un esempio visibile solo sullo schermo) e un pulsante che copia la **struttura senza valori** (nomi dei campi e tipi), da incollare in chat senza condividere dati personali.

## Che cosa è verificato e che cosa no
- **Verificato** (test in `tests/garmin.test.js`): controlli dell'indirizzo e del token, intervallo di date, lettura della risposta, struttura senza valori, nessun dato salvato né nel backup, nessuna chiave Garmin nel browser.
- **Non verificato**: gli endpoint che il Worker chiama a Garmin e i campi che restituiscono *non sono stati controllati con dati veri* nel momento della scrittura (la documentazione ufficiale raggiunta non li elenca: pagine `developer.garmin.com/gc-developer-program/personal/…`). Se un endpoint risponde con errore o un dato manca, la schermata lo mostra e non si sostituisce con un valore inventato.
- Non si sa, finché non si provano dati veri, quali tra **battito, HRV, sonno e stress** siano davvero restituiti per l'account dell'utente.

## Regole (valgono per ciò che verrà dopo)
- Nessuna password Garmin salvata; token solo sul dispositivo e fuori dai backup.
- Sincronizzazione senza duplicati (chiave giorno + tipo di dato), con l'ora dell'ultima.
- Dati mancanti dichiarati, mai stimati; errori senza bloccare l'app.
- **Mai un valore solo**: tendenze su più giorni rispetto alla media personale, come contesto del carico (`docs/PROGRAMMAZIONE.md`), senza punteggi di «prontezza» né diagnosi.
- Nessuno scraping, nessuna API non ufficiale, nessun campo manuale al posto dei dati Garmin.

## Pubblicare il Worker
Vedi `garmin-worker/README.md` (anche dal sito Cloudflare, senza installare nulla; la cartella e il ramo di produzione vanno impostati nelle impostazioni dei build).
