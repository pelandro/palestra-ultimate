// Prescrizione consigliata: dipende da esperienza, fase, priorità e (se passata) gara vicina; ogni modifica ha il suo perché.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { prescrizioneConsigliata, livelloAtleta } from '../public/js/core/prescrizione.js';
import { qualitaDi } from '../public/js/core/qualitaAtletiche.js';
import { emptyProfile } from '../public/js/core/profile.js';
import { newPrescription } from '../public/js/core/programs.js';

const ex = (id) => CATALOGO_MAP.get(id);
const campi = (pe) => [pe.sets, pe.repsMin, pe.repsMax, pe.rpe, pe.restSec];

test('prescrizione: senza profilo restano i valori del catalogo, con il motivo dichiarato', () => {
  const c = prescrizioneConsigliata(ex('back_squat'), { profilo: emptyProfile() });
  assert.deepEqual(campi(c.pe), campi(newPrescription(ex('back_squat'))));
  assert.equal(c.affidabilita, 'documento');
  assert.ok(c.motivi.some((m) => /non indicata/.test(m.testo)));
  assert.equal(prescrizioneConsigliata(ex('goblet_squat')).affidabilita, 'orientativo');
});

test('prescrizione: esperienza breve → meno serie nei principali, RPE più basso, avviso sugli esercizi avanzati', () => {
  const profilo = { ...emptyProfile(), esperienzaPalestra: 'Nessuna o quasi' };
  assert.equal(livelloAtleta(profilo), 'principiante');
  const c = prescrizioneConsigliata(ex('back_squat'), { profilo });
  assert.equal(c.pe.sets, 3);
  assert.equal(c.pe.rpe, 7);
  assert.ok(c.avvisi.some((a) => /avanzato/.test(a.testo)));
  assert.ok(c.motivi.every((m) => m.fonte), 'ogni motivo ha la provenienza');
  assert.ok(c.motivi.some((m) => m.fonte.includes('MB32')));
  // un esperto parte dai valori del catalogo
  assert.deepEqual(campi(prescrizioneConsigliata(ex('back_squat'), { profilo: { ...profilo, esperienzaPalestra: 'Più di 3 anni' } }).pe), campi(newPrescription(ex('back_squat'))));
  // la mobilità e i salti non hanno RPE da abbassare
  assert.equal(prescrizioneConsigliata(ex('cmj'), { profilo }).pe.rpe, null);
});

test('prescrizione: in stagione una serie in meno con stesse ripetizioni; gara vicina → circa metà delle serie, carico invariato', () => {
  const base = newPrescription(ex('back_squat'));
  const stag = prescrizioneConsigliata(ex('back_squat'), { profilo: { ...emptyProfile(), faseStagione: 'In stagione' } }).pe;
  assert.equal(stag.sets, base.sets - 1);
  assert.deepEqual([stag.repsMin, stag.repsMax, stag.rpe], [base.repsMin, base.repsMax, base.rpe]);
  const gara = prescrizioneConsigliata(ex('back_squat'), { fase: 'settimana-gara' }).pe;
  assert.equal(gara.sets, 2);
  assert.deepEqual([gara.repsMin, gara.repsMax, gara.rpe], [base.repsMin, base.repsMax, base.rpe]);
  // la prevenzione non si taglia vicino alla gara
  assert.equal(prescrizioneConsigliata(ex('nordic_curl'), { fase: 'settimana-gara' }).pe.sets, newPrescription(ex('nordic_curl')).sets);
});

test('prescrizione: una priorità aggiunge una serie solo agli esercizi che la allenano, entro 5', () => {
  const profilo = { ...emptyProfile(), priorita: ['frenata'] };
  assert.equal(prescrizioneConsigliata(ex('decel_stick'), { profilo }).pe.sets, newPrescription(ex('decel_stick')).sets + 1);
  assert.equal(prescrizioneConsigliata(ex('db_curl'), { profilo }).pe.sets, newPrescription(ex('db_curl')).sets);
  const forte = prescrizioneConsigliata(ex('trap_bar_deadlift'), { profilo: { ...emptyProfile(), priorita: ['forza'] } }).pe;
  assert.ok(forte.sets <= 5);
});

test('prescrizione: potenza con carico entro circa 24 ripetizioni in tutto anche dopo la serie in più', () => {
  const c = prescrizioneConsigliata(ex('kb_swing'), { profilo: { ...emptyProfile(), priorita: ['potenza'] } });
  assert.ok(c.pe.sets * c.pe.repsMax <= 24, `${c.pe.sets} × ${c.pe.repsMax}`);
  assert.ok(c.pe.repsMin <= c.pe.repsMax);
});

test('qualità atletiche: frenata, velocità, prevenzione e forza riconosciute dai metadati', () => {
  assert.ok(qualitaDi(ex('decel_stick')).has('frenata'));
  assert.ok(qualitaDi(ex('lateral_lunge')).has('frenata'));
  assert.ok(qualitaDi(ex('broad_jump')).has('velocita'));
  assert.ok(qualitaDi(ex('nordic_curl')).has('prevenzione'));
  assert.ok(qualitaDi(ex('back_squat')).has('forza'));
  assert.ok(!qualitaDi(ex('db_curl')).has('forza'));
  assert.ok(qualitaDi(ex('repeated_sprint')).has('resistenza'));
});
