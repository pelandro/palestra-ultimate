// Una scheda scritta come la si scrive a mano («Squat 4x5, rec 3 min»), letta riga per riga (0.72). Nessuna intelligenza artificiale: regole
// semplici, e ogni riga resta accanto a ciò che si è capito, perché la conferma è di chi la importa. Ciò che non si capisce si dice, non si inventa.
import { newPrescription } from './programs.js';
import { GIORNI_NOMI } from './dates.js';
import { uid } from './ids.js';

const VUOTE = new Set(['con', 'alla', 'allo', 'alle', 'ai', 'al', 'a', 'di', 'da', 'la', 'il', 'lo', 'le', 'i', 'gli', 'su', 'sulla', 'sulle', 'in', 'per', 'the', 'and', 'e', 'd', 'l', 'un', 'una']);
const piana = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const parole = (s) => piana(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !VUOTE.has(w));
const RADICE = 4; // da questa lunghezza «affondo» e «affondi», «stacco» e «stacchi» valgono uguale
const radice = (w) => (w.length > RADICE ? w.replace(/h?[aeio]$/, '') : w);
const uguali = (a, b) => radice(a) === radice(b);
const SOMIGLIANZA = 0.5; // metà delle parole in comune: sotto, l'esercizio si sceglie a mano

function somiglia(q, nome) {
  const n = parole(nome); if (!n.length) return 0;
  const presi = new Set(); let comuni = 0;
  for (const w of q) { const i = n.findIndex((x, k) => !presi.has(k) && uguali(w, x)); if (i >= 0) { presi.add(i); comuni += 1; } }
  return (2 * comuni) / (q.length + n.length);
}
// L'esercizio del catalogo più vicino a un nome: { ex, certo }. «Certo» solo se il nome (o un altro nome dell'esercizio) coincide.
export function trovaEsercizio(nome, esercizi) {
  const q = parole(nome); if (!q.length) return { ex: null, certo: false };
  let meglio = { ex: null, v: 0 };
  for (const ex of esercizi) {
    if (ex.archived) continue;
    const v = Math.max(...[ex.name, ex.name.replace(/\(.*?\)/g, ' '), ...(ex.aliases || [])].map((x) => somiglia(q, x)));
    if (v > meglio.v) meglio = { ex, v };
  }
  return meglio.v >= SOMIGLIANZA ? { ex: meglio.ex, certo: meglio.v === 1 } : { ex: null, certo: false };
}

