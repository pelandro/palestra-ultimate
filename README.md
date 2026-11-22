# Palestra Ultimate

App personale per pianificare, registrare e monitorare gli allenamenti in palestra per l'**Ultimate Frisbee**. Mobile-first, pensata per iPhone, funziona offline, senza account e senza server: i dati restano sul tuo telefono.

> Le schede e le indicazioni dell'app non sostituiscono un medico, un fisioterapista o un allenatore qualificato.

## Cosa fa (versione 0.1)

- **Oggi**: riprendi la seduta, avvia la prossima della scheda attuale o registra una seduta libera.
- **Seduta**: inserimento rapido di serie, ripetizioni, kg, durata, RPE/RIR e note; ultimo carico sempre visibile; «Copia precedente»; sostituisci o salta un esercizio; salvataggio a ogni tocco.
- **Schede**: crea, modifica (con versioni), importa da testo JSON, imposta la scheda attuale.
- **Esercizi**: catalogo di 59 esercizi curati, ricerca, esercizi personali, link ai video, note personali.
- **Calendario**: sedute completate, parziali e saltate per giorno.
- **Progressi**: sedute per settimana, storico, andamento per esercizio, record misurati e massimale **stimato** (e1RM) tenuti separati; niente trend con meno di 3 misurazioni.
- **Profilo**: dati atleta (vuoti finché non li compili, con storico delle modifiche), impostazioni, **backup e ripristino** in JSON, esportazione CSV.

Nel prossimo aggiornamento: tornei e altri eventi sportivi, test atletici, integrazione con Claude (manuale: l'app prepara un riepilogo da incollare in Claude e importa la proposta solo dopo il controllo e la tua approvazione).

## Avvio, test, pubblicazione

```bash
npm start            # app su http://localhost:8080
npm test             # test (solo Node, nessuna dipendenza)
npm run test:browser # prova completa nel browser a dimensione telefono (serve Playwright)
```

Pubblicazione su Cloudflare Pages e installazione sull'iPhone: [`docs/DISTRIBUZIONE.md`](docs/DISTRIBUZIONE.md).

## Privacy e backup

- Nessun dato lascia il dispositivo, a meno che tu non lo esporti o lo copi.
- **Fai backup regolari** da Profilo → Backup e dati. Su iPhone, aggiungi l'app alla schermata Home: Safari può cancellare i dati dei siti non usati per giorni.
- Il formato di backup è un JSON aperto; le serie si esportano anche in CSV.

## Per chi sviluppa

Leggi [`CLAUDE.md`](CLAUDE.md) (regole e struttura) e i documenti in [`docs/kit/`](docs/kit/) (base scientifica, specifiche, ruoli).
