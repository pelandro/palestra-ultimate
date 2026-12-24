// Atleta di prova per simulare mesi di allenamento sul motore VERO (archivio in memoria, proposte dell'app applicate in seduta).
// È un'ipotesi delle prove, non dell'app: forza S; ripetizioni possibili = 30·(S/L − 1); si ferma a 2 di riserva o in cima alla
// fascia; ogni serie toglie mezza ripetizione; accetta sempre la proposta dell'app.
import { memoryBackend } from '../../public/js/data/backends.js';
import { createRepo } from '../../public/js/data/repo.js';
import { startFromProgram } from '../../public/js/data/sessione.js';
import { finishWorkout } from '../../public/js/core/workout.js';
import { addDays } from '../../public/js/core/dates.js';
import { newPrescription } from '../../public/js/core/programs.js';
import { CATALOGO_MAP } from '../../public/js/core/catalog.js';

export async function simula({ exId = 'back_squat', plan = { sets: 4, repsMin: 6, repsMax: 12, rpe: 8 }, settimane = 16, S0 = 120, L0 = 80, crescita = () => 0.006, salta = () => false, fatica = () => 0, rumore = 0.4, anomalia = () => null, giorni = [1], seme = 7, inizio = '2026-03-02' } = {}) {
  let seed = seme; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const repo = createRepo(memoryBackend());
  const pe = { ...newPrescription(CATALOGO_MAP.get(exId)), ...plan, id: 'pe1' };
  const { program, version } = await repo.createProgram({ name: 'Sim', sessions: [{ id: 's1', name: 'A', order: 0, weekdays: giorni, exercises: [pe] }] });
  await repo.setCurrentProgram(program.id, inizio);
  let S = S0; const out = [];
  for (let i = 0; i < settimane; i++) for (const g of giorni) {
    const d = addDays(inizio, i * 7 + g - 1);
    if (salta(i, g)) { S *= 0.996; continue; }
    const w = await startFromProgram(repo, program.id, version.id, 's1', { date: d, plannedDate: d, now: `${d}T17:00:00.000Z` });
    const en = w.entries[0]; const dec = en.caricoProposto?.decisione;
    const L = dec?.kg && ['aumenta', 'riduci', 'rientro'].includes(dec.azione) ? dec.kg : en.sets[0].load ?? L0;
    const Sg = S * (1 - fatica(i));
    const strano = anomalia(i, rnd);
    const sets = en.sets.map((s, k) => {
      const possibili = 30 * (Sg / L - 1) - 0.5 * k;
      const reps = Math.max(1, Math.min(plan.repsMax, Math.floor(possibili - 2 + 0.001)));
      const rpe = Math.min(10, Math.max(5, Math.round((10 - (possibili - reps) + (rnd() - 0.5) * 2 * rumore) * 2) / 2));
      return { ...s, load: L, autoLoad: false, reps, rpe, done: true, doneAt: `${d}T17:10:00.000Z`, ...(strano || {}) };
    });
    out.push({ i, d, L, azione: dec?.azione || null, causa: dec?.causa || null, motivo: dec?.motivo || '', stallo: !!dec?.stallo, reps: sets.map((s) => s.reps), rpe: sets.map((s) => s.rpe), S });
    await repo.saveWorkout(finishWorkout({ ...w, entries: [{ ...en, sets }] }, 'completata', `${d}T18:00:00.000Z`));
    S *= 1 + crescita(i);
  }
  return { out, repo, program, version };
}
// «Zona giusta»: prima serie dentro la fascia e sforzo medio non più di 1 punto sotto l'obiettivo (e mai molto oltre).
export const inZona = (o, plan = { repsMin: 6, rpe: 8 }) => { const m = o.rpe.reduce((a, b) => a + b, 0) / o.rpe.length; return o.reps[0] >= plan.repsMin && m >= plan.rpe - 1; };
