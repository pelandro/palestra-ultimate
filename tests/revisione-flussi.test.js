import test from 'node:test';
import assert from 'node:assert/strict';
import { planInRange } from '../public/js/core/pianificazione.js';
import { promemoriaEventi } from '../public/js/core/promemoria.js';
import { confrontoTest } from '../public/js/core/prestazione.js';
import { allTestTypes } from '../public/js/core/testAtletici.js';
import { loadByDay } from '../public/js/core/eventi.js';
import { sommaCarico, weeklyLoad } from '../public/js/core/carico.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { attrezzaturaPerScheda } from '../public/js/core/elenco.js';
import { valutaEsercizio } from '../public/js/core/progressione.js';
import { newEntry, newSet, replaceEntry, suggestStatus, updateSet, propagateLoad } from '../public/js/core/workout.js';
import { conteggioSeduta, nuoveRigheCoppia } from '../public/js/core/lati.js';
import { pianoRegistrazione } from '../public/js/core/garmin.js';
import { sedutaAlleggerita } from '../public/js/data/sessione.js';

const lun = '2026-12-07';
const dom = '2026-12-06';
const mar = '2026-12-08';
const program = { id: 'p', name: 'Scheda', planPeriods: [{ start: '2026-12-01' }], versions: [
  { id: 'v', number: 1, createdAt: '2026-12-01', sessions: [{ id: 'a', name: 'Seduta A', weekdays: [1, 7] }] },
] };
const source = { programId: 'p', sessionId: 'a' };
const mov = (id, movedTo) => ({ id, date: dom, plannedDate: dom, source, status: 'spostata', movedTo, createdAt: id });

test('spostamenti in ingresso, omonime e annullamento di un secondo spostamento', () => {
  const questa = (workouts) => planInRange([program], workouts, lun, mar, lun);
  const primo = mov('1', lun);
  const secondo = mov('2', mar);
  assert.deepEqual(questa([primo]).items.map((o) => [o.date, o.planned]), [[lun, lun], [lun, dom]]);
  assert.deepEqual(questa([primo, secondo]).items.map((o) => o.date), [lun, mar]);
  assert.deepEqual(questa([primo, { ...secondo, status: 'annullata' }]).items.map((o) => o.date), [lun, lun]);
  const uid = (w) => promemoriaEventi({ plan: questa(w), events: [], settings: {}, today: lun, opzioni: { sedute: true } }).map((e) => e.uid);
  assert.deepEqual(uid([primo]), uid([primo, secondo]));
});

test('una seduta diversa conta come sostituzione solo se è collegata esplicitamente', () => {
  const b = { id: 'b', source: { programId: 'p', sessionId: 'b' }, date: lun, status: 'completata' };
  const questa = (w) => planInRange([program], [w], lun, lun, lun);
  assert.equal(questa(b).items[0].status, 'programmata');
  assert.equal(questa(b).extra[0].id, b.id);
  assert.equal(questa({ ...b, plannedSessionId: 'a', plannedDate: lun }).items[0].workoutId, b.id);
});

test('sprint in millesimi al confine e metodo mancante', () => {
  const uno = { date: dom, value: 1.8, typeId: 'sprint_10', instrument: 'fotocellule' };
  const confronto = (a, b) => confrontoTest({ tests: [a, { ...a, date: mar, ...b }], types: allTestTypes(), from: lun, to: mar })[0];
  assert.equal(confronto(uno, { value: 1.757 }).stato, 'stabile');
  assert.equal(confronto(uno, { value: 1.756 }).stato, 'migliorato');
  assert.equal(confronto({ ...uno, instrument: '' }, { value: 1.6 }).stato, 'metodo-mancante');
  assert.equal(confronto(uno, { value: 1.6, instrument: 'video' }).stato, 'protocollo-diverso');
});

test('torneo a cavallo della settimana conserva la somma e segnala le giornate mancanti', () => {
  const e = { type: 'torneo', date: dom, endDate: mar, status: 'svolto', actual: { rpe: 5, durationMin: 100 } };
  assert.deepEqual(loadByDay(e).map((r) => r.load), [167, 167, 166]);
  const d = { ...e, dailyActual: { [dom]: { rpe: 5, durationMin: 100 }, [lun]: { durationMin: 33 } } };
  assert.deepEqual(weeklyLoad([], [d], dom, mar).map((s) => [s.sport, s.sportMissing]), [[500, 0], [0, 2]]);
  assert.equal(sommaCarico([], [d], dom, mar).sportMancanti, 2);
});

