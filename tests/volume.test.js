// Volume: previsto e svolto, per gruppo e capacità, riscaldamento, unilaterali, contatti pliometrici, controlli.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { volumeSvolto, volumePrevisto, volumePrevistoSettimana, previsteVsSvolte, volumeSettimane, controlliVolume, serieDiPrescrizione, contattiPrevisti } from '../public/js/core/volume.js';
import { righePreviste, workoutSummary } from '../public/js/core/calc.js';
import { newPrescription } from '../public/js/core/programs.js';
import { muscoliSvolti, volumeFrazionario } from '../public/js/core/muscoli.js';

const exMap = CATALOGO_MAP;
const riga = (extra = {}) => ({ id: `s${Math.random()}`, done: true, deletedAt: null, warmup: false, load: 100, reps: 5, ...extra });
const entry = (exerciseId, sets, extra = {}) => ({ exerciseId, skipped: false, laterality: exMap.get(exerciseId)?.laterality, measure: exMap.get(exerciseId)?.measure, sets, ...extra });
const seduta = (date, entries, status = 'completata') => ({ id: `w-${date}-${Math.random()}`, date, startedAt: `${date}T10:00:00Z`, status, entries });
const pe = (exerciseId, extra = {}) => ({ ...newPrescription(exMap.get(exerciseId)), ...extra });

test('volume svolto: conta solo le serie di lavoro svolte; il riscaldamento è a parte', () => {
  const w = seduta('2026-11-02', [entry('back_squat', [riga({ warmup: true, load: 40 }), riga({ warmup: true, load: 70 }), riga(), riga(), riga(), riga({ done: false }), riga({ deletedAt: 'x' })])]);
  const v = volumeSvolto([w], exMap, '2026-11-02');
  assert.equal(v.serie, 3);
  assert.equal(v.riscaldamento, 2);
  assert.equal(v.muscoli.quadricipiti, 3);
  assert.equal(v.capacita.forza, 3);
  assert.equal(v.tonnellaggio, 1500, 'il tonnellaggio non include il riscaldamento');
  assert.equal(v.sedute, 1);
});

test('volume svolto: sedute saltate, annullate o in corso non contano; una parziale conta solo le serie fatte', () => {
  const sets = [riga(), riga(), riga()];
  const ws = [seduta('2026-11-02', [entry('back_squat', sets)], 'saltata'), seduta('2026-11-03', [entry('back_squat', sets)], 'in_corso'), seduta('2026-11-04', [entry('back_squat', sets)], 'annullata'),
    seduta('2026-11-05', [entry('back_squat', [riga(), riga({ done: false }), riga({ done: false })])], 'parziale')];
  assert.equal(volumeSvolto(ws, exMap, '2026-11-02').serie, 1);
});

test('volume svolto: gli esercizi saltati o sostituiti non si contano due volte', () => {
  const w = seduta('2026-11-02', [entry('back_squat', [riga(), riga()], { skipped: true, skipReason: 'sostituito' }), entry('front_squat', [riga(), riga(), riga()], { replacedFrom: 'back_squat' })]);
  assert.equal(volumeSvolto([w], exMap, '2026-11-02').serie, 3);
});

test('unilaterali: le righe Dx e Sx insieme sono UNA serie per lato, non due serie', () => {
  const w = seduta('2026-11-02', [entry('bulgarian_split_squat', [riga({ side: 'dx' }), riga({ side: 'sx' }), riga({ side: 'dx' }), riga({ side: 'sx' }), riga({ side: 'dx' }), riga({ side: 'sx' })])]);
  const v = volumeSvolto([w], exMap, '2026-11-02');
  assert.equal(v.serie, 3, '3 serie per lato');
  assert.equal(v.muscoli.quadricipiti, 3);
  // e le serie previste: «per lato» (nuove) o righe (vecchie)
  assert.equal(serieDiPrescrizione({ sets: 3, perLato: true }, 'unilaterale'), 3);
  assert.equal(serieDiPrescrizione({ sets: 6 }, 'unilaterale'), 3, 'una prescrizione vecchia conta le righe');
  assert.equal(serieDiPrescrizione({ sets: 4 }, 'bilaterale'), 4);
});

