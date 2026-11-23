// Carichi riproposti: il peso scritto in una serie si ripropone alle serie dopo e all'allenamento successivo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { startFromProgram, startFree, entryFor } from '../public/js/data/sessione.js';
import { newEntry, addSet, updateSet, finishWorkout, emptyWorkout, propagateLoad } from '../public/js/core/workout.js';
import { lastWorkingLoad } from '../public/js/core/calc.js';

const at = (min) => new Date(Date.UTC(2026, 10, 2, 10, 0, 0) + min * 60000).toISOString();
const squat = { id: 'back_squat', name: 'Back squat', measure: 'kg_reps', laterality: 'bilaterale' };

test('stesso allenamento: dopo la serie 1 con 80 kg, le serie ancora vuote ripartono da 80', () => {
  let e = newEntry(squat, { sets: 4 }, at(0));
  for (let i = 0; i < 4; i++) e = addSet(e, { reps: 5 }, at(0));
  e = addSet(e, { reps: 5 }, at(0));
  e.sets[3].load = 70; // una serie con un carico già scelto non si tocca
  e = updateSet(e, e.sets[0].id, { load: 80, done: true }, at(1));
  e = propagateLoad(e, e.sets[0].id);
  assert.deepEqual(e.sets.map((s) => s.load), [80, 80, 80, 70, 80]);
  assert.equal(e.sets[0].done, true);
  // le serie già svolte prima non cambiano
  let f = newEntry(squat, null, at(0));
  f = addSet(f, { load: 60, reps: 5, done: true }, at(0));
  f = addSet(f, { reps: 5 }, at(0));
  f = updateSet(f, f.sets[1].id, { load: 62.5, done: true }, at(1));
  f = propagateLoad(f, f.sets[1].id);
  assert.deepEqual(f.sets.map((s) => s.load), [60, 62.5]);
});

test('stesso allenamento: il peso corporeo automatico non si propaga come carico', () => {
  let e = newEntry({ ...squat, id: 'pull_up', pesoCorporeo: true }, null, at(0));
  e = addSet(e, { reps: 8 }, at(0));
  e = addSet(e, { reps: 8 }, at(0));
  e = updateSet(e, e.sets[0].id, { load: 76, autoBodyweight: true, done: true }, at(1));
  assert.deepEqual(propagateLoad(e, e.sets[0].id).sets.map((s) => s.load), [76, null]);
});

test('carico di riferimento: l\'ultimo peso scritto per l\'esercizio, anche se la seduta non è stata chiusa bene', () => {
  const sed = (id, date, status, sets, extra = {}) => ({ id, date, startedAt: at(0), status, entries: [{ exerciseId: 'back_squat', skipped: false, sets }], ...extra });
  const s = (load, done = true, extra = {}) => ({ id: `s${Math.random()}`, load, reps: 5, done, deletedAt: null, ...extra });
  const ws = [
    sed('a', '2026-10-01', 'completata', [s(70), s(72.5)]),
    sed('b', '2026-10-08', 'parziale', [s(80), s(82.5), s(null, false)]),
  ];
  assert.equal(lastWorkingLoad(ws, 'back_squat'), 82.5, 'l\'ultimo peso dell\'ultima seduta svolta');
  assert.equal(lastWorkingLoad(ws, 'back_squat', 'b'), 72.5, 'escludendo una seduta');
  assert.equal(lastWorkingLoad(ws, 'goblet_squat'), null);
  // peso scritto ma serie non segnata «fatta» in una seduta svolta: se non c'è di meglio, conta l'ultimo peso scritto
  const soloScritto = [sed('c', '2026-10-15', 'parziale', [s(85, false), s(null, false)])];
  assert.equal(lastWorkingLoad([ws[0], ...soloScritto], 'back_squat'), 72.5, 'una serie svolta ha la precedenza');
  assert.equal(lastWorkingLoad(soloScritto, 'back_squat'), 85);
  // una seduta ancora aperta non conta
  assert.equal(lastWorkingLoad([...ws, sed('g', '2026-10-16', 'in_corso', [s(99)])], 'back_squat'), 82.5);
  // seduta annullata o saltata: mai
  const annullata = [sed('d', '2026-10-20', 'annullata', [s(120)]), sed('e', '2026-10-21', 'saltata', [s(130, false)])];
  assert.equal(lastWorkingLoad([...ws, ...annullata], 'back_squat'), 82.5);
  // il peso corporeo automatico non è un carico
  const auto = [sed('f', '2026-10-22', 'completata', [s(76, true, { autoBodyweight: true })])];
  assert.equal(lastWorkingLoad(auto, 'back_squat'), null);
});

async function scheda() {
  const r = createRepo(memoryBackend());
  const { program, version } = await r.createProgram({ name: 'P', sessions: [{ id: 's1', name: 'A', order: 0, weekdays: [], exercises: [{ id: 'pe1', exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 5 }] }] });
  return { r, program, version };
}

