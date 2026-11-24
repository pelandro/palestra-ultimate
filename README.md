# Palestra Ultimate

App personale per pianificare, registrare e monitorare gli allenamenti in palestra per l'**Ultimate Frisbee**. Mobile-first, pensata per iPhone, funziona offline, senza account e senza server: i dati restano sul tuo telefono.

> Le schede e le indicazioni dell'app non sostituiscono un medico, un fisioterapista o un allenatore qualificato.

## Cosa fa (versione 0.6)

- **Oggi**: parte da «Oggi tocca a te» (la seduta prevista, con un solo gesto per iniziarla), mostra ciò che hai già fatto, gli anelli della settimana, le gare in arrivo, pochi suggerimenti motivati (mai applicati da soli) e il diario del recupero.
- **Seduta**: serie, ripetizioni, kg, durata, RPE/RIR, lato, note; ultimo carico sempre visibile; timer di recupero; salvataggio a ogni tocco; esito completata/parziale/saltata; riapertura (il tempo conta solo quando la seduta è aperta), cambio data (resta collegata alla seduta prevista), sostituzione di un esercizio anche a metà.
- **Calendario**: vista mese e settimana, dettaglio del giorno. Palestra, Ultimate, partite, tornei di più giorni, riposi e test, con sedute previste, svolte, parziali, saltate o spostate.
- **Attività e tornei**: allenamenti di Ultimate, partite e tornei. Per i tornei di più giorni si registra ogni giornata (partite, durata del gioco, RPE, note: tutto facoltativo) e il carico è quello reale di ogni giornata.
- **Allenamento**: schede (creazione, versioni, giorni della settimana, importazione da testo) ed esercizi: un catalogo di oltre 120 esercizi (62 per l'Ultimate e 60 generali per schiena, braccia, petto, spalle, gambe, core e mobilità), cercabile per nome o muscolo, ognuno con esecuzione, errori, cautele e «come proporlo»; esercizi tuoi, video curati e sostituibili.
- **Progressi**: costanza, volume, carico registrato, tendenze e record per esercizio (una sola metrica per grafico, il peso corporeo automatico non è un carico), grafici leggibili con il tocco o con le frecce e con la tabella dei dati.
- **Programmazione adattiva**: massimali testati e stimati (con data e affidabilità), carichi proposti dai dati, progressione dalle sedute svolte, volume per gruppo muscolare, continuità degli esercizi principali, fase rispetto a tornei e partite, «Sto diventando un atleta migliore?». Propone sempre con il perché e non applica mai da sola; come decide: [`docs/PROGRAMMAZIONE.md`](docs/PROGRAMMAZIONE.md).
- **Test atletici**: CMJ, squat jump, salto in lungo, sprint, 505, pro-agility, prove di forza, ripetizioni massime e test personalizzati, con confronto solo tra risultati omogenei.
- **Diario del recupero** (facoltativo): sonno, stanchezza, indolenzimento e recupero da 1 a 5, senza punteggi né diagnosi.
- **Chiedi una scheda a Claude**: l'app prepara un riepilogo dei tuoi dati (mai il nome; scegli tu cosa includere) da incollare in Claude; incolli la risposta, l'app la controlla, la confronta con la scheda attuale e la approvi o la rifiuti. Nulla viene inviato dall'app e le schede cambiano solo se approvi.
- **Promemoria**: file di calendario (.ics) per sedute, tornei, test e backup; gli avvisi li dà il Calendario del telefono (vedi sotto).
- **Profilo**: dati atleta (vuoti finché non li compili, con controlli sui valori), impostazioni, **backup e ripristino** in JSON, esportazione CSV.

## Promemoria e notifiche

Una PWA su iPhone può ricevere notifiche solo da un server (Web Push) e non può programmarle da sola. Qui non c'è nessun server, per scelta: i dati restano sul telefono. Per questo i promemoria sono un **file di calendario** (Profilo → Promemoria): lo aggiungi al Calendario del telefono, che ti avvisa in modo affidabile anche con l'app chiusa. È una copia del momento: se cambi scheda o date, esportalo di nuovo (gli eventi si aggiornano, non si duplicano). Dentro l'app restano i promemoria visibili in «Oggi» (backup, gare in arrivo).

## Avvio, test, pubblicazione

```bash
npm start            # app su http://localhost:8080
npm test             # test (solo Node, nessuna dipendenza)
npm run test:browser   # prova completa nel browser su WebKit, il motore principale (320, 375, 390, 430, tablet, desktop; serve Playwright; gira anche in CI)
npm run test:iphone    # prova «da iPhone» (profili iPhone, gesti, timer, tastiera, area sicura, schermate) su WebKit
npm run test:aggiornamento # verifica che l'aggiornamento da main non perda dati (WebKit)
npm run test:browser:chromium  # le stesse prove su Chromium, secondario: per i cambiamenti maggiori (anche test:iphone:chromium)
```

Pubblicazione su Cloudflare e installazione sull'iPhone: [`docs/DISTRIBUZIONE.md`](docs/DISTRIBUZIONE.md). Prove nel browser con WebKit e Chromium, e che cosa non dimostrano: [`docs/PROVE_BROWSER.md`](docs/PROVE_BROWSER.md); che cosa provare a mano su un iPhone vero: [`docs/CHECKLIST_IPHONE.md`](docs/CHECKLIST_IPHONE.md).

## Privacy e backup

- Nessun dato lascia il dispositivo, a meno che tu non lo esporti o lo copi.
- **Fai backup regolari** da Profilo → Backup e dati. Su iPhone, aggiungi l'app alla schermata Home: Safari può cancellare i dati dei siti non usati per giorni.
- Il formato di backup è un JSON aperto; le serie si esportano anche in CSV.

## Per chi sviluppa

Leggi [`CLAUDE.md`](CLAUDE.md) (regole e struttura) e i documenti in [`docs/kit/`](docs/kit/) (base scientifica, specifiche, ruoli).
