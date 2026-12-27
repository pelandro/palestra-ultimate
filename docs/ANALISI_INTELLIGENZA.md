# L'intelligenza dell'app: analisi e piano

> Dicembre 2026, versione 0.61.0. **Solo analisi e proposte: il codice non è stato modificato.** Il piano (sezione 9) parte solo dopo l'approvazione.

## In breve

1. **La base è buona.** L'app sa già ripartire dopo una pausa, cercare la causa di uno stallo, preparare una settimana diversa e spiegare perché una scheda è fatta così.
2. **Il difetto più grave è nel giudizio sull'andamento.** Nelle prove su atleti inventati, a chi migliorava davvero l'app segnalava uno «stallo» in 82 casi su 100. Ho provato una regola nuova: scende a 3 su 100.
3. **La stessa storia può dare due consigli opposti.** La schermata Progressione dice «è stanchezza generale», la seduta dice «aggiungi una serie».
4. **Alcune situazioni normali bloccano tutto.** Con carichi diversi tra le serie, o tra destra e sinistra, l'app non propone mai di salire.
5. **L'app non impara.** Non guarda che cosa è successo dopo una modifica, e le proposte rifiutate non diventano preferenze.
6. **Non si può dire «voglio far crescere i quadricipiti».** Se lo scrivi negli obiettivi, la scheda resta uguale.
7. **Il calendario guarda troppo vicino.** Con un torneo tra 5 giorni dà un consiglio generale («evita di aggiungere volume»), ma non dice come sistemare i giorni. Se salti una seduta, non dice che cosa resta scoperto.

Propongo **sei fasi**, dalla più utile e sicura. Quattro regole del progetto andrebbero ritoccate: sono nella sezione 9, da decidere insieme.

## Come ho lavorato

- **Codice:** ho letto i moduli che calcolano, decidono e pianificano, e le schermate che li usano. Ho visto solo in parte la richiesta a Claude, il catalogo e i moduli di servizio (eventi, superset, tenute, backup).
- **Prove:** ho costruito atleti inventati di cui conosco la verità (cresce, è fermo, cala) e li ho fatti allenare seguendo i consigli dell'app. Ogni numero viene da 200–400 atleti per caso.
- **Limite delle prove:** sono simulazioni. Ho ipotizzato una variazione di giornata del 2,5% e un errore nello sforzo percepito di circa mezzo punto. Con variazioni più piccole (1%) i falsi stalli di oggi scendono dall'82% al 9%. I tuoi dati veri stanno sul telefono e non li ho visti.
- **Ricerca:** ho usato prima la banca dati del progetto, poi ho cercato ciò che mancava. Nella sezione 7 è scritto che cosa ho letto per intero e che cosa solo nel riassunto.

---

## 1. Che cosa c'è già e come funziona

| Funzione | Come decide oggi |
|---|---|
| **Progressione** | Sale dopo 2 sedute in cima alla fascia con sforzo giusto. Scende dopo 2 sedute troppo dure. Altrimenti mantiene |
| **Taratura** | Dopo una seduta molto più facile del previsto propone fino al 10% in più |
| **Rientro da una pausa** | Dopo 21 giorni riparte circa il 10% sotto, dopo 8 settimane il 15% |
| **Stallo** | Dopo 4 sedute ferme cerca una causa per volta: continuità, sforzo, fatica, poi serie, fascia, variante |
| **Massimale** | Tiene separati quello misurato, quello stimato e l'ultimo carico usato |
| **Creazione guidata** | Confronta 17 modi di dividere la settimana e sceglie gli esercizi con criteri in ordine |
| **Controllo di qualità** | Un solo controllo per schede manuali, guidate e proposte da Claude |
| **Ho poco tempo** | Propone superset e poi meno serie complementari, senza toccare gli esercizi principali |
| **Settimana diversa** | Un foglio sopra la scheda per viaggi, tornei o pochi giorni |
| **Sostituzione** | Alternative secondo il motivo, con che cosa resta e che cosa cambia |
| **Nuovo blocco** | Tiene ciò che progredisce e cambia pochi esercizi |
| **Carico complessivo** | Sforzo per minuti, confrontato con le tue settimane abituali |

