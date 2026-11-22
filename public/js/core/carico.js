// Carico registrato (session RPE × minuti): descrittivo, solo con dati inseriti dall'utente.
// Nessuna soglia, nessun allarme: le fonti non definiscono limiti validi per tutti.
import { weekStart, addDays } from './dates.js';
import { isCounted } from './calc.js';
import { eventLoad, eventDays, isActive } from './eventi.js';

export function workoutLoad(w) {
  if (!isCounted(w) || !(w.sessionRpe > 0) || !(w.durationMin > 0)) return null;
  return Math.round(w.sessionRpe * w.durationMin);
}

export function weeklyLoad(workouts, events, from, to) {
  const weeks = [];
  for (let wk = weekStart(from); wk <= to; wk = addDays(wk, 7)) weeks.push({ week: wk, gym: 0, sport: 0, gymMissing: 0, sportMissing: 0 });
  const find = (d) => weeks.find((w) => d >= w.week && d <= addDays(w.week, 6));
  for (const w of workouts) {
    if (!isCounted(w) || w.date < weeks[0]?.week || w.date > to) continue;
    const row = find(w.date);
    if (!row) continue;
    const l = workoutLoad(w);
    if (l == null) row.gymMissing += 1; else row.gym += l;
  }
  for (const e of events) {
    if (!isActive(e) || e.status !== 'svolto' || e.type === 'riposo') continue;
    const days = eventDays(e);
    const l = eventLoad(e);
    let segnato = false;
    for (const d of days) {
      if (d < (weeks[0]?.week || from) || d > to) continue;
      const row = find(d);
      if (!row) continue;
      // il carico di un evento di più giorni si divide in parti uguali; se manca, lo si conta una volta
      if (l == null) { if (!segnato) { row.sportMissing += 1; segnato = true; } } else row.sport += Math.round(l / days.length);
    }
  }
  return weeks;
}
