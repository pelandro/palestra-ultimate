// «Ho ancora N minuti»: quanto resta della seduta (la stima di durata.js applicata alle serie ancora da fare) e che cosa
// lasciare per starci. Prima un superset tra esercizi compatibili non ancora iniziati, poi serie in meno nei complementari e
// nella mobilità, infine quegli esercizi interi. Principali, potenza e prevenzione restano. Sono proposte: decide l'utente.
// Le serie lasciate non si cancellano: restano nella seduta come «non svolte» (`lasciata`). Dati puri.
import { durataSeduta } from './durata.js';
import { unitaSerie, unitaFatta } from './lati.js';
import { compatibili } from './superset.js';
import { ripetizioniLeggere } from './serieDiverse.js';
import { ruoloDi } from './catalog.js';

export const SI_POSSONO_LASCIARE = ['complementare', 'mobilita'];
export const unitaLasciata = (u) => u.righe.some((r) => r.lasciata && !r.done);
export const unitaAperte = (e) => unitaSerie(e).filter((u) => !u.warmup && !unitaFatta(u) && !unitaLasciata(u));

const inGioco = (e) => !e.skipped && !e.stopped;
const iniziato = (e) => (e.sets || []).some((s) => s.done && !s.deletedAt && !s.warmup);
const presenti = (entries) => entries.filter((e) => !(e.skipped && e.skipReason === 'sostituito'));

// La parte di seduta ancora da fare, scritta come una scheda: così la stima è la stessa dell'editor.
function rimasta(entries, exMap, { superset, lasciate }) {
  const lista = presenti(entries);
  const out = [];
  lista.forEach((e, i) => {
    const ex = exMap.get(e.exerciseId);
    if (!ex || !inGioco(e)) return;
    const aperte = unitaAperte(e);
    const n = aperte.length - (lasciate.get(e.id) || 0);
    if (n <= 0) return;
    const riga = aperte[0].righe[0];
    const base = e.plan || { repsMin: riga.reps, repsMax: riga.reps, durationMin: riga.durationSec, durationMax: riga.durationSec };
    const { leggere, ...pe } = base;
    const quante = leggere ? Math.min(aperte.slice(0, n).filter((u) => u.righe[0].leggera).length, n) : 0;
    Object.assign(pe, { id: e.id, exerciseId: e.exerciseId, sets: n, perLato: aperte[0].coppia });
    if (quante === n && leggere) Object.assign(pe, ripetizioniLeggere(base));
    else if (quante) pe.leggere = { ...leggere, sets: quante };
    // il superset vale solo se il compagno di prima c'è ancora, subito sopra
    pe.abbinato = (superset.has(e.id) || !!e.plan?.abbinato) && !!out.length && out[out.length - 1].id === lista[i - 1]?.id;
    out.push(pe);
  });
  return out;
}

export function secondiRimasti(entries, exMap, { recuperoPredefinito, ritmo = 1, superset = new Set(), lasciate = new Map() } = {}) {
  const exercises = rimasta(entries, exMap, { superset, lasciate });
  if (!exercises.length) return 0;
  return durataSeduta({ exercises }, exMap, { recuperoPredefinito, riscaldamento: false, ritmo }).secondi;
}

export function pianoTempo(entries, exMap, { minuti, recuperoPredefinito, ritmo = 1 } = {}) {
  const superset = new Set();
  const lasciate = new Map();
  const stima = () => secondiRimasti(entries, exMap, { recuperoPredefinito, ritmo, superset, lasciate });
  const prima = stima();
  const limite = minuti * 60;
  let ora = prima;
  const coppie = [];
  const lista = presenti(entries);

  // 1) superset tra vicini compatibili, ancora da iniziare
  for (let i = 0; ora > limite && i + 1 < lista.length; i++) {
    const a = lista[i];
    const b = lista[i + 1];
    if (![a, b].every((e) => inGioco(e) && e.plan && !iniziato(e) && unitaAperte(e).length)) continue;
    if (a.plan.abbinato || b.plan.abbinato || lista[i + 2]?.plan?.abbinato || superset.has(a.id)) continue;
    if (!compatibili(exMap.get(a.exerciseId), a.plan, exMap.get(b.exerciseId), b.plan).ok) continue;
    superset.add(b.id);
    const dopo = stima();
    if (dopo < ora) { coppie.push({ tipo: 'superset', a: a.id, b: b.id, nomi: [a.exerciseName, b.exerciseName], risparmioSec: ora - dopo }); ora = dopo; }
    else superset.delete(b.id);
  }

  // 2) una serie alla volta dai complementari, dall'ultimo, lasciandone almeno una; 3) poi quegli esercizi interi
  const tagliabili = lista.filter((e) => inGioco(e) && exMap.get(e.exerciseId) && unitaAperte(e).length
    && SI_POSSONO_LASCIARE.includes(e.plan?.ruolo || ruoloDi(exMap.get(e.exerciseId)))).reverse();
  const rimaste = (e) => unitaAperte(e).length - (lasciate.get(e.id) || 0);
  for (let ancora = true; ora > limite && ancora;) {
    ancora = false;
    for (const e of tagliabili) {
      if (ora <= limite || rimaste(e) <= 1) continue;
      lasciate.set(e.id, (lasciate.get(e.id) || 0) + 1);
      ancora = true;
      ora = stima();
    }
  }
  for (const e of tagliabili) {
    if (ora <= limite) break;
    if (rimaste(e) <= 0) continue;
    lasciate.set(e.id, unitaAperte(e).length);
    ora = stima();
  }

  const tagli = lista.filter((e) => lasciate.get(e.id)).map((e) => ({
    tipo: lasciate.get(e.id) >= unitaAperte(e).length ? 'esercizio' : 'serie',
    entryId: e.id, nome: e.exerciseName, quante: lasciate.get(e.id), restano: rimaste(e),
  }));
  // un superset con un compagno lasciato per intero non serve più
  const via = new Set(tagli.filter((t) => t.tipo === 'esercizio').map((t) => t.entryId));
  return {
    minutiOra: Math.ceil(prima / 60), minutiDopo: Math.ceil(ora / 60), ci: ora <= limite,
    passi: [...coppie.filter((c) => !via.has(c.a) && !via.has(c.b)), ...tagli],
  };
}

// Applica le proposte approvate alle righe della seduta (copie: nulla viene cancellato).
export function applicaTempo(entries, piano) {
  return entries.map((e) => {
    let x = e;
    if (piano.passi.some((p) => p.tipo === 'superset' && p.b === e.id)) x = { ...x, plan: { ...x.plan, abbinato: true } };
    const taglio = piano.passi.find((p) => p.entryId === e.id);
    if (!taglio) return x;
    if (taglio.tipo === 'esercizio' && !iniziato(x)) return { ...x, skipped: true, skipReason: 'tempo' };
    const via = new Set(unitaAperte(x).slice(-taglio.quante).flatMap((u) => u.righe.filter((r) => !r.done).map((r) => r.id)));
    return { ...x, sets: x.sets.map((s) => (via.has(s.id) ? { ...s, lasciata: true } : s)) };
  });
}
