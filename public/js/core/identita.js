// Scheda d'identità degli esercizi (0.53): i pochi attributi che servono a sceglierli per FUNZIONE e non per nome.
// Sono giudizi di chi ha compilato il catalogo (scelte applicate), non misure né risultati di ricerca: servono a scegliere e
// a spiegare, mai a vietare. Un esercizio personale non li ha: si ricava ciò che si può dal movimento, il resto resta «non noto».
//
//  - direzione: di dove si spinge o si tira. Prima «spinta» era una categoria sola e una scheda per la massa poteva uscire con
//    due spinte sopra la testa e nessuna panca;
//  - funzione: adatto come lavoro principale, di sviluppo (secondo esercizio) o di rifinitura (accessorio di fine seduta);
//  - allungato: il muscolo lavora caricato in posizione allungata (preferenza leggera per la massa; il resto è «non noto»);
//  - stabilità richiesta: alta dove l'equilibrio limita il carico (conta per chi inizia);
//  - fatica generale: alta negli esercizi che stancano tutto il corpo (conta nel secondo lavoro dello stesso tipo in settimana);
//  - ordine curato: a parità di tutto, un elenco scritto a mano per ogni posto. Il nome non decide mai.
// Dati puri.
import { CATALOGO } from './catalog.js';
import { monoarticolare } from './muscoli.js';

export const DIREZIONI = {
  'spinta-orizzontale': 'spinta orizzontale', 'spinta-inclinata': 'spinta inclinata', 'spinta-verticale': 'spinta sopra la testa',
  'tirata-orizzontale': 'tirata orizzontale (rematori)', 'tirata-verticale': 'tirata verticale (trazioni e lat machine)',
};

const DIREZIONE = {
  'spinta-orizzontale': ['barbell_bench_press', 'db_bench_press', 'chest_press_machine', 'push_up', 'incline_push_up', 'close_grip_bench', 'parallel_dips'],
  'spinta-inclinata': ['incline_db_press'],
  // il landmine press sta tra le due: allena soprattutto le spalle, quindi qui
  'spinta-verticale': ['overhead_press', 'db_shoulder_press', 'arnold_press', 'landmine_press', 'pike_push_up', 'push_press'],
  'tirata-orizzontale': ['barbell_row', 'chest_supported_row', 'seated_cable_row', 'one_arm_db_row', 'tbar_row', 'inverted_row'],
  'tirata-verticale': ['pull_up', 'chin_up', 'lat_pulldown', 'straight_arm_pulldown', 'db_pullover'],
};
const inverso = (gruppi) => new Map(Object.entries(gruppi).flatMap(([k, lista]) => lista.map((id) => [id, k])));
const DIREZIONE_DI = inverso(DIREZIONE);

export function direzioneDi(ex) {
  if (!ex) return null;
  if (DIREZIONE_DI.has(ex.id)) return DIREZIONE_DI.get(ex.id);
  if (ex.pattern === 'push') return ex.gruppo === 'spalle' ? 'spinta-verticale' : 'spinta-orizzontale';
  return null; // una tirata personale non dice da dove si tira: vale per tutti e due i posti
}

const PRINCIPALI = new Set(['back_squat', 'front_squat', 'goblet_squat', 'leg_press', 'trap_bar_deadlift', 'deadlift', 'sumo_deadlift', 'rdl',
  'bulgarian_split_squat', 'barbell_bench_press', 'db_bench_press', 'overhead_press', 'pull_up', 'chin_up', 'barbell_row']);
const RIFINITURA = new Set(['db_pullover', 'straight_arm_pulldown', 'shrug', 'glute_bridge', 'back_extension', 'bench_dips', 'incline_push_up']);
export function funzioneDi(ex) {
  if (!ex) return null;
  if (PRINCIPALI.has(ex.id)) return 'principale';
  if (RIFINITURA.has(ex.id) || (ex.categoria === 'forza' && monoarticolare(ex))) return 'rifinitura';
  return 'sviluppo';
}

// Di ripiego: utili quando manca altro, ma ripetere un esercizio migliore in un'altra seduta è meglio che aggiungerli.
const RIPIEGO = new Set(['bench_dips', 'triceps_kickback', 'concentration_curl', 'incline_push_up', 'swiss_ball_leg_curl']);
export const diRipiego = (ex) => RIPIEGO.has(ex?.id);

const ALLUNGATO = new Set(['rdl', 'single_leg_rdl', 'staggered_rdl', 'good_morning', 'incline_db_curl', 'overhead_triceps_ext', 'db_fly', 'db_pullover', 'standing_calf_raise', 'single_leg_calf_raise']);
export const allungato = (ex) => ALLUNGATO.has(ex?.id);

