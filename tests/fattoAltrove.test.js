// 0.24.0 — «Lavori che fai già altrove» e nuovo protocollo: sprint in campo e mobilità/riscaldamento fatti per conto proprio non
// entrano né nella creazione guidata né nella richiesta a Claude; le sedute non si accorciano da sole (superset solo per il tempo);
// la richiesta chiede di cambiare il meno possibile e di non togliere esercizi per risparmiare tempo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { emptyProfile, validaProfilo, FATTO_ALTROVE, giaFattoAltrove, prioritaAltrove } from '../public/js/core/profile.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { controlliProgramma } from '../public/js/core/qualitaProgramma.js';
import { buildSummary, buildRequestText } from '../public/js/core/proposteAI.js';

const P = (x) => ({ ...emptyProfile(), ...x });
const ULTIMATE = {
  esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Prestazione nello sport', sport: 'Ultimate', giorniSettimana: 3, minutiSeduta: 110,
  priorita: ['resistenza', 'potenza', 'velocita'], faseStagione: 'Fuori stagione',
};
const ids = (r) => r.draft.sessions.flatMap((s) => s.exercises.map((pe) => pe.exerciseId));
const bozza = (profilo, opzioni = {}) => generaBozza({ profilo, esercizi: CATALOGO, opzioni });

test('profilo: «lavori che fai già altrove» è facoltativo, validato e riconosce gli esercizi giusti', () => {
  assert.deepEqual(emptyProfile().fattoAltrove, []);
  const ok = validaProfilo({ fattoAltrove: ['sprint', 'mobilita', 'sprint'] });
  assert.ok(ok.ok);
  assert.deepEqual(ok.fields.fattoAltrove, ['sprint', 'mobilita']);
  assert.ok(validaProfilo({ fattoAltrove: ['salti'] }).errors.fattoAltrove);
  assert.deepEqual(Object.keys(FATTO_ALTROVE), ['sprint', 'mobilita']);
  const E = (id) => CATALOGO_MAP.get(id);
  assert.ok(giaFattoAltrove(E('acceleration_sprint'), ['sprint']));
  assert.ok(giaFattoAltrove(E('repeated_sprint'), ['sprint']));
  assert.ok(giaFattoAltrove(E('hip_9090'), ['mobilita']));
  assert.ok(giaFattoAltrove(E('open_book'), { fattoAltrove: ['mobilita'] }.fattoAltrove));
  assert.ok(!giaFattoAltrove(E('hip_9090'), ['sprint']));
  assert.ok(!giaFattoAltrove(E('cmj'), ['sprint', 'mobilita']), 'i salti non sono sprint');
  assert.ok(!giaFattoAltrove(E('decel_stick'), ['sprint', 'mobilita']), 'la frenata resta in palestra');
  assert.ok(!giaFattoAltrove(E('acceleration_sprint'), []));
  assert.deepEqual([...prioritaAltrove({ fattoAltrove: ['sprint'] })].sort(), ['resistenza', 'velocita']);
  assert.deepEqual([...prioritaAltrove({})], []);
});

test('creazione guidata: niente sprint né mobilità fatti altrove, nemmeno come variante, e lo dice', () => {
  const senza = bozza(P(ULTIMATE));
  assert.ok(ids(senza).some((id) => ['acceleration_sprint', 'repeated_sprint'].includes(id)), 'senza dichiarazione lo sprint resta proposto come prima');
  for (const variante of [0, 1, 2, 3]) {
    const r = bozza(P({ ...ULTIMATE, priorita: ['resistenza', 'velocita', 'mobilita'], fattoAltrove: ['sprint', 'mobilita'] }), { variante });
    for (const id of ids(r)) assert.ok(!giaFattoAltrove(CATALOGO_MAP.get(id), ['sprint', 'mobilita']), `${id}: già fatto altrove`);
    assert.ok(r.spiegazione.some((t) => /Non inclusi perché li fai già altrove/.test(t)), 'il perché è dichiarato');
    assert.ok(!r.spiegazione.some((t) => /Posti non riempiti/.test(t) && /sprint|mobilità/i.test(t)), 'nessun «posto non riempito» per ciò che è fatto altrove');
    assert.ok(!r.controlli.some((c) => /^priorita:(resistenza|velocita|mobilita)$/.test(c.id)), 'le priorità servite altrove non si segnalano come non allenate');
  }
  // chi fa solo gli sprint altrove tiene la mobilità richiesta come priorità
  const soloSprint = bozza(P({ ...ULTIMATE, priorita: ['mobilita'], fattoAltrove: ['sprint'] }));
  assert.ok(ids(soloSprint).some((id) => CATALOGO_MAP.get(id).categoria === 'mobilita'));
});

