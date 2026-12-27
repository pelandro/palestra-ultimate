# Palestra Ultimate

App personale per pianificare, registrare e monitorare gli allenamenti in palestra per l'**Ultimate Frisbee**. Mobile-first, pensata per iPhone, funziona offline, senza account e senza server: i dati restano sul tuo telefono.

> Le schede e le indicazioni dell'app non sostituiscono un medico, un fisioterapista o un allenatore qualificato.

## Cosa fa

- **Oggi**: in cima la seduta prevista con un solo gesto per iniziarla (o riprenderla); poi un suggerimento motivato (mai applicato da solo), ciò che c'è anche oggi con «Come stai oggi?», e la settimana in una card. Le attività recenti e i prossimi appuntamenti stanno nel Calendario («In arrivo»). Tutto ciò che si può registrare (seduta libera, Ultimate, torneo o partita, test, riposo) sta in un solo menu: il «+» in alto.
- **Seduta**: serie, ripetizioni, kg, durata, RPE/RIR, lato, note; ultimo carico sempre visibile; timer di recupero; salvataggio a ogni tocco; esito completata/parziale/saltata; riapertura (il tempo conta solo quando la seduta è aperta), cambio data (resta collegata alla seduta prevista), sostituzione di un esercizio anche a metà. Nei lavori unilaterali una serie comprende Dx e Sx con un solo «Fatta». Il **riscaldamento** si aggiunge (quante serie servono, ognuna col suo carico o la sua durata) dove ha senso, e non conta mai come lavoro. Nell'app per iPhone (iOS 16.2+) la seduta resta sulla **schermata di blocco** dall'inizio alla fine: esercizio, serie, serie fatte, durata o recupero.
- **Calendario**: vista mese e settimana, dettaglio del giorno. Palestra, Ultimate, partite, tornei di più giorni, riposi e test, con sedute previste, svolte, parziali, saltate o spostate.
- **Attività e tornei**: allenamenti di Ultimate, partite e tornei. Per i tornei di più giorni si registra ogni giornata (partite, durata del gioco, RPE, note: tutto facoltativo) e il carico è quello reale di ogni giornata.
- **Schede**: schede (creazione, versioni, giorni della settimana, importazione da testo, riordino con comandi che si disattivano ai bordi) ed esercizi: un catalogo di 126 esercizi (66 per l'Ultimate e 60 generali per schiena, braccia, petto, spalle, gambe, core e mobilità), con esecuzione, errori, cautele e «come proporlo»; ogni esercizio è **una pagina sola** con due viste, «Come si fa» e «I tuoi dati» (record, massimali, andamento). La ricerca è sempre in vista (nome, muscolo, movimento); i **preferiti** (stella) e i **recenti** (gli ultimi esercizi usati nelle sedute) sono a un tocco, anche quando si aggiunge un esercizio a una scheda o a una seduta; i filtri (tipo, muscoli, categoria, attrezzatura) stanno in un pannello compatto, si vedono quando sono attivi e si azzerano con un tocco. Il filtro **«Con la mia attrezzatura»** usa quella indicata nel Profilo e nasconde solo ciò che manca del tutto: dice sempre quanti esercizi ha nascosto e non esclude nulla se il profilo è vuoto.
- **Progressi**: in cima «Sto diventando un atleta migliore?» (test, sempre con lo stesso metodo, confrontati sugli ultimi 3 mesi: migliorati, stabili, peggiorati, con protocollo diverso, con un solo risultato o non recenti), quattro numeri del periodo, costanza e allenamenti; volume, serie per gruppo, carico e recupero si aprono a richiesta. **Confronto tra due periodi** (per esempio le ultime 8 settimane e le 8 precedenti, o date a scelta): sedute, costanza, serie e volume per gruppo, carichi degli stessi esercizi, test e attività di Ultimate, con dati mancanti dichiarati e senza conclusioni sulle cause. Tendenze e record per esercizio (una sola metrica per grafico, il peso corporeo automatico non è un carico), grafici leggibili con il tocco o con le frecce e con la tabella dei dati.
- **Schede ragionate**: quando aggiungi un esercizio, serie e ripetizioni tengono conto di esperienza, fase, priorità e gare vicine, con «Perché questi numeri». Il **controllo della scheda** (anche per le schede salvate e le proposte di Claude) segnala con tre livelli (importante, avviso, suggerimento) che cosa non torna, perché, da dove viene la regola e che cosa fare; un controllo voluto si ignora scrivendo il motivo. Ogni seduta ha una **durata stimata**. Le **alternative** di un esercizio sono divise per tipo (molto simile, più facile, più difficile, stesso schema, stessa capacità, altra attrezzatura, più leggera). **Crea con la guida**: cinque passi brevi con l'avanzamento visibile (Indietro, Avanti, ogni risposta modificabile; se il profilo ha già i dati principali si parte dalle risposte), domande facoltative che si adattano alle risposte, un riepilogo dei dati con la loro origine e una bozza ragionata (volume per muscolo, metodo di progressione, giorni lontani dalle partite, correzioni spiegate) da modificare nell'editor, senza AI.
- **Programmazione adattiva**: massimali testati e stimati (con data e affidabilità), carichi proposti dai dati, progressione dalle sedute svolte, volume per gruppo muscolare, continuità degli esercizi principali, fase rispetto a tornei e partite. Guarda anche l'andamento della scheda intera (aderenza, durata reale, stalli, sforzo, campo) e propone, per esempio, una scheda più sostenibile o una settimana più leggera solo con più segnali concordi. Propone sempre con il perché e non applica mai da sola; come decide: [`docs/PROGRAMMAZIONE.md`](docs/PROGRAMMAZIONE.md). Il **carico complessivo** (RPE × minuti registrati, palestra e Ultimate separati) si confronta con le tue settimane, mai con un limite.
- **Test atletici**: CMJ, squat jump, salto in lungo, sprint, sprint lanciato, Yo-Yo IR1, 505, pro-agility, prove di forza, ripetizioni massime e test personalizzati, con confronto solo tra risultati omogenei (stesso test, lato, esercizio e protocollo).
- **Diario del recupero** (facoltativo): sonno, stanchezza, indolenzimento e recupero da 1 a 5, senza punteggi né diagnosi.
- **Chiedi una scheda a Claude**: l'app prepara un riepilogo dei tuoi dati (mai il nome; scegli tu cosa includere) da incollare in Claude; incolli la risposta, l'app la controlla, la confronta con la scheda attuale e la approvi o la rifiuti. Nulla viene inviato dall'app e le schede cambiano solo se approvi.
- **Promemoria**: file di calendario (.ics) per sedute, tornei, test e backup; gli avvisi li dà il Calendario del telefono (vedi sotto).
- **Recupero e resoconto**: la schermata «Recupero» (da Progressi) mostra con grafici come cambiano i dati dell'orologio rispetto alla tua media, «Tutto insieme» (carico del giorno e orologio allineati sugli stessi giorni, senza correlazioni calcolate) e, giorno per giorno, le tue sensazioni accanto ai numeri. «Com'è andata» (dal dettaglio di una scheda, e quando la cambi) riassume ciò che hai registrato seguendola: sedute, volume, carichi, test, recupero. Nella richiesta a Claude scegli il periodo da analizzare e se includere resoconto e recupero (solo numeri).
- **Profilo**: dati atleta (vuoti finché non li compili, con controlli sui valori), impostazioni, **backup e ripristino** in JSON (preferiti compresi), esportazione CSV.
- **Garmin**: collega il tuo account tramite un Worker Cloudflare tuo (Profilo → Collegamento Garmin) e porta nella card «Recupero» di Progressi frequenza a riposo, HRV, sonno, stress e Body Battery, confrontati con la tua media (mai un giudizio né un punteggio), e le attività registrate con l'orologio: Ultimate e corsa sono riconosciute dal tipo e aggiunte da sole al calendario con durata, distanza, passo e battito misurati (la fatica la scrivi tu, Oggi te la chiede). [`docs/GARMIN.md`](docs/GARMIN.md).

La cronologia delle versioni è in [`docs/CHANGELOG.md`](docs/CHANGELOG.md); il sistema grafico (spaziature, raggi, testi, colori, pulsanti, icone) in [`docs/DESIGN.md`](docs/DESIGN.md).

## Promemoria e notifiche

Una PWA su iPhone può ricevere notifiche solo da un server (Web Push) e non può programmarle da sola. Qui non c'è nessun server, per scelta: i dati restano sul telefono. Per questo i promemoria sono un **file di calendario** (Profilo → Promemoria): lo aggiungi al Calendario del telefono, che ti avvisa in modo affidabile anche con l'app chiusa. È una copia del momento: se cambi scheda o date, esportalo di nuovo (controlla gli eventi già importati nel Calendario). Dentro l'app restano i promemoria visibili in «Oggi» (backup, gare in arrivo).

## Avvio, test, pubblicazione

```bash
npm start            # app su http://localhost:8080
npm test             # test (solo Node, nessuna dipendenza)
npm run precache     # dopo ogni modifica in public/: aggiorna l'elenco dei file e la versione della cache offline
npm run test:browser   # prova completa nel browser su WebKit, il motore principale (320, 375, 390, 430, tablet, desktop; serve Playwright; in CI solo a richiesta)
npm run test:iphone    # prova «da iPhone» (profili iPhone, gesti, timer, tastiera, area sicura, schermate) su WebKit
npm run test:aggiornamento # verifica che l'aggiornamento da main non perda dati (WebKit)
npm run test:browser:ci   # la prova completa con i caratteri di GitHub (più larghi), per vedere in locale i problemi di impaginazione della CI
npm run test:browser:chromium  # le stesse prove su Chromium, secondario: per i cambiamenti maggiori (anche test:iphone:chromium)
```

Pubblicazione su Cloudflare e installazione sull'iPhone: [`docs/DISTRIBUZIONE.md`](docs/DISTRIBUZIONE.md). App per iPhone da TestFlight (involucro nativo in `ios-app/`, costruito da GitHub Actions): [`docs/TESTFLIGHT.md`](docs/TESTFLIGHT.md). App **nativa** in SwiftUI (`ios-nativa/`), con le stesse regole e gli stessi dati: [`docs/NATIVA.md`](docs/NATIVA.md). Prove nel browser con WebKit e Chromium, e che cosa non dimostrano: [`docs/PROVE_BROWSER.md`](docs/PROVE_BROWSER.md); che cosa provare a mano su un iPhone vero: [`docs/CHECKLIST_IPHONE.md`](docs/CHECKLIST_IPHONE.md).

## Privacy e backup

Per passare dalla PWA all’app di TestFlight, esporta un backup dalla PWA e ripristinalo in TestFlight. Controlla che sedute, schede, attività e test siano presenti prima di lasciare la PWA.

- Il diario è conservato sul dispositivo. Esportazioni, copia verso Claude e collegamento Garmin passano da azioni esplicite nelle rispettive schermate.
- **Fai backup regolari** da Profilo → Backup e dati. Su iPhone, aggiungi l'app alla schermata Home: Safari può cancellare i dati dei siti non usati per giorni.
- Il formato di backup è un JSON aperto; le serie si esportano anche in CSV.

## Per chi sviluppa

Leggi [`CLAUDE.md`](CLAUDE.md) (regole e struttura) e i documenti in [`docs/kit/`](docs/kit/) (base scientifica, specifiche, ruoli).
