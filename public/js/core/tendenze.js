// Tendenze e record calcolati solo dai dati registrati. Una tendenza richiede almeno 4 sedute
// in 3 giorni diversi; con meno dati non si dice nulla.
import { exerciseHistory, isCounted, countedSets } from './calc.js';

export const SOGLIA_PCT = 2.5; // sotto questa variazione si parla di andamento stabile

// Valore di riferimento di una seduta per un esercizio, sempre con la sua etichetta.
export function metricOf(p, measure) {
  if (p.e1rm) return { v: p.e1rm, label: 'massimale stimato', unit: 'kg' };
  if (p.topLoad) return { v: p.topLoad, label: 'carico massimo', unit: 'kg' };
  if (measure === 'time' || measure === 'kg_time') return p.maxDuration ? { v: p.maxDuration, label: 'durata massima', unit: 's' } : null;
  // senza carico (corpo libero) si segue la serie migliore, non il totale (che dipende da quante serie si fanno)
  if (p.bwMaxReps) return { v: p.bwMaxReps, label: 'ripetizioni nella serie migliore', unit: 'rip' };
  return p.maxSetReps ? { v: p.maxSetReps, label: 'ripetizioni nella serie migliore', unit: 'rip' } : null;
}

export function exerciseTrend(points, measure) {
  const vals = points.map((p) => ({ date: p.date, m: metricOf(p, measure) })).filter((x) => x.m);
  if (vals.length < 4 || new Set(vals.map((x) => x.date)).size < 3) return null;
  const first = Math.max(vals[0].m.v, vals[1].m.v);
  const last = Math.max(vals[vals.length - 1].m.v, vals[vals.length - 2].m.v);
  const deltaPct = Math.round(((last - first) / first) * 1000) / 10;
  const kind = deltaPct >= SOGLIA_PCT ? 'miglioramento' : deltaPct <= -SOGLIA_PCT ? 'calo' : 'stabile';
  return { kind, deltaPct, sessions: vals.length, label: vals[vals.length - 1].m.label, first, last, unit: vals[0].m.unit };
}

export function trendsFor(workouts, exercises, from, to) {
  const inRange = workouts.filter((w) => w.date >= from && w.date <= to);
  const out = [];
  for (const ex of exercises) {
    const pts = exerciseHistory(inRange, ex.id);
    if (pts.length < 4) continue;
    const t = exerciseTrend(pts, ex.measure);
    if (t) out.push({ exercise: ex, ...t });
  }
  return out.sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct));
}

// Record misurati (carico più alto mai sollevato) ottenuti in una seduta, rispetto a tutte le
// sedute precedenti. Il primo carico registrato non è un record: serve un confronto.
export function workoutRecords(workouts, workout) {
  const before = workouts.filter((w) => w.id !== workout.id && isCounted(w) && (w.date + (w.startedAt || '')) < (workout.date + (workout.startedAt || '')));
  const out = [];
  for (const e of workout.entries || []) {
    const sets = countedSets(e).filter((s) => s.load > 0);
    if (!sets.length) continue;
    const top = Math.max(...sets.map((s) => s.load));
    let prev = 0;
    let seen = false;
    for (const w of before) for (const x of w.entries || []) if (x.exerciseId === e.exerciseId) for (const s of countedSets(x)) { seen = true; if (s.load > prev) prev = s.load; }
    if (seen && top > prev) out.push({ exerciseId: e.exerciseId, name: e.exerciseName, load: top, prev });
  }
  return out;
}

export function recentRecords(workouts, from, to) {
  const out = [];
  for (const w of workouts.filter((x) => isCounted(x) && x.date >= from && x.date <= to)) {
    for (const r of workoutRecords(workouts, w)) out.push({ ...r, date: w.date, workoutId: w.id });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
