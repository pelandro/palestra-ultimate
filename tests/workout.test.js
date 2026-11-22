import test from 'node:test';
import assert from 'node:assert/strict';
import { newSet, updateSet, addSet, removeSet, newEntry, replaceEntry, emptyWorkout, finishWorkout, suggestStatus } from '../public/js/core/workout.js';

const T0 = '2026-03-02T10:00:00.000Z';
const T1 = '2026-03-02T10:05:00.000Z';
const ex = { id: 'back_squat', name: 'Back squat', measure: 'kg_reps', laterality: 'bilaterale' };

test('correggere una serie già fatta lascia una revisione', () => {
  let e = newEntry(ex, { sets: 3 }, T0);
  e = addSet(e, { load: 80, reps: 5, done: true }, T0);
  const id = e.sets[0].id;
  e = updateSet(e, id, { load: 85 }, T1);
  assert.equal(e.sets[0].load, 85);
  assert.equal(e.sets[0].revisions.length, 1);
  assert.equal(e.sets[0].revisions[0].load, 80);
  assert.equal(e.sets[0].revisions[0].at, T1);
});

test('modificare una serie non ancora fatta non crea revisioni', () => {
  let e = addSet(newEntry(ex, null, T0), { load: 80, reps: 5 }, T0);
  e = updateSet(e, e.sets[0].id, { load: 82.5 }, T1);
  assert.equal(e.sets[0].revisions.length, 0);
});

test('segnare una serie come fatta registra l\'ora, annullarla la toglie', () => {
  let e = addSet(newEntry(ex, null, T0), { load: 80, reps: 5 }, T0);
  e = updateSet(e, e.sets[0].id, { done: true }, T1);
  assert.equal(e.sets[0].doneAt, T1);
  e = updateSet(e, e.sets[0].id, { done: false }, T1);
  assert.equal(e.sets[0].doneAt, null);
});

test('togliere una serie non la cancella: resta con deletedAt', () => {
  let e = addSet(newEntry(ex, null, T0), { load: 80, reps: 5, done: true }, T0);
  e = removeSet(e, e.sets[0].id, T1);
  assert.equal(e.sets.length, 1);
  assert.equal(e.sets[0].deletedAt, T1);
});

test('la prescrizione viene copiata nella seduta (snapshot)', () => {
  const plan = { sets: 3, repsMin: 3, repsMax: 5 };
  const e = newEntry(ex, plan, T0);
  plan.sets = 10;
  assert.equal(e.plan.sets, 3);
});

test('sostituire un esercizio senza serie fatte segna l\'originale come sostituito', () => {
  const e = newEntry(ex, { sets: 3 }, T0);
  const { keep, fresh } = replaceEntry(e, { id: 'goblet_squat', name: 'Goblet squat', measure: 'kg_reps' }, T1);
  assert.equal(keep.skipped, true);
  assert.equal(keep.skipReason, 'sostituito');
  assert.equal(fresh.exerciseId, 'goblet_squat');
  assert.equal(fresh.replacedFrom, 'back_squat');
  assert.equal(fresh.plan.sets, 3);
});

test('sostituire dopo serie fatte conserva l\'originale com\'è', () => {
  let e = addSet(newEntry(ex, { sets: 3 }, T0), { load: 80, reps: 5, done: true }, T0);
  const { keep } = replaceEntry(e, { id: 'goblet_squat', name: 'G', measure: 'kg_reps' }, T1);
  assert.equal(keep.skipped, false);
});

test('stato suggerito alla chiusura', () => {
  const w = emptyWorkout({ date: '2026-03-02' }, T0);
  let e = newEntry(ex, { sets: 2 }, T0);
  w.entries = [e];
  assert.equal(suggestStatus(w), 'saltata');
  e = addSet(e, { load: 80, reps: 5, done: true }, T0);
  w.entries = [e];
  assert.equal(suggestStatus(w), 'parziale');
  e = addSet(e, { load: 80, reps: 5, done: true }, T0);
  w.entries = [e];
  assert.equal(suggestStatus(w), 'completata');
});

test('chiusura: stato, ora di fine e durata', () => {
  const w = emptyWorkout({ date: '2026-03-02' }, T0);
  const f = finishWorkout(w, 'completata', '2026-03-02T11:00:00.000Z');
  assert.equal(f.status, 'completata');
  assert.equal(f.durationMin, 60);
  assert.equal(f.endedAt, '2026-03-02T11:00:00.000Z');
});

test('newSet ha ID, timestamp e nessun valore inventato', () => {
  const s = newSet({}, T0);
  assert.match(s.id, /^set_/);
  assert.equal(s.createdAt, T0);
  assert.equal(s.load, null);
  assert.equal(s.done, false);
});
