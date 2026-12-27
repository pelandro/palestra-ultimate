// Progressione, continuità degli esercizi principali, variazioni motivate, sedute incomplete o saltate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { valutaEsercizio, revisioneScheda, continuita, applicaVariazioni, seduteEsercizio, MOTIVI_VARIAZIONE } from '../public/js/core/progressione.js';
import { newPrescription } from '../public/js/core/programs.js';

const exMap = CATALOGO_MAP;
const ex = (id) => exMap.get(id);
const pe = (id, extra = {}) => ({ ...newPrescription(ex(id)), id: `pe-${id}`, ...extra });
const riga = (extra = {}) => ({ id: `s${Math.random()}`, done: true, deletedAt: null, warmup: false, load: 100, reps: 6, rpe: 8, ...extra });
const seduta = (date, exerciseId, sets, { plan, skipped = false, skipReason = '', status = 'completata' } = {}) => ({
  id: `w-${date}`, date, startedAt: `${date}T10:00:00Z`, status,
  entries: [{ exerciseId, skipped, skipReason, laterality: ex(exerciseId).laterality, measure: ex(exerciseId).measure, plan: plan || null, sets }],
});
const piano = { sets: 3, repsMin: 3, repsMax: 6, rpe: 8, restSec: 180 };
const tre = (load, extra) => [riga({ load, ...extra }), riga({ load, ...extra }), riga({ load, ...extra })];

test('una sola seduta non basta: mai un aumento dopo una volta', () => {
  const w = [seduta('2026-10-05', 'back_squat', tre(100), { plan: piano })];
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  assert.equal(d.azione, 'dati');
  assert.equal(d.carico, null);
});

test('due sedute allo stesso carico, tutte le serie al massimo della fascia e sforzo nell\'obiettivo → aumenta di un passo', () => {
  const w = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', tre(100, { reps: 6, rpe: 8 }), { plan: piano }));
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  assert.equal(d.azione, 'aumenta');
  assert.deepEqual(d.carico, { da: 100, a: 102.5 });
  assert.match(d.motivo, /2 sedute di fila/);
  assert.equal(d.dettagli.length, 2);
});

test('senza sforzo registrato l\'aumento non si propone (si chiede di registrarlo)', () => {
  const w = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', tre(100, { reps: 6, rpe: null }), { plan: piano }));
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  assert.equal(d.azione, 'mantieni');
  assert.match(d.motivo, /RPE o RIR/);
});

test('se le ripetizioni non arrivano al massimo della fascia si resta e si sale di ripetizioni', () => {
  const w = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', tre(100, { reps: 4, rpe: 8 }), { plan: piano }));
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  assert.equal(d.azione, 'mantieni');
  assert.match(d.motivo, /3–6/);
});

test('sforzo oltre l\'obiettivo per due sedute → riduci, non aumentare', () => {
  const w = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', tre(100, { reps: 6, rpe: 9.5 }), { plan: piano }));
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  assert.equal(d.azione, 'riduci');
  assert.deepEqual(d.carico, { da: 100, a: 97.5 });
});

test('ripetizioni sotto la fascia per due sedute → riduci', () => {
  const w = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', tre(100, { reps: 2, rpe: 8 }), { plan: piano }));
  assert.equal(valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w }).azione, 'riduci');
});

test('disagio segnalato nell\'ultima seduta: non si aumenta', () => {
  const w = [seduta('2026-10-05', 'back_squat', tre(100), { plan: piano }), seduta('2026-10-12', 'back_squat', [riga({ flag: true }), riga(), riga()], { plan: piano })];
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  assert.equal(d.azione, 'mantieni');
  assert.match(d.motivo, /disagio/);
});

test('serie non tutte fatte (seduta parziale): non conta come pronta ad aumentare', () => {
  const w = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', [riga({ reps: 6 }), riga({ reps: 6 }), riga({ done: false })], { plan: piano, status: 'parziale' }));
  assert.notEqual(valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w }).azione, 'aumenta');
});