const MINUTO = 60; const MINUTI_MAX = 10; // «rec 3» sono minuti, «rec 90» secondi
const UNITA = '(minut\\w*|min|m|\'|secondi|secondo|sec|s|")?';
const SCHEMA = new RegExp(`\\b(\\d{1,2}) ?(?:x|serie(?: da| di| per| x)?) ?(\\d{1,3})(?: ?(?:-|a) ?(\\d{1,3}))? ?${UNITA}(?![a-z0-9])`);
const SOLO_SERIE = /\b(\d{1,2}) ?(?:x ?(?:max|amrap|cedimento)|serie|set|sets)\b/;
const RECUPERO = new RegExp(`\\b(?:recupero|recuperi|rec|rest|pausa|riposo|r)\\b[ .:=]*(\\d{1,3})(?:(?: ?[':] ?)([0-5]\\d)\\b|(?: ?- ?\\d{1,3})? ?${UNITA}(?![a-z0-9]))`);
const RECUPERO_DOPO = new RegExp(`\\b(\\d{1,3}) ?${UNITA} (?:di )?(?:recupero|rec|rest|pausa|riposo)\\b`);
const RPE = /(?:@ ?)?\brpe ?[:=]? ?(\d{1,2}(?:[.,]5)?)\b|@ ?(\d(?:[.,]5)?|10)\b(?! ?%)/;
const CARICO = /@? ?\b\d{1,3}(?:[.,]\d{1,2})? ?(?:kg|chili|%)(?: ?(?:1 ?rm|del massimale))?/;
const TITOLO = /^(scheda|programma|piano|mesociclo|blocco)\b/; const SEDUTA = /^(seduta|giorno|giornata|day|allenamento|workout|sessione|sett\w* ?\d)\b/;
const GIORNO = GIORNI_NOMI.map((g) => { const k = piana(g); return new RegExp(`\\b(${k}|${k.slice(0, 3)})\\b`); });
const minuti = (u) => /^(m|')/.test(u || '');
const secondi = (n, u) => (minuti(u) || (!u && n <= MINUTI_MAX) ? n * MINUTO : n);

function leggiRiga(grezza) {
  const pulita = grezza.replace(/[×✕]/g, 'x').replace(/[–—−]/g, '-').replace(/[′’‘`]/g, '\'').replace(/[″“”]|''/g, '"').replace(/\t(\d{1,2})\t(\d{1,3}(?: ?- ?\d{1,3})?)(?=\t|$)/, ' $1x$2 ').replace(/\s+/g, ' ').trim();
  const sigla = pulita.match(/^([a-z])([1-4])[).:\- ]+(?=\S)/i); // A1, A2: una coppia
  let resto = (sigla ? pulita.slice(sigla[0].length) : pulita).replace(/^(?:[-•*·▪◦]|\d{1,2}[).](?!\d))\s*/, '');
  const prendi = (re) => { const m = piana(resto).match(re); if (!m) return null; resto = `${resto.slice(0, m.index)}  ${resto.slice(m.index + m[0].length)}`; return m; };
  const rec = prendi(RECUPERO) || prendi(RECUPERO_DOPO); const rpe = prendi(RPE); const kg = prendi(CARICO); const s = prendi(SCHEMA); const solo = s ? null : prendi(SOLO_SERIE);
  const dose = {};
  if (s) { dose.sets = Number(s[1]); const a = Number(s[2]); const b = Number(s[3] || s[2]); if (s[4] === 'm' && a > MINUTI_MAX) dose.note = `${s[2]} m`; else if (s[4]) dose.durata = minuti(s[4]) ? [a * MINUTO, b * MINUTO] : [a, b]; else dose.numeri = [Math.min(a, b), Math.max(a, b)]; }
  if (solo) dose.sets = Number(solo[1]);
  if (rec) dose.restSec = rec[2] && /^\d/.test(rec[2]) ? Number(rec[1]) * MINUTO + Number(rec[2]) : secondi(Number(rec[1]), rec[3] || (/^\d/.test(rec[2] || '') ? '' : rec[2]));
  if (rpe) dose.rpe = Number(String(rpe[1] || rpe[2]).replace(',', '.'));
  if (kg) dose.note = kg[0].replace(/^@ ?/, '').trim();
  const nome = resto.replace(/\b(per|a) (lato|gamba|braccio|parte)\b|\/ ?(lato|gamba|braccio)\b|\b(ripetizioni|ripetizione|reps?|rip)\b/gi, ' ').replace(/[,;:|/()[\]]+/g, ' ').replace(/(^|\s)-+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  return { testo: pulita, nome, dose, sigla: sigla ? sigla[1].toLowerCase() + sigla[2] : null, conDose: !!(s || solo) };
}

// La prescrizione di una riga con l'esercizio scelto: ciò che manca lo mette il catalogo. Serve anche quando si cambia l'esercizio di una riga.
export function prescrizioneDaRiga(riga, ex) {
  const pe = newPrescription(ex); const { sets, numeri, durata, restSec, rpe, note } = riga.dose;
  if (sets) pe.sets = sets;
  const aTempo = ex.measure === 'time' || ex.measure === 'kg_time';
  if (aTempo && (durata || numeri)) [pe.durationMin, pe.durationMax] = durata || numeri;
  if (!aTempo && numeri) [pe.repsMin, pe.repsMax] = numeri;
  if (restSec != null) pe.restSec = restSec;
  if (rpe) pe.rpe = rpe;
  if (note) pe.note = `Nel testo: ${note}`;
  if (riga.abbinato) pe.abbinato = true;
  return pe;
}
export const mancaDose = (riga, ex) => !riga.dose.sets || !(riga.dose.numeri || (riga.dose.durata && (ex?.measure === 'time' || ex?.measure === 'kg_time')));

// Dal testo a { nome, sedute: [{ id, nome, weekdays, righe: [{ id, testo, nome, dose, exId, certo }] }], ignorate: [righe non capite] }.
export function leggiScheda(testo, esercizi) {
  const out = { nome: '', sedute: [], ignorate: [] }; let ora = null; let prima = null;
  const apri = (nome, weekdays = []) => { ora = { id: uid('s'), nome, weekdays, righe: [] }; out.sedute.push(ora); prima = null; };
  for (const grezza of String(testo || '').split(/\r?\n/)) {
    if (!grezza.trim() || /^[\s\-=_*#]+$/.test(grezza)) continue;
    const r = leggiRiga(grezza.replace(/^\s*#+\s*/, '').replace(/\*\*/g, '')); const n = piana(r.testo);
    if (!r.conDose) {
      const giorni = GIORNO.flatMap((re, i) => (re.test(n) ? [i + 1] : []));
      const intero = r.testo.replace(/[:\-\s]+$/, '');
      if (SEDUTA.test(n) || giorni.length || /^[a-e]$/.test(n.replace(/[:.)]/g, ''))) { apri(/^[a-e]$/i.test(intero) ? `Seduta ${intero.toUpperCase()}` : intero, giorni); continue; }
      if (TITOLO.test(n) && !out.nome) { out.nome = intero; continue; }
      // una riga che dice solo il recupero o lo sforzo vale per l'esercizio sopra
      if (!parole(r.nome).filter((w) => !['tra', 'serie', 'le', 'ogni'].includes(w)).length) { if (prima) Object.assign(prima.dose, r.dose); continue; }
      const t = trovaEsercizio(r.nome, esercizi);
      if (!t.certo) { if (/:$/.test(r.testo)) apri(intero); else if (!out.nome && !out.sedute.length) out.nome = intero; else out.ignorate.push(r.testo); continue; }
    }
    if (!ora) apri('Seduta A');
    const { ex, certo } = trovaEsercizio(r.nome, esercizi);
    const riga = { id: uid('r'), testo: r.testo, nome: r.nome, dose: r.dose, exId: ex?.id || null, certo };
    if (prima && r.sigla && prima.sigla && r.sigla[0] === prima.sigla[0] && Number(r.sigla[1]) === Number(prima.sigla[1]) + 1) riga.abbinato = true;
    ora.righe.push(riga); prima = Object.assign(riga, { sigla: r.sigla });
  }
  out.sedute = out.sedute.filter((s) => s.righe.length);
  return out;
}

// Le righe confermate diventano la scheda da controllare con validateProgramDraft.
export function schedaDaRighe({ nome, sedute }, exMap) {
  return { name: nome.trim() || 'Scheda importata', sessions: sedute.map((s) => ({ name: s.nome, weekdays: s.weekdays, exercises: s.righe.filter((r) => exMap.has(r.exId)).map((r) => prescrizioneDaRiga(r, exMap.get(r.exId))) })).filter((s) => s.exercises.length) };
}
