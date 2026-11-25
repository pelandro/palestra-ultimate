// Serie dei lavori unilaterali (Dx + Sx = una serie, un solo «Fatta») e serie di riscaldamento aggiunte senza toccare quelle di lavoro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { startFromProgram, entryFor } from '../public/js/data/sessione.js';
import { newEntry, newSet, addSet, updateSet, emptyWorkout } from '../public/js/core/workout.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { newPrescription } from '../public/js/core/programs.js';
import { countedSets, serieEquivalenti, workoutSummary, righePreviste } from '../public/js/core/calc.js';
import { volumeSvolto } from '../public/js/core/volume.js';
import { unitaSerie, unitaFatta, addCoppia, nuoveRigheCoppia, conteggioSerie, conteggioSeduta, testoCoppia, latiDiversi, addRiscaldamento } from '../public/js/core/lati.js';

const NOW = '2026-11-24T10:00:00.000Z';
const bulgaro = CATALOGO_MAP.get('bulgarian_split_squat');
const squat = CATALOGO_MAP.get('back_squat');
const entryUni = (extra = {}) => newEntry(bulgaro, { sets: 3, perLato: true, repsMin: 8, repsMax: 8 }, NOW);
const conCoppie = (n, vals = { load: 20, reps: 8 }) => { let e = entryUni(); for (let i = 0; i < n; i++) e = addCoppia(e, vals, NOW); return e; };
const segna = (e, ids, done = true) => ids.reduce((acc, id) => updateSet(acc, id, { done }, NOW), e);

test('una serie unilaterale è Dx + Sx: due righe con lo stesso identificativo, un\'unità sola', () => {
  const e = conCoppie(3);
  assert.equal(e.sets.length, 6, 'ogni lato resta una riga (volume e storico non cambiano)');
  assert.deepEqual(e.sets.map((s) => s.side), ['dx', 'sx', 'dx', 'sx', 'dx', 'sx']);
  const u = unitaSerie(e);
  assert.equal(u.length, 3);
  assert.ok(u.every((x) => x.coppia && x.righe.length === 2 && !x.warmup));
  assert.equal(u[0].righe[0].coppia, u[0].righe[1].coppia);
  assert.notEqual(u[0].righe[0].coppia, u[1].righe[0].coppia);
  assert.equal(u[0].id, u[0].righe[0].id, 'la serie si apre dalla prima riga');
});

test('«Fatta» una volta sola: la serie è fatta quando lo sono entrambi i lati; a metà non conta', () => {
  let e = conCoppie(2);
  const [a, b] = unitaSerie(e);
  assert.equal(conteggioSerie(e).fatte, 0);
  e = segna(e, [a.righe[0].id]);
  assert.equal(unitaFatta(unitaSerie(e)[0]), false, 'un lato solo non è una serie fatta');
  assert.equal(conteggioSerie(e).fatte, 0);
  e = segna(e, a.righe.map((r) => r.id));
  assert.equal(conteggioSerie(e).fatte, 1);
  assert.equal(countedSets(e).length, 2, 'per il volume le righe svolte sono due (una serie per lato)');
  assert.equal(serieEquivalenti(countedSets(e).length, 'unilaterale'), 1, 'e valgono una serie per lato');
  e = segna(e, b.righe.map((r) => r.id));
  assert.equal(conteggioSerie(e).fatte, 2);
});

test('serie previste: la prescrizione «per lato» dice quante serie, non quante righe', () => {
  const e = conCoppie(3);
  assert.equal(righePreviste(e.plan, e.laterality), 6, 'le righe restano 6');
  assert.deepEqual(conteggioSerie(e), { fatte: 0, previste: 3 }, 'ma le serie sono 3');
  const w = { ...emptyWorkout({ date: '2026-11-24' }, NOW), entries: [e, addSet(newEntry(squat, { sets: 4 }, NOW), { done: true }, NOW)] };
  assert.deepEqual(conteggioSeduta(w), { fatte: 1, previste: 7 }, '3 serie unilaterali + 4 bilaterali previste; una bilaterale fatta');
});

