// Attributi interni degli esercizi, ricavati dai dati del catalogo (movimento, gruppo, piano, lato, categoria, misura) più poche
// eccezioni scritte a mano. Servono al motore di creazione delle schede: volume per muscolo con il conteggio frazionario,
// fatica di un esercizio, esercizi monoarticolari, tipo di contrazione e zone del corpo più caricate.
//
// Scelte progettuali (dichiarate):
//  - la classificazione dei muscoli è una semplificazione: dice quali muscoli un esercizio allena in modo prevalente
//    («diretti») e quali partecipano («indiretti»), non quanto. Il conteggio frazionario (indiretti = mezza serie) viene da
//    Pelland 2026 (MB41, parametro volume.pesoIndiretto);
//  - salti, lanci, potenza, condizionamento e mobilità non entrano nel volume per muscolo: le ricerche sul volume (MB41)
//    riguardano l'allenamento con sovraccarichi; si contano a parte (contatti, sedute);
//  - fatica e zone caricate sono classi qualitative scelte dall'app, non misure: servono a ordinare le scelte e a segnalare,
//    mai a escludere da soli un esercizio.
// Dati puri.
import { p } from './parametri.js';
import { countedSets, isCounted, serieEquivalenti } from './calc.js';

export const MUSCOLI = {
  quadricipiti: 'Quadricipiti', glutei: 'Glutei', ischiocrurali: 'Ischiocrurali', adduttori: 'Adduttori', polpacci: 'Polpacci',
  tibiali: 'Tibiali', lombari: 'Lombari', core: 'Addome e tronco', petto: 'Petto', dorsali: 'Dorsali', trapezi: 'Trapezi',
  spalle: 'Spalle', bicipiti: 'Bicipiti', tricipiti: 'Tricipiti', avambracci: 'Avambracci',
};

// Categorie che entrano nel volume per muscolo.
const CON_VOLUME = new Set(['forza', 'core', 'prevenzione']);
const CORE = new Set(['anti-rotation', 'anti-extension', 'lateral-core', 'flexion', 'rotation']);
const MONO = new Set(['curl', 'triceps', 'raise', 'fly', 'forearm', 'calf', 'tibialis', 'abductor', 'hamstring', 'adductor', 'knee', 'shoulder']);

// Eccezioni per esercizi che il solo movimento descrive male.
const PER_ID = {
  hip_thrust: [['glutei'], ['ischiocrurali']],
  glute_bridge: [['glutei'], ['ischiocrurali']],
  trap_bar_deadlift: [['glutei', 'quadricipiti'], ['ischiocrurali', 'lombari']],
  back_extension: [['lombari', 'ischiocrurali'], ['glutei']],
  good_morning: [['ischiocrurali', 'lombari'], ['glutei']],
  straight_arm_pulldown: [['dorsali'], []],
  db_pullover: [['dorsali'], ['petto']],
  shrug: [['trapezi'], ['avambracci']],
  farmer_carry: [['avambracci', 'trapezi'], ['core']],
  suitcase_carry: [['core'], ['avambracci']],
  iso_cocontraction_arm: [['bicipiti', 'tricipiti'], []],
};

function daPattern(ex) {
  const pt = ex.pattern;
  if (CORE.has(pt)) return [['core'], []];
  switch (pt) {
    case 'squat': return [['quadricipiti', 'glutei'], ['adduttori']];
    case 'hinge': return [['glutei', 'ischiocrurali'], ['lombari', 'adduttori']];
    case 'lunge': return ex.plane === 'frontale' ? [['quadricipiti', 'glutei', 'adduttori'], []] : [['quadricipiti', 'glutei'], ['adduttori']];
    case 'knee': return [['quadricipiti'], []];
    case 'push':
      if (ex.gruppo === 'spalle') return [['spalle'], ['tricipiti']];
      if (ex.gruppo === 'braccia') return [['tricipiti'], ['petto', 'spalle']];
      return [['petto'], ['tricipiti', 'spalle']];
    case 'pull': return [['dorsali'], ['bicipiti', 'spalle']];
    case 'carry': return [['core'], ['avambracci']];
    case 'calf': return [['polpacci'], []];
    case 'tibialis': return [['tibiali'], []];
    case 'hamstring': return [['ischiocrurali'], []];
    case 'adductor': return [['adduttori'], []];
    case 'abductor': return [['glutei'], []];
    case 'shoulder': return [['spalle'], []];
    case 'curl': return [['bicipiti'], ['avambracci']];
    case 'triceps': return [['tricipiti'], []];
    case 'raise': return [['spalle'], []];
    case 'fly': return [['petto'], ['spalle']];
    case 'forearm': return [['avambracci'], []];
    default: return [[], []];
  }
}

