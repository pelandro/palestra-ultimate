# 02 --- Specifiche funzionali e tecniche dell'app palestra Ultimate

**Versione:** 1.0\
**Decisione architetturale di prodotto:** sistema ibrido, con app
autonoma per la gestione quotidiana e AI esterna/integrata per le
decisioni di programmazione.\
**Profilo atletico:** volutamente escluso. Verrà inserito dall'utente
dopo la prima realizzazione dell'app.

## 1. Visione del prodotto

Realizzare una piccola app personale per pianificare, registrare e
monitorare allenamenti in palestra finalizzati alla prestazione
nell'Ultimate Frisbee.

Non deve essere un semplice diario pesi né un generatore casuale di
schede. Deve mantenere uno storico affidabile, trasformare i dati in
informazioni utili e consentire a Claude di proporre programmi e
modifiche motivate.

L'app deve essere pratica durante una seduta: pochi tocchi per
registrare serie, ripetizioni, carico e percezione dello sforzo.

## 2. Sistema ibrido: responsabilità separate

### Responsabilità dell'app (funzioni deterministiche)

-   profilo atleta e disponibilità;
-   calendario e pianificazione;
-   catalogo esercizi;
-   schede approvate e visualizzazione della seduta;
-   registrazione di serie, ripetizioni, carichi, recuperi e note;
-   storico;
-   record personali e grafici;
-   calcoli ripetibili (volume, tonnellaggio, e1RM se implementato,
    frequenza);
-   progressioni semplici configurabili;
-   esportazione e importazione dei dati;
-   salvataggio persistente e backup.

### Responsabilità di Claude (ragionamento e programmazione)

-   analizzare il profilo e lo storico;
-   proporre una nuova scheda o un nuovo blocco;
-   spiegare la logica di selezione degli esercizi;
-   adattare volume, intensità e priorità alla fase della stagione;
-   proporre sostituzioni in base ad attrezzatura, preferenze o problemi
    segnalati;
-   interpretare andamento, aderenza e feedback;
-   proporre modifiche, senza applicarle in modo invisibile.

### Regola di sicurezza del flusso

Claude genera una **proposta strutturata**. L'utente la esamina e la
approva. Solo dopo l'approvazione la scheda diventa attiva. Le modifiche
non devono cancellare o sovrascrivere lo storico.

## 3. Moduli dell'app

### A. Profilo atleta (da compilare dopo la prima versione)

