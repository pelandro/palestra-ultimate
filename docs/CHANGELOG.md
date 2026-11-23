# Cronologia delle modifiche

## 0.3.2

- **Barra in alto**: i pulsanti a destra («Salva», «Modifica», «+») stavano al centro, sopra il titolo (per esempio «Salva» sopra «Nuova attività»). Ora stanno a destra su tutte le schermate.
- **Fascia nera sotto la barra delle schede** (a volte su iPhone): l'app occupa sempre tutto lo schermo e il documento non può più scorrere; se iOS lo sposta (tastiera, ritorno nell'app) viene riportato a posto. Non riproducibile fuori da un iPhone vero: va verificato sul telefono.
- **Date di un torneo**: la fine non può precedere l'inizio. Spostando «Dal» la fine si sposta insieme; una fine anteriore è segnalata subito.
- **Testi lunghi** (nomi o luoghi senza spazi, indirizzi): vanno a capo invece di allargare la pagina; i valori lunghi nelle liste (per esempio il luogo) vanno a capo. Sugli schermi stretti (320 px) le colonne di campi, soprattutto le date, non escono più dallo schermo.
- Etichetta «indietro» meno tagliata sugli schermi piccoli e spazio sopra «Note» nel modulo delle attività.
- La prova nel browser ora controlla sovrapposizioni nelle barre (anche con la pagina scorsa), posizione dei pulsanti, documento che scorre, barra delle schede in fondo e testi lunghi su schermo da 320 px.

## 0.3.1

- **Base metodologica** nella richiesta a Claude: 19 punti ricavati dal documento di partenza (le due ricerche fornite, Consensus e Perplexity), ciascuno con fonte e livello di evidenza (indicazione di coach, sintesi di ricerca, evidenza indiretta, scelta ragionata). Dosaggi riportati come orientativi; dichiarato che non è una verifica indipendente degli studi e che cosa le ricerche non stabiliscono.
- Interruttore «Base metodologica» (inclusa di default, nessun dato personale) e riga nel riepilogo di ciò che viene copiato.
- Ogni esercizio proposto può citare i punti della base su cui si appoggia («basis»): nella revisione compaiono «Su cosa si appoggia» e, nel dettaglio dell'esercizio, i punti con fonte ed evidenza. Se la proposta non li cita, l'app lo segnala.
- Un test controlla che ogni punto della base corrisponda a frasi del documento di partenza.

## 0.3.0

- **Chiedi una scheda a Claude** (Schede → «Chiedi una scheda a Claude», anche dal Profilo). Modalità manuale, senza chiavi né costi: l'app prepara un riepilogo JSON versionato dei tuoi dati (mai il nome; puoi escludere profilo, limitazioni, note, sedute, tornei e test) e ti mostra esattamente cosa viene copiato; lo incolli in Claude, poi incolli qui la risposta.
- La risposta passa da una **validazione rigorosa** (ID del catalogo, limiti di serie, ripetizioni, RPE, recuperi, giorni; razionale, ipotesi, incertezze, dati mancanti e avvertenze obbligatori). Se non è valida non viene importato nulla e ti spiega perché. Se Claude fa domande di chiarimento, le vedi.
- **Revisione**: perché la scheda, controlli dell'app sui tuoi dati (giorni, attrezzatura, volume pliometrico, durata), incertezze, ipotesi, dati mancanti, avvertenze, confronto con la scheda attuale e dettaglio di ogni esercizio.
- **Approvazione o rifiuto**: solo dopo l'approvazione nasce una nuova versione della scheda attuale (le versioni precedenti e le sedute già registrate non cambiano) oppure una scheda separata. Le proposte restano archiviate con il loro esito, si possono riconsiderare ed eliminare con «Annulla».
- Dati: nuovo archivio `proposals` (archivio versione 3) e backup formato 3; i backup dei formati 1 e 2 si importano senza perdite.

## 0.2.4

- Peso corporeo automatico: negli esercizi come le trazioni, se non indichi un carico, vale il tuo peso corporeo (dal Profilo, copiato nella serie: se il peso cambia, lo storico no). Un carico scritto vale sempre così com'è (per una zavorra scrivi il totale). Si può attivare anche sugli esercizi personali.
- Nei progressi il solo peso corporeo automatico conta come «corpo libero» (record e grafico delle ripetizioni) e come carico reale nel volume; le schede di carico compaiono solo se c'è un carico scritto da te.
- Il CSV delle serie ha la colonna «peso_corporeo».

## 0.2.3

- Ripetizioni senza tetto: la «Prova di forza» accetta da 1 a 50 ripetizioni (prima 10). Il limite di 10 resta solo per la **stima** del massimale (e1RM), che oltre quel numero non è affidabile: le serie con più ripetizioni restano registrate e contano in volume e record, e la pagina lo spiega.
- Nuovo test «Ripetizioni massime (a corpo libero)», per esempio le trazioni.
- Esercizi a corpo libero (trazioni, piegamenti…): il record di ripetizioni è sempre visibile e i progressi seguono le ripetizioni della serie migliore; niente schede di carico vuote.
- Niente zoom al doppio tocco (lo zoom con due dita resta, per l'accessibilità).
- Il pulsante «indietro» non si tronca più nelle pagine con titolo lungo.

## 0.2.2

- Moduli rifiniti dopo le prove su iPhone: etichette su una riga (quelle lunghe passano sopra il campo), unità di misura accanto al valore senza segnaposto doppi, frecce dei menu a tendina sempre visibili, contorno sottile del colore d'accento al posto del rettangolo del browser, caselle di spunta di dimensione normale, campi a due colonne allineati.
- Nessuna fascia nera sotto la barra in basso: lo sfondo oltre la pagina ha il colore della barra.
- Spazio extra nello scorrimento perché i campi non finiscano sotto la tastiera.
- Il salvataggio dei dati atleta riporta al Profilo.

## 0.2.1

- Profilo → Informazioni: versione dell'app, identificativo dei file in uso, formato dei dati e pulsante «Controlla aggiornamenti».

## 0.2.0

- Restyling completo ispirato alle app Salute e Fitness: titoli grandi con barra traslucida, liste raggruppate, controlli iOS, anelli e grafici interattivi, tema scuro e chiaro con contrasti verificati.
- Programmazione settimanale: giorni per seduta, sedute previste nel calendario, esiti (completata, parziale, saltata con motivo, spostata), costanza senza recupero automatico degli arretrati.
- Attività sportive: allenamenti di Ultimate, partite, tornei di più giorni, riposi e test, con carico registrato.
- Calendario con vista mese, settimana e giorno.
- Seduta: timer di recupero, tempo trascorso, riepilogo con record, riapertura, cambio data e ripristino.
- Progressi per periodo: costanza, volume, carico, tendenze, record.
- Test atletici con storico e confronti omogenei.
- Suggerimenti motivati sulla programmazione (tornei vicini, rientro, sedute non svolte, sforzo alto, andamento stabile).
- Dati: archivio versione 2, backup formato 2 (i backup della 0.1 si importano senza perdite); aggiornamenti offline per versione, attivati solo su richiesta.

## 0.1.0

Prima versione: navigazione, catalogo esercizi, schede con versioni, seduta con inserimento rapido, storico, progressi di base, calendario delle sedute, profilo vuoto, backup e ripristino, uso offline, configurazione per Cloudflare.
