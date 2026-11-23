// Operazioni sulla seduta che uniscono scheda, storico e archivio (nessun accesso alla pagina).
import { newEntry, newSet, emptyWorkout } from '../core/workout.js';
import { lastPerformance, lastWorkingLoad, righePreviste } from '../core/calc.js';
import { prefillSets } from '../core/programs.js';
import { dateStr } from '../core/dates.js';

const SERIE_LIBERE = 3;

// `nSets`: numero di serie da creare (per esempio le serie rimaste dopo una sostituzione); altrimenti quelle della prescrizione.
async function buildEntry(repo, exercise, plan, workouts, now, nSets = null) {
  const entry = newEntry(exercise, plan, now);
  const last = lastPerformance(workouts, exercise.id);
  const n = nSets > 0 ? nSets : righePreviste(plan, exercise.laterality) || SERIE_LIBERE;
  const fill = prefillSets({ ...(plan || {}), sets: n }, exercise.measure, last);
  // «serie per lato»: le righe alternano Dx e Sx, così in seduta basta toccare «Fatta»
  if (plan?.perLato && exercise.laterality === 'unilaterale') fill.forEach((v, i) => { v.side = i % 2 === 0 ? 'dx' : 'sx'; });
  // Le serie senza un peso (per esempio la volta scorsa ne erano state svolte meno) prendono l'ultimo peso scritto per
  // questo esercizio: il peso si riconferma, non si ricomincia da vuoto. La prima volta resta vuoto (nessun valore inventato).
  const ultimo = exercise.measure === 'kg_reps' || exercise.measure === 'kg_time' ? lastWorkingLoad(workouts, exercise.id) : null;
  // `autoLoad`: il peso è solo proposto (non scritto dall'utente), quindi si adegua se cambia nelle serie precedenti
  entry.sets = fill.map((v) => { const load = v.load ?? ultimo; return newSet({ ...v, load: load ?? null, autoLoad: load != null }, now); });
  return entry;
}

// `plannedDate`: giorno della seduta prevista che si sta svolgendo (resta collegato anche se poi si cambia la data).
export async function startFromProgram(repo, programId, versionId, sessionId, { date = dateStr(), plannedDate = null, now = new Date().toISOString() } = {}) {
  const version = await repo.getVersion(versionId);
  const session = version?.sessions.find((s) => s.id === sessionId);
  if (!session) throw new Error('Seduta non trovata nella scheda');
  const program = await repo.getProgram(programId);
  const exercises = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const workouts = await repo.listWorkouts();
  const w = { ...emptyWorkout({ date, name: session.name, source: { programId, versionId, sessionId, programName: program?.name || '' } }, now), plannedDate };
  for (const pe of session.exercises) {
    const ex = exercises.get(pe.exerciseId);
    if (!ex) continue;
    w.entries.push(await buildEntry(repo, ex, pe, workouts, now));
  }
  return repo.saveWorkout(w);
}

export async function startFree(repo, { date = dateStr(), now = new Date().toISOString() } = {}) {
  return repo.saveWorkout(emptyWorkout({ date, name: 'Seduta libera' }, now));
}

export async function entryFor(repo, exercise, plan = null, now = new Date().toISOString(), nSets = null) {
  return buildEntry(repo, exercise, plan, await repo.listWorkouts(), now, nSets);
}
