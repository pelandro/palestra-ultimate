// I tuoi tempi (0.63): la durata prevista si corregge sulla mediana delle proprie sedute, solo con dati attendibili.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ritmoPersonale, rapportoSeduta, notaRitmo } from '../public/js/core/ritmo.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { controlliProgramma } from '../public/js/core/qualitaProgramma.js';
import { pianoTempo } from '../public/js/core/tempoRimasto.js';
import { newEntry, addSet, emptyWorkout } from '../public/js/core/workout.js';
import { addCoppia } from '../public/js/core/lati.js';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';

const piano = [
  { id: 'a', exerciseId: 'back_squat', sets: 4, repsMin: 6, repsMax: 6, rpe: 8, restSec: 150 },
  { id: 'b', exerciseId: 'barbell_bench_press', sets: 3, repsMin: 8, repsMax: 8, rpe: 8, restSec: 120 },
  { id: 'c', exerciseId: 'bulgarian_split_squat', sets: 3, repsMin: 8, repsMax: 8, rpe: 8, restSec: 90, perLato: true },
];
const stima = durataSeduta({ exercises: piano }, CATALOGO_MAP).secondi;
// una seduta svolta come da scheda, durata `volte` la stima
const seduta = (giorno, volte, { serie = null, extra = {} } = {}) => {
  const at = `2026-05-${String(giorno).padStart(2, '0')}T10:00:00.000Z`;
  const entries = piano.map((pe) => {
    let e = newEntry(CATALOGO_MAP.get(pe.exerciseId), pe, at);
    for (let i = 0; i < (serie ?? pe.sets); i++) e = pe.perLato ? addCoppia(e, { load: 20, reps: pe.repsMin }, at) : addSet(e, { load: 50, reps: pe.repsMin, done: true, doneAt: at }, at);
    return { ...e, sets: e.sets.map((s) => ({ ...s, done: true, doneAt: at })) };
  });
  return { ...emptyWorkout({ date: at.slice(0, 10), name: 'A', source: { programId: 'p', sessionId: 's' } }, at), entries, status: 'completata', activeMs: Math.round(stima * volte * 1000), ...extra };
};

test('una seduta svolta come da scheda ha rapporto 1: la stima delle serie fatte è quella della scheda', () => {
  assert.equal(Math.round(rapportoSeduta(seduta(1, 1), CATALOGO_MAP) * 100), 100);
  assert.equal(Math.round(rapportoSeduta(seduta(1, 1.3), CATALOGO_MAP) * 100), 130);
});

test('servono almeno 5 sedute; poi vale la mediana e una giornata strana non la sposta', () => {
  const quattro = [1, 2, 3, 4].map((g) => seduta(g, 1.25));
  assert.deepEqual(ritmoPersonale(quattro, CATALOGO_MAP), { fattore: 1, sedute: 4, personale: false });
  assert.equal(notaRitmo(ritmoPersonale(quattro, CATALOGO_MAP)), null);
  const r = ritmoPersonale([...quattro, seduta(5, 1.9)], CATALOGO_MAP);
  assert.equal(r.fattore, 1.25); assert.match(notaRitmo(r), /circa il 25% in più della stima \(mediana delle tue ultime 5 sedute\)/);
});

test('non si usano sedute dimenticate aperte, scritte alla fine, inserite in un altro giorno, quasi vuote o non svolte', () => {
  for (const w of [seduta(1, 4), seduta(1, 0.2), seduta(1, 1, { extra: { date: '2026-04-20' } }), seduta(1, 1, { serie: 1 }), seduta(1, 1, { extra: { status: 'annullata' } }), seduta(1, 1, { extra: { status: 'in_corso' } })]) {
    assert.equal(rapportoSeduta(w, CATALOGO_MAP), null);
  }
  assert.deepEqual(ritmoPersonale([], CATALOGO_MAP), { fattore: 1, sedute: 0, personale: false });
});

test('il ritmo entra in durata, controlli e «Ho poco tempo»', () => {
  const uno = durataSeduta({ exercises: piano }, CATALOGO_MAP);
  const lento = durataSeduta({ exercises: piano }, CATALOGO_MAP, { ritmo: 1.3 });
  assert.equal(lento.secondi, Math.round(uno.secondi * 1.3));
  const version = { sessions: [{ id: 's', name: 'A', weekdays: [1], exercises: piano }] };
  const profile = { minutiSeduta: Math.ceil(uno.secondi / 60) + 1 };
  const durata = (ritmo) => controlliProgramma({ version, exMap: CATALOGO_MAP, profile, misure: { ritmo } }).some((c) => c.id.startsWith('durata:'));
  assert.equal(durata(1), false); assert.equal(durata(1.3), true);
  const entries = piano.map((pe) => { let e = newEntry(CATALOGO_MAP.get(pe.exerciseId), pe, '2026-05-01T10:00:00.000Z'); for (let i = 0; i < pe.sets; i++) e = addSet(e, { reps: 8 }, '2026-05-01T10:00:00.000Z'); return e; });
  assert.ok(pianoTempo(entries, CATALOGO_MAP, { minuti: 20, ritmo: 1.3 }).minutiOra > pianoTempo(entries, CATALOGO_MAP, { minuti: 20 }).minutiOra);
});

test('la creazione guidata fa stare le sedute nei minuti veri della persona e lo dice', () => {
  const profilo = { obiettivoPrimario: 'Forza massimale', sport: 'Ultimate Frisbee', giorniSettimana: 3, minutiSeduta: 60, esperienzaPalestra: 'Oltre 3 anni', attrezzatura: ['Palestra completa'] };
  const bozza = generaBozza({ profilo, esercizi: CATALOGO, misure: { ritmo: 1.3 } });
  for (const s of bozza.draft.sessions) assert.ok(durataSeduta(s, CATALOGO_MAP, { ritmo: 1.3 }).secondi <= 61 * 60, s.name);
  assert.ok(bozza.spiegazione.some((t) => /circa il 30% in più/.test(t)));
  assert.ok(!generaBozza({ profilo, esercizi: CATALOGO, misure: {} }).spiegazione.some((t) => /tuoi tempi/.test(t)));
});

test('repo.tempi: pronto per durataSeduta, senza salvare nulla', async () => {
  const repo = createRepo(await memoryBackend());
  assert.deepEqual(await repo.tempi(), { recuperoPredefinito: (await repo.getSettings()).restDefaultSec, ritmo: 1, nota: null });
  for (const g of [1, 2, 3, 4, 5]) await repo.saveWorkout(seduta(g, 0.8));
  assert.equal((await repo.tempi()).ritmo, 0.8);
});
