// Operazioni sulla seduta che uniscono scheda, storico e archivio (nessun accesso alla pagina).
import { newEntry, newSet, emptyWorkout } from '../core/workout.js';
import { lastPerformance, lastWorkingLoad, righePreviste } from '../core/calc.js';
import { prefillSets } from '../core/programs.js';
import { dateStr } from '../core/dates.js';
import { riferimentoCarico, caricoSuggerito, passoPer, istantanea } from '../core/carichi.js';
import { valutaEsercizio } from '../core/progressione.js';
import { faseDelGiorno } from '../core/fase.js';
import { normalizzaRighe } from '../core/superset.js';
import { uid } from '../core/ids.js';

const SERIE_LIBERE = 3;

// Contesto per proporre i carichi: prove di forza, calendario e impostazioni (si legge una volta per seduta).
export async function contestoCarichi(repo, workouts, date) {
  const [tests, events, settings] = await Promise.all([repo.listTests(), repo.listEvents(), repo.getSettings()]);
  return { tests, events, settings, date, fase: faseDelGiorno({ today: date, events, workouts }) };
}

// Che cosa propone l'app per questo esercizio, con il perché. NON si applica da solo: il carico di partenza resta l'ultimo
// scritto dall'utente (vuoto la prima volta) e l'utente sceglie se adottare la proposta con un tocco. Si salva nella riga della
// seduta (`caricoProposto`), così resta traccia di che cosa è stato proposto e su quali dati.
export function proponiCarico({ exercise, plan, workouts, ctx }) {
  if (!ctx || exercise.measure !== 'kg_reps') return null;
  const passo = passoPer(exercise, ctx.settings);
  const rif = riferimentoCarico({ workouts, tests: ctx.tests, exerciseId: exercise.id, today: ctx.date });
  const dec = plan ? valutaEsercizio({ pe: { ...plan, exerciseId: exercise.id }, ex: exercise, workouts, fase: ctx.fase, passo }) : null;
  const formula = plan ? caricoSuggerito(rif, plan, { passo }) : null;
  const out = {
    ...istantanea(rif),
    decisione: dec && dec.azione !== 'dati' ? { azione: dec.azione, kg: dec.carico?.a ?? null, motivo: dec.motivo, dettagli: dec.dettagli } : null,
    formula: formula?.kg ? { kg: formula.kg, motivo: formula.ragione } : null,
    formulaNota: formula && !formula.kg ? formula.ragione : null,
    fase: ctx.fase.fase,
    passo,
  };
  return out.ultimo || out.decisione || out.formula || out.riferimento ? out : null;
}

// `nSets`: numero di serie da creare (per esempio le serie rimaste dopo una sostituzione); altrimenti quelle della prescrizione.
async function buildEntry(repo, exercise, plan, workouts, now, nSets = null, ctx = null) {
  const entry = newEntry(exercise, plan, now);
  const proposto = proponiCarico({ exercise, plan, workouts, ctx });
  if (proposto) entry.caricoProposto = proposto;
  const last = lastPerformance(workouts, exercise.id);
  const unilaterale = exercise.laterality === 'unilaterale';
  // coppie Dx+Sx: nelle prescrizioni «per lato» e negli esercizi aggiunti a mano; le prescrizioni vecchie contavano le righe e restano così
  const accoppia = unilaterale && (!plan || plan.perLato);
  const n = nSets > 0 ? nSets : righePreviste(plan, exercise.laterality) || SERIE_LIBERE * (accoppia ? 2 : 1);
  const fill = prefillSets({ ...(plan || {}), sets: n }, exercise.measure, last);
  // Lavori unilaterali: le righe alternano Dx e Sx e ogni coppia è UNA serie (stesso `coppia`): in seduta basta toccare «Fatta» una volta
  // (core/lati.js). Se `nSets` è dispari (sostituzione a metà) l'ultima riga resta da sola.
  if (accoppia) { const sigle = []; fill.forEach((v, i) => { sigle[i >> 1] ||= uid('cp'); v.side = i % 2 === 0 ? 'dx' : 'sx'; v.coppia = sigle[i >> 1]; }); }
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
  const ctx = await contestoCarichi(repo, workouts, date);
  const w = { ...emptyWorkout({ date, name: session.name, source: { programId, versionId, sessionId, programName: program?.name || '' } }, now), plannedDate };
  for (const pe of session.exercises) {
    const ex = exercises.get(pe.exerciseId);
    if (!ex) continue;
    w.entries.push(await buildEntry(repo, ex, pe, workouts, now, null, ctx));
  }
  // un superset che non regge (scheda scritta a mano, esercizio non più in catalogo) si fa un esercizio alla volta
  w.entries = normalizzaRighe(w.entries, exercises).entries;
  w.fase = ctx.fase.fase; // la fase del calendario al momento della seduta, per ricordare in che contesto è stata fatta
  return repo.saveWorkout(w);
}

export async function startFree(repo, { date = dateStr(), now = new Date().toISOString() } = {}) {
  return repo.saveWorkout(emptyWorkout({ date, name: 'Seduta libera' }, now));
}

export async function entryFor(repo, exercise, plan = null, now = new Date().toISOString(), nSets = null) {
  const workouts = await repo.listWorkouts();
  return buildEntry(repo, exercise, plan, workouts, now, nSets, await contestoCarichi(repo, workouts, dateStr()));
}
