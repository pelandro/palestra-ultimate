// Formato di esportazione aperto (JSON) e validazione prima dell'importazione.
// Un file che non supera la validazione non tocca mai i dati esistenti.
import { STATI } from './workout.js';
import { TIPI_EVENTO, STATI_EVENTO } from './eventi.js';
import { VERSIONE_APP } from './versione.js';

export const APP_ID = 'palestra-ultimate';
// Formato 2: attività sportive (events) e test atletici (tests). Formato 3: proposte di schede (proposals).
// Formato 4: diario del recupero (recovery).
// I file dei formati precedenti si convertono da soli (migrateBackup) e restano importabili.
export const FORMATO = 4;
export const STORES = ['exercises', 'programs', 'programVersions', 'workouts', 'profileHistory', 'kv', 'events', 'tests', 'proposals', 'recovery'];
export const STATI_PROPOSTA = ['in_revisione', 'approvata', 'rifiutata'];
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

export function buildBackup(dump, now, appVersion = VERSIONE_APP) {
  const data = {};
  for (const s of STORES) data[s] = dump[s] || [];
  return { app: APP_ID, formato: FORMATO, exportedAt: now, appVersion, data };
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Converte un backup di un formato precedente nel formato attuale, senza perdere nulla.
export function migrateBackup(obj) {
  if (!obj || typeof obj !== 'object' || !obj.data || typeof obj.data !== 'object') return obj;
  let out = { ...obj, data: { ...obj.data } };
  const da = out.formato;
  if (out.formato === 1) {
    out.data.events = out.data.events || [];
    out.data.tests = out.data.tests || [];
    out = { ...out, formato: 2 };
  }
  if (out.formato === 2) {
    out.data.proposals = out.data.proposals || [];
    out = { ...out, formato: 3 };
  }
  if (out.formato === 3) {
    out.data.recovery = out.data.recovery || [];
    out = { ...out, formato: 4 };
  }
  if (da !== out.formato) out = { ...out, migratedFrom: da };
  return out;
}

export function validateBackup(obj) {
  const errors = [];
  if (!isObj(obj)) return { ok: false, errors: ['Il file non è un backup valido.'], counts: {} };
  if (obj.app !== APP_ID) errors.push('Il file non proviene da questa app.');
  if (!Number.isInteger(obj.formato)) errors.push('Manca la versione del formato.');
  else if (obj.formato > FORMATO) errors.push('Il backup è stato creato da una versione più recente dell\'app.');
  if (!isObj(obj.data)) {
    errors.push('Mancano i dati.');
    return { ok: false, errors, counts: {} };
  }
  const counts = {};
  for (const s of STORES) {
    const arr = obj.data[s];
    if (arr === undefined) { counts[s] = 0; continue; }
    if (!Array.isArray(arr)) { errors.push(`«${s}» non è un elenco.`); continue; }
    counts[s] = arr.length;
    const seen = new Set();
    arr.forEach((d, i) => {
      if (!isObj(d) || typeof d.id !== 'string' || !d.id) { errors.push(`${s}[${i}]: manca l'identificativo.`); return; }
      if (seen.has(d.id)) errors.push(`${s}: identificativo duplicato «${d.id}».`);
      seen.add(d.id);
    });
  }
  for (const w of obj.data.workouts || []) {
    if (!isObj(w)) continue;
    if (typeof w.date !== 'string' || !DATA_RE.test(w.date)) errors.push(`Seduta ${w.id}: data non valida.`);
    if (!STATI.includes(w.status)) errors.push(`Seduta ${w.id}: stato non valido.`);
    if (!Array.isArray(w.entries)) errors.push(`Seduta ${w.id}: mancano gli esercizi.`);
    else for (const e of w.entries) if (!isObj(e) || !Array.isArray(e.sets)) errors.push(`Seduta ${w.id}: esercizio non valido.`);
  }
  for (const e of obj.data.events || []) {
    if (!isObj(e)) continue;
    if (typeof e.date !== 'string' || !DATA_RE.test(e.date)) errors.push(`Attività ${e.id}: data non valida.`);
    if (!TIPI_EVENTO[e.type]) errors.push(`Attività ${e.id}: tipo non valido.`);
    if (!STATI_EVENTO[e.status]) errors.push(`Attività ${e.id}: stato non valido.`);
  }
  for (const t of obj.data.tests || []) {
    if (!isObj(t)) continue;
    if (typeof t.date !== 'string' || !DATA_RE.test(t.date)) errors.push(`Test ${t.id}: data non valida.`);
    if (typeof t.value !== 'number' || !Number.isFinite(t.value)) errors.push(`Test ${t.id}: risultato non valido.`);
  }
  for (const p of obj.data.proposals || []) {
    if (!isObj(p)) continue;
    if (!STATI_PROPOSTA.includes(p.status)) errors.push(`Proposta ${p.id}: stato non valido.`);
    if (!isObj(p.proposal) || !Array.isArray(p.proposal.sessions)) errors.push(`Proposta ${p.id}: contenuto non valido.`);
  }
  for (const r of obj.data.recovery || []) {
    if (!isObj(r)) continue;
    if (typeof r.date !== 'string' || !DATA_RE.test(r.date)) errors.push(`Recupero ${r.id}: data non valida.`);
  }
  for (const v of obj.data.programVersions || []) {
    if (isObj(v) && !Array.isArray(v.sessions)) errors.push(`Versione ${v.id}: mancano le sedute.`);
  }
  return { ok: errors.length === 0, errors: errors.slice(0, 8), counts };
}

// CSV delle serie (una riga per serie), per aprire lo storico in un foglio di calcolo.
const q = (v) => {
  const s = v == null ? '' : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function setsToCsv(workouts) {
  const head = ['data', 'seduta', 'stato', 'esercizio', 'serie', 'lato', 'carico_kg', 'peso_corporeo', 'ripetizioni', 'durata_s', 'rpe', 'rir', 'svolta', 'riscaldamento', 'disagio', 'nota'];
  const rows = [head.join(',')];
  for (const w of [...workouts].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const e of w.entries) {
      e.sets.filter((s) => !s.deletedAt).forEach((s, i) => {
        rows.push([w.date, w.name, w.status, e.exerciseName, i + 1, s.side || '', s.load ?? '', s.autoBodyweight ? 'sì' : '', s.reps ?? '', s.durationSec ?? '', s.rpe ?? '', s.rir ?? '', s.done ? 'sì' : 'no', s.warmup ? 'sì' : '', s.flag ? 'sì' : '', s.note || ''].map(q).join(','));
      });
    }
  }
  return rows.join('\n') + '\n';
}
