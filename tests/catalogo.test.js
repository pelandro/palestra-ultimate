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
  const vecchio = newPrescription({ id: 'mio', measure: 'kg_reps', laterality: 'bilaterale' }); // esercizio personalizzato senza «come proporlo»: valori di sempre
  assert.deepEqual([vecchio.sets, vecchio.repsMin, vecchio.repsMax, vecchio.rpe, vecchio.restSec], [3, 5, 8, null, null]);
  const squat = newPrescription(CATALOGO_MAP.get('back_squat')); // gli esercizi del nucleo hanno la proposta dal documento
  assert.deepEqual([squat.sets, squat.repsMin, squat.repsMax, squat.rpe, squat.restSec], [4, 3, 6, 8, 180]);
  // nei lavori unilaterali le serie sono per lato (e solo le prescrizioni nuove lo dicono: quelle vecchie contano le righe)
  assert.equal(newPrescription(CATALOGO_MAP.get('bulgarian_split_squat')).perLato, true);
  assert.equal(newPrescription(CATALOGO_MAP.get('back_squat')).perLato, false);
  // una scheda costruita con le prescrizioni di partenza è valida per l'importazione
  const bozza = { name: 'Schiena e braccia', sessions: [{ name: 'A', exercises: ['barbell_row', 'chin_up', 'seated_cable_row', 'barbell_curl', 'hammer_curl', 'triceps_pushdown', 'plank'].map((id) => { const p = newPrescription(CATALOGO_MAP.get(id)); return { exerciseId: id, sets: p.sets, repsMin: p.repsMin ?? undefined, repsMax: p.repsMax ?? undefined, durationMin: p.durationMin ?? undefined, durationMax: p.durationMax ?? undefined, rpe: p.rpe ?? undefined, restSec: p.restSec ?? undefined }; }) }] };
  assert.deepEqual(validateProgramDraft(bozza, new Set(CATALOGO.map((e) => e.id))).errors || [], []);
});

// ---- Proposta iniziale e ruolo: uguali per gli esercizi per l'Ultimate e per quelli generali
test('catalogo: ogni esercizio, del nucleo o generale, ha una proposta iniziale coerente e un ruolo', async () => {
  const { RUOLI } = await import('../public/js/core/catalogoNucleo.js');
  for (const e of CATALOGO) {
    const p = e.proposta;
    assert.ok(p, `${e.id}: manca la proposta iniziale`);
    assert.ok(Object.keys(RUOLI).includes(e.ruolo), `${e.id}: ruolo «${e.ruolo}» non valido`);
    assert.ok(['documento', 'orientativo'].includes(p.fonte), `${e.id}: la proposta deve dire da dove viene`);
    assert.ok(p.nota.length >= 30, `${e.id}: nota troppo breve`);
    assert.ok(p.sets >= 1 && p.sets <= 6, `${e.id}: serie`);
    assert.ok(p.restSec >= 0 && p.restSec <= 300, `${e.id}: recupero`);
    assert.ok(p.rpe === null || (p.rpe >= 6 && p.rpe <= 10), `${e.id}: RPE`);
    const tempo = e.measure === 'time' || e.measure === 'kg_time';
    // le spinte contro i fermi durano 3–5 s: sono le tenute d'integrazione (soloSuProposta), mai scelte dalla creazione
    if (tempo) assert.ok(p.durationMin >= (e.soloSuProposta ? 3 : 5) && p.durationMax >= p.durationMin && p.durationMax <= 120, `${e.id}: durata`);
    else assert.ok(p.repsMin >= 1 && p.repsMax >= p.repsMin && p.repsMax <= 30, `${e.id}: ripetizioni`);
    // senza sforzo da graduare: mobilità, salti e lanci (massima intenzione, mai a cedimento)
    if (e.categoria === 'mobilita' || e.categoria === 'pliometria') assert.equal(p.rpe, null, `${e.id}: niente RPE`);
  }
});

