// Tendenze e record calcolati solo dai dati registrati. Una tendenza richiede almeno 4 sedute
// in 3 giorni diversi; con meno dati non si dice nulla. Il giudizio è quello di andamento.js (0.62): si guardano tutte le sedute
// con il loro margine. Prima si confrontavano le migliori due all'inizio e alla fine: bastava una seduta storta per invertirlo.
import { exerciseHistory, isCounted, countedSets, isWrittenLoad } from './calc.js';
import { pendenza, giudizio } from './andamento.js';
import { serieSospette } from './normalizza.js';
import { stimaSensata } from './stimabile.js';
import { p as par } from './parametri.js';

// Valore di riferimento di una seduta per un esercizio, sempre con la sua etichetta.
// (Una sola seduta: per un andamento nel tempo si usa seriesMetric, che non mescola mai metriche diverse.)
export function metricOf(p, measure) {
  if (p.e1rm) return { v: p.e1rm, label: 'massimale stimato', unit: 'kg' };
  if (p.topLoad) return { v: p.topLoad, label: 'carico massimo', unit: 'kg' };
  if (measure === 'time' || measure === 'kg_time') return p.maxDuration ? { v: p.maxDuration, label: 'durata massima', unit: 's' } : null;
  // senza carico (corpo libero) si segue la serie migliore, non il totale (che dipende da quante serie si fanno)
  if (p.bwMaxReps) return { v: p.bwMaxReps, label: 'ripetizioni nella serie migliore', unit: 'rip' };
  return p.maxSetReps ? { v: p.maxSetReps, label: 'ripetizioni nella serie migliore', unit: 'rip' } : null;
}

// Una serie storica per esercizio con UNA SOLA metrica per tutte le sedute: un massimale stimato non si confronta
// con un carico massimo, né un carico con le ripetizioni. Le sedute che non hanno quella metrica restano fuori
// (non si sostituisce un'altra misura). Restituisce {key, label, unit, values: [{date, v, workoutId}]} o null.
//   e1rm    massimale stimato (solo carichi scritti, fino a 10 ripetizioni)
//   carico  carico massimo scritto (negli esercizi con peso corporeo è il carico totale)
//   rip     ripetizioni nella serie migliore (corpo libero)
//   durata  durata massima (esercizi a tempo)
export function seriesMetric(points, measure) {
  if (!points?.length) return null;
  const time = measure === 'time' || measure === 'kg_time';
  const cov = (f) => points.filter((p) => f(p) > 0).length;
  const mk = (key, label, unit, f) => ({ key, label, unit, values: points.filter((p) => f(p) > 0).map((p) => ({ date: p.date, v: f(p), workoutId: p.workoutId })) });
  if (time) return cov((p) => p.maxDuration) ? mk('durata', 'durata massima', 's', (p) => p.maxDuration) : null;
  const total = points.some((p) => p.usesBodyweight);
  const nLoad = cov((p) => p.topLoad);
  // le ripetizioni di una serie con carico scritto non sono «corpo libero»: restano fuori da questa metrica
  const repsOf = (p) => p.bwMaxReps || (p.topLoad ? null : p.maxSetReps);
  const nReps = cov(repsOf);
  if (nLoad && nLoad >= nReps) {
    // il massimale stimato solo se copre quasi tutte le sedute con carico (altrimenti la serie avrebbe troppi buchi)
    if (cov((p) => p.e1rm) >= nLoad * par('tendenza.quotaStimaPct') / 100) return mk('e1rm', total ? 'massimale stimato (carico totale)' : 'massimale stimato', 'kg', (p) => p.e1rm);
    return mk('carico', total ? 'carico totale massimo' : 'carico massimo', 'kg', (p) => p.topLoad);
  }
  return nReps ? mk('rip', 'ripetizioni nella serie migliore', 'rip', repsOf) : null;
}

export function exerciseTrend(points, measure) {
  const sm = seriesMetric(points, measure);
  const vals = sm ? sm.values : [];
  if (vals.length < par('tendenza.minSedute') || new Set(vals.map((x) => x.date)).size < par('tendenza.minGiorni')) return null;
  const r = pendenza(vals, { passo: ['rip', 'durata'].includes(sm.key) ? 1 : 0 });
  if (!r) return null;
  const deltaPct = Math.round(((r.a - r.da) / r.da) * 1000) / 10; // dall'inizio alla fine del periodo, sulla retta
  const kind = { sale: 'miglioramento', cala: 'calo', fermo: 'stabile', incerto: 'incerto' }[giudizio(r)];
  return { kind, deltaPct, sessions: vals.length, label: sm.label, first: r.da, last: r.a, unit: sm.unit, values: vals.map((x) => x.v) };
}

// Riga sotto il nome in «Tendenze»: misura, sedute e, se il margine è troppo largo, che non si può ancora dire.
export const sottoTendenza = (t) => `${t.label[0].toUpperCase()}${t.label.slice(1)} · ${t.sessions} sedute${t.kind === 'incerto' ? ' · ancora incerto' : ''}`;

// Valori per la miniatura di un esercizio: sempre della stessa metrica.
export function sparkValues(points, measure) {
  return seriesMetric(points, measure)?.values.map((x) => x.v) || [];
}

export function trendsFor(workouts, exercises, from, to) {
  const inRange = workouts.filter((w) => w.date >= from && w.date <= to);
  const out = [];
  for (const ex of exercises) {
    const pts = exerciseHistory(inRange, ex.id, { stima: stimaSensata(ex) });
    if (pts.length < par('tendenza.minSedute')) continue;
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
    // solo carichi scritti: il peso corporeo automatico cambia con il peso del profilo e non è un record di carico; un valore molto
    // fuori dal solito e mai confermato (1000 al posto di 100) non è un record né un termine di paragone
    const sospette = serieSospette(workouts, e.exerciseId);
    const sets = countedSets(e).filter((s) => isWrittenLoad(s) && !sospette.has(s.id));
    if (!sets.length) continue;
    const top = Math.max(...sets.map((s) => s.load));
    let prev = 0;
    let seen = false;
    for (const w of before) for (const x of w.entries || []) if (x.exerciseId === e.exerciseId) for (const s of countedSets(x)) if (isWrittenLoad(s) && !sospette.has(s.id)) { seen = true; if (s.load > prev) prev = s.load; }
    if (seen && top > prev) out.push({ exerciseId: e.exerciseId, name: e.exerciseName, load: top, prev, totale: !!e.usesBodyweight });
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
