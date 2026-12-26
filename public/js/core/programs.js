// Schede: prescrizioni, descrizione testuale, validazione dell'importazione, seduta successiva.
import { campiTenuta, posizioneDi, ritmoDi } from './isometrie.js';
import { uid } from './ids.js';
import { RUOLI } from './catalogoNucleo.js';
import { normalizza } from './superset.js';
import { serieLeggere, ripetizioniLeggere, erroreSerieDiverse, campiSerieDiverse } from './serieDiverse.js';

const RUOLI_AMMESSI = Object.keys(RUOLI);

// Valori iniziali del modulo, modificabili: NON sono una prescrizione personale.
export function newPrescription(exercise) {
  const time = exercise.measure === 'time' || exercise.measure === 'kg_time';
  // Se l'esercizio dice come proporlo (serie, ripetizioni o durata, sforzo, recupero), si parte da lì; altrimenti 3 × 5–8.
  const p = exercise.proposta;
  return {
    id: uid('pe'),
    exerciseId: exercise.id,
    sets: p?.sets ?? 3,
    perLato: exercise.laterality === 'unilaterale', // nei lavori unilaterali le serie sono per lato (vedi righePreviste)
    repsMin: time ? null : p?.repsMin ?? 5,
    repsMax: time ? null : p?.repsMax ?? 8,
    durationMin: time ? p?.durationMin ?? 20 : null,
    durationMax: time ? p?.durationMax ?? 40 : null,
    rpe: p?.rpe ?? null,
    restSec: p?.restSec ?? null,
    intent: '',
    loadCriterion: '',
    note: '',
    progression: '',
    rationale: '',
    alternatives: [],
    ...campiTenuta(exercise.proposta),
  };
}

export function emptySession(order, name = '') {
  return { id: uid('ses'), name: name || `Seduta ${order + 1}`, order, exercises: [] };
}

// Copie con ID nuovi: le sedute già registrate restano legate alle prescrizioni di prima.
export function duplicaSeduta(s, name, { giorni = false } = {}) {
  const copia = JSON.parse(JSON.stringify(s));
  return { ...copia, id: uid('ses'), name, weekdays: giorni ? copia.weekdays || [] : [], exercises: (copia.exercises || []).map((pe) => ({ ...pe, id: uid('pe') })) };
}
export function nomeCopia(nome, esistenti = []) {
  const base = `${nome.replace(/ \(copia(?: \d+)?\)$/, '')} (copia)`;
  let out = base;
  for (let i = 2; esistenti.includes(out); i++) out = base.replace(/\)$/, ` ${i})`);
  return out;
}

const range = (a, b) => (a != null && b != null && a !== b ? `${a}–${b}` : a ?? b ?? '');

export function describePlan(p, measure = 'kg_reps') {
  if (!p) return '';
  const time = measure === 'time' || measure === 'kg_time';
  const ritmo = time ? ritmoDi(p) : null;
  const amount = ritmo ? `${ritmo.n} contrazioni da ${ritmo.su} s` : time ? `${range(p.durationMin, p.durationMax)} s` : range(p.repsMin, p.repsMax);
  // senza ripetizioni né durata indicate si scrive «3 serie», non «3 × ?»
  const leggere = serieLeggere(p);
  const n = p.sets - leggere;
  const parts = [amount ? `${n} × ${amount}${p.perLato ? ' per lato' : ''}` : `${n} serie${p.perLato ? ' per lato' : ''}`];
  if (p.rpe) parts.push(`RPE ${String(p.rpe).replace('.', ',')}`);
  if (leggere) {
    const r = ripetizioniLeggere(p);
    const q = range(r.repsMin, r.repsMax);
    parts.push(`poi ${leggere}${q ? ` × ${q}` : ' serie'} al ${p.leggere.pct}%`);
  }
  if (p.ultimaLibera) parts.push('ultima libera');
  if (posizioneDi(p)) parts.push(posizioneDi(p));
  if (p.restSec) parts.push(`rec. ${p.restSec >= 60 ? `${Math.floor(p.restSec / 60)}′${p.restSec % 60 ? String(p.restSec % 60).padStart(2, '0') : ''}` : `${p.restSec}″`}`);
  if (p.abbinato) parts.push('superset con l\'esercizio prima');
  return parts.join(' · ');
}

const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const optInt = (v, min, max) => v == null || isInt(v, min, max);
const optStr = (v) => v == null || typeof v === 'string';

// Il modulo manuale ammette una serie aperta senza obiettivo di durata o ripetizioni.
export function erroreCampiPrescrizione(pe, aTempo) {
  if (!isInt(pe.sets, 1, 20)) return 'Le serie devono essere un numero intero da 1 a 20.';
  const [min, max, limite, nome] = aTempo
    ? [pe.durationMin, pe.durationMax, 3600, 'durata']
    : [pe.repsMin, pe.repsMax, 100, 'ripetizioni'];
  if (!optInt(min, 1, limite) || !optInt(max, 1, limite)) return `Valori di ${nome} non validi.`;
  if (min != null && max != null && min > max) return `Controlla ${nome}: il minimo supera il massimo.`;
  if (!optInt(pe.restSec, 0, 1800)) return 'Il recupero deve essere un numero intero da 0 a 1800 secondi.';
  return erroreSerieDiverse(pe);
}

