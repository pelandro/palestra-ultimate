# 06 — Fonti per il motore di creazione delle schede (dicembre 2026)

Questo documento accompagna la versione 0.20.0 (motore di creazione delle schede e questionario adattivo). Come il documento 05, ogni fonte è stata **cercata e controllata direttamente**: titolo, autori, anno, rivista e DOI letti su PubMed, oppure su Consensus quando indicato (in quel caso il collegamento è la pagina di Consensus, perché il DOI non era disponibile nella ricerca). È stato letto l'**abstract**, non il testo completo: i numeri sono quelli dell'abstract.

Le fonti dei documenti 01, 04 e 05 restano valide e non si ripetono qui (ACSM 2026, Currier 2023, Robinson 2024, Halperin 2022, Grgic 2017 sui recuperi, Seitz 2014, Ramirez-Campillo 2022, Schumann 2022, Bosquet 2007, Rønnestad 2011, Bell 2023, van Dyk 2019, Harøy 2019, Krustrup 2015, Harper 2019, Fajardo Pulido 2020, test di velocità e Yo-Yo).

Livelli di qualità usati sotto:
- **solida**: più meta-analisi concordi, oppure una meta-analisi ampia con risultato netto;
- **moderata**: una meta-analisi o revisione con risultato chiaro ma pochi studi, popolazioni ristrette o eterogeneità alta;
- **limitata**: pochi studi, risultato incerto o contraddittorio, oppure un solo studio;
- **ipotesi o scelta**: indicazione di esperti o scelta dell'app, dichiarata come tale.

**Che cosa non è stato trovato o verificato.** Un documento ufficiale della NSCA sulla periodizzazione negli sport di squadra non è stato recuperato né letto: al suo posto si usano le revisioni sugli sport di squadra qui sotto (Weldon 2022, Cuthbert 2021, Clemente 2025, Hartmann 2015). Le ricerche trovate non danno: un volume ottimale per livello di esperienza, un numero di serie per seduta oltre il quale lo stimolo si annulla, un modo validato di distribuire più obiettivi nella stessa scheda, una regola per scegliere il metodo di progressione per una persona. Dove il motore ne ha bisogno usa **scelte applicate**, dichiarate in `parametri.js`.

## 1. Volume, frequenza e conteggio delle serie

