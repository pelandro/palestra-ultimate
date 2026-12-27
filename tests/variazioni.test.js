// 0.56: sostituzione per motivo, variazioni complete, nuovo blocco, isometrie per scopo, una proposta per volta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP as M } from '../public/js/core/catalog.js';
import { alternativePerMotivo, MOTIVI_SOSTITUZIONE } from '../public/js/core/sostituzione.js';
import { direzioneDi } from '../public/js/core/identita.js';
import { zoneCaricate } from '../public/js/core/muscoli.js';
import { applicaVariazioni, seduteEsercizio, testoVariazione } from '../public/js/core/progressione.js';
import { preparaNuovoBlocco } from '../public/js/core/nuovoBlocco.js';
import { SCOPI_TENUTA, scopiPer, campiTenuta, dosePerScopo, eTenuta } from '../public/js/core/isometrie.js';
import { validateProgramDraft, describePlan } from '../public/js/core/programs.js';
import { suggerimentoChiuso, propostaScheda } from '../public/js/core/suggerimenti.js';

const ex = (id) => M.get(id);
const alt = (id, motivo, o = {}) => alternativePerMotivo({ ex: ex(id), esercizi: CATALOGO, motivo, ...o });

test('attrezzo occupato: stessa direzione, altro attrezzo; la panca non diventa croci', () => {
  const r = alt('barbell_bench_press', 'occupato');
  assert.ok(r.length >= 2);
  for (const x of r) {
    assert.equal(direzioneDi(x.ex), 'spinta-orizzontale', x.ex.name);
    assert.ok(ex('barbell_bench_press').equipment.some((a) => !x.ex.equipment.includes(a)), `${x.ex.name} non usa lo stesso attrezzo`);
  }
  assert.equal(r[0].ex.id, 'db_bench_press');
  assert.match(r[0].confronto, /[Ss]tessa spinta orizzontale/);
});

test('ogni motivo, per ogni esercizio di forza: mai se stesso, mai doppioni in seduta, sempre una riga di confronto', () => {
  for (const e of CATALOGO.filter((x) => x.categoria === 'forza')) for (const m of MOTIVI_SOSTITUZIONE) {
    const r = alt(e.id, m.id, { presenti: ['back_squat'] });
    for (const x of r) { assert.notEqual(x.ex.id, e.id); assert.notEqual(x.ex.id, 'back_squat'); assert.ok(x.confronto.length > 5); }
    assert.equal(new Set(r.map((x) => x.ex.id)).size, r.length);
  }
});

test('fastidio: meno zone caricate o meno fatica, niente salti e nessuna promessa di cura', () => {
  const r = alt('back_squat', 'disagio');
  assert.ok(r.length);
  const quante = (e) => zoneCaricate(e).filter((z) => zoneCaricate(ex('back_squat')).includes(z)).length;
  assert.ok(quante(r[0].ex) < quante(ex('back_squat')));
  for (const x of r) { assert.notEqual(x.ex.categoria, 'pliometria'); assert.doesNotMatch(x.confronto, /cura|guar|sicur/i); }
});

test('non progredisco: stessa direzione e stesso modo di misurare', () => {
  for (const x of alt('barbell_row', 'fermo')) { assert.equal(direzioneDi(x.ex), direzioneDi(ex('barbell_row'))); assert.equal(x.ex.measure, 'kg_reps'); }
});

// ---------------------------------------------------------------- variazioni
const pe = (id, exerciseId, extra = {}) => ({ id, exerciseId, sets: 3, repsMin: 6, repsMax: 10, rpe: 8, restSec: 120, ...extra });
const scheda = () => ({ id: 'v', sessions: [
  { id: 'A', name: 'Seduta A', order: 0, weekdays: [1], exercises: [pe('a1', 'back_squat'), pe('a2', 'barbell_bench_press'), pe('a3', 'barbell_curl')] },
  { id: 'B', name: 'Seduta B', order: 1, weekdays: [4], exercises: [pe('b1', 'rdl'), pe('b2', 'barbell_row')] }] });
