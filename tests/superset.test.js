// Superset: quali esercizi si possono abbinare, normalizzazione, ordine di esecuzione in seduta, import e variazioni.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO_MAP, CATALOGO } from '../public/js/core/catalog.js';
import { compatibili, normalizza, normalizzaRighe, sequenzaSerie, compagno, recuperoDelGiro } from '../public/js/core/superset.js';
import { newPrescription, validateProgramDraft, describePlan } from '../public/js/core/programs.js';
import { newEntry, newSet } from '../public/js/core/workout.js';
import { migrateBackup } from '../public/js/core/backup.js';

const exMap = CATALOGO_MAP;
const ex = (id) => exMap.get(id);
const pe = (id, extra = {}) => ({ ...newPrescription(ex(id)), ...extra });
const ok = (a, b, pa = {}, pb = {}) => compatibili(ex(a), pe(a, pa), ex(b), pe(b, pb));

test('superset: coppie ammesse (lavori leggeri, o spinta e tirata complementari su gruppi diversi)', () => {
  for (const [a, b] of [['face_pull', 'db_bench_press'], ['db_bench_press', 'chest_supported_row'], ['pull_up', 'hip_9090'], ['pull_up', 'pallof_press'], ['leg_curl', 'lat_pulldown'], ['band_external_rotation', 'goblet_squat']]) {
    assert.ok(ok(a, b).ok, `${a} + ${b}: ${ok(a, b).motivo}`);
  }
});

test('superset: coppie vietate, ognuna con il suo motivo', () => {
  const no = (a, b, pezzo) => { const c = ok(a, b); assert.equal(c.ok, false, `${a} + ${b} non dovrebbe essere ammessa`); assert.match(c.motivo, pezzo, `${a} + ${b}: ${c.motivo}`); };
  no('cmj', 'pull_up', /salti, lanci e condizionamento/);
  no('pull_up', 'kb_swing', /salti, lanci e condizionamento/);
  no('sled_push', 'face_pull', /salti, lanci e condizionamento/);
  no('medball_rotational_throw', 'leg_curl', /salti, lanci e condizionamento/);
  no('deadlift', 'single_leg_rdl', /stesso gruppo/);
  no('back_squat', 'rdl', /stesso gruppo/);
  no('pull_up', 'suitcase_carry', /presa/);
  no('barbell_row', 'pull_up', /stesso gruppo|stesso movimento|presa/);
  no('back_squat', 'pull_up', /impegnativi/);
  no('pull_up', 'back_squat', /impegnativi/);
  no('back_squat', 'ab_rollout', /core pesante/);
  no('db_bench_press', 'db_bench_press', /stesso esercizio/);
  no('face_pull', 'band_external_rotation', /stesso gruppo/);
});

test('superset: nessun esercizio di salto, potenza o condizionamento si abbina con nessun altro', () => {
  const vietati = CATALOGO.filter((e) => ['pliometria', 'potenza', 'condizionamento'].includes(e.categoria));
  assert.ok(vietati.length > 10);
  for (const v of vietati) for (const e of CATALOGO) {
    if (e.id === v.id) continue;
    assert.equal(compatibili(v, pe(v.id), e, pe(e.id)).ok, false, `${v.id} + ${e.id}`);
    assert.equal(compatibili(e, pe(e.id), v, pe(v.id)).ok, false, `${e.id} + ${v.id}`);
  }
});

test('superset: la compatibilità è simmetrica quanto a gruppo e movimento, e due principali non si abbinano mai', () => {
  const prin = CATALOGO.filter((e) => (e.ruolo === 'principale'));
  for (const a of prin) for (const b of prin) if (a.id !== b.id) assert.equal(compatibili(a, pe(a.id), b, pe(b.id)).ok, false, `${a.id} + ${b.id}`);
});

test('superset: il recupero scelto nella scheda cambia il giudizio (esigente = recupero lungo)', () => {
  assert.ok(ok('db_bench_press', 'chest_supported_row').ok, 'spinta + tirata complementari: eccezione');
  assert.equal(ok('db_bench_press', 'leg_press').ok, false, 'due lavori da 120 s e non antagonisti');
  assert.ok(ok('db_bench_press', 'leg_press', {}, { restSec: 90 }).ok, 'con 90 s il secondo non è più esigente');
});

