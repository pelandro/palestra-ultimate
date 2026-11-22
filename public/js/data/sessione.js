// Operazioni sulla seduta che uniscono scheda, storico e archivio (nessun accesso alla pagina).
import { newEntry, newSet, emptyWorkout } from '../core/workout.js';
import { lastPerformance } from '../core/calc.js';
import { prefillSets } from '../core/programs.js';
import { dateStr } from '../core/dates.js';

const SERIE_LIBERE = 3;

async function buildEntry(repo, exercise, plan, workouts, now) {
  const entry = newEntry(exercise, plan, now);
  const last = lastPerformance(workouts, exercise.id);
  const n = plan?.sets || SERIE_LIBERE;
  const fill = prefillSets({ ...(plan || {}), sets: n }, exercise.measure, last);
  entry.sets = fill.map((v) => newSet(v, now));
  return entry;
}

export async function startFromProgram(repo, programId, versionId, sessionId, { date = dateStr(), now = new Date().toISOString() } = {}) {
  const version = await repo.getVersion(versionId);
  const session = version?.sessions.find((s) => s.id === sessionId);
  if (!session) throw new Error('Seduta non trovata nella scheda');
  const program = await repo.getProgram(programId);
  const exercises = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const workouts = await repo.listWorkouts();
  const w = emptyWorkout({ date, name: session.name, source: { programId, versionId, sessionId, programName: program?.name || '' } }, now);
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

export async function entryFor(repo, exercise, plan = null, now = new Date().toISOString()) {
  return buildEntry(repo, exercise, plan, await repo.listWorkouts(), now);
}
