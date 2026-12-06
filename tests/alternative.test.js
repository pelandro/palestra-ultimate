// Catalogo: classificazioni corrette, alternative coerenti (mai muscoli opposti o stimoli diversi) e alternative tipizzate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { alternativeTipizzate, preferitiPerSostituzione, famigliaDi, TIPI_ALTERNATIVA } from '../public/js/core/alternative.js';

const ex = (id) => CATALOGO_MAP.get(id);
const idsDi = (gruppi, tipo) => (gruppi.find((g) => g.tipo === tipo)?.esercizi || []).map((e) => e.id);
const tutti = (gruppi) => gruppi.flatMap((g) => g.esercizi.map((e) => e.id));

test('catalogo: movimenti e piani corretti (flessione del tronco, abduttori, tibiale, rotazione, alzate laterali)', () => {
  for (const id of ['crunch', 'cable_crunch', 'hanging_knee_raise', 'hanging_leg_raise']) assert.equal(ex(id).pattern, 'flexion', id);
  assert.equal(ex('hip_abduction_band').pattern, 'abductor');
  assert.equal(ex('tibialis_raise').pattern, 'tibialis');
  assert.equal(ex('russian_twist').plane, 'trasversale');
  assert.equal(ex('lateral_raise').plane, 'frontale');
  for (const id of ['plank', 'dead_bug', 'ab_rollout', 'hollow_hold']) assert.equal(ex(id).pattern, 'anti-extension', id);
});

test('catalogo: le coppie di «equivalenti» sbagliate non ci sono più', () => {
  const sbagliate = [['hip_abduction_band', 'copenhagen_adduction'], ['tibialis_raise', 'standing_calf_raise'], ['reverse_nordic', 'nordic_curl'],
    ['step_down_controlled', 'single_leg_hop_hold'], ['mountain_climber', 'plank'], ['russian_twist', 'pallof_press'], ['cable_crunch', 'ab_rollout'],
    ['rdl', 'hip_thrust'], ['hip_thrust', 'rdl'], ['medball_rotational_throw', 'cable_chop'], ['crunch', 'dead_bug'], ['hanging_knee_raise', 'dead_bug']];
  for (const [a, b] of sbagliate) assert.ok(!ex(a).equivalents.includes(b), `${a} ↔ ${b}`);
  // regola generale: un «equivalente» ha la stessa categoria e la stessa famiglia di capacità. Eccezioni volute: esercizi
  // per le braccia che lavorano gli stessi muscoli in un esercizio multiarticolare (panca stretta, dip) e la leg extension
  // con gli esercizi per i quadricipiti
  const eccezioni = new Set(['hammer_curl>reverse_curl', 'reverse_curl>hammer_curl', 'skull_crusher>close_grip_bench', 'close_grip_bench>skull_crusher', 'parallel_dips>triceps_pushdown', 'leg_extension>step_up', 'leg_extension>leg_press']);
  for (const e of CATALOGO) for (const id of e.equivalents) {
    const b = ex(id);
    if (e.categoria === b.categoria && !eccezioni.has(`${e.id}>${id}`)) assert.equal(famigliaDi(b), famigliaDi(e), `${e.id} ↔ ${id}: capacità diverse`);
  }
});

test('catalogo: proposte corrette (RDL nella fascia della catena posteriore, swing entro 24 ripetizioni)', () => {
  const rdl = ex('rdl').proposta;
  assert.ok(rdl.repsMin >= 3 && rdl.repsMax <= 6 && rdl.nota.includes('catena posteriore 3–5 × 3–6'));
  const swing = ex('kb_swing').proposta;
  assert.ok(swing.sets * swing.repsMax <= 24);
  // potenza con carico: al massimo circa 24 ripetizioni in tutto (MB32, ACSM 2026)
  for (const e of CATALOGO.filter((x) => x.categoria === 'potenza' && x.measure === 'kg_reps')) assert.ok(e.proposta.sets * e.proposta.repsMax <= 24, e.id);
});

test('catalogo: esercizi nuovi completi (pogo, frenata, push press, sprint ripetuti)', () => {
  for (const id of ['pogo_jump', 'decel_stick', 'push_press', 'repeated_sprint']) {
    const e = ex(id);
    assert.ok(e, id);
    assert.equal(e.ambito, 'ultimate');
    for (const k of ['muscoli', 'capacita', 'instructions', 'errors', 'stop', 'caution']) assert.ok(String(e[k]).length >= 8, `${id}: ${k}`);
    assert.ok(e.proposta && e.proposta.fonte === 'orientativo' && e.proposta.nota.length > 30, `${id}: proposta`);
  }
  assert.match(ex('decel_stick').proposta.nota, /non hanno trovato dosaggi/);
  assert.match(ex('repeated_sprint').caution, /Non sostituisce/);
});

