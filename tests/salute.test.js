// Apple Salute (0.51): che cosa si scrive e che cosa si propone. La parte Swift si prova solo con la build iOS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allenamentoDaScrivere, pesoDaProporre, attivitaDaProporre, eventoDaSalute } from '../public/js/core/salute.js';
import { newEvent, validateEvent } from '../public/js/core/eventi.js';

const locale = (data, ora) => new Date(`${data}T${ora}:00`).getTime();
const oggi = '2026-12-20';

test('si scrive solo una seduta svolta, con la durata, chiusa nel giorno registrato', () => {
  const w = { id: 'w1', date: oggi, status: 'completata', endedAt: new Date(locale(oggi, '19:00')).toISOString(), durationMin: 45 };
  assert.deepEqual(allenamentoDaScrivere(w), { id: 'w1', inizio: locale(oggi, '18:15'), fine: locale(oggi, '19:00') });
  assert.equal(allenamentoDaScrivere({ ...w, status: 'saltata' }), null);
  assert.equal(allenamentoDaScrivere({ ...w, status: 'annullata' }), null);
  assert.equal(allenamentoDaScrivere({ ...w, status: 'in_corso' }), null);
  assert.equal(allenamentoDaScrivere({ ...w, durationMin: null }), null);
  assert.equal(allenamentoDaScrivere({ ...w, date: '2026-12-18' }), null, 'inserita a memoria: gli orari non si inventano');
});

test('il peso si propone solo se recente, diverso e più nuovo di quello scritto', () => {
  const salute = { kg: 74.24, quando: locale('2026-12-19', '08:00') };
  assert.deepEqual(pesoDaProporre({ salute, pesoProfilo: 76, today: oggi }), { kg: 74.2, data: '2026-12-19' });
  assert.ok(pesoDaProporre({ salute, pesoProfilo: '', today: oggi }), 'profilo vuoto');
  assert.equal(pesoDaProporre({ salute, pesoProfilo: 74.5, today: oggi }), null, 'sotto mezzo chilo');
  assert.equal(pesoDaProporre({ salute, pesoProfilo: 76, today: '2027-02-01' }), null, 'pesata vecchia');
  assert.equal(pesoDaProporre({ salute, pesoProfilo: 76, aggiornatoIl: new Date(locale(oggi, '09:00')).toISOString(), today: oggi }), null, 'l\'utente ha scritto dopo');
  assert.equal(pesoDaProporre({ salute: {}, pesoProfilo: 76, today: oggi }), null);
  assert.equal(pesoDaProporre({ salute: { kg: 7400, quando: salute.quando }, pesoProfilo: 76, today: oggi }), null);
});

test('corse e frisbee: niente doppioni', () => {
  const corsa = { id: 'A-1', tipo: 'corsa', inizio: locale('2026-12-19', '18:30'), durataMin: 31.6, distanzaM: 5102.4, fonte: 'Allenamento' };
  const frisbee = { id: 'B-2', tipo: 'ultimate', inizio: locale('2026-12-18', '20:00'), durataMin: 90, fonte: 'Allenamento' };
  const base = { attivita: [corsa, frisbee], events: [], today: oggi };
  const out = attivitaDaProporre(base);
  assert.deepEqual(out.map((a) => [a.id, a.minuti, a.distanzaM]), [['A-1', 32, 5102], ['B-2', 90, null]]);
  // già presa (anche se eliminata), chiusa, coperta da un'attività del giorno
  assert.deepEqual(attivitaDaProporre({ ...base, events: [{ saluteId: 'A-1', deletedAt: 'x', type: 'corsa', date: '2026-12-19' }] }).map((a) => a.id), ['B-2']);
  assert.deepEqual(attivitaDaProporre({ ...base, ignorate: ['salute:B-2'] }).map((a) => a.id), ['A-1']);
  assert.deepEqual(attivitaDaProporre({ ...base, events: [{ type: 'partita', date: '2026-12-18' }, { type: 'corsa', date: '2026-12-19', time: '18:40' }] }), []);
  assert.equal(attivitaDaProporre({ ...base, events: [{ type: 'corsa', date: '2026-12-19', time: '07:00' }] }).length, 2, 'due corse lo stesso giorno a ore diverse');
  // vecchie, di un altro tipo, o scritte da Garmin con il collegamento attivo
  assert.deepEqual(attivitaDaProporre({ ...base, today: '2026-12-31' }), []);
  assert.deepEqual(attivitaDaProporre({ ...base, attivita: [{ ...corsa, tipo: 'nuoto' }] }), []);
  assert.deepEqual(attivitaDaProporre({ ...base, attivita: [{ ...corsa, fonte: 'Connect' }], garminAttivo: true }), []);
});

test('l\'attività accettata è valida, con i minuti misurati e senza fatica', () => {
  const [a] = attivitaDaProporre({ attivita: [{ id: 'A-1', tipo: 'corsa', inizio: locale('2026-12-19', '18:30'), durataMin: 32, distanzaM: 5100, fonte: 'x' }], events: [], today: oggi });
  const e = newEvent(eventoDaSalute(a), '2026-12-20T10:00:00.000Z');
  assert.deepEqual(validateEvent(e), []);
  assert.equal(e.saluteId, 'A-1');
  assert.equal(e.actual.rpe, null);
  assert.equal(e.orologio.distanzaM, 5100);
});
