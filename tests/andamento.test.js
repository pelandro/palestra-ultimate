// Calcoli e giudizi della 0.62: andamento con margine, calo diverso dal fermo, carichi misti, destra e sinistra, valori strani, manubri.
import test from 'node:test';
import assert from 'node:assert/strict';
import { vita, serie, prescrizione, voce, seduta, decidi } from './aiuti/verita.js';
import { pendenza, giudizio, indiceSerie, andamentoEsercizio } from '../public/js/core/andamento.js';
import { serieSospette, valoreInsolito, domandaInsolita, unitaCarico, cambiaManubri, pesiPerSerie } from '../public/js/core/normalizza.js';
import { countedSets, personalRecords, workoutSummary, exerciseHistory, lastPerformance } from '../public/js/core/calc.js';
import { riferimentoCarico, storiaStime } from '../public/js/core/carichi.js';
import { applicaObiettivo, obiettivoAttuale } from '../public/js/core/obiettivoSerie.js';
import { contestoScheda } from '../public/js/core/contestoDecisione.js';
import { preparaNuovoBlocco } from '../public/js/core/nuovoBlocco.js';
import { propostaScheda } from '../public/js/core/suggerimenti.js';
import { forzaRelativa, pesiDaStorico } from '../public/js/core/prestazione.js';
import { stimaSensata } from '../public/js/core/stimabile.js';
import { workoutRecords } from '../public/js/core/tendenze.js';
import { CATALOGO_MAP as M } from '../public/js/core/catalog.js';
import { addDays } from '../public/js/core/dates.js';

const giorno = (i, passo = 7) => addDays('2026-03-02', i * passo);
const P = prescrizione('back_squat');
const sedute = (righe, plan = P, passo = 7) => righe.map(([kg, reps, rpe], i) => seduta(giorno(i, passo), [voce(plan, reps.map((r, k) => serie(Array.isArray(kg) ? kg[k] : kg, r, rpe)))]));

// ---------------------------------------------------------------- quanto spesso si sbaglia
const indici = (ws) => ws.map((w) => { const v = w.entries[0].sets.map(indiceSerie).filter(Boolean); return { date: w.date, indice: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }; });
const quota = (forza, kind, atleti = 100) => {
  let si = 0;
  for (let i = 0; i < atleti; i++) {
    const s = indici(vita({ forza, seme: 20000 + i }).workouts);
    for (let k = 6; k < s.length; k++) if (andamentoEsercizio(s.slice(0, k)).kind === kind) { si += 1; break; }
  }
  return (si / atleti) * 100;
};

test('andamento: chi cresce lentamente quasi mai è detto fermo, chi è fermo si riconosce, chi cala sempre', () => {
  assert.ok(quota((w) => 1 + 0.006 * w, 'fermo') <= 5, 'cresce dello 0,6% a settimana: «fermo» al massimo 5 volte su 100 in 20 settimane');
  assert.equal(quota((w) => 1 + 0.01 * w, 'fermo'), 0, 'cresce dell\'1% a settimana: mai «fermo»');
  assert.ok(quota(() => 1, 'fermo') >= 90, 'fermo davvero: riconosciuto entro 20 settimane almeno 90 volte su 100');
  assert.ok(quota((w) => 1 - 0.01 * w, 'cala') >= 95, 'cala dell\'1% a settimana: riconosciuto almeno 95 volte su 100');
});

test('chi peggiora non riceve mai come prima risposta «aggiungi una serie»', () => {
  for (let i = 0; i < 60; i++) {
    const { decisioni } = vita({ forza: (w) => 1 - 0.01 * w, seme: 500 + i });
    const prima = decisioni.find((x) => ['varia', 'cala', 'riduci'].includes(x.d.azione));
    assert.ok(prima, 'qualcosa si dice');
    assert.ok(!(prima.d.proposta?.tipo === 'serie' && prima.d.proposta.delta > 0), prima.d.motivo);
  }
});

