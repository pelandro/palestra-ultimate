// Serie differenziate (0.49): ultime serie più leggere e ultima serie libera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { serieLeggere, tipoSerie, erroreSerieDiverse, conSerie, restanti, sistemaSerieDiverse, caricoLeggero } from '../public/js/core/serieDiverse.js';
import { describePlan, validateProgramDraft, erroreCampiPrescrizione } from '../public/js/core/programs.js';
import { propagateLoad, updateSet, newEntry, newSet, replaceEntry } from '../public/js/core/workout.js';
import { valutaEsercizio, applicaVariazioni } from '../public/js/core/progressione.js';
import { lastWorkingLoad } from '../public/js/core/calc.js';
import { ultimoUsato } from '../public/js/core/carichi.js';
import { validaRisposta } from '../public/js/core/proposteAI.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { startFromProgram, sedutaAlleggerita } from '../public/js/data/sessione.js';

const NOW = '2026-03-02T10:00:00.000Z';
const squat = CATALOGO_MAP.get('back_squat');
const PIANO = { id: 'pe1', exerciseId: 'back_squat', sets: 4, repsMin: 3, repsMax: 3, rpe: 8, restSec: 180, leggere: { sets: 3, repsMin: 5, repsMax: 5, pct: 90 } };

test('descrizione: serie pesanti, poi le leggere con la percentuale', () => {
  assert.equal(describePlan(PIANO), '1 × 3 · RPE 8 · poi 3 × 5 al 90% · rec. 3′');
  assert.match(describePlan({ ...PIANO, leggere: undefined, ultimaLibera: true }), /4 × 3 .* ultima libera/);
  assert.equal(describePlan({ ...PIANO, leggere: undefined }), '4 × 3 · RPE 8 · rec. 3′'); // le schede di prima restano identiche
});

test('posizione delle serie e limiti', () => {
  assert.equal(serieLeggere(PIANO), 3);
  assert.deepEqual([0, 1, 3].map((i) => tipoSerie(PIANO, i).leggera), [false, true, true]);
  assert.equal(tipoSerie({ sets: 3, ultimaLibera: true }, 2).libera, true);
  assert.equal(erroreSerieDiverse(PIANO, 'kg_reps'), null);
  assert.match(erroreSerieDiverse({ ...PIANO, leggere: { ...PIANO.leggere, sets: 4 } }), /meno delle serie totali/);
  assert.match(erroreSerieDiverse({ ...PIANO, leggere: { ...PIANO.leggere, pct: 40 } }), /50%/);
  assert.match(erroreSerieDiverse(PIANO, 'reps'), /carico/);
  assert.match(erroreSerieDiverse({ sets: 3, ultimaLibera: true }, 'time'), /ripetizioni/);
  assert.match(erroreCampiPrescrizione({ sets: 1, leggere: { sets: 1, pct: 90 } }, false), /meno delle serie totali/);
  assert.equal(caricoLeggero(100, 90, 2.5), 90);
  assert.equal(caricoLeggero(62.5, 90, 2.5), 57.5);
});

test('cambiare il numero di serie: le pesanti restano, le leggere si adattano', () => {
  assert.equal(conSerie(PIANO, 2).leggere.sets, 1);
  assert.equal(conSerie(PIANO, 1).leggere, undefined);
  assert.equal(conSerie(PIANO, 6).leggere.sets, 5);
  const dopo = restanti(PIANO, 1); // la pesante è fatta: restano 3 serie normali da 5
  assert.equal(dopo.sets, 3);
  assert.equal(dopo.leggere, undefined);
  assert.equal(dopo.repsMin, 5);
  assert.equal(sistemaSerieDiverse(PIANO, 'reps').leggere, undefined);
});

const ser = (o) => newSet({ load: 100, reps: 3, done: true, ...o }, NOW);
const seduta = (date, sets, plan = PIANO) => ({ id: `w-${date}`, date, status: 'completata', entries: [{ id: `e-${date}`, exerciseId: 'back_squat', measure: 'kg_reps', laterality: 'bilaterale', plan, sets }] });

test('progressione e ultimo carico guardano solo le serie pesanti', () => {
  const s = (date) => seduta(date, [ser({ rpe: 8 }), ser({ load: 90, reps: 5, rpe: 6, leggera: true }), ser({ load: 90, reps: 5, leggera: true }), ser({ load: 90, reps: 5, leggera: true })]);
  const storia = [s('2026-02-20'), s('2026-02-27')];
  assert.equal(lastWorkingLoad(storia, 'back_squat'), 100);
  assert.equal(ultimoUsato(storia, 'back_squat').load, 100);
  const dec = valutaEsercizio({ pe: PIANO, ex: squat, workouts: storia });
  assert.equal(dec.azione, 'aumenta');
  assert.equal(dec.carico.a, 102.5);
  // chi salta le leggere per mancanza di tempo progredisce lo stesso sulla pesante
  const solo = [seduta('2026-02-20', [ser({ rpe: 8 })]), seduta('2026-02-27', [ser({ rpe: 8 })])];
  assert.equal(valutaEsercizio({ pe: PIANO, ex: squat, workouts: solo }).azione, 'aumenta');
});