test('subito dopo un cambio di carico servono altre sedute prima di valutare', () => {
  const w = [seduta('2026-10-05', 'back_squat', tre(100), { plan: piano }), seduta('2026-10-12', 'back_squat', tre(100), { plan: piano }), seduta('2026-10-19', 'back_squat', tre(102.5, { reps: 6 }), { plan: piano })];
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  assert.equal(d.azione, 'mantieni');
  assert.match(d.motivo, /cambiato carico/);
});

test('la fase vicina a una gara blocca l\'aumento, con il motivo', () => {
  const w = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', tre(100, { reps: 6, rpe: 8 }), { plan: piano }));
  const fase = { consentiAumenti: false, motivi: ['Settimana di gara: «Torneo».'], indicazione: '' };
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w, fase });
  assert.equal(d.azione, 'mantieni');
  assert.match(d.motivo, /Settimana di gara/);
});

test('esercizio saltato in 2 delle ultime 3 sedute: si chiede il perché (e si offrono alternative)', () => {
  const w = [seduta('2026-10-05', 'back_squat', tre(100), { plan: piano }), seduta('2026-10-12', 'back_squat', [], { plan: piano, skipped: true, skipReason: 'dolore' }), seduta('2026-10-19', 'back_squat', [], { plan: piano, skipped: true, skipReason: '' })];
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  assert.equal(d.azione, 'chiedi');
  assert.match(d.motivo, /perché/);
  assert.ok(d.alternative.length > 0);
});

test('un esercizio sostituito in seduta non è né fatto né saltato', () => {
  const w = [seduta('2026-10-05', 'back_squat', [], { plan: piano, skipped: true, skipReason: 'sostituito' })];
  assert.equal(seduteEsercizio(w, 'back_squat', piano).length, 0);
});

// una volta a settimana, sempre gli stessi numeri: per dire «fermo» servono settimane, non quattro sedute
const settimane = (n) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 6, 6 + 7 * i)).toISOString().slice(0, 10));
test('fermo documentato: non dopo 4 sedute ma dopo settimane senza progressi; propone, spiegando', () => {
  const uguali = (n) => settimane(n).map((d) => seduta(d, 'back_squat', tre(100, { reps: 5, rpe: 8.5 }), { plan: piano }));
  assert.equal(valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: uguali(4) }).azione, 'mantieni', '4 sedute uguali non bastano');
  const w = uguali(13);
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  assert.equal(d.azione, 'varia');
  assert.equal(d.stallo, true);
  assert.match(d.motivo, /Fermo da \d+ settimane/);
  assert.match(d.motivo, /continuità/, 'per un principale ricorda che si cambia solo con un motivo');
  assert.ok(d.alternative.length > 0);
});

test('nessuno stallo se c\'è un miglioramento', () => {
  const carichi = [100, 102.5, 105, 107.5];
  const w = carichi.map((c, i) => seduta(`2026-10-0${i + 1}`, 'back_squat', tre(c, { reps: 5, rpe: 8.5 }), { plan: piano }));
  assert.notEqual(valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w }).azione, 'varia');
});

test('revisione di una scheda: una decisione per ogni prescrizione, con il ruolo', () => {
  const version = { sessions: [{ id: 'a', name: 'A', exercises: [pe('back_squat', piano), pe('cmj'), pe('db_bench_press')] }] };
  const r = revisioneScheda({ version, exMap, workouts: [] });
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.ruolo), ['principale', 'potenza', 'complementare']);
  assert.ok(r.every((x) => x.azione === 'dati'));
});

