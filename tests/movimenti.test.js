// Catalogo per movimento (0.50): ogni movimento del catalogo sta in un solo gruppo dell'indice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVIMENTI, indiceMovimenti, nelMovimento } from '../public/js/core/elenco.js';
import { PATTERN, CATALOGO } from '../public/js/core/catalog.js';

test('ogni pattern del catalogo sta in un solo gruppo', () => {
  for (const k of Object.keys(PATTERN)) assert.equal(MOVIMENTI.filter((m) => m.pattern.includes(k)).length, 1, `${k} deve stare in un gruppo`);
});

test('l\'indice conta tutti gli esercizi, una volta sola', () => {
  const indice = indiceMovimenti(CATALOGO);
  assert.equal(indice.reduce((t, m) => t + m.n, 0), CATALOGO.length);
  for (const m of indice) assert.ok(m.esempi.length > 0 && m.esempi.length <= 3);
  const squat = CATALOGO.find((e) => e.id === 'back_squat');
  assert.ok(nelMovimento(squat, 'squat'));
  assert.ok(!nelMovimento(squat, 'spinta'));
});