test('una seduta già iniziata (lati scritti a mano, senza identificativo di serie) si riconosce lo stesso', () => {
  let e = entryUni();
  for (const side of ['dx', 'sx', 'dx', 'sx']) e = addSet(e, { side, load: 20, reps: 8 }, NOW);
  const u = unitaSerie(e);
  assert.equal(u.length, 2);
  assert.ok(u.every((x) => x.coppia && x.righe.length === 2));
  // con un lato già fatto e l'altro no, quella serie resta a righe separate (si finisce come si era iniziato)
  // e le altre restano a due a due: [dx], [sx], [dx + sx]
  const meta = segna(e, [e.sets[0].id]);
  const um = unitaSerie(meta);
  assert.deepEqual(um.map((x) => x.righe.length), [1, 1, 2]);
  assert.deepEqual(um[2].righe.map((r) => r.side), ['dx', 'sx']);
  // lati uguali di seguito (dx, dx) non sono una serie
  let doppio = entryUni();
  for (const side of ['dx', 'dx']) doppio = addSet(doppio, { side }, NOW);
  assert.equal(unitaSerie(doppio).length, 2);
  // senza lati nessuna coppia: la prescrizione vecchia conta le righe
  let vecchia = newEntry(bulgaro, { sets: 3 }, NOW);
  for (let i = 0; i < 3; i++) vecchia = addSet(vecchia, {}, NOW);
  assert.equal(unitaSerie(vecchia).length, 3);
  assert.deepEqual(conteggioSerie(vecchia), { fatte: 0, previste: 3 });
});

test('i bilaterali non hanno coppie', () => {
  let e = newEntry(squat, { sets: 3 }, NOW);
  for (let i = 0; i < 3; i++) e = addSet(e, { side: i % 2 ? 'sx' : 'dx' }, NOW);
  assert.equal(unitaSerie(e).length, 3);
  assert.ok(unitaSerie(e).every((x) => !x.coppia));
});

test('Dx e Sx con valori diversi si vedono separati, uguali si leggono una volta sola', () => {
  let e = conCoppie(1, { load: 20, reps: 8 });
  const testo = (r) => `${r.load} kg × ${r.reps}`;
  assert.equal(latiDiversi(unitaSerie(e)[0]), false);
  assert.equal(testoCoppia(unitaSerie(e)[0], testo), '20 kg × 8 · Dx e Sx');
  e = updateSet(e, e.sets[1].id, { reps: 7 }, NOW);
  assert.equal(latiDiversi(unitaSerie(e)[0]), true);
  assert.equal(testoCoppia(unitaSerie(e)[0], testo), 'Dx 20 kg × 8 · Sx 20 kg × 7');
});

test('le coppie create insieme non si confondono con quelle di un\'altra serie', () => {
  const a = nuoveRigheCoppia({ load: 10 }, NOW);
  const b = nuoveRigheCoppia({ load: 10 }, NOW);
  assert.equal(a[0].coppia, a[1].coppia);
  assert.notEqual(a[0].coppia, b[0].coppia);
  assert.deepEqual(a.map((s) => s.side), ['dx', 'sx']);
  assert.ok(a.every((s) => s.load === 10 && s.done === false));
});

test('riscaldamento: si aggiunge una serie, mai una serie di lavoro trasformata', () => {
  let e = newEntry(squat, { sets: 3 }, NOW);
  for (let i = 0; i < 3; i++) e = addSet(e, { load: 100, reps: 5 }, NOW);
  const lavoroPrima = e.sets.map((s) => s.id);
  // due riscaldamenti con carichi diversi, uno dopo l'altro: restano in testa, nell'ordine in cui si fanno
  let r1 = addRiscaldamento(e, { load: 40, reps: 8 }, NOW);
  r1 = addRiscaldamento(r1.entry, { load: 60, reps: 5 }, NOW);
  const r3 = addRiscaldamento(r1.entry, { load: 80, reps: 3 }, NOW);
  const out = r3.entry;
  assert.equal(out.sets.length, 6);
  assert.deepEqual(out.sets.slice(0, 3).map((s) => [s.warmup, s.load]), [[true, 40], [true, 60], [true, 80]]);
  assert.deepEqual(out.sets.slice(3).map((s) => s.id), lavoroPrima, 'le serie di lavoro sono le stesse, nello stesso ordine');
  assert.ok(out.sets.slice(3).every((s) => !s.warmup));
  const u = unitaSerie(out);
  assert.equal(u.filter((x) => x.warmup).length, 3);
  assert.equal(u.filter((x) => !x.warmup).length, 3, 'le serie di lavoro restano 3');
  assert.deepEqual(conteggioSerie(out), { fatte: 0, previste: 3 });
});

