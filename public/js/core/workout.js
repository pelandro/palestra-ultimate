// Modello della seduta: funzioni pure che producono nuovi oggetti.
// Regole: lo storico non si cancella (le serie tolte restano con deletedAt) e
// correggere una serie già fatta lascia traccia in `revisions`.
import { uid } from './ids.js';

export const STATI = ['programmata', 'in_corso', 'completata', 'parziale', 'saltata', 'spostata', 'annullata'];

export function newSet(vals, now) {
  return {
    id: uid('set'),
    load: null,
    reps: null,
    durationSec: null,
    rpe: null,
    rir: null,
    side: null,
    done: false,
    doneAt: null,
    note: '',
    flag: false, // disagio segnalato dall'utente: nessuna interpretazione
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    revisions: [],
    ...vals,
  };
}

const TRACKED = ['load', 'reps', 'durationSec', 'rpe', 'rir', 'side'];

export function updateSet(entry, setId, patch, now) {
  const sets = entry.sets.map((s) => {
    if (s.id !== setId) return s;
    const changed = TRACKED.some((k) => k in patch && patch[k] !== s[k]);
    const revisions = s.done && changed
      ? [...s.revisions, { at: now, load: s.load, reps: s.reps, durationSec: s.durationSec, rpe: s.rpe, rir: s.rir, side: s.side }]
      : s.revisions;
    const next = { ...s, ...patch, revisions, updatedAt: now };
    if (patch.done === true && !s.done) next.doneAt = now;
    if (patch.done === false) next.doneAt = null;
    return next;
  });
  return { ...entry, sets };
}

export function addSet(entry, vals, now) {
  return { ...entry, sets: [...entry.sets, newSet(vals, now)] };
}

export function removeSet(entry, setId, now) {
  return { ...entry, sets: entry.sets.map((s) => (s.id === setId ? { ...s, deletedAt: now, updatedAt: now } : s)) };
}

export function visibleSets(entry) {
  return entry.sets.filter((s) => !s.deletedAt);
}

// Crea la riga di un esercizio nella seduta, copiando la prescrizione (così lo storico
// non cambia se la scheda viene modificata dopo).
export function newEntry(exercise, plan, now) {
  return {
    id: uid('ent'),
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    measure: exercise.measure,
    laterality: exercise.laterality,
    usesBodyweight: !!exercise.pesoCorporeo, // copia: la seduta non cambia se il catalogo cambia
    plan: plan ? { ...plan } : null,
    skipped: false,
    skipReason: '',
    replacedFrom: null,
    sets: [],
    createdAt: now,
  };
}

// Sostituisce l'esercizio mantenendo traccia dell'originale. Le serie già fatte restano
// sull'esercizio originale: si sostituisce solo da qui in avanti, creando una nuova riga.
export function replaceEntry(entry, newExercise, now) {
  const done = entry.sets.some((s) => s.done && !s.deletedAt);
  const fresh = { ...newEntry(newExercise, entry.plan, now), replacedFrom: entry.exerciseId };
  return done ? { keep: entry, fresh } : { keep: { ...entry, skipped: true, skipReason: 'sostituito' }, fresh };
}

export function emptyWorkout({ date, source = null, name = 'Seduta libera' }, now) {
  return {
    id: uid('wk'),
    createdAt: now,
    updatedAt: now,
    date,
    startedAt: now,
    endedAt: null,
    status: 'in_corso',
    name,
    source, // {programId, versionId, sessionId} oppure null
    entries: [],
    note: '',
    sessionRpe: null,
    durationMin: null,
  };
}

export function finishWorkout(workout, status, now) {
  const started = Date.parse(workout.startedAt);
  const mins = Number.isFinite(started) ? Math.max(1, Math.round((Date.parse(now) - started) / 60000)) : null;
  return { ...workout, status, endedAt: now, updatedAt: now, durationMin: workout.durationMin ?? mins };
}

// Stato suggerito alla chiusura: tutte le serie previste fatte = completata.
export function suggestStatus(workout) {
  let done = 0;
  let planned = 0;
  for (const e of workout.entries) {
    done += e.sets.filter((s) => s.done && !s.deletedAt).length;
    planned += e.skipped ? 0 : Math.max(e.plan?.sets || 0, 0);
  }
  if (done === 0) return 'saltata';
  if (planned && done < planned) return 'parziale';
  const skippedAny = workout.entries.some((e) => e.skipped && !e.replacedFrom && e.skipReason !== 'sostituito');
  return skippedAny ? 'parziale' : 'completata';
}

// Carico di una serie che si completa: se l'esercizio usa il peso corporeo e non è stato indicato
// un carico, vale il peso corporeo del profilo (copiato nella serie: se il peso cambia, lo storico no).
// Un carico scritto dall'utente vale sempre così com'è (è il carico totale, per esempio 86 con 10 kg di zavorra).
export function autoBodyweightPatch(entry, set, bodyKg) {
  if (!entry?.usesBodyweight || !(bodyKg > 0) || set.load > 0) return {};
  return { load: bodyKg, autoBodyweight: true };
}
