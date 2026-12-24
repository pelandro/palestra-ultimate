// Catalogo esercizi essenziale (nucleo curato, estendibile dall'utente).
// Gli ID sono stabili: non si cambiano mai, anche se il nome viene corretto.
// I testi sono indicazioni generali di tecnica, non consigli medici né prescrizioni personali.
import { VIDEO_CURATI } from './videoCurati.js';
import { ESERCIZI_GENERALI } from './catalogoGenerale.js';
import { PROPOSTE_NUCLEO, RUOLI_NUCLEO, ruoloPredefinito } from './catalogoNucleo.js';
import { QUANDO_FERMARSI } from './quandoFermarsi.js';

export const CATEGORIE = {
  forza: 'Forza',
  potenza: 'Potenza',
  pliometria: 'Pliometria',
  core: 'Core',
  prevenzione: 'Prevenzione',
  mobilita: 'Mobilità',
  condizionamento: 'Condizionamento',
};

export const PATTERN = {
  squat: 'Squat',
  hinge: 'Hinge (anca)',
  lunge: 'Affondo',
  push: 'Spinta',
  pull: 'Tirata',
  carry: 'Trasporto',
  jump: 'Salto',
  rotation: 'Rotazione',
  'anti-rotation': 'Anti-rotazione',
  'anti-extension': 'Anti-estensione',
  flexion: 'Flessione del tronco',
  'lateral-core': 'Core laterale',
  calf: 'Polpaccio',
  tibialis: 'Tibiale anteriore (caviglia)',
  balance: 'Equilibrio (caviglia)',
  sprint: 'Sprint (accelerazione)',
  hamstring: 'Ischiocrurali',
  adductor: 'Adduttori',
  abductor: 'Abduttori',
  shoulder: 'Spalla',
  knee: 'Ginocchio',
  mobility: 'Mobilità',
  conditioning: 'Condizionamento',
  decel: 'Frenata (decelerazione)',
  curl: 'Bicipiti (flessione del gomito)',
  triceps: 'Tricipiti (estensione del gomito)',
  raise: 'Alzate per le spalle',
  fly: 'Aperture (petto)',
  forearm: 'Avambracci',
};

// Gruppo muscolare principale: serve a trovare gli esercizi («schiena», «braccia»…), non a prescrivere.
export const GRUPPI = {
  gambe: 'Gambe e glutei',
  schiena: 'Schiena',
  petto: 'Petto',
  spalle: 'Spalle',
  braccia: 'Braccia',
  core: 'Core',
  'corpo-intero': 'Corpo intero',
};

// Ambito: «ultimate» = nucleo scelto dai documenti di partenza per la preparazione specifica (è quello che si propone di
// default alle schede per l'Ultimate); «generale» = esercizi in più per chi vuole allenarsi anche oltre (schiena, braccia, petto…).
export const AMBITI = { ultimate: 'Per l\'Ultimate', generale: 'Generali' };

export const ATTREZZI = {
  'corpo-libero': 'Corpo libero',
  bilanciere: 'Bilanciere',
  rack: 'Rack / supporti',
  manubri: 'Manubri',
  kettlebell: 'Kettlebell',
  'trap-bar': 'Trap bar',
  panca: 'Panca',
  box: 'Box / step',
  banda: 'Elastici',
  cavo: 'Cavi / macchina',
  'palla-medica': 'Palla medica',
  landmine: 'Landmine',
  sbarra: 'Sbarra trazioni',
  sled: 'Slittino',
  parallele: 'Parallele (dip)',
  ruota: 'Ab wheel',
  macchina: 'Macchine',
  fitball: 'Fitball',
};

export const LIVELLI = { 1: 'Base', 2: 'Intermedio', 3: 'Avanzato' };

// Tipo di misura: cosa si registra per ogni serie.
export const MISURE = {
  kg_reps: 'Carico e ripetizioni',
  reps: 'Ripetizioni',
  time: 'Durata',
  kg_time: 'Carico e durata',
};

// Gruppo muscolare degli esercizi del nucleo, dal movimento (con poche eccezioni per ID).
const GRUPPO_PER_PATTERN = { squat: 'gambe', hinge: 'gambe', lunge: 'gambe', push: 'petto', pull: 'schiena', carry: 'core', jump: 'gambe', rotation: 'core', 'anti-rotation': 'core', 'anti-extension': 'core', flexion: 'core', 'lateral-core': 'core', calf: 'gambe', tibialis: 'gambe', balance: 'gambe', sprint: 'gambe', hamstring: 'gambe', adductor: 'gambe', abductor: 'gambe', shoulder: 'spalle', knee: 'gambe', mobility: 'corpo-intero', conditioning: 'corpo-intero', decel: 'gambe', curl: 'braccia', triceps: 'braccia', raise: 'spalle', fly: 'petto', forearm: 'braccia' };
const GRUPPO_PER_ID = { db_shoulder_press: 'spalle', landmine_press: 'spalle', kb_swing: 'gambe', hang_power_clean: 'corpo-intero', trap_bar_jump: 'gambe', sled_push: 'corpo-intero', farmer_carry: 'corpo-intero' };

function ex(id, name, categoria, pattern, o) {
  return {
    id,
    name,
    aliases: [],
    categoria,
    pattern,
    capacita: '',
    laterality: 'bilaterale',
    plane: 'sagittale',
    equipment: ['corpo-libero'],
    level: 1,
    measure: 'kg_reps',
    instructions: '',
    errors: '',
    stop: '',
    regress: [],
    progress: [],
    equivalents: [],
    caution: '',
    videos: [],
    pesoCorporeo: false, // se vero e non si indica un carico, il carico è il peso corporeo del profilo
    gruppo: GRUPPO_PER_ID[id] || GRUPPO_PER_PATTERN[pattern] || 'corpo-intero',
    muscoli: '', // muscoli coinvolti, in parole
    ambito: 'ultimate', // vedi AMBITI
    ruolo: RUOLI_NUCLEO[id] || ruoloPredefinito(categoria), // ruolo in una scheda: decide quanto la continuità conta (vedi catalogoNucleo.js)
    proposta: PROPOSTE_NUCLEO[id] || null, // come proporlo: serie (per lato se unilaterale), ripetizioni o durata, sforzo, recupero di partenza e dove metterlo (orientativo)
    ...o,
  };
}

// Ruolo di un esercizio (anche personalizzato, che non lo ha): quello del catalogo, altrimenti dedotto dalla categoria.
export const ruoloDi = (exercise) => exercise?.ruolo || ruoloPredefinito(exercise?.categoria);

const STOP_GEN = 'Se la tecnica si rovina o compare dolore, interrompi la serie.';
const STOP_LAND = 'Interrompi la serie quando calano l\'altezza o la qualità dell\'atterraggio (rumoroso, ginocchia che cedono verso l\'interno): nei salti conta la qualità, non la fatica.';

