// «Oggi sono in un'altra palestra»: cambia solo ciò che lì non si può fare, con lo stesso lavoro, e la scheda resta com'è.
import test from 'node:test';
import assert from 'node:assert/strict';
import { adattaPalestra, siPuoFare } from '../public/js/core/palestre.js';
import { CATALOGO, CATALOGO_MAP as M } from '../public/js/core/catalog.js';
import { generaBozza } from '../public/js/core/generatore.js';

const tutte = ['bilanciere', 'rack', 'manubri', 'kettlebell', 'panca', 'box', 'banda', 'cavo', 'sbarra', 'trap-bar'];
const bozza = generaBozza({ profilo: { esperienzaPalestra: 'intermedio', sport: 'ultimate', obiettivoPrimario: 'Forza', giorniSettimana: 3, minutiSeduta: 75, attrezzatura: tutte }, esercizi: CATALOGO }).draft;
const prova = (attrezzi, altro = {}) => bozza.sessions.map((s, n) => ({ seduta: { ...s, exercises: s.exercises.map((pe, i) => ({ id: `${n}-${i}`, ...pe })) } })).map(({ seduta }) => ({ seduta, ...adattaPalestra({ seduta, exMap: M, attrezzi, ...altro }) }));

test('con gli attrezzi di sempre non cambia niente', () => { for (const r of prova(tutte)) { assert.equal(r.cambi.length, 0); assert.deepEqual(r.session.exercises, r.seduta.exercises); } });

test('con meno attrezzi: solo esercizi possibili, nessun doppione, stesse serie, gli altri intatti', () => {
  for (const attrezzi of [['manubri'], ['manubri', 'panca'], ['banda'], ['cavo', 'panca'], []]) for (const { seduta, session, cambi } of prova(attrezzi)) {
    assert.ok(session.exercises.every((pe) => siPuoFare(M.get(pe.exerciseId), attrezzi)), attrezzi.join()); assert.equal(new Set(session.exercises.map((pe) => pe.exerciseId)).size, session.exercises.length, 'doppioni');
    for (const pe of seduta.exercises) { const c = cambi.find((x) => x.peId === pe.id); const dopo = session.exercises.find((x) => x.id === pe.id); if (!c) assert.equal(dopo.exerciseId, pe.exerciseId); else if (c.a) { assert.equal(c.a.categoria, c.da.categoria); if (c.a.laterality === c.da.laterality) assert.equal(dopo.sets, pe.sets); assert.ok(c.confronto); } else assert.equal(dopo, undefined); }
    assert.ok(!session.exercises[0]?.abbinato);
  }
});

test('la scelta a mano vince, e gli esercizi da evitare non si propongono', () => {
  const r = prova(['manubri', 'panca']).find((x) => x.cambi.some((c) => c.altre.length)); const c = r.cambi.find((x) => x.altre.length); const altro = c.altre.at(-1);
  assert.equal(adattaPalestra({ seduta: r.seduta, exMap: M, attrezzi: ['manubri', 'panca'], scelte: { [c.peId]: altro.id } }).cambi.find((x) => x.peId === c.peId).a.id, altro.id);
  assert.notEqual(adattaPalestra({ seduta: r.seduta, exMap: M, attrezzi: ['manubri', 'panca'], evita: [c.a.id] }).cambi.find((x) => x.peId === c.peId).a?.id, c.a.id);
});
