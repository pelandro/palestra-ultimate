// Il riepilogo della settimana (0.73): che cosa è stato fatto e che cosa è cambiato, negli esercizi e nella scheda. Solo descrizione:
// nessun voto, nessuna causa, nessun recupero delle sedute saltate. La proposta per la settimana dopo non nasce qui: è la stessa di Oggi.
import { addDays, weekStart, isoWeekday } from './dates.js';
import { isCounted, countedSets } from './calc.js';
import { conteggioSeduta } from './lati.js';
import { confrontoEsercizio } from './fineSeduta.js';
import { andamentoSignificativo } from './stimabile.js';
import { interventiDi } from './contestoDecisione.js';
import { testoVariazione } from './progressione.js';

// Il lunedì della settimana da riassumere oggi, o null. La domenica solo se non resta una seduta da fare; il lunedì vale quella finita ieri.
export function settimanaDaRiassumere({ oggi, daFareOggi = false }) {
  const g = isoWeekday(oggi);
  return g === 7 && !daFareOggi ? weekStart(oggi) : g === 1 ? addDays(oggi, -7) : null;
}
export const idRiepilogo = (lunedi) => `riepilogo-${lunedi}`;

/**
 * @param {object} d  `lunedi`, `oggi`; `previste`: le sedute previste nella settimana (planInRange().items); `workouts`, `events`, `programs` interi.
 * Restituisce { dal, al, vuota, sedute: {svolte, previste, saltate, serie, minuti}, attivita: [{tipo, n}], esercizi: [{id, nome, delta, testo, verso}], conti, scheda }
 */
export function riepilogoSettimana({ lunedi, oggi, previste = [], workouts = [], events = [], programs = [], exMap }) {
  const al = addDays(lunedi, 6); const dentro = (d) => d >= lunedi && d <= al;
  const svolte = workouts.filter((w) => isCounted(w) && dentro(w.date)).sort((a, b) => a.date.localeCompare(b.date));
  const valide = previste.filter((o) => dentro(o.date) && o.status !== 'spostata' && o.date <= oggi);
  const sedute = { svolte: svolte.length, previste: valide.length, saltate: valide.filter((o) => o.status === 'saltata').length,
    serie: svolte.reduce((t, w) => t + conteggioSeduta(w).fatte, 0), minuti: svolte.reduce((t, w) => t + (Number(w.durationMin) || 0), 0) };
  const conto = new Map();
  for (const e of events) if (e.status === 'svolto' && !e.deletedAt && e.type !== 'riposo' && e.date <= al && (e.endDate || e.date) >= lunedi) conto.set(e.type, (conto.get(e.type) || 0) + 1);
  const attivita = [...conto].map(([tipo, n]) => ({ tipo, n }));

  // l'ultima volta della settimana contro l'ultima di prima, solo dove salire o scendere significa qualcosa (non prevenzione, mobilità, core)
  const prima = workouts.filter((w) => isCounted(w) && w.date < lunedi); const ultime = new Map();
  for (const w of svolte) for (const e of w.entries || []) if (!e.skipped && countedSets(e).length && andamentoSignificativo(exMap.get(e.exerciseId))) ultime.set(e.exerciseId, { ...e, workoutId: w.id });
  const esercizi = [...ultime].map(([id, e]) => { const c = confrontoEsercizio(e, prima, exMap.get(id)); return c && { id, ...c, nome: exMap.get(id)?.name || c.nome }; }).filter(Boolean)
    .sort((a, b) => (b.verso !== 0) - (a.verso !== 0) || b.verso - a.verso || a.nome.localeCompare(b.nome, 'it'));
  const conti = { su: esercizi.filter((x) => x.verso > 0).length, uguali: esercizi.filter((x) => !x.verso).length, giu: esercizi.filter((x) => x.verso < 0).length };

  const attuale = programs.find((x) => x.isCurrent && !x.archived);
  const scheda = (attuale ? interventiDi(attuale) : []).filter((c) => c.at && dentro(String(c.at).slice(0, 10))).map((c) => ({ id: c.id, testo: testoVariazione(c, exMap) }));
  return { dal: lunedi, al, vuota: !svolte.length && !attivita.length, sedute, attivita, esercizi, conti, scheda };
}

// Una frase sola, senza giudizio.
export function fraseCambi({ su, uguali, giu }) {
  const n = su + uguali + giu; if (!n) return null;
  const v = (k, uno, molti) => (k ? `${k} ${k === 1 ? uno : molti}` : null);
  return `Rispetto alla volta prima: ${[v(su, 'esercizio è salito', 'esercizi sono saliti'), v(uguali, 'uguale', 'uguali'), v(giu, 'è sceso', 'sono scesi')].filter(Boolean).join(', ')}.`;
}
