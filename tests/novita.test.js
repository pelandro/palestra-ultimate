// Test della logica aggiunta nel restyling: attività, test atletici, programmazione, carico,
// tendenze, suggerimenti, compatibilità dei dati.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { newEvent, validateEvent, eventDays, eventLoad, eventsOn, normalizeEvent } from '../public/js/core/eventi.js';
import { TIPI_TEST, seriesKey, seriesOf, bestOf, lastChange, formatTestValue, validateTestResult } from '../public/js/core/testAtletici.js';
import { occurrences, resolvePlan, adherence, nextPlanned, versionAt, inPeriod } from '../public/js/core/pianificazione.js';
import { weeklyLoad, workoutLoad } from '../public/js/core/carico.js';
import { exerciseTrend, workoutRecords } from '../public/js/core/tendenze.js';
import { buildSuggestions } from '../public/js/core/suggerimenti.js';
import { migrateBackup, validateBackup, FORMATO } from '../public/js/core/backup.js';
import { isoWeekday, addDays } from '../public/js/core/dates.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let n = 0;
let t = 0;
const mk = () => createRepo(memoryBackend(), { now: () => new Date(Date.UTC(2026, 9, 1, 8, 0, t++)).toISOString(), newId: (p) => `${p}_${++n}` });
const T0 = '2026-10-01T08:00:00.000Z';

test('date: giorno della settimana all\'italiana', () => {
  assert.equal(isoWeekday('2026-10-05'), 1); // lunedì
  assert.equal(isoWeekday('2026-10-11'), 7); // domenica
});

test('attività: torneo di più giorni, carico solo se registrato', () => {
  const e = newEvent({ type: 'torneo', title: 'Nazionali', date: '2026-10-10', endDate: '2026-10-11', gamesPlanned: 6 }, T0);
  assert.deepEqual(eventDays(e), ['2026-10-10', '2026-10-11']);
  assert.deepEqual(validateEvent(e), []);
  assert.equal(eventLoad(e), null); // programmato: nessun carico
  const done = { ...e, status: 'svolto', actual: { durationMin: 300, rpe: 7 } };
  assert.equal(eventLoad(done), 2100);
  assert.equal(eventsOn([done], '2026-10-11').length, 1);
  assert.equal(eventsOn([{ ...done, deletedAt: 'x' }], '2026-10-11').length, 0);
});

test('attività: gli allenamenti durano un giorno, gli errori sono spiegati', () => {
  const e = normalizeEvent({ type: 'ultimate', date: '2026-10-10', endDate: '2026-10-12', status: 'programmato' });
  assert.equal(e.endDate, '2026-10-10');
  const bad = normalizeEvent({ type: 'boh', date: 'ieri', status: 'x', time: '25:00', actual: { rpe: 12 } });
  const errs = validateEvent(bad);
  assert.ok(errs.length >= 4);
});

test('test atletici: confronto solo tra serie omogenee, protocollo diverso segnalato', () => {
  const cmj = TIPI_TEST.find((x) => x.id === 'cmj');
  const s10 = TIPI_TEST.find((x) => x.id === 'sprint_10');
  const r = (id, date, value, extra = {}) => ({ id, typeId: 'cmj', date, value, createdAt: date, protocol: 'mani sui fianchi', ...extra });
  const all = [r('a', '2026-01-01', 40), r('b', '2026-02-01', 42), r('c', '2026-03-01', 41, { protocol: 'braccia libere' }), r('d', '2026-03-02', 30, { typeId: 'sprint_10' })];
  const s = seriesOf(all, seriesKey(all[0]));
  assert.equal(s.length, 3);
  assert.equal(bestOf(s, cmj.better).value, 42);
  const ch = lastChange(s, cmj.better);
  assert.equal(ch.delta, -1);
  assert.equal(ch.improved, null);
  assert.equal(ch.protocolDiffers, true);
  // per i tempi «meno è meglio»
  const sp = [{ value: 1.9, protocol: 'video', date: 'a', createdAt: 'a' }, { value: 1.85, protocol: 'video', date: 'b', createdAt: 'b' }];
  assert.equal(lastChange(sp, s10.better).improved, true);
  assert.equal(formatTestValue(1.854, s10), '1,85 s');
  // lati separati
  assert.notEqual(seriesKey({ typeId: 'cod_505', side: 'dx' }), seriesKey({ typeId: 'cod_505', side: 'sx' }));
  assert.ok(validateTestResult({ typeId: 'cod_505', date: '2026-01-01', value: 2.4 }, TIPI_TEST).some((e) => e.includes('lato')));
  assert.ok(validateTestResult({ typeId: 'forza', date: '2026-01-01', value: 100 }, TIPI_TEST).some((e) => e.includes('esercizio')));
});

