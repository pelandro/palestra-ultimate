// Attività sportive fuori dalla palestra: allenamenti di Ultimate, corse, partite, tornei, riposi, test.
// Il carico è registrato solo se l'utente lo inserisce (durata × RPE): niente stime inventate.
import { uid } from './ids.js';
import { eachDay } from './dates.js';

export const TIPI_EVENTO = {
  ultimate: { label: 'Allenamento di Ultimate', breve: 'Ultimate', icona: 'disco', colore: 'ultimate' },
  corsa: { label: 'Corsa', breve: 'Corsa', icona: 'corsa', colore: 'corsa' },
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
      ...contestoCampo(out.actual),
    };
  }
  // dall'orologio (facoltativo): id delle attività di Garmin e le loro misure copiate nell'attività (come la prescrizione nella seduta:
  // restano anche se i dati Garmin si cancellano). Solo numeri misurati; il passo si calcola quando si mostra.
  if (out.garminIds != null) {
    const ids = [...new Set((Array.isArray(out.garminIds) ? out.garminIds : []).map(String).filter((x) => /^[\w-]{1,40}$/.test(x)))];
    if (ids.length) out.garminIds = ids; else delete out.garminIds;
  }
  // da Apple Salute (0.51, facoltativo): l'identificativo dell'attività, per non proporla due volte
  if (out.saluteId != null) { const id = String(out.saluteId); if (/^[\w-]{1,64}$/.test(id)) out.saluteId = id; else delete out.saluteId; }
  if (out.orologio != null) {
    const o = out.orologio || {};
    const pos = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
    const m = { durataMin: pos(o.durataMin), distanzaM: pos(o.distanzaM), fcMedia: pos(o.fcMedia), fcMax: pos(o.fcMax), n: pos(o.n) };
    if (m.durataMin) out.orologio = m; else delete out.orologio;
  }
  if (out.dailyActual != null) {
    const d = normalizzaGiornate(out.dailyActual);
    if (Object.keys(d).length) out.dailyActual = d; else delete out.dailyActual;
  }
  return out;
}

// Registrazione per giornata (tornei e attività di più giorni): { 'AAAA-MM-GG': { games, durationMin, rpe, note } }.
// Contiene solo le giornate compilate; i campi non compilati restano null.
function contestoCampo(r) {
  return {
    ...(typeof r?.azioniIntense === 'boolean' ? { azioniIntense: r.azioniIntense } : {}),
    ...(num(r?.durationMin) > 0 && ['orologio', 'manuale'].includes(r?.fonteDurata) ? { fonteDurata: r.fonteDurata } : {}),
  };
}

