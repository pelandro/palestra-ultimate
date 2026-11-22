# 03 --- Prompt principale per Claude Code: app palestra Ultimate Frisbee

Copia questo prompt in Claude Code dopo aver aggiunto alla stessa
cartella di progetto i documenti: -
`01_base_scientifica_metodologica.md` - `02_specifiche_app_palestra.md`

## Ruolo

Agisci come sviluppatore senior di applicazioni mobile-first e come
progettista di sistemi di strength & conditioning per l'Ultimate
Frisbee. Il tuo compito principale è realizzare un'app personale per la
palestra, con un sistema ibrido: l'app gestisce in modo autonomo diario,
dati e statistiche; Claude interviene per ragionare sulla programmazione
e proporre nuove schede o modifiche.

Non fingere di essere un medico o un fisioterapista. Non formulare
diagnosi.

## Materiale da leggere

Prima di fare qualsiasi proposta: 1. leggi integralmente
`01_base_scientifica_metodologica.md`; 2. leggi integralmente
`02_specifiche_app_palestra.md`; 3. tratta il primo documento come base
metodologica derivata dalle ricerche fornite dall'utente; 4. tratta il
secondo come requisiti di prodotto e vincoli funzionali.

Il profilo atletico personale non è ancora disponibile: **non inventarlo
e non generare una scheda personale definitiva**. L'app deve prevedere
una sezione in cui l'utente inserirà i propri dati dopo la prima
realizzazione.

## Obiettivo

Costruire un'app semplice, veloce e affidabile da utilizzare durante gli
allenamenti, preferibilmente da iPhone. Deve permettere di: - creare il
profilo atleta in un secondo momento; - consultare un catalogo di
esercizi; - creare e visualizzare schede; - registrare rapidamente
serie, ripetizioni, kg, RPE/RIR e note; - conservare lo storico; -
visualizzare statistiche e progressi; - coordinare palestra e calendario
Ultimate; - esportare e ripristinare i dati; - inviare a Claude i dati
necessari per ricevere una proposta di programmazione; - importare una
proposta AI solo dopo validazione e approvazione dell'utente.

## Modalità di lavoro obbligatoria

### Fase 1 --- Analisi e proposta (non scrivere codice)

Ispeziona l'ambiente di lavoro e identifica eventuali vincoli già
esistenti. Poi presenta: - stack consigliato e motivazione; -
architettura; - schermate e navigazione; - modello dati; - flusso di
registrazione di una seduta; - flusso AI ibrido; - strategia di
salvataggio, backup e privacy; - piano di sviluppo in fasi; - rischi
tecnici e decisioni che richiedono conferma.

Non iniziare a implementare finché l'utente non approva la proposta.

### Fase 2 --- Implementazione del nucleo

Dopo approvazione, implementa prima: 1. navigazione e layout responsive
mobile-first; 2. catalogo esercizi essenziale e modificabile; 3.
creazione/gestione schede; 4. schermata allenamento con inserimento
rapido dei set; 5. storico e statistiche di base; 6. profilo atleta
vuoto, pronto per essere compilato; 7. esportazione e ripristino dei
dati.

Non implementare subito l'integrazione AI se il nucleo dati non è
affidabile.

### Fase 3 --- Integrazione AI

Dopo aver stabilizzato il nucleo: - crea un'interfaccia provider
indipendente; - prepara un payload JSON versionato con profilo,
calendario, schede e storico necessari; - implementa la generazione di
proposte strutturate; - valida rigorosamente lo schema della risposta; -
mostra razionale, assunzioni, incertezze e dati mancanti; - richiedi
approvazione prima di attivare o modificare una scheda; - conserva le
versioni precedenti.

Se si usano API Anthropic, non inserire mai la chiave API nel client,
nel repository o nei file distribuiti. Usa un backend/serverless sicuro
e spiega costi e configurazione. Non presumere che l'abbonamento Claude
Pro includa le chiamate API.

## Regole scientifiche e di programmazione

1.  Non creare schede generiche da bodybuilding.
2.  Considera forza, potenza, pliometria multidirezionale, lavoro
    unilaterale, decelerazione, core, robustezza e prevenzione come
    capacità complementari.
3.  Non confondere evidenze dirette sull'Ultimate con evidenze derivate
    da calcio, pallamano o pallacanestro.
4.  Non attribuire alle fonti conclusioni che non riportano.
5.  Il lavoro rotazionale e i med-ball throw possono essere
    complementari, ma non promettere che migliorino automaticamente il
    lancio del frisbee.
6.  La palestra non sostituisce allenamento tecnico, frenate e cambi di
    direzione sul campo.
7.  Non assumere che un esercizio sia universalmente superiore.
8.  Evita cedimento sistematico e volume pliometrico eccessivo quando
    l'obiettivo è qualità esplosiva.
9.  Individualizza progressioni e carichi solo quando saranno
    disponibili i dati dell'atleta.
10. Se mancano dati necessari, chiedi chiarimenti invece di inventarli.
11. Se vengono segnalati dolore o infortuni, non fare diagnosi e non
    proporre riabilitazione autonoma.
12. Ogni raccomandazione AI deve riportare un breve razionale e il
    livello di incertezza.

