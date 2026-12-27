// 0.57: salti nella settimana (partenza, crescita, tetto, gare) e tenute proposte secondo la situazione. Dati inventati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../public/js/core/catalog.js';
import { newPrescription, validateProgramDraft } from '../public/js/core/programs.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { contattiSettimana, controlliVolume } from '../public/js/core/volume.js';
import { revisioneScheda, applicaVariazioni, testoVariazione } from '../public/js/core/progressione.js';
import { pianificaSettimana } from '../public/js/core/settimana.js';
import { controlliProgramma } from '../public/js/core/qualitaProgramma.js';
import { tenutaGara, tenutaScheda, spintaPerStallo } from '../public/js/core/tenuteProposte.js';
import { ritmoDi } from '../public/js/core/isometrie.js';
import { sedutaPochiSalti } from '../public/js/core/serieLeggere.js';
import { emptyProfile } from '../public/js/core/profile.js';
import { p } from '../public/js/core/parametri.js';
import { PROFILI } from './aiuti/profili.js';

const exMap = new Map(CATALOGO.map((e) => [e.id, e]));
const P = (x = {}) => ({ ...emptyProfile(), ...x });
const pe = (id, x = {}) => ({ ...newPrescription(exMap.get(id)), ...x });
const scheda = (...sedute) => ({ sessions: sedute.map((exercises, i) => ({ id: `s${i}`, name: `Seduta ${i + 1}`, order: i, weekdays: [], exercises })) });
const motivo = { motivoId: 'nuova-capacita', motivo: 'Prova' };
const ADESSO = '2026-12-20T10:00:00.000Z';

// una seduta completa con la qualità indicata per i salti
function seduta(date, version, { quality = 'mantenuta', sessione = 0 } = {}) {
  const s = version.sessions[sessione];
  return {
    id: `w-${date}`, date, status: 'completata', source: { programId: 'pr', sessionId: s.id },
    entries: s.exercises.map((x, i) => ({
      id: `e${i}`, exerciseId: x.exerciseId, exerciseName: exMap.get(x.exerciseId).name, measure: exMap.get(x.exerciseId).measure, plan: { ...x },
      sets: Array.from({ length: x.sets }, (_, n) => ({ id: `s${i}-${n}`, done: true, reps: x.repsMax, quality })),
    })),
  };
}

test('salti: la creazione guidata parte nella fascia, o dice perché non ci arriva', () => {
  let conSalti = 0;
  for (const profilo of Object.values(PROFILI)) {
    const r = generaBozza({ profilo, esercizi: CATALOGO });
    const n = contattiSettimana(r.draft, exMap);
    if (!n) continue;
    conSalti++;
    assert.ok(n <= p('plio.contattiSettimanaMax'), `${n} contatti`);
    const frase = r.spiegazione.find((t) => t.startsWith('Salti:'));
    assert.ok(frase, 'il numero si dichiara');
    if (n < p('plio.contattiSettimanaMin')) assert.match(frase, /non bastano/);
  }
  assert.ok(conSalti >= 3);
});

test('salti: con la qualità mantenuta si propone una ripetizione in più, un esercizio per volta, e poi si aspetta', () => {
  const version = scheda([pe('broad_jump', { sets: 4, repsMin: 3, repsMax: 3 }), pe('tuck_jump', { sets: 4, repsMin: 5, repsMax: 5 })]);
  const workouts = [seduta('2026-12-07', version), seduta('2026-12-14', version)];
  const base = { version, programId: 'pr', exMap, workouts, oggi: '2026-12-20' };
  const piu = revisioneScheda(base).filter((d) => d.contatti);
  assert.equal(piu.length, 1, 'un salto alla volta');
  assert.equal(piu[0].azione, 'aumenta');
  assert.deepEqual([piu[0].proposta.repsMin, piu[0].proposta.repsMax], [4, 4]);
  const res = applicaVariazioni(version, [{ tipo: 'ripetizioni', peId: piu[0].peId, repsMin: 4, repsMax: 4, ...motivo }], exMap, ADESSO);
  assert.ok(res.ok);
  const dopo = revisioneScheda({ ...base, version: { sessions: res.sessions }, interventi: res.changeLog, oggi: '2026-12-21' });
  assert.equal(dopo.filter((d) => d.contatti).length, 0, 'appena aumentato: si aspetta');
  // qualità in calo: nessuna aggiunta
  const calo = revisioneScheda({ ...base, workouts: [workouts[0], seduta('2026-12-14', version, { quality: 'in-calo' })] });
  assert.equal(calo.filter((d) => d.contatti).length, 0);
});

