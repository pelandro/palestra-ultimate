// La scheda scritta a parole: ogni riga si legge o si dichiara non capita, mai inventata.
import test from 'node:test';
import assert from 'node:assert/strict';
import { leggiScheda, schedaDaRighe, trovaEsercizio, prescrizioneDaRiga } from '../public/js/core/schedaTesto.js';
import { validateProgramDraft } from '../public/js/core/programs.js';
import { CATALOGO, CATALOGO_MAP as M } from '../public/js/core/catalog.js';

const una = (t) => { const s = leggiScheda(t, CATALOGO); const r = s.sedute[0].righe[0]; return { ...r, pe: prescrizioneDaRiga(r, M.get(r.exId)) }; };
const breve = (t) => { const { exId, pe } = una(t); return [exId, pe.sets, pe.repsMin ?? pe.durationMin, pe.repsMax ?? pe.durationMax, pe.restSec, pe.rpe]; };

test('una riga: esercizio, serie, ripetizioni, recupero e sforzo in tanti modi di scriverli', () => {
  assert.deepEqual(breve('Squat 4x5, rec 3 min RPE 8'), ['back_squat', 4, 5, 5, 180, 8]);
  assert.deepEqual(breve('1. Stacco rumeno 3 x 6-8 rec 2\' @8'), ['rdl', 3, 6, 8, 120, 8]);
  assert.deepEqual(breve('- Leg curl: 3 serie da 10 - recupero 90"').slice(0, 5), ['leg_curl', 3, 10, 10, 90]);
  assert.deepEqual(breve('Hip thrust 4×8–10 (rest 1\'30)').slice(0, 5), ['hip_thrust', 4, 8, 10, 90]);
  assert.deepEqual(breve('Face pull 3x15 rec 60').slice(0, 5), ['face_pull', 3, 15, 15, 60]);
  assert.deepEqual(breve('Plank 3x40s rec 1:00').slice(0, 5), ['plank', 3, 40, 40, 60]);
  assert.deepEqual(breve('Plank laterale 2x30/lato').slice(0, 4), ['side_plank', 2, 30, 30]);
  assert.deepEqual(breve('Leg press\t4\t10-12').slice(0, 4), ['leg_press', 4, 10, 12]);
  assert.equal(una('Squat 5x5 80 kg').pe.note, 'Nel testo: 80 kg');
});

test('i nomi: certi se coincidono, da controllare se somigliano, vuoti se non c\'è niente di simile', () => {
  assert.deepEqual([trovaEsercizio('RDL', CATALOGO).ex.id, trovaEsercizio('RDL', CATALOGO).certo], ['rdl', true]);
  const p = trovaEsercizio('panca piana', CATALOGO); assert.deepEqual([p.ex.id, p.certo], ['barbell_bench_press', false]);
  assert.equal(trovaEsercizio('trazioni', CATALOGO).ex.id, 'pull_up'); assert.equal(trovaEsercizio('zercher yoke', CATALOGO).ex, null);
});

test('una scheda intera: titolo, sedute con i giorni, coppie, righe non capite, e la scheda è valida', () => {
  const s = leggiScheda(`Scheda forza estate\n\nLunedì - Gambe\nSquat 4x5 rec 3 min\nA1) Leg curl 3x10\nA2) Lat machine 3x12\n\nGiovedì\nPanca piana 4x6\nrecupero 2 min\nZercher yoke 3x20\nriscaldarsi bene e bere\nPlank 3x40"`, CATALOGO);
  assert.equal(s.nome, 'Scheda forza estate'); assert.deepEqual(s.sedute.map((x) => [x.nome, x.weekdays, x.righe.length]), [['Lunedì - Gambe', [1], 3], ['Giovedì', [4], 3]]);
  assert.deepEqual(s.ignorate, ['riscaldarsi bene e bere']); assert.equal(s.sedute[1].righe[0].dose.restSec, 120); assert.equal(s.sedute[1].righe[1].exId, null); assert.equal(s.sedute[0].righe[2].abbinato, true);
  const r = validateProgramDraft(schedaDaRighe(s, M), new Set(M.keys()), M); assert.ok(r.ok, r.errors?.join()); assert.deepEqual(r.program.sessions.map((x) => x.exercises.length), [3, 2]); assert.equal(r.program.sessions[0].exercises[2].abbinato, true);
});

test('A, B, C e «Giorno 1» aprono una seduta; un testo qualunque non produce esercizi', () => {
  assert.deepEqual(leggiScheda('A\nSquat 3x5\nB:\nStacco 3x5\nGiorno 3\nTrazioni 3x6', CATALOGO).sedute.map((x) => x.nome), ['Seduta A', 'Seduta B', 'Giorno 3']);
  assert.equal(leggiScheda('Ciao, ci vediamo domani alle 5 per una birra?', CATALOGO).sedute.length, 0); assert.equal(leggiScheda('', CATALOGO).sedute.length, 0);
});