test('continuità: un principale tolto o sostituito si segnala; un complementare no', () => {
  const vecchia = { sessions: [{ id: 'a', name: 'A', exercises: [pe('back_squat'), pe('bulgarian_split_squat'), pe('nordic_curl'), pe('db_bench_press'), pe('hip_9090')] }] };
  const nuova = { sessions: [{ id: 'a', name: 'A', exercises: [pe('front_squat'), pe('bulgarian_split_squat'), pe('leg_curl'), pe('db_shoulder_press')] }] };
  const c = continuita(vecchia, nuova, exMap);
  const ids = c.map((x) => x.exerciseId).sort();
  assert.deepEqual(ids, ['back_squat', 'nordic_curl']);
  assert.equal(c.find((x) => x.exerciseId === 'back_squat').tipo, 'sostituito');
  assert.ok(!c.some((x) => x.exerciseId === 'db_bench_press'), 'i complementari variano liberamente');
  assert.ok(!c.some((x) => x.exerciseId === 'hip_9090'), 'la mobilità è libera');
  // lo stesso esercizio spostato in un'altra seduta non è una perdita
  const spostata = { sessions: [{ id: 'a', name: 'A', exercises: [pe('bulgarian_split_squat')] }, { id: 'b', name: 'B', exercises: [pe('back_squat'), pe('nordic_curl')] }] };
  assert.deepEqual(continuita(vecchia, spostata, exMap).map((x) => x.exerciseId), []);
});

test('variazioni: serve un motivo, la scheda vecchia non cambia, il registro dice che cosa e perché', () => {
  const version = { sessions: [{ id: 'a', name: 'A', exercises: [pe('back_squat', { sets: 4 }), pe('db_bench_press')] }] };
  const copia = JSON.stringify(version);
  const senza = applicaVariazioni(version, [{ tipo: 'sostituisci', peId: 'pe-back_squat', aExerciseId: 'front_squat', motivoId: '', motivo: '' }], exMap, '2026-11-02T10:00:00Z');
  assert.equal(senza.ok, false);
  const ok = applicaVariazioni(version, [
    { tipo: 'sostituisci', peId: 'pe-back_squat', aExerciseId: 'front_squat', motivoId: 'stallo', motivo: 'Quattro sedute ferme a 100 kg' },
    { tipo: 'serie', peId: 'pe-db_bench_press', delta: -1, motivoId: 'fase', motivo: 'Settimana di gara' },
  ], exMap, '2026-11-02T10:00:00Z');
  assert.equal(ok.ok, true);
  assert.equal(JSON.stringify(version), copia, 'la versione originale non si modifica');
  assert.equal(ok.sessions[0].exercises[0].exerciseId, 'front_squat');
  assert.equal(ok.sessions[0].exercises[0].sets, 4, 'serie e ripetizioni restano');
  assert.equal(ok.sessions[0].exercises[1].sets, 2);
  assert.equal(ok.changeLog.length, 2);
  assert.deepEqual(ok.changeLog.map((c) => [c.tipo, c.motivoId, c.ruolo]), [['sostituisci', 'stallo', 'principale'], ['serie', 'fase', 'complementare']]);
  assert.ok(ok.changeLog.every((c) => c.at && c.motivo));
});

test('i motivi ammessi per variare sono quelli concreti: fase, capacità, stallo, tolleranza, attrezzatura, esigenze', () => {
  assert.deepEqual(MOTIVI_VARIAZIONE.map((m) => m.id), ['fase', 'nuova-capacita', 'stallo', 'tolleranza', 'attrezzatura', 'esigenze']);
});

test('la valutazione non modifica le sedute già svolte', () => {
  const w = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', tre(100), { plan: piano }));
  const copia = JSON.stringify(w);
  valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w });
  revisioneScheda({ version: { sessions: [{ id: 'a', name: 'A', exercises: [pe('back_squat', piano)] }] }, exMap, workouts: w });
  assert.equal(JSON.stringify(w), copia);
});

