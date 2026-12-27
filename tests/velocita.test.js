// Velocità del bilanciere: che cosa si misura, record nel diario, riassunto, confronto a parità di carico.
import test from 'node:test';
import assert from 'node:assert/strict';
import { grandezza, misurabile, misuraVelocita, unisciVelocita, riassuntoVelocita, perCarico, confrontoVelocita } from '../public/js/core/velocita.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { p } from '../public/js/core/parametri.js';

const ORA = Date.parse('2026-12-10T17:00:00Z');
const GIORNO = 86400000;
const grezza = (medie, altro = {}) => ({
  ripresa: ORA, misurata: ORA + 1000, seduta: 'w1', kg: 80, disco: 0.45, fps: 239.8, qualita: 'buona', margine: 0.01,
  ripetizioni: medie.map((media) => ({ media, picco: media * 1.5, corsa: 0.5, salita: 0.5 / media, discesa: 1.2, sosta: null, lato: 0.03, certa: true })), ...altro,
});
const m = (medie, altro) => misuraVelocita(grezza(medie, altro), 'back_squat');

test('si misurano i lavori con un disco che sale e scende, non tenute, landmine e manubri', () => {
  const si = (id) => misurabile(CATALOGO_MAP.get(id));
  for (const id of ['back_squat', 'deadlift', 'barbell_bench_press', 'hang_power_clean', 'trap_bar_deadlift', 'trap_bar_jump']) assert.ok(si(id), id);
  for (const id of ['iso_pin_squat', 'landmine_press', 'tbar_row', 'farmer_carry', 'pull_up', 'goblet_squat']) assert.ok(!si(id), id);
  assert.equal(misurabile(null), false);
});

test('dal telefono entrano solo valori possibili', () => {
  const x = m([0.6123456, 0.5]);
  assert.equal(x.id, `vel-${ORA}`);
  assert.equal(x.date, '2026-12-10');
  assert.equal(x.ripetizioni[0].media, 0.612);
  assert.equal(x.workoutId, 'w1');
  assert.equal(misuraVelocita(null, 'back_squat'), null);
  assert.equal(misuraVelocita(grezza([0.5], { qualita: 'ottima' }), 'back_squat'), null);
  assert.equal(misuraVelocita(grezza([0.5], { ripresa: 5 }), 'back_squat'), null);
  assert.equal(m([0.5], { kg: -3 }).kg, null);
  assert.equal(m([0.5, NaN, 99]).ripetizioni.length, 1);
});

test('la più veloce, l\'ultima e il calo; un\'ultima ripetizione coperta non dà un calo', () => {
  const r = riassuntoVelocita(m([0.5, 0.6, 0.45]));
  assert.equal(r.migliore, 0.6);
  assert.equal(r.ultima, 0.45);
  assert.ok(Math.abs(r.calo - 0.25) < 1e-9);
  assert.equal(riassuntoVelocita(m([0.5])).calo, null);
  const coperta = grezza([0.6, 0.5, 0.4]);
  coperta.ripetizioni[2].certa = false;
  assert.deepEqual([riassuntoVelocita(misuraVelocita(coperta, 'x')).ultima, riassuntoVelocita(misuraVelocita(coperta, 'x')).calo], [null, null]);
  assert.equal(riassuntoVelocita(m([])), null);
});

test('confronto: stesso carico, altro giorno, e solo oltre la differenza che si può distinguere', () => {
  const g = (n, medie, altro = {}) => m(medie, { ripresa: ORA - n * GIORNO, ...altro });
  const oggi = m([0.6]);
  const verso = (...prima) => confrontoVelocita(oggi, [...prima, oggi])?.verso ?? null;
  assert.equal(verso(g(7, [0.6 - p('velocita.differenza') - 0.01])), 'su');
  assert.equal(verso(g(7, [0.6 + p('velocita.differenza') + 0.01])), 'giu');
  assert.equal(verso(g(7, [0.56])), 'pari', 'differenza normale tra due giorni');
  assert.equal(verso(g(7, [0.45], { margine: 0.2 })), 'pari', 'una ripresa poco precisa allarga il margine');
  assert.equal(verso(g(7, [0.4], { kg: 82.5 })), null, 'carico diverso');
  assert.equal(verso(g(7, [0.4], { qualita: 'scarsa' })), null, 'qualità scarsa');
  assert.equal(verso(m([0.4], { ripresa: ORA - 60000 })), null, 'stesso giorno');
  assert.equal(verso(g(21, [0.61]), g(14, [0.6]), g(7, [0.4])), 'pari', 'un giorno storto non sposta il solito');
  assert.equal(verso(g(90, [0.4]), g(21, [0.6]), g(14, [0.61]), g(7, [0.6])), 'pari', 'contano gli ultimi giorni, non i più lontani');
  assert.equal(confrontoVelocita(m([0.6], { kg: null }), [g(7, [0.4])]), null, 'senza carico non si confronta');
});

