// Profilo atleta: campi predisposti ma VUOTI. Nessun valore inventato né predefinito.
import { ATTREZZI } from './catalog.js';

export const PROFILE_FIELDS = [
  { group: 'Dati di base', items: [
    { key: 'nome', label: 'Nome o soprannome', type: 'text' },
    { key: 'eta', label: 'Età', type: 'number', unit: 'anni', min: 10, max: 99, int: true },
    { key: 'altezzaCm', label: 'Altezza', type: 'number', unit: 'cm', min: 100, max: 230, int: true },
    { key: 'pesoKg', label: 'Peso corporeo', type: 'number', unit: 'kg', min: 30, max: 250, step: 0.1, dec: 1 },
  ] },
  { group: 'Esperienza', items: [
    { key: 'esperienzaPalestra', label: 'Esperienza in palestra', type: 'select', options: ['', 'Nessuna o quasi', 'Meno di 1 anno', '1–3 anni', 'Più di 3 anni'] },
    { key: 'livelloTecnico', label: 'Livello tecnico degli esercizi', type: 'textarea', hint: 'Quali esercizi sai eseguire bene, quali vuoi imparare.' },
  ] },
  { group: 'Ultimate', items: [
    { key: 'ruoli', label: 'Ruolo o ruoli', type: 'text', hint: 'Per esempio handler, cutter, difesa.' },
    { key: 'caratteristiche', label: 'Caratteristiche di gioco', type: 'textarea' },
    { key: 'faseStagione', label: 'Fase della stagione', type: 'select', options: ['', 'Fuori stagione', 'Preparazione', 'In stagione', 'Pausa o recupero'] },
  ] },
  { group: 'Obiettivi e disponibilità', items: [
    { key: 'obiettivi', label: 'Obiettivi e priorità', type: 'textarea' },
    { key: 'giorniSettimana', label: 'Giorni di palestra a settimana', type: 'number', min: 0, max: 7, int: true },
    { key: 'minutiSeduta', label: 'Durata massima di una seduta', type: 'number', unit: 'min', min: 10, max: 240, int: true },
    { key: 'attrezzatura', label: 'Attrezzatura disponibile', type: 'equipment' },
  ] },
  { group: 'Limitazioni (facoltativo)', items: [
    { key: 'limitazioni', label: 'Limitazioni, esercizi non tollerati, infortuni passati', type: 'textarea', hint: 'Solo se vuoi inserirli. L\'app non fa diagnosi né propone riabilitazione.' },
  ] },
  { group: 'Note', items: [
    { key: 'note', label: 'Note libere', type: 'textarea' },
  ] },
];

export const PROFILE_KEYS = PROFILE_FIELDS.flatMap((g) => g.items.map((i) => i.key));

export function emptyProfile() {
  const f = {};
  for (const k of PROFILE_KEYS) f[k] = k === 'attrezzatura' ? [] : '';
  return f;
}

export function diffProfile(before, after) {
  const changes = [];
  for (const k of PROFILE_KEYS) {
    const a = JSON.stringify(before[k] ?? '');
    const b = JSON.stringify(after[k] ?? '');
    if (a !== b) changes.push({ field: k, from: before[k] ?? '', to: after[k] ?? '' });
  }
  return changes;
}

export function isProfileEmpty(f) {
  return PROFILE_KEYS.every((k) => (Array.isArray(f[k]) ? f[k].length === 0 : f[k] === '' || f[k] == null));
}

// ---- Validazione (nel core: vale per qualunque schermata, importazione o strumento, non solo per i campi della pagina)
export const LIMITE_TESTO = 200; // campi di una riga
export const LIMITE_TESTO_LUNGO = 4000; // campi di più righe

const NUMERO_RE = /^\d+([.,]\d+)?$/; // niente segno, niente esponente, niente separatori delle migliaia
const fmtLimite = (f) => `da ${f.min} a ${f.max}${f.unit ? ` ${f.unit}` : ''}`;

// Un numero scritto dall'utente: «76,5», «76.5» e «76» valgono; «-5», «1e3», «abc», «76 kg» no.
// Restituisce {value} (numero o '' se vuoto) oppure {error}.
export function parseNumeroProfilo(raw, f) {
  if (raw == null || raw === '') return { value: '' };
  let v;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { error: `${f.label}: numero non valido.` };
    v = raw;
  } else {
    const t = String(raw).trim();
    if (t === '') return { value: '' };
    if (!NUMERO_RE.test(t)) return { error: `${f.label}: scrivi solo un numero${f.int ? ' intero' : ''} (per esempio ${f.int ? f.min : '76,5'}).` };
    v = Number(t.replace(',', '.'));
  }
  if (f.int && !Number.isInteger(v)) return { error: `${f.label}: serve un numero intero.` };
  if (!(v >= f.min && v <= f.max)) return { error: `${f.label}: ${fmtLimite(f)}.` };
  const dec = f.dec ?? 0;
  return { value: dec ? Math.round(v * 10 ** dec) / 10 ** dec : v };
}

// Controlla e normalizza un profilo. `errors` ha una voce per ogni campo non valido (chiave → messaggio);
// `fields` contiene i valori ripuliti (numeri veri, testi senza spazi inutili) solo se `ok`.
export function validaProfilo(fields) {
  const errors = {};
  const out = { ...emptyProfile() };
  for (const g of PROFILE_FIELDS) {
    for (const f of g.items) {
      const raw = fields[f.key];
      if (f.type === 'number') {
        const r = parseNumeroProfilo(raw, f);
        if (r.error) errors[f.key] = r.error; else out[f.key] = r.value;
      } else if (f.type === 'select') {
        const v = raw ?? '';
        if (!f.options.includes(v)) errors[f.key] = `${f.label}: scelta non valida.`; else out[f.key] = v;
      } else if (f.type === 'equipment') {
        const arr = Array.isArray(raw) ? raw : [];
        const sconosciuti = arr.filter((k) => !(k in ATTREZZI));
        if (!Array.isArray(raw) && raw != null && raw !== '') errors[f.key] = `${f.label}: elenco non valido.`;
        else if (sconosciuti.length) errors[f.key] = `${f.label}: voce non riconosciuta (${sconosciuti[0]}).`;
        else out[f.key] = [...new Set(arr)];
      } else {
        const t = String(raw ?? '').trim();
        const max = f.type === 'textarea' ? LIMITE_TESTO_LUNGO : LIMITE_TESTO;
        if (t.length > max) errors[f.key] = `${f.label}: al massimo ${max} caratteri (ora ${t.length}).`; else out[f.key] = t;
      }
    }
  }
  const ok = Object.keys(errors).length === 0;
  return { ok, errors, fields: ok ? out : null };
}