test('alternative: gruppi con il perché, mai lo stesso esercizio due volte (salvo il filtro attrezzatura)', () => {
  for (const e of CATALOGO) {
    const g = alternativeTipizzate(e, CATALOGO);
    for (const x of g) {
      assert.ok(TIPI_ALTERNATIVA[x.tipo] && x.perche.length > 20, `${e.id}: ${x.tipo}`);
      assert.ok(!x.esercizi.some((y) => y.id === e.id), `${e.id}: si propone da solo`);
    }
    const ids = g.filter((x) => x.tipo !== 'attrezzatura').flatMap((x) => x.esercizi.map((y) => y.id));
    assert.equal(new Set(ids).size, ids.length, `${e.id}: doppioni`);
  }
});

test('alternative: abduttori e adduttori, tibiale e polpacci non si scambiano come «molto simili» o «stesso movimento»', () => {
  const abd = alternativeTipizzate(ex('hip_abduction_band'), CATALOGO);
  assert.ok(!tutti(abd).includes('copenhagen_adduction') && !tutti(abd).includes('copenhagen_plank'));
  const tib = alternativeTipizzate(ex('tibialis_raise'), CATALOGO);
  assert.ok(!idsDi(tib, 'simile').includes('standing_calf_raise') && !idsDi(tib, 'schema').includes('standing_calf_raise'));
  // il core che resiste al movimento non diventa un crunch
  const pallof = alternativeTipizzate(ex('pallof_press'), CATALOGO);
  assert.ok(!tutti(pallof).some((id) => ['crunch', 'cable_crunch', 'russian_twist'].includes(id)));
  // le trazioni non hanno come alternativa un curl
  assert.ok(!tutti(alternativeTipizzate(ex('pull_up'), CATALOGO)).some((id) => ex(id).pattern === 'curl'));
});

test('alternative: più facili e più difficili lette nei due versi; salti nello stesso piano', () => {
  const sq = alternativeTipizzate(ex('back_squat'), CATALOGO);
  assert.ok(idsDi(sq, 'regressione').includes('goblet_squat'));
  assert.ok(idsDi(sq, 'simile').includes('front_squat'));
  const goblet = alternativeTipizzate(ex('goblet_squat'), CATALOGO);
  assert.ok(tutti(goblet).includes('back_squat'), 'back_squat ha goblet come regressione: il goblet lo propone come progressione');
  const lat = alternativeTipizzate(ex('lateral_bound'), CATALOGO);
  for (const id of idsDi(lat, 'schema')) assert.equal(ex(id).plane, 'frontale', id);
});

test('alternative: con la tua attrezzatura solo quando manca qualcosa, e mai a profilo vuoto', () => {
  assert.ok(!alternativeTipizzate(ex('back_squat'), CATALOGO).some((g) => g.tipo === 'attrezzatura'));
  const soloManubri = alternativeTipizzate(ex('back_squat'), CATALOGO, { attrezzi: ['manubri'] });
  assert.equal(soloManubri[0].tipo, 'attrezzatura');
  assert.ok(soloManubri[0].esercizi.length > 0);
  for (const e of soloManubri[0].esercizi) assert.ok(e.equipment.includes('corpo-libero') || e.equipment.includes('manubri'), e.id);
  // chi ha tutto quello che serve non vede il gruppo
  assert.ok(!alternativeTipizzate(ex('back_squat'), CATALOGO, { attrezzi: ['bilanciere', 'rack'] }).some((g) => g.tipo === 'attrezzatura'));
});

test('alternative: meno impegnative senza salti; esercizi da evitare esclusi; ordine per la sostituzione', () => {
  const leggere = alternativeTipizzate(ex('back_squat'), CATALOGO).find((g) => g.tipo === 'leggera');
  assert.ok(leggere && leggere.esercizi.every((e) => e.level < 3 && e.categoria !== 'pliometria'));
  assert.match(TIPI_ALTERNATIVA.leggera.perche, /Non è un consiglio medico/);
  assert.ok(!tutti(alternativeTipizzate(ex('back_squat'), CATALOGO, { evita: ['front_squat'] })).includes('front_squat'));
  const ordine = preferitiPerSostituzione(ex('back_squat'), CATALOGO, { alternativeScheda: ['leg_press'] });
  assert.equal(ordine[0], 'leg_press');
  assert.ok(ordine.indexOf('front_squat') < ordine.indexOf('goblet_squat'));
  assert.ok(ordine.length <= 10 && !ordine.includes('back_squat'));
});