// I valori devono corrispondere a quelli che la seduta può effettivamente registrare.
export function erroriMisura(prescrizione, misura) {
  const { repsMin, repsMax, durationMin, durationMax } = prescrizione;
  const ripetizioni = repsMin != null || repsMax != null;
  const durata = durationMin != null || durationMax != null;
  if (ripetizioni && durata) return 'Indica solo ripetizioni o solo durata.';
  if (misura === 'time' || misura === 'kg_time') return ripetizioni ? 'Questo esercizio si registra a tempo.' : null;
  if (misura === 'reps' || misura === 'kg_reps') return durata ? 'Questo esercizio si registra in ripetizioni.' : null;
  return null;
}

// Valida una scheda proposta (importata a mano oggi, generata dall'AI in futuro).
// Non importa nulla: restituisce errori oppure una scheda normalizzata con ID nuovi.
// `exMap` (id → esercizio) serve a controllare i superset: senza, il legame `abbinato` non si importa. I legami che non
// reggono (coppia non compatibile, primo esercizio, tre di fila) si tolgono e si elencano in `avvisi`: la scheda resta valida.
export function validateProgramDraft(obj, knownExerciseIds, exMap = null) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['Il testo non contiene una scheda.'] };
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) errors.push('Manca il nome della scheda.');
  if (!optStr(obj.goal)) errors.push('L\'obiettivo deve essere un testo.');
  if (!Array.isArray(obj.sessions) || !obj.sessions.length) errors.push('Servono una o più sedute.');
  const sessions = [];
  const avvisi = [];
  (Array.isArray(obj.sessions) ? obj.sessions : []).forEach((s, i) => {
    const where = `Seduta ${i + 1}`;
    if (!s || typeof s.name !== 'string' || !s.name.trim()) { errors.push(`${where}: manca il nome.`); return; }
    if (!Array.isArray(s.exercises) || !s.exercises.length) { errors.push(`${where}: nessun esercizio.`); return; }
    const weekdays = s.weekdays ?? [];
    if (!Array.isArray(weekdays) || weekdays.some((d) => !isInt(d, 1, 7)) || new Set(weekdays).size !== weekdays.length) {
      errors.push(`${where}: i giorni devono essere numeri distinti da 1 (lunedì) a 7 (domenica).`);
    }
    const exercises = [];
    s.exercises.forEach((e, j) => {
      const w = `${where}, esercizio ${j + 1}`;
      if (!e || typeof e.exerciseId !== 'string') { errors.push(`${w}: manca l'esercizio.`); return; }
      if (!knownExerciseIds.has(e.exerciseId)) { errors.push(`${w}: esercizio sconosciuto «${e.exerciseId}».`); return; }
      if (!isInt(e.sets, 1, 20)) errors.push(`${w}: le serie devono essere un numero da 1 a 20.`);
      const hasReps = e.repsMin != null || e.repsMax != null;
      const hasDur = e.durationMin != null || e.durationMax != null;
      const misura = erroriMisura(e, exMap?.get(e.exerciseId)?.measure);
      if (misura) errors.push(`${w}: ${misura}`);
      if (!hasReps && !hasDur) errors.push(`${w}: mancano ripetizioni o durata.`);
      if (!optInt(e.repsMin, 1, 100) || !optInt(e.repsMax, 1, 100)) errors.push(`${w}: ripetizioni non valide.`);
      if (e.repsMin != null && e.repsMax != null && e.repsMin > e.repsMax) errors.push(`${w}: il minimo supera il massimo.`);
      if (!optInt(e.durationMin, 1, 3600) || !optInt(e.durationMax, 1, 3600)) errors.push(`${w}: durata non valida.`);
      if (e.durationMin != null && e.durationMax != null && e.durationMin > e.durationMax) errors.push(`${w}: la durata minima supera la massima.`);
      if (e.rpe != null && !(typeof e.rpe === 'number' && e.rpe >= 1 && e.rpe <= 10)) errors.push(`${w}: RPE da 1 a 10.`);
      if (!optInt(e.restSec, 0, 1800)) errors.push(`${w}: recupero non valido.`);
      for (const k of ['intent', 'loadCriterion', 'note', 'progression', 'rationale']) if (!optStr(e[k])) errors.push(`${w}: «${k}» deve essere un testo.`);
      const diverse = erroreSerieDiverse(e, exMap?.get(e.exerciseId)?.measure);
      if (diverse) errors.push(`${w}: ${diverse}`);
      exercises.push({
        id: uid('pe'), exerciseId: e.exerciseId, sets: e.sets,
        repsMin: e.repsMin ?? null, repsMax: e.repsMax ?? e.repsMin ?? null, durationMin: e.durationMin ?? null, durationMax: e.durationMax ?? e.durationMin ?? null,
        rpe: e.rpe ?? null, restSec: e.restSec ?? null, ...campiSerieDiverse(e), ...campiTenuta(e),
        ...(e.abbinato === true ? { abbinato: true } : {}), ...(typeof e.perLato === 'boolean' ? { perLato: e.perLato } : {}), ...(RUOLI_AMMESSI.includes(e.ruolo) ? { ruolo: e.ruolo } : {}),
        intent: e.intent || '', loadCriterion: e.loadCriterion || '', note: e.note || '', progression: e.progression || '', rationale: e.rationale || '',
        alternatives: Array.isArray(e.alternatives) ? e.alternatives.filter((a) => knownExerciseIds.has(a)) : [],
      });
    });
    let esercizi = exercises;
    if (exMap) {
      const n = normalizza(exercises, exMap);
      esercizi = n.exercises;
      for (const r of n.rimossi) avvisi.push(`${where}, esercizio ${r.indice + 1}: superset non applicato. ${r.motivo}`);
    } else esercizi = exercises.map(({ abbinato, ...r }) => r);
    sessions.push({ id: uid('ses'), name: s.name.trim(), order: i, weekdays: Array.isArray(weekdays) ? [...weekdays].sort() : [], exercises: esercizi });
  });
  if (errors.length) return { ok: false, errors: errors.slice(0, 8) };
  return { ok: true, errors: [], avvisi, program: { name, goal: (obj.goal || '').trim(), sessions } };
}

