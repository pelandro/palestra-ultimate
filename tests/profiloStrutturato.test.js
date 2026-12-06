// Profilo: campi strutturati facoltativi (priorità, giorni di campo e partita, esercizi da evitare), compatibili con i profili vecchi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyProfile, validaProfilo, isProfileEmpty, PRIORITA, PRIORITA_MAX, diffProfile } from '../public/js/core/profile.js';
import { createRepo } from '../public/js/data/repo.js';
import { memoryBackend } from '../public/js/data/backends.js';

test('profilo: i campi nuovi partono vuoti e un profilo vuoto resta vuoto', () => {
  const p = emptyProfile();
  for (const k of ['priorita', 'giorniCampo', 'giorniPartita', 'eserciziEvitati']) assert.deepEqual(p[k], [], k);
  assert.ok(isProfileEmpty(p));
  assert.ok(!isProfileEmpty({ ...p, giorniCampo: [2] }));
});

test('profilo: validazione delle priorità, dei giorni e degli esercizi da evitare', () => {
  const ok = validaProfilo({ priorita: ['forza', 'frenata', 'forza'], giorniCampo: [4, 2], giorniPartita: [7], eserciziEvitati: ['back_squat'] });
  assert.ok(ok.ok);
  assert.deepEqual(ok.fields.priorita, ['forza', 'frenata']);
  assert.deepEqual(ok.fields.giorniCampo, [2, 4]);
  assert.ok(validaProfilo({ priorita: ['volare'] }).errors.priorita);
  assert.ok(validaProfilo({ priorita: Object.keys(PRIORITA).slice(0, PRIORITA_MAX + 1) }).errors.priorita);
  assert.ok(validaProfilo({ giorniCampo: [0] }).errors.giorniCampo);
  assert.ok(validaProfilo({ giorniCampo: 'martedì' }).errors.giorniCampo);
  assert.ok(validaProfilo({ eserciziEvitati: [5] }).errors.eserciziEvitati);
  assert.deepEqual(diffProfile(emptyProfile(), { ...emptyProfile(), priorita: ['forza'] }).map((c) => c.field), ['priorita']);
});

test('profilo: un profilo salvato prima della 0.19 si legge con i campi nuovi vuoti e si risalva', async () => {
  const backend = memoryBackend();
  await backend.put('kv', { id: 'profile', fields: { eta: 20, obiettivi: 'Saltare di più', attrezzatura: ['manubri'] }, updatedAt: '2026-01-01T00:00:00Z' });
  const repo = createRepo(backend);
  const p = await repo.getProfile();
  assert.equal(p.eta, 20);
  assert.deepEqual(p.priorita, []);
  assert.deepEqual(p.giorniCampo, []);
  const r = await repo.saveProfile({ priorita: ['potenza'], giorniCampo: [2, 4] });
  assert.deepEqual(r.changes.map((c) => c.field).sort(), ['giorniCampo', 'priorita']);
  assert.equal((await repo.getProfile()).obiettivi, 'Saltare di più');
});