test('normalizza: toglie il legame dove non è valido (primo esercizio, tre di fila, coppia non compatibile)', () => {
  const lista = [pe('face_pull', { abbinato: true }), pe('db_bench_press'), pe('chest_supported_row', { abbinato: true }), pe('hip_9090', { abbinato: true }), pe('back_squat'), pe('pull_up', { abbinato: true })];
  const { exercises, rimossi } = normalizza(lista, exMap);
  assert.equal(exercises[0].abbinato, undefined, 'primo esercizio');
  assert.equal(exercises[2].abbinato, true, 'coppia valida');
  assert.equal(exercises[3].abbinato, undefined, 'tre di fila');
  assert.equal(exercises[5].abbinato, undefined, 'due lavori impegnativi');
  assert.deepEqual(rimossi.map((r) => r.indice), [0, 3, 5]);
  assert.ok(rimossi.every((r) => r.motivo));
  assert.equal(lista[0].abbinato, true, 'non modifica la lista di partenza');
});

test('normalizza: dopo un riordino la coppia che non regge più viene sciolta', () => {
  const lista = [pe('db_bench_press'), pe('chest_supported_row', { abbinato: true }), pe('face_pull')];
  assert.equal(normalizza(lista, exMap).rimossi.length, 0);
  const spostata = [lista[0], lista[2], lista[1]]; // ora la tirata segue il face pull (stesso gruppo? no: spalle/schiena) ma resta un legame da rivalutare
  const r = normalizza(spostata, exMap);
  assert.ok(r.exercises[2].abbinato ? ok('face_pull', 'chest_supported_row').ok : true);
});

// ---- ordine di esecuzione in seduta
const riga = (id, n, { perLato = false, warm = 0 } = {}) => {
  const e = newEntry(ex(id), pe(id, { sets: n, perLato }), '2026-11-23T10:00:00Z');
  const sets = [];
  for (let i = 0; i < warm; i++) sets.push(newSet({ warmup: true }, 'x'));
  const tot = perLato ? n * 2 : n;
  for (let i = 0; i < tot; i++) sets.push(newSet(perLato ? { side: i % 2 ? 'sx' : 'dx' } : {}, 'x'));
  return { ...e, sets };
};
const nome = (entries, it) => { const e = entries.find((x) => x.id === it.entryId); const i = e.sets.findIndex((s) => s.id === it.setId); return `${e.exerciseId}:${i}${it.fineGiro ? '!' : ''}`; };

test('sequenza: senza superset l\'ordine è quello di sempre (esercizio per esercizio)', () => {
  const entries = [riga('back_squat', 3, { warm: 1 }), riga('db_bench_press', 3), riga('face_pull', 2)];
  const atteso = entries.flatMap((e) => e.sets.map((s) => ({ entryId: e.id, setId: s.id, fineGiro: true })));
  assert.deepEqual(sequenzaSerie(entries), atteso);
});

test('sequenza: in coppia si alternano le serie e il recupero scatta solo a fine giro', () => {
  const a = riga('db_bench_press', 3);
  const b = { ...riga('chest_supported_row', 3), plan: { ...pe('chest_supported_row'), abbinato: true } };
  const entries = [a, b];
  const seq = sequenzaSerie(entries).map((it) => nome(entries, it));
  assert.deepEqual(seq, ['db_bench_press:0', 'chest_supported_row:0!', 'db_bench_press:1', 'chest_supported_row:1!', 'db_bench_press:2', 'chest_supported_row:2!']);
});

test('sequenza: i riscaldamenti vengono prima e le serie in più dell\'esercizio più lungo si fanno da sole', () => {
  const a = riga('db_bench_press', 3, { warm: 1 });
  const b = { ...riga('face_pull', 2), plan: { ...pe('face_pull', { sets: 2 }), abbinato: true } };
  const entries = [a, b];
  const seq = sequenzaSerie(entries).map((it) => nome(entries, it));
  assert.deepEqual(seq, ['db_bench_press:0!', 'db_bench_press:1', 'face_pull:0!', 'db_bench_press:2', 'face_pull:1!', 'db_bench_press:3!']);
});

test('sequenza: nei lavori unilaterali «per lato» una serie sono le due righe Dx e Sx', () => {
  const a = riga('one_arm_db_row', 2, { perLato: true });
  const b = { ...riga('face_pull', 2), plan: { ...pe('face_pull', { sets: 2 }), abbinato: true } };
  const entries = [a, b];
  const seq = sequenzaSerie(entries).map((it) => nome(entries, it));
  assert.deepEqual(seq, ['one_arm_db_row:0', 'one_arm_db_row:1', 'face_pull:0!', 'one_arm_db_row:2', 'one_arm_db_row:3', 'face_pull:1!']);
});