test('il carico della pesante passa alle leggere in percentuale, quello di una leggera solo alle leggere', () => {
  const entry = { ...newEntry(squat, PIANO, NOW), sets: [newSet({ load: null }, NOW), newSet({ leggera: true }, NOW), newSet({ leggera: true }, NOW)] };
  let e = updateSet(entry, entry.sets[0].id, { load: 100, reps: 3, done: true }, NOW);
  e = propagateLoad(e, entry.sets[0].id, { passo: 2.5 });
  assert.deepEqual(e.sets.map((x) => x.load), [100, 90, 90]);
  e = updateSet(e, entry.sets[1].id, { load: 85, done: true }, NOW);
  e = propagateLoad(e, entry.sets[1].id, { passo: 2.5 });
  assert.deepEqual(e.sets.map((x) => x.load), [100, 85, 85]);
});

test('sostituzione a metà: l\'originale tiene le serie svolte, il nuovo quelle rimaste', () => {
  const entry = { ...newEntry(squat, PIANO, NOW), sets: [ser({}), newSet({ leggera: true }, NOW), newSet({ leggera: true }, NOW), newSet({ leggera: true }, NOW)] };
  const { keep, fresh } = replaceEntry(entry, CATALOGO_MAP.get('front_squat'), NOW);
  assert.equal(keep.plan.sets, 1);
  assert.equal(keep.plan.leggere, undefined);
  assert.equal(fresh.plan.sets, 3);
  assert.equal(fresh.plan.repsMin, 5);
  assert.equal(fresh.plan.leggere, undefined);
});

test('importazione: i campi si ricopiano e si controllano', () => {
  const ids = new Set(CATALOGO_MAP.keys());
  const scheda = { name: 'Prova', sessions: [{ name: 'A', exercises: [{ ...PIANO, exerciseId: 'back_squat' }] }] };
  const ok = validateProgramDraft(scheda, ids, CATALOGO_MAP);
  assert.ok(ok.ok, ok.errors.join());
  assert.deepEqual(ok.program.sessions[0].exercises[0].leggere, PIANO.leggere);
  const storta = validateProgramDraft({ name: 'P', sessions: [{ name: 'A', exercises: [{ exerciseId: 'back_squat', sets: 2, repsMin: 3, leggere: { sets: 2, pct: 90 } }] }] }, ids, CATALOGO_MAP);
  assert.equal(storta.ok, false);
});

test('risposta di Claude: lighterSets accettato e controllato', () => {
  const risposta = (extra) => JSON.stringify({ schemaVersion: 1, type: 'plan', name: 'P', rationale: 'Motivo abbastanza lungo', assumptions: [], uncertainties: [{ topic: 'volume', level: 'media' }], missingData: [], warnings: [],
    sessions: [{ name: 'A', exercises: [{ exerciseId: 'back_squat', sets: 4, repsMin: 3, repsMax: 3, rationale: 'Forza massima', ...extra }] }] });
  const ctx = { esercizi: CATALOGO_MAP, knownIds: new Set(CATALOGO_MAP.keys()), profile: {} };
  const ok = validaRisposta(risposta({ lighterSets: { sets: 3, repsMin: 5, repsMax: 5, percent: 90 } }), ctx);
  assert.ok(ok.ok, JSON.stringify(ok.errors));
  assert.deepEqual(ok.proposta.sessions[0].exercises[0].leggere, { sets: 3, repsMin: 5, repsMax: 5, pct: 90 });
  assert.equal(validaRisposta(risposta({ lighterSets: { sets: 4, percent: 90 } }), ctx).ok, false);
});

test('«aggiungi/togli serie» dall\'app e giornata leggera tengono coerenti le leggere', () => {
  const version = { sessions: [{ id: 's', name: 'A', exercises: [{ ...PIANO }] }] };
  const r = applicaVariazioni(version, [{ tipo: 'serie', peId: 'pe1', delta: -1, motivoId: 'esigenze', motivo: 'Meno tempo in questo periodo' }], CATALOGO_MAP, NOW);
  assert.equal(r.sessions[0].exercises[0].sets, 3);
  assert.equal(r.sessions[0].exercises[0].leggere.sets, 2);
  const leggera = sedutaAlleggerita(version.sessions[0], CATALOGO_MAP).exercises[0];
  assert.equal(leggera.sets, 2);
  assert.equal(leggera.leggere.sets, 1);
});

test('la seduta nasce con le serie leggere al carico in percentuale', async () => {
  const repo = createRepo(memoryBackend());
  const { program, version } = await repo.createProgram({ name: 'P', goal: '', sessions: [{ id: 'ses1', name: 'A', order: 0, weekdays: [], exercises: [{ ...PIANO }] }] });
  await repo.saveWorkout({ ...seduta('2026-02-20', [ser({ rpe: 8 }), ser({ load: 80, reps: 5, leggera: true })]), name: 'A', source: { programId: program.id, sessionId: 'ses1' } });
  const w = await startFromProgram(repo, program.id, version.id, 'ses1', { date: '2026-03-02', now: NOW });
  assert.deepEqual(w.entries[0].sets.map((s) => [s.load, s.reps, !!s.leggera]), [[100, 3, false], [90, 5, true], [90, 5, true], [90, 5, true]]);
});
