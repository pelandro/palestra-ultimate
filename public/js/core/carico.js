// Carico registrato (session RPE × minuti): descrittivo, solo con dati inseriti dall'utente.
// Nessuna soglia, nessun allarme: le fonti non definiscono limiti validi per tutti.
import { weekStart, addDays } from './dates.js';
import { isCounted } from './calc.js';
import { loadByDay, eventDayRows, recordingMode, isActive } from './eventi.js';

export function workoutLoad(w) {
  if (!isCounted(w) || !(w.sessionRpe > 0) || !(w.durationMin > 0)) return null;
  return Math.round(w.sessionRpe * w.durationMin);
}

export function weeklyLoad(workouts, events, from, to) {
  const weeks = [];
  for (let wk = weekStart(from); wk <= to; wk = addDays(wk, 7)) weeks.push({ week: wk, gym: 0, sport: 0, gymMissing: 0, sportMissing: 0, sportStimato: false });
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
    // il carico di ogni giorno va nella sua settimana: con la registrazione giornaliera è il dato reale di quel giorno;
    // un blocco complessivo su più giorni è ripartito in parti uguali e la settimana è segnata come «stimata»
    const parti = loadByDay(e);
    for (const x of parti) {
      if (x.date < (weeks[0]?.week || from) || x.date > to) continue;
      const row = find(x.date);
      if (!row) continue;
      row.sport += x.load;
      if (x.stimato) row.sportStimato = true;
    }
    // senza carico (o con giornate senza durata o RPE) si segnala che manca, una volta per evento, nella prima settimana interessata
    const giorni = recordingMode(e) === 'giornaliera' ? eventDayRows(e).filter((r) => r.load == null) : parti.length ? [] : eventDayRows(e).slice(0, 1);
    const primo = giorni.map((r) => r.date).find((d) => d >= (weeks[0]?.week || from) && d <= to);
    if (primo) { const row = find(primo); if (row) row.sportMissing += 1; }
  }
  return weeks;
}