test('sequenza: se un esercizio della coppia è saltato o sostituito, l\'altro si fa da solo', () => {
  const a = riga('db_bench_press', 2);
  const b = { ...riga('chest_supported_row', 2), plan: { ...pe('chest_supported_row'), abbinato: true } };
  const saltato = [a, { ...b, skipped: true, skipReason: 'saltato' }];
  assert.ok(sequenzaSerie(saltato).every((it) => it.fineGiro));
  assert.equal(compagno(saltato, a.id), null);
  // B sostituito prima di iniziare: la riga «sostituito» non conta e il nuovo esercizio prende il suo posto accanto ad A
  const nuovo = { ...riga('one_arm_db_row', 2), plan: { ...pe('one_arm_db_row'), abbinato: true } };
  const sost = [a, { ...b, skipped: true, skipReason: 'sostituito' }, nuovo];
  assert.equal(compagno(sost, a.id)?.altro.id, nuovo.id);
  assert.equal(sequenzaSerie(sost).filter((it) => it.fineGiro).length, 2);
});

test('recupero del giro: vale il più lungo dei due esercizi; da soli, il proprio', () => {
  const a = { ...riga('db_bench_press', 1), plan: pe('db_bench_press', { sets: 1, restSec: 120 }) };
  const b = { ...riga('face_pull', 1), plan: pe('face_pull', { sets: 1, restSec: 60, abbinato: true }) };
  const entries = [a, b];
  assert.equal(recuperoDelGiro(entries, b.id, b.sets[0].id, 90), 120);
  const solo = riga('push_up', 1);
  assert.equal(recuperoDelGiro([solo], solo.id, solo.sets[0].id, 90), solo.plan.restSec || 90);
});

test('normalizzaRighe: tolgono il legame in seduta se l\'esercizio sostituito non è compatibile', () => {
  const a = riga('db_bench_press', 2);
  const b = { ...riga('chest_supported_row', 2), plan: { ...pe('chest_supported_row'), abbinato: true } };
  assert.equal(normalizzaRighe([a, b], exMap).rimossi.length, 0);
  const b2 = { ...b, exerciseId: 'barbell_bench_press' }; // stesso gruppo e movimento di A
  const r = normalizzaRighe([a, b2], exMap);
  assert.equal(r.rimossi.length, 1);
  assert.equal(r.entries[1].plan.abbinato, undefined);
});

// ---- scheda: import, descrizione, backup
test('scheda: l\'importazione mantiene il legame valido e lo toglie dove non regge', () => {
  const bozza = { name: 'Prova', sessions: [{ name: 'A', weekdays: [2], exercises: [
    { exerciseId: 'db_bench_press', sets: 3, repsMin: 8, repsMax: 10 },
    { exerciseId: 'chest_supported_row', sets: 3, repsMin: 8, repsMax: 10, abbinato: true },
    { exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 5 },
    { exerciseId: 'pull_up', sets: 3, repsMin: 5, repsMax: 5, abbinato: true }] }] };
  const r = validateProgramDraft(bozza, new Set(exMap.keys()), exMap);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  const es = r.program.sessions[0].exercises;
  assert.equal(es[1].abbinato, true);
  assert.equal(es[3].abbinato, undefined);
  assert.ok(r.avvisi.some((x) => /impegnativi/.test(x)), r.avvisi.join('|'));
  const senza = validateProgramDraft(bozza, new Set(exMap.keys()));
  assert.equal(senza.program.sessions[0].exercises[1].abbinato, undefined, 'senza il catalogo il legame non si importa');
});

test('scheda: la descrizione ricorda il superset', () => {
  assert.match(describePlan(pe('face_pull', { abbinato: true })), /superset/i);
});

test('backup: il legame `abbinato` sopravvive a esportazione e importazione', () => {
  const backup = { formato: 4, data: { programVersions: [{ id: 'v1', programId: 'p1', sessions: [{ id: 's1', name: 'A', exercises: [pe('db_bench_press'), pe('chest_supported_row', { abbinato: true })] }] }] } };
  const r = migrateBackup(JSON.parse(JSON.stringify(backup)));
  const es = (r.data || r).programVersions[0].sessions[0].exercises;
  assert.equal(es[1].abbinato, true);
});

