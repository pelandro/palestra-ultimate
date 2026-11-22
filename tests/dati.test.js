import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { validateBackup, setsToCsv, buildBackup } from '../public/js/core/backup.js';
import { CATALOGO, mergeExercises, searchExercises, cleanVideoUrl, videoSearchUrl } from '../public/js/core/catalog.js';
import { emptyProfile, isProfileEmpty } from '../public/js/core/profile.js';
import { emptyWorkout, newEntry, addSet, finishWorkout } from '../public/js/core/workout.js';

let n = 0;
let t = 0;
const mk = () => createRepo(memoryBackend(), { now: () => new Date(Date.UTC(2026, 2, 1, 10, 0, t++)).toISOString(), newId: (p) => `${p}_${++n}` });

const sess = (id = 's1') => [{ id, name: 'Lower', order: 0, exercises: [{ id: 'pe1', exerciseId: 'back_squat', sets: 3, repsMin: 3, repsMax: 5 }] }];

test('catalogo: ID unici, riferimenti validi, nessun link video non curato', () => {
  const ids = new Set(CATALOGO.map((e) => e.id));
  assert.equal(ids.size, CATALOGO.length);
  for (const e of CATALOGO) {
    for (const k of ['regress', 'progress', 'equivalents']) for (const r of e[k]) assert.ok(ids.has(r), `${e.id}.${k} → ${r}`);
    assert.ok(e.instructions.length > 20, e.id);
    for (const v of e.videos) assert.ok(cleanVideoUrl(v.url) && v.verifiedAt, `${e.id}: ogni video deve avere data di verifica`);
  }
});

test('profilo: parte vuoto, la modifica lascia uno storico', async () => {
  const r = mk();
  assert.ok(isProfileEmpty(await r.getProfile()));
  const res = await r.saveProfile({ eta: 30 });
  assert.equal(res.changes.length, 1);
  assert.equal((await r.saveProfile({ eta: 30 })).changes.length, 0); // nessuna modifica, nessuna riga di storico
  await r.saveProfile({ eta: 31 });
  const h = await r.profileHistory();
  assert.equal(h.length, 2);
  assert.equal((await r.getProfile()).eta, 31);
});

test('esercizi: personali, override dei link, archiviazione', async () => {
  const r = mk();
  const mine = await r.saveCustomExercise({ name: 'Mio esercizio', categoria: 'forza', pattern: 'squat', measure: 'kg_reps' });
  let list = await r.listExercises();
  assert.equal(list.length, CATALOGO.length + 1);
  assert.equal(list.find((e) => e.id === mine.id).source, 'personale');
  await r.saveOverride('back_squat', { videos: [{ url: 'https://example.com/v', label: 'Prova', verifiedAt: '2026-03-01' }] });
  assert.equal((await r.getExercise('back_squat')).videos.length, 1);
  await r.setArchived('back_squat', true);
  list = await r.listExercises();
  assert.ok(!list.some((e) => e.id === 'back_squat'));
  assert.ok((await r.listExercises({ withArchived: true })).some((e) => e.id === 'back_squat'));
});

test('schede: la versione usata non si sovrascrive, quella mai usata sì', async () => {
  const r = mk();
  const { program, version } = await r.createProgram({ name: 'Blocco 1', sessions: sess() });
  await r.saveProgramVersion(program.id, { sessions: sess('s2') });
  let p = await r.getProgram(program.id);
  assert.equal(p.versions.length, 1); // mai usata: aggiornata sul posto
  assert.equal(p.active.sessions[0].id, 's2');
  const w = emptyWorkout({ date: '2026-03-02', source: { programId: program.id, versionId: version.id, sessionId: 's2' } }, '2026-03-02T10:00:00Z');
  await r.saveWorkout(w);
  await r.saveProgramVersion(program.id, { sessions: sess('s3') });
  p = await r.getProgram(program.id);
  assert.equal(p.versions.length, 2);
  assert.equal(p.versions[0].sessions[0].id, 's2'); // la vecchia resta intatta
  assert.equal(p.active.number, 2);
});