**Da conservare:** le proposte si applicano solo con un tocco, lo storico non si tocca, ogni soglia ha una provenienza e l'origine dei dati è dichiarata.

## 2. Limiti, errori e debolezze

Segno: 🔴 dà consigli sbagliati · 🟠 perde occasioni utili · 🟡 da ordinare.

### Giudizio sull'andamento

- 🔴 **Falsi stalli.** Quattro sedute sono troppo poche per chi si allena 2 volte a settimana: sono due settimane, e un miglioramento dello 0,6% a settimana in quel tempo vale meno di mezza ripetizione.
- 🔴 **Il calo si legge al contrario.** Con lo stesso carico e ripetizioni 8, 7, 6, 6 l'app dice «stimolo esaurito, aggiungi una serie». È un peggioramento e serve capire perché, non aggiungere lavoro.
- 🟠 **I carichi che oscillano ingannano.** 100, 102,5, 100, 102,5 per otto settimane: l'app risponde ogni volta «hai appena cambiato carico». Lo stesso succede con un carico che scende ogni due settimane.
- 🔴 **La tendenza dei grafici vede cose che non ci sono.** Un atleta fermo risulta «in miglioramento» o «in calo» quasi una volta su due.

### Casi normali non gestiti

- 🔴 **Carichi diversi tra le serie.** Basta una piramide (80, 90, 100) o l'ultima serie alleggerita e la progressione si ferma per sempre.
- 🔴 **Destra e sinistra con pesi diversi.** Stesso blocco: 20 kg a destra e 18 a sinistra, e l'app non propone più nulla.
- 🟠 **Esercizio sostituito o mai finito 5 volte su 5.** L'app risponde «nessuna seduta svolta» invece di chiedere se ha ancora senso tenerlo.

### Coerenza tra le schermate

- 🔴 **Consigli opposti.** Con squat, panca e stacco fermi insieme: Progressione dice «stanchezza generale, non cambiare esercizi», la seduta dice «aggiungi una serie» a tutti e tre. La seduta non riceve le informazioni sugli altri esercizi né sulle modifiche già fatte.
- 🟠 **Andamento della scheda e nuovo blocco** decidono senza sapere in che fase sei né quali pesi hai a disposizione.
- 🟡 **Due modi di contare il volume** e due definizioni diverse di «fermo».

### Obiettivi, calendario, memoria

- 🟠 **Obiettivi grossolani.** Mancano i muscoli da far crescere o da mantenere, il mantenimento come obiettivo, la resistenza muscolare e la composizione corporea. Gli obiettivi in contrasto non vengono segnalati.
- 🟠 **In stagione tutto va in mantenimento**, anche la massa se è l'obiettivo principale.
- 🟠 **La proposta concreta arriva a 3 giorni dalla gara.** Prima c'è solo un'indicazione generale e il blocco degli aumenti, dalle due settimane in poi. Spostare una seduta propone il giorno dopo senza controllare partite, campo o gambe già fatte.
- 🟠 **Durante la seduta** una serie molto più dura del previsto non cambia le successive. La correzione arriva la volta dopo.
- 🟠 **Nessun controllo sui valori strani.** Se scrivi 1000 kg invece di 100, 1000 diventa il record, il massimale stimato diventa 1300 e il carico della seduta dopo è 1000.

## 3. Dati che hai già e che l'app non usa

| Dato già registrato | A che cosa può servire |
|---|---|
| Ora di ogni serie fatta | Recuperi veri e durata stimata sui tuoi tempi, non su valori fissi |
| Durata reale delle sedute | Correggere la durata prevista della scheda |
| Motivo della seduta saltata | «Impegni» e «Stanchezza» chiedono risposte diverse |
| Esercizi saltati e sostituiti | Capire che cosa non ti piace o non riesci a fare |
| Registro delle modifiche alla scheda | Guardare che cosa è successo dopo ogni modifica |
| Proposte chiuse | Non riproporre ciò che rifiuti sempre |
| Risultati per esercizio delle schede passate | Scegliere gli esercizi della prossima scheda |
| Test atletici con la loro variabilità | Collegare il blocco agli obiettivi di velocità e salto |
| Priorità di un torneo | Preparare le settimane prima, non solo gli ultimi giorni |