test('serie per lato: la prescrizione nuova prevede il doppio delle righe; la vecchia no', () => {
  const nuova = pe('bulgarian_split_squat', { sets: 3 });
  assert.equal(nuova.perLato, true);
  assert.equal(righePreviste(nuova, 'unilaterale'), 6);
  const vecchia = { sets: 3 }; // senza `perLato`: scheda scritta prima di 0.6
  assert.equal(righePreviste(vecchia, 'unilaterale'), 3);
  assert.equal(righePreviste({ sets: 3, perLato: true }, 'bilaterale'), 3);
  // il riepilogo di una seduta già svolta con la prescrizione vecchia non cambia
  const w = seduta('2026-11-02', [{ ...entry('bulgarian_split_squat', [riga(), riga(), riga()]), plan: { sets: 3 } }]);
  assert.equal(workoutSummary(w).planned, 3);
});

test('pliometria: i contatti sono le ripetizioni su tutte le righe (entrambi i lati)', () => {
  const w = seduta('2026-11-02', [entry('cmj', [riga({ load: null, reps: 3 }), riga({ load: null, reps: 3 }), riga({ load: null, reps: 3 })]),
    entry('lateral_bound', [riga({ load: null, reps: 4, side: 'dx' }), riga({ load: null, reps: 4, side: 'sx' })])]);
  const v = volumeSvolto([w], exMap, '2026-11-02');
  assert.equal(v.contattiPlio, 9 + 8);
  assert.equal(v.capacita.pliometria, 3 + 1);
  assert.equal(contattiPrevisti(pe('lateral_bound', { sets: 3, repsMax: 5 }), exMap.get('lateral_bound')), 30, '3 serie per lato × 5 × 2 lati');
  assert.equal(contattiPrevisti(pe('cmj', { sets: 3, repsMax: 3 }), exMap.get('cmj')), 9);
  assert.equal(contattiPrevisti(pe('back_squat'), exMap.get('back_squat')), 0);
});

test('un solo conteggio per muscolo: una serie vale 1 per chi lavora di più e metà per chi aiuta', () => {
  const w = seduta('2026-11-02', [entry('chest_supported_row', [riga(), riga(), riga()]), entry('db_bench_press', [riga(), riga()])]);
  const v = volumeSvolto([w], exMap, '2026-11-02');
  assert.deepEqual([v.muscoli.dorsali, v.muscoli.petto, v.muscoli.bicipiti, v.muscoli.tricipiti], [3, 2, 1.5, 1]);
  assert.deepEqual(v.muscoli, muscoliSvolti([w], exMap, '2026-11-02', '2026-11-08').muscoli, 'lo stesso numero della mappa dei muscoli');
  assert.equal(v.serie, 5, 'le serie totali non contano due volte quelle indirette');
});

test('volume per capacità e per movimento', () => {
  const w = seduta('2026-11-02', [entry('back_squat', [riga(), riga()]), entry('nordic_curl', [riga({ load: null, reps: 5 })]), entry('pallof_press', [riga({ side: 'dx' }), riga({ side: 'sx' })])]);
  const v = volumeSvolto([w], exMap, '2026-11-02');
  assert.deepEqual([v.capacita.forza, v.capacita.prevenzione, v.capacita.core], [2, 1, 1]);
  assert.equal(v.pattern.squat, 2);
});

test('volume previsto: da una versione della scheda, con i giorni di ogni seduta', () => {
  const versione = { sessions: [
    { id: 'a', name: 'A', weekdays: [2, 5], exercises: [pe('back_squat', { sets: 4 }), pe('bulgarian_split_squat', { sets: 3 }), pe('cmj', { sets: 3, repsMax: 3 })] },
    { id: 'b', name: 'B', weekdays: [], exercises: [pe('pull_up', { sets: 3 })] },
  ] };
  const v = volumePrevisto(versione, exMap);
  assert.equal(v.muscoli.quadricipiti, (4 + 3) * 2, 'la seduta A cade in 2 giorni: 2 volte; i salti non sono volume');
  assert.equal(v.muscoli.dorsali, 3, 'senza giorni conta una volta');
  assert.deepEqual(v.muscoli, volumeFrazionario(versione, exMap).muscoli, 'lo stesso numero della mappa dei muscoli');
  assert.equal(v.contattiPlio, 9 * 2);
  assert.equal(v.perSeduta.length, 2);
  assert.equal(v.sedute, 3);
});

test('volume previsto in una settimana: dalle sedute previste del calendario', () => {
  const versione = { id: 'v1', sessions: [{ id: 'a', name: 'A', weekdays: [2], exercises: [pe('back_squat', { sets: 4 })] }, { id: 'b', name: 'B', weekdays: [4], exercises: [pe('pull_up', { sets: 3 })] }] };
  const programs = [{ id: 'p1', name: 'P', planPeriods: [{ start: '2026-01-01', end: null }], versions: [{ ...versione, number: 1, createdAt: '2026-01-01T00:00:00Z' }] }];
  const v = volumePrevistoSettimana(programs, exMap, '2026-11-02'); // lunedì
  assert.equal(v.muscoli.quadricipiti, 4);
  assert.equal(v.muscoli.dorsali, 3);
  assert.equal(v.sedute, 2);
});

