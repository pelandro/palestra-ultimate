// Serie dei lavori unilaterali: UNA serie comprende Dx e Sx insieme, con un solo «Fatta».
//
// Nei dati non cambia nulla: ogni lato resta una riga (`side: 'dx' | 'sx'`), così volume, record, storico, backup e CSV
// continuano a contare «una serie per lato» come prima (calc.serieEquivalenti). Le due righe di una serie sono legate dal campo
// facoltativo `coppia` (un identificativo condiviso). Le sedute già iniziate non lo hanno: per quelle le due righe vengono
// riconosciute dai lati complementari consecutivi (vedi unitaSerie). Il riscaldamento non ha lati: è sempre una riga sola.
import { uid } from './ids.js';
import { newSet } from './workout.js';
import { righePreviste } from './calc.js';

const visibili = (entry) => (entry?.sets || []).filter((s) => !s.deletedAt);
const complementari = (a, b) => !!a.side && !!b.side && a.side !== b.side && !!a.done === !!b.done;

// Le «serie» di una riga d'esercizio, nell'ordine in cui compaiono: [{ id, righe: [set…], coppia, warmup }].
// `id` è quello della prima riga (la serie si apre e si chiude da lì).
export function unitaSerie(entry) {
  const unilaterale = entry?.laterality === 'unilaterale';
  const lista = visibili(entry);
  const usate = new Set();
  const out = [];
  // posizione di ogni riga di lavoro: le sedute iniziate senza `coppia` avevano le righe a due a due (1-2, 3-4…), e così si riconoscono
  const posizione = new Map();
  let c = 0;
  for (const s of lista) if (!s.warmup) posizione.set(s.id, c++);
  lista.forEach((s, i) => {
    if (usate.has(s.id)) return;
    usate.add(s.id);
    if (s.warmup || !unilaterale) { out.push({ id: s.id, righe: [s], coppia: false, warmup: !!s.warmup }); return; }
    const righe = [s];
    if (s.coppia) {
      for (const x of lista.slice(i + 1)) if (!usate.has(x.id) && !x.warmup && x.coppia === s.coppia) { righe.push(x); usate.add(x.id); }
    } else {
      const n = lista[i + 1];
      if (n && posizione.get(s.id) % 2 === 0 && !usate.has(n.id) && !n.warmup && !n.coppia && complementari(s, n)) { righe.push(n); usate.add(n.id); }
    }
    out.push({ id: s.id, righe, coppia: righe.length > 1, warmup: false });
  });
  return out;
}

export const unitaFatta = (u) => u.righe.every((r) => r.done);
export const unitaDi = (entry, setId) => unitaSerie(entry).find((u) => u.righe.some((r) => r.id === setId)) || null;

// Una serie nuova di un lavoro unilaterale: due righe (Dx e Sx) con lo stesso identificativo di serie e gli stessi valori di partenza.
export function nuoveRigheCoppia(vals, now) {
  const coppia = uid('cp');
  return ['dx', 'sx'].map((side) => newSet({ ...vals, side, coppia }, now));
}

export function addCoppia(entry, vals, now) {
  return { ...entry, sets: [...entry.sets, ...nuoveRigheCoppia(vals, now)] };
}

// Serie svolte e previste, contate come le vede chi si allena: nei lavori unilaterali Dx + Sx sono UNA serie.
// Una serie a metà (solo un lato fatto) non è ancora una serie fatta. Senza serie accoppiate (bilaterali, o vecchie sedute
// con i lati scritti a mano) si contano le righe, come sempre. Un esercizio saltato resta tra le previste (come prima).
export function conteggioSerie(entry) {
  if (!entry || (entry.skipped && entry.skipReason === 'sostituito')) return { fatte: 0, previste: 0 };
  const lavoro = unitaSerie(entry).filter((u) => !u.warmup);
  const accoppiata = lavoro.some((u) => u.coppia);
  const righe = righePreviste(entry.plan, entry.laterality);
  return { fatte: entry.skipped ? 0 : lavoro.filter(unitaFatta).length, previste: righe ? (entry.plan?.perLato && entry.laterality === 'unilaterale' ? entry.plan.sets : accoppiata ? Math.ceil(righe / 2) : righe) : 0 };
}

export function conteggioSeduta(workout) {
  let fatte = 0;
  let previste = 0;
  for (const e of workout?.entries || []) { const c = conteggioSerie(e); fatte += c.fatte; previste += c.previste; }
  return { fatte, previste };
}

// Testo di una serie accoppiata: valori uguali per i due lati → una volta sola; diversi → un pezzo per lato.
// `testo(set)` è il formato di una riga (comuni.setText).
export function testoCoppia(u, testo) {
  const t = u.righe.map((r) => testo(r));
  if (t.every((x) => x === t[0])) return `${t[0]} · Dx e Sx`;
  return u.righe.map((r, i) => `${r.side === 'dx' ? 'Dx' : 'Sx'} ${t[i]}`).join(' · ');
}

// I due lati hanno valori diversi (carico, ripetizioni, durata)? Serve a mostrarli separati invece di nasconderli.
export const latiDiversi = (u) => u.righe.length > 1 && ['load', 'reps', 'durationSec'].some((k) => u.righe.some((r) => (r[k] ?? null) !== (u.righe[0][k] ?? null)));

// Riscaldamento: dove va una serie nuova. In testa all'esercizio, dopo l'ultimo riscaldamento già presente (l'ordine è quello
// in cui si fanno). Non tocca mai le serie di lavoro: aggiunge una riga, non ne trasforma una.
export function posizioneRiscaldamento(entry) {
  const sets = entry.sets;
  let ultimo = -1;
  sets.forEach((s, i) => { if (s.warmup && !s.deletedAt) ultimo = i; });
  return ultimo + 1;
}

// Per quali esercizi ha senso «Aggiungi riscaldamento»: dove si lavora con un carico che si può avvicinare per gradi
// (kg × ripetizioni, kg × tempo) e, a carico zero, nella forza, nel core e nella prevenzione (una serie più facile).
// Mai per mobilità, condizionamento, pliometria e potenza (si fanno già «a freddo» con la loro progressione) né per esercizi saltati.
const SENZA_RISCALDAMENTO = ['mobilita', 'condizionamento', 'pliometria', 'potenza'];
export function riscaldamentoPossibile(entry, exercise) {
  if (!entry || entry.skipped) return false;
  if (exercise && SENZA_RISCALDAMENTO.includes(exercise.categoria)) return false;
  if (entry.measure === 'kg_reps' || entry.measure === 'kg_time') return true;
  if (entry.measure === 'reps' || entry.measure === 'time') return !!exercise && ['forza', 'core', 'prevenzione'].includes(exercise.categoria);
  return false;
}

export function addRiscaldamento(entry, vals, now) {
  const nuova = newSet({ ...vals, warmup: true }, now);
  const i = posizioneRiscaldamento(entry);
  return { entry: { ...entry, sets: [...entry.sets.slice(0, i), nuova, ...entry.sets.slice(i)] }, nuova };
}
