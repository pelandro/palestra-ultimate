// Test atletici: risultati con data, protocollo e lato. Si confrontano solo risultati dello stesso
// test, dello stesso lato e (se indicato) dello stesso protocollo; il massimale misurato resta
// separato dalla stima e1RM.
import { uid } from './ids.js';

export const TIPI_TEST = [
  { id: 'cmj', label: 'Salto con contromovimento (CMJ)', breve: 'CMJ', unit: 'cm', better: 'higher', dec: 1, solito: [5, 120], hint: 'Per esempio: mani sui fianchi, 3 prove, si registra la migliore. Indica come misuri: app come MyJump2 e pedane concordano con la pedana di forza, i tappetini tipo Just Jump danno valori più alti (circa 10 cm).' },
  { id: 'rsi_dj', label: 'RSI da drop jump (reattività)', breve: 'RSI', unit: '', better: 'higher', dec: 2, solito: [0.1, 6], hint: 'Altezza del salto ÷ tempo di contatto a terra, da un drop jump. Indica l\'altezza del box e come misuri: i protocolli di RSI (drop jump, CMJ rebound, salti ripetuti) non sono confrontabili tra loro.' },
  { id: 'squat_jump', label: 'Squat jump', breve: 'Squat jump', unit: 'cm', better: 'higher', dec: 1, solito: [5, 120] },
  { id: 'broad_jump', label: 'Salto in lungo da fermo', breve: 'Lungo da fermo', unit: 'cm', better: 'higher', dec: 0, solito: [40, 400] },
  { id: 'sl_broad_jump', label: 'Salto in lungo su una gamba', breve: 'Lungo 1 gamba', unit: 'cm', better: 'higher', dec: 0, solito: [30, 350], sided: true },
  { id: 'sprint_10', label: 'Sprint 10 m', breve: 'Sprint 10 m', unit: 's', better: 'lower', dec: 2, solito: [1.3, 5], hint: 'Indica come misuri il tempo (fotocellule, video, cronometro): i risultati con metodi diversi non sono confrontabili.' },
  { id: 'sprint_20', label: 'Sprint 20 m', breve: 'Sprint 20 m', unit: 's', better: 'lower', dec: 2, solito: [2.2, 8] },
  { id: 'sprint_lanciato', label: 'Sprint lanciato (velocità massima)', breve: 'Sprint lanciato', unit: 's', better: 'lower', dec: 2, solito: [0.6, 8], hint: 'Tempo su un tratto cronometrato preceduto da una rincorsa (per esempio 10 m lanciati dopo 20 m di avvio). Valido solo con fotocellule, radar o video: il GPS di solito non basta e il cronometro a mano non è confrontabile. Indica rincorsa, tratto e strumento: confronta solo prove uguali.' },
  { id: 'yoyo_ir1', label: 'Yo-Yo IR1 (resistenza intermittente)', breve: 'Yo-Yo IR1', unit: 'm', better: 'higher', dec: 0, solito: [40, 4000], hint: 'Distanza totale percorsa nello Yo-Yo intermittent recovery test livello 1 (navette di 2 × 20 m con 10 secondi di recupero attivo, a velocità crescente). Indica superficie e scarpe: cambiarle cambia il risultato.' },
  { id: 'cod_505', label: 'Test 505 (cambio di direzione)', breve: '505', unit: 's', better: 'lower', dec: 2, solito: [1.7, 6], sided: true },
  { id: 'pro_agility', label: 'Pro-agility 5-10-5', breve: 'Pro-agility', unit: 's', better: 'lower', dec: 2, solito: [3.5, 12] },
  { id: 'forza', label: 'Prova di forza (carico misurato)', breve: 'Forza', unit: 'kg', better: 'higher', dec: 1, solito: [1, 500], needsExercise: true, needsReps: true, hint: 'Il carico più alto sollevato con quel numero di ripetizioni (da 1 a 50).' },
  { id: 'max_reps', label: 'Ripetizioni massime (a corpo libero)', breve: 'Rip. massime', unit: 'rip', better: 'higher', dec: 0, solito: [1, 150], needsExercise: true, hint: 'Per esempio trazioni o piegamenti: quante ne fai di fila con buona tecnica.' },
];

