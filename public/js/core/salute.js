// Apple Salute (solo app nativa, spento di default): logica pura. Si scrive soltanto ciò che è davvero successo (orari della seduta,
// senza calorie) e ciò che arriva da Salute si propone, mai si applica: peso corporeo, corse e allenamenti di frisbee.
import { dateStr, daysBetween } from './dates.js';
import { p } from './parametri.js';

const oraDi = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// Seduta da scrivere in Salute, oppure null. Serve una seduta svolta (completata o parziale) con una durata e chiusa lo stesso giorno
// a cui è registrata: di una seduta inserita a memoria in un altro giorno non si inventano gli orari.
export function allenamentoDaScrivere(w) {
  if (!w || !['completata', 'parziale'].includes(w.status) || !w.endedAt || !(w.durationMin > 0)) return null;
  const fine = Date.parse(w.endedAt);
  if (!Number.isFinite(fine) || dateStr(new Date(fine)) !== w.date) return null;
  return { id: w.id, inizio: fine - w.durationMin * 60000, fine };
}

// Peso in Salute da proporre per il profilo, oppure null. `aggiornatoIl`: quando l'utente ha scritto l'ultimo peso (ISO): se è più
// recente della pesata di Salute, vale quello scritto.
export function pesoDaProporre({ salute, pesoProfilo, aggiornatoIl = '', today }) {
  const kg = Number(salute?.kg);
  const quando = Number(salute?.quando);
  if (!(kg >= 30 && kg <= 250) || !Number.isFinite(quando)) return null;
  const data = dateStr(new Date(quando));
  if (data > today || daysBetween(data, today) > p('salute.pesoGiorniMax')) return null;
  if (aggiornatoIl && Date.parse(aggiornatoIl) > quando) return null;
  const tondo = Math.round(kg * 10) / 10;
  if (pesoProfilo !== '' && pesoProfilo != null && Math.abs(tondo - Number(pesoProfilo)) < p('salute.pesoDifferenzaKg')) return null;
  return { kg: tondo, data };
}

const minutiDi = (hhmm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

// Corse e allenamenti di frisbee di Salute non ancora nell'app, da proporre in Oggi. Niente doppioni:
// - mai due volte la stessa attività (anche se eliminata dal calendario) né una chiusa con la ✕;
// - per l'Ultimate, se in quel giorno c'è già un allenamento, una partita o un torneo, vale ciò che c'è;
// - per la corsa, se c'è già una corsa in quel giorno a un orario vicino (o senza orario);
// - con il collegamento Garmin attivo non si propone ciò che Garmin scrive in Salute (lo registra già lui).
export function attivitaDaProporre({ attivita = [], events = [], ignorate = [], today, garminAttivo = false }) {
  const usati = new Set(events.map((e) => e.saluteId).filter(Boolean));
  const chiuse = new Set(ignorate);
  const vivi = events.filter((e) => !e.deletedAt && e.status !== 'annullato');
  const out = [];
  for (const a of attivita) {
    const id = String(a?.id || '');
    const tipo = a?.tipo === 'corsa' || a?.tipo === 'ultimate' ? a.tipo : null;
    const inizio = Number(a?.inizio);
    const minuti = Math.round(Number(a?.durataMin));
    if (!id || !tipo || !Number.isFinite(inizio) || !(minuti > 0 && minuti <= 1440)) continue;
    const date = dateStr(new Date(inizio));
    if (date > today || daysBetween(date, today) >= p('salute.giorniAttivita')) continue;
    if (usati.has(id) || chiuse.has(`salute:${id}`)) continue;
    if (garminAttivo && /garmin|connect/i.test(a.fonte || '')) continue;
    const ora = oraDi(inizio);
    const copre = (e) => e.date <= date && (e.endDate || e.date) >= date;
    if (tipo === 'ultimate' && vivi.some((e) => ['ultimate', 'partita', 'torneo'].includes(e.type) && copre(e))) continue;
    if (tipo === 'corsa' && vivi.some((e) => e.type === 'corsa' && e.date === date && (minutiDi(e.time) == null || Math.abs(minutiDi(e.time) - minutiDi(ora)) <= p('salute.stessoInizioMin')))) continue;
    const distanzaM = Number(a.distanzaM) > 0 ? Math.round(Number(a.distanzaM)) : null;
    out.push({ id, tipo, date, ora, minuti, distanzaM, fonte: String(a.fonte || '') });
  }
  return out;
}

// L'attività del calendario che nasce da una proposta accettata: svolta, con le misure di Salute. La fatica la scrive l'utente.
export const eventoDaSalute = (a) => ({
  type: a.tipo, date: a.date, time: a.ora, status: 'svolto', origine: 'salute', saluteId: a.id,
  orologio: { durataMin: a.minuti, distanzaM: a.distanzaM, n: 1 },
  actual: { durationMin: a.minuti, fonteDurata: 'orologio', rpe: null, games: null, note: '' },
});
