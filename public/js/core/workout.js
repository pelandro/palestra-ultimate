// Modello della seduta: funzioni pure che producono nuovi oggetti.
// Regole: lo storico non si cancella (le serie tolte restano con deletedAt) e
// correggere una serie già fatta lascia traccia in `revisions`.
import { uid } from './ids.js';
import { righePreviste } from './calc.js';
import { conSerie, restanti, caricoLeggero } from './serieDiverse.js';

export const STATI = ['programmata', 'in_corso', 'completata', 'parziale', 'saltata', 'spostata', 'annullata'];

export function newSet(vals, now) {
  return {
    id: uid('set'),
    warmup: false, // serie di riscaldamento: non conta come lavoro (volume, record, stime)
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

const TRACKED = ['load', 'reps', 'durationSec', 'rpe', 'rir', 'side', 'warmup', 'quality'];

export function updateSet(entry, setId, patch, now) {
  if (patch.rpe != null && !('rir' in patch)) patch = { ...patch, rir: null };
  if (patch.rir != null && !('rpe' in patch)) patch = { ...patch, rpe: null };
  const sets = entry.sets.map((s) => {
    if (s.id !== setId) return s;
    const changed = TRACKED.some((k) => k in patch && patch[k] !== s[k]);
    const revisions = s.done && changed
      ? [...s.revisions, { at: now, load: s.load, reps: s.reps, durationSec: s.durationSec, rpe: s.rpe, rir: s.rir, side: s.side, warmup: !!s.warmup, quality: s.quality ?? null }]
      : s.revisions;
    const next = { ...s, ...patch, revisions, updatedAt: now };
    if (patch.done === true && !s.done) next.doneAt = now;
    if (patch.done === true) delete next.lasciata; // lasciata per tempo, poi fatta lo stesso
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

// Serie di lavoro già svolte di una riga (non annullate, riscaldamento escluso: non è lavoro previsto dalla scheda).
export const doneSetsOf = (entry) => entry.sets.filter((s) => s.done && !s.deletedAt && !s.warmup);

// Sostituisce l'esercizio mantenendo traccia dell'originale, senza duplicare il lavoro previsto.
// - Nessuna serie svolta: l'originale resta «sostituito» e il nuovo esercizio eredita la prescrizione intera.
// - Alcune serie svolte: restano sull'esercizio originale (la sua prescrizione scende a quelle svolte) e il nuovo
//   esercizio prevede solo le serie rimaste. Le serie dell'originale non ancora svolte vengono tolte.
// - Tutte le serie previste già svolte: non c'è niente da sostituire (`bloccata`), per continuare si aggiunge un esercizio.
// `remaining` è il numero di serie del nuovo esercizio.
const senzaLibera = ({ ultimaLibera, ...plan }) => plan;

export function replaceEntry(entry, newExercise, now, nuovaDose = entry.plan) {
  const done = doneSetsOf(entry);
  const visible = entry.sets.filter((s) => !s.deletedAt && !s.warmup);
  const perLato = entry.laterality === 'unilaterale' && (entry.plan?.perLato || (!entry.plan && visible.some((s) => s.coppia)));
  const total = entry.plan?.sets || (perLato ? Math.ceil(visible.length / 2) : visible.length);
  const parziali = perLato && done.length % 2 !== 0;
  // Una coppia già iniziata rimane sull'esercizio originale. La nuova
  // prescrizione parte da coppie intere e non riscrive il lavoro salvato.
  const fatte = perLato ? Math.ceil(done.length / 2) : done.length;
  const rimanenti = total - fatte;
  if (done.length && rimanenti <= 0) return { keep: entry, fresh: null, remaining: 0, bloccata: true };
  const nuovoUnilaterale = newExercise.laterality === 'unilaterale';
  // delle serie differenziate restano quelle non ancora svolte (prima le pesanti)
  const freshPlan = nuovaDose ? { ...restanti(nuovaDose, nuovaDose.sets - rimanenti, newExercise.measure), exerciseId: newExercise.id, sets: rimanenti, perLato: nuovoUnilaterale } : null;
  const fresh = { ...newEntry(newExercise, freshPlan, now), replacedFrom: entry.exerciseId };
  const remaining = rimanenti > 0 ? rimanenti * (nuovoUnilaterale ? 2 : 1) : null;
  if (!done.length) return { keep: { ...entry, skipped: true, skipReason: 'sostituito' }, fresh, remaining, bloccata: false };
  const keep = {
    ...entry,
    plan: entry.plan ? { ...senzaLibera(conSerie(entry.plan, parziali ? done.length : fatte)), perLato: perLato && !parziali } : null,
    sets: entry.sets.map((s) => (s.done || s.deletedAt ? s : { ...s, deletedAt: now, updatedAt: now })),
  };
  return { keep, fresh, remaining, bloccata: false };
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
    plannedDate: null, // giorno della seduta prevista a cui corrisponde (resta anche se si cambia la data effettiva)
    entries: [],
    note: '',
    sessionRpe: null,
    durationMin: null,
    activeMs: 0, // tempo di allenamento già concluso (le pause tra una chiusura e la riapertura non contano)
    resumedAt: null, // inizio del tratto in corso, se la seduta è stata riaperta
  };
}

// ---- Durata: conta solo il tempo in cui la seduta è stata aperta.
// Ogni tratto va da startedAt (o dall'ultima riapertura, resumedAt) alla chiusura; i tratti si sommano in `activeMs`.
const ms = (iso) => Date.parse(iso);

// Tempo accumulato nei tratti già chiusi. Per le sedute salvate dalle versioni precedenti (senza activeMs)
// vale la durata registrata, oppure l'intervallo tra inizio e fine.
export function closedMs(w) {
  if (Number.isFinite(w.activeMs)) return w.activeMs;
  if (w.durationMin > 0) return w.durationMin * 60000;
  if (w.endedAt && w.startedAt && ms(w.endedAt) > ms(w.startedAt)) return ms(w.endedAt) - ms(w.startedAt);
  return 0;
}

// Tempo di allenamento totale a un certo istante (`nowMs`): tratti chiusi + tratto in corso.
export function elapsedMs(w, nowMs) {
  if (w.status !== 'in_corso') return closedMs(w);
  const start = ms(w.resumedAt || w.startedAt);
  return (Number.isFinite(w.activeMs) ? w.activeMs : 0) + (Number.isFinite(start) ? Math.max(0, nowMs - start) : 0);
}

export const minutesOf = (msTotal) => Math.max(1, Math.round(msTotal / 60000));

// `durationMin` (facoltativo): durata corretta a mano dall'utente; diventa la base per le riaperture successive.
export function finishWorkout(workout, status, now, { durationMin = null } = {}) {
  const total = workout.status === 'in_corso' ? elapsedMs(workout, ms(now)) : closedMs(workout);
  const manual = durationMin > 0 ? Math.round(durationMin) : null;
  return {
    ...workout,
    status,
    endedAt: now,
    updatedAt: now,
    resumedAt: null,
    activeMs: manual ? manual * 60000 : total,
    durationMin: manual ?? (total > 0 ? minutesOf(total) : workout.durationMin ?? null),
  };
}

// Riapre una seduta chiusa: il tempo già svolto resta, la pausa non conta e un nuovo tratto parte adesso.
export function reopenedWorkout(workout, now) {
  return { ...workout, prevStatus: workout.status, status: 'in_corso', endedAt: null, activeMs: closedMs(workout), resumedAt: now };
}

// Stato suggerito alla chiusura: tutte le serie previste fatte = completata.
export function suggestStatus(workout) {
  const attivi = workout.entries.filter((e) => !(e.skipped && e.skipReason === 'sostituito'));
  if (!attivi.some((e) => !e.skipped && doneSetsOf(e).length)) return 'saltata';
  const incompleto = attivi.some((e) => e.skipped || e.stopped || doneSetsOf(e).length < righePreviste(e.plan, e.laterality));
  return incompleto ? 'parziale' : 'completata';
}

// Carico di una serie che si completa: se l'esercizio usa il peso corporeo e non è stato indicato
// un carico, vale il peso corporeo del profilo (copiato nella serie: se il peso cambia, lo storico no).
// Un carico scritto dall'utente vale sempre così com'è (è il carico totale, per esempio 86 con 10 kg di zavorra).
export function autoBodyweightPatch(entry, set, bodyKg) {
  if (!entry?.usesBodyweight || !(bodyKg > 0)) return {};
  if (set.load > 0) return set.autoBodyweight ? {} : { bodyKg }; // carico scritto (totale): si ricorda il peso di quel giorno
  return { load: bodyKg, autoBodyweight: true, bodyKg };
}

// Quando una serie viene segnata «fatta» con un carico scritto, le serie dopo di lei che non hanno ancora un carico lo
// ereditano (si può cambiare in ogni momento). Non tocca le serie già svolte né quelle con un carico già scelto, e il peso
// corporeo automatico non è un carico da riproporre.
// Nelle serie differenziate il carico di una serie pesante vale per le pesanti e, in percentuale, per le leggere (`passo`:
// salto dell'attrezzo); quello di una serie leggera solo per le altre leggere.
export function propagateLoad(entry, setId, { passo = 0 } = {}) {
  const vis = visibleSets(entry);
  const i = vis.findIndex((x) => x.id === setId);
  const src = vis[i];
  if (!src || src.warmup || !(src.load > 0) || src.autoBodyweight) return entry; // il carico del riscaldamento non si propaga alle serie di lavoro
  // ereditano le serie senza carico e quelle con un carico solo proposto (`autoLoad`: preso dall'ultima volta o da una serie
  // precedente); un carico scritto dall'utente non si tocca mai
  const ids = new Set(vis.slice(i + 1).filter((x) => !x.warmup && !x.done && !x.caricoManuale && (!src.side || !x.side || x.side === src.side) && (!(x.load > 0) || x.autoLoad) && (!src.leggera || x.leggera)).map((x) => x.id));
  if (!ids.size) return entry;
  const pct = entry.plan?.leggere?.pct;
  const carico = (x) => (x.leggera && !src.leggera && pct ? caricoLeggero(src.load, pct, passo) : src.load);
  return { ...entry, sets: entry.sets.map((x) => (ids.has(x.id) ? { ...x, load: carico(x), autoLoad: true, autoBodyweight: false } : x)) };
}
