import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campoPrevisti, ultimiMinutiCampo } from '../public/js/core/campo.js';
import { buildSuggestions } from '../public/js/core/suggerimenti.js';

// 2026-11-02 è lunedì
const base = { giorni: [2, 4], dal: '2026-11-02', from: '2026-11-02', to: '2026-11-15' };

test('allenamenti di campo previsti: solo nei giorni del profilo, mai prima di quando si accendono', () => {
  assert.deepEqual(campoPrevisti(base), ['2026-11-03', '2026-11-05', '2026-11-10', '2026-11-12']);
  assert.deepEqual(campoPrevisti({ ...base, from: '2026-10-01', dal: '2026-11-09' }), ['2026-11-10', '2026-11-12']);
  assert.deepEqual(campoPrevisti({ ...base, giorni: [] }), []);
  assert.deepEqual(campoPrevisti({ ...base, dal: '' }), []);
});

test('un’attività registrata (anche saltata o annullata), un torneo o una pausa tolgono il previsto', () => {
  const events = [
    { type: 'ultimate', date: '2026-11-03', status: 'svolto' },
    { type: 'ultimate', date: '2026-11-05', status: 'saltato' },
    { type: 'torneo', date: '2026-11-09', endDate: '2026-11-11', status: 'programmato' },
    { type: 'corsa', date: '2026-11-12', status: 'svolto' },
  ];
  assert.deepEqual(campoPrevisti({ ...base, events }), ['2026-11-12']);
  assert.deepEqual(campoPrevisti({ ...base, events: [{ ...events[0], deletedAt: 'x' }] }), ['2026-11-03', '2026-11-05', '2026-11-10', '2026-11-12']);
  assert.deepEqual(campoPrevisti({ ...base, pause: [{ dal: '2026-11-04', al: '2026-11-10' }] }), ['2026-11-03', '2026-11-12']);
  assert.deepEqual(campoPrevisti({ ...base, pause: [{ dal: '2026-11-04', al: '' }] }), ['2026-11-03']);
});

test('i minuti proposti vengono solo da ciò che hai registrato', () => {
  assert.equal(ultimiMinutiCampo([]), null);
  assert.equal(ultimiMinutiCampo([{ type: 'ultimate', status: 'svolto', date: '2026-10-01', actual: { durationMin: 90 } }, { type: 'ultimate', status: 'svolto', date: '2026-11-01', actual: { durationMin: 120 } }, { type: 'corsa', status: 'svolto', date: '2026-11-02', actual: { durationMin: 30 } }]), 120);
});

test('la proposta di aggiungerli compare solo se i giorni ci sono e l’impostazione è spenta', () => {
  const arg = { today: '2026-11-04', plan: [], events: [], workouts: [], giorniCampo: [2, 4] };
  assert.ok(buildSuggestions({ ...arg, campoInCalendario: false }).some((s) => s.id === 'campo-calendario'));
  assert.ok(!buildSuggestions({ ...arg, campoInCalendario: true }).some((s) => s.id === 'campo-calendario'));
  assert.ok(!buildSuggestions({ ...arg, giorniCampo: [], campoInCalendario: false }).some((s) => s.id === 'campo-calendario'));
  assert.ok(!buildSuggestions(arg).some((s) => s.id === 'campo-calendario'));
  // in pausa non si chiede di registrare i giorni passati
  assert.ok(!buildSuggestions({ ...arg, campoInCalendario: true, campoPause: [{ dal: '2026-11-01', al: '' }] }).some((s) => s.id.startsWith('campo:')));
});