const prog = (extra = {}) => ({
  id: 'p', name: 'Blocco', planPeriods: [{ start: '2026-10-05', end: null }],
  versions: [{ id: 'v1', number: 1, createdAt: '2026-10-01T00:00:00Z', sessions: [{ id: 'a', name: 'A', weekdays: [1] }, { id: 'b', name: 'B', weekdays: [4] }] }],
  ...extra,
});
const wk = (id, date, status, sessionId, extra = {}) => ({ id, date, status, startedAt: date + 'T10', entries: [], source: { programId: 'p', sessionId }, ...extra });

test('programmazione: sedute previste solo nei giorni e nei periodi scelti', () => {
  const occ = occurrences([prog()], '2026-10-01', '2026-10-18');
  assert.deepEqual(occ.map((o) => `${o.date}:${o.sessionId}`), ['2026-10-05:a', '2026-10-08:b', '2026-10-12:a', '2026-10-15:b']);
  assert.equal(inPeriod([{ start: '2026-10-05', end: '2026-10-10' }], '2026-10-11'), false);
  const v = versionAt([{ id: 'v1', number: 1, createdAt: '2026-10-01T00:00' }, { id: 'v2', number: 2, createdAt: '2026-10-10T00:00' }], '2026-10-09');
  assert.equal(v.id, 'v1');
});

test('programmazione: esiti, spostamenti, saltate e costanza senza arretrati', () => {
  const occ = occurrences([prog()], '2026-10-05', '2026-10-25');
  const ws = [
    wk('w1', '2026-10-05', 'completata', 'a'),
    wk('w2', '2026-10-08', 'saltata', 'b', { skipReason: 'impegni' }),
    wk('w3', '2026-10-12', 'spostata', 'a', { movedTo: '2026-10-13' }),
    wk('w4', '2026-10-13', 'parziale', 'a'),
    wk('w5', '2026-10-17', 'completata', 'b'), // extra: non previsto quel giorno
    wk('w6', '2026-10-19', 'annullata', 'a'),
  ];
  const { items, extra } = resolvePlan(occ, ws, '2026-10-20');
  const st = Object.fromEntries(items.map((o) => [`${o.date}:${o.sessionId}${o.movedFrom ? '*' : ''}`, o.status]));
  assert.equal(st['2026-10-05:a'], 'completata');
  assert.equal(st['2026-10-08:b'], 'saltata');
  assert.equal(st['2026-10-12:a'], 'spostata');
  assert.equal(st['2026-10-13:a*'], 'parziale');
  assert.equal(st['2026-10-15:b'], 'non_registrata');
  assert.equal(st['2026-10-19:a'], 'non_registrata'); // la seduta annullata non vale come esito
  assert.equal(st['2026-10-22:b'], 'programmata');
  assert.deepEqual(extra.map((w) => w.id), ['w5']);
  const a = adherence(items, '2026-10-05', '2026-10-25', '2026-10-20');
  assert.deepEqual([a.planned, a.completed, a.partial, a.skipped, a.missing], [5, 1, 1, 1, 2]);
  assert.equal(a.pct, 40);
  // la prossima è una sola: niente recupero delle mancate
  assert.equal(nextPlanned(items, '2026-10-20').date, '2026-10-22');
});

test('carico: solo RPE × minuti registrati, quelli mancanti contati a parte', () => {
  const ws = [
    { id: 'a', date: '2026-10-05', status: 'completata', sessionRpe: 7, durationMin: 60, entries: [] },
    { id: 'b', date: '2026-10-06', status: 'completata', sessionRpe: null, durationMin: 50, entries: [] },
    { id: 'c', date: '2026-10-07', status: 'saltata', sessionRpe: 9, durationMin: 60, entries: [] },
  ];
  assert.equal(workoutLoad(ws[0]), 420);
  assert.equal(workoutLoad(ws[2]), null);
  const ev = [{ ...newEvent({ type: 'torneo', date: '2026-10-10', endDate: '2026-10-11' }, T0), status: 'svolto', actual: { durationMin: 200, rpe: 8 } },
    { ...newEvent({ type: 'ultimate', date: '2026-10-08' }, T0), status: 'svolto', actual: null }];
  const w = weeklyLoad(ws, ev, '2026-10-05', '2026-10-11');
  assert.equal(w.length, 1);
  assert.deepEqual([w[0].gym, w[0].gymMissing, w[0].sport, w[0].sportMissing], [420, 1, 1600, 1]);
});

