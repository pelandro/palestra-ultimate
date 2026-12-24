import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duplicaSeduta, nomeCopia, emptySession } from '../public/js/core/programs.js';

test('una seduta duplicata ha ID nuovi, stessi esercizi e nessun giorno', () => {
  const s = { ...emptySession(0, 'Seduta A'), weekdays: [1, 4], exercises: [{ id: 'pe1', exerciseId: 'back_squat', sets: 3 }, { id: 'pe2', exerciseId: 'goblet_squat', sets: 3, abbinato: true }] };
  const c = duplicaSeduta(s, 'Seduta A (copia)');
  assert.notEqual(c.id, s.id);
  assert.deepEqual(c.weekdays, []);
  assert.deepEqual(c.exercises.map((x) => x.exerciseId), ['back_squat', 'goblet_squat']);
  assert.equal(c.exercises[1].abbinato, true);
  assert.ok(c.exercises.every((x) => !['pe1', 'pe2'].includes(x.id)));
  c.exercises[0].sets = 9;
  assert.equal(s.exercises[0].sets, 3, 'l’originale non si tocca');
  assert.deepEqual(duplicaSeduta(s, 'x', { giorni: true }).weekdays, [1, 4]);
});

test('il nome della copia non si ripete mai', () => {
  assert.equal(nomeCopia('Forza'), 'Forza (copia)');
  assert.equal(nomeCopia('Forza', ['Forza (copia)']), 'Forza (copia 2)');
  assert.equal(nomeCopia('Forza (copia)', ['Forza (copia)', 'Forza (copia 2)']), 'Forza (copia 3)');
});