// {diretti, indiretti}: muscoli allenati da UNA serie dell'esercizio. Vuoti per le categorie senza volume per muscolo.
export function muscoliDi(ex) {
  if (!ex || !CON_VOLUME.has(ex.categoria)) return { diretti: [], indiretti: [] };
  const [diretti, indiretti] = PER_ID[ex.id] || daPattern(ex);
  return { diretti: [...diretti], indiretti: indiretti.filter((m) => !diretti.includes(m)) };
}

// ---- Mappa dei muscoli (ui/mappaMuscoli.js)
// Salti, frenate, sprint, equilibrio e lanci non entrano nel volume per muscolo (vedi sopra), ma sulla mappa dell'esercizio è
// utile vedere dove lavorano. Questa classificazione è INDICATIVA, una scelta applicata dell'app: si mostra solo nella pagina
// dell'esercizio, dichiarata tale, e non entra mai in volume, controlli o creazione delle schede. Mobilità e condizionamento
// restano senza mappa (lavorano su tutto il corpo o su qualità che non sono un muscolo).
const MAPPA_INDICATIVA = {
  jump: [['quadricipiti', 'glutei', 'polpacci'], ['ischiocrurali', 'core']],
  decel: [['quadricipiti', 'glutei'], ['ischiocrurali', 'adduttori', 'polpacci']],
  sprint: [['glutei', 'ischiocrurali', 'polpacci'], ['quadricipiti', 'core']],
  balance: [['polpacci', 'tibiali'], ['glutei']],
  rotation: [['core'], ['glutei', 'spalle']],
};
// Eccezioni per esercizio (stesse regole: solo mappa, mai volume): il movimento li descriverebbe male.
const MAPPA_PER_ID = {
  pogo_jump: [['polpacci'], ['quadricipiti']], // saltelli di caviglia: lavora soprattutto il polpaccio
  push_press: [['spalle', 'tricipiti'], ['quadricipiti', 'glutei', 'core']], // spinta sopra la testa aiutata dalle gambe
};
const SENZA_MAPPA = new Set(['mobilita', 'condizionamento']);

// Quale parte della spalla mostrare: davanti nelle spinte, dietro nelle tirate e negli esercizi per la parte posteriore,
// tutte e due altrimenti (alzate laterali, lanci, prevenzione generica). È un dettaglio della sola mappa: il volume conta
// «spalle» come un muscolo unico.
const SPALLA_DIETRO = new Set(['reverse_fly', 'face_pull', 'band_external_rotation', 'prone_ytw']);
function latoSpalla(ex) {
  if (ex.pattern === 'pull' || SPALLA_DIETRO.has(ex.id)) return 'dietro';
  if (['push', 'fly'].includes(ex.pattern)) return 'davanti';
  return 'entrambe';
}

// {diretti, indiretti, indicativo, spalla}: muscoli da colorare sulla mappa di UN esercizio. `indicativo` vale true quando
// l'esercizio non ha volume per muscolo e la mappa usa la classificazione indicativa qui sopra; `spalla` dice quale parte
// della spalla mostrare ('davanti', 'dietro', 'entrambe').
export function muscoliPerMappa(ex) {
  const vuoto = { diretti: [], indiretti: [], indicativo: false, spalla: 'entrambe' };
  if (!ex || SENZA_MAPPA.has(ex.categoria)) return vuoto;
  const conVolume = muscoliDi(ex);
  if (conVolume.diretti.length) return { ...conVolume, indicativo: false, spalla: latoSpalla(ex) };
  const [diretti, indiretti] = MAPPA_PER_ID[ex.id] || MAPPA_INDICATIVA[ex.pattern] || PER_ID[ex.id] || daPattern(ex);
  if (!diretti.length) return vuoto;
  return { diretti: [...diretti], indiretti: indiretti.filter((m) => !diretti.includes(m)), indicativo: true, spalla: latoSpalla(ex) };
}

// Intensità del colore di ogni muscolo sulla mappa della scheda: da 1 a `mappa.livelli`, in proporzione al muscolo con più
// serie (0 = nessuna serie). È solo un modo di disegnare i numeri, che restano visibili accanto: non è un giudizio né un
// confronto con un riferimento.
export function livelliMuscoli(valori = {}) {
  const n = p('mappa.livelli');
  const max = Math.max(0, ...Object.values(valori).filter((v) => Number.isFinite(v)));
  const out = {};
  for (const m of Object.keys(MUSCOLI)) {
    const v = Number(valori[m]) || 0;
    out[m] = v > 0 && max > 0 ? Math.max(1, Math.ceil((v / max) * n)) : 0;
  }
  return out;
}

export const monoarticolare = (ex) => !!ex && MONO.has(ex.pattern);