test('pendenza: il margine c\'è sempre, con pochi punti non si giudica e «incerto» è una risposta', () => {
  assert.equal(pendenza([{ date: '2026-01-05', v: 100 }, { date: '2026-01-12', v: 101 }]), null);
  assert.equal(pendenza([1, 2, 3].map(() => ({ date: '2026-01-05', v: 100 }))), null, 'tutti lo stesso giorno');
  const r = pendenza([100, 104, 99, 103].map((v, i) => ({ date: giorno(i), v })));
  assert.ok(r.lo < 0 && r.hi > 0); assert.equal(giudizio(r), 'incerto');
  assert.equal(giudizio(null), 'incerto');
  assert.equal(giudizio(pendenza([100, 102, 104, 106, 108, 110].map((v, i) => ({ date: giorno(i), v })))), 'sale');
});

// ---------------------------------------------------------------- casi della revisione
test('80, 90, 100 in cima alla fascia: sale solo la serie più pesante', () => {
  const ws = sedute([[[80, 90, 100], [8, 8, 8], 8], [[80, 90, 100], [8, 8, 8], 7.5]]);
  const d = decidi(P, ws, { passo: 2.5 });
  assert.equal(d.azione, 'aumenta'); assert.deepEqual(d.carico, { da: 100, a: 102.5 }); assert.equal(d.soloTop, true);
  const o = obiettivoAttuale({ decisione: { ...d, kg: 102.5, da: 100 }, obiettivo: { tipo: 'aumenta', kg: 102.5, reps: 6, motivo: d.motivo, soloTop: true } });
  const righe = [80, 90, 100].map((kg) => ({ ...serie(kg, 8), done: false, autoLoad: true }));
  const { modificabili } = applicaObiettivo(o, righe);
  assert.deepEqual(modificabili, [righe[2].id], 'le altre serie restano com\'erano');
});

test('destra 20 e sinistra 18: è pronta la sinistra, la destra aspetta', () => {
  const U = prescrizione('bulgarian_split_squat', { perLato: true });
  const uni = (i, reps = 10) => seduta(giorno(i), [voce(U, [0, 1, 2].flatMap((k) => [serie(20, 8, 8, { side: 'dx', coppia: `c${k}` }), serie(18, reps, 8, { side: 'sx', coppia: `c${k}` })]))]);
  // da 18 a 20 kg c'è l'11%: prima due ripetizioni oltre la fascia, poi il peso
  assert.match(decidi(U, [uni(0, 8), uni(1, 8)], { passo: 2 }).motivo, /Sale prima la sinistra.*arriva a 10 ripetizioni per serie con 18 kg/);
  const d = decidi(U, [uni(0), uni(1)], { passo: 2 });
  assert.equal(d.azione, 'aumenta'); assert.equal(d.lato, 'sx'); assert.deepEqual(d.carico, { da: 18, a: 20 });
  assert.match(d.motivo, /sinistra è pronta per 20 kg; la destra aspetta/);
  // dopo una pausa ogni lato riparte dal suo carico, e il testo dice tutti e due
  const rientro = decidi(U, [uni(0), uni(1)], { passo: 2, oggi: giorno(6) });
  assert.equal(rientro.azione, 'rientro'); assert.match(rientro.motivo, /a destra e .* a sinistra/);
  assert.ok(rientro.lati.dx.a < 20 && rientro.lati.sx.a < 18);
});

test('ripetizioni che scendono 8, 7, 6, 6 allo stesso carico: niente serie in più, si dice che cosa succede', () => {
  const d = decidi(P, sedute([[100, [8, 8, 8], 8], [100, [7, 7, 7], 8.5], [100, [6, 6, 6], 9], [100, [6, 6, 6], 9]]));
  assert.notEqual(d.azione, 'varia'); assert.notEqual(d.azione, 'aumenta');
  assert.match(d.motivo, /scend|alleggeri/i);
  assert.ok(!(d.proposta?.delta > 0));
});

test('una seduta storta dopo tante buone non cambia il giudizio', () => {
  const buone = [6, 6, 7, 7, 8, 8].map((r) => [100, [r, r, r], 8]);
  const d = decidi(P, sedute([...buone, [100, [5, 5, 4], 9.5]]));
  assert.ok(!['cala', 'varia'].includes(d.azione), d.motivo);
});