Non serve inserire nulla in più. Garmin e diario del recupero restano contesto, come oggi.

## 4. Calcoli e stime da correggere

### Massimale stimato

L'app usa una sola formula (Epley) per tutto. I dati di circa 7.000 persone dicono che non basta [1]:

| Situazione | Ripetizioni medie negli studi | Errore della formula |
|---|---|---|
| Panca, 80% del massimale | 8,8 | +3,5% |
| Tutti gli esercizi, 90% | circa 5 | +5% |
| Leg press, 90% | circa 9 | **+17%** |
| Leg press, 80% | 13,1 | +15% (oltre 10 ripetizioni l'app già non stima) |

- **Tra persone la differenza è grande:** all'80% la variazione tipica è di 2,5 ripetizioni, circa il 7% sul massimale.
- **Anche lo sforzo percepito sbaglia:** in media si sottovaluta di circa una ripetizione [2], cioè quasi il 3%. Più lontano dal cedimento si sbaglia di più.
- **Conseguenza:** il numero assoluto è incerto, il confronto con te stesso è più utile. L'app deve mostrare un intervallo e decidere guardando la tendenza.

**Proposta:** mostrare «circa 107 kg (tra 99 e 114)», mai un numero secco; nessun massimale stimato dalla leg press finché non c'è una tua prova; niente formule diverse per ogni esercizio, perché oggi non ci sono dati per sceglierle. Esiste una formula nuova ricavata da 303.000 serie di un'app [3], ma non è stata confrontata con massimali veri e l'autore lavora per quell'app: la tengo d'occhio, non la uso.

### Record

Tre cose oggi mescolate, da separare: **record reale** (peso sollevato), **record stimato** (con il suo margine), **prestazione isolata** (un picco non ancora ripetuto).

### Andamento: la regola nuova, già provata

Invece di contare le sedute, si guarda la **pendenza delle ultime 8 settimane** con il suo margine di errore. «Fermo» si dice solo quando anche la previsione più ottimista è sotto lo 0,3% a settimana, per due sedute di seguito e con almeno 5 settimane di dati.

**«Sei fermo» segnalato entro 20 settimane** (variazione di giornata 2,5%):

| Atleta inventato | 2 volte a settimana: oggi → nuova | 1 volta a settimana: oggi → nuova |
|---|---|---|
| Cresce dello 0,6% a settimana | 82% → **3%** | 28% → **2%** |
| Cresce dell'1% a settimana | 66% → **0%** | 12% → **1%** |
| Cresce piano (0,3%) | 92% → 40% | 50% → 14% |
| Davvero fermo | 95% → 95% | 71% → 56% |
| In calo dell'1% a settimana | 97% → 100% | 61% → **100%** |

- **Prezzo da pagare:** chi è davvero fermo lo scopre più tardi (settimana 10 invece di 5 con due sedute). Con una sola seduta a settimana i dati spesso non bastano: l'app deve dire «non si capisce ancora».
- **Prima idea scartata:** una versione più semplice riconosceva subito gli atleti fermi, ma dava ancora più falsi allarmi di oggi.
- **Anche la tendenza dei grafici migliora:** per un atleta fermo gli errori scendono dal 47% al 12% (2 sedute a settimana). Una crescita vera si riconosce quasi quanto oggi con 2 sedute (70% contro 73%) e meno con una (50% contro 62%), perché nei casi dubbi dice «incerto».

### Altri calcoli

| Calcolo | Oggi | Proposta |
|---|---|---|
| **Volume in kg** | Due manubri da 30 valgono metà di un bilanciere da 60. In 8 esercizi non è chiaro se scrivere uno o due manubri | Unità dichiarata per ogni esercizio, totale calcolato. I dati vecchi non si toccano |
| **Volume in serie** | Due conteggi diversi | Uno solo, quello con le serie indirette a metà, già usato per creare le schede |
| **Durata** | Tempi uguali per tutti | Corretta sulla tua mediana, dopo almeno 5 sedute |
| **Forza relativa al peso** | Solo nei test | Anche nell'andamento, con il peso di quel periodo |
| **Resoconto della scheda** | Prima seduta contro ultima | Prime tre contro ultime tre |
| **Confronto tra lati** | Assente nella progressione | Ogni lato ha la sua storia; sale quando è pronto il più debole |

## 5. Capacità nuove utili

1. **Muscoli da far crescere e da mantenere**, con il conto di che cosa si toglie altrove.
2. **Obiettivi in contrasto spiegati:** «Più volume di gambe e sprint freschi al giovedì: le serie in più vanno il lunedì».
3. **Correzione dopo la prima serie**, solo per le serie rimaste e con un tocco. Il vantaggio è discreto, non enorme: nelle prove le serie fuori dallo sforzo previsto scendono dal 45% al 39%.
4. **Conseguenze di una seduta saltata:** che cosa resta scoperto e se vale la pena fare qualcosa. Spesso la risposta giusta è «niente».
5. **Tre settimane davanti:** torneo, partite, campo e palestra visti insieme.
6. **Memoria delle modifiche:** dopo 4–6 settimane l'app dice com'è andata, senza attribuire la causa.
7. **Preferenze imparate** da ciò che accetti, rifiuti, salti e sostituisci, sempre visibili e cancellabili.
8. **«Migliora questa scheda»:** tiene la struttura e propone al massimo tre cambi.
9. **«Che cosa vuoi cambiare?»:** richieste pronte e testo libero con parole riconosciute. Se è ambiguo fa una domanda; se è troppo complesso prepara la richiesta per Claude.

## 6. Architettura proposta

Il motore resta in `public/js/core/` e serve sia l'app web sia quella nativa. Cambia l'ordine.

```
dati registrati → normalizzazione → misure con margine → stato dell'esercizio
                                                               ↓
 profilo e obiettivi → priorità ───────────────→ DECISIONE UNICA ← calendario
                                                               ↓
                             proposta (cosa, perché, dati, affidabilità) → memoria
```

| Modulo | Compito |
|---|---|
| `normalizza.js` (nuovo) | Unità, lati, serie pesanti e leggere, valori sospetti |
| `andamento.js` (nuovo) | Pendenza e margine. Una sola definizione di «sale», «fermo», «cala», «non si capisce» |
| `contestoDecisione.js` (nuovo) | Prepara gli stessi dati per tutte le schermate: niente più consigli opposti |
| `progressione.js`, `stallo.js` | Restano, ma leggono l'andamento comune |
| `priorita.js` (nuovo) | Da obiettivi a serie per muscolo e qualità, con i contrasti |
| `orizzonte.js` (nuovo) | Le prossime tre settimane e le conseguenze di un cambio |
| `memoria.js` (nuovo) | Esiti delle modifiche, scelte dell'utente, risposta agli esercizi |
| `richieste.js` (nuovo) | Dalle parole a una delle azioni che esistono già |

**Quale tecnica dove:**

- **Regole fisse** per sicurezza, tempo, calendario e composizione della scheda: devono essere prevedibili e spiegabili.
- **Statistica semplice** (medie robuste, pendenza con margine) per andamento, durata e risposta personale. Funziona sul telefono, senza rete.
- **Claude** solo per ragionamenti complessi, con il flusso manuale di oggi.
- **Nessun modello addestrato nell'app:** una persona sola produce troppo pochi dati e non si potrebbe spiegare la decisione.

## 7. Regole decisionali e fondamento scientifico

Solidità: ●●● solida · ●●○ moderata · ●○○ limitata · ◆ scelta del progetto.

| Regola | Prova | Solidità |
|---|---|---|
| Il massimale stimato ha sempre un margine | Meta-regressione su 269 studi [1] | ●●● |
| Lo sforzo percepito vale di più vicino al cedimento e con poche ripetizioni | Meta-analisi di 12 studi [2]; panca, errore medio 0,65 ripetizioni [4] | ●●○ |
| Un cambio piccolo può essere rumore | Il massimale misurato due volte varia in genere del 4,2% [5] | ●●● |
| Salire di ripetizioni o di carico va bene allo stesso modo | Due studi randomizzati [6, 7] | ●●○ |
| Regolare il carico sullo sforzo è valido quanto le percentuali | Meta-analisi: nessuna differenza significativa sulla forza [8] | ●●○ |
| Correggere le serie dopo la prima | Coerente con [8], ma la dose della correzione non è studiata | ◆ |
| La risposta è personale e in parte si ripete | Stesse persone, due periodi da 10 settimane: correlazione circa 0,7 [9] | ●●○ |
| Non giudicare un esercizio da un solo periodo e una sola misura | Conclusione degli autori di [9] | ●●○ |
| Più serie, più massa, con guadagni via via minori | 67 studi: resa migliore a 5–10 serie a settimana, intermedia a 11–18 [10] | ●●● |
| Gli altri muscoli si mantengono con poco, se il carico resta alto | Revisione [11] | ●●○ |
| Settimana leggera solo se serve | Uno stop totale ha ridotto i guadagni di forza [12]; ridurre le serie no, nei principianti [13] | ●○○ |
| Chi gareggia nella forza alleggerisce ogni 5–6 settimane | Questionario a 246 atleti: descrive un'abitudine, non prova che serva [14] | ◆ |
| Finestra di 8 settimane, soglia 0,3%, due conferme | Scelte tarate sulle mie simulazioni | ◆ |

**Che cosa la ricerca non dice:** non esiste una definizione condivisa di stallo, né una soglia di fatica valida per tutti, né un modo provato di prevedere quale esercizio funzionerà per te. L'app lo dirà e non userà punteggi di prontezza o di rischio.

**Non mi servono ricerche fatte da te.** Se più avanti ne servirà una, ti scriverò la domanda esatta.

## 8. Prima e dopo

La colonna «Oggi» è la risposta reale dell'app. «Dopo» è ciò che voglio ottenere, non ancora costruito.

| Situazione | Oggi | Dopo |
|---|---|---|
| **Squat 80/90/100 kg, tutte in cima alla fascia, sforzo in calo** | «Le serie hanno carichi diversi. Mantieni i pesi» | «Porta la serie più pesante a 102,5. Le altre restano» |
| **Bulgaro: destra 20, sinistra 18** | Nessuna proposta, mai | «La sinistra è pronta per 20. La destra aspetta» |
| **Ripetizioni 8, 7, 6, 6 allo stesso peso** | «Aggiungi una serie» | «Stai calando da 3 settimane. Nello stesso periodo hai fatto più campo. Prova una serie in meno e ricontrolliamo tra 2 settimane» |
| **Tre esercizi fermi insieme** | Due schermate, due consigli opposti | Un solo consiglio, uguale ovunque |
| **«Voglio far crescere i quadricipiti»** | Scheda identica: 9 serie | Circa 12–13 serie di quadricipiti, meno serie dove basta mantenere, stesso tempo, con l'elenco dei cambi |
| **Lunedì, torneo sabato** | Indicazione generale: «Mantieni forza e potenza, evita di aggiungere volume». Nessuna proposta sui giorni | «Fai le gambe oggi. Giovedì seduta breve. Venerdì riposo» |
| **Saltata la seduta con panca e ischiocrurali** | Nessun messaggio | «Questa settimana restano scoperti petto e ischiocrurali. Vuoi mettere la panca venerdì al posto delle alzate laterali?» oppure «Va bene così» |
| **Scrivi 1000 kg** | Diventa record | «Di solito usi 100. Confermi 1000?» |
| **Rifiuti tre volte lo stesso cambio** | Torna dopo 14 giorni | Non torna. In Profilo leggi «Non proporre: hip thrust» e puoi toglierlo |
| **Quattro settimane dopo una serie in più** | Nulla | «Dopo la modifica la panca è salita di circa il 2%. Prima era ferma. Non è detto che sia merito della serie in più» |

## 9. Piano per priorità

Ogni fase è una versione completa e utilizzabile, con le stesse novità nell'app nativa. Si può fermare dopo ognuna.

| Fase | Che cosa cambia | Perché in quest'ordine |
|---|---|---|
| **1. Calcoli e giudizi giusti** | Andamento nuovo, calo distinto dallo stallo, carichi misti, destra e sinistra, stessa decisione ovunque, margine sul massimale, valori strani, manubri, un solo volume, soglie tutte in un posto | Tutto il resto si appoggia qui |
| **2. Durante la seduta** | Correzione dopo la prima serie, durata sui tuoi tempi, domanda sugli esercizi sempre saltati | Si vede a ogni allenamento |
| **3. Obiettivi veri** | Muscoli da far crescere o mantenere, contrasti spiegati, massa in stagione se la vuoi, «Migliora questa scheda» | Cambia le schede: servono i calcoli giusti |
| **4. Calendario** | Tre settimane davanti, conseguenze di una seduta saltata o spostata, ricalcolo quando aggiungi un torneo | Usa priorità e volume delle fasi 1 e 3 |
| **5. Memoria** | Esiti delle modifiche, preferenze imparate, confronto tra schede, risposta agli esercizi nella creazione | Serve tempo per raccogliere dati: prima si parte, meglio è |
| **6. Richieste a parole** | «Che cosa vuoi cambiare?» e ultima pulizia delle schermate | Collega ciò che le altre fasi hanno costruito |

**Interfaccia:** nessuna schermata nuova piena di numeri. In Oggi resta una proposta per volta. «Perché» si apre con un tocco e mostra dati usati, affidabilità e parti della scheda che cambiano. Ogni modifica si annulla.

**Dati:** i campi nuovi sono facoltativi. Schede, sedute e backup vecchi restano validi e non si riscrivono.

### Quattro regole da ritoccare

Oggi il progetto le vieta o le limita. Senza un tuo sì resto alle regole attuali.

1. **Correzione in seduta.** Oggi un aumento chiede due sedute coerenti. Propongo un'eccezione: dopo la prima serie si può correggere di un passo, solo per oggi e solo con un tocco.
2. **Seduta saltata.** Oggi non si recupera mai nulla. Propongo di poter spostare uno o due esercizi importanti **al posto** di altri meno importanti, mai in aggiunta.
3. **Massa in stagione.** Oggi in stagione tutto va in mantenimento. Propongo che i muscoli scelti da te possano ancora crescere, se tempo e partite lo permettono.
4. **Proposte rifiutate.** Oggi tornano dopo 14 giorni. Propongo che dopo tre rifiuti diventino una preferenza visibile e cancellabile. Gli avvisi di sicurezza non si spengono così.

### Che cosa non propongo

- Punteggi di prontezza, di rischio o di «qualità» dell'atleta.
- Settimane di scarico automatiche o esercizi cambiati solo perché è passato del tempo.
- Decisioni prese da Garmin o dal diario del recupero.
- Una chiamata diretta a Claude dall'app: servirebbero un server e costi a consumo.

## 10. Prove e verifiche

**Simulazioni con la verità nota.** Entrano nei test del progetto e bloccano una versione che peggiora. Obiettivi della fase 1, con 2 sedute a settimana e variazione del 2,5%:

- falsi «sei fermo» in chi cresce dello 0,6% a settimana: al massimo 5% (oggi 82%);
- atleti davvero fermi riconosciuti entro 20 settimane: almeno 90%;
- cali riconosciuti: almeno 95%, mai con «aggiungi una serie» come prima risposta;
- stessa decisione in Oggi, Progressione, seduta e nuovo blocco: 100%.

**I quattordici scenari richiesti:**

| Scenario | Che cosa deve succedere |
|---|---|
| Principiante con pochi dati | Dice che i dati non bastano e resta semplice |
| Esperto con storico ampio | Veloce e prudente, usa ciò che ha funzionato |
| Forza più massa | Priorità chiare, nessun doppio lavoro |
| Ultimate con tornei | Le gambe pesanti stanno lontane dalle gare |
| Settimana con sedute saltate | Nessun accumulo di arretrati |
| Disponibilità ridotta | Resta l'essenziale, il tempo è rispettato |
| Progressione costante | Non disturba |
| Stallo | Una causa e una proposta |
| Peggioramento ripetuto | Distinto dallo stallo |
| Ritorno dopo una pausa | Riparte più leggero e risale in fretta |
| Cambio di obiettivo a metà ciclo | Cambia solo il necessario |
| Sostituzione di esercizi | La storia dei due esercizi non si mescola |
| Dati incompleti o strani | Nessun valore inventato, conferma se è assurdo |
| Modifiche manuali | Rispettate, mai riscritte |

**Ogni modifica locale resta locale:** un test cambia una cosa sola e controlla che il resto della programmazione sia identico.

**A ogni versione:** test completi, prova nel browser, prova di aggiornamento con dati vecchi e prove dell'app nativa. Su un iPhone vero posso farti solo un elenco di controlli: la prova spetta a te.

---

## Fonti

Le fonti [1], [2], [4], [6], [7], [9], [10], [12], [13], [14] sono state controllate su PubMed, [3] e [8] trovate con Consensus. Le altre erano già nella banca dati del progetto.

| N. | Fonte | Che cosa ho letto |
|---|---|---|
| 1 | Nuzzo et al., *Maximal Number of Repetitions at Percentages of the One Repetition Maximum*, Sports Medicine. [DOI](https://doi.org/10.1007/s40279-023-01937-7) | Testo completo (le tabelle sono immagini: ho usato i valori riportati nel testo) |
| 2 | Halperin et al. 2022, *Accuracy in Predicting Repetitions to Task Failure in Resistance Exercise*, Sports Medicine. [DOI](https://doi.org/10.1007/s40279-021-01559-x) | Riassunto |
| 3 | Marzagao 2026, *A Weight-Dependent 1RM Prediction Equation*, preprint non revisionato. [arXiv](https://arxiv.org/abs/2603.17495) | Riassunto e limiti dichiarati |
| 4 | Refalo et al. 2024, *Accuracy of Intraset Repetitions-in-Reserve Predictions During the Bench Press*, J Strength Cond Res. [DOI](https://doi.org/10.1519/JSC.0000000000004653) | Riassunto |
| 5 | Grgic et al. 2020, *Test–Retest Reliability of the One-Repetition Maximum*. [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC7367986/) | Riassunto |
| 6 | Plotkin et al. 2022, *Progressive overload without progressing load?*, PeerJ. [DOI](https://doi.org/10.7717/peerj.14142) | Riassunto |
| 7 | Chaves et al. 2024, *Effects of Resistance Training Overload Progression Protocols*, Int J Sports Med. [DOI](https://doi.org/10.1055/a-2256-5857) | Riassunto |
| 8 | Hickmott et al. 2022, *The Effect of Load and Volume Autoregulation*, Sports Medicine – Open. [DOI](https://doi.org/10.1186/s40798-021-00404-9) | Riassunto e parte della discussione |
| 9 | Räntilä et al. 2025, *Repeated Resistance Training Reveals the Reproducibility of Muscle Strength and Size Responses*, Eur J Sport Sci. [DOI](https://doi.org/10.1002/ejsc.70095) | Testo completo. Persone non allenate: 20 nel gruppo di allenamento |
| 10 | Pelland et al. 2026, *The Resistance Training Dose Response*, Sports Medicine. [DOI](https://doi.org/10.1007/s40279-025-02344-w) | Riassunto; fasce di serie dalla banca dati del progetto |
| 11 | Spiering et al. 2021, *Maintaining Physical Performance*. [PubMed](https://pubmed.ncbi.nlm.nih.gov/33629972/) | Riassunto |
| 12 | Coleman et al. 2024, *Gaining more from doing less?*, PeerJ. [DOI](https://doi.org/10.7717/peerj.16777) | Riassunto |
| 13 | Pancar et al. 2026, *Effects of deload periods in resistance training*, Scientific Reports. [DOI](https://doi.org/10.1038/s41598-026-40612-5) | Riassunto |
| 14 | Rogerson et al. 2024, *Deloading Practices in Strength and Physique Sports*, Sports Medicine – Open. [DOI](https://doi.org/10.1186/s40798-024-00691-y) | Risultati completi |
