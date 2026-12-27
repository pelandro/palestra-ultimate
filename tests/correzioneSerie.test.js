// Correzione dopo la prima serie (0.63): un passo solo, solo per oggi, mai sopra ciò che l'utente ha scritto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { correzioneOggi, annullaCorrezione } from '../public/js/core/correzioneSerie.js';
import { applicaObiettivo, scriviObiettivo } from '../public/js/core/obiettivoSerie.js';
import { propagateLoad, updateSet } from '../public/js/core/workout.js';
import { seduteEsercizio } from '../public/js/core/progressione.js';
import { lastWorkingLoad, exerciseHistory } from '../public/js/core/calc.js';
import { prefillSets } from '../public/js/core/programs.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';

const squat = CATALOGO_MAP.get('back_squat');
const ora = '2026-05-04T10:00:00.000Z';
const piano = { id: 'pe', exerciseId: 'back_squat', sets: 4, repsMin: 6, repsMax: 8, rpe: 8, restSec: 150 };
const voce = (prima, { plan = piano, resto = {}, ...altro } = {}) => ({
  id: 'e1', exerciseId: plan.exerciseId, exerciseName: 'x', measure: 'kg_reps', laterality: 'bilaterale', plan, caricoProposto: {}, ...altro,
  sets: Array.from({ length: plan.sets }, (_, i) => ({ id: `s${i}`, load: 100, reps: 7, autoLoad: i > 0, done: false, ...(i === 0 ? { done: true, doneAt: ora, ...prima } : resto) })),
});

test('prima serie sotto la fascia: un passo in meno per le serie rimaste', () => {
  const o = correzioneOggi(voce({ reps: 4, rpe: 10 }), squat, 2.5);
  assert.equal(o.tipo, 'riduci'); assert.equal(o.kg, 97.5); assert.equal(o.da, 100); assert.equal(o.reps, 6);
  assert.match(o.motivo, /solo per le serie rimaste di oggi/);
});

test('prima serie nella fascia ma molto più dura del previsto: un passo in meno; un punto di RPE in più non basta', () => {
  assert.equal(correzioneOggi(voce({ reps: 6, rpe: 10 }), squat, 2.5)?.tipo, 'riduci');
  assert.equal(correzioneOggi(voce({ reps: 8, rpe: 9 }), squat, 2.5), null);
  assert.equal(correzioneOggi(voce({ reps: 7, rpe: 8.5 }), squat, 2.5), null);
});

test('prima serie facilissima in cima alla fascia: un passo in più, mai di più', () => {
  const o = correzioneOggi(voce({ reps: 8, rpe: 5 }), squat, 2.5);
  assert.equal(o.tipo, 'aumenta'); assert.equal(o.kg, 102.5);
  assert.equal(correzioneOggi(voce({ reps: 8, rpe: 8 }), squat, 2.5), null, 'nell\'obiettivo non si tocca nulla');
  assert.equal(correzioneOggi(voce({ reps: 8 }), squat, 2.5), null, 'senza fatica segnata non si sale');
  assert.equal(correzioneOggi(voce({ reps: 6, rpe: 5 }), squat, 2.5), null, 'fuori dalla cima della fascia prima le ripetizioni');
});

test('mai aumenti vicino a una gara o al rientro, mai con disagio, mai su salti e potenza, mai con un salto grande', () => {
  assert.equal(correzioneOggi(voce({ reps: 8, rpe: 5 }, { caricoProposto: { fermaAumenti: true } }), squat, 2.5), null);
  assert.equal(correzioneOggi(voce({ reps: 4, rpe: 10 }, { caricoProposto: { fermaAumenti: true } }), squat, 2.5)?.tipo, 'riduci', 'scendere si può sempre');
  assert.equal(correzioneOggi(voce({ reps: 8, rpe: 5, flag: true }), squat, 2.5), null);
  assert.equal(correzioneOggi(voce({ reps: 4, rpe: 10 }), CATALOGO_MAP.get('box_jump') || { categoria: 'pliometria' }, 2.5), null);
  assert.equal(correzioneOggi(voce({ reps: 8, rpe: 5, load: 10 }, { resto: { load: 10 } }), squat, 2.5), null);
});