test('carichi misti: si muove solo la serie più pesante, le altre restano', () => {
  const ex = CATALOGO_MAP.get('back_squat');
  const pe = { exerciseId: ex.id, sets: 3, repsMin: 3, repsMax: 6, rpe: 8 };
  for (const rir of [2, 0]) {
    const workouts = [dom, lun].map((date) => ({ date, status: 'completata', entries: [
      { exerciseId: ex.id, plan: pe, sets: [100, 80, 80].map((load) => ({ load, reps: 6, rir, done: true })) },
    ] }));
    const d = valutaEsercizio({ pe, ex, workouts });
    assert.equal(d.soloTop, true);
    assert.deepEqual(d.carico, rir ? { da: 100, a: 102.5 } : { da: 100, a: 97.5 });
    assert.match(d.motivo, /le altre restano/);
  }
});

test('sostituzione dopo una coppia unilaterale conserva le serie e il riscaldamento', () => {
  const ex = CATALOGO_MAP.get('bulgarian_split_squat');
  const p = { sets: 3, perLato: true, repsMin: 5 };
  const e = { ...newEntry(ex, p, dom), sets: [newSet({ warmup: true, done: true }, dom),
    ...nuoveRigheCoppia({ done: true, reps: 5 }, dom), ...nuoveRigheCoppia({}, dom), ...nuoveRigheCoppia({}, dom)] };
  const { keep, fresh, remaining } = replaceEntry(e, ex, lun);
  assert.equal(remaining, 4);
  assert.equal(fresh.plan.sets, 2);
  assert.equal(keep.sets[0].warmup && keep.sets[0].done, true);
  assert.deepEqual(conteggioSeduta({ entries: [keep, fresh] }), { fatte: 1, previste: 3 });
  assert.equal(suggestStatus({ entries: [{ ...keep, stopped: true }, { sets: [newSet({ done: true }, lun)] }] }), 'parziale');
});

test('sforzo e carico si aggiornano rispettando la modalità e il lato', () => {
  const dx = newSet({ load: 10, side: 'dx', rpe: 7 }, dom);
  const sx = newSet({ load: 8, side: 'sx', autoLoad: true }, dom);
  const e = propagateLoad(updateSet({ sets: [dx, sx] }, dx.id, { rir: 2, done: true }, lun), dx.id);
  assert.equal(e.sets[0].rpe, null);
  assert.equal(e.sets[0].rir, 2);
  assert.equal(e.sets[1].load, 8);
});

test('attrezzatura simultanea e alternativa, anteprima locale senza cambiare la scheda', () => {
  const squat = CATALOGO_MAP.get('back_squat');
  assert.equal(attrezzaturaPerScheda(squat, ['bilanciere']), 'manca');
  assert.equal(attrezzaturaPerScheda(squat, ['bilanciere', 'rack']), 'completa');
  assert.equal(attrezzaturaPerScheda(CATALOGO_MAP.get('goblet_squat'), ['manubri']), 'completa');
  const base = { exercises: [{ exerciseId: 'back_squat', sets: 4 }, { exerciseId: 'nordic_curl', sets: 3, ruolo: 'prevenzione' }] };
  assert.deepEqual(sedutaAlleggerita(base, CATALOGO_MAP).exercises.map((p) => p.sets), [2, 3]);
  assert.equal(base.exercises[0].sets, 4);
});

test('Garmin unisce le giornate di un torneo e lascia scegliere se ci sono più eventi', () => {
  const giorni = [dom, lun].map((date, i) => ({ date, attivita: [{ id: String(i), tipo: 'ultimate', durataMin: 30 }] }));
  const torneo = { id: 't', type: 'torneo', date: dom, endDate: lun, status: 'programmato' };
  const run = (events) => pianoRegistrazione({ giorni, events, today: lun });
  const azioni = run([torneo]);
  assert.equal(azioni.length, 1);
  assert.deepEqual(azioni[0].campi.garminIds, ['0', '1']);
  assert.deepEqual(run([{ ...torneo, ...azioni[0].campi }]), []);
  const ambigua = run([torneo, { id: 'a', type: 'ultimate', date: dom, status: 'programmato' }]);
  assert.equal(ambigua[0].azione, 'da-abbinare');
  assert.deepEqual(ambigua[0].candidati, ['t', 'a']);
});