test('backup: esporta e ripristina senza perdere nulla', async () => {
  const a = mk();
  const { program } = await a.createProgram({ name: 'Blocco', sessions: sess() });
  let w = emptyWorkout({ date: '2026-03-02', name: 'Lower' }, '2026-03-02T10:00:00.000Z');
  const e = addSet(newEntry({ id: 'back_squat', name: 'Back squat', measure: 'kg_reps' }, { sets: 3 }, '2026-03-02T10:00:00.000Z'), { load: 80, reps: 5, done: true }, '2026-03-02T10:00:00.000Z');
  w = finishWorkout({ ...w, entries: [e] }, 'completata', '2026-03-02T11:00:00.000Z');
  await a.saveWorkout(w);
  await a.saveProfile({ eta: 30 });
  const file = JSON.parse(JSON.stringify(await a.exportBackup()));
  const b = mk();
  const res = await b.importBackup(file);
  assert.ok(res.ok);
  assert.equal((await b.listWorkouts()).length, 1);
  assert.equal((await b.getProgram(program.id)).name, 'Blocco');
  assert.equal((await b.getProfile()).eta, 30);
  assert.deepEqual((await b.exportBackup()).data, file.data);
});

test('backup non valido: nessuna modifica ai dati esistenti', async () => {
  const r = mk();
  await r.createProgram({ name: 'Resta qui', sessions: sess() });
  const bad = { app: 'altra-app', formato: 1, data: { workouts: [{ id: 'w', date: 'ieri', status: 'boh', entries: [] }] } };
  const res = await r.importBackup(bad);
  assert.equal(res.ok, false);
  assert.ok(res.errors.length >= 2);
  assert.equal((await r.listPrograms()).length, 1);
});

test('validazione backup: formato futuro, duplicati, strutture rotte', () => {
  const base = (data, extra = {}) => ({ app: 'palestra-ultimate', formato: 1, data, ...extra });
  assert.equal(validateBackup(null).ok, false);
  assert.equal(validateBackup(base({}, { formato: 99 })).ok, false);
  assert.equal(validateBackup(base({ programs: [{ id: 'a' }, { id: 'a' }] })).ok, false);
  assert.equal(validateBackup(base({ programs: 'x' })).ok, false);
  assert.equal(validateBackup(base({ workouts: [{ id: 'w', date: '2026-03-02', status: 'completata', entries: [{ sets: 'no' }] }] })).ok, false);
  assert.equal(validateBackup(base({})).ok, true);
  const empty = buildBackup({}, '2026-03-01T00:00:00Z');
  assert.ok(validateBackup(empty).ok);
});

test('CSV: una riga per serie, virgolette corrette, serie tolte escluse', () => {
  const w = { date: '2026-03-02', name: 'Lower, A', status: 'completata', entries: [{ exerciseName: 'Back "squat"', sets: [
    { load: 80, reps: 5, done: true, deletedAt: null, side: null, rpe: 7, flag: false, note: '' },
    { load: 90, reps: 5, done: true, deletedAt: 'x' },
  ] }] };
  const csv = setsToCsv([w]).trim().split('\n');
  assert.equal(csv.length, 2);
  assert.match(csv[1], /^2026-03-02,"Lower, A",completata,"Back ""squat""",1,,80,5,,7,sì/);
});

test('ricerca esercizi: ignora maiuscole e accenti; link video solo https', () => {
  const list = mergeExercises(CATALOGO, []);
  assert.ok(searchExercises(list, 'mobilita').some((e) => e.categoria === 'mobilita'));
  assert.ok(searchExercises(list, 'ROMANIAN').some((e) => e.id === 'rdl'));
  assert.equal(searchExercises(list, 'zzzz').length, 0);
  assert.equal(cleanVideoUrl('javascript:alert(1)'), null);
  assert.equal(cleanVideoUrl('http://example.com'), null);
  assert.equal(cleanVideoUrl('https://youtu.be/abc'), 'https://youtu.be/abc');
  assert.match(videoSearchUrl({ name: 'Back squat' }), /^https:\/\/www\.youtube\.com\/results\?search_query=Back%20squat/);
});

test('impostazioni predefinite e profilo vuoto senza valori inventati', async () => {
  const r = mk();
  const s = await r.getSettings();
  assert.equal(s.effort, 'rpe');
  assert.equal(s.lastBackupAt, null);
  assert.equal(emptyProfile().eta, '');
});