test('previste e svolte a confronto', () => {
  const prev = { muscoli: { glutei: 10, dorsali: 6 } };
  const sv = { muscoli: { glutei: 7, bicipiti: 4 } };
  const r = previsteVsSvolte(prev, sv);
  assert.deepEqual(r.find((x) => x.muscolo === 'glutei'), { muscolo: 'glutei', previste: 10, svolte: 7, diff: -3 });
  assert.equal(r.find((x) => x.muscolo === 'dorsali').svolte, 0);
});

test('volume per settimana: le ultime n settimane, dalla più vecchia', () => {
  const ws = [seduta('2026-10-20', [entry('back_squat', [riga(), riga()])]), seduta('2026-11-03', [entry('back_squat', [riga(), riga(), riga()])])];
  const s = volumeSettimane(ws, exMap, '2026-11-05', 4);
  assert.equal(s.length, 4);
  assert.deepEqual(s.map((x) => x.serie), [0, 2, 0, 3]);
});

test('controlli: troppi esercizi simili, salti dopo la forza, contatti, serie fuori fascia, capacità mancanti', () => {
  const versione = { sessions: [{ id: 'a', name: 'Lower', exercises: [
    pe('back_squat', { sets: 7 }), pe('front_squat', { sets: 3 }), pe('goblet_squat', { sets: 3 }), pe('back_squat', { sets: 3 }),
    pe('box_jump', { sets: 10, repsMax: 9 }),
  ] }] };
  const c = controlliVolume({ version: versione, exMap });
  const ids = c.map((x) => x.id.split(':')[0]);
  assert.ok(ids.includes('simili'), 'quattro squat');
  assert.ok(ids.includes('plio'), '90 contatti superano 80');
  assert.ok(ids.includes('ordine'), 'il box jump dopo la forza principale');
  assert.ok(ids.includes('molte'), '7 serie di un principale');
  assert.ok(ids.includes('copertura'), 'mancano unilaterale, core, prevenzione');
  for (const x of c) assert.ok(x.perche && x.perche.length > 20, `${x.id}: serve il perché`);
});

test('controlli: una scheda ben fatta non produce segnalazioni di eccesso', () => {
  const versione = { sessions: [
    { id: 'a', name: 'Lower', exercises: [pe('cmj', { sets: 3, repsMax: 3 }), pe('back_squat'), pe('bulgarian_split_squat'), pe('nordic_curl'), pe('pallof_press')] },
  ] };
  const c = controlliVolume({ version: versione, exMap });
  assert.deepEqual(c.filter((x) => x.livello === 'attenzione'), []);
  assert.ok(!c.some((x) => ['ordine', 'molte', 'poche', 'simili', 'plio'].includes(x.id.split(':')[0])));
});

test('controlli: il salto di volume si segnala solo con abbastanza settimane di dati reali', () => {
  const versione = { sessions: [{ id: 'a', name: 'A', exercises: [pe('back_squat')] }] };
  const sett = (week, n) => ({ week, serie: n, muscoli: { glutei: n } });
  const poche = controlliVolume({ version: versione, exMap, settimane: [sett('2026-10-12', 6), sett('2026-10-19', 6)] });
  assert.ok(!poche.some((x) => x.id.startsWith('salto')), 'con 2 settimane non si dice nulla');
  const molte = controlliVolume({ version: versione, exMap, settimane: [sett('2026-10-12', 6), sett('2026-10-19', 6), sett('2026-10-26', 6), sett('2026-11-02', 14)] });
  assert.ok(molte.some((x) => x.id.startsWith('salto:glutei')));
  const stabile = controlliVolume({ version: versione, exMap, settimane: [sett('2026-10-12', 6), sett('2026-10-19', 6), sett('2026-10-26', 6), sett('2026-11-02', 8)] });
  assert.ok(!stabile.some((x) => x.id.startsWith('salto')));
});

test('il volume non modifica i dati', () => {
  const w = seduta('2026-11-02', [entry('back_squat', [riga({ warmup: true }), riga(), riga()])]);
  const copia = JSON.stringify(w);
  volumeSvolto([w], exMap, '2026-11-02');
  volumeSettimane([w], exMap, '2026-11-05');
  assert.equal(JSON.stringify(w), copia);
});
