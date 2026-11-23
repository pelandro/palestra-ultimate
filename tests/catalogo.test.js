// Catalogo esercizi: coerenza dei dati (ogni esercizio ha il suo contesto), esercizi generali separati da quelli per l'Ultimate
// e prescrizione di partenza che segue «come proporlo».
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP, CATEGORIE, PATTERN, ATTREZZI, GRUPPI, AMBITI, LIVELLI, MISURE, searchExercises } from '../public/js/core/catalog.js';
import { newPrescription, validateProgramDraft } from '../public/js/core/programs.js';

const generali = CATALOGO.filter((e) => e.ambito === 'generale');
const originali = CATALOGO.filter((e) => e.ambito === 'ultimate');

test('catalogo: identificativi unici e valori ammessi per ogni esercizio', () => {
  assert.equal(new Set(CATALOGO.map((e) => e.id)).size, CATALOGO.length, 'ID duplicati');
  for (const e of CATALOGO) {
    assert.ok(CATEGORIE[e.categoria], `${e.id}: categoria`);
    assert.ok(PATTERN[e.pattern], `${e.id}: movimento`);
    assert.ok(GRUPPI[e.gruppo], `${e.id}: gruppo muscolare`);
    assert.ok(AMBITI[e.ambito], `${e.id}: ambito`);
    assert.ok(LIVELLI[e.level], `${e.id}: livello`);
    assert.ok(MISURE[e.measure], `${e.id}: misura`);
    assert.ok(['bilaterale', 'unilaterale'].includes(e.laterality), `${e.id}: lato`);
    assert.ok(e.equipment.length && e.equipment.every((k) => ATTREZZI[k]), `${e.id}: attrezzatura`);
    assert.ok(e.name.trim() && e.instructions.trim(), `${e.id}: nome e istruzioni`);
  }
});

test('catalogo: le relazioni tra esercizi puntano a esercizi che esistono', () => {
  for (const e of CATALOGO) {
    for (const k of ['regress', 'progress', 'equivalents']) {
      for (const id of e[k]) {
        assert.ok(CATALOGO_MAP.has(id), `${e.id}.${k}: «${id}» non esiste`);
        assert.notEqual(id, e.id, `${e.id}.${k}: rimanda a se stesso`);
      }
    }
  }
});

test('catalogo: gli esercizi del nucleo per l\'Ultimate restano tali e quelli generali sono in più', () => {
  assert.ok(originali.length >= 59, 'il nucleo originale non si tocca');
  for (const id of ['back_squat', 'cmj', 'trap_bar_deadlift', 'pull_up', 'nordic_curl', 'medball_rotational_throw', 'face_pull']) assert.equal(CATALOGO_MAP.get(id).ambito, 'ultimate', id);
  assert.ok(generali.length >= 55, 'catalogo generale ampio');
  assert.ok(generali.every((e) => e.proposta), 'ogni esercizio generale dice come proporlo');
});

test('catalogo generale: ogni esercizio ha contesto completo (muscoli, errori, quando fermarsi, come proporlo)', () => {
  for (const e of generali) {
    for (const k of ['muscoli', 'capacita', 'instructions', 'errors', 'stop']) assert.ok(String(e[k]).trim().length >= 8, `${e.id}: manca ${k}`);
    assert.ok(e.instructions.length >= 60, `${e.id}: istruzioni troppo brevi`);
    assert.ok(e.proposta.nota.length >= 30, `${e.id}: manca il «come proporlo»`);
    const p = e.proposta;
    assert.ok(p.sets >= 1 && p.sets <= 10, `${e.id}: serie`);
    assert.ok(p.rpe === null || (p.rpe >= 6 && p.rpe <= 10), `${e.id}: RPE (6–10, oppure nessuno per mobilità e riscaldamento)`);
    if (e.categoria === 'mobilita') assert.equal(p.rpe, null, `${e.id}: la mobilità non ha RPE`);
    assert.ok(p.restSec >= 0 && p.restSec <= 600, `${e.id}: recupero`);
    if (e.measure === 'time' || e.measure === 'kg_time') {
      assert.ok(p.durationMin >= 1 && p.durationMax >= p.durationMin && p.durationMax <= 600, `${e.id}: durata`);
      assert.equal(p.repsMin, undefined, `${e.id}: un esercizio a tempo non ha ripetizioni`);
    } else {
      assert.ok(p.repsMin >= 1 && p.repsMax >= p.repsMin && p.repsMax <= 100, `${e.id}: ripetizioni`);
      assert.equal(p.durationMin, undefined, `${e.id}: un esercizio a ripetizioni non ha durata`);
    }
  }
  // il peso corporeo automatico solo dove il corpo intero è il carico
  assert.deepEqual(generali.filter((e) => e.pesoCorporeo).map((e) => e.id).sort(), ['chin_up', 'parallel_dips']);
  // movimenti delicati: avvertenze scritte
  for (const id of ['good_morning', 'parallel_dips', 'skull_crusher', 'db_fly', 'reverse_nordic', 'back_extension']) assert.ok(CATALOGO_MAP.get(id).caution.length > 20, `${id}: serve una cautela`);
});

