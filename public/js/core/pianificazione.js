// Programmazione settimanale: sedute PREVISTE (dai giorni scelti nella scheda) e sedute SVOLTE.
// Le previste si calcolano, non si salvano: così lo storico resta solo ciò che è successo davvero.
// Esiti possibili di una seduta prevista: completata, parziale, in_corso, saltata, spostata,
// non_registrata (passata senza esito) o programmata (oggi o futura).
// Le sedute non svolte NON si accumulano: si propone sempre e solo la prossima.
import { isoWeekday, eachDay, addDays } from './dates.js';
import { periodiEffettivi } from './blocco.js';
import { fermoIl } from './fermo.js';

// Periodi in cui una scheda è stata quella attuale: [{start, end|null}].
export function inPeriod(periods, date) {
  return (periods || []).some((p) => p.start <= date && (!p.end || p.end >= date));
}

// Versione in vigore in un giorno: l'ultima creata entro quel giorno (o la prima, se nessuna).
export function versionAt(versions, date) {
  const sorted = [...versions].sort((a, b) => a.number - b.number);
  let v = sorted[0] || null;
  for (const x of sorted) if ((x.createdAt || '').slice(0, 10) <= date) v = x;
  return v;
}

export function hasSchedule(version) {
  return !!version?.sessions?.some((s) => s.weekdays?.length);
}

// Settimana modificata (core/settimana.js) in vigore in un giorno: vale dal giorno scelto alla domenica, poi torna la scheda.
const GIORNI_DOPO_LUNEDI = 6;
export const settimanaDel = (program, date) => (program.settimane || []).find((x) => !x.annullata && date >= x.dal && date <= addDays(x.weekStart, GIORNI_DOPO_LUNEDI)) || null;

// La seduta che una previsione porta con sé: quella adattata per la settimana o quella della versione in vigore.
export function sedutaPrevista(programs, occ) {
  return occ.seduta || programs.find((x) => x.id === occ.programId)?.versions?.find((v) => v.id === occ.versionId)?.sessions?.find((s) => s.id === occ.sessionId) || null;
}

// programs: [{id, name, planPeriods, versions:[...], settimane:[...], ferme:[...]}]. Nei giorni in cui si è fermi (core/fermo.js) non si prevede nulla.
export function occurrences(programs, from, to) {
  const out = [];
  for (const p of programs) {
    if (!p.planPeriods?.length || !p.versions?.length) continue;
    const periodi = periodiEffettivi(p); // dopo la data di chiusura la scheda non prevede più sedute
    for (const date of eachDay(from, to)) {
      if (!inPeriod(periodi, date) || fermoIl(p.ferme, date)) continue;
      const sett = settimanaDel(p, date);
      const v = sett ? { id: sett.versionId, sessions: sett.sessions } : versionAt(p.versions, date);
      const wd = isoWeekday(date);
      for (const s of v?.sessions || []) {
        if (!s.weekdays?.includes(wd)) continue;
        const key = `${p.id}|${s.id}|${date}`;
        // una seduta di prima spostata in avanti e poi assorbita dalla settimana modificata non compare due volte
        if (!sett && (p.settimane || []).some((x) => !x.annullata && x.sostituite?.includes(key))) continue;
        out.push({ key, ...(sett ? { settimana: sett.id, settimanaAt: sett.createdAt, seduta: s } : {}), date, programId: p.id, programName: p.name, ...(p.isCurrent ? { schedaAttuale: true } : {}), versionId: v.id, sessionId: s.id, sessionName: s.name, planned: date });
      }
    }
  }
  return out;
}

const okDone = (w) => ['completata', 'parziale', 'in_corso'].includes(w.status);
const origKey = (programId, sessionId, planned) => `${programId}|${sessionId}|${planned}`;