const motivo = { motivoId: 'esigenze', motivo: 'Preferisco così' };

test('recupero, ordine e spostamento: con motivo, registrati, la scheda di prima resta', () => {
  const v = scheda(); const prima = JSON.stringify(v);
  const r = applicaVariazioni(v, [{ tipo: 'recupero', peId: 'a1', restSec: 180, ...motivo }, { tipo: 'ordine', peId: 'a3', delta: -1, ...motivo }, { tipo: 'sposta', peId: 'a2', aSessionId: 'B', ...motivo }], M, '2026-11-02T10:00:00Z');
  assert.equal(r.ok, true, r.errors.join());
  assert.equal(JSON.stringify(v), prima);
  assert.equal(r.sessions[0].exercises[0].restSec, 180);
  assert.deepEqual(r.sessions.map((s) => s.exercises.map((x) => x.id)), [['a1', 'a3'], ['b1', 'b2', 'a2']]);
  assert.equal(r.changeLog.length, 3);
  for (const c of r.changeLog) assert.ok(testoVariazione(c, M).length > 8);
  assert.match(testoVariazione(r.changeLog[0], M), /Back squat.*recupero.*3′/i);
});

test('variazioni non valide: rifiutate con un errore', () => {
  const v = scheda();
  const no = (x) => assert.equal(applicaVariazioni(v, [{ ...x, ...motivo }], M, '2026-11-02T10:00:00Z').ok, false, JSON.stringify(x));
  no({ tipo: 'recupero', peId: 'a1', restSec: -5 });
  no({ tipo: 'sposta', peId: 'a1', aSessionId: 'Z' });
  no({ tipo: 'sposta', peId: 'a1', aSessionId: 'A' });
  no({ tipo: 'ordine', peId: 'a1', delta: -1 });
  const doppio = scheda(); doppio.sessions[1].exercises.push(pe('b3', 'back_squat'));
  assert.equal(applicaVariazioni(doppio, [{ tipo: 'sposta', peId: 'a1', aSessionId: 'B', ...motivo }], M, 'x').ok, false, 'lo stesso esercizio due volte nella seduta');
});

test('sostituendo, posizione della tenuta e tipo di dose non restano quelli di prima', () => {
  const v = { id: 'v', sessions: [{ id: 'A', name: 'A', order: 0, weekdays: [], exercises: [
    { id: 't', exerciseId: 'iso_split_squat', sets: 4, durationMin: 15, durationMax: 30, repsMin: null, repsMax: null, rpe: 8, restSec: 90, perLato: true, tenuta: { scopo: 'massa', posizione: 'A metà' } },
    { id: 'u', exerciseId: 'plank', sets: 3, durationMin: 20, durationMax: 40, repsMin: null, repsMax: null, rpe: null, restSec: 45 }] }] };
  const r = applicaVariazioni(v, [{ tipo: 'sostituisci', peId: 't', aExerciseId: 'bulgarian_split_squat', ...motivo }, { tipo: 'sostituisci', peId: 'u', aExerciseId: 'dead_bug', ...motivo }], M, '2026-11-02T10:00:00Z');
  assert.equal(r.ok, true, r.errors.join());
  const [a, b] = r.sessions[0].exercises;
  assert.equal(a.tenuta, undefined);
  assert.equal(a.sets, 4, 'le serie restano');
  for (const x of [a, b]) { assert.ok(x.repsMin > 0 && x.repsMax >= x.repsMin, 'ripetizioni del nuovo esercizio'); assert.equal(x.durationMin, null); assert.equal(x.durationMax, null); }
  const s = applicaVariazioni(r, [{ tipo: 'sostituisci', peId: 'u', aExerciseId: 'plank', ...motivo }], M, '2026-11-02T10:00:00Z').sessions[0].exercises[1];
  assert.ok(s.durationMin > 0); assert.equal(s.repsMin, null);
});