Campi predisposti, senza valori inventati: - dati anagrafici e
antropometrici; - esperienza in palestra e livello tecnico degli
esercizi; - ruolo/ruoli e caratteristiche di gioco; - obiettivi e
priorità; - disponibilità settimanale; - attrezzatura disponibile; -
test atletici e data del test; - limitazioni, esercizi non tollerati e
storico infortuni (solo se l'utente decide di inserirli); - fase della
stagione e calendario sportivo.

Il profilo deve poter essere aggiornato nel tempo, con data e storico
delle modifiche rilevanti.

### B. Catalogo esercizi

Ogni esercizio dovrebbe avere: - ID stabile; - nome italiano e alias; -
categoria (forza, potenza, pliometria, core, prevenzione, mobilità,
condizionamento); - pattern (squat, hinge, lunge, push, pull, carry,
jump, rotation ecc.); - distretto/capacità prevalente; -
bilaterale/unilaterale e lato; - piano/direzione del movimento; -
attrezzatura; - livello tecnico; - istruzioni sintetiche; - errori
comuni e criteri di interruzione; - varianti/regressioni/progressioni; -
alternative equivalenti per funzione, non solo per muscolo; - eventuali
note di cautela.

Non serve riempire il catalogo con centinaia di esercizi nella prima
versione. Meglio un nucleo curato, estendibile e con possibilità di
aggiungere esercizi personalizzati.

### C. Programmi e schede

Ogni programma deve contenere: - nome e obiettivo; - fase/periodo e
date; - numero di sedute previste; - giorno o collocazione flessibile; -
esercizi ordinati; - serie, ripetizioni o durata; - carico prescritto o
criterio per determinarlo; - RPE/RIR target, se utilizzati; -
recupero; - tempo/intent (ad esempio concentrica esplosiva); - note
tecniche; - alternative; - criterio di progressione/regressione; -
motivazione dell'esercizio e capacità allenata.

Supportare schede con prescrizioni basate su range e autoregolazione,
non soltanto un numero rigido di kg.

### D. Diario della seduta

Per ogni esercizio e serie: - carico; - ripetizioni completate; - RPE o
RIR (facoltativi ma disponibili); - completata/non completata; -
eventuale durata o distanza per esercizi non basati su kg; - lato
destro/sinistro quando pertinente; - recupero effettivo (facoltativo); -
note e dolore/disagio segnalato (senza interpretazione diagnostica).

UX prioritaria: - mostrare chiaramente il carico usato l'ultima volta; -
duplicare rapidamente il carico della serie precedente; - modificare
serie e ripetizioni con controlli semplici; - permettere di saltare o
sostituire un esercizio; - salvare automaticamente senza perdere dati; -
funzionare bene su smartphone e tablet.

### E. Calendario e carico sportivo

Predisporre eventi per: - palestra; - allenamento Ultimate; -
partita/torneo; - riposo; - test atletico.

Registrare almeno durata e carico percepito (session RPE × durata, se
l'utente vuole). Non dedurre automaticamente la fatica solo dal numero
di sessioni. L'AI deve vedere il contesto sportivo prima di proporre
modifiche alla palestra.

### F. Dashboard e statistiche

Metriche iniziali: - frequenza e aderenza; - serie e volume per
esercizio/pattern; - carico e ripetizioni nel tempo; - record
personali; - stima e1RM, chiaramente etichettata come stima e non come
massimale misurato; - andamento RPE/RIR; - test atletici nel tempo; -
confronto bilaterale solo quando il test è stato raccolto in modo
comparabile.

Non confrontare metriche raccolte con protocolli differenti senza
avviso.

### G. Integrazione AI

Prevedere un livello di servizio indipendente dal provider, così da
poter cambiare modello in futuro.

Funzioni AI: 1. genera programma; 2. analizza blocco e andamento; 3.
propone modifica della scheda; 4. sostituisce esercizio; 5. prepara
riepilogo periodico.

Dati inviati a Claude: solo quelli necessari, in formato JSON
strutturato, includendo versione dello schema e data di aggiornamento.

Risposta attesa: JSON validabile con: - programma proposto; -
obiettivi; - sedute ed esercizi; - prescrizioni; - progressioni; -
razionale; - assunzioni; - incertezze; - dati mancanti; - avvertenze.

Se la risposta non supera la validazione, non deve essere importata come
scheda attiva.

## 4. Requisiti del motore di programmazione

L'AI deve: - partire dai dati reali dell'atleta e non inventare valori
mancanti; - chiedere chiarimenti quando manca un'informazione
necessaria; - distinguere capacità fisiche e abilità tecniche
specifiche; - coordinare palestra, allenamenti di Ultimate, partite e
recupero; - considerare fase della stagione e tempo disponibile; -
bilanciare forza bilaterale, unilaterale, hinge, squat, spinta, tirata,
piano laterale, potenza, core e robustezza; - evitare volumi inutili e
cedimento sistematico quando la priorità è potenza/prestazione; - usare
progressioni spiegabili e modificabili; - non aumentare
contemporaneamente troppe variabili; - dichiarare perché cambia un
esercizio o un carico; - proporre alternative se mancano attrezzi; -
distinguere una modifica per prestazione da una modifica per dolore o
infortunio.

L'AI non deve: - presentare una scheda generica come personalizzata; -
considerare automaticamente l'hip thrust superiore allo squat o
viceversa; - assumere che i derivati olimpici siano indispensabili; -
trattare il lavoro di palestra come sostituto del campo; - promettere
trasferimento certo dei med-ball throw al lancio del disco; -
diagnosticare infortuni o prescrivere riabilitazione; - modificare dati
storici o schede passate.

## 5. Architettura tecnica: indicazioni da valutare

Claude deve ispezionare l'ambiente e proporre una soluzione
proporzionata. Priorità: - uso mobile-first, in particolare iPhone; -
interfaccia responsive; - persistenza locale affidabile; -
esportazione/backup in formato aperto (JSON e CSV); - sincronizzazione
cloud solo se realmente necessaria e spiegata; - separazione tra UI,
dati, logica di calcolo e integrazione AI; - nessuna chiave API
Anthropic inserita nel codice client o nel repository; - chiamate API
attraverso un backend/serverless sicuro se si sceglie l'integrazione
diretta; - gestione chiara dei costi API e possibilità di disattivare
l'AI; - nessuna dipendenza esterna non necessaria.

Non imporre uno stack prima di aver valutato il contesto di sviluppo e
le preferenze dell'utente. Presentare pro e contro e raccomandare una
soluzione semplice.

## 6. Modello dati minimo suggerito

Entità: - AthleteProfile - Exercise - ExerciseVariant -
TrainingProgram - ProgramSession - ProgramExercise - WorkoutLog -
SetLog - SportSession - PerformanceTest - PersonalRecord - AIProposal -
AppSettings

Ogni record deve avere ID stabile e timestamp. I log devono essere
append-only o comunque versionati: correggere un dato deve lasciare una
traccia o aggiornare in modo controllato, mai cancellare accidentalmente
lo storico.

## 7. Privacy, backup e affidabilità

-   Informare l'utente su quali dati vengono inviati al provider AI.
-   Non inviare dati personali non necessari.
-   Conservare la chiave API solo lato server.
-   Implementare esportazione completa e ripristino.
-   Gestire errori di rete senza perdere la seduta.
-   Non richiedere connessione per inserire un allenamento, se
    l'architettura scelta consente l'uso offline.
-   Mostrare chiaramente quando i dati sono salvati.
-   Non eseguire modifiche AI senza conferma.

## 8. Criteri di accettazione della prima versione

La prima versione è accettabile se l'utente può: 1. creare e modificare
il profilo in seguito; 2. consultare e cercare gli esercizi; 3. creare o
importare una scheda; 4. aprire una seduta e registrare serie,
ripetizioni e carichi rapidamente; 5. chiudere e riaprire l'app senza
perdere i dati; 6. consultare lo storico e i progressi; 7. esportare e
ripristinare i dati; 8. inviare a Claude un riepilogo aggiornato; 9.
ricevere una proposta AI strutturata; 10. approvare o rifiutare la
proposta senza alterare lo storico.

## 9. Cosa non inserire nella prima versione

-   social, classifiche o funzioni community;
-   piani nutrizionali;
-   diagnosi o gestione clinica degli infortuni;
-   automazioni complesse non verificabili;
-   centinaia di esercizi non curati;
-   metriche di carico avanzate senza dati affidabili;
-   sincronizzazioni con wearable prima che il flusso base sia stabile.

## 10. Decisioni lasciate aperte

Claude deve presentare una raccomandazione, non assumere: - PWA o app
nativa/wrapper; - database locale e strategia di sincronizzazione; -
provider AI e modalità di connessione; - eventuale autenticazione; -
modalità di backup; - necessità di funzionamento offline; - formato
finale dei dati esportabili.


## 11. Presenze, sedute effettive e adattamento del programma

Ogni sessione programmata deve avere uno stato esplicito:
- programmata;
- completata;
- completata parzialmente;
- saltata;
- spostata;
- annullata.

L'utente deve poter segnare facilmente cosa è successo, idealmente dal calendario e dalla schermata della seduta. Per una seduta parziale, l'app deve distinguere gli esercizi e le serie effettivamente svolti da quelli non completati.

L'AI deve basare le analisi sul lavoro realmente svolto, non soltanto sul programma previsto:
- una seduta saltata non deve essere conteggiata come allenamento completato;
- una seduta parziale deve contribuire allo storico solo per il lavoro registrato;
- non recuperare automaticamente tutte le sedute saltate accumulandole nei giorni successivi;
- valutare se mantenere, spostare, ridurre o sostituire il lavoro in base al calendario, al carico sportivo e al recupero;
- chiedere chiarimenti quando non è possibile capire perché una seduta è stata saltata (ad esempio impegni, stanchezza, dolore o altro);
- non interpretare automaticamente una seduta saltata come segnale di scarsa motivazione o di affaticamento.

Le modifiche proposte da Claude devono essere spiegate e approvate dall'utente.

## 12. Tornei, partite e calendario sportivo

L'utente deve poter aggiungere manualmente eventi sportivi, in particolare:
- tornei;
- singole partite;
- allenamenti di Ultimate;
- raduni o eventi sportivi;
- giornate di viaggio o riposo, se rilevanti.

Per un torneo prevedere almeno:
- nome dell'evento;
- data di inizio e fine;
- luogo (facoltativo);
- numero previsto di partite o giornate di gara (facoltativo);
- livello di importanza/priorità (facoltativo);
- note;
- successivamente, possibilità di registrare il carico effettivo, per esempio durata e session RPE.

Il calendario deve mostrare chiaramente gli eventi e consentire di modificare o eliminare quelli inseriti. L'AI deve usare le date dei tornei per proporre una programmazione coerente:
- gestione del carico nei giorni precedenti;
- eventuale riduzione del volume o tapering quando appropriato;
- evitare di collocare sedute molto impegnative in modo irragionevole a ridosso delle gare;
- considerare il recupero dopo tornei con più partite o più giorni;
- riprendere progressivamente il lavoro dopo l'evento.

Non applicare automaticamente regole rigide del tipo “niente palestra X giorni prima”: la decisione dipende dal programma, dall'atleta e dal carico previsto/effettivo. Mostrare sempre il razionale e chiedere approvazione.

## 13. Calendario delle attività e visualizzazione delle presenze

Prevedere una vista calendario chiara, utilizzabile su smartphone, con:
- giorni in cui sono programmati allenamenti;
- giorni in cui l'utente ha effettivamente svolto palestra;
- sedute parziali o saltate, distinguibili visivamente;
- allenamenti di Ultimate;
- partite e tornei;
- riposi e test atletici.

Il calendario deve permettere di aprire un giorno e vedere cosa era previsto e cosa è stato svolto. Deve anche consentire di aggiungere un evento o segnare una sessione come completata senza passaggi inutili.

## 14. Grafici e andamento nel tempo

Creare una sezione progressi con grafici leggibili e utili, non solo decorativi. Prevedere:
- andamento dei carichi e delle ripetizioni per esercizio;
- andamento dell'e1RM stimato, chiaramente distinto da un massimale misurato;
- volume di allenamento nel tempo;
- frequenza: sedute programmate rispetto a quelle completate;
- andamento dei test atletici (ad esempio salto, sprint e altri test che l'utente inserirà);
- andamento di RPE/RIR e feedback soggettivi;
- riepiloghi settimanali e mensili.

Consentire, dove sensato, di filtrare per periodo, esercizio o categoria. Evitare di disegnare grafici quando i dati sono insufficienti: indicare chiaramente quando non ci sono ancora abbastanza misurazioni per mostrare un trend affidabile.

## 15. Qualità visiva e usabilità

La qualità dell'interfaccia è un requisito di prodotto, non un dettaglio finale.

L'app deve essere:
- visivamente curata, moderna e coerente;
- piacevole da usare e non simile a un foglio Excel;
- mobile-first, con particolare attenzione all'uso da iPhone durante una seduta;
- leggibile in palestra, con gerarchia visiva chiara e pulsanti comodi;
- rapida nelle operazioni frequenti;
- coerente tra calendario, schede, diario, esercizi e statistiche;
- accessibile per contrasto, dimensioni dei testi e controlli.

Usare una palette, tipografia, spaziatura, icone e componenti coerenti. Curare stati vuoti, caricamenti, errori, conferme, animazioni discrete e feedback delle azioni. Evitare sovraccarico visivo, decorazioni inutili e dashboard piene di numeri senza priorità.

Prima di considerare completata l'interfaccia, verificare le schermate su dimensioni mobile differenti e tablet/desktop, controllando overflow, sovrapposizioni, leggibilità e dimensioni touch. Non sacrificare la velocità di inserimento dei dati per effetti grafici.
