// Atleti inventati di cui si conosce la verità: la forza vera segue `forza(settimana)` e ogni giorno balla di `cv` (variazione tra un
// giorno e l'altro). Si allenano con le proposte dell'app e registrano ripetizioni e fatica con un po' di errore. Serve a misurare
// quanto spesso l'app sbaglia giudizio, non a imitare una persona. È un'ipotesi delle prove, non dell'app.
import { CATALOGO_MAP } from '../../public/js/core/catalog.js';
import { valutaEsercizio, seduteEsercizio } from '../../public/js/core/progressione.js';
import { obiettivoSerie } from '../../public/js/core/obiettivoSerie.js';
import { addDays } from '../../public/js/core/dates.js';

let n = 0;
export const serie = (load, reps, rpe = null, altro = {}) => ({ id: `s${n++}`, load, reps, rpe, rir: null, durationSec: null, side: null, done: true, deletedAt: null, warmup: false, revisions: [], ...altro });
export const prescrizione = (exerciseId, altro = {}) => ({ id: `pe-${exerciseId}`, exerciseId, sets: 3, repsMin: 6, repsMax: 8, rpe: 8, restSec: 120, ...altro });
export const voce = (plan, sets, altro = {}) => { const ex = CATALOGO_MAP.get(plan.exerciseId); return { id: `e${n++}`, exerciseId: ex.id, exerciseName: ex.name, measure: ex.measure, laterality: ex.laterality, usesBodyweight: !!ex.pesoCorporeo, plan: { ...plan }, skipped: false, skipReason: '', sets, ...altro }; };
export const seduta = (date, entries, altro = {}) => ({ id: `w${n++}`, date, startedAt: `${date}T17:00:00.000Z`, endedAt: `${date}T18:00:00.000Z`, status: 'completata', name: 'A', source: { programId: 'P', versionId: 'V', sessionId: 'A' }, entries, sessionRpe: 7, durationMin: 60, ...altro });
export const decidi = (plan, workouts, altro = {}) => valutaEsercizio({ pe: plan, ex: CATALOGO_MAP.get(plan.exerciseId), workouts, oggi: addDays(workouts.at(-1).date, 3), ...altro });

function caso(seme) {
  let s = seme; const u = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
}

export function vita({ forza, seme = 1, settimane = 20, volte = 2, cv = 0.025 }) {
  const casuale = caso(seme); const plan = prescrizione('back_squat'); const workouts = []; const decisioni = [];
  let kg = Math.round(130 / (1 + 9.5 / 30) / 2.5) * 2.5;
  for (let k = 0; k < settimane * volte; k++) {
    const sett = k / volte; const date = addDays('2026-01-05', Math.round((k * 7) / volte));
    const S = 130 * forza(sett) * (1 + cv * casuale());
    const d = workouts.length ? decidi(plan, workouts, { oggi: date, passo: 2.5 }) : null;
    if (d) decisioni.push({ sett, d });
    if (d?.carico && ['aumenta', 'riduci', 'rientro'].includes(d.azione)) kg = d.carico.a;
    const o = workouts.length ? obiettivoSerie({ plan, decisione: d.azione !== 'dati' ? { ...d, kg: d.carico?.a ?? null } : null, sedute: seduteEsercizio(workouts, 'back_squat', plan) }) : null;
    const punta = o?.reps || plan.repsMin;
    workouts.push(seduta(date, [voce(plan, [0, 1, 2].map((i) => {
      const possibili = 30 * (S / kg - 1) - 0.6 * i;
      const reps = Math.max(1, Math.min(Math.floor(possibili), plan.repsMax, Math.max(punta, Math.floor(possibili - 2))));
      return serie(kg, reps, Math.min(10, Math.max(5, Math.round((10 - (possibili - reps) + 0.6 * casuale()) * 2) / 2)));
    }))]));
  }
  return { workouts, decisioni };
}