test('tendenze: servono almeno 4 sedute; record solo rispetto al passato', () => {
  const p = (date, top) => ({ date, topLoad: top, e1rm: null, totalReps: 10 });
  assert.equal(exerciseTrend([p('2026-09-07', 80), p('2026-09-14', 82), p('2026-09-21', 84)], 'kg_reps'), null);
  const crescente = [80, 80, 82.5, 82.5, 85, 85, 87.5, 87.5].map((kg, i) => p(addDays('2026-08-03', i * 7), kg));
  const tr = exerciseTrend(crescente, 'kg_reps');
  assert.equal(tr.kind, 'miglioramento');
  assert.ok(tr.deltaPct > 9 && tr.deltaPct < 12, `${tr.deltaPct}%: dall'inizio alla fine della retta`);
  // una sola seduta storta alla fine non trasforma un miglioramento in un calo
  assert.notEqual(exerciseTrend([...crescente, p('2026-09-28', 75)], 'kg_reps').kind, 'calo');
  const set = (load) => ({ load, reps: 5, done: true });
  const ws = [
    { id: '1', date: '2026-10-01', startedAt: 'x', status: 'completata', entries: [{ exerciseId: 'sq', exerciseName: 'Squat', sets: [set(80)] }] },
    { id: '2', date: '2026-10-05', startedAt: 'x', status: 'completata', entries: [{ exerciseId: 'sq', exerciseName: 'Squat', sets: [set(85)] }, { exerciseId: 'rdl', exerciseName: 'RDL', sets: [set(60)] }] },
  ];
  assert.deepEqual(workoutRecords(ws, ws[0]), []); // primo carico: nessun confronto, nessun record
  assert.deepEqual(workoutRecords(ws, ws[1]).map((r) => [r.exerciseId, r.load, r.prev]), [['sq', 85, 80]]);
});

test('suggerimenti: solo proposte motivate, mai regole rigide, chiudibili', () => {
  const plan = [{ key: 'p|a|2026-10-09', date: '2026-10-09', sessionName: 'A', status: 'programmata' }];
  const gara = { ...newEvent({ type: 'torneo', title: 'Nazionali', date: '2026-10-10', endDate: '2026-10-11' }, T0) };
  const s = buildSuggestions({ today: '2026-10-08', plan, events: [gara], workouts: [] });
  const g = s.find((x) => x.id.startsWith('gara:'));
  assert.ok(g);
  assert.match(g.text, /Valuta/);
  assert.ok(g.why && g.uncertainty);
  assert.ok(!/non fare|vietat|niente palestra/i.test(g.text + g.why));
  assert.ok(g.actions.every((a) => ['occ-open', 'occ-move', 'occ-skip', 'nav', 'settimana'].includes(a.kind)));
  const s2 = buildSuggestions({ today: '2026-10-08', plan, events: [gara], workouts: [], dismissed: [g.id] });
  assert.ok(!s2.some((x) => x.id === g.id));
});

test('repo: periodi della scheda attuale, sedute saltate/spostate annullabili, riapertura sicura', async () => {
  const r = mk();
  const sessions = [{ id: 'a', name: 'A', order: 0, weekdays: [1, 4], exercises: [{ id: 'pe', exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 5 }] }];
  const { program } = await r.createProgram({ name: 'Uno', sessions });
  const { program: p2 } = await r.createProgram({ name: 'Due', sessions });
  await r.setCurrentProgram(program.id, '2026-10-05');
  await r.setCurrentProgram(p2.id, '2026-10-20');
  const all = await r.listProgramsFull();
  assert.deepEqual(all.find((x) => x.id === program.id).planPeriods, [{ start: '2026-10-05', end: '2026-10-19' }]);
  assert.deepEqual(all.find((x) => x.id === p2.id).planPeriods, [{ start: '2026-10-20', end: null }]);
  const occ = { date: '2026-10-22', programId: p2.id, versionId: 'v', sessionId: 'a', sessionName: 'A' };
  const sk = await r.skipOccurrence(occ, 'impegni');
  assert.equal(sk.status, 'saltata');
  assert.equal(sk.skipReason, 'impegni');
  await r.cancelWorkout(sk.id);
  assert.equal((await r.getWorkout(sk.id)).status, 'annullata');
  assert.equal((await r.restoreWorkout(sk.id)).status, 'saltata');
  const mv = await r.moveOccurrence(occ, '2026-10-23');
  assert.equal(mv.movedTo, '2026-10-23');
  // riapertura: mai due sedute in corso
  const w1 = await r.saveWorkout({ id: 'w1', date: '2026-10-21', status: 'completata', startedAt: 'x', entries: [] });
  await r.saveWorkout({ id: 'w2', date: '2026-10-22', status: 'in_corso', startedAt: 'y', entries: [] });
  await assert.rejects(() => r.reopenWorkout(w1.id));
});

