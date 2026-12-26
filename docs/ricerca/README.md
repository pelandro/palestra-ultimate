# Banca dati della ricerca

Serve a chi progetta le schede (persona o Claude) per partire da prove verificate e incrociarle con sport e obiettivo. **L'app non la legge**: le sue soglie restano in `public/js/core/parametri.js` e ogni modifica al motore va decisa a parte.

| File | Contenuto |
|---|---|
| `studi.json` | Uno studio per riga: titolo, autori, anno, rivista, DOI, link (gratuito quando esiste), tipo, temi, campione, risultato, limiti, solidità 0–3, quanto è stato letto |
| `principi.json` | Regole ricavate dagli studi: indicazione, dose, solidità, tipo (`regola` o `contesto`), fonti, studi contrari, cautela |
| `profili.json` | Sport e obiettivi: esigenze, priorità, settimana, prevenzione, stagione, esempio con gli ID del catalogo, lacune |
| `introduzione.md` | Testo iniziale della guida |
| `STUDI.md`, `../RICERCA_SCHEDE.md` | Documenti leggibili, **generati** dai file qui sopra |

## Uso

```bash
node tools/ricerca.js adduttori calcio
```

```bash
node tools/ricerca.js --profilo ultimate
```

Dopo ogni modifica ai file `.json` o a `introduzione.md`:

```bash
node tools/ricerca.js --documenti
```

`tests/ricerca.test.js` controlla che i riferimenti esistano, che gli esempi usino esercizi del catalogo e rispettino le dosi dichiarate, e che i documenti siano aggiornati.

## Regole per aggiungere dati

1. Solo studi, revisioni, linee guida e consensi. Niente blog, video o pagine commerciali.
2. DOI, autori e anno si copiano da Crossref, PubMed o Europe PMC, mai a memoria. Si controlla che lo studio non sia ritirato.
3. Si legge il **testo intero** quando è disponibile gratis; il riassunto si usa solo se non lo è. Il risultato riporta solo ciò che si è letto e `letto` dice quanto: `riassunto`, `in parte`, `testo completo`. Prima di fondare una modifica alle schede su uno studio letto solo nel riassunto, si cerca il testo intero.
4. `solidita`: 3 più revisioni o studi grandi e coerenti; 2 buone prove con limiti; 1 pochi studi o piccoli; 0 prove discordanti. È un giudizio nostro, non un punteggio pubblicato.
5. Un numero scelto per praticità si dichiara come tale in `cautela`.
6. Associazione non è causa. Uno studio su un altro sport non è una prova diretta sull'Ultimate.
7. Niente PDF nel repository.

## Come è stata costruita (dicembre 2026)

- Fonti gratuite: PubMed, Europe PMC, OpenAlex, Crossref, J-STAGE, SportRxiv e archivi universitari. Circa 1.900 titoli raccolti; tenuti quelli più utili a decidere una scheda, con precedenza a revisioni e meta-analisi recenti.
- Non è una revisione sistematica: la scelta e i voti di solidità sono di una sola lettura e possono contenere errori.
- Controllo automatico di DOI, ritiri e correzioni con Crossref e OpenAlex. Uno studio ritirato, trovato durante la ricerca, è stato escluso.
- Non consultati: Scopus, Web of Science e SPORTDiscus (a pagamento) e gli archivi cinesi. Alcuni testi sull'Ultimate, soprattutto tesi e riviste locali, non erano scaricabili.
