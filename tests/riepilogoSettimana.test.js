import test from 'node:test';
import assert from 'node:assert/strict';
import { settimanaDaRiassumere, riepilogoSettimana, fraseCambi } from '../public/js/core/riepilogoSettimana.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';

const serie = (kg) => [1, 2, 3].map((i) => ({ id: `s${i}`, done: true, load: kg, reps: 5 }));
const w = (id, date, kg, status = 'completata') => ({ id, date, status, durationMin: 60, entries: [{ id: `e${id}`, exerciseId: 'back_squat', exerciseName: 'Back squat', measure: 'kg_reps', sets: serie(kg) }, { id: `p${id}`, exerciseId: 'plank', exerciseName: 'Plank', measure: 'time', sets: [{ id: 'x', done: true, durationSec: 40 + kg }] }] });

test('riepilogo: la domenica solo a cose fatte, il lunedì la settimana finita, negli altri giorni niente', () => {
  assert.equal(settimanaDaRiassumere({ oggi: '2026-12-27' }), '2026-12-21');
  assert.equal(settimanaDaRiassumere({ oggi: '2026-12-27', daFareOggi: true }), null);
  assert.equal(settimanaDaRiassumere({ oggi: '2026-12-28', daFareOggi: true }), '2026-12-21');
  assert.equal(settimanaDaRiassumere({ oggi: '2026-12-30' }), null);
});

test('riepilogo: conta solo il lavoro svolto e confronta con prima della settimana', () => {
  const r = riepilogoSettimana({ lunedi: '2026-12-21', oggi: '2026-12-27', exMap: CATALOGO_MAP,
    previste: [{ date: '2026-12-22', status: 'completata' }, { date: '2026-12-24', status: 'saltata' }, { date: '2026-12-25', status: 'spostata' }],
    workouts: [w('a', '2026-12-15', 80), w('b', '2026-12-22', 82.5), w('c', '2026-12-26', 85), w('d', '2026-12-23', 200, 'annullata')],
    events: [{ id: 'u', type: 'ultimate', status: 'svolto', date: '2026-12-23' }, { id: 'v', type: 'ultimate', status: 'saltato', date: '2026-12-24' }] });
  assert.deepEqual([r.sedute.svolte, r.sedute.previste, r.sedute.saltate, r.sedute.minuti], [2, 2, 1, 120]);
  assert.deepEqual(r.attivita, [{ tipo: 'ultimate', n: 1 }]);
  // il plank non si confronta: per core e prevenzione restare uguali è normale
  assert.equal(r.esercizi.length, 1); assert.equal(r.esercizi[0].delta, '+5 kg'); assert.deepEqual(r.conti, { su: 1, uguali: 0, giu: 0 });
  assert.match(fraseCambi(r.conti), /1 esercizio è salito/);
});

test('riepilogo: una settimana senza niente è vuota, senza rimproveri', () => {
  assert.equal(riepilogoSettimana({ lunedi: '2026-12-21', oggi: '2026-12-27', exMap: CATALOGO_MAP, workouts: [w('a', '2026-12-15', 80)] }).vuota, true);
  assert.equal(fraseCambi({ su: 0, uguali: 0, giu: 0 }), null);
});
