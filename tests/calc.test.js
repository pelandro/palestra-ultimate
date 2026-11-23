import test from 'node:test';
import assert from 'node:assert/strict';
import { e1rm, setVolume, exerciseHistory, personalRecords, weeklySummary, enoughForTrend, workoutSummary, lastPerformance } from '../public/js/core/calc.js';
import { weekStart, addDays, dateStr } from '../public/js/core/dates.js';

const set = (load, reps, extra = {}) => ({ id: 's' + Math.random(), load, reps, done: true, deletedAt: null, ...extra });
const wk = (id, date, status, entries) => ({ id, date, status, startedAt: date + 'T10:00:00Z', entries });
const ent = (exerciseId, sets, extra = {}) => ({ exerciseId, skipped: false, sets, ...extra });

test('e1RM: formula di Epley, solo per poche ripetizioni', () => {
  assert.equal(e1rm(100, 1), 100);
  assert.equal(e1rm(100, 5), 116.7);
  assert.equal(e1rm(100, 10), 133.3);
  assert.equal(e1rm(100, 11), null); // troppo incerto
  assert.equal(e1rm(0, 5), null);
  assert.equal(e1rm(80, 0), null);
});

test('volume: solo se ci sono carico e ripetizioni', () => {
  assert.equal(setVolume({ load: 80, reps: 5 }), 400);
  assert.equal(setVolume({ load: null, reps: 10 }), 0);
});

test('storico esercizio: ignora sedute saltate/in corso, serie non fatte e annullate', () => {
  const ws = [
    wk('a', '2026-03-02', 'completata', [ent('back_squat', [set(80, 5), set(85, 5), set(90, 3, { done: false })])]),
    wk('b', '2026-03-09', 'saltata', [ent('back_squat', [set(200, 5)])]),
    wk('c', '2026-03-16', 'in_corso', [ent('back_squat', [set(150, 5)])]),
    wk('d', '2026-03-23', 'parziale', [ent('back_squat', [set(90, 5), set(95, 5, { deletedAt: 'x' })])]),
    wk('e', '2026-03-30', 'completata', [ent('back_squat', [set(100, 5)], { skipped: true })]),
  ];
  const h = exerciseHistory(ws, 'back_squat');
  assert.deepEqual(h.map((p) => p.date), ['2026-03-02', '2026-03-23']);
  assert.equal(h[0].topLoad, 85);
  assert.equal(h[0].volume, 80 * 5 + 85 * 5);
  assert.equal(h[1].topLoad, 90);
});

test('record: carico misurato separato dalla stima', () => {
  const ws = [wk('a', '2026-03-02', 'completata', [ent('x', [set(100, 3), set(90, 8), set(60, 12)])])];
  const r = personalRecords(ws, 'x');
  assert.deepEqual(r.maxLoad, { load: 100, reps: 3, date: '2026-03-02', totale: false });
  assert.equal(r.byReps[8].load, 90);
  // la stima migliore (90×8 → 114) non coincide con il massimale misurato (100): sono due cose diverse
  assert.equal(r.bestE1rm.value, 114);
  assert.equal(r.bestE1rm.load, 90);
  assert.equal(r.bestE1rm.reps, 8);
  assert.equal(r.byReps[12].load, 60); // 12 ripetizioni: nessuna stima, ma il record misurato c'è
  assert.equal(r.maxLoad.load, 100);
});

test('ultima prestazione: esclude la seduta corrente', () => {
  const ws = [
    wk('a', '2026-03-02', 'completata', [ent('x', [set(50, 8)])]),
    wk('b', '2026-03-09', 'completata', [ent('x', [set(55, 8)])]),
  ];
  assert.equal(lastPerformance(ws, 'x').topLoad, 55);
  assert.equal(lastPerformance(ws, 'x', 'b').topLoad, 50);
  assert.equal(lastPerformance(ws, 'y'), null);
});

test('riepilogo settimanale: la seduta saltata non è mai conteggiata come svolta', () => {
  const ws = [
    wk('a', '2026-03-02', 'completata', [ent('x', [set(50, 10)])]),
    wk('b', '2026-03-04', 'saltata', [ent('x', [set(50, 10)])]),
    wk('c', '2026-03-10', 'parziale', [ent('x', [set(50, 10)])]),
  ];
  const w = weeklySummary(ws);
  assert.equal(w.length, 2);
  assert.deepEqual([w[0].completed, w[0].skipped, w[0].sets, w[0].volume], [1, 1, 1, 500]);
  assert.deepEqual([w[1].partial, w[1].sets], [1, 1]);
});

test('riepilogo seduta: serie previste e svolte', () => {
  const w = wk('a', '2026-03-02', 'parziale', [ent('x', [set(50, 10), set(50, 10, { done: false })], { plan: { sets: 3 } })]);
  assert.deepEqual(workoutSummary(w), { sets: 1, volume: 500, exercises: 1, planned: 3 });
});

test('andamento: servono almeno 3 misurazioni in date diverse', () => {
  assert.equal(enoughForTrend([{ date: 'a' }, { date: 'b' }]), false);
  assert.equal(enoughForTrend([{ date: 'a' }, { date: 'a' }, { date: 'a' }]), false);
  assert.equal(enoughForTrend([{ date: 'a' }, { date: 'b' }, { date: 'c' }]), true);
});

test('date: la settimana parte dal lunedì', () => {
  assert.equal(weekStart('2026-03-08'), '2026-03-02'); // domenica
  assert.equal(weekStart('2026-03-02'), '2026-03-02'); // lunedì
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.match(dateStr(), /^\d{4}-\d{2}-\d{2}$/);
});