test('il riscaldamento non conta mai come lavoro, nemmeno quando è fatto', () => {
  let e = newEntry(squat, { sets: 2 }, NOW);
  for (let i = 0; i < 2; i++) e = addSet(e, { load: 100, reps: 5, done: true }, NOW);
  const r = addRiscaldamento(e, { load: 40, reps: 8 }, NOW);
  const fatto = updateSet(r.entry, r.nuova.id, { done: true }, NOW);
  assert.equal(countedSets(fatto).length, 2, 'serie di lavoro svolte');
  assert.equal(conteggioSerie(fatto).fatte, 2);
  const w = { ...emptyWorkout({ date: '2026-11-24' }, NOW), entries: [fatto] };
  assert.equal(workoutSummary(w).sets, 2);
  assert.equal(workoutSummary(w).volume, 1000, 'il volume non include il riscaldamento (40 × 8)');
});

test('un riscaldamento di un lavoro unilaterale è una riga sola, senza lato', () => {
  const e = conCoppie(2);
  const { entry, nuova } = addRiscaldamento(e, { load: 8, reps: 10 }, NOW);
  const u = unitaSerie(entry);
  assert.equal(u[0].warmup, true);
  assert.equal(u[0].righe.length, 1);
  assert.equal(nuova.side, null);
  assert.equal(u.filter((x) => !x.warmup).length, 2);
});

// ---- creazione della seduta
let n = 0;
const mk = () => createRepo(memoryBackend(), { now: () => new Date(Date.UTC(2026, 10, 24, 8, 0, n++)).toISOString(), newId: (p) => `${p}_${++n}` });
const pe = (id, extra = {}) => ({ ...newPrescription(CATALOGO_MAP.get(id)), id: `pe-${id}`, ...extra });

test('una seduta dalla scheda crea le coppie Dx+Sx per le prescrizioni «per lato»', async () => {
  const repo = mk();
  const { program, version } = await repo.createProgram({ name: 'P', goal: '', sessions: [{ id: 'sa', name: 'A', order: 0, weekdays: [], exercises: [pe('bulgarian_split_squat', { sets: 3, repsMin: 8, repsMax: 8 })] }] });
  const w = await startFromProgram(repo, program.id, version.id, 'sa', { date: '2026-11-24' });
  const e = w.entries[0];
  assert.equal(e.sets.length, 6);
  assert.deepEqual(e.sets.map((s) => s.side), ['dx', 'sx', 'dx', 'sx', 'dx', 'sx']);
  assert.equal(unitaSerie(e).length, 3);
  assert.deepEqual(conteggioSerie(e), { fatte: 0, previste: 3 });
});

test('un esercizio unilaterale aggiunto a mano parte con 3 serie (Dx e Sx), un bilaterale con 3 righe', async () => {
  const repo = mk();
  const uni = await entryFor(repo, bulgaro, null, NOW);
  assert.equal(uni.sets.length, 6);
  assert.equal(unitaSerie(uni).length, 3);
  const bil = await entryFor(repo, squat, null, NOW);
  assert.equal(bil.sets.length, 3);
});

test('il volume svolto non cambia: una serie Dx+Sx vale una serie per lato, come prima', () => {
  let e = conCoppie(3);
  e = segna(e, e.sets.map((s) => s.id));
  const w = { ...emptyWorkout({ date: '2026-11-23' }, NOW), status: 'completata', entries: [e] };
  const v = volumeSvolto([w], new Map([[bulgaro.id, bulgaro]]), '2026-11-23');
  assert.equal(v.serie, 3, '3 serie per lato (6 righe)');
});
