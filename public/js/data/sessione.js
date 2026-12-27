// Operazioni sulla seduta che uniscono scheda, storico e archivio (nessun accesso alla pagina).
import { newEntry, newSet, emptyWorkout } from '../core/workout.js';
import { lastPerformance, lastWorkingLoad, righePreviste } from '../core/calc.js';
import { prefillSets } from '../core/programs.js';
import { dateStr } from '../core/dates.js';
import { riferimentoCarico, caricoSuggerito, passoPer, istantanea } from '../core/carichi.js';
import { storicoPerSeduta, valutaEsercizio, seduteEsercizio } from '../core/progressione.js';
import { contestoScheda } from '../core/contestoDecisione.js';
import { obiettivoSerie } from '../core/obiettivoSerie.js';
import { faseDelGiorno } from '../core/fase.js';
import { normalizzaRighe } from '../core/superset.js';
import { uid } from '../core/ids.js';
import { stimaSensata } from '../core/stimabile.js';
import { perManubrio, MANUBRI_DA_DIRE } from '../core/normalizza.js';
import { tipoSerie, caricoLeggero, ripetizioniLeggere } from '../core/serieDiverse.js';
import { sedutaAlleggerita, sedutaPochiSalti } from '../core/serieLeggere.js';
export { sedutaAlleggerita, sedutaPochiSalti };

const SERIE_LIBERE = 3;

// Contesto per proporre i carichi: prove di forza, calendario e impostazioni (si legge una volta per seduta). Con una scheda (`program`,
// `version`, `exMap`) porta anche le sue decisioni, le stesse che si vedono in Oggi e in Progressione (core/contestoDecisione.js).
export async function contestoCarichi(repo, workouts, date, { program = null, version = null, exMap = null } = {}) {
  const [tests, events, settings, profilo, tempi, velocita] = await Promise.all([repo.listTests(), repo.listEvents(), repo.getSettings(), program ? repo.getProfile() : null, program ? repo.tempi() : null, program ? repo.listVelocita() : []]);
  const fase = faseDelGiorno({ today: date, events, workouts: workouts.filter((w) => w.date <= date) });
  return { tests, events, settings, date, fase, scheda: program && version && exMap ? contestoScheda({ program, version, workouts, exMap, events, settings, oggi: date, fase, profilo, ritmo: tempi.ritmo, velocita }) : null };
}

// Che cosa propone l'app per questo esercizio, con il perché. NON si applica da solo: il carico di partenza resta l'ultimo
// scritto dall'utente (vuoto la prima volta) e l'utente sceglie se adottare la proposta con un tocco. Si salva nella riga della
// seduta (`caricoProposto`), così resta traccia di che cosa è stato proposto e su quali dati.
export function proponiCarico({ exercise, plan, workouts, ctx, storico = workouts, sessionId = null }) {
  if (!ctx || exercise.measure !== 'kg_reps') return null;
  const passo = passoPer(exercise, ctx.settings);
  const rif = riferimentoCarico({ workouts, tests: ctx.tests, exerciseId: exercise.id, today: ctx.date, stima: stimaSensata(exercise) });
  const pe = plan ? { ...plan, exerciseId: exercise.id } : null;
  const dec = !pe ? null : ctx.scheda && sessionId ? ctx.scheda.decidi(pe, sessionId, exercise) : valutaEsercizio({ pe, ex: exercise, workouts: storico, tutti: workouts, oggi: ctx.date, fase: ctx.fase, passo });
  const formula = plan ? caricoSuggerito(rif, plan, { passo }) : null;
  const obiettivo = plan ? obiettivoSerie({
    plan, decisione: dec && dec.azione !== 'dati' ? { ...dec, kg: dec.carico?.a ?? null } : null,
    sedute: seduteEsercizio(storico, exercise.id, plan), formula: formula?.kg ? { kg: formula.kg, motivo: formula.ragione } : null,
    consentiAumenti: ctx.fase?.consentiAumenti !== false,
  }) : null;
  const out = {
    ...istantanea(rif),
    obiettivo,
    decisione: dec && dec.azione !== 'dati' ? { azione: dec.azione, kg: dec.carico?.a ?? null, da: dec.carico?.da ?? null, ripetizioni: dec.azione === "aumenta" ? plan.repsMin ?? plan.repsMax : null, motivo: dec.motivo, dettagli: dec.dettagli, ...(dec.stallo ? { stallo: true, causa: dec.causa || null } : {}), ...(dec.calo ? { calo: true } : {}), ...(dec.domanda ? { domanda: dec.domanda } : {}), ...(dec.soloTop ? { soloTop: true } : {}), ...(dec.lato ? { lato: dec.lato } : {}), ...(dec.lati ? { lati: dec.lati } : {}), ...(dec.ripetizioniExtra ? { ripetizioniExtra: dec.ripetizioniExtra } : {}), ...(dec.chiediMargine ? { margine: { ...dec.chiediMargine, rpe: plan.rpe || null, ripetizioni: plan.repsMin ?? plan.repsMax ?? null } } : {}) } : null,
    formula: formula?.kg ? { kg: formula.kg, motivo: formula.ragione } : null,
    formulaNota: formula && !formula.kg ? formula.ragione : null,
    fase: ctx.fase.fase,
    ...(ctx.fase.consentiAumenti === false || dec?.azione === 'rientro' ? { fermaAumenti: true } : {}),
    passo,
  };
  return out.ultimo || out.decisione || out.formula || out.riferimento || out.obiettivo ? out : null;
}

