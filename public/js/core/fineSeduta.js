// A fine seduta: che cosa è cambiato rispetto all'ultima volta, esercizio per esercizio. Solo descrizione: nessun voto, nessuna causa.
// Si confronta la stessa misura (carico scritto con carico, ripetizioni con ripetizioni, durata con durata); il riscaldamento non conta;
// senza una volta precedente, o con misure diverse, l'esercizio non si confronta.
import { exerciseHistory, countedSets, isWrittenLoad, kgFmt } from './calc.js';
import { stimaSensata } from './stimabile.js';

const segno = (d) => (d > 0 ? '+' : d < 0 ? '−' : '');

// `entry`: l'esercizio della seduta appena fatta; `altre`: le altre sedute (lo storico). Restituisce { nome, testo, verso } o null.
export function confrontoEsercizio(entry, altre, ex = null) {
  const oggi = countedSets(entry);
  if (!oggi.length) return null;
  const storia = exerciseHistory(altre.filter((w) => !entry.workoutId || w.id !== entry.workoutId), entry.exerciseId, { stima: ex ? stimaSensata(ex) : false });
  const prima = storia[storia.length - 1];
  if (!prima) return null;
  const kgOggi = Math.max(0, ...oggi.filter(isWrittenLoad).map((s) => s.load));
  if (kgOggi > 0 && prima.topLoad > 0) {
    const d = Math.round((kgOggi - prima.topLoad) * 100) / 100;
    return { nome: entry.exerciseName, testo: d === 0 ? `${kgFmt(kgOggi)} kg, come l'ultima volta` : `${kgFmt(kgOggi)} kg (${segno(d)}${kgFmt(Math.abs(d))} kg)`, verso: Math.sign(d) };
  }
  const repOggi = Math.max(0, ...oggi.map((s) => s.reps || 0));
  if (repOggi > 0 && prima.maxSetReps > 0) {
    const d = repOggi - prima.maxSetReps;
    return { nome: entry.exerciseName, testo: d === 0 ? `${repOggi} ripetizioni, come l'ultima volta` : `${repOggi} ripetizioni (${segno(d)}${Math.abs(d)})`, verso: Math.sign(d) };
  }
  const durOggi = Math.max(0, ...oggi.map((s) => s.durationSec || 0));
  // nelle tenute d'integrazione un secondo in più non è un progresso
  if (!ex?.soloSuProposta && durOggi > 0 && prima.maxDuration > 0) {
    const d = durOggi - prima.maxDuration;
    return { nome: entry.exerciseName, testo: d === 0 ? `${durOggi} s, come l'ultima volta` : `${durOggi} s (${segno(d)}${Math.abs(d)} s)`, verso: Math.sign(d) };
  }
  return null;
}

// Tutti gli esercizi confrontabili della seduta, in ordine di scheda.
export function confrontoFineSeduta(workout, altre, exMap = new Map()) {
  return (workout.entries || []).filter((e) => !e.skipped).map((e) => confrontoEsercizio({ ...e, workoutId: workout.id }, altre.filter((w) => w.date <= workout.date), exMap.get(e.exerciseId))).filter(Boolean);
}