test('sostituire un bilaterale con un unilaterale (e viceversa) mantiene le serie equivalenti per lato', () => {
  const bil = { sessions: [{ id: 'a', name: 'A', exercises: [pe('back_squat', { sets: 4 })] }] };
  const aUni = applicaVariazioni(bil, [{ tipo: 'sostituisci', peId: 'pe-back_squat', aExerciseId: 'bulgarian_split_squat', motivoId: 'esigenze', motivo: 'Una gamba alla volta' }], exMap, '2026-11-01T10:00:00Z');
  const x = aUni.sessions[0].exercises[0];
  assert.deepEqual([x.sets, x.perLato], [4, true], '4 serie bilaterali = 4 serie per lato');
  // un unilaterale nuovo («per lato») → bilaterale: le serie per lato diventano le serie
  const uniNuovo = { sessions: [{ id: 'a', name: 'A', exercises: [pe('bulgarian_split_squat', { sets: 3 })] }] };
  const aBil = applicaVariazioni(uniNuovo, [{ tipo: 'sostituisci', peId: 'pe-bulgarian_split_squat', aExerciseId: 'back_squat', motivoId: 'attrezzatura', motivo: 'Niente panca' }], exMap, '2026-11-01T10:00:00Z').sessions[0].exercises[0];
  assert.deepEqual([aBil.sets, aBil.perLato], [3, false]);
  // un unilaterale vecchio (6 righe = 3 per lato) → bilaterale: 3 serie, non 6
  const uniVecchio = { sessions: [{ id: 'a', name: 'A', exercises: [{ ...pe('bulgarian_split_squat', { sets: 6 }), perLato: false }] }] };
  const daVecchio = applicaVariazioni(uniVecchio, [{ tipo: 'sostituisci', peId: 'pe-bulgarian_split_squat', aExerciseId: 'back_squat', motivoId: 'attrezzatura', motivo: 'Niente panca' }], exMap, '2026-11-01T10:00:00Z').sessions[0].exercises[0];
  assert.equal(daVecchio.sets, 3);
  // unilaterale → unilaterale: nessuna conversione, né di serie né di significato
  const uniUni = applicaVariazioni(uniVecchio, [{ tipo: 'sostituisci', peId: 'pe-bulgarian_split_squat', aExerciseId: 'walking_lunge', motivoId: 'esigenze', motivo: 'Cambio di esercizio' }], exMap, '2026-11-01T10:00:00Z').sessions[0].exercises[0];
  assert.deepEqual([uniUni.sets, uniUni.perLato], [6, false]);
});

test('stallo documentato in fase di gara: niente novità, si riprende dopo', () => {
  const w = settimane(13).map((d) => seduta(d, 'back_squat', tre(100, { reps: 5, rpe: 8.5 }), { plan: piano }));
  const bloccata = { consentiAumenti: false, motivi: ['Settimana di gara: «Torneo».'], indicazione: '' };
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w, fase: bloccata });
  assert.equal(d.azione, 'mantieni');
  assert.equal(d.stallo, true);
  assert.match(d.motivo, /non è il momento di introdurre novità/i);
  assert.equal(valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: w, fase: { consentiAumenti: true, motivi: [] } }).azione, 'varia');
});

test('due voci dello stesso esercizio nella stessa seduta non valgono due allenamenti', () => {
  const w = seduta('2026-10-05', 'back_squat', tre(100), { plan: piano });
  w.entries.push({ ...w.entries[0] });
  assert.equal(seduteEsercizio([w], 'back_squat', piano).length, 0);
  assert.notEqual(valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts: [w] }).azione, 'aumenta');
});

test('il massimo della fascia storica non basta quando la prescrizione attuale è più esigente', () => {
  const workouts = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', tre(100), { plan: piano }));
  const d = valutaEsercizio({ pe: pe('back_squat', { ...piano, repsMax: 8 }), ex: ex('back_squat'), workouts });
  assert.notEqual(d.azione, 'aumenta');
});

test('il suggerimento di riduzione non aumenta un carico sotto il passo disponibile', () => {
  const workouts = ['2026-10-05', '2026-10-12'].map((d) => seduta(d, 'back_squat', tre(1, { reps: 2 }), { plan: piano }));
  const d = valutaEsercizio({ pe: pe('back_squat', piano), ex: ex('back_squat'), workouts });
  assert.equal(d.azione, 'riduci');
  assert.equal(d.carico, null);
});