// Seduta successiva nella rotazione: segue l'ultima svolta (completata o parziale) di questa scheda.
export function nextSessionIndex(version, workouts, programId) {
  const n = version.sessions.length;
  if (!n) return -1;
  const last = [...workouts]
    .filter((w) => w.source?.programId === programId && ['completata', 'parziale'].includes(w.status))
    .sort((a, b) => (b.date + b.startedAt).localeCompare(a.date + a.startedAt))[0];
  if (!last) return 0;
  const idx = version.sessions.findIndex((s) => s.id === last.source.sessionId);
  return idx < 0 ? 0 : (idx + 1) % n;
}

// Valori iniziali delle serie: ricalcati sull'ultima volta (stesso numero di serie), se esiste.
export function prefillSets(plan, measure, last, { perLato = false } = {}) {
  const time = measure === 'time' || measure === 'kg_time';
  const out = [];
  const lastSets = last?.sets || [];
  for (let i = 0; i < (plan?.sets || 0); i++) {
    const side = i % 2 === 0 ? 'dx' : 'sx';
    const compatibili = perLato && lastSets.some((s) => s.side) ? lastSets.filter((s) => s.side === side) : lastSets;
    const indice = compatibili === lastSets ? i : Math.floor(i / 2);
    const ref = compatibili[Math.min(indice, compatibili.length - 1)];
    const misura = (valore, min, max) => valore != null && valore >= (min ?? 0) && valore <= (max ?? Infinity) ? valore : min ?? max ?? null;
    out.push({
      // un peso corporeo automatico non si copia: diventerebbe un vecchio peso scritto come carico (si ricalcola dal profilo)
      // una serie corretta «solo per oggi» riparte dal carico di prima (core/correzioneSerie.js)
      load: ref && ref.load != null && !ref.autoBodyweight ? ref.corretta?.da ?? ref.load : null,
      reps: time ? null : misura(ref?.reps, plan?.repsMin, plan?.repsMax),
      durationSec: time ? misura(ref?.durationSec, plan?.durationMin, plan?.durationMax) : null,
      side: null,
    });
  }
  return out;
}

// Traccia minima di una scheda eliminata. Le sedute svolte non dipendono dalla scheda (la prescrizione è copiata nella seduta),
// ma calendario, costanza e volume previsto delle settimane passate si calcolano da giorni e serie previste: per non cambiare
// quello storico restano solo questi dati. Si perdono motivazioni, note, criteri di carico, alternative e cronologia delle modifiche.
const CAMPI_PRESCRIZIONE_TRACCIA = ['id', 'exerciseId', 'sets', 'repsMin', 'repsMax', 'durationMin', 'durationMax', 'perLato', 'abbinato', 'ruolo'];
export function compattaScheda(program, versions) {
  const pick = (o, chiavi) => Object.fromEntries(chiavi.filter((k) => o[k] !== undefined && o[k] !== null).map((k) => [k, o[k]]));
  return {
    program: { ...pick(program, ['id', 'name', 'createdAt', 'planPeriods', 'activeVersionId']), archived: true, isCurrent: false, eliminata: true, updatedAt: program.updatedAt },
    versions: versions.map((v) => ({
      ...pick(v, ['id', 'programId', 'number', 'createdAt']),
      sessions: (v.sessions || []).map((x) => ({ ...pick(x, ['id', 'name', 'order', 'weekdays']), exercises: (x.exercises || []).map((e) => pick(e, CAMPI_PRESCRIZIONE_TRACCIA)) })),
    })),
  };
}