test('repo: attività e test con cancellazione recuperabile', async () => {
  const r = mk();
  const ev = await r.saveEvent({ type: 'torneo', title: 'Coppa', date: '2026-11-01', endDate: '2026-11-02', gamesPlanned: 5 });
  await assert.rejects(() => r.saveEvent({ type: 'torneo', date: '2026-11-03', endDate: '2026-11-01', status: 'programmato' }));
  await r.saveEvent({ id: ev.id, status: 'svolto', actual: { durationMin: 240, rpe: 7, games: 5 } });
  assert.equal((await r.getEvent(ev.id)).actual.games, 5);
  await r.deleteEvent(ev.id);
  assert.equal((await r.listEvents()).length, 0);
  await r.restoreEvent(ev.id);
  assert.equal((await r.listEvents()).length, 1);
  const tr = await r.saveTest({ typeId: 'cmj', date: '2026-11-05', value: 41.5, protocol: 'mani sui fianchi' });
  await assert.rejects(() => r.saveTest({ typeId: 'cmj', date: '2026-11-05', value: -3 }));
  await r.deleteTest(tr.id);
  assert.equal((await r.listTests()).length, 0);
  await r.restoreTest(tr.id);
  assert.equal((await r.listTests())[0].value, 41.5);
  const ct = await r.saveCustomTestType({ label: 'Yo-yo', unit: 'm', better: 'higher' });
  assert.ok((await r.testTypes()).some((x) => x.id === ct.id && x.custom));
});

test('compatibilità: un backup del formato 1 (app v0.1) si importa senza perdere nulla', async () => {
  const old = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'backup-formato1.json'), 'utf8'));
  assert.equal(old.formato, 1);
  const mig = migrateBackup(old);
  assert.equal(mig.formato, FORMATO);
  assert.ok(validateBackup(mig).ok);
  const r = mk();
  const res = await r.importBackup(old);
  assert.ok(res.ok, res.errors?.join(' '));
  const dump = (await r.exportBackup()).data;
  for (const k of Object.keys(old.data)) assert.deepEqual(dump[k].sort((a, b) => a.id.localeCompare(b.id)), [...old.data[k]].sort((a, b) => a.id.localeCompare(b.id)), `archivio ${k}`);
  assert.deepEqual(dump.events, []);
  assert.deepEqual(dump.tests, []);
  // revisioni e serie tolte intatte
  const w = dump.workouts.find((x) => x.entries[0]?.sets.some((s) => s.revisions.length));
  assert.ok(w);
  assert.ok(w.entries[0].sets.some((s) => s.deletedAt));
  const s = await r.getSettings();
  assert.equal(s.theme, 'chiaro');
  assert.equal(s.restDefaultSec, 90); // nuove impostazioni con valore predefinito
  // le schede del formato 1 non hanno periodi: nessuna seduta prevista inventata
  const progs = await r.listProgramsFull();
  assert.deepEqual(occurrences(progs, '2026-10-01', '2026-12-31'), []);
});

// Seduta unica ripetuta in più giorni (caso comune): spostamenti e salti non devono confondersi.
const progAW = () => ({ id: 'p', name: 'Uno', planPeriods: [{ start: '2026-10-05', end: null }], versions: [{ id: 'v1', number: 1, createdAt: '2026-10-01T00:00:00Z', sessions: [{ id: 'a', name: 'A', weekdays: [1, 3] }] }] });