// Prima di salvare: un numero fuori da ciò che si vede di solito, o molto lontano dal precedente dello stesso test, si chiede. Quasi sempre è
// una virgola o uno zero di troppo. Gli estremi `solito` sono larghi e scelti dal progetto: non dicono se un risultato è buono, e un sì basta.
const LONTANO = 1.6; // volte in più o in meno rispetto all'ultimo risultato
export function testInsolito(r, type, precedenti = []) {
  const v = Number(r.value); if (!(v > 0)) return null;
  const f = (x) => formatTestValue(x, type); const nome = type?.breve || type?.label || 'Test';
  const prima = precedenti.filter((x) => !x.deletedAt && x.id !== r.id && seriesKey(x) === seriesKey(r) && x.date <= r.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const [da, a] = type?.solito || [];
  if (da != null && (v < da || v > a)) return { titolo: `${f(v)}?`, testo: `${nome}: di solito si trovano valori tra ${f(da)} e ${f(a)}. Se è giusto confermalo, altrimenti correggilo: un numero scritto male falserebbe record e confronti.` };
  if (prima && Math.max(v / prima.value, prima.value / v) > LONTANO) return { titolo: `${f(v)}?`, testo: `${nome}: l'ultima volta era ${f(prima.value)}. Se è giusto confermalo, altrimenti correggilo: un numero scritto male falserebbe record e confronti.` };
  return null;
}

export function allTestTypes(custom = []) {
  return [...TIPI_TEST, ...custom.map((c) => ({ dec: 1, ...c, custom: true }))];
}

export function newTestResult(fields, now) {
  return {
    id: uid('tst'),
    typeId: '',
    date: '',
    value: null,
    side: null,
    exerciseId: null,
    reps: null,
    protocol: '',
    instrument: '',
    note: '',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...fields,
  };
}

export function validateTestResult(r, types) {
  const err = [];
  const t = types.find((x) => x.id === r.typeId);
  if (!t) err.push('Scegli il test.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) err.push('Serve una data.');
  if (!(typeof r.value === 'number' && Number.isFinite(r.value) && r.value > 0)) err.push('Inserisci un risultato maggiore di zero.');
  if (r.instrument && !(r.instrument in STRUMENTI_TEST)) err.push('Scegli uno strumento valido.');
  if (t?.sided && !['dx', 'sx'].includes(r.side)) err.push('Indica il lato (Dx o Sx).');
  if (t?.needsExercise && !r.exerciseId) err.push('Scegli l\'esercizio della prova.');
  // Nessun limite basso alle ripetizioni: il tetto di 10 vale solo per la STIMA del massimale (calc.js), non per ciò che si registra.
  if (t?.needsReps && !(Number.isInteger(r.reps) && r.reps >= 1 && r.reps <= 50)) err.push('Indica le ripetizioni (da 1 a 50).');
  if (t?.id === 'max_reps' && !Number.isInteger(r.value)) err.push('Indica un numero intero di ripetizioni.');
  return err;
}

// Chiave di confronto: stesso test, stesso esercizio e ripetizioni (forza), stesso lato.
export function seriesKey(r) {
  return [r.typeId, r.exerciseId || '', r.reps || '', r.side || ''].join('|');
}

export function seriesOf(results, key) {
  return results.filter((r) => !r.deletedAt && seriesKey(r) === key).sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt));
}

export function groupSeries(results) {
  const map = new Map();
  for (const r of results) {
    if (r.deletedAt) continue;
    const k = seriesKey(r);
    map.set(k, [...(map.get(k) || []), r]);
  }
  for (const [k, v] of map) map.set(k, v.sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt)));
  return map;
}

const isBetter = (a, b, better) => (better === 'lower' ? a < b : a > b);
export const STRUMENTI_TEST = {
  fotocellule: 'Fotocellule', video: 'Video', radar: 'Radar o laser', cronometro: 'Cronometro a mano', altro: 'Altro',
};

const normProt = (p) => String(p || '').trim().toLowerCase().replace(/\s+/g, ' ');

export function metodoTest(r) {
  const protocollo = normProt(r?.protocol);
  const strumento = r?.instrument || (/^(fotocellule|photocells|timing gates|cancelletti)(?:$|[ ,:])/i.test(protocollo) ? 'fotocellule' : '');
  if (!protocollo && (!strumento || strumento === 'altro')) return null;
  return JSON.stringify([strumento, protocollo]);
}

export const stessoMetodo = (a, b) => !!metodoTest(a) && metodoTest(a) === metodoTest(b);
export const nomeMetodo = (r) => [STRUMENTI_TEST[r.instrument], r.protocol].filter(Boolean).join(' · ') || 'Metodo da confermare';

// I test ripetuti che non si confrontano solo perché manca scritto come sono stati misurati.
export function senzaMetodo(results) {
  return [...groupSeries(results)].map(([chiave, s]) => ({ chiave, misure: s.length, mancanti: s.filter((r) => !metodoTest(r)), ultimo: s[s.length - 1] })).filter((x) => x.misure > 1 && x.mancanti.length);
}

export function bestOf(series, better) {
  let best = null;
  for (const r of series) if (!best || isBetter(r.value, best.value, better)) best = r;
  return best;
}

// Ultimo risultato rispetto al precedente. Se i protocolli sono diversi lo si segnala.
export function lastChange(series, better) {
  if (series.length < 2) return null;
  const last = series[series.length - 1];
  const prev = series[series.length - 2];
  const comparabile = stessoMetodo(last, prev);
  const delta = Number((last.value - prev.value).toFixed(9));
  return {
    last,
    prev,
    delta,
    improved: !comparabile || delta === 0 ? null : isBetter(last.value, prev.value, better),
    protocolDiffers: !comparabile,
    metodoMancante: !metodoTest(last) || !metodoTest(prev),
  };
}

export function formatTestValue(v, type) {
  if (v == null) return '—';
  const d = type?.dec ?? 1;
  const s = Number(v).toFixed(d).replace('.', ',').replace(type?.unit === 'kg' ? /,0+$/ : /$^/, ''); // «100 kg», non «100,0 kg»; i decimi di un tempo restano
  return `${s} ${type?.unit || ''}`.trim();
}
