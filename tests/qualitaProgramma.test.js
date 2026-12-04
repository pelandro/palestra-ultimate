import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { erroreCampiPrescrizione, validateProgramDraft } from '../public/js/core/programs.js';
import { controlliProgramma, tempoMinimoSeduta } from '../public/js/core/qualitaProgramma.js';

const exMap = CATALOGO_MAP;
const known = new Set(exMap.keys());
const bozza = (ex, weekdays = [5, 1]) => ({ name: 'Scheda', sessions: [{ name: 'A', weekdays, exercises: [ex] }] });
const plank = { exerciseId: 'side_plank', sets: 2, perLato: true, durationMin: 30, durationMax: 40, restSec: 60 };

test('import JSON: i giorni arrivano alla scheda e unità e intervalli incoerenti vengono rifiutati', () => {
  const valida = (raw) => validateProgramDraft(raw, known, exMap);
  const r = valida(bozza(plank));
  assert.equal(r.ok, true);
  assert.deepEqual(r.program.sessions[0].weekdays, [1, 5]);
  assert.match(valida(bozza(plank, [1, 1])).errors.join(), /giorni/);
  assert.match(valida(bozza({ ...plank, durationMax: 20 })).errors.join(), /minima supera/);
  assert.match(valida(bozza({ exerciseId: 'side_plank', sets: 2, repsMin: 5 })).errors.join(), /a tempo/);
  assert.match(valida(bozza({ ...plank, repsMin: 6 })).errors.join(), /solo ripetizioni o solo durata/);
});

test('editor: range invertito e serie frazionarie vengono segnalati, una serie aperta è ammessa', () => {
  assert.match(erroreCampiPrescrizione({ sets: 2.5 }, false), /intero/);
  assert.match(erroreCampiPrescrizione({ ...plank, durationMax: 20 }, true), /minimo supera/);
  assert.equal(erroreCampiPrescrizione({ sets: 1 }, false), null);
});

test('tempo minimo: due lati, recuperi tra le serie e nessun dato stimato per le ripetizioni', () => {
  assert.equal(tempoMinimoSeduta({ exercises: [plank] }, exMap), 180);
  assert.equal(tempoMinimoSeduta({ exercises: [{ ...plank, perLato: false }] }, exMap), 120);
  assert.equal(tempoMinimoSeduta({ exercises: [{ exerciseId: 'back_squat', sets: 3, repsMin: 5 }] }, exMap), 0);
});

test('tempo minimo: di due esercizi in superset si conta un solo recupero per giro', () => {
  const exercises = [
    { exerciseId: 'db_bench_press', sets: 3, restSec: 60 },
    { exerciseId: 'one_arm_db_row', sets: 2, restSec: 90, abbinato: true },
  ];
  assert.equal(tempoMinimoSeduta({ exercises }, exMap), 180);
});

test('i controlli distinguono giorni fissati, tempo minimo e dotazione sconosciuta', () => {
  const version = bozza(plank);
  const controlli = controlliProgramma({ version, exMap, profile: { giorniSettimana: 1, minutiSeduta: 2 } });
  assert.ok(controlli.some((x) => x.testo.includes('2 giorni diversi')));
  assert.ok(controlli.some((x) => x.testo.includes('2 minuti')));
  assert.ok(!controlli.some((x) => x.testo.includes('attrezzatura')));
});

test('zero giorni disponibili è un limite esplicito, il campo vuoto lascia la disponibilità sconosciuta', () => {
  const version = bozza(plank);
  const controlla = (giorniSettimana) => controlliProgramma({ version, exMap, profile: { giorniSettimana } });
  assert.ok(controlla(0).some((c) => c.testo.includes('indicati 0')));
  assert.ok(!controlla('').some((c) => c.testo.includes('giorni diversi')));
});