export const CATALOGO = [
  // ---- Forza arti inferiori
  ex('back_squat', 'Back squat', 'forza', 'squat', {
    aliases: ['Squat con bilanciere', 'Squat'], capacita: 'Forza degli arti inferiori', equipment: ['bilanciere', 'rack'], level: 3,
    instructions: 'Bilanciere sui trapezi, piedi circa alla larghezza delle spalle. Scendi con il busto stabile e le ginocchia in linea con i piedi, poi spingi forte da terra.',
    errors: 'Ginocchia che cedono verso l\'interno, schiena che si arrotonda in fondo, talloni che si staccano.',
    stop: STOP_GEN, regress: ['goblet_squat'], progress: ['front_squat'], equivalents: ['front_squat', 'trap_bar_deadlift'],
  }),
  ex('front_squat', 'Front squat', 'forza', 'squat', {
    aliases: ['Squat frontale'], capacita: 'Forza degli arti inferiori', equipment: ['bilanciere', 'rack'], level: 3,
    instructions: 'Bilanciere appoggiato davanti alle spalle, gomiti alti. Scendi in verticale mantenendo il busto eretto.',
    errors: 'Gomiti che cadono, busto che si piega in avanti.', stop: STOP_GEN, regress: ['goblet_squat'], equivalents: ['back_squat'],
    caution: 'Richiede buona mobilità di polsi e spalle: usa un carico leggero finché la posizione è stabile.',
  }),
  ex('goblet_squat', 'Goblet squat', 'forza', 'squat', {
    aliases: ['Squat con kettlebell'], capacita: 'Forza degli arti inferiori', equipment: ['kettlebell', 'manubri'], level: 1,
    instructions: 'Tieni un peso davanti al petto. Scendi in profondità controllata con il busto alto e risali spingendo sui piedi.',
    errors: 'Ginocchia verso l\'interno, peso che si stacca dal petto.', stop: STOP_GEN, progress: ['front_squat', 'back_squat'], equivalents: ['front_squat'],
  }),
  ex('trap_bar_deadlift', 'Stacco con trap bar', 'forza', 'hinge', {
    aliases: ['Trap bar deadlift'], capacita: 'Forza di anca e gambe', equipment: ['trap-bar'], level: 2,
    instructions: 'Dentro la barra, schiena neutra, spingi il pavimento lontano da te fino alla posizione eretta; riporta il peso a terra con controllo.',
    errors: 'Schiena che si arrotonda, bacino che sale prima delle spalle, strappo iniziale.', stop: STOP_GEN, regress: ['rdl'], equivalents: ['deadlift', 'rdl'],
  }),
  ex('deadlift', 'Stacco da terra', 'forza', 'hinge', {
    aliases: ['Deadlift', 'Stacco'], capacita: 'Forza di anca e gambe', equipment: ['bilanciere'], level: 3,
    instructions: 'Bilanciere sopra il mesopiede, schiena neutra, tira il peso vicino al corpo fino alla posizione eretta.',
    errors: 'Schiena arrotondata, bilanciere lontano dalle gambe.', stop: STOP_GEN, regress: ['trap_bar_deadlift', 'rdl'], equivalents: ['trap_bar_deadlift'],
  }),
  ex('rdl', 'Stacco rumeno', 'forza', 'hinge', {
    aliases: ['RDL', 'Romanian deadlift'], capacita: 'Catena posteriore', equipment: ['bilanciere', 'manubri'], level: 2,
    instructions: 'Ginocchia leggermente flesse, spingi il bacino indietro facendo scendere il peso lungo le gambe, poi risali contraendo i glutei.',
    errors: 'Schiena che si arrotonda, ginocchia che si piegano troppo (diventa uno squat).', stop: STOP_GEN, progress: ['single_leg_rdl'], equivalents: ['trap_bar_deadlift', 'good_morning'],
  }),
  ex('hip_thrust', 'Hip thrust', 'forza', 'hinge', {
    aliases: ['Ponte con carico'], capacita: 'Estensione d\'anca', equipment: ['bilanciere', 'panca'], level: 2,
    instructions: 'Schiena alta sulla panca, carico sul bacino. Spingi i fianchi in alto fino ad allineare busto e cosce, senza inarcare la zona lombare.',
    errors: 'Zona lombare iperestesa, piedi troppo vicini o lontani.', stop: STOP_GEN, regress: ['glute_bridge'], equivalents: ['glute_bridge'],
    caution: 'Complemento utile, non sostituisce squat e stacchi.',
  }),
  // ---- Unilaterale
  ex('bulgarian_split_squat', 'Split squat bulgaro', 'forza', 'lunge', {
    aliases: ['Bulgarian split squat'], capacita: 'Forza su una gamba', laterality: 'unilaterale', equipment: ['manubri', 'panca'], level: 2,
    instructions: 'Piede posteriore su una panca. Scendi in verticale sulla gamba anteriore e risali spingendo sul piede davanti.',
    errors: 'Piede anteriore troppo vicino alla panca, ginocchio che cede all\'interno.', stop: STOP_GEN, regress: ['reverse_lunge'], equivalents: ['walking_lunge', 'reverse_lunge'],
  }),
  ex('iso_split_squat', 'Tenuta in affondo con carico', 'forza', 'lunge', {
    aliases: ['Isometric split squat', 'Affondo isometrico'], capacita: 'Forza isometrica su una gamba, con poca fatica', laterality: 'unilaterale', measure: 'kg_time',
    equipment: ['manubri', 'corpo-libero'], level: 2,
    muscoli: 'Quadricipiti e glutei della gamba davanti, adduttori; polpacci e tronco per la stabilità',
    instructions: 'In posizione di affondo, con i manubri in mano, scendi finché il ginocchio posteriore è a pochi centimetri da terra e resta fermo. Spingi forte con il piede davanti come se volessi risalire, senza muoverti. Ogni tenuta è una serie per lato.',
    errors: 'Carico troppo leggero (diventa una prova di resistenza), ginocchio davanti che cede verso l\'interno, busto che si piega, trattenere il fiato per tutta la tenuta.',
    stop: 'Interrompi se non riesci più a tenere la posizione bassa o se compare dolore al ginocchio.',
    regress: ['reverse_lunge'], equivalents: ['bulgarian_split_squat'],
    caution: 'Affianca il lavoro dinamico, non lo sostituisce: è utile soprattutto quando serve forza con poca fatica (settimana di gara, molto campo).',
    ruolo: 'complementare',
    proposta: { sets: 3, durationMin: 20, durationMax: 30, rpe: 8, restSec: 90, fonte: 'orientativo', nota: 'Tenuta pesante in posizione bassa (muscolo allungato), serie per lato: le revisioni (docs/kit/07, MB50) indicano carichi alti e posizioni allungate per trasferire alla prestazione dinamica, con meno fatica. Valore orientativo.' },
  }),
  ex('walking_lunge', 'Affondi camminati', 'forza', 'lunge', {
    aliases: ['Walking lunge'], capacita: 'Forza su una gamba', laterality: 'unilaterale', equipment: ['manubri', 'corpo-libero'], level: 2,
    instructions: 'Passo lungo in avanti, scendi con il ginocchio posteriore verso terra e spingi per portare avanti l\'altra gamba.',
    errors: 'Passo troppo corto, busto che cade in avanti.', stop: STOP_GEN, regress: ['reverse_lunge'], equivalents: ['bulgarian_split_squat'],
  }),
  ex('reverse_lunge', 'Affondo indietro', 'forza', 'lunge', {
    aliases: ['Reverse lunge'], capacita: 'Forza su una gamba', laterality: 'unilaterale', equipment: ['manubri', 'corpo-libero'], level: 1,
    instructions: 'Fai un passo indietro e scendi in verticale, poi torna in piedi spingendo sul piede anteriore.',
    errors: 'Peso scaricato sulla gamba dietro, ginocchio che cede all\'interno.', stop: STOP_GEN, progress: ['bulgarian_split_squat'], equivalents: ['walking_lunge'],
  }),
  ex('lateral_step_up', 'Step-up laterale', 'forza', 'lunge', {
    capacita: 'Forza nel piano laterale', laterality: 'unilaterale', plane: 'frontale', equipment: ['box', 'manubri'], level: 1,
    instructions: 'Di fianco al box, appoggia un piede sopra e sali spingendo con quella gamba, poi scendi lentamente.',
    errors: 'Spinta con la gamba che resta a terra, ginocchio che cede all\'interno.', stop: STOP_GEN, equivalents: ['lateral_lunge'],
  }),
  ex('single_leg_rdl', 'Stacco rumeno a una gamba', 'forza', 'hinge', {
    aliases: ['Single-leg RDL'], capacita: 'Controllo dell\'anca e catena posteriore', laterality: 'unilaterale', equipment: ['manubri', 'kettlebell'], level: 2,
    instructions: 'In appoggio su una gamba, porta il busto in avanti e l\'altra gamba indietro come un\'asse; risali contraendo i glutei.',
    errors: 'Bacino che ruota, schiena arrotondata, perdita di equilibrio per fretta.', stop: STOP_GEN, regress: ['rdl', 'staggered_rdl'], equivalents: ['rdl'],
  }),
  // 0.23.0: esercizi d'uso comune nelle schede di preparazione atletica che mancavano (stacco sfalsato, leg curl con fitball,
  // tuck jump, affondi saltati, power skip, skater, navetta). Valori di partenza orientativi, mai personali.
  ex('staggered_rdl', 'Stacco rumeno sfalsato', 'forza', 'hinge', {
    aliases: ['Staggered RDL', 'Kickstand RDL', 'Stacco rumeno con appoggio'], capacita: 'Catena posteriore su una gamba, con un appoggio per l\'equilibrio', laterality: 'unilaterale',
    equipment: ['manubri', 'kettlebell', 'bilanciere'], level: 1,
    muscoli: 'Ischiocrurali e glutei della gamba davanti, erettori della schiena, muscoli della presa',
    instructions: 'Un piede avanti che porta quasi tutto il peso, l\'altro mezzo passo indietro appoggiato solo sulla punta, come un cavalletto. Spingi il bacino indietro facendo scendere il peso lungo la gamba davanti, schiena lunga, poi risali contraendo il gluteo. Fai tutte le ripetizioni e cambia lato.',
    errors: 'Spingere con la gamba dietro, schiena che si arrotonda, ginocchio davanti che si piega troppo (diventa uno squat), bacino che ruota.',
    stop: STOP_GEN, progress: ['single_leg_rdl'], equivalents: ['rdl', 'single_leg_rdl'],
    caution: 'È la tappa tra lo stacco rumeno a due gambe e quello a una gamba: l\'equilibrio pesa poco, così il carico può salire.',
    proposta: { sets: 3, repsMin: 6, repsMax: 10, rpe: 8, restSec: 90, fonte: 'orientativo', nota: 'Catena posteriore su una gamba, serie per lato, dopo la forza principale. Valore orientativo: parti con un carico che ti lasci 2–3 ripetizioni in riserva.' },
  }),
  ex('lateral_lunge', 'Affondo laterale', 'forza', 'lunge', {
    capacita: 'Forza nel piano laterale', laterality: 'unilaterale', plane: 'frontale', equipment: ['manubri', 'corpo-libero'], level: 1,
    instructions: 'Fai un passo di lato, siedi indietro con il bacino sulla gamba che si piega e tieni dritta l\'altra; spingi per tornare al centro.',
    errors: 'Piede che si gira verso l\'interno, talloni che si staccano.', stop: STOP_GEN, progress: ['cossack_squat'], equivalents: ['lateral_step_up', 'cossack_squat'],
  }),
  ex('cossack_squat', 'Cossack squat', 'forza', 'lunge', {
    capacita: 'Forza e mobilità nel piano laterale', laterality: 'unilaterale', plane: 'frontale', equipment: ['corpo-libero', 'kettlebell'], level: 2,
    instructions: 'Gambe larghe, scendi su un lato mantenendo l\'altra gamba tesa, poi risali e cambia lato.',
    errors: 'Tallone che si stacca, ginocchio che cede.', stop: STOP_GEN, regress: ['lateral_lunge'], equivalents: ['lateral_lunge'],
  }),
  ex('standing_calf_raise', 'Calf raise in piedi', 'prevenzione', 'calf', {
    aliases: ['Sollevamento sulle punte'], capacita: 'Polpaccio e caviglia', equipment: ['manubri', 'macchina', 'corpo-libero'], level: 1,
    instructions: 'Sali sulle punte con controllo, fermati un istante in alto e scendi lentamente.',
    errors: 'Rimbalzi, caviglie che cadono verso l\'esterno.', stop: STOP_GEN, progress: ['single_leg_calf_raise'], equivalents: ['single_leg_calf_raise'],
  }),
  ex('single_leg_calf_raise', 'Calf raise a una gamba', 'prevenzione', 'calf', {
    capacita: 'Polpaccio e caviglia', laterality: 'unilaterale', equipment: ['corpo-libero', 'manubri'], level: 1,
    instructions: 'Su un piede, sali sulle punte con controllo e scendi lentamente; tieniti a un appoggio solo per l\'equilibrio.',
    errors: 'Rimbalzi, fretta nella discesa.', stop: STOP_GEN, regress: ['standing_calf_raise'], equivalents: ['standing_calf_raise'],
  }),
  ex('iso_calf_hold', 'Tenuta pesante sulle punte', 'prevenzione', 'calf', {
    aliases: ['Isometric calf raise', 'Calf isometrico'], capacita: 'Polpaccio e tendine d\'Achille sotto carico', laterality: 'unilaterale', measure: 'kg_time',
    equipment: ['manubri', 'macchina', 'corpo-libero'], level: 1,
    muscoli: 'Polpacci (gastrocnemio e soleo), muscoli del piede',
    instructions: 'Su una gamba, con un manubrio in mano o alla macchina, sali a metà altezza sulle punte (caviglia neutra) e resta fermo. Spingi forte verso terra per 3 secondi, allenta 3 secondi senza scendere e ripeti: 4 spinte fanno una serie, per lato. Tieniti a un appoggio solo per l\'equilibrio.',
    errors: 'Carico troppo leggero, caviglia che cade verso l\'esterno, ginocchio che si piega per compensare.',
    stop: 'Interrompi se compare dolore al tendine d\'Achille o alla pianta del piede.',
    regress: ['standing_calf_raise'], equivalents: ['single_leg_calf_raise'],
    caution: 'Per i tendini conta l\'intensità del carico (MB51): serve un peso che renda la tenuta impegnativa.',
    proposta: { sets: 5, durationMin: 21, durationMax: 21, rpe: 9, restSec: 90, fonte: 'orientativo', tenuta: { scopo: 'tendine', posizione: 'Caviglia neutra', ritmo: { n: 4, su: 3, giu: 3 } }, nota: 'Per polpaccio e tendine d\'Achille, serie per lato, a fine seduta: 5 serie da 4 spinte forti di 3 s (docs/kit/07, MB51; docs/kit/08, MB58). Gli studi le fanno 4 volte a settimana: con 1–2 non si sa quanto rendano.' },
  }),
  // ---- Spinta e tirata
  ex('db_bench_press', 'Panca con manubri', 'forza', 'push', {
    capacita: 'Spinta orizzontale', equipment: ['manubri', 'panca'], level: 1,
    instructions: 'Scapole addotte sulla panca, scendi con controllo ai lati del petto e spingi in alto senza far cadere le spalle in avanti.',
    errors: 'Gomiti troppo larghi, spalle che si sollevano dalla panca.', stop: STOP_GEN, equivalents: ['push_up'],
  }),
  ex('push_up', 'Piegamenti sulle braccia', 'forza', 'push', {
    aliases: ['Push-up', 'Flessioni'], capacita: 'Spinta orizzontale', measure: 'reps', equipment: ['corpo-libero'], level: 1,
    instructions: 'Corpo in linea retta dalla testa ai talloni; scendi con il petto verso il pavimento e spingi di nuovo in alto.',
    errors: 'Bacino che cede, gomiti troppo larghi.', stop: STOP_GEN, equivalents: ['db_bench_press'],
  }),
  ex('landmine_press', 'Landmine press', 'forza', 'push', {
    aliases: ['Press landmine in mezzo inginocchio'], capacita: 'Spinta diagonale e stabilità di spalla', laterality: 'unilaterale', equipment: ['landmine', 'bilanciere'], level: 2,
    instructions: 'In mezzo inginocchio, tieni l\'estremità del bilanciere alla spalla e spingi in avanti e in alto lasciando muovere la scapola.',
    errors: 'Zona lombare che si inarca, busto che si inclina.', stop: STOP_GEN, equivalents: ['db_shoulder_press'],
    caution: 'Valuta se è tollerato dalla tua spalla: se non lo è, scegli un\'alternativa.',
  }),
  ex('db_shoulder_press', 'Shoulder press con manubri', 'forza', 'push', {
    capacita: 'Spinta verticale', equipment: ['manubri', 'panca'], level: 1,
    instructions: 'Seduto con lo schienale, spingi i manubri sopra la testa senza inarcare la schiena.',
    errors: 'Zona lombare inarcata, spalle verso le orecchie.', stop: STOP_GEN, equivalents: ['landmine_press'],
  }),
  ex('pull_up', 'Trazioni alla sbarra', 'forza', 'pull', {
    aliases: ['Pull-up'], capacita: 'Tirata verticale', equipment: ['sbarra'], level: 2, pesoCorporeo: true,
    instructions: 'Parti da sospensione con le scapole attive e tira il petto verso la sbarra; scendi con controllo. Senza carico indicato vale il tuo peso corporeo.',
    errors: 'Dondolii, discesa incompleta, spalle verso le orecchie.', stop: STOP_GEN, regress: ['lat_pulldown'], equivalents: ['lat_pulldown'],
  }),
  ex('lat_pulldown', 'Lat machine', 'forza', 'pull', {
    aliases: ['Tirate al petto'], capacita: 'Tirata verticale', equipment: ['cavo', 'macchina'], level: 1,
    instructions: 'Tira la barra verso la parte alta del petto con le spalle basse; torna su con controllo.',
    errors: 'Busto che si piega all\'indietro, spinta dalle braccia anziché dalla schiena.', stop: STOP_GEN, progress: ['pull_up'], equivalents: ['pull_up'],
  }),
  ex('chest_supported_row', 'Rematore con appoggio al petto', 'forza', 'pull', {
    capacita: 'Tirata orizzontale', equipment: ['manubri', 'panca'], level: 1,
    instructions: 'Petto sulla panca inclinata, tira i manubri verso i fianchi avvicinando le scapole.',
    errors: 'Spalle che si alzano, strattoni.', stop: STOP_GEN, equivalents: ['one_arm_db_row'],
  }),
  ex('one_arm_db_row', 'Rematore a un braccio', 'forza', 'pull', {
    aliases: ['Rematore con manubrio'], capacita: 'Tirata orizzontale', laterality: 'unilaterale', equipment: ['manubri', 'panca'], level: 1,
    instructions: 'Una mano e un ginocchio sulla panca; tira il manubrio verso il fianco con il busto fermo.',
    errors: 'Busto che ruota, strattoni.', stop: STOP_GEN, equivalents: ['chest_supported_row'],
  }),
  ex('face_pull', 'Face pull', 'prevenzione', 'shoulder', {
    capacita: 'Robustezza della spalla', equipment: ['cavo', 'banda'], level: 1,
    instructions: 'Tira la corda o l\'elastico verso il viso con i gomiti alti, aprendo le mani ai lati della testa.',
    errors: 'Carico eccessivo, schiena inarcata.', stop: STOP_GEN, equivalents: ['band_external_rotation', 'prone_ytw'],
  }),
  // ---- Pliometria e potenza
  ex('cmj', 'Salto con contromovimento', 'pliometria', 'jump', {
    aliases: ['CMJ', 'Countermovement jump'], capacita: 'Potenza verticale', measure: 'reps', level: 1,
    instructions: 'Scendi velocemente e salta il più in alto possibile; atterra in silenzio con ginocchia in linea con i piedi.',
    errors: 'Atterraggi rumorosi, ginocchia che cedono all\'interno.', stop: STOP_LAND, progress: ['box_jump'], equivalents: ['squat_jump'],
    caution: 'Pochi salti di qualità, con recupero completo tra le serie.',
  }),
  ex('squat_jump', 'Squat jump', 'pliometria', 'jump', {
    capacita: 'Potenza verticale', measure: 'reps', level: 1,
    instructions: 'Parti da fermo in posizione di squat e salta in verticale senza contromovimento.',
    errors: 'Atterraggio rigido, ginocchia verso l\'interno.', stop: STOP_LAND, equivalents: ['cmj'],
  }),
  ex('box_jump', 'Box jump', 'pliometria', 'jump', {
    capacita: 'Potenza verticale', measure: 'reps', equipment: ['box'], level: 1,
    instructions: 'Salta sopra il box atterrando con piedi interi e ginocchia morbide, poi scendi a piedi.',
    errors: 'Box troppo alto, atterraggio sulle punte.', stop: STOP_LAND, equivalents: ['cmj'],
    caution: 'Un\'altezza maggiore non è automaticamente migliore: scegli quella che atterri con tecnica.',
  }),
  ex('broad_jump', 'Salto in lungo da fermo', 'pliometria', 'jump', {
    aliases: ['Broad jump'], capacita: 'Potenza orizzontale', measure: 'reps', level: 1,
    instructions: 'Oscilla le braccia, salta in avanti il più lontano possibile e atterra stabile.',
    errors: 'Atterraggio instabile, ginocchia verso l\'interno.', stop: STOP_LAND, equivalents: ['squat_jump'],
  }),
  ex('lateral_bound', 'Balzo laterale con stabilizzazione', 'pliometria', 'jump', {
    aliases: ['Lateral bound-to-stick'], capacita: 'Potenza e controllo nel piano laterale', laterality: 'unilaterale', plane: 'frontale', measure: 'reps', level: 2,
    instructions: 'Spingi lateralmente da una gamba, atterra sull\'altra e fermati un secondo in equilibrio.',
    errors: 'Atterraggio senza fermarsi, ginocchio che cede.', stop: STOP_LAND, regress: ['lateral_lunge'], equivalents: ['single_leg_hop_hold'],
    caution: 'Introducilo in modo progressivo.',
  }),
  ex('single_leg_hop_hold', 'Hop e stabilizzazione a una gamba', 'pliometria', 'jump', {
    aliases: ['Hop-and-hold'], capacita: 'Controllo dell\'atterraggio', laterality: 'unilaterale', measure: 'reps', level: 2,
    instructions: 'Salta in avanti su una gamba, atterra e mantieni la posizione per un secondo con ginocchio e busto controllati.',
    errors: 'Ginocchio verso l\'interno, atterraggio con impatto duro.', stop: STOP_LAND, equivalents: ['lateral_bound'],
  }),
  ex('depth_jump', 'Depth jump', 'pliometria', 'jump', {
    capacita: 'Reattività e potenza', measure: 'reps', equipment: ['box'], level: 3,
    instructions: 'Scendi dal box, appena atterrato salta subito il più in alto possibile.',
    errors: 'Box troppo alto, contatto con il suolo troppo lungo.', stop: STOP_LAND,
    regress: ['box_jump', 'cmj'],
    caution: 'Esercizio avanzato: da introdurre solo dopo una base di forza e di atterraggio. Un drop più alto non è automaticamente migliore.',
  }),
  // Lacune vere rispetto al documento di partenza (MB8: orizzontale con bounding e single-leg broad jump) e alla frenata: l'atterraggio
  // senza rimbalzo è la tappa prima del depth jump e allena a decelerare. Nessun altro esercizio è stato aggiunto: i rimanenti elencati
  // dal documento sono già coperti (lateral bound-to-stick, jump squat, derivati olimpici non indispensabili, anti-rotazione con il Pallof).
  // 0.19.0: aggiunti pogo (citati in docs/kit/04 negli esempi di World Rugby), push press (derivato olimpico citato in docs/kit/01),
  // frenata da corsa (docs/kit/01 distingue forza, frenata e cambio di direzione; docs/kit/04 non ha trovato dosaggi: valori
  // orientativi) e sprint ripetuti (l'Ultimate è intermittente: docs/kit/05, Krustrup e Mohr 2015).
  ex('single_leg_broad_jump', 'Salto in lungo su una gamba', 'pliometria', 'jump', {
    aliases: ['Single-leg broad jump'], capacita: 'Potenza orizzontale su una gamba', laterality: 'unilaterale', measure: 'reps', level: 3,
    muscoli: 'Glutei, quadricipiti, polpacci, stabilizzatori di anca e caviglia',
    instructions: 'In piedi su una gamba, con un breve contromovimento spingi in avanti il più lontano possibile e atterra sulla stessa gamba, fermandoti un secondo con ginocchio e busto controllati.',
    errors: 'Atterraggio che cede all\'interno, salto senza fermarsi, troppe ripetizioni con la qualità che cala.', stop: STOP_LAND,
    regress: ['single_leg_hop_hold', 'broad_jump'], equivalents: ['broad_jump'],
    caution: 'Esercizio avanzato: solo dopo aver imparato gli atterraggi su una gamba e con una buona base di forza.',
    ruolo: 'potenza',
    proposta: { sets: 3, repsMin: 2, repsMax: 3, rpe: null, restSec: 120, fonte: 'documento', nota: 'Potenza orizzontale su una gamba, serie per lato, prima del lavoro pesante (MB8: salti orizzontali con single-leg broad jump; 3–5 serie da 2–4 salti). Parti dal basso.' },
  }),
  ex('bounding', 'Bounding (balzi alternati)', 'pliometria', 'jump', {
    aliases: ['Balzi alternati', 'Bounding'], capacita: 'Potenza e ritmo della spinta in avanti', measure: 'reps', level: 3,
    muscoli: 'Glutei, ischiocrurali, quadricipiti, polpacci',
    instructions: 'Su una distanza breve spingi in avanti con balzi lunghi alternando le gambe, come una corsa molto ampia, con braccia coordinate e atterraggi attivi sul davanti del piede.',
    errors: 'Balzi corti e ravvicinati, atterraggio sul tallone, tronco che cede in avanti.', stop: STOP_LAND,
    regress: ['broad_jump', 'single_leg_hop_hold'], equivalents: ['broad_jump'],
    caution: 'Contatti ripetuti ad alto impatto: poche ripetizioni, su una superficie adatta e solo dopo una base di forza.',
    ruolo: 'potenza',
    proposta: { sets: 3, repsMin: 4, repsMax: 6, rpe: null, restSec: 150, fonte: 'orientativo', nota: 'Bounding per la spinta orizzontale (MB8 lo cita senza un dosaggio): 3 serie da 4–6 balzi con recupero lungo. Fermati quando cala la lunghezza o la qualità.' },
  }),
  ex('drop_landing', 'Atterraggio da un gradino (drop landing)', 'pliometria', 'jump', {
    aliases: ['Drop landing', 'Atterraggio controllato'], capacita: 'Frenata e controllo dell\'atterraggio', measure: 'reps', equipment: ['box'], level: 1,
    muscoli: 'Quadricipiti, glutei, ischiocrurali, polpacci, stabilizzatori di ginocchio e caviglia',
    instructions: 'Scendi da un gradino basso con un passo e atterra su due piedi senza rimbalzare, il più silenziosamente possibile, con ginocchia in linea con i piedi e busto stabile; fermati due secondi.',
    errors: 'Ginocchia verso l\'interno, atterraggio rumoroso e rigido, rimbalzo involontario, gradino troppo alto.', stop: STOP_LAND,
    progress: ['single_leg_hop_hold', 'depth_jump'], equivalents: ['single_leg_hop_hold'],
    caution: 'Parti da un gradino basso: un\'altezza maggiore non è automaticamente meglio. È la tappa prima del depth jump.',
    ruolo: 'prevenzione',
    proposta: { sets: 3, repsMin: 3, repsMax: 5, rpe: null, restSec: 90, fonte: 'orientativo', nota: 'Allena a frenare e ad atterrare con controllo (MB8: atterraggi controllati e silenziosi), prima di introdurre depth jump e balzi su una gamba. Valore orientativo.' },
  }),
  ex('pogo_jump', 'Pogo (saltelli di caviglia)', 'pliometria', 'jump', {
    aliases: ['Pogo jump', 'Pogos', 'Saltelli sulle punte'], capacita: 'Rigidità e reattività di caviglia e piede', measure: 'reps', level: 1,
    muscoli: 'Polpacci (gastrocnemio e soleo), tendine d\'Achille, muscoli del piede',
    instructions: 'In piedi, ginocchia quasi tese. Saltella sul posto sul davanti del piede con contatti brevi e rapidi, come una molla, usando soprattutto le caviglie; braccia rilassate e busto alto.',
    errors: 'Piegare molto le ginocchia (diventa un salto normale), atterrare sui talloni, contatti lunghi e pesanti.', stop: STOP_LAND,
    progress: ['single_leg_hop_hold', 'depth_jump'], equivalents: ['single_leg_calf_raise'],
    caution: 'Contatti leggeri ma numerosi: se compare fastidio al tendine d\'Achille o allo stinco, interrompi.',
    ruolo: 'potenza',
    proposta: { sets: 2, repsMin: 8, repsMax: 10, rpe: null, restSec: 90, fonte: 'orientativo', nota: 'Pliometria di bassa intensità per caviglia e piede, all\'inizio della seduta. Gli esempi di World Rugby riportati in docs/kit/04 usano 3 × 10 per atleti avanzati: qui si parte da 2 serie. Valore orientativo.' },
  }),
  ex('decel_stick', 'Frenata da corsa (decelerazione)', 'pliometria', 'decel', {
    aliases: ['Deceleration drill', 'Sprint e frenata', 'Stop and stick'], capacita: 'Frenata e controllo della decelerazione', measure: 'reps', level: 2,
    muscoli: 'Quadricipiti (in frenata), glutei, ischiocrurali, polpacci, stabilizzatori del tronco',
    instructions: 'Corri 5–10 metri accelerando, poi frena in 2–3 passi abbassando il baricentro, con busto leggermente avanti e piedi alla larghezza delle anche; fermati e tieni la posizione due secondi. Ogni frenata è una ripetizione.',
    errors: 'Frenare su una gamba tesa, busto all\'indietro, ginocchio che cede verso l\'interno, fermarsi in troppi passi piccoli.', stop: STOP_LAND,
    regress: ['drop_landing'], progress: ['lateral_bound'], equivalents: ['drop_landing'],
    caution: 'Serve spazio libero e un fondo che non scivoli. Prepara a frenare, ma non sostituisce frenate e tagli in campo.',
    ruolo: 'potenza',
    proposta: { sets: 3, repsMin: 3, repsMax: 4, rpe: null, restSec: 120, fonte: 'orientativo', nota: 'Le ricerche dell\'utente non hanno trovato dosaggi per la decelerazione (docs/kit/04): poche frenate di qualità, a inizio seduta, con recupero completo. Valore orientativo.' },
  }),
  ex('cod_shuttle', 'Navetta con cambi di direzione', 'pliometria', 'decel', {
    aliases: ['Shuttle run', 'Navetta 5-10-5', 'Cambi di direzione'], capacita: 'Frenata, cambio di direzione e ripartenza', measure: 'reps', level: 2,
    muscoli: 'Quadricipiti (in frenata), glutei, adduttori, ischiocrurali, polpacci',
    instructions: 'Tra tre coni (per esempio a 5 metri l\'uno dall\'altro) corri al massimo, frena, tocca la linea con la mano e riparti nell\'altra direzione: 5, 10 e 5 metri. Ogni navetta è una ripetizione; tra una e l\'altra recupera camminando finché ti senti fresco, cambiando ogni volta il lato da cui giri.',
    errors: 'Frenare su una gamba tesa, girare in piedi senza abbassare il baricentro, accorciare il recupero (diventa condizionamento), girare sempre dallo stesso lato.',
    stop: STOP_LAND, regress: ['decel_stick'], equivalents: ['decel_stick'],
    caution: 'Serve un fondo che non scivoli e un riscaldamento completo. Prepara ai cambi di direzione, ma non sostituisce quelli in campo.',
    ruolo: 'potenza',
    proposta: { sets: 4, repsMin: 1, repsMax: 1, rpe: null, restSec: 120, fonte: 'orientativo', nota: 'Le ricerche dell\'utente non hanno trovato dosaggi per il cambio di direzione (docs/kit/04): poche navette al massimo, a inizio seduta, una per serie con recupero completo. Con recuperi brevi diventa condizionamento. Valore orientativo.' },
  }),
  ex('tuck_jump', 'Tuck jump (salto raccolto)', 'pliometria', 'jump', {
    aliases: ['Tuck jump', 'Salto con ginocchia al petto'], capacita: 'Reattività e potenza verticale', measure: 'reps', level: 2,
    muscoli: 'Quadricipiti, glutei, polpacci, flessori dell\'anca, muscoli del tronco',
    instructions: 'Salta in verticale portando le ginocchia verso il petto, atterra sul davanti del piede con le ginocchia morbide e in linea con i piedi e risalta subito. Ogni salto è una ripetizione: fermati quando l\'altezza cala.',
    errors: 'Ginocchia che cadono verso l\'interno all\'atterraggio, atterraggio rumoroso, busto che si piega per avvicinare le ginocchia invece di salire.',
    stop: STOP_LAND, regress: ['cmj'], equivalents: ['cmj', 'box_jump'],
    caution: 'Salti ripetuti senza pausa: prima impara ad atterrare bene con i salti singoli.',
    ruolo: 'potenza',
    proposta: { sets: 3, repsMin: 4, repsMax: 5, rpe: null, restSec: 90, fonte: 'orientativo', nota: 'Salti ripetuti, prima del lavoro pesante: pochi contatti di qualità con recupero lungo (MB8: poche ripetizioni, recuperi lunghi). Valore orientativo.' },
  }),
  ex('split_jump', 'Affondi saltati', 'pliometria', 'jump', {
    aliases: ['Split jump', 'Jumping lunge', 'Affondi in salto'], capacita: 'Potenza verticale con le gambe sfalsate', measure: 'reps', level: 2,
    muscoli: 'Quadricipiti, glutei, polpacci, adduttori',
    instructions: 'In posizione di affondo, salta in alto e scambia le gambe in volo; atterra di nuovo in affondo, ginocchio davanti sopra il piede, e risalta. Ogni atterraggio è una ripetizione: alterni le gambe, così i due lati lavorano allo stesso modo.',
    errors: 'Ginocchio davanti che cade verso l\'interno, ginocchio dietro che sbatte a terra, passo troppo corto, busto che si piega in avanti.',
    stop: STOP_LAND, regress: ['squat_jump'], equivalents: ['squat_jump', 'cmj'],
    caution: 'Introducilo dopo gli affondi con il carico e i salti a due gambe.',
    ruolo: 'potenza',
    proposta: { sets: 3, repsMin: 4, repsMax: 6, rpe: null, restSec: 90, fonte: 'orientativo', nota: 'Potenza su gambe sfalsate, prima del lavoro pesante, contando ogni atterraggio (metà per gamba): pochi contatti, recupero lungo (MB8). Valore orientativo.' },
  }),
  ex('power_skip', 'Skip in potenza (power skip)', 'pliometria', 'jump', {
    aliases: ['Power skip', 'Skip alto'], capacita: 'Spinta verticale di una gamba con il braccio opposto', measure: 'reps', level: 1,
    muscoli: 'Glutei, polpacci, quadricipiti, flessori dell\'anca',
    instructions: 'Con un saltello, spingi forte da una gamba verso l\'alto portando su il ginocchio opposto e il braccio della gamba che spinge; atterra sulla stessa gamba e passa all\'altra. Ogni spinta è una ripetizione, alternando le gambe su 15–20 metri.',
    errors: 'Spingere in avanti invece che in alto, braccia ferme, atterraggio sul tallone.',
    stop: STOP_LAND, progress: ['bounding'], equivalents: ['pogo_jump', 'cmj'],
    caution: 'Bassa intensità: va bene anche nel riscaldamento prima dei salti.',
    ruolo: 'potenza',
    proposta: { sets: 3, repsMin: 6, repsMax: 6, rpe: null, restSec: 90, fonte: 'orientativo', nota: 'Pliometria di bassa intensità a inizio seduta, contando ogni spinta (metà per gamba). Valore orientativo.' },
  }),
  ex('skater_jump', 'Skater (balzi laterali alternati)', 'pliometria', 'jump', {
    aliases: ['Skater jump', 'Skater bound', 'Pattinatore'], capacita: 'Spinta e frenata nel piano laterale', plane: 'frontale', measure: 'reps', level: 2,
    muscoli: 'Glutei (soprattutto il medio), quadricipiti, adduttori, polpacci, stabilizzatori della caviglia',
    instructions: 'Spingi di lato da una gamba e atterra sull\'altra come un pattinatore, frenando con anca e ginocchio; dall\'atterraggio spingi subito dall\'altra parte. Ogni atterraggio è una ripetizione: alterni le gambe, così i due lati lavorano allo stesso modo.',
    errors: 'Ginocchio che cede verso l\'interno, atterraggio rigido, busto che cade di lato, balzi corti e frettolosi.',
    stop: STOP_LAND, regress: ['lateral_bound'], equivalents: ['lateral_bound'],
    caution: 'Prima impara il balzo laterale con stabilizzazione (con la pausa), poi rendilo continuo.',
    ruolo: 'potenza',
    proposta: { sets: 3, repsMin: 4, repsMax: 6, rpe: null, restSec: 90, fonte: 'orientativo', nota: 'Potenza e frenata laterali, a inizio seduta, contando ogni atterraggio (metà per lato): pochi contatti, recupero lungo (MB8). Valore orientativo.' },
  }),
  ex('acceleration_sprint', 'Sprint di accelerazione', 'potenza', 'sprint', {
    aliases: ['Acceleration sprint', 'Partenze', 'Sprint brevi'], capacita: 'Accelerazione nei primi metri', measure: 'reps', level: 1,
    muscoli: 'Glutei, ischiocrurali, quadricipiti, polpacci, flessori dell\'anca',
    instructions: 'Su un tratto di 10–20 metri, parti da fermo (in piedi o da tre appoggi) e accelera al massimo; poi rallenta con calma oltre la linea. Torna camminando e riparti solo quando ti senti completamente recuperato. Ogni sprint è una serie da una ripetizione, così il recupero del timer è quello completo.',
    errors: 'Partire senza riscaldamento, accorciare il recupero (diventa condizionamento), frenare di colpo sulla linea, correre al 90% invece che al massimo.',
    stop: 'Interrompi se la velocità cala chiaramente o compare un dolore improvviso dietro la coscia.',
    progress: ['repeated_sprint'], equivalents: ['sled_push'],
    caution: 'Si fa su campo o pista, dopo un riscaldamento completo, da freschi e a inizio seduta. Gli allenamenti di Ultimate hanno già molti sprint, ma di rado al massimo e con recupero completo.',
    ruolo: 'potenza',
    proposta: { sets: 4, repsMin: 1, repsMax: 1, rpe: null, restSec: 120, fonte: 'orientativo', nota: 'Per la priorità velocità: l\'accelerazione migliora correndo veloce, con o senza slittino (docs/kit/07, MB52). 4–6 sprint brevi al massimo, uno per serie, con circa 2 minuti di recupero completo. La dose non viene dalle ricerche: valore orientativo.' },
  }),
  ex('trap_bar_jump', 'Salto con trap bar', 'potenza', 'jump', {
    aliases: ['Trap bar jump'], capacita: 'Potenza dell\'anca', equipment: ['trap-bar'], level: 2,
    instructions: 'Con un carico leggero, salta in verticale con la trap bar tenuta lungo i fianchi; atterra morbido.',
    errors: 'Carico troppo alto (si perde velocità), atterraggio rigido.', stop: STOP_LAND, equivalents: ['kb_swing', 'squat_jump'],
  }),
  ex('kb_swing', 'Kettlebell swing', 'potenza', 'hinge', {
    capacita: 'Potenza dell\'anca', equipment: ['kettlebell'], level: 1,
    instructions: 'Spingi il bacino indietro e poi in avanti con uno scatto d\'anca: la kettlebell sale per slancio, non con le braccia.',
    errors: 'Sollevare con le braccia, schiena arrotondata, squat al posto dell\'hinge.', stop: STOP_GEN, equivalents: ['trap_bar_jump'],
  }),
  ex('medball_rotational_throw', 'Lancio rotatorio con palla medica', 'potenza', 'rotation', {
    aliases: ['Med-ball rotational throw'], capacita: 'Potenza rotazionale', laterality: 'unilaterale', plane: 'trasversale', equipment: ['palla-medica'], level: 1,
    instructions: 'Ruota da piedi e anche, non solo dalle braccia, e lancia la palla contro un muro; recupera la palla e ripeti.',
    errors: 'Solo braccia, piedi fermi, palla troppo pesante.', stop: STOP_GEN, equivalents: ['medball_scoop_toss'],
    caution: 'Capacità complementare: non è dimostrato che migliori da sola il lancio del disco.',
  }),
  ex('medball_scoop_toss', 'Scoop toss con palla medica', 'potenza', 'rotation', {
    capacita: 'Potenza rotazionale e dell\'anca', laterality: 'unilaterale', plane: 'trasversale', equipment: ['palla-medica'], level: 1,
    instructions: 'Dal basso, spingi con le gambe e ruota il busto lanciando la palla in alto e di lato.',
    errors: 'Solo braccia, schiena inarcata.', stop: STOP_GEN, equivalents: ['medball_rotational_throw'],
    caution: 'Capacità complementare: non promette un miglior lancio del disco.',
  }),
  ex('hang_power_clean', 'Hang power clean', 'potenza', 'hinge', {
    aliases: ['Girata dalle ginocchia'], capacita: 'Potenza dell\'anca', equipment: ['bilanciere'], level: 3,
    instructions: 'Dal bilanciere all\'altezza delle ginocchia, estendi con forza anche, ginocchia e caviglie e porta il bilanciere sulle spalle.',
    errors: 'Tirare con le braccia troppo presto, schiena inarcata.', stop: STOP_GEN, equivalents: ['trap_bar_jump', 'kb_swing'],
    caution: 'Richiede istruzione tecnica: i derivati olimpici non sono indispensabili.',
  }),
  ex('push_press', 'Push press', 'potenza', 'push', {
    aliases: ['Spinta con slancio'], capacita: 'Potenza di gambe e spalle in spinta verticale', equipment: ['bilanciere', 'rack'], level: 3,
    muscoli: 'Quadricipiti, glutei, deltoidi, tricipiti, tronco',
    instructions: 'Bilanciere appoggiato davanti alle spalle. Piega leggermente le ginocchia e spingi in alto con le gambe in modo esplosivo, finendo la spinta con le braccia fino a bloccare il bilanciere sopra la testa; riportalo alle spalle con controllo.',
    errors: 'Piegarsi troppo (diventa uno squat), inarcare la schiena, spingere solo con le braccia, gomiti bassi.', stop: STOP_GEN,
    regress: ['db_shoulder_press', 'landmine_press'], equivalents: ['hang_power_clean'],
    caution: 'Richiede spalle che tollerano il lavoro sopra la testa e una tecnica appresa: non è indispensabile.',
    gruppo: 'corpo-intero', ruolo: 'potenza',
    proposta: { sets: 3, repsMin: 3, repsMax: 5, rpe: 7, restSec: 150, fonte: 'orientativo', nota: 'Derivato olimpico per la spinta (citato in docs/kit/01): poche ripetizioni veloci, mai a cedimento, al massimo 24 in tutto come per la potenza (MB32). Valore orientativo.' },
  }),
  // ---- Core
  ex('pallof_press', 'Pallof press', 'core', 'anti-rotation', {
    capacita: 'Anti-rotazione', laterality: 'unilaterale', equipment: ['cavo', 'banda'], level: 1,
    instructions: 'Di lato rispetto al cavo, spingi le mani davanti al petto e resisti alla rotazione del busto.',
    errors: 'Busto che ruota, bacino che si sposta.', stop: STOP_GEN, equivalents: ['bird_dog'],
  }),
  ex('dead_bug', 'Dead bug', 'core', 'anti-extension', {
    capacita: 'Anti-estensione', measure: 'reps', level: 1,
    instructions: 'Supino con la zona lombare a contatto con il pavimento; allunga braccio e gamba opposti senza perdere il contatto.',
    errors: 'Zona lombare che si stacca, movimenti troppo veloci.', stop: STOP_GEN, progress: ['ab_rollout'], equivalents: ['bird_dog'],
  }),
  ex('bird_dog', 'Bird dog', 'core', 'anti-rotation', {
    capacita: 'Controllo del tronco', measure: 'reps', level: 1,
    instructions: 'In quadrupedia estendi braccio e gamba opposti tenendo il busto fermo.',
    errors: 'Bacino che ruota, schiena inarcata.', stop: STOP_GEN, equivalents: ['dead_bug', 'pallof_press'],
  }),
  ex('side_plank', 'Plank laterale', 'core', 'lateral-core', {
    aliases: ['Side plank'], capacita: 'Anti-flessione laterale', laterality: 'unilaterale', plane: 'frontale', measure: 'time', level: 1,
    instructions: 'Appoggio su un avambraccio, corpo in linea retta; tieni la posizione senza far cedere il bacino.',
    errors: 'Bacino che cade, spalla che sale.', stop: STOP_GEN, equivalents: ['suitcase_carry'],
  }),
  ex('ab_rollout', 'Rollout con ruota', 'core', 'anti-extension', {
    aliases: ['Ab wheel'], capacita: 'Anti-estensione', measure: 'reps', equipment: ['ruota'], level: 3,
    instructions: 'In ginocchio, fai scorrere la ruota in avanti restando compatto, poi richiama il busto senza inarcare la zona lombare.',
    errors: 'Zona lombare che cede, escursione troppo ampia.', stop: STOP_GEN, regress: ['dead_bug'], equivalents: ['dead_bug'],
  }),
  ex('suitcase_carry', 'Suitcase carry', 'core', 'carry', {
    aliases: ['Trasporto con un manubrio'], capacita: 'Anti-flessione laterale', measure: 'kg_time', laterality: 'unilaterale', plane: 'frontale', equipment: ['manubri', 'kettlebell'], level: 1,
    instructions: 'Cammina eretto con un peso da un solo lato, senza inclinare il busto.',
    errors: 'Busto inclinato verso il peso, spalla alzata.', stop: STOP_GEN, equivalents: ['side_plank', 'farmer_carry'],
  }),
  ex('farmer_carry', 'Farmer carry', 'core', 'carry', {
    aliases: ['Trasporto con due pesi'], capacita: 'Robustezza del tronco e presa', measure: 'kg_time', equipment: ['manubri', 'kettlebell', 'trap-bar'], level: 1,
    instructions: 'Cammina eretto tenendo un peso per mano, con spalle basse e passo regolare.',
    errors: 'Spalle verso le orecchie, passi troppo corti.', stop: STOP_GEN, equivalents: ['suitcase_carry'],
  }),
  ex('cable_chop', 'Chop con cavo', 'core', 'rotation', {
    capacita: 'Rotazione controllata', laterality: 'unilaterale', plane: 'trasversale', equipment: ['cavo', 'banda'], level: 2,
    instructions: 'Tira il cavo in diagonale dall\'alto verso il basso ruotando il busto e i fianchi insieme.',
    errors: 'Solo braccia, bacino fermo.', stop: STOP_GEN, equivalents: ['landmine_rotation'],
  }),
  ex('landmine_rotation', 'Rotazione con landmine', 'core', 'rotation', {
    capacita: 'Rotazione controllata', laterality: 'unilaterale', plane: 'trasversale', equipment: ['landmine', 'bilanciere'], level: 2,
    instructions: 'In piedi, porta l\'estremità del bilanciere da un lato all\'altro ruotando busto e fianchi.',
    errors: 'Solo braccia, ginocchia bloccate.', stop: STOP_GEN, equivalents: ['cable_chop'],
  }),
  ex('hanging_knee_raise', 'Sollevamento ginocchia alla sbarra', 'core', 'flexion', {
    capacita: 'Controllo del tronco', measure: 'reps', equipment: ['sbarra'], level: 2,
    instructions: 'In sospensione, porta le ginocchia verso il petto senza dondolare e scendi con controllo.',
    errors: 'Dondolio, slancio dalle gambe.', stop: STOP_GEN, regress: ['crunch'], progress: ['hanging_leg_raise'], equivalents: ['cable_crunch'],
  }),
  // ---- Prevenzione
  ex('nordic_curl', 'Nordic hamstring curl', 'prevenzione', 'hamstring', {
    aliases: ['Nordic'], capacita: 'Forza eccentrica degli ischiocrurali', measure: 'reps', level: 3,
    instructions: 'In ginocchio con le caviglie bloccate, scendi in avanti frenando il più a lungo possibile con gli ischiocrurali.',
    errors: 'Bacino che si piega in avanti, discesa senza controllo.', stop: STOP_GEN, regress: ['leg_curl', 'rdl'], equivalents: ['leg_curl'],
    caution: 'Da introdurre gradualmente: provoca molto affaticamento muscolare nei primi giorni.',
  }),
  ex('leg_curl', 'Leg curl', 'prevenzione', 'hamstring', {
    capacita: 'Forza degli ischiocrurali', equipment: ['macchina'], level: 1,
    instructions: 'Piega le ginocchia portando i talloni verso i glutei e torna con controllo.',
    errors: 'Bacino che si solleva, movimenti troppo veloci.', stop: STOP_GEN, progress: ['nordic_curl'], equivalents: ['nordic_curl', 'rdl'],
  }),
  ex('swiss_ball_leg_curl', 'Leg curl con fitball', 'prevenzione', 'hamstring', {
    aliases: ['Swiss ball leg curl', 'Stability ball hamstring curl', 'Leg curl con palla'], capacita: 'Forza degli ischiocrurali con il bacino sollevato', measure: 'reps', equipment: ['fitball'], level: 1,
    muscoli: 'Ischiocrurali, glutei, muscoli del tronco',
    instructions: 'Supino, talloni sulla fitball e braccia a terra. Solleva il bacino fino ad allineare spalle, anche e ginocchia, poi porta la palla verso di te piegando le ginocchia senza far scendere il bacino e torna lentamente. Quando è facile, fallo con una gamba sola.',
    errors: 'Bacino che scende durante la flessione, ritorno veloce e senza controllo, spinta con la zona lombare.',
    stop: 'Interrompi se compare un crampo o un dolore dietro la coscia.',
    progress: ['nordic_curl'], equivalents: ['leg_curl', 'nordic_curl'],
    caution: 'Utile dove non c\'è la macchina del leg curl; il ritorno lento (fase eccentrica) è la parte più importante.',
    proposta: { sets: 3, repsMin: 8, repsMax: 12, rpe: 8, restSec: 60, fonte: 'orientativo', nota: 'Ischiocrurali senza macchina, a fine seduta, in alternativa al leg curl o come preparazione al nordic curl. Valore orientativo.' },
  }),
  ex('copenhagen_plank', 'Copenhagen plank', 'prevenzione', 'adductor', {
    capacita: 'Forza degli adduttori', laterality: 'unilaterale', plane: 'frontale', measure: 'time', equipment: ['panca'], level: 2,
    instructions: 'In plank laterale con la gamba alta appoggiata su una panca; solleva il bacino mantenendo il corpo allineato.',
    errors: 'Bacino che cade, busto che ruota.', stop: STOP_GEN, regress: ['copenhagen_adduction'], equivalents: ['copenhagen_adduction', 'lateral_lunge'],
  }),
  ex('copenhagen_adduction', 'Copenhagen adduction', 'prevenzione', 'adductor', {
    capacita: 'Forza degli adduttori', laterality: 'unilaterale', plane: 'frontale', measure: 'reps', equipment: ['panca'], level: 2,
    instructions: 'In plank laterale con la gamba alta su una panca, alza e abbassa la gamba bassa avvicinandola alla panca.',
    errors: 'Bacino che cade, movimento a scatti.', stop: STOP_GEN, progress: ['copenhagen_plank'], equivalents: ['copenhagen_plank'],
  }),
  ex('band_external_rotation', 'Extrarotazione con elastico', 'prevenzione', 'shoulder', {
    capacita: 'Robustezza della cuffia dei rotatori', laterality: 'unilaterale', measure: 'reps', equipment: ['banda'], level: 1,
    instructions: 'Gomito al fianco a 90°; ruota l\'avambraccio verso l\'esterno lentamente e torna con controllo.',
    errors: 'Gomito che si stacca dal fianco, elastico troppo forte.', stop: STOP_GEN, equivalents: ['face_pull', 'prone_ytw'],
  }),
  ex('prone_ytw', 'Y-T-W da prono', 'prevenzione', 'shoulder', {
    aliases: ['Prone Y-T-W'], capacita: 'Controllo scapolare', measure: 'reps', level: 1,
    instructions: 'A pancia in giù, solleva le braccia disegnando una Y, una T e una W con le scapole attive.',
    errors: 'Collo teso, schiena inarcata.', stop: STOP_GEN, equivalents: ['face_pull'],
  }),
  ex('serratus_wall_slide', 'Serratus wall slide', 'prevenzione', 'shoulder', {
    capacita: 'Controllo scapolare', measure: 'reps', level: 1,
    instructions: 'Avambracci contro il muro, fai scivolare le braccia verso l\'alto spingendo il muro lontano da te.',
    errors: 'Schiena inarcata, spalle verso le orecchie.', stop: STOP_GEN, equivalents: ['pushup_plus'],
  }),
  ex('pushup_plus', 'Push-up plus', 'prevenzione', 'shoulder', {
    capacita: 'Controllo scapolare', measure: 'reps', level: 1,
    instructions: 'In posizione di piegamento, a braccia tese spingi il pavimento allontanando le scapole.',
    errors: 'Gomiti che si piegano, schiena che cede.', stop: STOP_GEN, equivalents: ['serratus_wall_slide'],
  }),
  ex('step_down_controlled', 'Step-down controllato', 'prevenzione', 'knee', {
    capacita: 'Controllo del ginocchio in discesa', laterality: 'unilaterale', measure: 'reps', equipment: ['box'], level: 1,
    instructions: 'Su un box, scendi lentamente con una gamba toccando il suolo con il tallone dell\'altra, poi risali.',
    errors: 'Ginocchio che cede all\'interno, discesa veloce.', stop: STOP_GEN, progress: ['lateral_step_up'], equivalents: ['step_up'],
  }),
  ex('single_leg_balance', 'Equilibrio su una gamba', 'prevenzione', 'balance', {
    aliases: ['Single-leg balance', 'Propriocezione della caviglia'], capacita: 'Equilibrio e controllo della caviglia', laterality: 'unilaterale', measure: 'time', level: 1,
    muscoli: 'Muscoli della caviglia e del piede (peronieri, tibiali, polpacci), glutei e stabilizzatori dell\'anca',
    instructions: 'In piedi su una gamba, ginocchio leggermente piegato, resta in equilibrio. Quando diventa facile, rendilo più difficile un passo alla volta: occhi chiusi, braccia che si muovono, un compagno che ti lancia il disco, un cuscino morbido o un salto prima della tenuta. Ogni tenuta è una serie per lato.',
    errors: 'Ginocchio bloccato teso, anca che cade di lato, piede che rotola verso l\'esterno, passare alla variante difficile prima di controllare quella facile.',
    stop: 'Appoggia l\'altro piede se perdi il controllo; interrompi se compare dolore alla caviglia.',
    progress: ['single_leg_hop_hold'],
    caution: 'Va bene anche a inizio seduta o come parte del riscaldamento: richiede pochi minuti e nessuna fatica. Le prove di efficacia sugli infortuni vengono dal calcio (MB53).',
    proposta: { sets: 2, durationMin: 20, durationMax: 30, rpe: null, restSec: 15, fonte: 'orientativo', nota: 'Prevenzione per la caviglia, una o due volte a settimana, a inizio seduta: nel calcio gli esercizi di equilibrio riducono le distorsioni (docs/kit/07, MB53). La dose non viene dalle ricerche: valore orientativo.' },
  }),
  // ---- Mobilità
  ex('hip_9090', '90/90 hip switch', 'mobilita', 'mobility', {
    capacita: 'Mobilità dell\'anca', measure: 'reps', level: 1,
    instructions: 'Seduto a terra con le gambe a 90°, ruota le ginocchia da un lato all\'altro mantenendo il busto eretto.',
    errors: 'Busto che cade, movimento forzato.', stop: 'Fermati se senti dolore o tensione eccessiva.', equivalents: ['deep_squat_hold'],
  }),
  ex('deep_squat_hold', 'Squat profondo in tenuta', 'mobilita', 'mobility', {
    capacita: 'Mobilità di anca e caviglia', measure: 'time', level: 1,
    instructions: 'Scendi in uno squat profondo e resta in posizione respirando, con i talloni a terra.',
    errors: 'Talloni che si staccano, schiena arrotondata.', stop: 'Fermati se senti dolore.', equivalents: ['hip_9090'],
  }),
  // ---- Condizionamento
  ex('sled_push', 'Spinta con slittino', 'condizionamento', 'conditioning', {
    aliases: ['Sled push'], capacita: 'Potenza in accelerazione', measure: 'kg_time', equipment: ['sled'], level: 1,
    instructions: 'Busto inclinato, braccia tese sul slittino; spingi con passi potenti per la distanza scelta.',
    errors: 'Busto troppo eretto, passi corti.', stop: STOP_GEN,
  }),
  ex('repeated_sprint', 'Sprint ripetuti', 'condizionamento', 'conditioning', {
    aliases: ['Repeated sprint', 'Ripetute brevi'], capacita: 'Capacità di ripetere sprint (gioco intermittente)', measure: 'reps', level: 2,
    muscoli: 'Glutei, ischiocrurali, quadricipiti, polpacci; sistema cardiovascolare',
    instructions: 'Su un tratto di 20–30 metri, fai uno sprint al massimo, torna camminando o corricchiando e riparti dopo circa 20–30 secondi. Ogni sprint è una ripetizione; tra una serie e l\'altra recupera completamente.',
    errors: 'Partire senza riscaldamento, continuare quando la velocità cala molto, accorciare i recuperi fino a correre piano.', stop: 'Interrompi se la velocità cala molto o compare un dolore muscolare improvviso (soprattutto dietro la coscia).',
    equivalents: ['sled_push'],
    caution: 'Si fa su campo o pista, dopo un riscaldamento completo. Non sostituisce l\'allenamento di Ultimate, che ha già molti sprint.',
    ruolo: 'complementare',
    proposta: { sets: 2, repsMin: 5, repsMax: 6, rpe: 9, restSec: 180, fonte: 'orientativo', nota: 'L\'Ultimate alterna sprint e recuperi brevi (docs/kit/05, Krustrup e Mohr 2015). Solo se il campo non basta già: 2 serie da 5–6 sprint. Valore orientativo.' },
  }),
  // ---- Tenute d'integrazione (0.57): si aggiungono a mano o su proposta, mai scelte dalla creazione; non contano nel volume
  ex('iso_pin_squat', 'Spinta contro i fermi nello squat', 'forza', 'squat', {
    aliases: ['Pin squat isometrico', 'Squat isometrico contro i fermi'], capacita: 'Forza all\'altezza in cui ti blocchi', measure: 'time',
    equipment: ['bilanciere', 'rack'], level: 3, muscoli: 'Quadricipiti, glutei, adduttori, tronco',
    instructions: 'Metti i fermi del rack sopra il bilanciere, all\'altezza dello squat che vuoi allenare. Entra sotto, fai il respiro, contrai il tronco e spingi verso l\'alto contro i fermi: arriva quasi al massimo in un secondo e resta lì. Il bilanciere non si muove.',
    errors: 'Strappare di colpo, schiena che si inarca, fermi non bloccati o ad altezze diverse.',
    stop: 'Interrompi se la schiena perde la posizione, se i fermi si muovono o se senti dolore a ginocchia, anche o schiena.',
    equivalents: ['back_squat'], regress: ['goblet_squat'],
    caution: 'Serve un rack solido con fermi bloccati. Si aggiunge allo squat in movimento, non lo sostituisce.',
    soloSuProposta: true,
    proposta: { sets: 4, durationMin: 3, durationMax: 5, rpe: 9, restSec: 150, fonte: 'orientativo', tenuta: { scopo: 'punto-debole' }, nota: 'Spinta quasi massimale di 3–5 s, 3–5 serie con 2–3 minuti di pausa. Il guadagno si vede soprattutto vicino all\'angolo scelto: quanto passi allo squat intero è incerto (docs/kit/08, MB59).' },
  }),
  ex('iso_pin_press', 'Spinta contro i fermi in panca', 'forza', 'push', {
    aliases: ['Pin press isometrico', 'Panca isometrica contro i fermi'], capacita: 'Forza all\'altezza in cui ti blocchi', measure: 'time',
    equipment: ['bilanciere', 'rack', 'panca'], level: 3, muscoli: 'Pettorali, tricipiti, deltoidi anteriori',
    instructions: 'Panca dentro il rack, fermi sopra il bilanciere all\'altezza in cui di solito ti blocchi. Scapole chiuse e piedi a terra, spingi contro i fermi: arriva quasi al massimo in un secondo e resta lì. Il bilanciere non si muove.',
    errors: 'Glutei che si staccano dalla panca, strappare di colpo, fermi non bloccati.',
    stop: 'Interrompi se le spalle perdono la posizione, se i fermi si muovono o se senti dolore a spalle, gomiti o polsi.',
    equivalents: ['barbell_bench_press'], regress: ['db_bench_press'],
    caution: 'Serve un rack solido con fermi bloccati. Si aggiunge alla panca in movimento, non la sostituisce.',
    soloSuProposta: true,
    proposta: { sets: 4, durationMin: 3, durationMax: 5, rpe: 9, restSec: 150, fonte: 'orientativo', tenuta: { scopo: 'punto-debole' }, nota: 'Spinta quasi massimale di 3–5 s, 3–5 serie con 2–3 minuti di pausa, all\'altezza in cui ti blocchi (docs/kit/08, MB59).' },
  }),
  ex('iso_pin_pull', 'Tirata contro i fermi nello stacco', 'forza', 'hinge', {
    aliases: ['Stacco isometrico', 'Rack pull isometrico'], capacita: 'Forza all\'altezza in cui ti blocchi', measure: 'time',
    equipment: ['bilanciere', 'rack'], level: 3, muscoli: 'Glutei, ischiocrurali, erettori della schiena, presa',
    instructions: 'Fermi del rack sopra il bilanciere, all\'altezza dello stacco che vuoi allenare. Afferra, porta la schiena in posizione neutra e tira verso l\'alto contro i fermi: aumenta la forza in un secondo e resta lì. Il bilanciere non si muove.',
    errors: 'Schiena che si arrotonda, dare uno strappo con le braccia piegate, fermi non bloccati.',
    stop: 'Interrompi se la schiena si arrotonda, se i fermi si muovono o se senti dolore alla schiena.',
    equivalents: ['deadlift'], regress: ['rdl'],
    caution: 'Serve un rack solido con fermi bloccati. Si aggiunge allo stacco in movimento, non lo sostituisce.',
    soloSuProposta: true,
    proposta: { sets: 4, durationMin: 3, durationMax: 5, rpe: 9, restSec: 150, fonte: 'orientativo', tenuta: { scopo: 'punto-debole' }, nota: 'Tirata quasi massimale di 3–5 s, 3–5 serie con 2–3 minuti di pausa, all\'altezza in cui ti blocchi (docs/kit/08, MB59).' },
  }),
  ex('iso_cocontraction_arm', 'Braccia: contrazioni senza carico', 'forza', 'curl', {
    aliases: ['Co-contrazione delle braccia', 'Isometria senza attrezzi'], capacita: 'Braccia senza attrezzi', measure: 'time',
    equipment: ['corpo-libero'], level: 1, muscoli: 'Bicipiti e tricipiti',
    instructions: 'Gomiti piegati ad angolo retto. Stringi insieme al massimo bicipiti e tricipiti, come se volessi piegare e stendere nello stesso momento: le braccia restano ferme. 4 secondi forti, 4 secondi di pausa, 10 volte.',
    errors: 'Trattenere il fiato, muovere il gomito, contrarre piano: conta lo sforzo massimo.',
    stop: 'Interrompi se compare dolore al gomito o se ti gira la testa per aver trattenuto il fiato.',
    caution: 'Utile quando non hai attrezzi; non sostituisce i pesi.',
    soloSuProposta: true,
    proposta: { sets: 3, durationMin: 76, durationMax: 76, rpe: 10, restSec: 90, fonte: 'orientativo', tenuta: { ritmo: { n: 10, su: 4, giu: 4 } }, nota: 'Nello studio sulle braccia: 5 serie da 10 contrazioni di 4 s, 3 volte a settimana per 12 settimane (docs/kit/08, MB60). Qui si parte da 3 serie.' },
  }),
  ex('iso_bracing', 'Addome: contrazione massima senza carico', 'core', 'anti-extension', {
    aliases: ['Bracing', 'Irrigidire l\'addome'], capacita: 'Forza del tronco senza attrezzi', measure: 'time',
    equipment: ['corpo-libero'], level: 1, muscoli: 'Addome e obliqui',
    instructions: 'In piedi o seduto, irrigidisci l\'addome al massimo, come se dovessi ricevere un colpo, senza piegare il busto. 2 secondi forti, 2 secondi di pausa, 10 volte. Continua a respirare.',
    errors: 'Trattenere il fiato, piegare il busto, tirare solo in dentro la pancia.',
    stop: 'Interrompi se ti gira la testa o se compare dolore alla schiena o all\'inguine.',
    caution: 'Utile quando non hai attrezzi; non sostituisce il lavoro del core in movimento.',
    soloSuProposta: true,
    proposta: { sets: 3, durationMin: 38, durationMax: 38, rpe: 10, restSec: 60, fonte: 'orientativo', tenuta: { ritmo: { n: 10, su: 2, giu: 2 } }, nota: 'Nello studio sull\'addome: 5 serie da 10 contrazioni di 2 s, 3 volte a settimana per 8 settimane (docs/kit/08, MB60). Qui si parte da 3 serie.' },
  }),
];

