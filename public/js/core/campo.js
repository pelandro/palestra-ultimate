// Allenamenti di campo ricorrenti: i giorni di Ultimate del profilo diventano appuntamenti «previsti» nel calendario. Non si
// salvano (si calcolano): nasce un'attività solo quando l'utente li conferma («Fatto» o «Saltato») o quando la registra
// l'orologio. Un previsto non è mai lavoro svolto: non entra nel carico, nelle statistiche né nella fase.
import { isoWeekday, eachDay } from './dates.js';
import { eventDays } from './eventi.js';

const COPRONO = ['ultimate', 'torneo', 'partita', 'riposo'];

export function campoPrevisti({ giorni = [], dal = '', pause = [], events = [], from, to }) {
  const scelti = new Set((giorni || []).filter(Number.isInteger));
  if (!scelti.size || !dal || !from || !to) return [];
  const inizio = from > dal ? from : dal;
  if (inizio > to) return [];
  const coperti = new Set();
  for (const e of events) {
    if (e.deletedAt || !COPRONO.includes(e.type) || !e.date) continue;
    for (const d of eventDays(e)) coperti.add(d);
  }
  return eachDay(inizio, to).filter((d) => scelti.has(isoWeekday(d)) && !coperti.has(d) && !inPausa(pause, d));
}

export const inPausa = (pause, d) => (pause || []).some((x) => x && x.dal <= d && (!x.al || d <= x.al));

// Minuti proposti alla conferma: quelli dell'ultimo allenamento di Ultimate che l'utente ha registrato. Se non ce ne sono, nulla.
export function ultimiMinutiCampo(events) {
  const fatti = events.filter((e) => !e.deletedAt && e.type === 'ultimate' && e.status === 'svolto' && e.actual?.durationMin > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  return fatti[0]?.actual.durationMin ?? null;
}
