// Superset nella creazione guidata (0.23.0): il motore abbina solo lavori complementari compatibili (regole di core/superset.js),
// sempre per chi ha esperienza, per chi inizia solo se serve a stare nel tempo; le coppie restano valide dopo ogni cambio
// della bozza (aggiunte, tagli per il tempo, sostituzioni). Fonte dell'efficienza: MB55 (Zhang 2025); le regole sono scelte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { emptyProfile } from '../public/js/core/profile.js';
import { generaBozza, sostituisciInBozza } from '../public/js/core/generatore.js';
import { normalizza } from '../public/js/core/superset.js';
import { durataSeduta } from '../public/js/core/durata.js';

const exMap = CATALOGO_MAP;
const P = (x) => ({ ...emptyProfile(), ...x });
const bozza = (profilo, opzioni = {}) => generaBozza({ profilo, esercizi: CATALOGO, opzioni });
const coppie = (r) => r.draft.sessions.flatMap((s) => s.exercises.map((pe, i) => (pe.abbinato ? [s.exercises[i - 1], pe] : null)).filter(Boolean));
const ULTIMATE = { esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Prestazione nello sport', sport: 'Ultimate', giorniSettimana: 2, minutiSeduta: 60 };

test('superset del motore: ogni coppia è valida, mai principali, salti, potenza, sprint, equilibrio o mobilità', () => {
  let viste = 0;
  for (const esperienzaPalestra of ['Nessuna o quasi', '1–3 anni', 'Più di 3 anni'])
    for (const giorniSettimana of [1, 2, 3, 4])
      for (const minutiSeduta of [40, 60, 90])
        for (const [sport, obiettivoPrimario] of [['Ultimate', 'Prestazione nello sport'], ['Nessuno sport', 'Massa muscolare'], ['Nessuno sport', 'Forza']]) {
          for (const opz of [{}, { superset: true }]) {
          const r = bozza(P({ esperienzaPalestra, giorniSettimana, minutiSeduta, sport, obiettivoPrimario, faseStagione: 'Fuori stagione' }), opz);
          for (const s of r.draft.sessions) {
            assert.deepEqual(normalizza(s.exercises, exMap).rimossi, [], `${s.name}: coppia non valida`);
            s.exercises.forEach((pe, i) => { if (pe.abbinato) assert.ok(i > 0 && !s.exercises[i - 1].abbinato, 'solo coppie'); });
          }
          for (const [a, b] of coppie(r)) {
            viste++;
            for (const pe of [a, b]) {
              const e = exMap.get(pe.exerciseId);
              assert.notEqual(pe.ruolo, 'principale', `${e.id}: principale in superset`);
              assert.ok(!['pliometria', 'potenza', 'condizionamento', 'mobilita'].includes(e.categoria), `${e.id}: non abbinabile`);
              assert.notEqual(e.pattern, 'balance', `${e.id}: equilibrio in superset`);
            }
          }
          if (r.draft.sessions.some((s) => s.exercises.some((pe) => pe.abbinato))) assert.ok(r.spiegazione.some((t) => /Superset.*MB55/.test(t)), 'il perché è dichiarato');
          }
        }
  assert.ok(viste > 50, 'la matrice produce davvero dei superset');
});

test('superset del motore: di default solo se serve per il tempo; sempre solo con superset: true e con esperienza; mai con superset: false', () => {
  const lungo = bozza(P({ ...ULTIMATE, minutiSeduta: 120 }));
  assert.equal(coppie(lungo).length, 0, 'con il tempo che basta nessun superset: la seduta non si accorcia da sola');
  const corto = bozza(P({ ...ULTIMATE, minutiSeduta: 40 }));
  assert.ok(coppie(corto).length > 0, 'con poco tempo: superset prima di togliere lavoro');
  assert.ok(corto.spiegazione.some((t) => /Solo dove servono a stare nei 40 minuti/.test(t)));
  const inizio = bozza(P({ ...ULTIMATE, esperienzaPalestra: 'Nessuna o quasi', minutiSeduta: 40 }));
  assert.ok(coppie(inizio).length > 0, 'chi inizia con poco tempo: superset prima di togliere lavoro');
  assert.ok(coppie(bozza(P(ULTIMATE), { superset: true })).length > 0, 'richiesti, con esperienza');
  assert.equal(coppie(bozza(P({ ...ULTIMATE, esperienzaPalestra: 'Nessuna o quasi', minutiSeduta: 120 }), { superset: true })).length, 0, 'chi inizia: mai senza bisogno di tempo');
  assert.equal(coppie(bozza(P(ULTIMATE), { superset: false })).length, 0);
});

test('superset del motore: fanno risparmiare tempo e il tempo liberato resta alla scheda, non oltre i minuti', () => {
  const con = bozza(P(ULTIMATE), { superset: true });
  const senza = bozza(P(ULTIMATE), { superset: false });
  const serie = (r) => r.draft.sessions.flatMap((s) => s.exercises).reduce((t, pe) => t + pe.sets, 0);
  assert.ok(serie(con) >= serie(senza), 'con i superset non si perde lavoro');
  for (const s of con.draft.sessions) assert.ok(durataSeduta(s, exMap).minuti <= 60);
});

test('superset del motore: una sostituzione con un esercizio non compatibile scioglie la coppia, senza bloccare', () => {
  const r = bozza(P(ULTIMATE), { superset: true });
  const [a, b] = coppie(r)[0];
  const exA = exMap.get(a.exerciseId);
  // stesso gruppo muscolare del primo: per le regole non si abbina
  const nuovo = CATALOGO.find((e) => e.gruppo === exA.gruppo && e.id !== exA.id && e.categoria === exMap.get(b.exerciseId).categoria && e.measure === exMap.get(b.exerciseId).measure)
    || CATALOGO.find((e) => e.gruppo === exA.gruppo && e.id !== exA.id && e.categoria !== 'pliometria');
  const r2 = sostituisciInBozza(r, b.id, nuovo, { profilo: P(ULTIMATE), esercizi: CATALOGO });
  for (const s of r2.draft.sessions) assert.deepEqual(normalizza(s.exercises, exMap).rimossi, []);
  const s2 = r2.draft.sessions.find((s) => s.exercises.some((pe) => pe.exerciseId === nuovo.id));
  assert.ok(!s2.exercises.find((pe) => pe.exerciseId === nuovo.id).abbinato, 'coppia sciolta');
});

test('modello a 2 sedute per chi gioca: polpacci nella seconda seduta se c\'è il tempo', () => {
  const r = bozza(P({ ...ULTIMATE, minutiSeduta: 90 }));
  assert.ok(r.draft.sessions.some((s) => s.exercises.some((pe) => exMap.get(pe.exerciseId).pattern === 'calf')));
});