// `nSets`: numero di serie da creare (per esempio le serie rimaste dopo una sostituzione); altrimenti quelle della prescrizione.
async function buildEntry(repo, exercise, plan, workouts, now, nSets = null, ctx = null, contesto = null) {
  const entry = newEntry(exercise, plan, now);
  if (perManubrio(exercise.id, ctx?.settings) && MANUBRI_DA_DIRE.has(exercise.id)) entry.manubri = 2; // resta scritto nella seduta, anche se poi l'impostazione cambia
  const precedenti = ctx?.date ? workouts.filter((w) => w.date <= ctx.date) : workouts;
  const storico = storicoPerSeduta(precedenti, contesto || undefined);
  const proposto = proponiCarico({ exercise, plan, workouts: precedenti, ctx, storico, sessionId: contesto?.sessionId });
  if (proposto) entry.caricoProposto = proposto;
  const last = lastPerformance(storico, exercise.id);
  const unilaterale = exercise.laterality === 'unilaterale';
  // coppie Dx+Sx: nelle prescrizioni «per lato» e negli esercizi aggiunti a mano; le prescrizioni vecchie contavano le righe e restano così
  const accoppia = unilaterale && (!plan || plan.perLato);
  const n = nSets > 0 ? nSets : righePreviste(plan, exercise.laterality) || SERIE_LIBERE * (accoppia ? 2 : 1);
  // serie differenziate: le serie pesanti ripartono dalle pesanti dell'ultima volta, mai da quelle leggere
  const lastPesante = last ? { ...last, sets: last.sets.filter((s) => !s.leggera) } : last;
  const fill = prefillSets({ ...(plan || {}), sets: n }, exercise.measure, lastPesante?.sets?.length ? lastPesante : last, { perLato: accoppia });
  // Lavori unilaterali: le righe alternano Dx e Sx e ogni coppia è UNA serie (stesso `coppia`): in seduta basta toccare «Fatta» una volta
  // (core/lati.js). Se `nSets` è dispari (sostituzione a metà) l'ultima riga resta da sola.
  if (accoppia) { const sigle = []; fill.forEach((v, i) => { sigle[i >> 1] ||= uid('cp'); v.side = i % 2 === 0 ? 'dx' : 'sx'; v.coppia = sigle[i >> 1]; }); }
  // Le serie senza un peso (per esempio la volta scorsa ne erano state svolte meno) prendono l'ultimo peso scritto per
  // questo esercizio: il peso si riconferma, non si ricomincia da vuoto. La prima volta resta vuoto (nessun valore inventato).
  const ultimo = exercise.measure === 'kg_reps' || exercise.measure === 'kg_time' ? lastWorkingLoad(storico, exercise.id) : null;
  // `autoLoad`: il peso è solo proposto (non scritto dall'utente), quindi si adegua se cambia nelle serie precedenti
  entry.sets = fill.map((v) => { const load = v.load ?? (v.side && accoppia ? lastWorkingLoad(storico, exercise.id, null, v.side) : ultimo); return newSet({ ...v, load: load ?? null, autoLoad: load != null }, now); });
  if (plan?.leggere || plan?.ultimaLibera) segnaSerieDiverse(entry, plan, accoppia ? 2 : 1, passoPer(exercise, ctx?.settings));
  return entry;
}

// Le righe delle serie leggere (le ultime) hanno il carico in percentuale di quello della serie pesante dello stesso lato e le
// loro ripetizioni; l'ultima serie può essere «libera». `righe`: righe per serie (2 nei lavori «per lato»).
function segnaSerieDiverse(entry, plan, righe, passo) {
  const pesanti = [];
  entry.sets = entry.sets.map((s, i) => {
    const tipo = tipoSerie(plan, Math.floor(i / righe));
    const libera = tipo.libera ? { libera: true } : {};
    if (!tipo.leggera) { pesanti.push(s); return { ...s, ...libera }; }
    const pesante = [...pesanti].reverse().find((x) => x.side === s.side) || pesanti[pesanti.length - 1];
    const load = caricoLeggero(pesante?.load, plan.leggere.pct, passo);
    const r = ripetizioniLeggere(plan);
    return { ...s, leggera: true, ...libera, load, autoLoad: load != null, reps: r.repsMin ?? r.repsMax ?? s.reps };
  });
}