test('catalogo: copertura dei gruppi muscolari richiesti (schiena, bicipiti, tricipiti, spalle, petto, gambe, core)', () => {
  const per = (g) => generali.filter((e) => e.gruppo === g).length;
  assert.ok(per('schiena') >= 8, 'schiena');
  assert.ok(per('braccia') >= 14, 'braccia');
  for (const g of ['petto', 'spalle', 'gambe', 'core']) assert.ok(per(g) >= 6, g);
  const bicipiti = generali.filter((e) => e.pattern === 'curl').length;
  const tricipiti = generali.filter((e) => e.pattern === 'triceps').length;
  assert.ok(bicipiti >= 6 && tricipiti >= 4, 'bicipiti e tricipiti');
  // stessa copertura degli attrezzi: si può allenare con soli manubri o solo a corpo libero
  assert.ok(generali.filter((e) => e.equipment.includes('corpo-libero')).length >= 10);
  assert.ok(generali.filter((e) => e.equipment.includes('manubri')).length >= 15);
});

test('catalogo: la ricerca trova per muscolo e per gruppo («bicipiti», «schiena», «dorsali»)', () => {
  const nomi = (q) => searchExercises(CATALOGO, q).map((e) => e.id);
  for (const id of ['barbell_curl', 'hammer_curl', 'chin_up']) assert.ok(nomi('bicipiti').includes(id), `bicipiti → ${id}`);
  for (const id of ['barbell_row', 'seated_cable_row', 'pull_up']) assert.ok(nomi('schiena').includes(id), `schiena → ${id}`);
  assert.ok(nomi('dorsali').includes('barbell_row'));
  assert.ok(nomi('tricipiti').includes('triceps_pushdown'));
  assert.ok(nomi('spalle').includes('lateral_raise'));
  assert.ok(nomi('Rematore').includes('barbell_row'), 'ricerca per nome senza maiuscole');
});

test('catalogo: la prescrizione di partenza segue «come proporlo» (e resta 3 × 5–8 senza)', () => {
  const rem = newPrescription(CATALOGO_MAP.get('barbell_row'));
  assert.deepEqual([rem.sets, rem.repsMin, rem.repsMax, rem.rpe, rem.restSec], [3, 6, 10, 8, 120]);
  const curl = newPrescription(CATALOGO_MAP.get('db_curl'));
  assert.deepEqual([curl.sets, curl.repsMin, curl.repsMax, curl.restSec], [3, 8, 12, 60]);
  const plank = newPrescription(CATALOGO_MAP.get('plank'));
  assert.deepEqual([plank.sets, plank.repsMin, plank.durationMin, plank.durationMax], [3, null, 20, 45]);
  const vecchio = newPrescription(CATALOGO_MAP.get('back_squat')); // nessun «come proporlo»: valori di sempre
  assert.deepEqual([vecchio.sets, vecchio.repsMin, vecchio.repsMax, vecchio.rpe, vecchio.restSec], [3, 5, 8, null, null]);
  // una scheda costruita con le prescrizioni di partenza è valida per l'importazione
  const bozza = { name: 'Schiena e braccia', sessions: [{ name: 'A', exercises: ['barbell_row', 'chin_up', 'seated_cable_row', 'barbell_curl', 'hammer_curl', 'triceps_pushdown', 'plank'].map((id) => { const p = newPrescription(CATALOGO_MAP.get(id)); return { exerciseId: id, sets: p.sets, repsMin: p.repsMin ?? undefined, repsMax: p.repsMax ?? undefined, durationMin: p.durationMin ?? undefined, durationMax: p.durationMax ?? undefined, rpe: p.rpe ?? undefined, restSec: p.restSec ?? undefined }; }) }] };
  assert.deepEqual(validateProgramDraft(bozza, new Set(CATALOGO.map((e) => e.id))).errors || [], []);
});
