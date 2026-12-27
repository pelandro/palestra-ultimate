// Confronto tra due periodi (blocchi di allenamento): per esempio le ultime 8 settimane e le 8 precedenti.
// Descrive che cosa è cambiato, non perché: nessuna causa, nessun punteggio, nessun «meglio o peggio» per le quantità
// (più volume non è di per sé meglio). Solo per i test, che hanno un verso (più alto o più basso), si dice se il risultato è
// migliorato, stabile o peggiorato, con le stesse regole del confronto dei test (core/prestazione.js).
// Dati mancanti e metriche non confrontabili si dichiarano: non si stimano e non si riempiono.
import { addDays, daysBetween } from './dates.js';
import { isCounted, exerciseHistory, workoutSummary } from './calc.js';
import { volumeSvolto } from './volume.js';
import { seriesMetric } from './tendenze.js';
import { sommaCarico } from './carico.js';
import { isActive, TIPI_EVENTO } from './eventi.js';
import { groupSeries, bestOf, nomeMetodo, stessoMetodo } from './testAtletici.js';
import { sogliaCambio, variazioneTest } from './prestazione.js';
import { MUSCOLI } from './muscoli.js';
import { stimaSensata } from './stimabile.js';
import { periodoScheda } from './resoconto.js';

// Un periodo può valere per una sola scheda (`programId`, confronto tra schede, 0.66): contano le sedute fatte con quella.
const dentro = (r) => (w) => w.date >= r.from && w.date <= r.to && (!r.programId || w.source?.programId === r.programId);
const soloDi = (workouts, r) => (r.programId ? workouts.filter(dentro(r)) : workouts);

// Le schede che si possono confrontare: quelle con almeno una seduta svolta, dalla più recente. [{programId, nome, from, to, sedute, attuale}]
export function schedeConfrontabili(programs, workouts, oggi) {
  return (programs || []).filter((x) => !x.eliminata).map((x) => {
    const r = periodoScheda(x, workouts.filter((w) => w.date <= oggi), oggi);
    const sedute = r ? workouts.filter((w) => isCounted(w) && dentro({ ...r, programId: x.id })(w)).length : 0;
    return sedute ? { programId: x.id, nome: x.name, from: r.from, to: r.to, sedute, attuale: !!x.isCurrent } : null;
  }).filter(Boolean).sort((a, b) => b.to.localeCompare(a.to) || b.from.localeCompare(a.from));
}

export const SETTIMANE_PREDEFINITE = [4, 8, 12];

// Le ultime N settimane fino a oggi (B) e le N che le precedono (A): stessi giorni, nessuna sovrapposizione.
export function periodiPredefiniti(today, settimane = 8) {
  const giorni = settimane * 7;
  const bFrom = addDays(today, -(giorni - 1));
  return { a: { from: addDays(bFrom, -giorni), to: addDays(bFrom, -1) }, b: { from: bFrom, to: today } };
}

export const giorniDelPeriodo = (r) => daysBetween(r.from, r.to) + 1;

// Controlla due periodi scelti a mano: date valide, inizio prima della fine, nessuna sovrapposizione.
export function validaPeriodi(a, b) {
  const ok = (r) => r && /^\d{4}-\d{2}-\d{2}$/.test(r.from || '') && /^\d{4}-\d{2}-\d{2}$/.test(r.to || '');
  if (!ok(a) || !ok(b)) return 'Inserisci le date di tutti e due i periodi.';
  if (a.from > a.to || b.from > b.to) return 'In ogni periodo la data di inizio deve essere prima di quella di fine.';
  if (!(a.to < b.from || b.to < a.from)) return 'I due periodi non devono sovrapporsi.';
  return null;
}

const round1 = (n) => Math.round(n * 10) / 10;

// Una riga: valori dei due periodi e differenza. `quantita`: per i conteggi la percentuale non si calcola (con numeri piccoli
// dice poco); per le misure continue sì, ma solo se il valore di partenza non è zero.
function riga({ id, label, unit = '', a, b, dec = 1, percentuale = true, nota = null, versoMigliore = null, sub = null }) {
  if (a == null || b == null) return { id, label, unit, a, b, stato: 'non-confrontabile', nota: nota || 'Dato non disponibile in uno dei due periodi.', sub };
  if (a === 0 && b === 0) return { id, label, unit, a, b, stato: 'nessun-dato', nota, sub };
  const delta = round1(b - a);
  const pct = percentuale && a > 0 ? round1(((b - a) / a) * 100) : null;
  return { id, label, unit, a, b, dec, delta, pct, stato: 'ok', nota, sub, versoMigliore };
}

const perSettimana = (n, giorni) => (giorni > 0 ? round1((n / giorni) * 7) : 0);