// ---- Chiedi a Claude, variazioni, controlli del volume
import { validaRisposta, controlliApp, confrontaConAttuale, sedutaPerAI, buildRequestText } from '../public/js/core/proposteAI.js';
import { applicaVariazioni } from '../public/js/core/progressione.js';
import { controlliVolume } from '../public/js/core/volume.js';

const known = new Set(CATALOGO.map((e) => e.id));
const rispostaConCoppia = (secondo, extra = {}) => ({
  type: 'plan', schemaVersion: 1, name: 'Blocco prova', goal: 'Prova', rationale: 'Prova di una coppia di esercizi in superset.',
  sessions: [{ name: 'Seduta A', weekdays: [2], exercises: [
    { exerciseId: 'db_bench_press', sets: 3, repsMin: 8, repsMax: 10, rationale: 'Spinta orizzontale' },
    { exerciseId: secondo, sets: 3, repsMin: 8, repsMax: 10, rationale: 'Tirata', pairedWithPrevious: true, ...extra },
  ] }],
  assumptions: ['Nessuna'], uncertainties: [{ topic: 'Tempo', level: 'bassa', note: 'Poco' }], missingData: [], warnings: ['Se senti dolore, fermati'],
});
const ctxV = { knownIds: known, profile: {}, esercizi: exMap };

test('Chiedi a Claude: la coppia valida si tiene, quella non valida si toglie con un avviso (mai un blocco)', () => {
  const buona = validaRisposta(JSON.stringify(rispostaConCoppia('chest_supported_row')), ctxV);
  assert.equal(buona.ok, true, JSON.stringify(buona.errors));
  assert.equal(buona.proposta.sessions[0].exercises[1].abbinato, true);
  assert.deepEqual(buona.proposta.supersetScartati, []);
  const cattiva = validaRisposta(JSON.stringify(rispostaConCoppia('barbell_bench_press')), ctxV);
  assert.equal(cattiva.ok, true, 'la proposta resta valida');
  assert.equal(cattiva.proposta.sessions[0].exercises[1].abbinato, undefined);
  assert.equal(cattiva.proposta.supersetScartati.length, 1);
  assert.ok(cattiva.controlli.some((c) => c.livello === 'avviso' && /superset/i.test(c.testo)), JSON.stringify(cattiva.controlli));
  const storta = validaRisposta(JSON.stringify(rispostaConCoppia('chest_supported_row', { pairedWithPrevious: 'si' })), ctxV);
  assert.equal(storta.ok, false);
});

test('Chiedi a Claude: la richiesta spiega la regola e il riepilogo della scheda attuale riporta le coppie', () => {
  const testo = buildRequestText({ schemaVersion: 1, criticalMissing: [] }, { base: false });
  assert.match(testo, /SUPERSET/);
  assert.match(testo, /pairedWithPrevious/);
  const s = sedutaPerAI({ name: 'A', exercises: [pe('db_bench_press'), pe('chest_supported_row', { abbinato: true })] }, exMap);
  assert.equal(s.exercises[1].pairedWithPrevious, true);
  assert.equal(s.exercises[0].pairedWithPrevious, undefined);
});

test('confronto con la scheda attuale: aggiungere o togliere un superset è una modifica', () => {
  const attuale = [{ name: 'A', weekdays: [2], exercises: [pe('db_bench_press'), pe('chest_supported_row')] }];
  const prop = [{ name: 'A', weekdays: [2], exercises: [pe('db_bench_press'), pe('chest_supported_row', { abbinato: true })] }];
  const c = confrontaConAttuale(attuale, prop, exMap);
  assert.equal(c.sedute[0].esercizi[1].stato, 'modificato');
  assert.match(c.sedute[0].esercizi[1].a, /superset/i);
});

