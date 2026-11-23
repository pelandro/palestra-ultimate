// Base metodologica: sintesi, punto per punto, di docs/kit/01_base_scientifica_metodologica.md, che a sua
// volta organizza i risultati delle due ricerche fornite dall'utente (Consensus e Perplexity).
//
// Regole di questo file:
//  - ogni punto riporta SOLO ciò che il documento dice, con la sua provenienza e il livello di evidenza;
//  - NON è una verifica indipendente degli studi: il documento stesso lo dichiara;
//  - i frammenti in `riscontri` devono comparire nel documento (lo verifica un test): se il documento
//    cambia, questo file va aggiornato.
//
// Livelli di evidenza (come nel documento, §1):
//  coach       indicazione metodologica di coach/siti specializzati di Ultimate (ricerca Perplexity):
//              non equivale a una conclusione dimostrata da trial.
//  ricerca     sintesi della ricerca Consensus: il documento non specifica il tipo di evidenza di ogni singolo punto.
//  indiretta   evidenza derivata da altri sport o con trasferimento all'Ultimate non stabilito.
//  applicativa scelta di programmazione ragionata, da verificare sui dati dell'atleta.

export const EVIDENZE = {
  coach: 'indicazione di coach Ultimate (non dimostrata da trial)',
  ricerca: 'sintesi di ricerca (tipo di evidenza non dettagliato)',
  indiretta: 'evidenza indiretta o trasferimento non stabilito',
  applicativa: 'scelta ragionata da verificare sui dati',
};