function righeAllenamenti({ workouts, events, a, b, costanza, giorniA, giorniB }) {
  const nA = workouts.filter(isCounted).filter(dentro(a)).length;
  const nB = workouts.filter(isCounted).filter(dentro(b)).length;
  const out = [riga({ id: 'sedute', label: 'Sedute di palestra svolte', unit: 'sedute', a: nA, b: nB, percentuale: false, dec: 0 })];
  if (giorniA !== giorniB) out.push(riga({ id: 'frequenza', label: 'Sedute di palestra a settimana', unit: 'a settimana', a: perSettimana(nA, giorniA), b: perSettimana(nB, giorniB) }));
  if (costanza) {
    const pc = (x) => (x && x.previste > 0 ? Math.round((x.svolte / x.previste) * 100) : null);
    const pa = pc(costanza.a); const pb = pc(costanza.b);
    const r = riga({ id: 'costanza', label: 'Presenza (svolte su previste)', unit: '%', a: pa, b: pb, dec: 0, percentuale: false,
      nota: pa == null || pb == null ? 'Serve una scheda con i giorni scelti in tutti e due i periodi.' : null });
    out.push(r);
  }
  // attività sportive svolte, per tipo
  for (const tipo of ['ultimate', 'corsa', 'partita', 'torneo']) {
    const conta = (r) => events.filter((e) => isActive(e) && e.status === 'svolto' && e.type === tipo && e.date >= r.from && e.date <= r.to).length;
    const ca = conta(a); const cb = conta(b);
    if (ca || cb) out.push(riga({ id: `ev-${tipo}`, label: { ultimate: 'Allenamenti di Ultimate', corsa: 'Corse', partita: 'Partite', torneo: 'Tornei' }[tipo] || TIPI_EVENTO[tipo]?.label || tipo, unit: { ultimate: 'allenamenti', corsa: 'corse', partita: 'partite', torneo: 'tornei' }[tipo] || 'volte', a: ca, b: cb, percentuale: false, dec: 0 }));
  }
  // chilometri di corsa misurati dall'orologio: solo se TUTTE le corse del periodo hanno la distanza (una somma parziale sembrerebbe completa)
  const km = (r) => {
    const corse = events.filter((e) => isActive(e) && e.status === 'svolto' && e.type === 'corsa' && e.date >= r.from && e.date <= r.to);
    return corse.length && corse.every((e) => e.orologio?.distanzaM > 0) ? Math.round(corse.reduce((t, e) => t + e.orologio.distanzaM, 0) / 100) / 10 : null;
  };
  const ka = km(a); const kb = km(b);
  if (ka != null || kb != null) out.push(riga({ id: 'km-corsa', label: 'Chilometri di corsa (dall\'orologio)', unit: 'km', a: ka, b: kb, dec: 1, percentuale: false, nota: ka == null || kb == null ? 'In uno dei due periodi non ci sono corse, oppure non tutte hanno la distanza misurata dall\'orologio.' : null }));
  return out;
}

function righeCarico({ workouts, events, a, b, giorniA, giorniB }) {
  const ca = sommaCarico(soloDi(workouts, a), events, a.from, a.to);
  const cb = sommaCarico(soloDi(workouts, b), events, b.from, b.to);
  const norma = giorniA !== giorniB;
  const f = (x, g) => (norma ? perSettimana(x, g) : Math.round(x));
  const unit = norma ? 'RPE×min a sett.' : 'RPE×min';
  const out = [];
  if (ca.gym || cb.gym) out.push(riga({ id: 'carico-gym', label: 'Carico in palestra', unit, a: f(ca.gym, giorniA), b: f(cb.gym, giorniB), dec: 0 }));
  if (ca.sport || cb.sport) {
    const stima = ca.stimato || cb.stimato;
    out.push(riga({ id: 'carico-sport', label: 'Carico fuori palestra', unit, a: f(ca.sport, giorniA), b: f(cb.sport, giorniB), dec: 0, nota: stima ? 'in parte stimato (tornei in blocco)' : null }));
  }
  const mancanti = { a: ca.gymMancanti + ca.sportMancanti, b: cb.gymMancanti + cb.sportMancanti };
  return { righe: out, mancanti };
}