test('pianificazione: spostare su un giorno già occupato tiene separate le due sedute', () => {
  const occ = occurrences([progAW()], '2026-10-05', '2026-10-07'); // lun 5 e mer 7
  const mv = wk('m1', '2026-10-05', 'spostata', 'a', { movedTo: '2026-10-07', plannedDate: '2026-10-05' });
  // salto SOLO la seduta spostata (prevista lunedì, ora mercoledì)
  const sk = wk('s1', '2026-10-07', 'saltata', 'a', { plannedDate: '2026-10-05' });
  const { items } = resolvePlan(occ, [mv, sk], '2026-10-10');
  const mer = items.filter((o) => o.date === '2026-10-07');
  assert.equal(mer.length, 2);
  assert.equal(new Set(mer.map((o) => o.key)).size, 2, 'chiavi distinte');
  assert.deepEqual(mer.map((o) => o.status).sort(), ['non_registrata', 'saltata']);
  assert.equal(mer.find((o) => o.status === 'saltata').movedFrom, '2026-10-05');
});

test('pianificazione: saltare la seduta già prevista non tocca quella spostata', () => {
  const occ = occurrences([progAW()], '2026-10-05', '2026-10-07');
  const mv = wk('m1', '2026-10-05', 'spostata', 'a', { movedTo: '2026-10-07', plannedDate: '2026-10-05' });
  const sk = wk('s1', '2026-10-07', 'saltata', 'a', { plannedDate: '2026-10-07' });
  const { items } = resolvePlan(occ, [mv, sk], '2026-10-10');
  const mer = items.filter((o) => o.date === '2026-10-07');
  assert.equal(mer.find((o) => !o.movedFrom).status, 'saltata');
  assert.equal(mer.find((o) => o.movedFrom).status, 'non_registrata');
});

test('pianificazione: spostare di nuovo vale l\'ultimo spostamento, senza righe orfane', () => {
  const occ = occurrences([progAW()], '2026-10-05', '2026-10-12');
  const mv1 = wk('m1', '2026-10-05', 'spostata', 'a', { movedTo: '2026-10-06', plannedDate: '2026-10-05', updatedAt: '2026-10-04T10:00:00Z' });
  const mv2 = wk('m2', '2026-10-05', 'spostata', 'a', { movedTo: '2026-10-09', plannedDate: '2026-10-05', updatedAt: '2026-10-04T11:00:00Z' });
  const { items } = resolvePlan(occ, [mv1, mv2], '2026-10-12');
  assert.equal(items.filter((o) => o.movedFrom === '2026-10-05').length, 1);
  assert.equal(items.find((o) => o.movedFrom === '2026-10-05').date, '2026-10-09');
  assert.equal(items.find((o) => o.date === '2026-10-05').recordId, 'm2');
});

test('pianificazione: una seduta svolta non viene «presa» da una saltata nello stesso giorno', () => {
  const occ = occurrences([progAW()], '2026-10-05', '2026-10-07');
  const mv = wk('m1', '2026-10-05', 'spostata', 'a', { movedTo: '2026-10-07', plannedDate: '2026-10-05' });
  const sk = wk('s1', '2026-10-07', 'saltata', 'a', { plannedDate: '2026-10-07' });
  const done = wk('d1', '2026-10-07', 'completata', 'a');
  const { items } = resolvePlan(occ, [mv, sk, done], '2026-10-10');
  const mer = items.filter((o) => o.date === '2026-10-07');
  assert.equal(mer.find((o) => !o.movedFrom).status, 'saltata');
  assert.equal(mer.find((o) => o.movedFrom).status, 'completata');
});

// Ripetizioni: nessun limite alla registrazione (il tetto di 10 vale solo per la stima del massimale)
import { validateTestResult as valTest, TIPI_TEST as TIPI } from '../public/js/core/testAtletici.js';
import { exerciseHistory as storia, personalRecords as record, e1rm as stima } from '../public/js/core/calc.js';
import { metricOf } from '../public/js/core/tendenze.js';

test('test di forza: fino a 50 ripetizioni; ripetizioni massime a corpo libero', () => {
  const base = { date: '2026-10-05', exerciseId: 'pull_up' };
  assert.deepEqual(valTest({ ...base, typeId: 'forza', value: 20, reps: 12 }, TIPI), []);
  assert.deepEqual(valTest({ ...base, typeId: 'forza', value: 20, reps: 30 }, TIPI), []);
  assert.ok(valTest({ ...base, typeId: 'forza', value: 20, reps: 51 }, TIPI).some((e) => e.includes('1 a 50')));
  assert.deepEqual(valTest({ ...base, typeId: 'max_reps', value: 12 }, TIPI), []); // 12 trazioni, nessun carico né ripetizioni da indicare
  assert.ok(valTest({ ...base, typeId: 'max_reps', value: 12.5 }, TIPI).length > 0);
  assert.ok(valTest({ date: base.date, typeId: 'max_reps', value: 12 }, TIPI).some((e) => e.includes('esercizio')));
});

