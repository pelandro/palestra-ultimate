// I tuoi tempi (0.63): quanto dura davvero una seduta rispetto alla stima di durata.js. Si calcola ogni volta dalle sedute svolte
// (tempo con la seduta aperta contro stima delle serie fatte) e non si salva mai. Serve a dire una durata più vera e a far stare la
// scheda nei minuti che si hanno davvero. La mediana e i limiti sono scelte applicate (docs/PROGRAMMAZIONE.md, «Durata stimata»).
// Dati puri.
import { closedMs } from './workout.js';
import { isCounted } from './normalizza.js';
import { righePreviste } from './calc.js';
import { unitaSerie, unitaFatta } from './lati.js';
import { durataSeduta } from './durata.js';
import { mediana } from './sostenuto.js';
import { dateStr } from './dates.js';
import { p } from './parametri.js';

const lavoro = (e) => (e.sets || []).filter((s) => !s.warmup && !s.deletedAt);
const fatte = (e) => lavoro(e).filter((s) => s.done);

// Le serie fatte di una seduta, scritte come una scheda: così la stima è la stessa che si mostra per le schede.
function comeScheda(entries) {
  const out = [];
  for (const e of entries) {
    const unita = unitaSerie({ ...e, sets: lavoro(e) }).filter(unitaFatta);
    if (!unita.length) { out.push(null); continue; }
    const righe = fatte(e);
    const medio = (k) => { const v = righe.map((s) => s[k]).filter((x) => x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const reps = medio('reps'); const sec = medio('durationSec');
    out.push({ id: e.id, exerciseId: e.exerciseId, sets: unita.length, perLato: unita.some((u) => u.coppia), repsMin: reps, repsMax: reps, durationMin: sec, durationMax: sec,
      ...(e.plan?.restSec != null ? { restSec: e.plan.restSec } : {}), abbinato: !!e.plan?.abbinato && !!out[out.length - 1] });
  }
  return out.filter(Boolean);
}

// Tempo reale diviso tempo stimato di una seduta, oppure null se la seduta non lo può dire: inserita a memoria in un altro giorno,
// con meno di metà delle serie, o con una durata fuori da ogni logica (seduta lasciata aperta, o chiusa e scritta dopo).
export function rapportoSeduta(w, exMap, { recuperoPredefinito } = {}) {
  if (!isCounted(w) || !w.startedAt || dateStr(new Date(w.startedAt)) !== w.date) return null;
  const reale = closedMs(w) / 1000;
  const entries = (w.entries || []).filter((e) => !(e.skipped && e.skipReason === 'sostituito'));
  const previste = entries.reduce((t, e) => t + righePreviste(e.plan, e.laterality), 0);
  const svolte = entries.reduce((t, e) => t + fatte(e).length, 0);
  if (!(reale > 0) || !svolte || svolte < (previste * p('durata.quotaSerie')) / 100) return null;
  const stima = durataSeduta({ exercises: comeScheda(entries) }, exMap, { recuperoPredefinito }).secondi;
  const pct = stima > 0 ? (reale / stima) * 100 : 0;
  return pct >= p('durata.rapportoMinPct') && pct <= p('durata.rapportoMaxPct') ? pct / 100 : null;
}

// {fattore, sedute, personale}: `fattore` moltiplica la stima (1 finché le sedute utili sono meno di `durata.minSedute`).
export function ritmoPersonale(workouts, exMap, { recuperoPredefinito } = {}) {
  const rapporti = [];
  for (const w of [...workouts].sort((a, b) => (b.date + (b.startedAt || '')).localeCompare(a.date + (a.startedAt || '')))) {
    const r = rapportoSeduta(w, exMap, { recuperoPredefinito });
    if (r != null) rapporti.push(r);
    if (rapporti.length >= p('durata.sedutePersonali')) break;
  }
  if (rapporti.length < p('durata.minSedute')) return { fattore: 1, sedute: rapporti.length, personale: false };
  return { fattore: Math.round(mediana(rapporti) * 100) / 100, sedute: rapporti.length, personale: true };
}

// Come si è corretta la durata, a parole. Null finché non ci sono abbastanza sedute.
export function notaRitmo(ritmo) {
  if (!ritmo?.personale) return null;
  const pct = Math.round((ritmo.fattore - 1) * 100);
  const conto = `mediana delle tue ultime ${ritmo.sedute} sedute`;
  return pct ? `Corretta sui tuoi tempi: di solito ci metti circa il ${Math.abs(pct)}% ${pct > 0 ? 'in più' : 'in meno'} della stima (${conto}).` : `I tuoi tempi sono in linea con la stima (${conto}).`;
}
