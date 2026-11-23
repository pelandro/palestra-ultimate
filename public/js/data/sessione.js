// Operazioni sulla seduta che uniscono scheda, storico e archivio (nessun accesso alla pagina).
import { newEntry, newSet, emptyWorkout } from '../core/workout.js';
import { lastPerformance } from '../core/calc.js';
import { prefillSets } from '../core/programs.js';
import { dateStr } from '../core/dates.js';

const SERIE_LIBERE = 3;

// `nSets`: numero di serie da creare (per esempio le serie rimaste dopo una sostituzione); altrimenti quelle della prescrizione.
async function buildEntry(repo, exercise, plan, workouts, now, nSets = null) {
  const entry = newEntry(exercise, plan, now);
  const last = lastPerformance(workouts, exercise.id);
  const n = nSets > 0 ? nSets : plan?.sets || SERIE_LIBERE;
  const fill = prefillSets({ ...(plan || {}), sets: n }, exercise.measure, last);
  entry.sets = fill.map((v) => newSet(v, now));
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