export const BASE = [
  { id: 'MB1', tema: 'Nessun esercizio universalmente migliore', ev: 'ricerca', fonte: 'Consensus e Perplexity',
    testo: 'Non esiste un singolo esercizio o metodo universalmente migliore: la preparazione combina capacità complementari (forza, potenza, pliometria multidirezionale, capacità eccentrica, controllo del tronco, stabilità e prevenzione).',
    riscontri: ['non esiste un singolo esercizio o metodo che sia universalmente migliore'] },
  { id: 'MB2', tema: 'Richieste fisiche dell\'Ultimate', ev: 'ricerca', fonte: 'Consensus e Perplexity',
    testo: 'Richieste considerate: accelerazioni e primi passi; frenate e decelerazioni; cambi di direzione a diversi angoli; salti e appoggi monopodalici; ripetizione di azioni esplosive; produzione e controllo della rotazione del tronco; robustezza di posterior chain, adduttori, ginocchia, caviglie e spalle.',
    riscontri: ['accelerazioni e primi passi', 'frenate e decelerazioni'] },
  { id: 'MB3', tema: 'La palestra non sostituisce il campo', ev: 'ricerca', fonte: 'Consensus e Perplexity',
    testo: 'La palestra costruisce capacità fisiche ma non sostituisce la pratica sul campo: abilità percettiva, scelta del momento, lettura dell\'avversario e tecnica del cambio di direzione richiedono compiti specifici.',
    riscontri: ['non sostituisce la pratica sul campo', 'lettura dell\'avversario'] },
  { id: 'MB4', tema: 'Pattern da coprire', ev: 'coach', fonte: 'Perplexity (fonti Ultimate-specifiche)',
    testo: 'Un programma equilibrato comprende: squat, affondi, spinta orizzontale e verticale, tirata/row e trazioni, hip hinge/stacchi, lavoro bilaterale e monolaterale, dominanza di ginocchio e di anca.',
    riscontri: ['suggeriscono un programma equilibrato', 'dominanza di ginocchio e anca'] },
  { id: 'MB5', tema: 'Selezione degli esercizi di forza', ev: 'applicativa', fonte: 'Consensus',
    testo: 'Squat come esercizio fondamentale, hip hinge come complemento e lavoro unilaterale come integrazione sono una selezione ragionevole, non una graduatoria sperimentalmente definitiva. L\'hip thrust è un complemento possibile, non un sostituto automatico dello squat o del programma completo. I derivati olimpici possono essere utili ma non sono indispensabili e richiedono competenza tecnica.',
    riscontri: ['non una graduatoria sperimentalmente definitiva', 'non sono indispensabili'] },
  { id: 'MB6', tema: 'Dosaggi di riferimento della forza', ev: 'coach', fonte: 'Perplexity',
    testo: 'Range riportati, orientativi e non prescrizioni universali: esercizi bilaterali principali spesso 3–5 serie × 3–6 ripetizioni (squat e trap-bar deadlift al 75–88% 1RM); catena posteriore 3–5 × 3–6 (70–85% 1RM); monolaterali 3–4 × 5–8 per gamba; hinge monolaterale circa 3 × 6–10 per gamba; lavoro laterale circa 3 × 6–10 per lato; calf raise circa 3 × 8–15. Nota dell\'app: le percentuali di 1RM richiedono un massimale noto, che il profilo non contiene; senza, ragiona in RPE o ripetizioni in riserva.',
    riscontri: ['3--5 serie × 3--6', '75--88% 1RM', '70--85% 1RM', '3--4 × 5--8 per gamba', '3 × 8--15'] },
  { id: 'MB7', tema: 'Qualità delle serie e cedimento', ev: 'ricerca', fonte: 'Consensus',
    testo: 'Quando la priorità è la prestazione esplosiva, evitare sistematicamente il cedimento. Con velocità misurabile, una perdita contenuta (indicativamente 10–20%) è un riferimento per preservare la qualità. L\'app non misura la velocità: non presumerla.',
    riscontri: ['evitare sistematicamente il cedimento', '10--20%'] },
  { id: 'MB8', tema: 'Potenza e pliometria: direzioni e regole operative', ev: 'coach', fonte: 'Perplexity',
    testo: 'Direzioni da allenare: verticale (CMJ, squat jump, box jump), orizzontale (broad jump, bounding), laterale (lateral bound, jump-to-stick), potenza dell\'anca (trap-bar jump, kettlebell swing), potenza rotazionale (lanci con palla medica). Dosaggi riportati: spesso 3–5 serie da 2–4 ripetizioni per i salti; balzi laterali 3–4 serie da 3–5 ripetizioni per lato; recuperi 90 secondi–3 minuti. Regole: dopo il riscaldamento e prima del lavoro pesante; poche ripetizioni, qualità e intenzione contano più del volume; atterraggi controllati; interrompere la serie se calano altezza, velocità o qualità dell\'atterraggio; introdurre progressivamente depth jump, lateral bound e single-leg hop.',
    riscontri: ['3--5 serie da 2--4 ripetizioni', '90 secondi--3 minuti', 'qualità e intenzione contano più del volume'] },
  { id: 'MB9', tema: 'Altezza del drop jump', ev: 'ricerca', fonte: 'Consensus',
    testo: 'Un\'altezza maggiore del drop/depth jump non è automaticamente migliore: altezza e difficoltà devono essere adeguate alla capacità tecnica dell\'atleta.',
    riscontri: ['non è automaticamente migliore'] },
  { id: 'MB10', tema: 'Forza, frenata e cambio di direzione', ev: 'ricerca', fonte: 'Consensus',
    testo: 'Forza, frenata e cambio di direzione non sono sinonimi: capacità di produrre forza, di assorbire e frenare, e abilità di cambiare direzione in un compito reale. Il cambio di direzione dipende da angolo e velocità di ingresso.',
    riscontri: ['Il COD dipende da angolo e velocità di ingresso'] },
  { id: 'MB11', tema: 'Core: capacità e dosaggi', ev: 'coach', fonte: 'Perplexity',
    testo: 'Il core non si riduce ai soli esercizi di flessione del tronco: anti-rotazione, rotazione controllata/esplosiva, anti-estensione, anti-flessione laterale, controllo della flessione, stabilità di spalla e scapola. Range riportati: anti-rotazione circa 3 × 8–12 per lato o tenute di 20–40 secondi; rotazione 3–5 × 3–6 per lato; anti-estensione 3 × 6–12; anti-flessione laterale 3 × 20–45 secondi; stabilità della spalla 2–3 × 10–15.',
    riscontri: ['Il core non va ridotto ai soli esercizi di flessione del tronco', 'rotazione 3--5 × 3--6 per lato'] },
  { id: 'MB12', tema: 'Rotazione e lancio del disco', ev: 'indiretta', fonte: 'Consensus',
    testo: 'La prova del trasferimento diretto degli esercizi rotazionali al lancio del frisbee è giudicata debole (3/10 nella classificazione della ricerca): le evidenze su lanci con palla medica e core vengono in larga parte da altri sport. Lavoro rotazionale e med-ball possono essere complementari, ma NON promettere che migliorino velocità, precisione o distanza del lancio; il lancio va valutato direttamente con il disco.',
    riscontri: ['giudica debole (3/10', 'provengono in larga parte da altri sport'] },
  { id: 'MB13', tema: 'Prevenzione: ischiocrurali', ev: 'ricerca', fonte: 'Consensus (dosaggio: Perplexity)',
    testo: 'Evidenze favorevoli alla riduzione delle lesioni degli ischiocrurali con programmi che includono il Nordic, introdotto e progressato gradualmente; romanian deadlift e altri hinge sono stimoli complementari. Non confondere aumento di forza, cambiamenti architetturali e riduzione effettiva degli infortuni: sono esiti diversi. Dosaggio riportato per il Nordic: 3 × 4–8.',
    riscontri: ['Nordic hamstring curl, introdotto e progressato gradualmente', 'Nordic 3 × 4--8'] },
  { id: 'MB14', tema: 'Prevenzione: ginocchio e atterraggio', ev: 'indiretta', fonte: 'Consensus',
    testo: 'Programmi neuromuscolari multicomponente (forza, pliometria, equilibrio, controllo degli atterraggi), step-down controllati, hop-and-hold con feedback tecnico. Risultati favorevoli sulla prevenzione del crociato in popolazioni sportive studiate, ma trasferimento ed entità dell\'effetto nell\'Ultimate non sono direttamente stabiliti.',
    riscontri: ['il trasferimento e l\'entità dell\'effetto nell\'Ultimate non sono direttamente stabiliti'] },
  { id: 'MB15', tema: 'Prevenzione: anca, adduttori, polpaccio, spalla', ev: 'coach', fonte: 'Perplexity',
    testo: 'Esercizi citati: Copenhagen plank/adduction, lateral lunge, hip thrust, mobilità dell\'anca (90/90 hip switch, deep squat hold); standing e single-leg calf raise; band external rotation, face pull, prone Y-T-W, serratus wall slide, landmine press se tollerato. Dosaggi riportati: Copenhagen plank 3 × 20–40 secondi per lato, Copenhagen adduction 2–3 × 8–15, external rotation 2–3 × 12–20, face pull 3 × 12–20.',
    riscontri: ['Copenhagen plank 3 × 20--40 secondi per lato', 'face pull 3 × 12--20'] },
  { id: 'MB16', tema: 'Struttura possibile di una seduta', ev: 'coach', fonte: 'Perplexity',
    testo: 'Sequenza proposta: riscaldamento e mobilità 8–12 minuti; potenza/pliometria; forza principale; forza monolaterale; core e rotazione; prevenzione/robustezza; condizionamento solo se necessario e senza sostituire forza o potenza. Gli esempi di seduta sono modelli illustrativi: non copiarli senza conoscere profilo, disponibilità, esperienza, fase della stagione e carichi.',
    riscontri: ['8--12 minuti', 'condizionamento, solo se necessario', 'senza conoscere profilo'] },
  { id: 'MB17', tema: 'Periodizzazione e volume', ev: 'coach', fonte: 'Perplexity e Consensus',
    testo: 'Sequenza descritta: qualità del movimento e base; sviluppo della forza; conversione in potenza; pre-stagione con meno volume massimale e più potenza; stagione con mantenimento, volume più basso e gestione del recupero. Frequenza e volume vanno gestiti con prudenza: più volume o più salti non producono automaticamente più adattamento. Il complex/contrast training è un\'opzione, non un obbligo né una modalità universalmente superiore.',
    riscontri: ['stagione con mantenimento', 'non producono automaticamente più adattamento', 'complex/contrast training'] },
  { id: 'MB18', tema: 'Che cosa le ricerche NON stabiliscono', ev: 'ricerca', fonte: 'Consensus e Perplexity',
    testo: 'Le ricerche non definiscono: un programma universale ottimale per tutti i giocatori; un volume settimanale ideale in ogni fase della stagione; la combinazione minima di esercizi che trasferisce direttamente a tagli e frenate reali; il trasferimento certo del lavoro rotazionale al lancio; soglie individuali di carico o di fatica; una progressione personalizzata senza dati dell\'atleta. Quando una scelta cade qui, dichiaralo in "uncertainties".',
    riscontri: ['Le ricerche fornite non definiscono', 'soglie individuali di carico o di fatica'] },
  { id: 'MB19', tema: 'Dato misurato, stima, percezione', ev: 'applicativa', fonte: 'Consensus e Perplexity',
    testo: 'Distinguere sempre tra dato misurato, stima e percezione soggettiva. Il miglioramento in un test di palestra non è una prova automatica di miglioramento sul campo.',
    riscontri: ['Distinguere sempre tra dato misurato, stima e percezione soggettiva'] },
];

export const BASE_IDS = new Set(BASE.map((b) => b.id));
export const baseById = (id) => BASE.find((b) => b.id === id) || null;

// Testo da inserire nella richiesta a Claude.
export function testoBase() {
  const righe = BASE.map((b) => `${b.id} [${b.ev}] ${b.tema} (${b.fonte}): ${b.testo}`);
  return `BASE METODOLOGICA (sintesi delle ricerche fornite dall'utente: Consensus e Perplexity)
Non è una verifica indipendente degli studi. Usala come ipotesi di partenza da adattare ai dati dell'utente, non come prescrizione. Rispetta il livello di evidenza di ogni punto e non presentare come dimostrato ciò che è un'indicazione di coach o un'evidenza indiretta. Livelli: [coach] ${EVIDENZE.coach}; [ricerca] ${EVIDENZE.ricerca}; [indiretta] ${EVIDENZE.indiretta}; [applicativa] ${EVIDENZE.applicativa}. Se ti discosti dai dosaggi indicati, spiega perché; se una scelta non è coperta dalla base, dichiaralo in "uncertainties".

${righe.join('\n\n')}
`;
}