test('una volta sola e solo dopo la prima serie; una piramide o un carico scritto a mano non si toccano', () => {
  const e = voce({ reps: 4, rpe: 10 });
  assert.equal(correzioneOggi({ ...e, correzione: { a: 97.5 } }, squat, 2.5), null);
  assert.equal(correzioneOggi({ ...e, sets: e.sets.map((s, i) => (i === 1 ? { ...s, done: true } : s)) }, squat, 2.5), null);
  assert.equal(correzioneOggi({ ...e, sets: e.sets.map((s, i) => (i === 2 ? { ...s, load: 90 } : s)) }, squat, 2.5), null);
  const mano = { ...e, sets: e.sets.map((s, i) => (i ? { ...s, autoLoad: false, caricoManuale: true } : s)) };
  assert.deepEqual(applicaObiettivo(correzioneOggi(mano, squat, 2.5), mano.sets.filter((s) => !s.done)).modificabili, []);
});

test('Dx e Sx: si aspetta che la serie sia finita da tutti e due i lati e vale il lato più debole', () => {
  const bulgaro = CATALOGO_MAP.get('bulgarian_split_squat');
  const plan = { ...piano, exerciseId: 'bulgarian_split_squat', sets: 2, perLato: true };
  const riga = (id, side, coppia, x = {}) => ({ id, side, coppia, load: 20, reps: 7, autoLoad: true, done: false, ...x });
  const e = { ...voce({}, { plan }), laterality: 'unilaterale', sets: [riga('a', 'dx', '1', { done: true, reps: 7, rpe: 8 }), riga('b', 'sx', '1', { done: true, reps: 4, rpe: 10 }), riga('c', 'dx', '2'), riga('d', 'sx', '2')] };
  const o = correzioneOggi(e, bulgaro, 2);
  assert.equal(o.kg, 18);
  assert.deepEqual(applicaObiettivo(o, e.sets.filter((s) => !s.done)).modificabili, ['c', 'd']);
});

test('applicata: la serie fatta resta, la scheda e il carico della volta dopo non cambiano, si annulla', () => {
  const e = voce({ reps: 4, rpe: 10 });
  const o = correzioneOggi(e, squat, 2.5);
  const ids = applicaObiettivo(o, e.sets.filter((s) => !s.done)).modificabili;
  const n = scriviObiettivo(e, o, ids, { now: ora });
  assert.deepEqual(n.sets.map((s) => s.load), [100, 97.5, 97.5, 97.5]);
  assert.deepEqual(n.plan, e.plan); assert.equal(n.correzione.a, 97.5); assert.equal(n.caricoProposto.applicato, undefined);
  assert.equal(correzioneOggi(n, squat, 2.5), null);
  const fatte = n.sets.slice(1).reduce((x, s) => propagateLoad(updateSet(x, s.id, { done: true, reps: 6, rpe: 8 }, ora), s.id, { passo: 2.5 }), n);
  const w = { id: 'w', date: '2026-05-04', status: 'completata', startedAt: ora, entries: [fatte] };
  assert.equal(lastWorkingLoad([w], 'back_squat'), 100);
  assert.deepEqual(prefillSets(piano, 'kg_reps', exerciseHistory([w], 'back_squat').at(-1)).map((s) => s.load), [100, 100, 100, 100]);
  const [s] = seduteEsercizio([w], 'back_squat', piano);
  assert.equal(s.caricoTop, 100); assert.equal(s.caricoMisto, false); assert.equal(s.tutteFatte, true); assert.equal(s.sottoFascia, true); assert.equal(s.corretta, true);
  const indietro = annullaCorrezione(n, e.sets, ora);
  assert.deepEqual(indietro.sets.map((x) => x.load), [100, 100, 100, 100]); assert.equal('correzione' in indietro, false);
});

test('in salita: la seduta conta al carico di partenza e l\'aumento passa dalle regole di sempre', () => {
  const e = voce({ reps: 8, rpe: 5 });
  const o = correzioneOggi(e, squat, 2.5);
  const n = scriviObiettivo(e, o, applicaObiettivo(o, e.sets.filter((s) => !s.done)).modificabili, { now: ora });
  const w = { id: 'w', date: '2026-05-04', status: 'completata', startedAt: ora, entries: [{ ...n, sets: n.sets.map((s) => ({ ...s, done: true, rpe: s.rpe ?? 7 })) }] };
  const [s] = seduteEsercizio([w], 'back_squat', piano);
  assert.equal(s.caricoTop, 100); assert.equal(s.repsOkTop, true); assert.equal(s.prima.rpe, 5);
});