function righeVolume({ workouts, exMap, a, b, giorniA, giorniB }) {
  const va = volumeSvolto(soloDi(workouts, a), exMap, a.from, a.to);
  const vb = volumeSvolto(soloDi(workouts, b), exMap, b.from, b.to);
  const norma = giorniA !== giorniB;
  const f = (x, g) => (norma ? perSettimana(x, g) : round1(x));
  const suf = norma ? ' a sett.' : '';
  const kgA = workouts.filter(isCounted).filter(dentro(a)).reduce((t, w) => t + workoutSummary(w).volume, 0);
  const kgB = workouts.filter(isCounted).filter(dentro(b)).reduce((t, w) => t + workoutSummary(w).volume, 0);
  const out = [
    riga({ id: 'serie', label: 'Serie di lavoro', unit: `serie${suf}`, a: f(va.serie, giorniA), b: f(vb.serie, giorniB) }),
    riga({ id: 'volume-kg', label: 'Volume sollevato', unit: `kg${suf}`, a: norma ? perSettimana(kgA, giorniA) : Math.round(kgA), b: norma ? perSettimana(kgB, giorniB) : Math.round(kgB), dec: 0 }),
  ];
  const muscoli = [...new Set([...Object.keys(va.muscoli), ...Object.keys(vb.muscoli)])]
    .map((k) => riga({ id: `muscolo-${k}`, label: MUSCOLI[k], unit: `serie${suf}`, a: f(va.muscoli[k] || 0, giorniA), b: f(vb.muscoli[k] || 0, giorniB) }))
    .sort((x, y) => (Math.max(y.a, y.b) - Math.max(x.a, x.b)));
  return { righe: out, muscoli };
}

// Esercizi svolti in tutti e due i periodi: la stessa metrica per tutti e due (mai carico contro ripetizioni).
function righeEsercizi({ workouts, exercises, a, b }) {
  const out = [];
  let soloUno = 0;
  const ids = new Set();
  for (const w of workouts) if (isCounted(w)) for (const e of w.entries || []) if (!e.skipped) ids.add(e.exerciseId);
  for (const ex of exercises) {
    if (!ids.has(ex.id)) continue;
    const punti = (r) => exerciseHistory(soloDi(workouts, r), ex.id, { stima: stimaSensata(ex) }).filter((p) => p.date >= r.from && p.date <= r.to);
    const pa = punti(a); const pb = punti(b);
    if (!pa.length && !pb.length) continue;
    if (!pa.length || !pb.length) { soloUno += 1; continue; }
    const sm = seriesMetric([...pa, ...pb], ex.measure);
    if (!sm) continue;
    // la stessa misura per tutti e due; ogni valore resta nel suo periodo, anche se le date si sovrappongono (due schede alternate)
    const vals = (punti) => { const sue = new Set(punti.map((x) => x.workoutId)); return sm.values.filter((v) => sue.has(v.workoutId)).map((v) => v.v); };
    const va = vals(pa); const vb = vals(pb);
    if (!va.length || !vb.length) { soloUno += 1; continue; }
    const r = riga({ id: `es-${ex.id}`, label: ex.name, unit: sm.unit, a: Math.max(...va), b: Math.max(...vb), sub: sm.key === 'e1rm' ? 'stimato' : null, dec: sm.unit === 'kg' ? 1 : 0 });
    r.metrica = sm.key;
    out.push(r);
  }
  out.sort((x, y) => Math.abs(y.pct ?? 0) - Math.abs(x.pct ?? 0));
  return { righe: out, soloUno };
}

// Test atletici: il risultato migliore di ogni periodo, solo per lo stesso test, lato ed esercizio e con lo stesso protocollo.
function righeTest({ tests, types, a, b, exMap }) {
  const out = [];
  for (const [, serie] of groupSeries(tests)) {
    const t = types.find((x) => x.id === serie[0].typeId);
    if (!t) continue;
    const ra = serie.filter((r) => r.date >= a.from && r.date <= a.to);
    const rb = serie.filter((r) => r.date >= b.from && r.date <= b.to);
    if (!ra.length && !rb.length) continue;
    const label = `${t.breve || t.label}${serie[0].exerciseId ? ' · ' + (exMap?.get(serie[0].exerciseId)?.name || serie[0].exerciseId) + (serie[0].reps ? ' × ' + serie[0].reps : '') : ''}${serie[0].side ? ` (${serie[0].side === 'dx' ? 'destra' : 'sinistra'})` : ''}`;
    const base = { id: `test-${serie[0].typeId}-${serie[0].side || ''}-${serie[0].exerciseId || ''}-${serie[0].reps || ''}`, label, unit: t.unit, dec: t.dec, tipo: 'test' };
    if (!ra.length || !rb.length) {
      out.push({ ...base, a: ra.length ? bestOf(ra, t.better).value : null, b: rb.length ? bestOf(rb, t.better).value : null, stato: 'non-confrontabile', nota: `Risultato solo nel periodo ${ra.length ? 'A' : 'B'}: serve un test dello stesso tipo in tutti e due.` });
      continue;
    }
    const riferimento = [...rb].reverse().find((r) => ra.some((q) => stessoMetodo(q, r)));
    if (!riferimento) {
      out.push({ ...base, a: ra.at(-1).value, b: rb.at(-1).value, stato: 'non-confrontabile', nota: 'Protocolli diversi o metodo mancante. Per confrontare serve lo stesso metodo nei due periodi.' });
      continue;
    }
    const aCompatibili = ra.filter((r) => stessoMetodo(r, riferimento));
    const bCompatibili = rb.filter((r) => stessoMetodo(r, riferimento));
    const ba = bestOf(aCompatibili, t.better); const bb = bestOf(bCompatibili, t.better);
    const soglia = sogliaCambio(t.id, bb.protocol, bb.instrument);
    const { delta, pct, stato: esito } = variazioneTest(ba.value, bb.value, t.better, soglia);
    out.push({ ...base, a: ba.value, b: bb.value, delta, pct, stato: 'ok', esito,
      sub: nomeMetodo(riferimento) || null, metodo: `${label}: ${aCompatibili.length} e ${bCompatibili.length} prove compatibili · soglia di cambiamento: ${soglia.fonte}` });

  }
  return out.sort((x, y) => x.label.localeCompare(y.label));
}

