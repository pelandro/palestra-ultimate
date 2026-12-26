// Cambiare i giorni della scheda (0.67): solo i giorni, con gli stessi criteri del controllo della scheda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { controlliProgramma } from '../public/js/core/qualitaProgramma.js';
import { proponiGiorni, giorniServono, giorniUsati } from '../public/js/core/giorniScheda.js';

const pe = (id) => ({ id: `pe_${id}`, exerciseId: id, sets: 3, repsMin: 5, repsMax: 8 });
const scheda = [{ id: 'G', name: 'Gambe', weekdays: [5], exercises: [pe('back_squat'), pe('rdl')] }, { id: 'A', name: 'Alto', weekdays: [2], exercises: [pe('db_bench_press'), pe('pull_up')] }];
const togliGiorni = (xs) => xs.map(({ weekdays, ...s }) => s);
const prova = (giorni, profilo = {}, sessions = scheda) => proponiGiorni({ sessions, exMap: CATALOGO_MAP, profilo, giorni });

test('cambiano solo i giorni: sedute ed esercizi restano identici', () => {
  const r = prova([1, 4]);
  assert.equal(r.ok, true); assert.deepEqual(togliGiorni(r.sessions), togliGiorni(scheda)); assert.deepEqual(giorniUsati(r.sessions), [1, 4]); assert.equal(giorniServono(scheda), 2);
  assert.deepEqual(scheda[0].weekdays, [5], 'la scheda di partenza non si tocca');
});
test('le gambe pesanti stanno lontane dalla partita; se va già bene non si sposta nulla', () => {
  const r = prova([1, 2, 3, 4, 5], { giorniPartita: [6] });
  assert.deepEqual([r.sessions[0].weekdays[0] <= 4, r.sessions[1].weekdays], [true, [2]]); assert.equal(r.avvisi.length, 0); assert.deepEqual(r.spostate.map((x) => x.id), ['G']);
  assert.equal(prova([1, 2, 3, 4, 5]).uguale, true);
});
test('se non c\'è un posto buono lo dice, e con pochi giorni non inventa', () => {
  assert.ok(prova([6, 7], { giorniPartita: [7] }).avvisi.some((c) => c.livello === 'avviso'));
  assert.deepEqual(prova([3]), { ok: false, mancano: 1 });
});
test('gambe pesanti di fila: si segnalano una volta sola, e i giorni nuovi le separano', () => {
  const due = [scheda[0], { ...scheda[0], id: 'G2', name: 'Gambe 2', weekdays: [6] }];
  const c = controlliProgramma({ version: { sessions: due }, exMap: CATALOGO_MAP }).map((x) => x.id);
  assert.equal(c.filter((id) => id === 'gambe-consecutive').length, 1); assert.ok(!c.some((id) => id.startsWith('distretto-consecutivo')));
  assert.equal(prova([1, 2, 3, 4], {}, due).avvisi.length, 0);
});
test('una seduta ripetuta due volte tiene i suoi due giorni; sei sedute si dispongono in un attimo', () => {
  const r = prova([1, 3, 5], {}, [{ ...scheda[0], weekdays: [2, 6] }, scheda[1]]);
  assert.deepEqual(r.sessions.map((s) => s.weekdays.length), [2, 1]);
  const sei = Array.from({ length: 6 }, (_, i) => ({ ...scheda[i % 2], id: `s${i}`, name: `S${i}`, weekdays: [i + 1] })); const t0 = Date.now();
  assert.equal(prova([1, 2, 3, 4, 5, 6, 7], { giorniPartita: [6], giorniCampo: [2, 4] }, sei).ok, true); assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
});