test('variazione motivata: se il nuovo esercizio non è compatibile il superset si scioglie, altrimenti resta', () => {
  const version = { sessions: [{ id: 's', name: 'A', exercises: [{ ...pe('db_bench_press'), id: 'a' }, { ...pe('chest_supported_row', { abbinato: true }), id: 'b' }] }] };
  const base = { motivoId: 'attrezzatura', motivo: 'Manca la panca per i rematori' };
  const ok = applicaVariazioni(version, [{ tipo: 'sostituisci', peId: 'b', aExerciseId: 'seated_cable_row', ...base }], exMap, '2026-11-02T10:00:00Z');
  assert.equal(ok.ok, true);
  assert.equal(ok.sessions[0].exercises[1].abbinato, true);
  assert.equal(ok.supersetSciolti.length, 0);
  const no = applicaVariazioni(version, [{ tipo: 'sostituisci', peId: 'b', aExerciseId: 'barbell_bench_press', ...base }], exMap, '2026-11-02T10:00:00Z');
  assert.equal(no.ok, true);
  assert.equal(no.sessions[0].exercises[1].abbinato, undefined);
  assert.equal(no.supersetSciolti.length, 1);
  // se si sostituisce il PRIMO esercizio con uno non compatibile, si scioglie quello del secondo
  const primo = applicaVariazioni(version, [{ tipo: 'sostituisci', peId: 'a', aExerciseId: 'pull_up', ...base }], exMap, '2026-11-02T10:00:00Z');
  assert.equal(primo.sessions[0].exercises[1].abbinato, undefined);
  assert.equal(version.sessions[0].exercises[1].abbinato, true, 'la versione di partenza non si modifica');
});

test('controlli del volume: segnalano un superset che non regge', () => {
  const v = (secondo) => ({ sessions: [{ id: 's', name: 'A', exercises: [pe('db_bench_press'), pe(secondo, { abbinato: true })] }] });
  assert.equal(controlliVolume({ version: v('chest_supported_row'), exMap }).filter((c) => /superset/.test(c.id)).length, 0);
  const c = controlliVolume({ version: v('barbell_bench_press'), exMap }).filter((x) => /^superset/.test(x.id));
  assert.equal(c.length, 1);
  assert.equal(c[0].livello, 'attenzione');
});

// ---- avvio della seduta dalla scheda
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { startFromProgram } from '../public/js/data/sessione.js';

test('seduta avviata dalla scheda: il superset valido arriva nella seduta, quello non valido no', async () => {
  let n = 0;
  const repo = createRepo(memoryBackend(), { now: () => new Date(Date.UTC(2026, 10, 2, 8, 0, n++)).toISOString(), newId: (p) => `${p}_${++n}` });
  const mk = async (secondo) => {
    const { program, version } = await repo.createProgram({ name: `Prova ${secondo}`, goal: '', sessions: [{ id: `s-${secondo}`, name: 'A', order: 0, weekdays: [2], exercises: [pe('db_bench_press'), pe(secondo, { abbinato: true })] }] });
    return startFromProgram(repo, program.id, version.id, `s-${secondo}`, { date: '2026-11-02' });
  };
  const buona = await mk('chest_supported_row');
  assert.equal(buona.entries[1].plan.abbinato, true);
  assert.equal(sequenzaSerie(buona.entries).filter((x) => x.fineGiro).length, 3);
  const cattiva = await mk('barbell_bench_press');
  assert.equal(cattiva.entries[1].plan.abbinato, undefined);
});

test('riordinando gli esercizi un superset resta solo se i due sono ancora vicini, e non ne nasce mai uno per caso', async () => {
  const { dopoSpostamento } = await import('../public/js/core/superset.js');
  const pe = (id, abbinato) => ({ id, exerciseId: `ex-${id}`, ...(abbinato ? { abbinato: true } : {}) });
  const [a, b, c, d] = [pe('a'), pe('b', true), pe('c'), pe('d')];
  const chi = (r) => r.exercises.filter((x) => x.abbinato).map((x) => x.id);
  // la coppia si sposta intera rispetto agli altri: resta
  assert.deepEqual(chi(dopoSpostamento([a, b, c, d], [c, a, b, d])), ['b']);
  // scambiati tra loro: la coppia resta, «abbinato» passa a chi ora è secondo
  const scambio = dopoSpostamento([a, b, c], [b, a, c]);
  assert.deepEqual(chi(scambio), ['a']); assert.equal(scambio.exercises[0].abbinato, undefined); assert.deepEqual(scambio.sciolti, []);
  // un esercizio in mezzo: si scioglie e lo dice, senza legarsi a quello nuovo
  const mezzo = dopoSpostamento([a, b, c], [a, c, b]);
  assert.deepEqual(chi(mezzo), []); assert.deepEqual(mezzo.sciolti, ['ex-b']);
  assert.deepEqual(chi(dopoSpostamento([a, b, c], [b, c, a])), [], 'il primo va in fondo: nessun superset con chi resta');
  assert.equal(b.abbinato, true, 'gli originali non cambiano');
});