// ---------------------------------------------------------------- stessa decisione ovunque
test('Oggi, Progressione, seduta, andamento e nuovo blocco danno la stessa risposta sullo stesso esercizio', () => {
  for (const [seme, forza] of [[1, () => 1], [2, (w) => 1 - 0.01 * w], [3, (w) => 1 + 0.006 * w], [4, () => 1], [5, (w) => 1 - 0.01 * w]]) {
    const { workouts } = vita({ forza, seme });
    const pe = workouts[0].entries[0].plan; const oggi = addDays(workouts.at(-1).date, 1);
    const version = { id: 'V', programId: 'P', number: 1, changeLog: [], sessions: [{ id: 'A', name: 'A', order: 0, weekdays: [1], exercises: [pe] }] };
    const program = { id: 'P', name: 'x', isCurrent: true, activeVersionId: 'V', versions: [version], planPeriods: [{ start: '2026-01-05', end: null }] };
    const c = contestoScheda({ program, workouts, exMap: M, oggi });
    const [d] = c.decisioni;
    assert.equal(c.decidi(pe, 'A'), d, 'la seduta usa la stessa decisione della Progressione');
    const oggiDice = propostaScheda({ decisioni: c.decisioni, programId: 'P', today: oggi });
    if (['varia', 'cala'].includes(d.azione)) assert.ok(oggiDice, 'Oggi segnala lo stesso esercizio');
    const blocco = preparaNuovoBlocco({ version, programId: 'P', exMap: M, workouts, today: oggi });
    const proposta = blocco.proposte.find((x) => x.peId === pe.id || x.variazione?.peId === pe.id);
    if (d.azione === 'cala') assert.ok(!(proposta?.variazione.tipo === 'serie' && proposta.variazione.delta > 0), 'il nuovo blocco non aggiunge serie a chi cala');
    if (d.azione === 'mantieni') assert.ok(!proposta, 'ciò che progredisce resta');
  }
});

// ---------------------------------------------------------------- valori strani
test('1000 kg scritti per sbaglio non diventano record, stima né carico proposto', () => {
  const ws = sedute([[100, [8, 8, 8], 8], [100, [8, 8, 8], 8], [100, [8, 8, 8], 8], [1000, [8, 8, 8], 8]]);
  assert.equal(serieSospette(ws, 'back_squat').size, 3);
  assert.equal(personalRecords(ws, 'back_squat').maxLoad.load, 100);
  assert.deepEqual(workoutRecords(ws, ws[3]), []);
  assert.ok(riferimentoCarico({ workouts: ws, tests: [], exerciseId: 'back_squat', today: giorno(4) }).stima.value < 200);
  const d = decidi(P, ws, { passo: 2.5 });
  assert.ok(!(d.carico?.a > 200), JSON.stringify(d.carico));
  // se l'utente lo conferma vale come tutti gli altri
  const confermate = structuredClone(ws); confermate[3].entries[0].sets.forEach((s) => { s.confermata = true; });
  assert.equal(personalRecords(confermate, 'back_squat').maxLoad.load, 1000);
  assert.equal(serieSospette(sedute([[100, [8], 8], [1000, [8], 8]]), 'back_squat').size, 0, 'con poca storia non si giudica');
});

test('la domanda a «Fatta»: molto sopra o molto sotto il solito, mai per un aumento normale o una serie leggera', () => {
  const last = { topLoad: 100, maxSetReps: 8 }; const vuota = voce(P, []);
  assert.match(domandaInsolita([{ ...serie(1000, 8), done: false }], vuota, last).testo, /Hai scritto 1000 kg. Di solito qui usi circa 100/);
  assert.equal(domandaInsolita([{ ...serie(120, 8), done: false }], vuota, last), null);
  assert.ok(domandaInsolita([{ ...serie(10, 8), done: false }], vuota, last), 'uno zero in meno');
  assert.equal(domandaInsolita([{ ...serie(10, 8), done: false, leggera: true }], vuota, last), null);
  assert.ok(domandaInsolita([{ ...serie(100, 80), done: false }], vuota, last), 'ripetizioni');
  assert.equal(domandaInsolita([{ ...serie(1000, 8), done: false }], vuota, null), null, 'la prima volta non c\'è un solito');
  assert.equal(valoreInsolito({ ...serie(1000, 8), confermata: true }, { load: 100, reps: 8 }), null, 'una volta confermato non si richiede');
});