export function normalizzaGiornata(r) {
  return { games: num(r?.games), durationMin: num(r?.durationMin), rpe: num(r?.rpe), note: String(r?.note || '').trim(), ...contestoCampo(r) };
}
const giornataVuota = (r) => r.games == null && r.durationMin == null && r.rpe == null && !r.note && r.azioniIntense == null;
function normalizzaGiornate(obj) {
  const out = {};
  for (const [date, r] of Object.entries(obj || {})) {
    const n = normalizzaGiornata(r);
    if (!giornataVuota(n)) out[date] = n;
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
  if (e.orologio) {
    const o = e.orologio;
    if (!(o.durataMin > 0 && o.durataMin <= 1440)) err.push('Durata misurata dall\'orologio non valida.');
    if (o.distanzaM != null && !(o.distanzaM > 0 && o.distanzaM <= 500000)) err.push('Distanza misurata dall\'orologio non valida.');
    if ((o.fcMedia != null && !(o.fcMedia >= 20 && o.fcMedia <= 250)) || (o.fcMax != null && !(o.fcMax >= 20 && o.fcMax <= 250))) err.push('Battito misurato dall\'orologio non valido.');
  }
  if (e.actual) {
    const a = e.actual;
    if (a.durationMin != null && !(a.durationMin > 0 && a.durationMin <= 1440 * MAX_GIORNI_EVENTO)) err.push('Durata svolta non valida.');
    if (a.rpe != null && !(a.rpe >= 1 && a.rpe <= 10)) err.push('RPE da 1 a 10.');
    if (a.games != null && !(Number.isInteger(a.games) && a.games >= 0 && a.games <= 30)) err.push('Partite giocate non valide.');
  }
  if (e.dailyActual) {
    const giorni = e.date ? new Set(eachDay(e.date, e.endDate || e.date, MAX_GIORNI_EVENTO)) : new Set();
    for (const [d, r] of Object.entries(e.dailyActual)) {
      if (!DATA_RE.test(d)) { err.push('Giornata registrata non valida.'); continue; }
      if (giorni.size && !giorni.has(d)) err.push('Ci sono giornate già registrate fuori dalle nuove date: riporta le date o togli quei dati.');
      if (r.durationMin != null && !(r.durationMin > 0 && r.durationMin <= 1440)) err.push('Durata di una giornata: da 1 a 1440 minuti.');
      if (r.rpe != null && !(r.rpe >= 1 && r.rpe <= 10)) err.push('RPE di una giornata: da 1 a 10.');
      if (r.games != null && !(Number.isInteger(r.games) && r.games >= 0 && r.games <= 30)) err.push('Partite di una giornata: da 0 a 30.');
    }
  }
  return [...new Set(err)];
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

// ---- Carico. Sempre e solo da dati inseriti dall'utente (RPE × minuti); un valore ripartito è dichiarato stimato.
// Modalità di registrazione di un evento svolto:
//   'giornaliera'  almeno una giornata compilata (tornei e attività di più giorni): carico reale di ogni giornata;
//   'complessiva'  un solo blocco per tutto l'evento (registrazioni delle versioni precedenti e attività di un giorno);
//   null           nessun dato.
export function recordingMode(e) {
  if (e.dailyActual && Object.keys(e.dailyActual).length) return 'giornaliera';
  if (e.actual) return 'complessiva';
  return null;
}

const caricoDi = (r) => (r && r.rpe > 0 && r.durationMin > 0 ? Math.round(r.rpe * r.durationMin) : null);

// Una riga per ogni giornata dell'evento: dati registrati, carico (solo se ci sono RPE e durata) e se è stato registrato.
export function eventDayRows(e) {
  const days = eventDays(e);
  const mode = recordingMode(e);
  return days.map((date) => {
    const r = mode === 'giornaliera' ? e.dailyActual[date] || null : null;
    return { date, registrata: !!r, games: r?.games ?? null, durationMin: r?.durationMin ?? null, rpe: r?.rpe ?? null, note: r?.note || '', ...contestoCampo(r), load: caricoDi(r) };
  });
}

// Carico per giorno: [{date, load, stimato}]. Con la registrazione giornaliera vale il carico di ogni giornata
// (le giornate senza durata o RPE non hanno carico e non si stimano); con quella complessiva, se l'evento dura più
// giorni, il totale è ripartito in parti uguali e ogni giorno è segnato come stimato.
export function loadByDay(e) {
  if (e.status !== 'svolto') return [];
  const mode = recordingMode(e);
  if (mode === 'giornaliera') return eventDayRows(e).filter((r) => r.load != null).map((r) => ({ date: r.date, load: r.load, stimato: false }));
  const l = caricoDi(e.actual);
  if (l == null) return [];
  const days = eventDays(e);
  if (days.length <= 1) return [{ date: days[0] || e.date, load: l, stimato: false }];
  const quota = Math.floor(l / days.length);
  const resto = l % days.length;
  return days.map((date, i) => ({ date, load: quota + (i < resto ? 1 : 0), stimato: true }));
}

// Carico totale dell'evento (somma delle giornate registrate, oppure il blocco complessivo), o null se non c'è.
export function eventLoad(e) {
  if (e.status !== 'svolto') return null;
  if (recordingMode(e) === 'giornaliera') {
    const rows = eventDayRows(e).filter((r) => r.load != null);
    return rows.length ? rows.reduce((t, r) => t + r.load, 0) : null;
  }
  return caricoDi(e.actual);
}

// Un blocco legacy è una sola registrazione, con data di inizio. Le
// giornate reali si contano individualmente solo se registrate come tali.
export function dateRegistrazioni(e) {
  if (!isActive(e) || e.status !== 'svolto' || e.type === 'riposo') return [];
  return recordingMode(e) === 'giornaliera' ? eventDayRows(e).filter((r) => r.registrata).map((r) => r.date) : [e.date];
}

// Carico dell'evento dentro un intervallo di date (per settimane e periodi): {load, stimato, giorni}.
export function eventLoadInRange(e, from, to) {
  const parti = loadByDay(e).filter((x) => x.date >= from && x.date <= to);
  return { load: parti.reduce((t, x) => t + x.load, 0), stimato: parti.some((x) => x.stimato), giorni: parti.length };
}

// Elenca le date in cui un evento svolto non ha ancora durata e sforzo.
export function giorniCaricoMancante(e, from, to) {
  if (!isActive(e) || e.status !== 'svolto' || e.type === 'riposo') return [];
  const conCarico = new Set(loadByDay(e).map((x) => x.date));
  return eventDays(e).filter((d) => d >= from && d <= to && !conCarico.has(d));
}

// Riepilogo di un evento a più giorni: giornate registrate, partite, durata e carico totali (null se nessun dato).
export function eventTotals(e) {
  const rows = eventDayRows(e);
  const sum = (k) => { const v = rows.filter((r) => r[k] != null); return v.length ? v.reduce((t, r) => t + r[k], 0) : null; };
  const conCarico = rows.filter((r) => r.load != null).length;
  return {
    mode: recordingMode(e),
    giorni: rows.length,
    registrate: rows.filter((r) => r.registrata).length,
    conCarico,
    games: sum('games'),
    durationMin: sum('durationMin'),
    load: eventLoad(e),
  };
}

export function eventsOn(events, date) {
  return events.filter((e) => isActive(e) && e.date <= date && (e.endDate || e.date) >= date);
}
