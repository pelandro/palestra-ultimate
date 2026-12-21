// 0.42.0: «Quando fermarsi» specifico per ogni esercizio, muscoli allenati in Progressi, nome della scheda attuale non ripetuto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../public/js/core/catalog.js';
import { QUANDO_FERMARSI } from '../public/js/core/quandoFermarsi.js';
import { muscoliSvolti } from '../public/js/core/muscoli.js';
import { occurrences } from '../public/js/core/pianificazione.js';

const GENERICO = 'Se la tecnica si rovina o compare dolore, interrompi la serie.';

test('ogni esercizio ha un «Quando fermarsi» proprio, mai la frase generica', () => {
  const generici = CATALOGO.filter((e) => e.stop === GENERICO).map((e) => e.id);
  assert.deepEqual(generici, []);
  for (const e of CATALOGO) assert.ok(e.stop && e.stop.length > 20, `${e.id}: manca «Quando fermarsi»`);
});

test('le voci di «Quando fermarsi» riguardano solo esercizi del catalogo', () => {
  const ids = new Set(CATALOGO.map((e) => e.id));
  for (const id of Object.keys(QUANDO_FERMARSI)) assert.ok(ids.has(id), `ID inesistente: ${id}`);
});

const exMap = new Map(CATALOGO.map((e) => [e.id, e]));
const serie = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, done: true, reps: 5, load: 60, ...extra }));
const seduta = (date, entries, status = 'completata') => ({ id: `w-${date}`, date, status, entries });

test('muscoli svolti: contano solo le serie di lavoro fatte nelle sedute svolte', () => {
  const ws = [
    seduta('2026-12-01', [{ exerciseId: 'back_squat', sets: [...serie(3), { id: 'r', done: true, warmup: true, reps: 8, load: 20 }, { id: 'x', done: false, reps: 5 }] }]),
    seduta('2026-12-02', [{ exerciseId: 'back_squat', sets: serie(4) }], 'saltata'),
    seduta('2026-12-03', [{ exerciseId: 'back_squat', sets: serie(4) }], 'in_corso'),
    seduta('2026-11-20', [{ exerciseId: 'back_squat', sets: serie(5) }]), // fuori dal periodo
  ];
  const r = muscoliSvolti(ws, exMap, '2026-12-01', '2026-12-07');
  assert.equal(r.sedute, 1);
  assert.equal(r.muscoli.quadricipiti, 3); // diretti: 1 per serie
  assert.equal(r.muscoli.glutei, 3);
  assert.equal(r.muscoli.adduttori, 1.5); // indiretti: mezza serie
});

test('muscoli svolti: nei lavori unilaterali Dx e Sx sono una serie per lato', () => {
  const ex = CATALOGO.find((e) => e.laterality === 'unilaterale' && e.categoria === 'forza' && e.pattern === 'lunge');
  assert.ok(ex, 'serve un affondo unilaterale nel catalogo');
  const ws = [seduta('2026-12-01', [{ exerciseId: ex.id, laterality: 'unilaterale', sets: [...serie(2, { side: 'dx' }), ...serie(2, { side: 'sx' })] }])];
  const r = muscoliSvolti(ws, exMap, '2026-12-01', '2026-12-07');
  assert.equal(r.muscoli.quadricipiti, 2);
});

test('muscoli svolti: salti e mobilità non entrano nel conteggio', () => {
  const salto = CATALOGO.find((e) => e.categoria === 'pliometria');
  const mob = CATALOGO.find((e) => e.categoria === 'mobilita');
  const ws = [seduta('2026-12-01', [{ exerciseId: salto.id, sets: serie(3) }, { exerciseId: mob.id, sets: serie(2) }])];
  const r = muscoliSvolti(ws, exMap, '2026-12-01', '2026-12-07');
  assert.deepEqual(r, { muscoli: {}, sedute: 0 });
});

test('calendario: le sedute previste della scheda attuale lo dicono, così la riga non ripete il nome', () => {
  const versione = { id: 'v1', createdAt: '2026-11-01T00:00:00Z', sessions: [{ id: 's1', name: 'A', weekdays: [1], exercises: [] }] };
  const progs = [
    { id: 'p1', name: 'Attuale', isCurrent: true, planPeriods: [{ start: '2026-11-01' }], versions: [versione] },
    { id: 'p2', name: 'Altra', isCurrent: false, planPeriods: [{ start: '2026-11-01' }], versions: [{ ...versione, id: 'v2' }] },
  ];
  const occ = occurrences(progs, '2026-12-07', '2026-12-07');
  assert.equal(occ.find((o) => o.programId === 'p1').schedaAttuale, true);
  assert.equal(occ.find((o) => o.programId === 'p2').schedaAttuale, undefined);
});