// ---------------------------------------------------------------- nuovo blocco
const seduta = (d, sid, voci) => ({ id: `w${d}${sid}`, date: d, startedAt: `${d}T10:00`, status: 'completata', source: { programId: 'p', versionId: 'v', sessionId: sid }, entries: voci.map(([p0, load, reps, rpe, n = p0.sets], i) => ({ id: `e${i}`, exerciseId: p0.exerciseId, plan: p0, sets: Array.from({ length: p0.sets }, (_, k) => ({ id: `s${k}`, load, reps, rpe, done: k < n })) })) });

test('nuovo blocco: ciò che progredisce resta, un complementare fermo cambia, le serie mai finite scendono', () => {
  const v = scheda();
  const [sq, pa, cu] = v.sessions[0].exercises;
  const workouts = Array.from({ length: 13 }, (_, i) => seduta(new Date(Date.UTC(2026, 7, 10 + 7 * i)).toISOString().slice(0, 10), 'A', [[sq, 100 + i * 2.5, 8, 8], [pa, 60 + i * 2.5, 8, 8, 2], [cu, 30, 8, 8]]));
  const prima = JSON.stringify([v, workouts]);
  const r = preparaNuovoBlocco({ version: v, programId: 'p', exMap: M, workouts, today: '2026-11-04' });
  assert.equal(JSON.stringify([v, workouts]), prima);
  assert.ok(!r.proposte.some((x) => x.peId === 'a1'), 'lo squat che sale resta');
  const curl = r.proposte.find((x) => x.peId === 'a3');
  assert.equal(curl.variazione.tipo, 'sostituisci');
  const panca = r.proposte.find((x) => x.peId === 'a2');
  assert.deepEqual([panca.variazione.tipo, panca.variazione.delta], ['serie', -1]);
  assert.ok(r.proposte.every((x) => x.titolo && x.perche));
  assert.ok(r.restano.includes('Back squat'));
  const applicata = applicaVariazioni(v, r.proposte.map((x) => x.variazione), M, '2026-11-04T10:00:00Z');
  assert.equal(applicata.ok, true, applicata.errors.join());
});

test('nuovo blocco senza dati o senza problemi: nessun cambiamento inventato', () => {
  assert.deepEqual(preparaNuovoBlocco({ version: scheda(), programId: 'p', exMap: M, workouts: [], today: '2026-11-04' }).proposte, []);
});

// ---------------------------------------------------------------- isometrie
test('tenute: ogni scopo ha dose e posizioni, solo dove ha senso', () => {
  for (const e of CATALOGO.filter(eTenuta)) {
    const s = scopiPer(e);
    assert.ok(s.length, e.name);
    for (const k of s) { const d = dosePerScopo(k.id); assert.ok(d.durationMin <= d.durationMax && d.sets >= 2); assert.ok(k.posizioni.length); }
  }
  assert.equal(eTenuta(ex('farmer_carry')), false, 'un trasporto non è una tenuta');
  assert.equal(eTenuta(ex('back_squat')), false);
  assert.ok(Object.values(SCOPI_TENUTA).every((x) => x.fonte), 'provenienza dichiarata');
});

test('un miglioramento a una posizione non si confronta con un\'altra', () => {
  const p0 = { id: 'x', exerciseId: 'iso_split_squat', sets: 1, durationMin: 20, durationMax: 30 };
  const w = (d, posizione) => ({ id: d, date: d, startedAt: d, status: 'completata', entries: [{ id: 'e', exerciseId: 'iso_split_squat', plan: { ...p0, ...(posizione ? { tenuta: { scopo: 'massa', posizione } } : {}) }, sets: [{ id: 's', load: 20, durationSec: 30, rpe: 8, done: true }] }] });
  const ws = [w('2026-10-05', 'In basso'), w('2026-10-12', 'A metà'), w('2026-10-19')];
  assert.deepEqual(seduteEsercizio(ws, 'iso_split_squat', { ...p0, tenuta: { scopo: 'massa', posizione: 'A metà' } }).map((s) => s.date), ['2026-10-12']);
  assert.equal(seduteEsercizio(ws, 'iso_split_squat', p0).length, 3, 'senza posizione nella scheda si guardano tutte');
});

