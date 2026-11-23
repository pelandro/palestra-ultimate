// Diario del recupero: una registrazione facoltativa al giorno con quattro sensazioni soggettive (1–5) e una nota.
// Sono percezioni dell'utente, non misure: nessun punteggio complessivo, nessuna soglia, nessuna indicazione
// automatica e nessuna diagnosi. Servono solo a leggere l'andamento accanto al carico registrato.
import { weekStart } from './dates.js';

// Scala 1–5. `alto` dice cosa significa il valore alto (utile solo per le etichette: l'app non lo interpreta).
export const CAMPI_RECUPERO = [
  { key: 'sonno', label: 'Qualità del sonno', min: 'Pessima', max: 'Ottima' },
  { key: 'stanchezza', label: 'Stanchezza generale', min: 'Nessuna', max: 'Molta' },
  { key: 'indolenzimento', label: 'Indolenzimento muscolare', min: 'Nessuno', max: 'Forte' },
  { key: 'recupero', label: 'Sensazione di recupero', min: 'Per niente', max: 'Completo' },
];
export const CHIAVI_RECUPERO = CAMPI_RECUPERO.map((c) => c.key);
export const MAX_NOTA_RECUPERO = 500;

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

// Un record per giorno, con ID stabile: salvare di nuovo lo stesso giorno aggiorna, non duplica.
export const recoveryId = (date) => `rec-${date}`;

export function newRecovery(fields, now) {
  const r = { id: recoveryId(fields.date), date: fields.date, note: '', createdAt: now, updatedAt: now, deletedAt: null };
  for (const k of CHIAVI_RECUPERO) r[k] = null;
  return normalizeRecovery({ ...r, ...fields, id: recoveryId(fields.date) });
}

export function normalizeRecovery(r) {
  const out = { ...r };
  for (const k of CHIAVI_RECUPERO) out[k] = out[k] === '' || out[k] == null ? null : Number(out[k]);
  out.note = String(out.note || '').trim();
  return out;
}

export const hasRecoveryData = (r) => CHIAVI_RECUPERO.some((k) => r[k] != null) || !!r.note;

export function validateRecovery(r) {
  const err = [];
  if (!DATA_RE.test(r.date || '')) err.push('Serve una data.');
  for (const c of CAMPI_RECUPERO) {
    if (r[c.key] != null && !(Number.isInteger(r[c.key]) && r[c.key] >= 1 && r[c.key] <= 5)) err.push(`${c.label}: da 1 a 5.`);
  }
  if (r.note && r.note.length > MAX_NOTA_RECUPERO) err.push(`La nota può avere al massimo ${MAX_NOTA_RECUPERO} caratteri.`);
  if (!hasRecoveryData(r)) err.push('Indica almeno una sensazione o scrivi una nota.');
  return err;
}

const media = (vals) => (vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null);

// Medie per campo in un periodo, solo sui giorni in cui il campo è stato compilato: {sonno: {media, giorni}, …, giorni}.
export function recoverySummary(records, from, to) {
  const rs = records.filter((r) => !r.deletedAt && r.date >= from && r.date <= to);
  const out = { giorni: rs.length };
  for (const k of CHIAVI_RECUPERO) {
    const vals = rs.map((r) => r[k]).filter((v) => v != null);
    out[k] = { media: media(vals), giorni: vals.length };
  }
  return out;
}

// Una riga per settimana (lunedì) con le medie dei campi compilati e il numero di giorni registrati.
export function weeklyRecovery(records, from, to) {
  const byWeek = new Map();
  for (const r of records.filter((x) => !x.deletedAt && x.date >= from && x.date <= to)) {
    const wk = weekStart(r.date);
    if (!byWeek.has(wk)) byWeek.set(wk, []);
    byWeek.get(wk).push(r);
  }
  return [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, rs]) => {
    const row = { week, giorni: rs.length };
    for (const k of CHIAVI_RECUPERO) row[k] = media(rs.map((r) => r[k]).filter((v) => v != null));
    return row;
  });
}