test('salti: oltre il tetto settimanale si segnala', () => {
  const tanti = scheda([pe('tuck_jump', { sets: 4, repsMin: 10, repsMax: 10 }), pe('broad_jump', { sets: 4, repsMin: 10, repsMax: 10 })], [pe('tuck_jump', { sets: 4, repsMin: 10, repsMax: 10 }), pe('cmj', { sets: 2, repsMin: 5, repsMax: 5 })]);
  assert.ok(contattiSettimana(tanti, exMap) > p('plio.contattiTettoSettimana'));
  assert.ok(controlliVolume({ version: tanti, exMap }).some((c) => c.id === 'plio-settimana'));
});

test('gare: i soli salti il giorno prima di una partita abituale si segnalano, con più anticipo per chi è alle prime armi', () => {
  const version = scheda([pe('tuck_jump')]);
  version.sessions[0].weekdays = [4]; // giovedì
  const controlla = (profile) => controlliProgramma({ version, exMap, profile }).some((c) => c.id.startsWith('partita-prima'));
  assert.ok(controlla(P({ giorniPartita: [5] })), 'il giorno prima');
  assert.ok(!controlla(P({ giorniPartita: [6], esperienzaPalestra: '1–3 anni' })), 'due giorni prima, abituato');
  assert.ok(controlla(P({ giorniPartita: [6], esperienzaPalestra: 'Meno di 1 anno' })), 'due giorni prima, alle prime armi');
});

test('gare: in settimana di partita si dimezzano solo i salti, la scheda non cambia', () => {
  const version = scheda([pe('tuck_jump', { sets: 4 }), pe('back_squat', { sets: 4 })]);
  const eventi = [{ id: 'g', type: 'partita', date: '2026-12-26', status: 'programmato', title: 'Derby' }];
  const piano = pianificaSettimana({ version, exMap, date: ['2026-12-22'], eventi });
  assert.deepEqual(piano.sessions[0].exercises.map((x) => x.sets), [2, 4]);
  assert.ok(piano.cambi.some((c) => c.startsWith('Salti circa dimezzati')));
  assert.equal(version.sessions[0].exercises[0].sets, 4);
  assert.deepEqual(sedutaPochiSalti(version.sessions[0], exMap).exercises.map((x) => x.sets), [2, 4]);
  assert.ok(pianificaSettimana({ version, exMap, date: ['2026-12-22'] }).uguale, 'senza gare non cambia nulla');
});

test('tenute: polpacci al posto delle alzate, solo dopo due sedute, una volta sola e senza gare vicine', () => {
  const version = scheda([pe('tuck_jump'), pe('back_squat'), pe('standing_calf_raise')]);
  const workouts = [seduta('2026-12-07', version), seduta('2026-12-14', version)];
  const base = { version, programId: 'pr', exMap, profile: P({ sport: 'Ultimate' }), workouts };
  assert.equal(tenutaScheda({ ...base, workouts: workouts.slice(1) }), null);
  assert.equal(tenutaScheda({ ...base, novita: false }), null);
  const t = tenutaScheda(base);
  assert.equal(t.situazione, 'polpacci');
  assert.equal(t.variazione.tipo, 'sostituisci');
  assert.ok(t.sostegno.length > 20, 'dice quanto è sostenuta');
  const res = applicaVariazioni(version, [{ ...t.variazione, ...motivo }], exMap, ADESSO);
  assert.ok(res.ok, res.errors.join(' '));
  const nuova = res.sessions[0].exercises[2];
  assert.equal(nuova.exerciseId, 'iso_calf_hold');
  assert.equal(nuova.sets, 5);
  assert.deepEqual(ritmoDi(nuova), { n: 4, su: 3, giu: 3 });
  assert.ok(validateProgramDraft({ name: 'x', sessions: res.sessions }, new Set(exMap.keys()), exMap).ok);
  assert.equal(tenutaScheda({ ...base, version: { sessions: res.sessions }, interventi: res.changeLog }), null);
  assert.equal(tenutaScheda({ ...base, interventi: res.changeLog }), null, 'tolta dall\'utente: non si ripropone');
});

