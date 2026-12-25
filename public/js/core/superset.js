// Superset: due esercizi uno dopo l'altro (A, poi B, poi un solo recupero), SOLO quando ha senso.
// Una meta-analisi (MB55, docs/kit/07) trova volume e adattamenti simili in meno tempo, con più fatica percepita; con lo
// stesso muscolo il volume cala. Le regole di compatibilità restano scelte applicate, prudenti, dichiarate come tali
// (parametri.js, docs/PROGRAMMAZIONE.md). Il principio: il superset serve a risparmiare tempo sui lavori leggeri e
// complementari, mai a togliere qualità a forza, salti e potenza.
//
// Dati: `abbinato: true` sulla SECONDA prescrizione della coppia = «in superset con l'esercizio che la precede».
// Solo coppie (mai tre esercizi di fila). Le regole usano solo i dati del catalogo (categoria, ruolo, gruppo, movimento)
// e il recupero della prescrizione.
import { ruoloDi } from './catalog.js';
import { p } from './parametri.js';

const NON_ABBINABILI = ['pliometria', 'potenza', 'condizionamento'];
// Esercizi che impegnano molto la presa: due insieme stancano le mani e rovinano il secondo.
const PRESA = new Set(['deadlift', 'trap_bar_deadlift', 'rdl', 'good_morning', 'sumo_deadlift', 'single_leg_rdl', 'hang_power_clean', 'kb_swing', 'farmer_carry', 'suitcase_carry', 'hanging_knee_raise', 'hanging_leg_raise']);
const impegnaPresa = (ex) => PRESA.has(ex.id) || ex.pattern === 'pull' || ex.pattern === 'carry';
// Core pesante per il tronco: dopo uno squat o uno stacco con il bilanciere rovina la stabilità della serie dopo.
const TRONCO_PESANTE = new Set(['ab_rollout', 'hanging_knee_raise', 'hanging_leg_raise', 'suitcase_carry', 'farmer_carry']);
const caricoAssiale = (ex, ruolo) => ['squat', 'hinge'].includes(ex.pattern) && ex.categoria === 'forza' && ex.measure === 'kg_reps' && ruolo === 'principale';

const recupero = (ex, pe) => pe?.restSec ?? ex.proposta?.restSec ?? 0;

// Compatibilità di due esercizi in superset (A poi B). Restituisce {ok, motivo}: il motivo si mostra sempre.
export function compatibili(exA, peA, exB, peB) {
  const no = (motivo) => ({ ok: false, motivo });
  if (!exA || !exB) return no('Esercizio non trovato.');
  if (exA.id === exB.id) return no('È lo stesso esercizio.');
  for (const e of [exA, exB]) if (NON_ABBINABILI.includes(e.categoria)) return no(`«${e.name}» (salti, lanci e condizionamento) richiede recupero completo e massima qualità: non si abbina.`);
  if (exA.gruppo === exB.gruppo) return no('Lavorano lo stesso gruppo muscolare: il secondo parte già stanco.');
  if (exA.pattern === exB.pattern) return no('Sono lo stesso movimento: il secondo parte già stanco.');
  if (impegnaPresa(exA) && impegnaPresa(exB)) return no('Impegnano entrambi la presa: il secondo si rovina.');
  const ruoloA = peA?.ruolo || ruoloDi(exA);
  const ruoloB = peB?.ruolo || ruoloDi(exB);
  const esigente = (ex, ruolo, pe) => ruolo === 'principale' || recupero(ex, pe) >= p('superset.recuperoEsigenteSec');
  if (esigente(exA, ruoloA, peA) && esigente(exB, ruoloB, peB)) {
    const spingeTira = (exA.pattern === 'push' && exB.pattern === 'pull') || (exA.pattern === 'pull' && exB.pattern === 'push');
    if (!(spingeTira && ruoloA === 'complementare' && ruoloB === 'complementare')) return no('Sono due lavori impegnativi: ognuno ha bisogno del proprio recupero. Fanno eccezione spinta e tirata complementari (muscoli opposti).');
  }
  if ((caricoAssiale(exA, ruoloA) && TRONCO_PESANTE.has(exB.id)) || (caricoAssiale(exB, ruoloB) && TRONCO_PESANTE.has(exA.id))) return no('Dopo uno squat o uno stacco pesante il core pesante toglie stabilità alla serie dopo.');
  return { ok: true, motivo: '' };
}

// Rimette in ordine una lista di prescrizioni: toglie `abbinato` dove non è valido (primo esercizio, tre di fila, coppia non
// compatibile). Pura: restituisce {exercises, rimossi:[{indice, exerciseId, motivo}]}.
export function normalizza(exercises, exMap) {
  const out = [];
  const rimossi = [];
  exercises.forEach((pe, i) => {
    if (!pe.abbinato) { out.push(pe); return; }
    const prev = out[i - 1];
    let motivo = '';
    if (!prev) motivo = 'Il primo esercizio della seduta non ha un esercizio prima.';
    else if (prev.abbinato) motivo = 'Un superset è di due esercizi: non si fanno tre di fila.';
    else {
      const c = compatibili(exMap.get(prev.exerciseId), prev, exMap.get(pe.exerciseId), pe);
      if (!c.ok) motivo = c.motivo;
    }
    if (motivo) { const { abbinato, ...resto } = pe; out.push(resto); rimossi.push({ indice: i, exerciseId: pe.exerciseId, motivo }); } else out.push(pe);
  });
  return { exercises: out, rimossi };
}