### 1.1 Dose-risposta con conteggio frazionario [ricerca, solida]
Pelland JC, Remmert JF, Robinson ZP, et al. *The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains.* Sports Med. 2026;56(2):481-505 (online 2025). DOI [10.1007/s40279-025-02344-w](https://doi.org/10.1007/s40279-025-02344-w).
- **Tipo:** meta-regressioni su 67 studi, 2058 partecipanti (79,1% uomini), età media 25 anni.
- **Risultati:** le serie indirette sono state contate come 1 («totale»), 0,5 («frazionario») o 0 («dirette»): il metodo **frazionario** ha avuto l'evidenza relativa più forte. Ipertrofia e forza aumentano con il volume, con **rendimenti decrescenti**, molto più marcati per la forza. La frequenza ha effetti compatibili con «trascurabili» sull'ipertrofia, mentre per la forza aumenta i guadagni, sempre con rendimenti decrescenti.
- **Limiti:** popolazione soprattutto maschile e giovane; non dà un volume «ottimale»; la classificazione diretta/indiretta dipende dall'esercizio misurato.
- **Indicazione per l'app:** nel motore una serie conta 1 per i muscoli che l'esercizio allena direttamente e **0,5** per quelli coinvolti indirettamente. Più volume non vale in proporzione: per la forza conviene distribuire su più sedute invece di accumulare serie nella stessa.

### 1.2 Dose-risposta del volume per l'ipertrofia [ricerca, moderata]
Schoenfeld BJ, Ogborn D, Krieger JW. *Dose-response relationship between weekly resistance training volume and increases in muscle mass: A systematic review and meta-analysis.* J Sports Sci. 2017;35(11):1073-1082. PMID 27433992. DOI [10.1080/02640414.2016.1210197](https://doi.org/10.1080/02640414.2016.1210197).
- **Risultati:** 15 studi, 34 gruppi. Ogni serie settimanale in più si associa a un aumento dell'effetto di 0,023 (circa +0,37% di crescita); con le categorie <5, 5–9 e 10+ serie per muscolo c'è una tendenza (P = 0,074) a favore dei volumi più alti.
- **Limiti:** pochi studi; la categoria 10+ è una tendenza, non un risultato significativo.
- **Indicazione:** coerente con ACSM 2026 (≥ 10 serie a settimana per l'ipertrofia, MB32): il motore usa **10 serie frazionarie a settimana per muscolo** come riferimento minimo quando l'obiettivo è la massa muscolare.

### 1.3 Frequenza e forza [ricerca, moderata]
Grgic J, Schoenfeld BJ, Davies TB, et al. *Effect of Resistance Training Frequency on Gains in Muscular Strength: A Systematic Review and Meta-Analysis.* Sports Med. 2018;48(5):1207-1220. PMID 29470825. DOI [10.1007/s40279-018-0872-x](https://doi.org/10.1007/s40279-018-0872-x).
- **Risultati:** 22 studi. Effetti da 0,74 (1 volta a settimana) a 1,08 (4 o più); **a parità di volume la frequenza non conta** (p = 0,421). La frequenza conta per gli esercizi multiarticolari e per la parte alta.
- **Limiti:** soprattutto persone non allenate.
- **Indicazione:** la frequenza serve soprattutto a **distribuire** il volume: due esposizioni a settimana per i movimenti principali (come ACSM 2026) sono il riferimento; non serve allenare ogni movimento in ogni seduta.

### 1.4 Frequenza e ipertrofia [ricerca, solida] — via Consensus
Schoenfeld BJ, Grgic J, Krieger J. *How many times per week should a muscle be trained to maximize muscle hypertrophy? A systematic review and meta-analysis of studies examining the effects of resistance training frequency.* J Sports Sci. 2018. [Pagina Consensus](https://consensus.app/papers/details/w:ef85e310-f864-4e67-812c-12938d579f4b/?utm_source=claude_desktop).
- **Risultati:** 25 studi: a parità di volume nessuna differenza tra frequenze; senza parità di volume un vantaggio modesto delle frequenze più alte. Gli autori concludono che, per un volume dato, la frequenza per muscolo si può scegliere per preferenza.
- **Indicazione:** per l'ipertrofia il motore guarda il **volume settimanale**, non la frequenza; la frequenza segue i giorni disponibili.

### 1.5 Frequenza in persone allenate e in stagione [ricerca, moderata]
Cuthbert M, Haff GG, Arent SM, et al. *Effects of Variations in Resistance Training Frequency on Strength Development in Well-Trained Populations and Implications for In-Season Athlete Training: A Systematic Review and Meta-analysis.* Sports Med. 2021;51(9):1967-1982. PMID 33886099. DOI [10.1007/s40279-021-01460-7](https://doi.org/10.1007/s40279-021-01460-7).
- **Risultati:** in 6–12 settimane, in persone ben allenate, **nessuna differenza chiara** di forza massima tra frequenze diverse; gli autori suggeriscono di distribuire il volume in sedute più brevi e più frequenti quando il calendario è congestionato.
- **Indicazione:** con poco tempo per seduta il motore può dividere il lavoro in più sedute brevi senza perdere lo stimolo di forza.

## 2. Stagione, mantenimento e sport di squadra

### 2.1 Pratiche dei preparatori negli sport professionistici [ricerca descrittiva, moderata]
Weldon A, Duncan MJ, Turner A, et al. *Practices of strength and conditioning coaches in professional sports: a systematic review.* Biol Sport. 2022;39(3):715-726. PMID 35959337. DOI [10.5114/biolsport.2022.107480](https://doi.org/10.5114/biolsport.2022.107480).
- **Risultati:** 8 indagini, 318 preparatori. La periodizzazione è usata dall'89%, con il **volume ridotto in stagione**; la pliometria si usa soprattutto per velocità (74%) e potenza degli arti inferiori (68%), spesso tutto l'anno (52%).
- **Limiti:** descrive ciò che i tecnici fanno, non ciò che funziona meglio.
- **Indicazione:** ridurre il volume in stagione mantenendo il resto è prassi comune [ipotesi di tecnici].

### 2.2 Mantenimento in stagione con poco volume [ricerca, limitata] — via Consensus
Byrkjedal PT, et al. *In-season autoregulation of one weekly strength training session maintains physical and external load match performance in professional male football players.* J Sports Sci. 2023. [Pagina Consensus](https://consensus.app/papers/details/w:075e066f-aa58-438b-b0f4-b9b5d8d297af/?utm_source=claude_desktop).
- **Risultati:** 16 calciatori professionisti, 10 settimane: con **circa una seduta a settimana di circa 6 serie** per gli estensori delle gambe sprint, salto e forza sono stati mantenuti.
- **Limiti:** un solo studio, piccolo, calcio maschile; trasferimento all'Ultimate non stabilito.
- **Indicazione:** in stagione il motore usa **circa 6 serie a settimana** per i gruppi principali delle gambe come riferimento di mantenimento, insieme a Rønnestad 2011 (MB36).

### 2.3 Volumi più bassi negli sport di squadra [ricerca, limitata] — via Consensus
Clemente FM, et al. *Impact of Lower-Volume Training on Physical Fitness Adaptations in Team Sports Players: A Systematic Review and Meta-analysis.* Sports Med Open. 2025. [Pagina Consensus](https://consensus.app/papers/details/w:ea150237-63ee-4ed0-b049-963484bc69aa/?utm_source=claude_desktop).
- **Risultati:** 17 studi: nell'allenamento con sovraccarichi una tendenza non significativa a favore dei volumi più alti (effetto −0,05), con certezza **molto bassa**; volumi più bassi possono dare guadagni simili quando l'allenamento è nuovo.
- **Indicazione:** non esiste una «dose minima» stabilita: il volume di mantenimento resta una scelta prudente, da verificare sui dati dell'atleta.

### 2.4 Modelli di periodizzazione a breve termine negli atleti [revisione narrativa, ipotesi]
Hartmann H, Wirth K, Keiner M, et al. *Short-term Periodization Models: Effects on Strength and Speed-strength Performance.* Sports Med. 2015;45(10):1373-1386. PMID 26133514. DOI [10.1007/s40279-015-0355-2](https://doi.org/10.1007/s40279-015-0355-2).
- **Risultati (revisione narrativa):** in persone poco o moderatamente allenate la periodizzazione ondulata giornaliera dà guadagni di forza uguali o maggiori della periodizzazione a blocchi; gli atleti hanno mantenuto o migliorato forza e potenza con entrambi i modelli. Gli autori indicano circa **72 ore** tra una seduta di ipertrofia e una di forza-potenza per lo stesso muscolo e sconsigliano, negli atleti evoluti, il lavoro con più di 15 ripetizioni come stimolo principale.
- **Limiti:** revisione narrativa, non sistematica: è un'indicazione di esperti.
- **Indicazione:** alternare sedute più pesanti e più voluminose nella settimana è un'opzione ragionevole; nel motore il lavoro ad alte ripetizioni resta per i complementari.

## 3. Periodizzazione e autoregolazione

### 3.1 Periodizzazione a parità di volume [ricerca, moderata]
Moesgaard L, Beck MM, Christiansen L, et al. *Effects of Periodization on Strength and Muscle Hypertrophy in Volume-Equated Resistance Training Programs: A Systematic Review and Meta-analysis.* Sports Med. 2022;52(7):1647-1666. DOI [10.1007/s40279-021-01636-1](https://doi.org/10.1007/s40279-021-01636-1).
- **Risultati:** la periodizzazione aumenta il massimale più del programma non periodizzato (ES 0,31); l'**ondulata** più della lineare (ES 0,31), ma **solo nelle persone allenate** (ES 0,61; nei non allenati 0,06). Nessuna differenza per l'ipertrofia.
- **Limiti:** differenze piccole; ACSM 2026 (MB32) non trova effetti consistenti della periodizzazione.
- **Indicazione:** per chi è all'inizio basta una progressione semplice (stesse ripetizioni, carico che sale con le conferme); per chi è allenato e vuole forza si può alternare una seduta pesante e una moderata per lo stesso movimento. Per la massa muscolare il metodo conta poco: conta il volume.

### 3.2 Autoregolazione e massimale [ricerca, moderata]
Huang Z, Sun J, Li D, et al. *Autoregulated resistance training for maximal strength enhancement: A systematic review and network meta-analysis.* J Exerc Sci Fit. 2025;23(4):360-369. DOI [10.1016/j.jesf.2025.07.006](https://doi.org/10.1016/j.jesf.2025.07.006).
- **Risultati:** APRE, allenamento basato sulla velocità e RPE più efficaci dei carichi a percentuale fissa per il massimale; APRE primo nelle classifiche.

Bao J, Liu X, Huang Y, et al. *Relative effectiveness of different resistance training modalities on lower-body strength and explosive power: a systematic review and network meta-analysis.* Front Physiol. 2026;17:1823323. DOI [10.3389/fphys.2026.1823323](https://doi.org/10.3389/fphys.2026.1823323).
- **Risultati:** per lo squat APRE, velocità e resistenze variabili migliori dei carichi fissi, mentre l'**RPE non differisce** dai carichi fissi (SMD 0,12); per il salto APRE e velocità migliori.

Zhang X, Feng S, Peng R, et al. *The Role of Velocity-Based Training (VBT) in Enhancing Athletic Performance in Trained Individuals: A Meta-Analysis of Controlled Trials.* Int J Environ Res Public Health. 2022;19(15):9252. DOI [10.3390/ijerph19159252](https://doi.org/10.3390/ijerph19159252).
- **Risultati:** 9 studi, 253 uomini allenati: miglioramenti di forza, salto e sprint con l'allenamento basato sulla velocità.
- **Limiti comuni:** reti con pochi confronti diretti; l'RPE risulta meno costante degli altri metodi.
- **Indicazione:** l'autoregolazione di base è quella con ripetizioni fatte e RPE registrati, con la regola delle 2 sedute coerenti; il motore la presenta come utile ma non come superiore in modo dimostrato. Dalla 0.75 con il video l'app **misura la velocità** del bilanciere: aggiunge un indizio al consiglio sulle serie rimaste (`docs/PROGRAMMAZIONE.md`, «Il consiglio dalla velocità»), non sostituisce ripetizioni e fatica.

## 4. Cambio di direzione, decelerazione, unilaterale

### 4.1 Sovraccarico eccentrico e cambio di direzione [ricerca, moderata]
Liu R, Liu J, Clarke CV, An R. *Effect of eccentric overload training on change of direction speed performance: A systematic review and meta-analysis.* J Sports Sci. 2020;38(22):2579-2587. PMID 32677542. DOI [10.1080/02640414.2020.1794247](https://doi.org/10.1080/02640414.2020.1794247).
- **Risultati:** 11 studi: tempo del cambio di direzione più breve di 1,35 deviazioni standard rispetto ai controlli.

Chen Y, et al. *The optimal training intervention for improving the change of direction performance of adolescent team-sport athletes: a systematic review and network meta-analysis.* PeerJ. 2025. [Pagina Consensus](https://consensus.app/papers/details/w:cf9c689c-d4bd-495d-9153-0d26f2857e41/?utm_source=claude_desktop).
- **Risultati:** 36 studi in adolescenti: il sovraccarico eccentrico è l'intervento più efficace per il cambio di direzione, in particolare con angoli oltre 90°.
- **Limiti:** adolescenti; eterogeneità.

### 4.2 Il cambio di direzione è specifico [ricerca, moderata] — via Consensus
Falch HN, Rædergård HG, van den Tillaar R. *Effect of Different Physical Training Forms on Change of Direction Ability: a Systematic Review and Meta-analysis.* Sports Med Open. 2019. [Pagina Consensus](https://consensus.app/papers/details/w:d5150774-94fa-4c2e-954b-3c202173bd5a/?utm_source=claude_desktop).
- **Risultati:** 74 studi: tutte le forme di allenamento migliorano il cambio di direzione, ma **nessuna è chiaramente la migliore**; il cambio di direzione è un'abilità specifica del compito richiesto dallo sport.

Marvin L, et al. *Training Interventions for Improved Deceleration Ability in Adult Team-Based Field Sports Athletes: A Systematic Review and Meta-Analysis of the Literature.* Int J Strength Cond. 2024. [Pagina Consensus](https://consensus.app/papers/details/w:8b373e33-68e9-4992-80ff-dff8228166e9/?utm_source=claude_desktop).
- **Risultati:** 12 studi, 381 atleti adulti: **nessun effetto chiaro** dell'allenamento sulle misure specifiche di decelerazione (SMD −0,04), con metodi eterogenei e alto rischio di bias.
- **Indicazione comune:** in palestra si costruiscono le capacità (forza eccentrica, forza su una gamba, atterraggi) ma la frenata e il cambio di direzione si allenano anche in campo (MB3). Il motore inserisce lavoro eccentrico e di frenata quando la priorità è il cambio di direzione, senza promettere un miglioramento della frenata in gara.

### 4.3 Unilaterale e bilaterale [ricerca, moderata]
Zhang Z, Qu W, Peng W, et al. *Effect of unilateral and bilateral plyometric training on jumping, sprinting, and change of direction abilities: a meta-analysis.* BMC Sports Sci Med Rehabil. 2025;17(1):97. PMID 40281589. DOI [10.1186/s13102-025-01113-6](https://doi.org/10.1186/s13102-025-01113-6).
- **Risultati:** 11 studi: la pliometria su una gamba migliora di più il salto su una gamba, lo sprint e il cambio di direzione; quella su due gambe il salto a due gambe (effetti piccoli). Meno di 900 contatti in tutto hanno migliorato il salto verticale.

Tao M, Nassis GP, Song Y, et al. *Impact of training volume settings between unilateral training and bilateral training on athletic performance: A systematic review and meta-analysis.* J Exerc Sci Fit. 2025;23(4):291-298. PMID 40689312. DOI [10.1016/j.jesf.2025.06.003](https://doi.org/10.1016/j.jesf.2025.06.003).
- **Risultati:** 9 studi, 225 atleti: nessuna differenza significativa tra unilaterale e bilaterale, sia a parità di volume sia con il doppio di volume per l'unilaterale (certezza bassa-moderata).
- **Indicazione:** unilaterale e bilaterale sono **complementari** con benefici specifici per il compito; il motore mette entrambi nella settimana, e conta le serie unilaterali per lato (come già fa l'app).

## 5. Differenze individuali

### 5.1 Uomini e donne [ricerca, moderata]
Roberts BM, Nuckols G, Krieger JW. *Sex Differences in Resistance Training: A Systematic Review and Meta-Analysis.* J Strength Cond Res. 2020;34(5):1448-1460. PMID 32218059. DOI [10.1519/JSC.0000000000003521](https://doi.org/10.1519/JSC.0000000000003521).
- **Risultati:** con lo stesso programma, ipertrofia e forza della parte bassa **simili** tra uomini e donne; forza relativa della parte alta più aumentata nelle donne (effetto moderato), forse per motivi neurali o per la breve durata degli studi.
- **Indicazione:** il sesso non cambia la prescrizione: **il questionario non lo chiede**, perché non influenzerebbe nessuna decisione del motore.

## 6. Carico, monitoraggio e variabilità cardiaca

### 6.1 Consenso del CIO su carico e infortuni [consenso di esperti]
Soligard T, Schwellnus M, Alonso JM, et al. *How much is too much? (Part 1) International Olympic Committee consensus statement on load in sport and risk of injury.* Br J Sports Med. 2016;50(17):1030-1041. DOI [10.1136/bjsports-2016-096581](https://doi.org/10.1136/bjsports-2016-096581).
- **Contenuto:** la cattiva gestione del carico (cambi rapidi del carico di allenamento e gara, calendario congestionato, carico psicologico, viaggi) è indicata come un importante fattore di rischio; il documento dà indicazioni per prescrivere e monitorare il carico.
- **Limiti:** consenso di esperti per atleti d'élite; il rapporto acuto/cronico resta contestato (MB28).
- **Indicazione:** il motore evita aumenti bruschi del volume rispetto alla scheda precedente e considera campo e partite; l'app lo dice come confronto con le settimane dell'atleta, mai come rischio calcolato.

### 6.2 Allenamento guidato dalla variabilità cardiaca [ricerca, limitata]
Manresa-Rocamora A, Sarabia JM, Javaloyes A, Flatt AA, et al. *Heart Rate Variability-Guided Training for Enhancing Cardiac-Vagal Modulation, Aerobic Fitness, and Endurance Performance: A Methodological Systematic Review with Meta-Analysis.* Int J Environ Res Public Health. 2021;18(19):10299. PMID 34639599. DOI [10.3390/ijerph181910299](https://doi.org/10.3390/ijerph181910299).
- **Risultati:** l'allenamento guidato dalla HRV migliora gli indici vagali, ma i vantaggi su capacità aerobica e prestazione sono **piccoli e non significativi**; restano da studiare scelta dell'indice, posizione di misura e metodo per la media di riferimento (fissa o mobile).
- **Limiti:** sport di resistenza; nessuno studio sull'allenamento con i pesi.
- **Indicazione:** nessuna decisione del motore si basa su un valore di HRV; i dati dell'orologio restano contesto, confrontati con la media personale su più giorni (come già fa l'app).

## 7. Dalle evidenze all'algoritmo (sintesi)

| Decisione del motore | Base | Tipo |
|---|---|---|
| Serie indirette contate 0,5 | Pelland 2026 (§1.1) | documento |
| ≥ 10 serie frazionarie per muscolo con obiettivo massa | ACSM 2026 (MB32), Schoenfeld 2017 (§1.2) | documento |
| Movimenti principali di forza in ≥ 2 sedute, 2–3 serie | ACSM 2026 (MB32), Grgic 2018 (§1.3) | documento |
| In stagione circa 6 serie a settimana per i gruppi principali delle gambe | Byrkjedal 2023 (§2.2), Rønnestad 2011 (MB36) | documento (indiretta) |
| Progressione semplice per chi inizia, ondulata per chi è allenato e vuole forza | Moesgaard 2022 (§3.1) | documento |
| Ipertrofia vicino al cedimento solo per esercizi poco affaticanti; forza lontana dal cedimento | Robinson 2024 (MB33) | documento + scelta |
| Unilaterale e bilaterale entrambi presenti | Zhang 2025, Tao 2025 (§4.3) | documento |
| Lavoro eccentrico quando la priorità è il cambio di direzione | Liu 2020, Chen 2025 (§4.1) | documento (indiretta) |
| Il sesso non entra nel questionario | Roberts 2020 (§5.1) | documento |
| Nessuna decisione da un valore di HRV | Manresa-Rocamora 2021 (§6.2) | documento |
| Volume massimo per muscolo, serie per esercizio, numero di posti per seduta, distribuzione di più obiettivi | — | scelta applicata |
