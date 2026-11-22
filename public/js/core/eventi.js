// Attività sportive fuori dalla palestra: allenamenti di Ultimate, partite, tornei, riposi, test.
// Il carico è registrato solo se l'utente lo inserisce (durata × RPE): niente stime inventate.
import { uid } from './ids.js';
import { eachDay } from './dates.js';

export const TIPI_EVENTO = {
  ultimate: { label: 'Allenamento di Ultimate', breve: 'Ultimate', icona: 'disco', colore: 'ultimate' },
  partita: { label: 'Partita', breve: 'Partita', icona: 'partita', colore: 'torneo' },
  torneo: { label: 'Torneo', breve: 'Torneo', icona: 'trofeo', colore: 'torneo', piuGiorni: true },
  riposo: { label: 'Riposo', breve: 'Riposo', icona: 'luna', colore: 'riposo' },
  test: { label: 'Test atletici', breve: 'Test', icona: 'cronometro', colore: 'test' },
  altro: { label: 'Altra attività (per esempio un raduno)', breve: 'Attività', icona: 'stella', colore: 'altro', piuGiorni: true },
};

export const STATI_EVENTO = { programmato: 'In programma', svolto: 'Svolto', saltato: 'Saltato', annullato: 'Annullato' };
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const ORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAX_GIORNI_EVENTO = 14;

const num = (v) => (v === '' || v == null ? null : Number(v));

export function newEvent(fields, now) {
  const type = fields.type || 'ultimate';
  return normalizeEvent({
    id: uid('ev'),
    type,
    title: '',
    date: '',
    endDate: '',
    time: '',
    plannedMin: null,
    gamesPlanned: null,
    location: '',
    priority: '',
    note: '',
    status: 'programmato',
    actual: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...fields,
  });
}

export function normalizeEvent(e) {
  const out = { ...e };
  out.title = String(out.title || '').trim();
  out.location = String(out.location || '').trim();
  out.note = String(out.note || '').trim();
  out.time = out.time || '';
  out.plannedMin = num(out.plannedMin);
  out.gamesPlanned = num(out.gamesPlanned);
  // Solo tornei e «altre attività» (per esempio un raduno) possono durare più giorni.
  const multi = TIPI_EVENTO[out.type]?.piuGiorni;
  // Una fine prima dell'inizio non si corregge in silenzio: la segnala validateEvent.
  out.endDate = multi && out.endDate ? out.endDate : out.date;
  if (out.actual) {
    out.actual = {
      durationMin: num(out.actual.durationMin),
      rpe: num(out.actual.rpe),
      games: num(out.actual.games),
      note: String(out.actual.note || '').trim(),
    };
  }
  return out;
}

export function validateEvent(e) {
  const err = [];
  if (!TIPI_EVENTO[e.type]) err.push('Tipo di attività non valido.');
  if (!DATA_RE.test(e.date || '')) err.push('Serve una data.');
  if (e.endDate && !DATA_RE.test(e.endDate)) err.push('Data di fine non valida.');
  if (e.endDate && e.date && e.endDate < e.date) err.push('La fine non può precedere l\'inizio.');
  if (e.date && e.endDate && eachDay(e.date, e.endDate).length > MAX_GIORNI_EVENTO) err.push(`Un evento può durare al massimo ${MAX_GIORNI_EVENTO} giorni.`);
  if (e.time && !ORA_RE.test(e.time)) err.push('Orario non valido.');
  if (e.plannedMin != null && !(e.plannedMin > 0 && e.plannedMin <= 1440)) err.push('Durata prevista non valida.');
  if (e.gamesPlanned != null && !(Number.isInteger(e.gamesPlanned) && e.gamesPlanned >= 0 && e.gamesPlanned <= 30)) err.push('Numero di partite non valido.');
  if (!STATI_EVENTO[e.status]) err.push('Stato non valido.');
  if (e.actual) {
    const a = e.actual;
    if (a.durationMin != null && !(a.durationMin > 0 && a.durationMin <= 1440 * MAX_GIORNI_EVENTO)) err.push('Durata svolta non valida.');
    if (a.rpe != null && !(a.rpe >= 1 && a.rpe <= 10)) err.push('RPE da 1 a 10.');
    if (a.games != null && !(Number.isInteger(a.games) && a.games >= 0 && a.games <= 30)) err.push('Partite giocate non valide.');
  }
  return err;
}

export function eventTitle(e) {
  return e.title || TIPI_EVENTO[e.type]?.label || 'Attività';
}

export function eventDays(e) {
  return eachDay(e.date, e.endDate || e.date, MAX_GIORNI_EVENTO);
}

export function isActive(e) {
  return !e.deletedAt && e.status !== 'annullato';
}

// Carico interno della sessione (session RPE × minuti), solo se registrato davvero.
export function eventLoad(e) {
  const a = e.actual;
  if (e.status !== 'svolto' || !a || !(a.rpe > 0) || !(a.durationMin > 0)) return null;
  return Math.round(a.rpe * a.durationMin);
}

export function eventsOn(events, date) {
  return events.filter((e) => isActive(e) && e.date <= date && (e.endDate || e.date) >= date);
}