test('catalogo: le proposte dei salti rispettano le fasce del documento (poche ripetizioni, recuperi lunghi)', () => {
  for (const e of CATALOGO.filter((x) => x.categoria === 'pliometria')) {
    const p = e.proposta;
    assert.ok(p.sets * p.repsMax <= 20, `${e.id}: troppi contatti per una proposta di partenza`);
    assert.ok(p.restSec >= 90 && p.restSec <= 180, `${e.id}: recupero tra 90 secondi e 3 minuti (MB8)`);
  }
  // le forze principali: 3–5 serie da 3–6, recupero lungo
  for (const id of ['back_squat', 'front_squat', 'trap_bar_deadlift', 'deadlift']) {
    const p = CATALOGO_MAP.get(id).proposta;
    assert.ok(p.sets >= 3 && p.sets <= 5 && p.repsMin >= 3 && p.repsMax <= 6 && p.restSec >= 120, id);
  }
  assert.equal(CATALOGO_MAP.get('nordic_curl').proposta.sets, 3);
  assert.equal(CATALOGO_MAP.get('nordic_curl').proposta.repsMin, 4);
  assert.equal(CATALOGO_MAP.get('nordic_curl').proposta.repsMax, 8);
});

test('catalogo: i ruoli dicono dove la continuità è la regola', async () => {
  const { RUOLI_CONTINUI } = await import('../public/js/core/catalogoNucleo.js');
  assert.deepEqual(RUOLI_CONTINUI, ['principale', 'potenza', 'prevenzione']);
  for (const id of ['back_squat', 'trap_bar_deadlift', 'bulgarian_split_squat', 'pull_up']) assert.equal(CATALOGO_MAP.get(id).ruolo, 'principale', id);
  for (const id of ['cmj', 'broad_jump', 'medball_rotational_throw']) assert.equal(CATALOGO_MAP.get(id).ruolo, 'potenza', id);
  for (const id of ['nordic_curl', 'copenhagen_plank']) assert.equal(CATALOGO_MAP.get(id).ruolo, 'prevenzione', id);
  assert.equal(CATALOGO_MAP.get('hip_9090').ruolo, 'mobilita');
});

test('catalogo: contesto coerente (misura, carico, lato, sforzo e recuperi della proposta)', () => {
  const PESI = ['bilanciere', 'manubri', 'kettlebell', 'trap-bar', 'macchina', 'cavo'];
  for (const e of CATALOGO) {
    const pr = e.proposta || {};
    const tempo = e.measure === 'time' || e.measure === 'kg_time';
    assert.ok(tempo ? pr.repsMin == null : pr.durationMin == null, `${e.id}: la proposta usa la stessa misura dell'esercizio`);
    if (e.measure.startsWith('kg')) assert.ok(e.pesoCorporeo || e.equipment.some((x) => x !== 'corpo-libero'), `${e.id}: carico senza attrezzi né peso corporeo`);
    // nelle spinte contro i fermi il bilanciere non si muove: non c'è un carico da registrare
    else if (e.categoria !== 'mobilita' && !e.soloSuProposta) assert.ok(!e.equipment.some((x) => PESI.includes(x)), `${e.id}: attrezzi con carico ma misura senza kg`);
    if (e.laterality === 'unilaterale') assert.match(e.instructions + (pr.nota || ''), /lato|gamba|braccio|piede|mano|cambia/i, `${e.id}: unilaterale senza indicare il lato`);
    if (['mobilita', 'pliometria'].includes(e.categoria)) assert.equal(pr.rpe ?? null, null, `${e.id}: niente RPE per mobilità e salti`);
    if (['pliometria', 'potenza'].includes(e.categoria) && pr.restSec != null) assert.ok(pr.restSec >= 60, `${e.id}: recupero lungo per il lavoro esplosivo`);
    if (e.categoria === 'forza' && e.ruolo === 'principale' && pr.restSec != null) assert.ok(pr.restSec >= 90, `${e.id}: recupero lungo per i principali`);
    assert.ok(![...(e.regress || []), ...(e.progress || []), ...(e.equivalents || [])].includes(e.id), `${e.id}: relazione con se stesso`);
  }
});

