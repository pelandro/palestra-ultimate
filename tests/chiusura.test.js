// Data di chiusura della scheda (0.52.0): scelta dall'utente (settimane o data), la scheda smette da sola di essere quella attuale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { dataChiusura, periodiEffettivi, chiusuraValida, statoBlocco } from '../public/js/core/blocco.js';
import { occurrences } from '../public/js/core/pianificazione.js';

const sedute = () => [{ id: 's1', name: 'A', order: 0, weekdays: [1], exercises: [{ id: 'pe1', exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 5 }] }];
const nuovo = async () => {
  const r = createRepo(memoryBackend());
  const { program, version } = await r.createProgram({ name: 'P', sessions: sedute() });
  await r.setCurrentProgram(program.id, '2026-10-05');
  return { r, id: program.id, version };
};
const T = { today: '2026-10-05' };

test('data di chiusura: ultimo giorno delle settimane o data scelta, nulla se non è chiesta', () => {
  const base = { isCurrent: true, planPeriods: [{ start: '2026-10-05', end: null }], blocco: { settimane: 4 } };
  assert.equal(dataChiusura(base), null, 'un blocco senza chiusura non chiude nulla (schede già esistenti)');
  assert.equal(dataChiusura({ ...base, chiusura: { tipo: 'blocco' } }), '2026-11-01');
  assert.equal(dataChiusura({ ...base, chiusura: { tipo: 'data', data: '2026-12-31' } }), '2026-12-31');
  assert.equal(statoBlocco({ program: base, today: '2026-11-01' }).finito, false);
  assert.equal(statoBlocco({ program: base, today: '2026-11-02' }).finito, true, 'il giorno dopo la chiusura il blocco è finito');
  assert.equal(chiusuraValida({ tipo: 'data', data: '2026-02-31' }), false);
  assert.equal(chiusuraValida({ tipo: 'altro' }), false);
});

test('dopo la chiusura il calendario non prevede sedute, anche se l\'app non è stata riaperta', async () => {
  const { r, id } = await nuovo();
  await r.impostaBlocco(id, { settimane: 4 }, { chiusura: { tipo: 'blocco' }, ...T });
  const prima = occurrences(await r.listProgramsFull(), '2026-10-05', '2026-11-30').map((o) => o.date);
  assert.deepEqual(prima, ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26']);
  assert.deepEqual(await r.chiudiSchedeScadute('2026-11-01'), [], 'l\'ultimo giorno la scheda è ancora attuale');
  const [chiusa] = await r.chiudiSchedeScadute('2026-11-20');
  assert.equal(chiusa.isCurrent, false); assert.equal(chiusa.conclusa, '2026-11-01'); assert.equal(chiusa.archived, false);
  assert.deepEqual(chiusa.planPeriods, [{ start: '2026-10-05', end: '2026-11-01' }]);
  assert.deepEqual(occurrences(await r.listProgramsFull(), '2026-10-05', '2026-11-30').map((o) => o.date), prima, 'il calendario non cambia con la scrittura');
  assert.deepEqual(await r.chiudiSchedeScadute('2026-11-20'), [], 'ripetuta non fa nulla');
});

test('chiudendo non si toccano sedute né versioni', async () => {
  const { r, id, version } = await nuovo();
  await r.impostaBlocco(id, null, { chiusura: { tipo: 'data', data: '2026-10-20' }, ...T });
  await r.backend.put('workouts', { id: 'w1', name: 'A', date: '2026-10-19', startedAt: '2026-10-19T10:00:00', status: 'in_corso', source: { programId: id, versionId: version.id, sessionId: 's1' }, entries: [] });
  const prima = JSON.stringify([await r.backend.getAll('workouts'), await r.backend.getAll('programVersions')]);
  await r.chiudiSchedeScadute('2026-10-21');
  assert.equal(JSON.stringify([await r.backend.getAll('workouts'), await r.backend.getAll('programVersions')]), prima);
});

test('riprendere una scheda conclusa: le settimane ripartono, una data passata si toglie', async () => {
  const { r, id } = await nuovo();
  await r.impostaBlocco(id, { settimane: 4, inizio: '2026-10-05' }, { chiusura: { tipo: 'blocco' }, ...T });
  await r.chiudiSchedeScadute('2026-11-10');
  await r.setCurrentProgram(id, '2026-11-10');
  let p = await r.getProgram(id);
  assert.equal(p.conclusa, undefined); assert.equal(p.isCurrent, true);
  assert.equal(dataChiusura(p), '2026-12-07');
  assert.deepEqual(p.planPeriods, [{ start: '2026-10-05', end: '2026-11-01' }, { start: '2026-11-10', end: null }], 'la pausa non diventa un periodo di sedute mancate');
  await r.impostaBlocco(id, null, { chiusura: { tipo: 'data', data: '2026-11-15' }, today: '2026-11-10' });
  await r.chiudiSchedeScadute('2026-11-16');
  await r.setCurrentProgram(id, '2026-11-16');
  p = await r.getProgram(id);
  assert.equal(dataChiusura(p), null); assert.deepEqual(await r.chiudiSchedeScadute('2027-01-01'), []);
});

test('non si chiude nel passato, una data non valida è rifiutata, togliere le settimane toglie la chiusura', async () => {
  const { r, id } = await nuovo();
  await assert.rejects(() => r.impostaBlocco(id, null, { chiusura: { tipo: 'data', data: '2026-10-04' }, ...T }));
  await assert.rejects(() => r.impostaBlocco(id, null, { chiusura: { tipo: 'data', data: 'domani' }, ...T }));
  await assert.rejects(() => r.impostaBlocco(id, { settimane: 4 }, { chiusura: { tipo: 'blocco' }, today: '2026-12-01' }));
  await r.impostaBlocco(id, { settimane: 4 }, { chiusura: { tipo: 'blocco' }, ...T });
  await r.impostaBlocco(id, { settimane: 6 });
  assert.equal(dataChiusura(await r.getProgram(id)), '2026-11-15', 'cambiando la durata la chiusura la segue');
  await r.impostaBlocco(id, null);
  const p = await r.getProgram(id);
  assert.equal(p.chiusura, undefined); assert.equal(p.blocco, undefined);
});

test('chiusura automatica per le prossime schede: solo se accesa, solo quando diventano attuali, senza coprire una scelta', async () => {
  const { r, id } = await nuovo();
  assert.equal((await r.getProgram(id)).chiusura, undefined, 'spenta di default');
  await r.saveSettings({ chiusuraAutomatica: 6 });
  await r.setCurrentProgram(id, '2026-10-06');
  assert.equal((await r.getProgram(id)).chiusura, undefined, 'la scheda già attuale non cambia');
  const b = (await r.createProgram({ name: 'B', sessions: sedute() })).program;
  await r.setCurrentProgram(b.id, '2026-11-02');
  assert.equal(dataChiusura(await r.getProgram(b.id)), '2026-12-13');
  const c = (await r.createProgram({ name: 'C', sessions: sedute() })).program;
  await r.impostaBlocco(c.id, { settimane: 8 });
  await r.setCurrentProgram(c.id, '2026-11-09');
  const p = await r.getProgram(c.id);
  assert.deepEqual([p.blocco.settimane, p.chiusura], [8, undefined]);
});

test('una scheda non attuale non viene accorciata dalla sua chiusura', () => {
  const p = { isCurrent: false, planPeriods: [{ start: '2026-09-01', end: '2026-12-31' }], chiusura: { tipo: 'data', data: '2026-10-01' } };
  assert.deepEqual(periodiEffettivi(p), p.planPeriods);
});
