# Palestra Ultimate

App personale per pianificare, registrare e monitorare gli allenamenti in palestra per l'**Ultimate Frisbee**. Mobile-first, pensata per iPhone, funziona offline, senza account e senza server: i dati restano sul tuo telefono.

> Le schede e le indicazioni dell'app non sostituiscono un medico, un fisioterapista o un allenatore qualificato.

## Cosa fa (versione 0.2)

- **Oggi**: anelli della settimana (sedute svolte rispetto alle previste, attività di Ultimate), programma del giorno, suggerimenti motivati (mai applicati da soli), prossimi 7 giorni, azioni rapide.
- **Seduta**: serie, ripetizioni, kg, durata, RPE/RIR, lato, note; ultimo carico sempre visibile; «Copia»; timer di recupero; salvataggio a ogni tocco; esito completata/parziale/saltata; riepilogo con i record misurati; riapertura, cambio data, ripristino.
- **Calendario**: vista mese e settimana, dettaglio del giorno. Palestra, Ultimate, partite, tornei di più giorni, riposi e test, con sedute previste, svolte, parziali, saltate o spostate.
- **Attività**: allenamenti di Ultimate, partite e tornei (date, partite previste, importanza) con registrazione del carico effettivo (durata × RPE).
- **Schede**: creazione, modifica con versioni, giorni della settimana per ogni seduta, importazione da testo JSON.
- **Progressi**: periodi Settimana/Mese/6 mesi/Anno; costanza (previste contro svolte), volume, carico registrato, tendenze per esercizio, record misurati, massimale stimato sempre etichettato.
- **Test atletici**: CMJ, squat jump, salto in lungo (anche su una gamba), sprint 10/20 m, 505, pro-agility, prove di forza e test personalizzati, con storico e confronto solo tra risultati omogenei.
- **Chiedi una scheda a Claude**: l'app prepara un riepilogo dei tuoi dati (mai il nome; scegli tu cosa includere) da incollare in Claude; incolli la risposta, l'app la controlla, la confronta con la scheda attuale e la approvi o la rifiuti. La richiesta include la base metodologica delle tue ricerche (con il livello di evidenza di ogni punto). Nulla viene inviato dall'app e le schede cambiano solo se approvi.
- **Profilo**: dati atleta (vuoti finché non li compili), impostazioni (tema, RPE/RIR, timer), **backup e ripristino** in JSON, esportazione CSV.

## Avvio, test, pubblicazione

```bash
npm start            # app su http://localhost:8080
npm test             # test (solo Node, nessuna dipendenza)
npm run test:browser # prova completa nel browser a più dimensioni di schermo (serve Playwright)
npm run test:aggiornamento # verifica che l'aggiornamento da main non perda dati
```

Pubblicazione su Cloudflare e installazione sull'iPhone: [`docs/DISTRIBUZIONE.md`](docs/DISTRIBUZIONE.md).

## Privacy e backup

- Nessun dato lascia il dispositivo, a meno che tu non lo esporti o lo copi.
- **Fai backup regolari** da Profilo → Backup e dati. Su iPhone, aggiungi l'app alla schermata Home: Safari può cancellare i dati dei siti non usati per giorni.
- Il formato di backup è un JSON aperto; le serie si esportano anche in CSV.

## Per chi sviluppa

Leggi [`CLAUDE.md`](CLAUDE.md) (regole e struttura) e i documenti in [`docs/kit/`](docs/kit/) (base scientifica, specifiche, ruoli).