// Dopo aver cambiato l'ordine degli esercizi: una coppia resta tale solo se i suoi due esercizi sono ancora vicini (anche scambiati tra loro).
// Mai un superset nuovo con l'esercizio che si trova lì per caso. Pura: {exercises, sciolti:[exerciseId]}.
export function dopoSpostamento(prima, dopo) {
  const coppie = prima.flatMap((pe, i) => (pe.abbinato && i > 0 ? [[prima[i - 1].id, pe.id]] : []));
  const seconda = new Set();
  const sciolti = [];
  for (const [a, b] of coppie) {
    const ia = dopo.findIndex((x) => x.id === a);
    const ib = dopo.findIndex((x) => x.id === b);
    if (ia >= 0 && ib >= 0 && Math.abs(ia - ib) === 1) seconda.add(Math.max(ia, ib)); else if (ib >= 0) sciolti.push(dopo[ib].exerciseId);
  }
  return { sciolti, exercises: dopo.map((pe, i) => {
    if (seconda.has(i)) return pe.abbinato ? pe : { ...pe, abbinato: true };
    if (!pe.abbinato) return pe;
    const { abbinato, ...resto } = pe;
    return resto;
  }) };
}

// Le righe «sostituite» (esercizio cambiato prima di farlo) non contano: il compagno è quello che le precede davvero.
const conta = (e) => !(e.skipped && e.skipReason === 'sostituito');

// Lo stesso per le righe di una seduta (la coppia sta in `plan.abbinato`). Restituisce {entries, rimossi}.
export function normalizzaRighe(entries, exMap) {
  const idx = entries.map((e, i) => i).filter((i) => conta(entries[i]));
  const pseudo = idx.map((i) => ({ ...(entries[i].plan || {}), exerciseId: entries[i].exerciseId }));
  const { rimossi } = normalizza(pseudo, exMap);
  const tolti = new Set(rimossi.map((r) => idx[r.indice]));
  return {
    entries: entries.map((e, i) => (tolti.has(i) ? { ...e, plan: (({ abbinato, ...r }) => r)(e.plan) } : e)),
    rimossi: rimossi.map((r) => ({ ...r, indice: idx[r.indice] })),
  };
}

// ---------------------------------------------------------------- ordine di esecuzione in seduta
// L'ordine in cui si fanno le serie. Senza superset coincide con l'ordine di sempre (esercizio per esercizio). In una coppia:
// prima i riscaldamenti, poi a giri: una SERIE di A, una SERIE di B, e solo allora il recupero. Nei lavori unilaterali
// «per lato» una serie sono le due righe Dx e Sx. Le serie in più dell'esercizio più lungo si fanno da sole.
// Restituisce [{entryId, setId, fineGiro}]: `fineGiro` dice quando parte il recupero.
export function sequenzaSerie(tutte) {
  const entries = tutte.filter(conta);
  const out = [];
  const vis = (e) => (e.sets || []).filter((s) => !s.deletedAt && !(s.lasciata && !s.done)); // le serie lasciate non si propongono
  const unita = (e) => (e.laterality === 'unilaterale' && e.plan?.perLato ? 2 : 1);
  const giri = (e) => { const lav = vis(e).filter((s) => !s.warmup); const u = unita(e); const r = []; for (let i = 0; i < lav.length; i += u) r.push(lav.slice(i, i + u)); return r; };
  let i = 0;
  while (i < entries.length) {
    const e = entries[i];
    const next = entries[i + 1];
    if (e.skipped || e.stopped) { i += 1; continue; }
    const inCoppia = !!next && !!next.plan?.abbinato && !e.plan?.abbinato && !next.skipped && !next.stopped;
    if (!inCoppia) { for (const s of vis(e)) out.push({ entryId: e.id, setId: s.id, fineGiro: true }); i += 1; continue; }
    for (const x of [e, next]) for (const s of vis(x).filter((y) => y.warmup)) out.push({ entryId: x.id, setId: s.id, fineGiro: true });
    const ga = giri(e);
    const gb = giri(next);
    for (let k = 0; k < Math.max(ga.length, gb.length); k++) {
      const giro = [...(ga[k] || []).map((s) => ({ entryId: e.id, s })), ...(gb[k] || []).map((s) => ({ entryId: next.id, s }))];
      const ids = [...new Set(giro.map((x) => x.entryId))];
      giro.forEach((x, idx) => out.push({ entryId: x.entryId, setId: x.s.id, fineGiro: idx === giro.length - 1, giro: ids }));
    }
    i += 2;
  }
  return out;
}

// L'altro esercizio della coppia (se l'esercizio è in un superset attivo): {altro, primo}.
export function compagno(tutte, entryId) {
  const entries = tutte.filter(conta);
  const i = entries.findIndex((e) => e.id === entryId);
  if (i < 0 || (entries[i].skipped || entries[i].stopped)) return null;
  const e = entries[i];
  if (e.plan?.abbinato) { const prev = entries[i - 1]; return prev && !prev.skipped && !prev.stopped && !prev.plan?.abbinato ? { altro: prev, primo: false } : null; }
  const next = entries[i + 1];
  return next && next.plan?.abbinato && !next.skipped && !next.stopped ? { altro: next, primo: true } : null;
}

// Recupero a fine giro: il più lungo tra gli esercizi che hanno fatto quel giro (da solo, è il suo).
export function recuperoDelGiro(entries, entryId, setId, predefinito = 90) {
  const it = sequenzaSerie(entries).find((x) => x.setId === setId);
  const ids = it?.giro || [entryId];
  const r = Math.max(0, ...ids.map((id) => entries.find((x) => x.id === id)?.plan?.restSec || 0));
  return r || predefinito;
}