// Zone del corpo che l'esercizio carica molto (per le «zone delicate» del profilo). Classificazione prudente e dichiarata:
// serve solo a SEGNALARE gli esercizi della bozza e a preferire, a parità di scopo, uno che carichi meno quella zona.
export function zoneCaricate(ex) {
  if (!ex) return [];
  const z = new Set();
  const pt = ex.pattern;
  if (['push', 'raise', 'fly', 'shoulder'].includes(pt) || (pt === 'pull' && ['pull_up', 'chin_up'].includes(ex.id)) || ex.id === 'push_press') z.add('spalla');
  if (['curl', 'triceps', 'forearm'].includes(pt) || ['parallel_dips', 'bench_dips', 'close_grip_bench'].includes(ex.id)) z.add('gomito');
  if ((['squat', 'hinge'].includes(pt) && ex.laterality !== 'unilaterale' && ex.measure === 'kg_reps' && !['hip_thrust', 'glute_bridge', 'leg_press'].includes(ex.id)) || pt === 'carry' || ex.id === 'hang_power_clean') z.add('schiena');
  if (['adductor', 'abductor'].includes(pt) || (pt === 'lunge' && ex.plane === 'frontale') || ex.id === 'cossack_squat') z.add('anca');
  if (['squat', 'lunge', 'knee', 'decel'].includes(pt) || ex.categoria === 'pliometria') z.add('ginocchio');
  if (['calf', 'tibialis', 'decel'].includes(pt) || ex.categoria === 'pliometria' || (ex.categoria === 'condizionamento' && ex.measure === 'reps')) z.add('caviglia');
  return [...z];
}

// Serie «per lato»: come in volume.js (le prescrizioni nuove dicono `perLato`, le vecchie contano le righe).
const serieDi = (pe, ex) => (ex.laterality === 'unilaterale' && !pe.perLato ? pe.sets / 2 : pe.sets);
const arrotonda1 = (n) => Math.round(n * 10) / 10;

// Una serie (o `n` serie) nel conto dei muscoli: 1 per i diretti, `volume.pesoIndiretto` per gli indiretti. È l'unico punto dell'app
// che trasforma le serie in volume per muscolo: previsto, svolto, mappa, controlli e creazione passano tutti da qui.
export function contaMuscoli(tot, ex, n) {
  const { diretti, indiretti } = muscoliDi(ex);
  if (ex?.soloSuProposta || !(n > 0)) return false;
  for (const m of diretti) tot[m] = (tot[m] || 0) + n;
  for (const m of indiretti) tot[m] = (tot[m] || 0) + n * p('volume.pesoIndiretto');
  return diretti.length > 0;
}

// Volume frazionario per muscolo di una seduta o di una settimana tipo: ogni serie conta 1 per i muscoli diretti e
// `volume.pesoIndiretto` per gli indiretti. Le sedute contano tante volte quanti sono i loro giorni (almeno una).
export function volumeFrazionario(version, exMap, { perSeduta = false } = {}) {
  const tot = {};
  const sedute = [];
  for (const s of version?.sessions || []) {
    const volte = perSeduta ? 1 : Math.max(1, s.weekdays?.length || 0);
    const qui = {};
    for (const pe of s.exercises || []) {
      const ex = exMap.get(pe.exerciseId);
      if (ex) contaMuscoli(qui, ex, serieDi(pe, ex));
    }
    for (const [m, v] of Object.entries(qui)) tot[m] = (tot[m] || 0) + v * volte;
    sedute.push({ id: s.id, name: s.name, muscoli: Object.fromEntries(Object.entries(qui).map(([m, v]) => [m, arrotonda1(v)])) });
  }
  return { muscoli: Object.fromEntries(Object.entries(tot).map(([m, v]) => [m, arrotonda1(v)])), sedute };
}

// Serie di lavoro SVOLTE per muscolo tra `from` e `to` (date incluse), con lo stesso conteggio frazionario della scheda.
// Contano solo le sedute svolte (mai saltate, annullate o in corso; delle parziali le serie fatte), mai il riscaldamento;
// nei lavori unilaterali una serie per lato (calc.serieEquivalenti). Descrive ciò che è registrato: nessun giudizio.
export function muscoliSvolti(workouts, exMap, from, to) {
  const tot = {};
  let sedute = 0;
  for (const w of workouts || []) {
    if (!isCounted(w) || w.date < from || w.date > to) continue;
    let conta = false;
    for (const e of w.entries || []) {
      const righe = countedSets(e);
      const ex = exMap.get(e.exerciseId);
      if (righe.length && ex && contaMuscoli(tot, ex, serieEquivalenti(righe.length, e.laterality || ex.laterality))) conta = true;
    }
    if (conta) sedute += 1;
  }
  return { muscoli: Object.fromEntries(Object.entries(tot).map(([m, v]) => [m, arrotonda1(v)])), sedute };
}