test('la posizione passa dall\'importazione e si legge nella prescrizione; valori strani si scartano', () => {
  const e = { exerciseId: 'iso_split_squat', sets: 3, durationMin: 15, durationMax: 30, tenuta: { scopo: 'massa', posizione: 'In basso' } };
  const r = validateProgramDraft({ name: 'X', sessions: [{ name: 'A', exercises: [e] }] }, new Set([...M.keys()]), M);
  assert.deepEqual((r.program || r).sessions[0].exercises[0].tenuta, e.tenuta);
  assert.match(describePlan(e, 'kg_time'), /In basso/);
  assert.deepEqual(campiTenuta({ tenuta: { scopo: 'boh', posizione: 7 } }), {});
});

// ---------------------------------------------------------------- una proposta per volta
test('una proposta rifiutata non torna per due settimane; gli altri suggerimenti restano chiusi', () => {
  const chiusi = ['altro:1', 'scheda:pe1@2026-11-01'];
  assert.equal(suggerimentoChiuso('altro:1', chiusi, '2027-01-01'), true);
  assert.equal(suggerimentoChiuso('scheda:pe1', chiusi, '2026-11-10'), true);
  assert.equal(suggerimentoChiuso('scheda:pe1', chiusi, '2026-11-15'), false);
  assert.equal(suggerimentoChiuso('scheda:pe2', chiusi, '2026-11-02'), false);
});

test('in Oggi al massimo una proposta sulla scheda, la più utile', () => {
  const d = (peId, azione, extra = {}) => ({ peId, azione, nome: peId, motivo: 'm', stallo: azione === 'varia', ruolo: 'complementare', ...extra });
  const decisioni = [d('a', 'mantieni'), d('b', 'varia', { causa: 'stimolo-esaurito', proposta: { tipo: 'serie', testo: 'Aggiungi una serie.' } }), d('c', 'varia', { ruolo: 'principale', causa: 'sforzo-basso', proposta: { tipo: 'nessuna', testo: 'Avvicinati all\'obiettivo.' } })];
  const s = propostaScheda({ decisioni, programId: 'p', dismissed: [], today: '2026-11-04' });
  assert.equal(s.id, 'scheda:c', 'prima gli esercizi principali');
  assert.equal(propostaScheda({ decisioni, programId: 'p', dismissed: ['scheda:c@2026-11-01'], today: '2026-11-04' }), null, 'chiusa una, non ne arriva subito un\'altra');
  assert.equal(propostaScheda({ decisioni, programId: 'p', dismissed: ['scheda:c@2026-11-01'], today: '2026-11-15' }).id, 'scheda:c');
  assert.equal(propostaScheda({ decisioni: [d('a', 'mantieni')], programId: 'p', dismissed: [], today: '2026-11-04' }), null);
});

test('sostituire nella scheda: le indicazioni scritte per l\'esercizio di prima non restano sul nuovo (0.69)', () => {
  const pe = { id: 'x', exerciseId: 'goblet_squat', sets: 3, repsMin: 6, repsMax: 8, rpe: 7, restSec: 120, intent: 'Manubrio al petto', loadCriterion: '2 in riserva', progression: 'Aggiungi 2 kg', note: 'nota', rationale: 'perché', basis: ['MB1'] };
  const v = { sessions: [{ id: 's', name: 'A', exercises: [pe] }] };
  const { sessions } = applicaVariazioni(v, [{ tipo: 'sostituisci', peId: 'x', aExerciseId: 'front_squat', motivoId: 'esigenze', motivo: 'Preferisco il bilanciere' }], M, '2026-10-01T08:00:00.000Z');
  const n = sessions[0].exercises[0];
  assert.deepEqual([n.id, n.exerciseId, n.sets, n.repsMin, n.repsMax, n.rpe, n.restSec], ['x', 'front_squat', 3, 6, 8, 7, 120]);
  for (const k of ['intent', 'loadCriterion', 'progression', 'note', 'rationale']) assert.equal(n[k], '', k);
  assert.equal(n.basis, undefined); assert.equal(pe.intent, 'Manubrio al petto', 'la versione di prima non cambia');
});
