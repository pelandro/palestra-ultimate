// Diario del recupero: validazione, un record al giorno, medie senza punteggi complessivi, backup e compatibilità.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { newRecovery, validateRecovery, normalizeRecovery, recoverySummary, weeklyRecovery, hasRecoveryData, CAMPI_RECUPERO, recoveryId } from '../public/js/core/recupero.js';
import { buildBackup, validateBackup, migrateBackup, FORMATO, STORES } from '../public/js/core/backup.js';

const T = '2026-11-23T08:00:00.000Z';

test('recupero: scala 1–5, almeno un dato, nota limitata', () => {
  assert.deepEqual(validateRecovery(newRecovery({ date: '2026-11-23', sonno: 4 }, T)), []);
  assert.ok(validateRecovery(newRecovery({ date: '2026-11-23' }, T)).some((e) => e.includes('almeno')));
  assert.deepEqual(validateRecovery(newRecovery({ date: '2026-11-23', note: 'ok' }, T)), [], 'basta anche una nota');
  for (const v of [0, 6, 2.5, -1]) assert.ok(validateRecovery(normalizeRecovery({ date: '2026-11-23', sonno: v, note: '' })).some((e) => e.includes('da 1 a 5')), `valore ${v}`);
  assert.ok(validateRecovery(newRecovery({ date: '23/11/2026', sonno: 3 }, T)).some((e) => e.includes('data')));
  assert.ok(validateRecovery(newRecovery({ date: '2026-11-23', note: 'x'.repeat(501) }, T)).some((e) => e.includes('500')));
  assert.equal(newRecovery({ date: '2026-11-23', sonno: '3' }, T).sonno, 3, 'i numeri scritti come testo diventano numeri');
  assert.equal(newRecovery({ date: '2026-11-23', sonno: '' }, T).sonno, null);
});

test('recupero: un solo record per giorno, aggiornabile, eliminazione recuperabile', async () => {
  const r = createRepo(memoryBackend(), { now: () => T });
  const a = await r.saveRecovery({ date: '2026-11-23', sonno: 3, stanchezza: 4 });
  assert.equal(a.id, recoveryId('2026-11-23'));
  const b = await r.saveRecovery({ date: '2026-11-23', sonno: 4 }); // aggiorna solo il sonno
  assert.equal(b.sonno, 4);
  assert.equal(b.stanchezza, 4, 'gli altri campi restano');
  assert.equal(b.createdAt, a.createdAt);
  assert.equal((await r.listRecovery()).length, 1);
  await assert.rejects(() => r.saveRecovery({ date: '2026-11-24', sonno: 9 }), /da 1 a 5/);
  assert.equal((await r.listRecovery()).length, 1, 'il dato non valido non viene salvato');
  await r.deleteRecovery('2026-11-23');
  assert.equal((await r.listRecovery()).length, 0);
  assert.equal((await r.listRecovery({ withDeleted: true })).length, 1, 'resta nell\'archivio');
  await r.restoreRecovery('2026-11-23');
  assert.equal((await r.getRecovery('2026-11-23')).sonno, 4);
});

test('recupero: medie solo sui giorni compilati, nessun punteggio complessivo', () => {
  const rs = [newRecovery({ date: '2026-11-23', sonno: 4, stanchezza: 2 }, T), newRecovery({ date: '2026-11-24', sonno: 2 }, T), newRecovery({ date: '2026-11-30', sonno: 5, recupero: 4 }, T)];
  const s = recoverySummary(rs, '2026-11-23', '2026-11-30');
  assert.deepEqual([s.giorni, s.sonno.media, s.sonno.giorni, s.stanchezza.media, s.stanchezza.giorni, s.indolenzimento.media], [3, 3.7, 3, 2, 1, null]);
  assert.equal('punteggio' in s || 'totale' in s || 'indice' in s, false);
  const w = weeklyRecovery(rs, '2026-11-23', '2026-11-30');
  assert.deepEqual(w.map((r) => [r.week, r.giorni, r.sonno]), [['2026-11-23', 2, 3], ['2026-11-30', 1, 5]]);
  assert.equal(hasRecoveryData(newRecovery({ date: '2026-11-23' }, T)), false);
  assert.equal(CAMPI_RECUPERO.length, 4);
});

test('recupero: entra nel backup (formato 4) e i backup precedenti si importano ancora', async () => {
  assert.ok(STORES.includes('recovery'));
  assert.ok(FORMATO >= 4);
  const b = memoryBackend();
  const r = createRepo(b, { now: () => T });
  await r.saveRecovery({ date: '2026-11-23', sonno: 3 });
  const backup = await r.exportBackup();
  assert.equal(backup.data.recovery.length, 1);
  assert.equal(validateBackup(migrateBackup(JSON.parse(JSON.stringify(backup)))).ok, true);
  // un backup del formato 3 non ha il diario: si importa con un diario vuoto
  const vecchio = JSON.parse(JSON.stringify(buildBackup(await memoryBackend().dump(), T)));
  vecchio.formato = 3;
  delete vecchio.data.recovery;
  const m = migrateBackup(vecchio);
  assert.equal(m.formato, FORMATO);
  assert.deepEqual(m.data.recovery, []);
  assert.equal(validateBackup(m).ok, true);
  const r2 = createRepo(memoryBackend(), { now: () => T });
  assert.equal((await r2.importBackup(vecchio)).ok, true);
  assert.deepEqual(await r2.listRecovery(), []);
});
