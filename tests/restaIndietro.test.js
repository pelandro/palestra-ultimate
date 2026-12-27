// Esercizi che restano sempre indietro (0.63): una domanda sola, risposte pronte, «Tienilo così» la fa tacere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { contestoScheda } from '../public/js/core/contestoDecisione.js';
import { applicaVariazioni, testoVariazione } from '../public/js/core/progressione.js';
import { risposteDomanda, segnoTieni, DOMANDE } from '../public/js/core/restaIndietro.js';
import { propostaScheda, segnaChiuso } from '../public/js/core/suggerimenti.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { startFromProgram } from '../public/js/data/sessione.js';
import { addDays } from '../public/js/core/dates.js';

const oggi = '2026-06-29';
const pe = (id, exerciseId, x = {}) => ({ id, exerciseId, sets: 3, repsMin: 8, repsMax: 12, rpe: 8, restSec: 90, ...x });
const exs = [pe('a', 'back_squat', { sets: 4, repsMin: 5, repsMax: 5 }), pe('b', 'barbell_row'), pe('c', 'lateral_raise', { sets: 4 }), pe('d', 'barbell_curl')];
const version = { id: 'v', programId: 'p', sessions: [{ id: 's', name: 'A', weekdays: [1], exercises: exs }] };
// `fa(pe, settimana)` → numero di serie fatte, null = saltato, stringa = sostituito con quell'esercizio
const storia = (fa, n = 6) => Array.from({ length: n }, (_, k) => {
  const date = addDays(oggi, -7 * (n - k)); const at = `${date}T10:00:00.000Z`;
  const entries = exs.flatMap((x) => {
    const q = fa(x, k); const ex = CATALOGO_MAP.get(x.exerciseId);
    const voce = (id, extra, serie) => ({ id: `${date}-${id}`, exerciseId: id, exerciseName: id, measure: 'kg_reps', laterality: 'bilaterale', plan: x, sets: Array.from({ length: serie }, (_, i) => ({ id: `${date}-${id}-${i}`, load: 40 + k * (x.id === 'a' ? 2.5 : 0), reps: x.repsMin + (k % 3), rpe: 8, done: true })), ...extra });
    if (typeof q === 'string') return [voce(ex.id, { skipped: true, skipReason: 'sostituito' }, 0), voce(q, { replacedFrom: ex.id }, x.sets)];
    return [voce(ex.id, q == null ? { skipped: true, skipReason: 'tempo' } : {}, q ?? 0)];
  });
  return { id: `w${k}`, date, startedAt: at, status: 'completata', source: { programId: 'p', versionId: 'v', sessionId: 's' }, entries };
});
const contesto = (workouts, settings = {}) => contestoScheda({ program: { id: 'p', versions: [version] }, version, workouts, exMap: CATALOGO_MAP, settings, oggi });
const di = (c, id) => c.decisioni.find((d) => d.peId === id);
const risposte = (d) => risposteDomanda(d, { pe: exs.find((x) => x.id === d.peId), sessione: version.sessions[0], exMap: CATALOGO_MAP });

test('mai finito per cinque volte: si chiede se servono tutte le serie, con quelle che fa davvero', () => {
  const c = contesto(storia((x) => (x.id === 'c' ? 2 : x.sets)));
  const d = di(c, 'c');
  assert.equal(d.azione, 'chiedi'); assert.deepEqual(d.domanda, { tipo: 'non-finito', solite: 2 }); assert.match(d.motivo, /di solito ne fai 2 su 4/);
  const [prima] = risposte(d);
  assert.equal(prima.titolo, 'Porta a 2 serie'); assert.equal(prima.variazione.delta, -2);
  assert.ok(!di(c, 'b').domanda && !di(c, 'a').domanda, 'gli altri esercizi non cambiano');
  assert.equal(di(contesto(storia((x) => (x.id === 'c' ? 2 : x.sets), 4)), 'c').domanda, undefined, 'quattro volte non bastano');
  assert.equal(di(contesto(storia((x, k) => (x.id === 'c' && k !== 3 ? 2 : x.sets))), 'c').domanda, undefined, 'se una volta l\'ha finito non si chiede');
});

test('serie appena aumentate nella scheda: le sedute di prima non diventano «mai finite»', () => {
  const w = storia((x) => x.sets); const piu = { ...version, sessions: [{ ...version.sessions[0], exercises: exs.map((x) => (x.id === 'c' ? { ...x, sets: 6 } : x)) }] };
  const c = contestoScheda({ program: { id: 'p', versions: [piu] }, version: piu, workouts: w, exMap: CATALOGO_MAP, oggi });
  assert.equal(di(c, 'c').domanda, undefined);
});

