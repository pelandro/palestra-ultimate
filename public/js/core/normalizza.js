// Lettura uniforme di ciò che è registrato, prima di ogni calcolo (0.62). Un modulo solo decide:
// - quali serie contano (svolte, non annullate, di sedute chiuse; il riscaldamento è a parte);
// - quanto pesa davvero una serie quando il campo dice «per manubrio»;
// - quali valori sono così lontani dal solito da sembrare un errore di scrittura.
// Lo storico non si tocca mai: un valore sospetto resta com'è scritto, ma non entra in record, stime e carichi riproposti finché
// l'utente non lo conferma (`confermata`). Dati puri.
import { p } from './parametri.js';

export const STATI_CONTATI = ['completata', 'parziale'];
export const isCounted = (workout) => STATI_CONTATI.includes(workout.status);

// Tre cose diverse, mai mescolate:
// - peso corporeo automatico (`autoBodyweight`): il carico è una copia del peso del profilo, NON un carico scritto;
// - corpo libero: senza carico oppure con il peso corporeo automatico (si seguono le ripetizioni);
// - carico scritto dall'utente: nei normali esercizi è il sovraccarico esterno, in quelli «con peso corporeo»
//   (trazioni) è il carico totale (corpo + zavorra). Solo i carichi scritti entrano in record, massimali stimati
//   e confronti di carico.
export const isBodyweightSet = (s) => !(s.load > 0) || !!s.autoBodyweight;
export const isWrittenLoad = (s) => s.load > 0 && !s.autoBodyweight;

export function countedSets(entry) {
  if (!entry || entry.skipped) return [];
  return (entry.sets || []).filter((s) => s.done && !s.deletedAt && !s.warmup);
}

// ---------------------------------------------------------------- manubri
// Esercizi che si fanno con un manubrio per mano: il campo lo dice («kg per manubrio»), così non si scrive il totale.
const PER_MANUBRIO = new Set(['db_bench_press', 'db_shoulder_press', 'incline_db_press', 'db_fly', 'db_curl', 'hammer_curl', 'incline_db_curl', 'lateral_raise', 'arnold_press']);
// Quelli in cui le due mani lavorano insieme: una serie solleva due manubri. Nei curl alternati (unilaterali) ogni riga è già un lato.
const DUE_INSIEME = new Set(['db_bench_press', 'db_shoulder_press', 'incline_db_press', 'db_fly', 'incline_db_curl', 'lateral_raise', 'arnold_press']);
// Esercizi in cui si può tenere un manubrio, due o scrivere il totale: lo dice l'utente (impostazione `dueManubri`), l'app non lo deduce.
export const MANUBRI_DA_DIRE = new Set(['bulgarian_split_squat', 'walking_lunge', 'reverse_lunge', 'lateral_step_up', 'lateral_lunge', 'step_up', 'split_squat', 'chest_supported_row']);

export const perManubrio = (exerciseId, settings = {}) => PER_MANUBRIO.has(exerciseId) || (MANUBRI_DA_DIRE.has(exerciseId) && !!settings.dueManubri?.[exerciseId]);
export const unitaCarico = (exerciseId, settings = {}) => (perManubrio(exerciseId, settings) ? 'kg per manubrio' : 'kg');
// L'utente dice come scrive il peso di questi esercizi: totale, oppure un manubrio solo. Restituisce la nuova impostazione `dueManubri`.
export function cambiaManubri(settings, exerciseId) {
  const { [exerciseId]: due, ...altri } = settings.dueManubri || {};
  return due ? altri : { ...altri, [exerciseId]: true };
}
// Quanti pesi uguali solleva una serie di questa riga di seduta. `manubri` si scrive nella seduta quando l'utente l'ha detto: le sedute
// di prima restano com'erano.
export const pesiPerSerie = (entry) => entry?.manubri || (DUE_INSIEME.has(entry?.exerciseId) ? 2 : 1);

// ---------------------------------------------------------------- valori che sembrano un errore di scrittura
const lontano = (kg, rif) => rif > 0 && kg > rif * p('valori.fattoreCarico') && kg - rif >= p('valori.differenzaKg');

// Serie il cui carico è molto sopra quello di tutte le altre sedute dello stesso esercizio (1000 al posto di 100) e che l'utente non
// ha confermato. Servono almeno `valori.minSedute` altre sedute con un carico: con poca storia non si giudica.
export function serieSospette(workouts, exerciseId) {
  const sedute = [];
  for (const w of workouts) {
    if (!isCounted(w)) continue;
    const serie = (w.entries || []).filter((e) => e.exerciseId === exerciseId).flatMap(countedSets).filter(isWrittenLoad);
    if (serie.length) sedute.push({ serie, top: Math.max(...serie.map((s) => s.load)) });
  }
  const out = new Set();
  if (sedute.length <= p('valori.minSedute')) return out;
  const tetti = sedute.map((s) => s.top).sort((a, b) => b - a);
  // il massimo delle altre sedute: il primo dell'elenco, o il secondo per la seduta che ha il primo
  for (const s of sedute) {
    const rif = s.top === tetti[0] ? tetti[1] : tetti[0];
    if (!lontano(s.top, rif)) continue;
    for (const x of s.serie) if (!x.confermata && lontano(x.load, rif)) out.add(x.id);
  }
  return out;
}

// Prima di segnare una serie: il valore scritto è molto lontano dal solito? `solito`: {load, reps} dell'ultima volta.
// Restituisce {campo:'load'|'reps', valore, solito} oppure null. È una domanda, mai un divieto.
export function valoreInsolito(s, solito) {
  if (!solito || s.warmup || s.confermata) return null;
  if (isWrittenLoad(s) && solito.load > 0) {
    if (lontano(s.load, solito.load)) return { campo: 'load', valore: s.load, solito: solito.load };
    if (solito.load > s.load * p('valori.fattoreBasso') && solito.load - s.load >= p('valori.differenzaKg')) return { campo: 'load', valore: s.load, solito: solito.load };
  }
  if (s.reps > 0 && solito.reps > 0 && s.reps > solito.reps * p('valori.fattoreRipetizioni') && s.reps - solito.reps >= p('valori.differenzaRipetizioni')) return { campo: 'reps', valore: s.reps, solito: solito.reps };
  return null;
}

// La domanda da fare a «Fatta»: le righe della serie (`righe`) contro l'ultima volta (`last`, lastPerformance) e le serie già fatte oggi.
// Restituisce {titolo, testo, ids: righe da segnare `confermata`} oppure null.
export function domandaInsolita(righe, entry, last) {
  const oggi = countedSets(entry);
  const massimo = (xs) => Math.max(0, ...xs.map((x) => x || 0));
  const solito = { load: massimo([last?.topLoad, ...oggi.filter(isWrittenLoad).map((s) => s.load)]), reps: massimo([last?.maxSetReps, ...oggi.map((s) => s.reps)]) };
  const strani = righe.filter((r) => !r.leggera).map((r) => ({ r, x: valoreInsolito(r, solito) })).filter((q) => q.x);
  if (!strani.length) return null;
  const { campo, valore, solito: prima } = strani[0].x;
  const u = campo === 'load' ? 'kg' : 'ripetizioni';
  const n = (v) => String(v).replace('.', ',');
  return { titolo: `${n(valore)} ${u}?`, testo: `Hai scritto ${n(valore)} ${u}. Di solito qui ${campo === 'load' ? 'usi' : 'ne fai'} circa ${n(prima)}. Se è giusto confermalo, altrimenti correggilo: un valore scritto male falserebbe record e carichi proposti.`, ids: strani.map((q) => q.r.id) };
}
