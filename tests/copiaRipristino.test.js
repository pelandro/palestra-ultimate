import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaCopie, copiaValida, GIORNI_COPIA } from '../public/js/data/copiaRipristino.js';

test('la copia prima del ripristino si salva, si rilegge e si toglie', async () => {
  const c = creaCopie(null);
  assert.equal(await c.leggi(), null);
  await c.salva({ at: '2026-12-01T10:00:00Z', backup: { formato: 4 } });
  assert.equal((await c.leggi()).backup.formato, 4);
  await c.togli();
  assert.equal(await c.leggi(), null);
});

test('la copia vale per qualche giorno, poi si butta', () => {
  const c = { at: '2026-12-01T10:00:00Z', backup: {} };
  assert.equal(copiaValida(c, '2026-12-01'), true);
  assert.equal(copiaValida(c, `2026-12-0${1 + GIORNI_COPIA}`), true);
  assert.equal(copiaValida(c, '2026-12-20'), false);
  assert.equal(copiaValida(null, '2026-12-01'), false);
  assert.equal(copiaValida({ at: '2026-12-01' }, '2026-12-01'), false);
});