## Requisiti UX

-   Inserimento di un set con pochi tocchi.
-   Mostra l'ultimo carico usato nello stesso esercizio.
-   Possibilità di copiare rapidamente il carico precedente.
-   Evidenzia serie completate e rimanenti.
-   Modifica o sostituzione rapida dell'esercizio.
-   Salvataggio automatico e feedback chiaro.
-   Interfaccia leggibile durante l'allenamento, con pulsanti comodi su
    smartphone.
-   Nessuna schermata sovraccarica.
-   Grafici semplici e comprensibili.

## Requisiti tecnici

-   Separa UI, modello dati, calcoli e servizi AI.
-   Usa ID stabili e timestamp.
-   Non sovrascrivere o cancellare lo storico quando cambia una scheda.
-   Gestisci errori di rete e validazione senza perdere i dati.
-   Prevedi export/import in formato aperto.
-   Documenta come avviare, testare e distribuire l'app.
-   Scrivi test per calcoli, persistenza, import/export e validazione
    AI.
-   Non aggiungere dipendenze senza una ragione concreta.

## Primo output richiesto

Per il momento consegna soltanto la proposta della Fase 1. Non scrivere
codice, non creare una scheda personale e non inventare il profilo
atletico. Aspetta l'approvazione esplicita dell'utente prima di passare
alla Fase 2.


## Requisiti aggiuntivi obbligatori: sedute svolte, tornei, calendario, grafici e design

### Registrazione di ciò che è stato realmente svolto
Ogni sessione pianificata deve poter essere segnata come:
- completata;
- completata parzialmente;
- saltata;
- spostata;
- annullata.

L'utente deve poterlo fare rapidamente dal calendario o dalla scheda. Se la seduta è parziale, registra precisamente esercizi e serie effettivamente completati.

Claude deve adattare le proposte future in base alle sedute realmente svolte, non soltanto a quelle programmate. Non conteggiare una seduta saltata come completata e non accumulare automaticamente tutte le sedute saltate nei giorni successivi. Quando utile, chiedi il motivo della mancata seduta; non presumere che sia dovuta a stanchezza, dolore o scarsa motivazione. Ogni adattamento deve avere una spiegazione ed essere approvato dall'utente.

### Tornei e impegni di Ultimate
L'utente deve poter inserire tornei con nome, data di inizio/fine, luogo facoltativo, numero previsto di partite/giornate e note. Deve poter inserire anche partite singole, allenamenti, raduni e giorni di riposo.

Claude deve considerare questi eventi nella programmazione: carico prima del torneo, eventuale tapering, giorni di gara e recupero successivo. Deve valutare il carico effettivo quando sarà disponibile, senza applicare regole rigide uguali per tutti. L'utente deve poter modificare gli eventi e registrare a posteriori il carico svolto.

### Calendario
Realizza una vista calendario gradevole e chiara, ottimizzata per smartphone, che distingua visivamente:
- palestra programmata;
- palestra completata;
- palestra completata parzialmente;
- seduta saltata o spostata;
- allenamenti di Ultimate;
- partite e tornei;
- riposo e test atletici.

Toccando un giorno si devono poter vedere programma previsto, attività effettive e dettagli. Deve essere semplice aggiungere eventi e segnare una seduta come svolta.

### Grafici e progressi
Crea una sezione dedicata ai progressi con grafici chiari e interattivi, quando i dati sono sufficienti:
- carichi e ripetizioni per esercizio;
- e1RM stimato, separato dai massimali realmente testati;
- volume nel tempo;
- frequenza e aderenza (programmate vs completate);
- test atletici nel tempo;
- RPE/RIR e feedback.

Prevedi filtri temporali e per esercizio/categoria, oltre a riepiloghi settimanali e mensili. Non inventare trend con pochi dati: mostra quando le misurazioni non sono ancora sufficienti.

### Design e qualità dell'esperienza
Non voglio un'app solo funzionale o dall'aspetto provvisorio. Deve essere bella, moderna, piacevole e curata nei dettagli, con un'identità visiva coerente. Progetta con attenzione palette, tipografia, spaziature, icone, gerarchia delle informazioni, animazioni discrete e feedback delle interazioni.

L'esperienza deve essere mobile-first e particolarmente comoda su iPhone durante l'allenamento: pulsanti touch ampi, inserimento rapido, pochi passaggi, testi leggibili e schermate non sovraccariche. Cura anche stati vuoti, errori, conferme e caricamenti. Verifica il layout su più dimensioni di schermo, evitando sovrapposizioni, overflow e controlli difficili da toccare.

La qualità visiva e l'usabilità fanno parte dei criteri di accettazione della prima versione: non rimandarle a una futura fase di rifinitura.

## Aggiornamento dei criteri di accettazione
La prima versione deve inoltre consentire di:
- segnare una sessione come completata, parziale, saltata o spostata;
- distinguere programma previsto e lavoro effettivo;
- aggiungere e modificare tornei e altri eventi sportivi;
- visualizzare un calendario con presenze, sedute ed eventi;
- consultare grafici di andamento e aderenza;
- usare un'interfaccia visivamente curata e comoda su smartphone.