/**
 * @param {object} d
 * @param {object[]} d.workouts @param {object[]} d.events @param {object[]} d.exercises (catalogo, anche archiviati)
 * @param {object[]} d.tests @param {object[]} d.testTypes
 * @param {{from:string,to:string}} d.a periodo di partenza  @param {{from:string,to:string}} d.b periodo recente
 * @param {{a:{previste:number,svolte:number},b:{previste:number,svolte:number}}} [d.costanza] sedute previste e svolte (se la scheda ha i giorni)
 */
export function confrontaBlocchi({ workouts, events = [], exercises = [], tests = [], testTypes = [], a, b, costanza = null }) {
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const giorniA = giorniDelPeriodo(a); const giorniB = giorniDelPeriodo(b);
  const allen = righeAllenamenti({ workouts, events, a, b, costanza, giorniA, giorniB });
  const carico = righeCarico({ workouts, events, a, b, giorniA, giorniB });
  const vol = righeVolume({ workouts, exMap, a, b, giorniA, giorniB });
  const es = righeEsercizi({ workouts, exercises, a, b });
  const test = righeTest({ tests, types: testTypes, a, b, exMap });
  const avvisi = [];
  const nA = workouts.filter(isCounted).filter(dentro(a)).length;
  const nB = workouts.filter(isCounted).filter(dentro(b)).length;
  if (!nA && !nB) avvisi.push('In nessuno dei due periodi ci sono sedute di palestra svolte: non c\'è nulla da confrontare.');
  else if (!nA) avvisi.push('Nel periodo A non ci sono sedute svolte: le differenze con B non dicono nulla sull\'andamento.');
  else if (!nB) avvisi.push('Nel periodo B non ci sono sedute svolte.');
  if (a.programId && b.programId && a.from <= b.to && b.from <= a.to) avvisi.push('Le due schede si sono alternate negli stessi giorni: le sedute sono separate, le attività fuori palestra no.');
  if (giorniA !== giorniB) avvisi.push(`I due periodi hanno lunghezze diverse (${giorniA} e ${giorniB} giorni): i totali sono riportati a settimana.`);
  if (carico.mancanti.a || carico.mancanti.b) avvisi.push(`Allenamenti senza sforzo o durata: ${carico.mancanti.a} nel periodo A e ${carico.mancanti.b} nel B. Non sono conteggiati nel carico (nessuna stima).`);
  const gruppi = [
    { id: 'allenamenti', titolo: 'Allenamenti', righe: [...allen, ...carico.righe], nota: 'Il carico è lo sforzo (RPE) × i minuti registrati.' },
    { id: 'volume', titolo: 'Volume', righe: vol.righe, nota: 'Serie di lavoro senza riscaldamento; nei lavori unilaterali si contano per lato. Il volume è carico × ripetizioni.' },
    { id: 'muscoli', titolo: 'Serie per muscolo', righe: vol.muscoli, nota: 'Una serie vale 1 per i muscoli che lavorano di più e metà per quelli che aiutano.' },
    { id: 'esercizi', titolo: 'Esercizi', righe: es.righe, nota: `Il valore più alto di ogni periodo, sempre con la stessa misura (carico, ripetizioni o durata).${es.soloUno ? ` ${es.soloUno} ${es.soloUno === 1 ? 'esercizio è stato svolto' : 'esercizi sono stati svolti'} in un solo periodo: non si confrontano.` : ''}` },
    { id: 'test', titolo: 'Test atletici', righe: test, nota: ['Il risultato migliore di ogni periodo, solo con lo stesso protocollo.', ...test.map((x) => x.metodo).filter(Boolean)] },
  ];
  return { a, b, giorniA, giorniB, nA, nB, avvisi, gruppi };
}