test('tenute: senza attrezzi e senza lavoro di braccia, contrazioni senza carico; con gli attrezzi nessuna tenuta', () => {
  const version = scheda([pe('push_up'), pe('split_squat')]);
  const workouts = [seduta('2026-12-07', version), seduta('2026-12-14', version)];
  const base = { version, programId: 'pr', exMap, workouts };
  const t = tenutaScheda({ ...base, profile: P({ attrezzatura: ['corpo-libero'] }) });
  assert.equal(t.situazione, 'senza-attrezzi');
  const res = applicaVariazioni(version, [{ ...t.variazione, ...motivo }], exMap, ADESSO);
  assert.ok(res.ok, res.errors.join(' '));
  assert.equal(res.sessions[0].exercises.at(-1).exerciseId, 'iso_cocontraction_arm');
  assert.match(testoVariazione(res.changeLog[0], exMap), /^Aggiunto Braccia/);
  assert.equal(tenutaScheda({ ...base, profile: P({ attrezzatura: ['manubri'] }) }), null);
  assert.equal(tenutaScheda({ ...base, profile: P() }), null, 'attrezzatura non dichiarata: non si suppone');
});

test('tenute: con una gara entro tre giorni, metà dello squat diventa spinta contro i fermi, solo per oggi', () => {
  const version = scheda([pe('back_squat', { sets: 4 }), pe('rdl')]);
  const events = [{ id: 'g', type: 'torneo', date: '2026-12-22', status: 'programmato', title: 'Torneo' }];
  const base = { session: version.sessions[0], exMap, events, today: '2026-12-20', profile: P({ esperienzaPalestra: '1–3 anni' }) };
  const t = tenutaGara(base);
  assert.deepEqual(t.session.exercises.map((x) => [x.exerciseId, x.sets]), [['back_squat', 2], ['iso_pin_squat', 3], ['rdl', version.sessions[0].exercises[1].sets]]);
  assert.equal(t.session.exercises[1].durationMax, 4);
  assert.equal(t.session.exercises[1].tenuta.posizione, 'A metà');
  assert.equal(version.sessions[0].exercises.length, 2, 'la scheda non cambia');
  assert.equal(tenutaGara({ ...base, today: '2026-12-10' }), null, 'gara lontana');
  assert.equal(tenutaGara({ ...base, profile: P({ esperienzaPalestra: 'Meno di 1 anno' }) }), null);
  assert.equal(tenutaGara({ ...base, profile: P({ attrezzatura: ['manubri'] }) }), null, 'senza rack');
});

test('tenute: la spinta contro i fermi si offre solo per i sollevamenti che la ammettono, al punto scelto', () => {
  const version = scheda([pe('back_squat')]);
  const pin = spintaPerStallo({ ex: exMap.get('back_squat'), version, exMap, profile: P() });
  assert.equal(pin.id, 'iso_pin_squat');
  assert.equal(spintaPerStallo({ ex: exMap.get('leg_press'), version, exMap }), null);
  const res = applicaVariazioni(version, [{ tipo: 'aggiungi', aSessionId: 's0', aExerciseId: pin.id, dopoPeId: version.sessions[0].exercises[0].id, posizione: 'Vicino alla fine', motivoId: 'stallo', motivo: 'Mi blocco in alto' }], exMap, ADESSO);
  assert.ok(res.ok);
  assert.equal(res.sessions[0].exercises[1].tenuta.posizione, 'Vicino alla fine');
  assert.equal(spintaPerStallo({ ex: exMap.get('back_squat'), version: { sessions: res.sessions }, exMap }), null, 'c\'è già');
});