// La seduta da fare: quella della scheda o, nella settimana modificata (`settimana`: ID del record, core/settimana.js), la sua versione adattata.
async function sedutaDaFare(repo, version, sessionId, settimana) {
  const rec = settimana ? await repo.getSettimana(settimana) : null;
  return rec?.sessions.find((s) => s.id === sessionId) || version?.sessions.find((s) => s.id === sessionId);
}

// Anteprima per «Oggi»: i due esercizi principali della seduta con il loro obiettivo, calcolato come lo calcolerà la seduta.
export async function anteprimaObiettivi(repo, { programId, versionId, sessionId, settimana = null, date = dateStr(), quanti = 2 }) {
  const version = await repo.getVersion(versionId);
  const session = await sedutaDaFare(repo, version, sessionId, settimana);
  if (!session) return [];
  const exercises = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const workouts = await repo.listWorkouts();
  const ctx = await contestoCarichi(repo, workouts, date, { program: await repo.getProgram(programId), version, exMap: exercises });
  const peso = (pe) => { const ruolo = pe.ruolo || exercises.get(pe.exerciseId)?.ruolo; return ruolo === 'principale' ? 0 : ruolo === 'potenza' ? 1 : ['mobilita', 'prevenzione'].includes(ruolo) ? 3 : 2; };
  const scelti = session.exercises.map((pe, i) => ({ pe, i, ex: exercises.get(pe.exerciseId) })).filter((x) => x.ex && peso(x.pe) < 3)
    .sort((a, b) => peso(a.pe) - peso(b.pe) || a.i - b.i).slice(0, quanti);
  return scelti.map(({ pe, ex }) => {
    const origine = pe.daSeduta || sessionId; // un esercizio portato da un'altra seduta continua la propria storia
    const separa = version.sessions.some((altra) => altra.id !== origine && altra.exercises?.some((v) => v.exerciseId === pe.exerciseId));
    const precedenti = workouts.filter((w) => w.date <= date);
    const storico = storicoPerSeduta(precedenti, { programId, sessionId: origine, separa });
    const c = proponiCarico({ exercise: ex, plan: pe, workouts: precedenti, ctx, storico, sessionId: origine });
    return { nome: ex.name, proposta: c, plan: pe, misura: ex.measure };
  });
}

// `plannedDate`: giorno della seduta prevista che si sta svolgendo (resta collegato anche se poi si cambia la data).
export async function startFromProgram(repo, programId, versionId, sessionId, { date = dateStr(), plannedDate = null, plannedSessionId = null, fuoriProgramma = false, alleggerita = false, adattamento = null, settimana = null, now = new Date().toISOString() } = {}) {
  const version = await repo.getVersion(versionId);
  const session = await sedutaDaFare(repo, version, sessionId, settimana);
  if (!session) throw new Error('Seduta non trovata nella scheda');
  const program = await repo.getProgram(programId);
  const exercises = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const workouts = await repo.listWorkouts();
  const ctx = await contestoCarichi(repo, workouts, date, { program, version, exMap: exercises });
  const w = { ...emptyWorkout({ date, name: session.name, source: { programId, versionId, sessionId, programName: program?.name || '' } }, now), plannedDate, ...(plannedSessionId ? { plannedSessionId } : {}), ...(fuoriProgramma ? { fuoriProgramma: true } : {}) };
  const locale = typeof alleggerita === 'function' ? alleggerita(session, exercises) : alleggerita === 'salti' ? sedutaPochiSalti(session, exercises) : alleggerita ? sedutaAlleggerita(session, exercises) : session;
  if (alleggerita || settimana) w.adattamento = settimana ? 'settimana' : adattamento || 'meno-serie';
  for (const pe of locale.exercises) {
    const ex = exercises.get(pe.exerciseId);
    if (!ex) continue;
    const origine = pe.daSeduta || sessionId;
    const separa = version.sessions.some((altra) => altra.id !== origine && altra.exercises?.some((voce) => voce.exerciseId === pe.exerciseId));
    w.entries.push(await buildEntry(repo, ex, pe, workouts, now, null, ctx, { programId, sessionId: origine, separa }));
  }
  // un superset che non regge (scheda scritta a mano, esercizio non più in catalogo) si fa un esercizio alla volta
  w.entries = normalizzaRighe(w.entries, exercises).entries;
  w.fase = ctx.fase.fase; // la fase del calendario al momento della seduta, per ricordare in che contesto è stata fatta
  return repo.saveWorkout(w);
}

export async function startFree(repo, { date = dateStr(), now = new Date().toISOString() } = {}) {
  return repo.saveWorkout(emptyWorkout({ date, name: 'Seduta libera' }, now));
}

export async function entryFor(repo, exercise, plan = null, now = new Date().toISOString(), nSets = null, date = dateStr()) {
  const workouts = await repo.listWorkouts();
  return buildEntry(repo, exercise, plan, workouts, now, nSets, await contestoCarichi(repo, workouts, date));
}