test('sostituito quasi sempre: la prima risposta mette nella scheda quello che fa davvero', () => {
  const d = di(contesto(storia((x) => (x.id === 'c' ? 'cable_lateral_raise' : x.sets))), 'c');
  assert.equal(d.domanda.tipo, 'sostituito'); assert.equal(d.domanda.con, 'cable_lateral_raise');
  assert.deepEqual(risposte(d)[0].variazione, { tipo: 'sostituisci', aExerciseId: 'cable_lateral_raise', peId: 'c' });
});

test('saltato: prima nella seduta ma dopo i lavori principali, oppure via; mai l\'ultimo esercizio rimasto', () => {
  const d = di(contesto(storia((x) => (x.id === 'd' ? null : x.sets))), 'd');
  assert.equal(d.domanda.tipo, 'saltato');
  const r = risposte(d);
  assert.deepEqual(r.map((x) => x.id), ['prima', 'togli']);
  const res = applicaVariazioni(version, [{ ...r[0].variazione, motivoId: 'esigenze', motivo: r[0].motivo.suggerito }], CATALOGO_MAP);
  assert.equal(res.ok, true); assert.deepEqual(res.sessions[0].exercises.map((x) => x.id), ['a', 'd', 'b', 'c']);
  assert.deepEqual(risposteDomanda(d, { pe: exs[3], sessione: { exercises: [exs[3]] }, exMap: CATALOGO_MAP }).map((x) => x.id), []);
});

test('togliere un esercizio: versione nuova, registro leggibile, il superset non si forma per caso', () => {
  const v = { ...version, sessions: [{ ...version.sessions[0], exercises: [exs[0], exs[1], exs[2], { ...exs[3], abbinato: true }] }] };
  const res = applicaVariazioni(v, [{ tipo: 'togli', peId: 'c', motivoId: 'esigenze', motivo: 'Lo salto quasi sempre' }], CATALOGO_MAP);
  assert.equal(res.ok, true); assert.deepEqual(res.sessions[0].exercises.map((x) => [x.id, !!x.abbinato]), [['a', false], ['b', false], ['d', false]]);
  assert.match(testoVariazione(res.changeLog[0], CATALOGO_MAP), /^Tolto /); assert.equal(v.sessions[0].exercises.length, 4, 'la versione di prima non cambia');
  assert.equal(applicaVariazioni({ sessions: [{ id: 's', exercises: [exs[0]] }] }, [{ tipo: 'togli', peId: 'a', motivoId: 'esigenze', motivo: 'Lo salto sempre' }], CATALOGO_MAP).ok, false);
});

test('«Tienilo così»: la domanda tace per dodici settimane, poi può tornare', () => {
  const w = storia((x) => (x.id === 'd' ? null : x.sets));
  const segnato = (giorni) => ({ dismissedHints: [segnaChiuso(segnoTieni('d'), addDays(oggi, -giorni))] });
  assert.equal(di(contesto(w, segnato(0)), 'd').domanda, undefined);
  assert.equal(di(contesto(w, segnato(80)), 'd').domanda, undefined);
  assert.equal(di(contesto(w, segnato(90)), 'd').domanda.tipo, 'saltato');
  assert.equal(propostaScheda({ decisioni: contesto(w, segnato(0)).decisioni, programId: 'p', dismissed: segnato(0).dismissedHints, today: oggi }), null, 'e non blocca le altre proposte della scheda');
});

test('in Oggi una domanda sola, e solo se non c\'è un calo o uno stallo', () => {
  const c = contesto(storia((x) => (x.id === 'd' ? null : x.id === 'c' ? 2 : x.sets)));
  const q = propostaScheda({ decisioni: c.decisioni, programId: 'p', today: oggi });
  assert.equal(q.text, DOMANDE['non-finito']); assert.equal(q.actions.length, 1); assert.match(q.actions[0].href, /progressione\?p=c$/);
  const conCalo = [...c.decisioni, { azione: 'cala', calo: true, ruolo: 'principale', nome: 'X', peId: 'x', motivo: 'm', proposta: { testo: 't' } }];
  assert.match(propostaScheda({ decisioni: conCalo, programId: 'p', today: oggi }).title, /in calo/);
});

test('in seduta: chi non finisce le serie vede comunque l\'obiettivo di oggi', async () => {
  const repo = createRepo(await memoryBackend());
  const { program, version: v } = await repo.createProgram({ name: 'X', sessions: version.sessions });
  for (const w of storia((x) => (x.id === 'c' ? 2 : x.sets))) await repo.saveWorkout({ ...w, source: { programId: program.id, versionId: v.id, sessionId: v.sessions[0].id } });
  const s = await startFromProgram(repo, program.id, v.id, v.sessions[0].id, { date: oggi });
  const e = s.entries.find((x) => x.exerciseId === 'lateral_raise');
  assert.equal(e.caricoProposto.decisione.domanda.tipo, 'non-finito'); assert.equal(e.caricoProposto.obiettivo.tipo, 'ripeti');
});