// Abbina ogni seduta prevista all'esito registrato. I record «saltata» e «spostata» ricordano il
// giorno previsto originale (`plannedDate`): così una seduta spostata in un giorno in cui ce n'è già
// una uguale resta distinta (chiave propria), e saltarne una non tocca l'altra.
// Ordine: spostamenti (vale l'ultimo), salti, poi sedute svolte; ogni seduta svolta vale per una sola prevista.
export function resolvePlan(occs, workouts, today) {
  const live = workouts.filter((w) => w.status !== 'annullata' && w.source?.programId);
  const moved = new Map();
  const skipped = new Map();
  const recency = (w) => w.updatedAt || w.createdAt || '';
  for (const w of live) {
    const k = origKey(w.source.programId, w.source.sessionId, w.plannedDate || w.date);
    if (w.status === 'spostata' && w.movedTo) {
      const prev = moved.get(k);
      if (!prev || recency(w) >= recency(prev)) moved.set(k, w);
    }
    if (w.status === 'saltata') skipped.set(k, w);
  }
  // spostamenti e salti decisi prima di modificare la settimana erano per le sedute di prima
  const valePer = (o, w) => (w && o.settimanaAt && recency(w) < o.settimanaAt ? null : w);
  const all = [];
  for (const o of occs) {
    const m = valePer(o, moved.get(o.key));
    if (m && m.movedTo !== o.date) {
      all.push({ ...o, status: 'spostata', movedTo: m.movedTo, recordId: m.id });
      all.push({ ...o, key: `${o.key}|da:${o.date}`, date: m.movedTo, movedFrom: o.date, moveRecordId: m.id });
    } else all.push({ ...o });
  }
  // i salti valgono prima delle sedute svolte: una seduta saltata non «prende» un allenamento fatto
  for (const o of all) {
    if (o.status) continue;
    const sk = valePer(o, skipped.get(origKey(o.programId, o.sessionId, o.planned || o.date)));
    if (sk && sk.date === o.date) { o.status = 'saltata'; o.recordId = sk.id; o.reason = sk.skipReason || sk.note || ''; }
  }
  const used = new Set();
  const done = live.filter((w) => okDone(w) && !w.fuoriProgramma);
  // Prima le sedute svolte che ricordano il giorno previsto (`plannedDate`): cambiare la data effettiva non le fa
  // diventare «extra» né lascia la seduta prevista senza esito. La seduta prevista resta nel suo giorno
  // (conta per la costanza di quella settimana) e ricorda quando è stata svolta (`doneOn`).
  for (const o of all) {
    if (o.status) continue;
    const w = done.find((x) => !used.has(x.id) && x.plannedDate && x.source.programId === o.programId && (x.plannedSessionId || x.source.sessionId) === o.sessionId && x.plannedDate === (o.planned || o.date));
    if (w) { used.add(w.id); o.status = w.status; o.workoutId = w.id; if (w.date !== o.date) o.doneOn = w.date; }
  }
  for (const o of all) {
    if (o.status) continue;
    const w = done.find((x) => !used.has(x.id) && !x.plannedDate && x.date === o.date && x.source.programId === o.programId && x.source.sessionId === o.sessionId);
    if (w) { used.add(w.id); o.status = w.status; o.workoutId = w.id; }
  }
  for (const o of all) if (!o.status) o.status = o.date < today ? 'non_registrata' : 'programmata';
  const extra = live.filter((w) => okDone(w) && !used.has(w.id));
  return { items: all.sort((x, y) => x.date.localeCompare(y.date)), extra };
}

// Risolvi anche le origini fuori finestra delle sedute spostate e delle sedute
// registrate in una data diversa. La finestra limita il risultato, non le associazioni.
export function planInRange(programs, workouts, from, to, today) {
  const dentro = (date) => !!date && date >= from && date <= to;
  const origini = new Set();
  for (const w of workouts) {
    if (w.status === 'annullata' || !w.source?.programId) continue;
    const origine = w.plannedDate || w.date;
    if (!dentro(origine) && (dentro(w.movedTo) || (w.plannedDate && dentro(w.date)))) origini.add(origine);
  }
  const occs = occurrences(programs, from, to);
  for (const date of origini) occs.push(...occurrences(programs, date, date));
  const plan = resolvePlan(occs, workouts, today);
  return { items: plan.items.filter((o) => dentro(o.date)), extra: plan.extra.filter((w) => dentro(w.date)) };
}

// Costanza in un periodo: previste fino a oggi (le spostate contano nel nuovo giorno).
// Oggi conta solo se la seduta è già stata svolta o saltata.
export function adherence(items, from, to, today) {
  const r = { planned: 0, completed: 0, partial: 0, skipped: 0, missing: 0, pct: null };
  for (const o of items) {
    if (o.date < from || o.date > to || o.status === 'spostata' || o.date > today) continue;
    if (o.date === today && ['programmata', 'in_corso'].includes(o.status)) continue;
    r.planned += 1;
    if (o.status === 'completata') r.completed += 1;
    else if (o.status === 'parziale') r.partial += 1;
    else if (o.status === 'saltata') r.skipped += 1;
    else r.missing += 1;
  }
  r.pct = r.planned ? Math.round(((r.completed + r.partial) / r.planned) * 100) : null;
  return r;
}

// La prossima seduta prevista da oggi in poi (mai un elenco di arretrati).
export function nextPlanned(items, today) {
  return items.find((o) => o.date >= today && ['programmata', 'in_corso'].includes(o.status)) || null;
}