test('trazioni a corpo libero: 12 ripetizioni sono un record, la stima del massimale resta limitata a 10', () => {
  const set = (load, reps) => ({ id: 's' + reps + load, load, reps, done: true, deletedAt: null });
  const ws = [
    { id: 'a', date: '2026-10-01', status: 'completata', startedAt: 'x', entries: [{ exerciseId: 'pull_up', skipped: false, sets: [set(0, 9), set(0, 8)] }] },
    { id: 'b', date: '2026-10-08', status: 'completata', startedAt: 'x', entries: [{ exerciseId: 'pull_up', skipped: false, sets: [set(null, 12), set(0, 10)] }] },
  ];
  const h = storia(ws, 'pull_up');
  assert.deepEqual(h.map((p) => [p.maxSetReps, p.bwMaxReps, p.topLoad, p.e1rm]), [[9, 9, null, null], [12, 12, null, null]]);
  assert.deepEqual(record(ws, 'pull_up').maxReps, { reps: 12, date: '2026-10-08' });
  assert.equal(metricOf(h[1], 'kg_reps').v, 12);
  assert.equal(metricOf(h[1], 'kg_reps').label, 'ripetizioni nella serie migliore');
  // con carico oltre 10 ripetizioni: registrate e nel volume, ma senza stima del massimale
  assert.equal(stima(40, 12), null);
  assert.equal(stima(40, 10), 53.3);
});

// Peso corporeo automatico (trazioni): senza carico indicato vale il peso del profilo
import { autoBodyweightPatch, newEntry as nuovaRiga } from '../public/js/core/workout.js';
import { CATALOGO as CAT } from '../public/js/core/catalog.js';
import { isBodyweightSet } from '../public/js/core/calc.js';

test('peso corporeo: le trazioni lo usano se non si indica un carico', () => {
  const trazioni = CAT.find((e) => e.id === 'pull_up');
  assert.equal(trazioni.pesoCorporeo, true);
  assert.equal(CAT.find((e) => e.id === 'back_squat').pesoCorporeo, false);
  const riga = nuovaRiga(trazioni, null, '2026-10-01T10:00:00Z');
  assert.equal(riga.usesBodyweight, true);
  assert.deepEqual(autoBodyweightPatch(riga, { load: null }, 76), { load: 76, autoBodyweight: true, bodyKg: 76 });
  assert.deepEqual(autoBodyweightPatch(riga, { load: 0 }, 76), { load: 76, autoBodyweight: true, bodyKg: 76 });
  assert.deepEqual(autoBodyweightPatch(riga, { load: 86 }, 76), { bodyKg: 76 }, 'un carico scritto resta com\'è: si ricorda solo il peso di quel giorno');
  assert.deepEqual(autoBodyweightPatch(riga, { load: null }, null), {}, 'senza peso nel profilo non si inventa nulla');
  assert.deepEqual(autoBodyweightPatch(nuovaRiga(CAT.find((e) => e.id === 'back_squat'), null, 'x'), { load: null }, 76), {}, 'gli altri esercizi non cambiano');
});

test('peso corporeo automatico: conta come corpo libero per le ripetizioni e come carico vero nel volume', () => {
  const set = { id: 's', load: 76, reps: 12, done: true, deletedAt: null, autoBodyweight: true };
  assert.equal(isBodyweightSet(set), true);
  assert.equal(isBodyweightSet({ ...set, autoBodyweight: false }), false); // 76 scritto a mano è un carico
  const w = { id: 'a', date: '2026-10-01', status: 'completata', startedAt: 'x', entries: [{ exerciseId: 'pull_up', skipped: false, sets: [set] }] };
  const h = storia([w], 'pull_up');
  assert.equal(h[0].bwMaxReps, 12);
  assert.equal(h[0].volume, 76 * 12);
  assert.equal(record([w], 'pull_up').maxReps.reps, 12);
});

test('progressi: il solo peso corporeo automatico non genera schede di carico', async () => {
  // regola replicata dalla schermata: serve almeno un carico scritto dall'utente
  const conCarico = (hist) => hist.some((p) => p.sets.some((s) => s.load > 0 && !s.autoBodyweight));
  const auto = [{ sets: [{ load: 76, autoBodyweight: true }] }];
  const zavorra = [{ sets: [{ load: 76, autoBodyweight: true }, { load: 86 }] }];
  assert.equal(conCarico(auto), false);
  assert.equal(conCarico(zavorra), true);
});