// ---------------------------------------------------------------- manubri, leg press, margini
test('manubri: il volume conta i due pesi dove si solleva in coppia, e l\'utente decide per gli esercizi dubbi', () => {
  const panca = prescrizione('db_bench_press'); const bul = prescrizione('bulgarian_split_squat', { perLato: true });
  assert.equal(pesiPerSerie({ exerciseId: 'db_bench_press' }), 2); assert.equal(pesiPerSerie({ exerciseId: 'back_squat' }), 1);
  assert.equal(workoutSummary(seduta(giorno(0), [voce(panca, [serie(30, 10)])])).volume, 600);
  assert.equal(workoutSummary(seduta(giorno(0), [voce(bul, [serie(20, 10)])])).volume, 200, 'di partenza il numero scritto è il totale');
  assert.equal(workoutSummary(seduta(giorno(0), [voce(bul, [serie(20, 10)], { manubri: 2 })])).volume, 400);
  assert.equal(unitaCarico('bulgarian_split_squat', {}), 'kg');
  const due = cambiaManubri({}, 'bulgarian_split_squat');
  assert.equal(unitaCarico('bulgarian_split_squat', { dueManubri: due }), 'kg per manubrio');
  assert.deepEqual(cambiaManubri({ dueManubri: due }, 'bulgarian_split_squat'), {});
});

test('leg press senza massimale stimato; negli altri la stima ha sempre un margine', () => {
  assert.equal(stimaSensata(M.get('leg_press')), false);
  const { stima } = riferimentoCarico({ workouts: sedute([[100, [6, 6, 6], 8], [100, [7, 6, 6], 8], [100, [7, 7, 6], 8]]), tests: [], exerciseId: 'back_squat', today: giorno(3) });
  assert.ok(stima.min < stima.value && stima.max > stima.value);
  assert.ok(storiaStime(sedute([[100, [6, 6, 6], 8]]), 'back_squat').length);
});

test('prestazione isolata: solo se le sedute dopo non ci si avvicinano; se è l\'ultima può essere un progresso', () => {
  const normale = [100, [6, 6, 6], 8]; const picco = [115, [6, 6, 6], 8];
  assert.equal(personalRecords(sedute([normale, normale, normale, picco]), 'back_squat').bestE1rm.isolata, false);
  assert.equal(personalRecords(sedute([normale, normale, picco, normale, normale]), 'back_squat').bestE1rm.isolata, true);
});

test('forza rispetto al peso: solo con il peso di quel periodo, mai con quello di oggi per il passato', () => {
  const pesi = pesiDaStorico([{ at: '2026-03-10T10:00:00Z', changes: [{ field: 'pesoKg', to: 80 }] }, { at: '2026-04-10T10:00:00Z', changes: [{ field: 'pesoKg', to: 75 }] }]);
  assert.deepEqual(forzaRelativa([{ date: '2026-03-01', v: 100 }, { date: '2026-03-20', v: 120 }, { date: '2026-04-20', v: 120 }], pesi).map((x) => x.y), [1.5, 1.6]);
  assert.deepEqual(forzaRelativa([{ date: '2026-03-01', v: 100 }], pesiDaStorico([], 80)), []);
});

test('niente di tutto questo cambia lo storico: le serie contate e l\'ultima volta restano quelle registrate', () => {
  const ws = sedute([[100, [8, 8, 8], 8], [100, [8, 8, 8], 8], [1000, [8, 8, 8], 8]]); const prima = JSON.stringify(ws);
  exerciseHistory(ws, 'back_squat'); lastPerformance(ws, 'back_squat'); decidi(P, ws);
  assert.equal(countedSets(ws[2].entries[0]).length, 3);
  assert.equal(JSON.stringify(ws), prima);
});