test('catalogo: esercizi 0.23.0 (equilibrio, sprint di accelerazione, tenute pesanti) con fonte in docs/kit/07', () => {
  for (const id of ['single_leg_balance', 'acceleration_sprint', 'iso_split_squat', 'iso_calf_hold']) {
    const e = CATALOGO_MAP.get(id);
    assert.ok(e, id);
    assert.equal(e.ambito, 'ultimate');
    assert.equal(e.proposta.fonte, 'orientativo', `${id}: dose orientativa, non presa dalle ricerche`);
    assert.match(e.proposta.nota, /docs\/kit\/07/);
    assert.ok(e.caution.length > 20 && e.stop.length > 20, id);
  }
  assert.match(CATALOGO_MAP.get('single_leg_balance').caution, /calcio/, 'si dice che le prove vengono dal calcio');
  assert.match(CATALOGO_MAP.get('iso_split_squat').caution, /non lo sostituisce/);
});

test('catalogo: tenute d\'integrazione (0.57): si aggiungono solo a mano o su proposta e non contano nel volume', async () => {
  const { generaBozza } = await import('../public/js/core/generatore.js');
  const { volumePrevisto } = await import('../public/js/core/volume.js');
  const { volumeFrazionario } = await import('../public/js/core/muscoli.js');
  const { alternativePerMotivo } = await import('../public/js/core/sostituzione.js');
  const { PROFILI } = await import('./aiuti/profili.js');
  const speciali = CATALOGO.filter((e) => e.soloSuProposta);
  assert.deepEqual(speciali.map((e) => e.id).sort(), ['iso_bracing', 'iso_cocontraction_arm', 'iso_pin_press', 'iso_pin_pull', 'iso_pin_squat']);
  for (const e of speciali) {
    assert.match(e.proposta.nota, /docs\/kit\/08/, e.id);
    assert.ok(e.caution.length > 20 && e.stop.length > 20, e.id);
    const version = { sessions: [{ id: 's', exercises: [newPrescription(e)] }] };
    assert.equal(volumePrevisto(version, CATALOGO_MAP).serie, 0, `${e.id}: non è una serie allenante`);
    assert.deepEqual(volumeFrazionario(version, CATALOGO_MAP).muscoli, {}, e.id);
  }
  for (const profilo of Object.values(PROFILI)) {
    const scelti = generaBozza({ profilo, esercizi: CATALOGO }).draft.sessions.flatMap((s) => s.exercises.map((pe) => pe.exerciseId));
    assert.deepEqual(scelti.filter((id) => CATALOGO_MAP.get(id).soloSuProposta), []);
  }
  for (const motivo of ['occupato', 'non-piace', 'disagio', 'fermo']) {
    const alternative = alternativePerMotivo({ ex: CATALOGO_MAP.get('back_squat'), esercizi: CATALOGO, motivo });
    assert.ok(alternative.every((a) => !a.ex.soloSuProposta), motivo);
  }
});

test('catalogo: polpacci con contrazioni ripetute da 3 s, conservate quando la prescrizione si ricostruisce', async () => {
  const { campiTenuta, ritmoDi } = await import('../public/js/core/isometrie.js');
  const { describePlan } = await import('../public/js/core/programs.js');
  const pe = newPrescription(CATALOGO_MAP.get('iso_calf_hold'));
  assert.deepEqual(ritmoDi(pe), { n: 4, su: 3, giu: 3 });
  assert.equal(pe.sets, 5);
  assert.equal(pe.durationMax, 21); // 4 contrazioni da 3 s con 3 pause da 3 s
  assert.deepEqual(campiTenuta(pe).tenuta, { scopo: 'tendine', posizione: 'Caviglia neutra', ritmo: { n: 4, su: 3, giu: 3 } });
  assert.match(describePlan(pe, 'kg_time'), /4 contrazioni da 3 s/);
  // le prescrizioni salvate prima, senza ritmo, restano com'erano
  assert.deepEqual(campiTenuta({ tenuta: { scopo: 'tendine' } }).tenuta, { scopo: 'tendine' });
  assert.equal(ritmoDi({ tenuta: { ritmo: { n: 4, su: 0, giu: 3 } } }), null);
  // contrazioni senza carico: solo il ritmo, senza scopo
  assert.deepEqual(campiTenuta(newPrescription(CATALOGO_MAP.get('iso_bracing'))).tenuta, { ritmo: { n: 10, su: 2, giu: 2 } });
});