// Video curati (core/videoCurati.js): una copia per esercizio, così nessuna modifica li condivide per errore.
for (const e of CATALOGO) e.videos = (VIDEO_CURATI[e.id] || []).map((v) => ({ ...v }));

CATALOGO.push(...ESERCIZI_GENERALI.map((g) => { const { id, name, categoria, pattern, ...resto } = g; return ex(id, name, categoria, pattern, { ambito: 'generale', ...resto }); }));
// ogni proposta dice da dove viene: nel nucleo dal documento (o orientativa), negli esercizi generali sempre orientativa
// «Quando fermarsi» specifico per esercizio (0.42.0) al posto della frase generica
for (const e of CATALOGO) if (QUANDO_FERMARSI[e.id]) e.stop = QUANDO_FERMARSI[e.id];
for (const e of CATALOGO) if (e.proposta && !e.proposta.fonte) e.proposta = { ...e.proposta, fonte: 'orientativo' };

// I testi del catalogo citano i punti del documento di partenza con codici interni (MB6, docs/kit/07): all'utente
// non dicono nulla, quindi si tolgono al momento di mostrarli (il dato nel catalogo resta com'è).
export function senzaCodiciFonte(testo) {
  if (typeof testo !== 'string') return testo;
  const cod = 'MB\\d+(?:[, ]+MB\\d+)*';
  return testo
    .replace(new RegExp(` ?\\((?:citato in )?(?:docs/kit/\\d+)(?:,\\s*${cod})?\\)`, 'g'), '')
    .replace(new RegExp(` ?\\(${cod}\\)`, 'g'), '')
    .replace(new RegExp(`\\(${cod}:\\s*`, 'g'), '(')
    .replace(/\bMB\d+\b/g, 'il documento di partenza')
    .replace(/\(([^()]*?),\s*docs\/kit\/\d+(?:,\s*[^()]*?)?\)/g, '($1)')
    .replace(/\(docs\/kit\/\d+,\s*/g, '(')
    .replace(/\bin docs\/kit\/\d+/g, 'nei documenti di partenza')
    .replace(/\bdocs\/kit\/\d+/g, 'i documenti di partenza')
    .replace(/\s+([.,;])/g, '$1');
}

export const CATALOGO_MAP = new Map(CATALOGO.map((e) => [e.id, e]));

// Il catalogo è una base: l'utente può aggiungere esercizi propri (custom) e modificare
// link video, note o archiviare quelli del catalogo (override parziali).
export function mergeExercises(catalogo, docs) {
  const overrides = new Map();
  const custom = [];
  for (const d of docs) {
    if (d.override) overrides.set(d.id, d);
    else if (d.custom) custom.push(d);
  }
  const base = catalogo.map((e) => {
    const o = overrides.get(e.id);
    const merged = o ? { ...e, ...pickOverride(o) } : { ...e };
    // I link curati restano, tranne quelli che l'utente ha tolto (`videosHidden`); i suoi (`videos` dell'override) si aggiungono.
    if (o) {
      const nascosti = new Set(o.videosHidden || []);
      merged.videos = [...e.videos.filter((v) => !nascosti.has(v.url)), ...(o.videos || [])];
      merged.videosHidden = [...nascosti];
    }
    return { ...merged, source: 'catalogo', archived: !!o?.archived };
  });
  const mine = custom.map((c) => ({ ...defaultsCustom(), ...c, source: 'personale', archived: !!c.archived }));
  return [...base, ...mine];
}

const OVERRIDABLE = ['userNote', 'caution'];
function pickOverride(o) {
  const out = {};
  for (const k of OVERRIDABLE) if (k in o) out[k] = o[k];
  return out;
}

function defaultsCustom() {
  return ex('', '', 'forza', 'squat', {});
}

// URL di ricerca da usare quando non c'è un link curato: sempre valido, ma i risultati
// li sceglie l'utente (non è una garanzia di aver trovato il video giusto).
export function videoSearchUrl(exercise) {
  const q = `${exercise.name} come si esegue`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}

// Accetta solo link https: niente javascript:, data: ecc.
export function cleanVideoUrl(raw) {
  try {
    const u = new URL(String(raw).trim());
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

export function searchExercises(list, query) {
  const q = norm(query);
  if (!q) return list;
  return list.filter((e) => [e.name, ...(e.aliases || []), CATEGORIE[e.categoria] || '', PATTERN[e.pattern] || '', e.capacita || '', GRUPPI[e.gruppo] || '', e.muscoli || ''].some((t) => norm(t).includes(q)));
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
