// Programmazione adattiva a livello di archivio: variazioni motivate, schede precedenti, backup e uno scenario di 8 settimane.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { startFromProgram } from '../public/js/data/sessione.js';
import { emptyWorkout, newEntry, addSet, finishWorkout } from '../public/js/core/workout.js';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { valutaEsercizio, applicaVariazioni } from '../public/js/core/progressione.js';
import { faseDelGiorno } from '../public/js/core/fase.js';
import { newPrescription } from '../public/js/core/programs.js';
import { volumeSvolto } from '../public/js/core/volume.js';
import { setsToCsv } from '../public/js/core/backup.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let n = 0, t = 0;
const mk = () => createRepo(memoryBackend(), { now: () => new Date(Date.UTC(2026, 9, 1, 8, 0, t++)).toISOString(), newId: (p) => `${p}_${++n}` });
const pe = (id, extra = {}) => ({ ...newPrescription(CATALOGO_MAP.get(id)), id: `pe-${id}`, ...extra });
const giorno = (base, d) => { const x = new Date(`${base}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };

async function seduta(repo, prog, version, data, carico, { reps = 6, rpe = 8, serie = 3, warm = false } = {}) {
  const at = `${data}T10:00:00.000Z`;
  let w = emptyWorkout({ date: data, name: 'A', source: { programId: prog.id, versionId: version.id, sessionId: 'sa' } }, at);
  let e = newEntry(CATALOGO_MAP.get('back_squat'), version.sessions[0].exercises[0], at);
  if (warm) e = addSet(e, { load: 40, reps: 5, done: true, warmup: true }, at);
  for (let i = 0; i < serie; i++) e = addSet(e, { load: carico, reps, rpe, done: true, doneAt: at }, at);
  return repo.saveWorkout(finishWorkout({ ...w, entries: [e], sessionRpe: 7, durationMin: 50 }, 'completata', at));
}

test('variazione applicata: versione nuova con registro del perché, versione precedente e sedute già svolte intatte', async () => {
  const repo = mk();
  const { program, version } = await repo.createProgram({ name: 'P', goal: '', sessions: [{ id: 'sa', name: 'A', order: 0, weekdays: [], exercises: [pe('back_squat', { sets: 4, repsMin: 3, repsMax: 6, rpe: 8 }), pe('db_bench_press')] }] });
  await repo.setCurrentProgram(program.id);
  for (const d of ['2026-10-05', '2026-10-12']) await seduta(repo, program, version, d, 100);
  const prima = JSON.stringify(await repo.listWorkouts());
  const versionePrima = JSON.stringify(await repo.getVersion(version.id));
  const exMap = new Map(CATALOGO.map((e) => [e.id, e]));
  const res = applicaVariazioni(version, [{ tipo: 'sostituisci', peId: 'pe-back_squat', aExerciseId: 'front_squat', motivoId: 'stallo', motivo: 'Quattro sedute ferme a 100 kg' }], exMap, '2026-11-01T10:00:00.000Z');
  assert.equal(res.ok, true);
  const nuova = await repo.saveProgramVersion(program.id, { sessions: res.sessions, note: 'Variazione motivata', origin: 'progressione', changeLog: res.changeLog });
  assert.equal(nuova.number, 2);
  assert.equal(nuova.origin, 'progressione');
  assert.equal(nuova.changeLog[0].motivoId, 'stallo');
  assert.equal(nuova.sessions[0].exercises[0].exerciseId, 'front_squat');
  assert.equal(JSON.stringify(await repo.getVersion(version.id)), versionePrima, 'la versione precedente non cambia');
  assert.equal(JSON.stringify(await repo.listWorkouts()), prima, 'le sedute già svolte (e le loro prescrizioni copiate) restano identiche, byte per byte');
  const p = await repo.getProgram(program.id);
  assert.equal(p.activeVersionId, nuova.id);
  assert.equal(p.versions.length, 2);
  // le sedute già svolte restano legate alla versione 1
  assert.ok((await repo.listWorkouts()).every((w) => w.source.versionId === version.id));
});

test('una scheda scritta prima della 0.6 (unilaterale senza «per lato») crea lo stesso numero di righe di prima', async () => {
  const repo = mk();
  const vecchia = { id: 'pe-v', exerciseId: 'bulgarian_split_squat', sets: 3, repsMin: 5, repsMax: 8, rpe: null, restSec: null, intent: '', loadCriterion: '', note: '', progression: '', rationale: '', alternatives: [] };
  const { program, version } = await repo.createProgram({ name: 'Vecchia', goal: '', sessions: [{ id: 'sa', name: 'A', order: 0, weekdays: [], exercises: [vecchia] }] });
  const w = await startFromProgram(repo, program.id, version.id, 'sa', { date: '2026-10-12' });
  assert.equal(w.entries[0].sets.length, 3, 'tre righe, come prima');
  assert.deepEqual(w.entries[0].sets.map((s) => s.side), [null, null, null]);
  // la nuova prescrizione «per lato» ne crea il doppio, alternando i lati
  const nuova = { ...vecchia, id: 'pe-n', perLato: true };
  const { program: p2, version: v2 } = await repo.createProgram({ name: 'Nuova', goal: '', sessions: [{ id: 'sb', name: 'B', order: 0, weekdays: [], exercises: [nuova] }] });
  const w2 = await startFromProgram(repo, p2.id, v2.id, 'sb', { date: '2026-10-13' });
  assert.deepEqual(w2.entries[0].sets.map((s) => s.side), ['dx', 'sx', 'dx', 'sx', 'dx', 'sx']);
});

test('la seduta ricorda che cosa è stato proposto, ma il carico di partenza resta l\'ultimo scritto (vuoto la prima volta)', async () => {
  const repo = mk();
  const { program, version } = await repo.createProgram({ name: 'P', goal: '', sessions: [{ id: 'sa', name: 'A', order: 0, weekdays: [], exercises: [pe('back_squat', { sets: 3, repsMin: 3, repsMax: 6, rpe: 8 })] }] });
  await repo.setCurrentProgram(program.id);
  await repo.saveTest({ typeId: 'forza', exerciseId: 'back_squat', reps: 1, value: 140, date: '2026-09-30' });
  // prima volta: nessun carico scritto, ma una proposta dalla prova di forza
  const w0 = await startFromProgram(repo, program.id, version.id, 'sa', { date: '2026-10-05' });
  assert.deepEqual(w0.entries[0].sets.map((s) => s.load), [null, null, null], 'nessun valore inventato');
  assert.equal(w0.entries[0].caricoProposto.formula.kg, 120);
  assert.equal(w0.entries[0].caricoProposto.riferimento.fonte, 'prova');
  // dopo due sedute buone la proposta è salire, ma il carico di partenza resta l'ultimo usato
  for (const d of ['2026-10-06', '2026-10-13']) await seduta(repo, program, version, d, 100);
  const w = await startFromProgram(repo, program.id, version.id, 'sa', { date: '2026-10-20' });
  assert.deepEqual(w.entries[0].sets.map((s) => s.load), [100, 100, 100]);
  assert.equal(w.entries[0].caricoProposto.decisione.azione, 'aumenta');
  assert.equal(w.entries[0].caricoProposto.decisione.kg, 102.5);
  assert.ok(w.entries[0].caricoProposto.decisione.motivo.length > 30);
  assert.ok(w.fase, 'la fase del calendario al momento della seduta');
});

test('backup: riscaldamento, per lato, ruolo e registro delle variazioni passano da esportazione e importazione', async () => {
  const repo = mk();
  const { program, version } = await repo.createProgram({ name: 'P', goal: '', sessions: [{ id: 'sa', name: 'A', order: 0, weekdays: [], exercises: [pe('back_squat', { ruolo: 'principale' }), pe('bulgarian_split_squat')] }] });
  await seduta(repo, program, version, '2026-10-05', 100, { warm: true });
  const res = applicaVariazioni(version, [{ tipo: 'serie', peId: 'pe-back_squat', delta: -1, motivoId: 'fase', motivo: 'Settimana di gara' }], new Map(CATALOGO.map((e) => [e.id, e])), '2026-11-01T10:00:00.000Z');
  await repo.saveProgramVersion(program.id, { sessions: res.sessions, origin: 'progressione', changeLog: res.changeLog });
  const backup = await repo.exportBackup();
  const json = JSON.parse(JSON.stringify(backup));
  const altro = mk();
  const esito = await altro.importBackup(json);
  assert.equal(esito.ok, true, JSON.stringify(esito.errors));
  const w = (await altro.listWorkouts())[0];
  assert.equal(w.entries[0].sets[0].warmup, true);
  const p = await altro.getProgram(program.id);
  assert.equal(p.versions.length, 2);
  assert.equal(p.versions[1].changeLog[0].motivo, 'Settimana di gara');
  assert.equal(p.versions[0].sessions[0].exercises[0].ruolo, 'principale');
  assert.equal(p.versions[0].sessions[0].exercises[1].perLato, true);
  // il CSV distingue il riscaldamento dalle serie di lavoro
  const csv = setsToCsv(await altro.listWorkouts()).split('\n');
  assert.ok(csv[0].includes('riscaldamento'));
  const col = csv[0].split(',').indexOf('riscaldamento');
  assert.equal(csv[1].split(',')[col], 'sì');
  assert.equal(csv[2].split(',')[col], '');
});

test('i backup dei formati precedenti si importano ancora, senza perdite', async () => {
  for (const f of ['backup-formato1.json', 'backup-formato2.json', 'backup-formato3.json']) {
    const raw = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', f), 'utf8'));
    const repo = mk();
    const esito = await repo.importBackup(raw);
    assert.equal(esito.ok, true, `${f}: ${JSON.stringify(esito.errors)}`);
    // una seduta vecchia, senza `warmup`, conta come prima: nessuna serie sparisce dai conteggi
    const ws = await repo.listWorkouts();
    const righe = ws.flatMap((w) => w.entries.flatMap((e) => e.sets.filter((s) => s.done && !s.deletedAt)));
    const exMap = new Map(CATALOGO.map((e) => [e.id, e]));
    const contate = ws.map((w) => volumeSvolto([w], exMap, w.date, w.date)).reduce((tot, v) => tot + v.serie, 0);
    if (righe.length) assert.ok(contate > 0, `${f}: le serie svolte devono contare`);
  }
});

// ---- scenario di 8 settimane: un atleta che arriva sempre al massimo della fascia
test('8 settimane: gli aumenti non sono consecutivi, non avvengono in settimana di gara e le decisioni non oscillano', () => {
  const prescrizione = pe('back_squat', { sets: 3, repsMin: 3, repsMax: 6, rpe: 8 });
  const ex = CATALOGO_MAP.get('back_squat');
  const gara = { id: 'g', type: 'torneo', title: 'Torneo', date: '2026-12-02', endDate: '2026-12-03', status: 'programmato', priority: 'A', deletedAt: null };
  let carico = 100;
  const workouts = [];
  const decisioni = [];
  const inizio = '2026-10-05'; // lunedì: una seduta a settimana
  for (let sett = 0; sett < 8; sett++) {
    const data = giorno(inizio, sett * 7);
    const at = `${data}T10:00:00.000Z`;
    const fase = faseDelGiorno({ today: data, events: [gara], workouts });
    const d = valutaEsercizio({ pe: prescrizione, ex, workouts, fase });
    decisioni.push({ data, fase: fase.fase, azione: d.azione, da: carico });
    if (d.azione === 'aumenta') carico = d.carico.a; // l'atleta accetta la proposta
    if (d.azione === 'riduci') carico = d.carico.a;
    // l'atleta fa sempre tutte le serie al massimo della fascia con RPE 8
    let w = emptyWorkout({ date: data, name: 'A', source: null }, at);
    let e = newEntry(ex, prescrizione, at);
    for (let i = 0; i < 3; i++) e = addSet(e, { load: carico, reps: 6, rpe: 8, done: true, doneAt: at }, at);
    workouts.push(finishWorkout({ ...w, entries: [e], sessionRpe: 7, durationMin: 50 }, 'completata', at));
  }
  const azioni = decisioni.map((x) => x.azione);
  // 1) mai due aumenti di seguito: dopo un aumento servono almeno 2 sedute al nuovo carico
  for (let i = 1; i < azioni.length; i++) assert.ok(!(azioni[i] === 'aumenta' && azioni[i - 1] === 'aumenta'), `aumenti consecutivi alla settimana ${i}: ${azioni.join(',')}`);
  // 2) nessun aumento quando la gara è vicina (avvicinamento, settimana di gara)
  for (const x of decisioni.filter((y) => ['avvicinamento', 'settimana-gara', 'torneo', 'dopo-torneo'].includes(y.fase))) assert.notEqual(x.azione, 'aumenta', `aumento in fase ${x.fase} il ${x.data}`);
  // 3) nessuna oscillazione aumenta/riduci
  for (let i = 1; i < azioni.length; i++) assert.ok(!(azioni[i] === 'riduci' && azioni[i - 1] === 'aumenta') && !(azioni[i] === 'aumenta' && azioni[i - 1] === 'riduci'), `oscillazione alla settimana ${i}`);
  // 4) ci sono davvero degli aumenti lontano dalla gara, e il carico è cresciuto con un passo alla volta
  assert.ok(azioni.includes('aumenta'), `nessun aumento in 8 settimane: ${azioni.join(',')}`);
  assert.ok(carico > 100 && carico <= 100 + 2.5 * 4, `carico finale ${carico}`);
});

test('sedute incomplete o saltate non fanno crescere il carico, e una seduta saltata non si recupera', () => {
  const prescrizione = pe('back_squat', { sets: 3, repsMin: 3, repsMax: 6, rpe: 8 });
  const ex = CATALOGO_MAP.get('back_squat');
  const mkW = (data, serie, stato = 'completata') => {
    const at = `${data}T10:00:00.000Z`;
    let e = newEntry(ex, prescrizione, at);
    for (let i = 0; i < 3; i++) e = addSet(e, { load: 100, reps: 6, rpe: 8, done: i < serie, doneAt: at }, at);
    return finishWorkout({ ...emptyWorkout({ date: data, name: 'A', source: null }, at), entries: [e] }, stato, at);
  };
  const parziali = [mkW('2026-10-05', 2, 'parziale'), mkW('2026-10-12', 2, 'parziale')];
  assert.notEqual(valutaEsercizio({ pe: prescrizione, ex, workouts: parziali }).azione, 'aumenta');
  const saltate = [mkW('2026-10-05', 3), mkW('2026-10-12', 0, 'saltata'), mkW('2026-10-19', 0, 'saltata')];
  const d = valutaEsercizio({ pe: prescrizione, ex, workouts: saltate });
  assert.equal(d.azione, 'dati', 'le sedute saltate non contano: resta una sola seduta svolta');
});

test('describePlan: senza ripetizioni né durata si legge «3 serie», mai «3 × ?»', async () => {
  const { describePlan } = await import('../public/js/core/programs.js');
  assert.equal(describePlan({ sets: 3 }), '3 serie');
  assert.equal(describePlan({ sets: 2, perLato: true }), '2 serie per lato');
  assert.equal(describePlan({ sets: 3, repsMin: 8, repsMax: 10 }), '3 × 8–10');
});
