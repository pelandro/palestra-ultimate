// «Ho ancora N minuti» (0.49): che cosa resta e che cosa lasciare.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pianoTempo, applicaTempo, secondiRimasti, unitaAperte, unitaLasciata } from '../public/js/core/tempoRimasto.js';
import { newEntry, newSet, updateSet } from '../public/js/core/workout.js';
import { unitaSerie } from '../public/js/core/lati.js';
import { sequenzaSerie } from '../public/js/core/superset.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';

const NOW = '2026-03-02T10:00:00.000Z';
const voce = (id, sets, extra = {}) => {
  const ex = CATALOGO_MAP.get(id);
  const plan = { id: `p-${id}`, exerciseId: id, sets, repsMin: 8, repsMax: 10, restSec: 90, ...extra };
  return { ...newEntry(ex, plan, NOW), sets: Array.from({ length: sets }, () => newSet({ load: 20, reps: 8 }, NOW)) };
};
const seduta = () => [voce('back_squat', 4, { repsMin: 5, repsMax: 5, restSec: 180 }), voce('db_bench_press', 3), voce('chest_supported_row', 3), voce('db_curl', 3), voce('nordic_curl', 3, { restSec: 60 })];

test('con tempo a sufficienza non si tocca nulla', () => {
  const piano = pianoTempo(seduta(), CATALOGO_MAP, { minuti: 120 });
  assert.equal(piano.ci, true);
  assert.deepEqual(piano.passi, []);
});

test('con poco tempo: prima il superset compatibile, poi meno complementari; principali e prevenzione restano', () => {
  const entries = seduta();
  const prima = secondiRimasti(entries, CATALOGO_MAP);
  const piano = pianoTempo(entries, CATALOGO_MAP, { minuti: 25 });
  assert.equal(piano.passi[0].tipo, 'superset');
  assert.ok(piano.minutiDopo < Math.ceil(prima / 60));
  const toccati = piano.passi.filter((x) => x.entryId).map((x) => entries.find((e) => e.id === x.entryId).exerciseId);
  assert.ok(!toccati.includes('back_squat'), 'il principale non si tocca');
  assert.ok(!toccati.includes('nordic_curl'), 'la prevenzione non si tocca');
});

test('le serie lasciate restano nella seduta, non vengono proposte e si possono fare lo stesso', () => {
  const entries = seduta();
  const piano = pianoTempo(entries, CATALOGO_MAP, { minuti: 10 });
  assert.equal(piano.ci, false, 'i principali restano: non si sta in 10 minuti');
  const dopo = applicaTempo(entries, piano);
  assert.deepEqual(dopo.map((e) => e.sets.length), entries.map((e) => e.sets.length), 'nessuna serie cancellata');
  const curl = dopo.find((e) => e.exerciseId === 'db_curl');
  assert.equal(curl.skipReason, 'tempo'); // non iniziato: lasciato intero
  const proposte = new Set(sequenzaSerie(dopo).map((x) => x.setId));
  assert.ok(curl.sets.every((s) => !proposte.has(s.id)));
});

test('un esercizio già iniziato: restano le serie fatte e le altre risultano non svolte', () => {
  let entries = seduta();
  const curl = entries[3];
  entries[3] = updateSet(curl, curl.sets[0].id, { done: true }, NOW);
  const piano = pianoTempo(entries, CATALOGO_MAP, { minuti: 8 });
  const dopo = applicaTempo(entries, piano)[3];
  assert.equal(dopo.skipped, false);
  assert.equal(unitaAperte(dopo).length, 0);
  assert.equal(unitaSerie(dopo).filter(unitaLasciata).length, 2);
  const fatta = updateSet(dopo, dopo.sets[1].id, { done: true }, NOW);
  assert.equal(fatta.sets[1].lasciata, undefined);
});