const INSTABILI = new Set(['bulgarian_split_squat', 'walking_lunge', 'single_leg_rdl', 'cossack_squat', 'single_leg_calf_raise']);
export const stabilitaRichiesta = (ex) => (INSTABILI.has(ex?.id) ? 'alta' : ex?.laterality === 'unilaterale' ? 'media' : 'bassa');

const FATICOSI = new Set(['back_squat', 'front_squat', 'trap_bar_deadlift', 'deadlift', 'sumo_deadlift', 'good_morning', 'hang_power_clean']);
export const faticaGenerale = (ex) => (FATICOSI.has(ex?.id) ? 'alta' : ex && monoarticolare(ex) ? 'bassa' : 'media');

// Ordine curato per posto (core/generatore.js, POSTI): si usa SOLO quando tutti gli altri criteri sono pari. Dal più adatto e
// facile da trovare in una palestra. Chi non è in elenco viene dopo, nell'ordine del catalogo.
export const ORDINE_CURATO = {
  saltoVerticale: ['cmj', 'box_jump', 'squat_jump', 'tuck_jump', 'split_jump', 'drop_landing', 'depth_jump'],
  saltoOrizzontale: ['broad_jump', 'bounding', 'single_leg_broad_jump'],
  frenata: ['decel_stick', 'cod_shuttle', 'lateral_bound', 'drop_landing', 'skater_jump'],
  potenzaAnca: ['trap_bar_jump', 'kb_swing', 'hang_power_clean'],
  forzaGinocchio: ['back_squat', 'front_squat', 'goblet_squat', 'leg_press'],
  forzaAnca: ['trap_bar_deadlift', 'rdl', 'deadlift', 'sumo_deadlift', 'hip_thrust'],
  unilaterale: ['bulgarian_split_squat', 'split_squat', 'reverse_lunge', 'walking_lunge', 'step_up', 'single_leg_rdl', 'staggered_rdl'],
  laterale: ['lateral_lunge', 'cossack_squat'],
  spintaOrizzontale: ['barbell_bench_press', 'db_bench_press', 'chest_press_machine', 'push_up', 'incline_push_up'],
  spintaInclinata: ['incline_db_press', 'db_bench_press', 'chest_press_machine', 'barbell_bench_press', 'push_up'],
  spintaVerticale: ['overhead_press', 'db_shoulder_press', 'landmine_press', 'arnold_press', 'pike_push_up'],
  tirataOrizzontale: ['seated_cable_row', 'chest_supported_row', 'one_arm_db_row', 'barbell_row', 'tbar_row', 'inverted_row'],
  tirataVerticale: ['pull_up', 'lat_pulldown', 'chin_up'],
  gambeIsolamento: ['leg_curl', 'leg_extension'],
  curl: ['db_curl', 'barbell_curl', 'cable_curl', 'hammer_curl', 'incline_db_curl', 'preacher_curl', 'concentration_curl'],
  tricipiti: ['triceps_pushdown', 'overhead_triceps_ext', 'skull_crusher', 'triceps_kickback', 'bench_dips'],
  alzate: ['lateral_raise', 'cable_lateral_raise', 'reverse_fly'],
  petto: ['cable_fly', 'db_fly'],
  accessorio: ['db_curl', 'triceps_pushdown', 'lateral_raise'],
  core: ['pallof_press', 'dead_bug', 'side_plank', 'suitcase_carry', 'farmer_carry', 'plank', 'bird_dog', 'hollow_hold', 'ab_rollout'],
  ischio: ['nordic_curl', 'leg_curl', 'swiss_ball_leg_curl'],
  adduttori: ['copenhagen_adduction', 'copenhagen_plank'],
  polpaccio: ['standing_calf_raise', 'single_leg_calf_raise', 'seated_calf_raise', 'iso_calf_hold'],
  spalla: ['face_pull', 'band_external_rotation', 'prone_ytw', 'serratus_wall_slide', 'pushup_plus'],
};

const POSIZIONE = new Map(CATALOGO.map((e, i) => [e.id, i]));
// Confronto finale tra due esercizi pari su tutto: elenco curato del posto, posizione nel catalogo, poi (personali) data di
// creazione e identificativo. Mai il nome: rinominare un esercizio non deve cambiare una scheda.
export function confrontoCurato(posto = null) {
  const lista = ORDINE_CURATO[posto] || [];
  const curato = (e) => { const i = lista.indexOf(e.id); return i < 0 ? lista.length : i; };
  const catalogo = (e) => POSIZIONE.get(e.id) ?? CATALOGO.length;
  return (a, b) => curato(a) - curato(b) || catalogo(a) - catalogo(b)
    || String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id));
}