test('un carico mai misurato si confronta con la propria linea tra carico e velocità, senza andare oltre', () => {
  const g = (n, kg, v) => m([v], { ripresa: ORA - n * GIORNO, kg });
  const linea = [g(14, 60, 0.8), g(10, 100, 0.4), g(5, 70, 0.7)];
  const c = (v, kg, misure = linea) => confrontoVelocita(m([v], { kg }), misure);
  assert.equal(c(0.6, 80).via, 'retta');
  assert.ok(Math.abs(c(0.6, 80).attesa - 0.6) < 0.01);
  assert.equal(c(0.72, 80).verso, 'su');
  assert.equal(c(0.5, 80).verso, 'giu');
  assert.equal(c(0.3, 110), null, 'mai oltre i carichi misurati');
  assert.equal(c(0.6, 80, linea.slice(0, 2)), null, 'due misure non bastano');
  assert.equal(c(0.6, 80, [g(14, 78, 0.62), g(10, 82, 0.6), g(5, 79, 0.61)]), null, 'carichi troppo vicini');
  assert.equal(c(0.6, 80, [g(14, 60, 0.8), g(10, 100, 0.4), g(5, 70, 0.4)]), null, 'misure che non stanno sulla linea');
  assert.equal(c(0.6, 80, linea.map((x) => ({ ...x, date: '2026-01-01' }))), null, 'troppo vecchie');
});

test('la terza serie di oggi più lenta della prima è stanchezza, non un peso diventato più pesante', () => {
  const prima = [14, 7].map((n) => m([0.6], { ripresa: ORA - n * GIORNO }));
  const uno = m([0.6], { ripresa: ORA - 600000 });
  assert.deepEqual([confrontoVelocita(m([0.5]), [...prima, uno]).verso, confrontoVelocita(m([0.5]), [...prima, uno]).stanco], ['pari', true]);
  assert.equal(confrontoVelocita(m([0.5]), prima).verso, 'giu');
  assert.equal(confrontoVelocita(m([0.5]), [...prima, m([0.49], { ripresa: ORA - 600000 })]).altreOggi, 1);
});

test('nei lavori di potenza si legge la velocità massima', () => {
  assert.equal(grandezza(CATALOGO_MAP.get('hang_power_clean')), 'picco');
  assert.equal(grandezza(CATALOGO_MAP.get('back_squat')), 'media');
  assert.ok(Math.abs(riassuntoVelocita(m([1, 0.8]), 'picco').migliore - 1.5) < 1e-9);
});

test('per carico: un punto al giorno, il carico più misurato per primo', () => {
  const g = (n, medie, altro = {}) => m(medie, { ripresa: ORA - n * GIORNO, ...altro });
  const c = perCarico([g(9, [0.4], { kg: 100 }), g(7, [0.5]), g(7, [0.55], { ripresa: ORA - 7 * GIORNO + 60000 }), g(1, [0.6]), g(0, [0.2], { qualita: 'scarsa' })]);
  assert.deepEqual(c.map((x) => [x.kg, x.punti.map((y) => y.y)]), [[80, [0.55, 0.6]], [100, [0.4]]]);
});

test('diario: niente doppioni, la misura rifatta aggiorna, una eliminata non torna, e tutto passa dal backup', async () => {
  const repo = createRepo(memoryBackend());
  assert.equal(await repo.salvaVelocita('back_squat', [grezza([0.6]), grezza([0.5], { ripresa: ORA + 60000 }), { rotto: true }]), 2);
  assert.equal(await repo.salvaVelocita('back_squat', [grezza([0.7])]), 0, 'stessa misura: non si riscrive');
  assert.equal(await repo.salvaVelocita('back_squat', [grezza([0.7], { misurata: ORA + 9000 })]), 1);
  let l = await repo.listVelocita({ exerciseId: 'back_squat' });
  assert.deepEqual(l.map((x) => x.ripetizioni[0].media), [0.7, 0.5]);
  await repo.eliminaVelocita(l[0].id);
  await repo.salvaVelocita('back_squat', [grezza([0.7], { misurata: ORA + 9000 })]);
  assert.equal((await repo.listVelocita()).length, 1);
  await repo.eliminaVelocita(l[0].id, false);
  l = await repo.listVelocita();
  assert.equal(l.length, 2);
  assert.equal(await repo.eliminaVelocita('settings'), null, 'tocca solo le velocità');
  const altro = createRepo(memoryBackend());
  await altro.importBackup(await repo.exportBackup(), { mode: 'replace' });
  assert.deepEqual((await altro.listVelocita()).map((x) => x.id), l.map((x) => x.id));
  assert.equal(unisciVelocita(null, m([0.5]), 'x').createdAt, 'x');
});
