// Dati allineati per data («Tutto insieme» nella schermata Recupero): il carico di ogni giorno (palestra e campo) e i numeri
// dell'orologio sugli STESSI giorni, così si vede che cosa succede negli stessi periodi.
//
// Scelte dichiarate:
//  - nessun coefficiente di correlazione né «effetto»: con un solo atleta, pochi giorni e molti fattori insieme (sonno, lavoro,
//    stress, malattia) un numero sembrerebbe una prova senza esserlo. Si mostra, non si conclude;
//  - un giorno senza dato resta vuoto (mai interpolato né stimato); il carico ripartito di un torneo resta «stimato» (loadByDay);
//  - il carico è solo RPE × minuti registrati (core/carico.js): una seduta senza RPE o durata non ha carico e si conta a parte.
// Dati puri.
import { addDays } from './dates.js';
import { isCounted } from './calc.js';
import { loadByDay, isActive } from './eventi.js';
import { workoutLoad } from './carico.js';
import { METRICHE } from './garmin.js';

export function giorniTra(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

// Carico per giorno tra due date incluse: {data: {gym, sport, stimato, mancanti}}; solo i giorni con qualcosa.
export function caricoPerGiorno(workouts, events, from, to) {
  const out = {};
  const riga = (d) => (out[d] ||= { gym: 0, sport: 0, stimato: 0, mancanti: 0 });
  for (const w of workouts) {
    if (!isCounted(w) || w.date < from || w.date > to) continue;
    const l = workoutLoad(w);
    if (l == null) riga(w.date).mancanti += 1; else riga(w.date).gym += l;
  }
  for (const e of events) {
    if (!isActive(e) || e.status !== 'svolto' || e.type === 'riposo') continue;
    for (const x of loadByDay(e)) {
      if (x.date < from || x.date > to) continue;
      riga(x.date).sport += x.load;
      if (x.stimato) riga(x.date).stimato += x.load;
    }
  }
  return out;
}

// Righe da disegnare insieme. `garmin`: giorni salvati (core/garmin.js). Restituisce {giorni, righe, conDati}: ogni riga ha
// `valori` allineati a `giorni` (null = nessun dato quel giorno). Le righe senza nessun valore nel periodo si tolgono.
export function serieInsieme({ workouts = [], events = [], garmin = [], from, to }) {
  const giorni = giorniTra(from, to);
  const carico = caricoPerGiorno(workouts, events, from, to);
  const righe = [{
    id: 'carico', nome: 'Carico del giorno', unita: 'RPE × min', dec: 0, tipo: 'barre',
    valori: giorni.map((d) => {
      const c = carico[d];
      return c && c.gym + c.sport > 0 ? { gym: c.gym, sport: c.sport, stimato: c.stimato, totale: c.gym + c.sport, mancanti: c.mancanti } : c?.mancanti ? { gym: 0, sport: 0, stimato: 0, totale: 0, mancanti: c.mancanti } : null;
    }),
  }];
  const perData = new Map(garmin.map((g) => [g.date, g]));
  for (const m of METRICHE) {
    const valori = giorni.map((d) => {
      const g = perData.get(d);
      const v = g ? m.leggi(g) : null;
      return v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 10) / 10;
    });
    righe.push({ id: m.id, nome: m.nome, unita: m.unita, dec: m.dec, tipo: 'linea', valori });
  }
  const conValore = (r) => r.valori.some((v) => (r.tipo === 'barre' ? v && v.totale > 0 : v !== null));
  const piene = righe.filter(conValore);
  return { giorni, righe: piene, conDati: piene.length };
}
