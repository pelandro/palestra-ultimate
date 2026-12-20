// Mappa dei muscoli (0.41.0): classificazione per la mappa, gradini di colore, nessun effetto sul volume.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { MUSCOLI, muscoliDi, muscoliPerMappa, livelliMuscoli, volumeFrazionario } from '../public/js/core/muscoli.js';
import { p } from '../public/js/core/parametri.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const ex = (id) => CATALOGO_MAP.get(id);

test('mappa: gli esercizi con volume usano gli stessi muscoli del volume (non indicativa)', () => {
  for (const e of CATALOGO) {
    const v = muscoliDi(e);
    if (!v.diretti.length) continue;
    const m = muscoliPerMappa(e);
    assert.deepEqual([m.diretti, m.indiretti, m.indicativo], [v.diretti, v.indiretti, false], e.id);
    assert.ok(['davanti', 'dietro', 'entrambe'].includes(m.spalla), e.id);
  }
  assert.deepEqual(muscoliPerMappa(ex('back_squat')).diretti, ['quadricipiti', 'glutei']);
});

test('mappa: salti, frenate, sprint, equilibrio e lanci hanno una mappa indicativa, mobilità e condizionamento nessuna', () => {
  for (const id of ['cmj', 'decel_stick', 'acceleration_sprint', 'single_leg_balance', 'medball_rotational_throw', 'kb_swing']) {
    const m = muscoliPerMappa(ex(id));
    assert.ok(m.diretti.length > 0 && m.indicativo, `${id}: mappa indicativa`);
  }
  for (const e of CATALOGO.filter((x) => ['mobilita', 'condizionamento'].includes(x.categoria))) {
    assert.deepEqual(muscoliPerMappa(e).diretti, [], e.id);
  }
  // tutti gli altri esercizi del catalogo hanno una mappa, con muscoli noti e senza ripetizioni tra diretti e indiretti
  for (const e of CATALOGO.filter((x) => !['mobilita', 'condizionamento'].includes(x.categoria))) {
    const m = muscoliPerMappa(e);
    assert.ok(m.diretti.length > 0, `${e.id}: nessun muscolo sulla mappa`);
    for (const k of [...m.diretti, ...m.indiretti]) assert.ok(MUSCOLI[k], `${e.id}: muscolo sconosciuto ${k}`);
    assert.ok(!m.indiretti.some((k) => m.diretti.includes(k)), e.id);
  }
  assert.deepEqual(muscoliPerMappa(null).diretti, []);
});

test('mappa: la classificazione indicativa non entra mai nel volume per muscolo', () => {
  const versione = { sessions: [{ id: 's', name: 'A', weekdays: [1], exercises: [
    { exerciseId: 'cmj', sets: 4 }, { exerciseId: 'acceleration_sprint', sets: 6 }, { exerciseId: 'single_leg_balance', sets: 3 }] }] };
  assert.deepEqual(volumeFrazionario(versione, CATALOGO_MAP).muscoli, {});
});

test('mappa: gradini di colore in proporzione al muscolo con più serie', () => {
  const n = p('mappa.livelli');
  const l = livelliMuscoli({ glutei: 10, quadricipiti: 7, polpacci: 0.5, petto: 0 });
  assert.equal(l.glutei, n);
  assert.ok(l.quadricipiti >= 1 && l.quadricipiti <= n);
  assert.equal(l.polpacci, 1, 'poche serie restano visibili (almeno il primo gradino)');
  assert.equal(l.petto, 0);
  assert.equal(l.dorsali, 0);
  assert.deepEqual(Object.keys(l).sort(), Object.keys(MUSCOLI).sort());
  assert.ok(Object.values(livelliMuscoli({})).every((x) => x === 0));
});

test('mappa: ogni muscolo ha una forma sulla sagoma; niente colori fissi né innerHTML nel disegno', () => {
  const src = fs.readFileSync(path.join(root, 'js', 'ui', 'mappaMuscoli.js'), 'utf8');
  for (const k of Object.keys(MUSCOLI)) assert.ok(src.includes(`m: '${k}'`), `manca la forma di ${k}`);
  assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(src.replace(/^\s*\/\/.*$/gm, '')), 'colori fissi nel disegno: usare le classi di app.css');
  assert.ok(!/innerHTML/.test(src));
  assert.ok(/'aria-hidden': 'true'/.test(src), 'la sagoma è nascosta ai lettori di schermo (i nomi sono scritti accanto)');
});

test('mappa: eccezioni corrette dalla revisione (push press, pogo) e parte della spalla giusta', () => {
  assert.deepEqual(muscoliPerMappa(ex('push_press')).diretti, ['spalle', 'tricipiti'], 'il push press non è un esercizio per il petto');
  assert.deepEqual(muscoliPerMappa(ex('pogo_jump')).diretti, ['polpacci'], 'i saltelli di caviglia lavorano sul polpaccio');
  assert.equal(muscoliPerMappa(ex('pull_up')).spalla, 'dietro', 'nelle tirate lavora la spalla dietro');
  assert.equal(muscoliPerMappa(ex('face_pull')).spalla, 'dietro');
  assert.equal(muscoliPerMappa(ex('db_bench_press')).spalla, 'davanti', 'nelle spinte lavora la spalla davanti');
  assert.equal(muscoliPerMappa(ex('push_press')).spalla, 'davanti');
  assert.equal(muscoliPerMappa(ex('lateral_raise')).spalla, 'entrambe');
});

test('mappa: ogni muscolo nominato a parole dal catalogo come diretto compare anche sulla mappa come diretto o indiretto', () => {
  // controllo di coerenza tra testo e mappa sui muscoli principali (prima parola del testo)
  const chiavi = { quadricip: 'quadricipiti', glute: 'glutei', ischio: 'ischiocrurali', polpacc: 'polpacci', dorsal: 'dorsali', pettoral: 'petto', tricip: 'tricipiti', bicip: 'bicipiti', addutt: 'adduttori' };
  for (const e of CATALOGO) {
    const m = muscoliPerMappa(e);
    if (!m.diretti.length || !e.muscoli) continue;
    const primo = e.muscoli.toLowerCase().split(/[,;(]/)[0];
    for (const [parola, k] of Object.entries(chiavi)) {
      if (primo.includes(parola)) assert.ok([...m.diretti, ...m.indiretti].includes(k), `${e.id}: il testo dice «${primo.trim()}», la mappa no`);
    }
  }
});
