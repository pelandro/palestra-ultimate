# Cronologia delle modifiche

## 0.5.0

- **Catalogo esteso**: 60 esercizi in più per chi vuole allenarsi anche oltre la preparazione per l'Ultimate. Schiena (rematori, pulley, trazioni supine, pullover, scrollate, estensioni), bicipiti (curl con bilanciere, manubri, martello, panca inclinata, Scott, cavi, concentrato, inverso, polsi), tricipiti (pushdown, sopra la testa, French press, panca presa stretta, dip), spalle (military press, Arnold press, alzate laterali e posteriori), petto (panca piana e inclinata, croci, chest press), gambe e glutei (leg press, leg extension, step-up, split squat, stacco sumo, ponte), core e mobilità.
- **Ogni esercizio ha il suo contesto**: muscoli coinvolti, come si esegue, errori comuni, quando fermarsi, cautele dove servono, versioni più facili e più difficili, esercizi equivalenti e **«Come proporlo»**: serie, ripetizioni o durata, sforzo e recupero di partenza con una nota su dove metterlo nella seduta. Quando aggiungi l'esercizio a una scheda, si parte da quei valori (modificabili).
- **Gli esercizi per l'Ultimate restano distinti** (nucleo originale, scelto dai documenti di partenza): nell'elenco c'è il filtro «Per l'Ultimate / Generali» e nella richiesta a Claude gli esercizi generali **non sono inclusi di default** (interruttore «Anche esercizi generali»), così le schede restano specifiche per l'Ultimate.
- **Trovare gli esercizi**: ricerca anche per muscolo («bicipiti», «dorsali») e per gruppo; filtri per gruppo muscolare (gambe, schiena, petto, spalle, braccia, core, corpo intero) nell'elenco e nel selettore delle schede; nuovo attrezzo «Parallele» e nuovi movimenti (bicipiti, tricipiti, alzate, aperture, avambracci); gruppo muscolare anche negli esercizi personali.
- Trazioni supine e dip alle parallele usano il peso corporeo automatico come le trazioni.
- Test del catalogo: dati coerenti, relazioni tra esercizi esistenti, contesto completo per ogni esercizio generale, copertura dei gruppi richiesti, ricerca e prescrizione di partenza.

## 0.4.1

- **Schede attaccate**: la scheda «Come stai oggi?» era attaccata a «Questa settimana». Ora i blocchi uno sotto l'altro (schede, liste, avvisi) hanno sempre lo stesso respiro e non si toccano mai.
- **Pesi riproposti**: in una seduta, dopo aver segnato «Fatta» una serie con un peso, le serie ancora da fare partono da quel peso (se non l'hai già scelto tu). Nell'allenamento dopo, ogni esercizio riparte dall'ultimo peso usato, anche da seduta libera o con «Aggiungi esercizio»; la prima volta resta vuoto. Il peso proposto si adegua se cambia nelle serie precedenti; uno scritto da te non si tocca; il peso corporeo automatico non si ripropone come carico.
- **Prova nel browser**: nuovo controllo che segnala schede attaccate, pulsanti e campi che si coprono e pulsanti troppo vicini nella stessa riga; nuova prova dei pesi riproposti.

## 0.4.0

Revisione di affidabilità dei dati, tornei per giornata, interfaccia e nuove funzioni. I dati e i backup precedenti restano compatibili (archivio versione 4, backup formato 4).

**Correzioni**
- **Durata delle sedute riaperte**: conta solo il tempo in cui la seduta è stata aperta. Le pause tra chiusura e riapertura non si contano, le riaperture successive si sommano e una correzione fatta a mano diventa la nuova base. Il carico allenante (RPE × minuti) usa la durata effettiva.
- **Sostituire un esercizio con serie già svolte**: le serie fatte restano all'esercizio originale (la sua prescrizione scende a quelle svolte), il nuovo esercizio prevede solo le serie rimaste e i totali previste/svolte/mancanti tornano corretti. Se tutte le serie sono già fatte non c'è nulla da sostituire e l'app lo spiega.
- **Peso corporeo**: il peso corporeo automatico non è più un carico nei record, nei massimali stimati e nei confronti; il valore copiato dalla volta precedente non diventa un carico scritto; un carico scritto su esercizi come le trazioni è dichiarato «carico totale» e ricorda il peso di quel giorno.
- **Grafici e andamenti**: una sola metrica per serie (un massimale stimato non si confronta più con un carico massimo, né un carico con le ripetizioni); etichette chiare sul tipo di valore.
- **Profilo**: i limiti (età, altezza, peso, giorni, durata) sono applicati nel core; virgole e punti accettati; numeri negativi, lettere, esponenti e valori fuori intervallo bloccati con il messaggio accanto al campo.
- **Cambio data di una seduta**: la seduta resta collegata alla seduta prevista (`plannedDate`) e non diventa un allenamento in più; la costanza non cala.
- **Scritture su più record** (cambio scheda attuale, approvazione di una proposta, nuova versione, profilo): un'unica transazione, ripetibili senza duplicati; all'avvio un controllo ripara eventuali schede attuali doppie o versioni attive mancanti.

**Tornei**
- Registrazione per giornata: partite, durata complessiva del gioco, RPE e note, tutto facoltativo. Il carico è la somma dei carichi reali delle giornate; un torneo registrato in un unico blocco (versioni precedenti) continua a funzionare ed è dichiarato «ripartito in parti uguali (stima)».

**Interfaccia**
- Voce «Allenamento» (Schede ed Esercizi). «Oggi» parte da «Oggi tocca a te» con un solo gesto per iniziare, mostra ciò che è già fatto, le gare in arrivo e meno suggerimenti.
- Finestre: sfondo inerte, Tab che resta nella finestra, Esc, fuoco restituito e conferma prima di scartare modifiche non salvate.
- Grafici: lettura del valore con le frecce da tastiera, etichette delle date, alternativa testuale (tabella dei dati).

**Nuove funzioni**
- **Diario del recupero** (facoltativo): sonno, stanchezza, indolenzimento e sensazione di recupero (1–5) e una nota; riepilogo nei progressi, senza punteggi né diagnosi.
- **Video curati** per 23 esercizi (titolo e canale verificati con YouTube il 23 novembre 2026; la descrizione non era consultabile in automatico), sostituibili e ripristinabili; sempre la ricerca di ripiego.
- **Promemoria** come file di calendario (.ics) per sedute, tornei e attività, test e backup: gli avvisi li dà il Calendario del telefono (le notifiche di una PWA su iPhone richiedono un server).

**Verifiche**
- Nuovi test automatici per ogni correzione; prova nel browser a 320, 375, 390, 430, tablet e desktop; la prova nel browser e quella di aggiornamento girano anche in CI.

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