test('allenamento successivo: stesso peso per l\'esercizio, da scheda, da seduta libera e da «aggiungi esercizio»', async () => {
  const { r, program, version } = await scheda();
  let w = await startFromProgram(r, program.id, version.id, 's1', { date: '2026-11-01', now: at(0) });
  assert.deepEqual(w.entries[0].sets.map((s) => s.load), [null, null, null], 'la prima volta nessun peso inventato');
  let e = updateSet(w.entries[0], w.entries[0].sets[0].id, { load: 80, reps: 5, done: true }, at(5));
  e = propagateLoad(e, e.sets[0].id);
  await r.saveWorkout(finishWorkout({ ...w, entries: [e] }, 'parziale', at(30)));
  const w2 = await startFromProgram(r, program.id, version.id, 's1', { date: '2026-11-03', now: at(100) });
  assert.deepEqual(w2.entries[0].sets.map((s) => s.load), [80, 80, 80]);
  await r.saveWorkout(finishWorkout(w2, 'saltata', at(101)));
  const ex = (await r.listExercises()).find((x) => x.id === 'back_squat');
  assert.deepEqual((await entryFor(r, ex, null, at(200))).sets.map((s) => s.load), [80, 80, 80]);
  await startFree(r, { date: '2026-11-05', now: at(300) });
});

test('allenamento successivo: pesi scritti ma serie non segnate «fatte», e sedute non svolte', async () => {
  const { r, program, version } = await scheda();
  const w = await startFromProgram(r, program.id, version.id, 's1', { date: '2026-11-01', now: at(0) });
  const e = updateSet(w.entries[0], w.entries[0].sets[0].id, { load: 90 }, at(5)); // scritto, mai segnato «fatto»
  await r.saveWorkout(finishWorkout({ ...w, entries: [e] }, 'saltata', at(20))); // chiusa come non svolta
  // una seduta non svolta non è lavoro fatto: il peso scritto non conta
  assert.deepEqual((await startFromProgram(r, program.id, version.id, 's1', { date: '2026-11-03', now: at(100) })).entries[0].sets.map((s) => s.load), [null, null, null]);
  const { r: r2, program: p2, version: v2 } = await scheda();
  const w2 = await startFromProgram(r2, p2.id, v2.id, 's1', { date: '2026-11-01', now: at(0) });
  const e2 = updateSet(w2.entries[0], w2.entries[0].sets[0].id, { load: 90 }, at(5));
  await r2.saveWorkout(finishWorkout({ ...w2, entries: [e2] }, 'parziale', at(20))); // peso scritto ma serie mai segnata «fatta»
  const ex = (await r2.listExercises()).find((x) => x.id === 'back_squat');
  assert.deepEqual((await entryFor(r2, ex, null, at(200))).sets.map((s) => s.load), [90, 90, 90]);
});

test('allenamento successivo: i pesi diversi per serie restano, quelli mancanti prendono l\'ultimo', async () => {
  const { r, program, version } = await scheda();
  const w = await startFromProgram(r, program.id, version.id, 's1', { date: '2026-11-01', now: at(0) });
  let e = w.entries[0];
  e = updateSet(e, e.sets[0].id, { load: 70, reps: 5, done: true }, at(1));
  e = updateSet(e, e.sets[1].id, { load: 75, reps: 5, done: true }, at(2));
  await r.saveWorkout(finishWorkout({ ...w, entries: [e] }, 'parziale', at(30)));
  const w2 = await startFromProgram(r, program.id, version.id, 's1', { date: '2026-11-03', now: at(100) });
  assert.deepEqual(w2.entries[0].sets.map((s) => s.load), [70, 75, 75]);
});

test('stesso allenamento: un peso solo proposto si adegua alla serie appena svolta, uno scritto da te no', () => {
  let e = newEntry(squat, null, at(0));
  e = addSet(e, { reps: 5, load: 80, autoLoad: true }, at(0)); // proposto dall'ultima volta
  e = addSet(e, { reps: 5, load: 80, autoLoad: true }, at(0));
  e = addSet(e, { reps: 5, load: 90, autoLoad: false }, at(0)); // scritto da te
  e = updateSet(e, e.sets[0].id, { load: 85, autoLoad: false, done: true }, at(1)); // oggi hai fatto 85
  e = propagateLoad(e, e.sets[0].id);
  assert.deepEqual(e.sets.map((s) => s.load), [85, 85, 90]);
});

test('allenamento successivo: i pesi proposti sono segnati come proposti', async () => {
  const { r, program, version } = await scheda();
  const w = await startFromProgram(r, program.id, version.id, 's1', { date: '2026-11-01', now: at(0) });
  assert.deepEqual(w.entries[0].sets.map((s) => s.autoLoad), [false, false, false], 'la prima volta non c\'è nulla di proposto');
  const e = updateSet(w.entries[0], w.entries[0].sets[0].id, { load: 80, reps: 5, done: true }, at(5));
  await r.saveWorkout(finishWorkout({ ...w, entries: [e] }, 'parziale', at(30)));
  const w2 = await startFromProgram(r, program.id, version.id, 's1', { date: '2026-11-03', now: at(100) });
  assert.deepEqual(w2.entries[0].sets.map((s) => s.autoLoad), [true, true, true]);
});