test('creazione guidata: le sedute non si accorciano da sole (superset solo per stare nel tempo)', () => {
  const r = bozza(P(ULTIMATE));
  const coppie = r.draft.sessions.flatMap((s) => s.exercises.filter((pe) => pe.abbinato));
  assert.equal(coppie.length, 0, 'con 110 minuti la bozza non usa superset per accorciare');
  const stretta = bozza(P({ ...ULTIMATE, minutiSeduta: 40 }));
  assert.ok(stretta.draft.sessions.some((s) => s.exercises.some((pe) => pe.abbinato)), 'con poco tempo si usano prima di togliere lavoro');
});

test('controllo della scheda: segnala un esercizio fatto altrove (suggerimento) e ignora le priorità servite altrove', () => {
  const exMap = CATALOGO_MAP;
  const version = { id: 'v', number: 1, sessions: [{ id: 's', name: 'A', order: 0, weekdays: [2], exercises: [
    { id: 'p1', exerciseId: 'hip_9090', sets: 2, repsMin: 6, repsMax: 8 },
    { id: 'p2', exerciseId: 'back_squat', sets: 3, repsMin: 4, repsMax: 6, rpe: 8, restSec: 180 },
  ] }] };
  const c = controlliProgramma({ version, exMap, profile: P({ fattoAltrove: ['mobilita', 'sprint'], priorita: ['resistenza', 'mobilita'] }) });
  const x = c.find((y) => y.id.startsWith('altrove:'));
  assert.ok(x && x.livello === 'suggerimento' && /già altrove/.test(x.testo), JSON.stringify(c.map((y) => y.id)));
  assert.ok(!c.some((y) => /^priorita:(resistenza|mobilita)$/.test(y.id)));
  const senza = controlliProgramma({ version, exMap, profile: P({ priorita: ['resistenza'] }) });
  assert.ok(!senza.some((y) => y.id.startsWith('altrove:')));
  assert.ok(senza.some((y) => y.id === 'priorita:resistenza'), 'senza la dichiarazione la priorità resta segnalata');
});

test('richiesta a Claude: esercizi fatti altrove fuori da allowedExercises, regole nuove nel testo', () => {
  const profile = { esperienzaPalestra: '1–3 anni', giorniSettimana: 3, minutiSeduta: 110, priorita: ['resistenza'], fattoAltrove: ['sprint', 'mobilita'], nome: 'X' };
  const s = buildSummary({ today: '2026-12-07', profile, programs: [], exercises: CATALOGO });
  assert.deepEqual(s.athlete.fattoAltrove, ['sprint', 'mobilita']);
  for (const e of s.allowedExercises) assert.ok(!giaFattoAltrove(CATALOGO_MAP.get(e.id), ['sprint', 'mobilita']), `${e.id} non dovrebbe essere offerto`);
  assert.ok(s.allowedExercises.some((e) => e.id === 'cmj') && s.allowedExercises.some((e) => e.id === 'decel_stick'), 'il resto resta offerto');
  const testo = buildRequestText(s);
  assert.match(testo, /22\. CAMBIA IL MENO POSSIBILE/);
  assert.match(testo, /23\. LAVORI FATTI ALTROVE/);
  assert.match(testo, /LIMITE, non un obiettivo da ridurre/);
  assert.match(testo, /Usali SOLO se la seduta senza superset supera i minuti/);
  assert.match(testo, /non toglierli per fare spazio a novità né per accorciare la seduta/);
  // senza dichiarazione tutto è offerto come prima
  const s2 = buildSummary({ today: '2026-12-07', profile: { ...profile, fattoAltrove: [] }, programs: [], exercises: CATALOGO });
  assert.ok(s2.allowedExercises.some((e) => e.id === 'acceleration_sprint') && s2.allowedExercises.some((e) => e.id === 'hip_9090'));
  // se il profilo non va alla richiesta, nemmeno la dichiarazione
  const s3 = buildSummary({ today: '2026-12-07', profile, programs: [], exercises: CATALOGO }, { profilo: false });
  assert.ok(s3.allowedExercises.some((e) => e.id === 'acceleration_sprint'));
});
