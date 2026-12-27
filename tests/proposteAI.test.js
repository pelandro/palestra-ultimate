// Proposte di schede da Claude: riepilogo senza dati superflui, richiesta, validazione rigorosa,
// controlli dell'app, confronto, approvazione che non tocca lo storico, compatibilità dei backup.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { CATALOGO, mergeExercises } from '../public/js/core/catalog.js';
import { buildSummary, buildRequestText, riassuntoContenuto, estraiJson, validaRisposta, confrontaConAttuale, controlliApp, sostituisciInProposta, sedutePerNuovaVersione, LIMITI, SCHEMA_RISPOSTA } from '../public/js/core/proposteAI.js';
import { countedSets } from '../public/js/core/calc.js';
import { migrateBackup, validateBackup, FORMATO } from '../public/js/core/backup.js';
import { emptyWorkout, newEntry, addSet, finishWorkout } from '../public/js/core/workout.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let n = 0, t = 0;
const mk = () => createRepo(memoryBackend(), { now: () => new Date(Date.UTC(2026, 9, 1, 8, 0, t++)).toISOString(), newId: (p) => `${p}_${++n}` });
const esercizi = mergeExercises(CATALOGO, []);
const exMap = new Map(esercizi.map((e) => [e.id, e]));
const known = new Set(esercizi.map((e) => e.id));

async function scenario() {
  const r = mk();
  await r.saveProfile({ nome: 'Nome Segreto', eta: 30, giorniSettimana: 3, minutiSeduta: 60, esperienzaPalestra: '1–3 anni', faseStagione: 'In stagione', obiettivi: 'Potenza', attrezzatura: ['manubri', 'box', 'corpo-libero'], limitazioni: 'Fastidio al ginocchio dx in passato', note: 'nota privata' });
  const { program, version } = await r.createProgram({ name: 'Blocco', goal: 'Forza', sessions: [
    { id: 'sa', name: 'Seduta A', order: 0, weekdays: [1], exercises: [{ id: 'p1', exerciseId: 'goblet_squat', sets: 3, repsMin: 6, repsMax: 8, rpe: 7, restSec: 120 }, { id: 'p2', exerciseId: 'side_plank', sets: 2, durationMin: 20, durationMax: 30 }] },
    { id: 'sb', name: 'Seduta B', order: 1, weekdays: [4], exercises: [{ id: 'p3', exerciseId: 'rdl', sets: 3, repsMin: 8, repsMax: 8 }] },
  ] });
  await r.setCurrentProgram(program.id, '2026-09-01');
  const at = '2026-10-10T10:00:00.000Z';
  let w = emptyWorkout({ date: '2026-10-05', name: 'Seduta A', source: { programId: program.id, versionId: version.id, sessionId: 'sa' } }, at);
  let e = addSet(newEntry(exMap.get('goblet_squat'), { sets: 3 }, at), { load: 24, reps: 8, rpe: 7, done: true }, at);
  w = finishWorkout({ ...w, entries: [e], sessionRpe: 7, durationMin: 55 }, 'completata', at);
  await r.saveWorkout(w);
  await r.saveWorkout(finishWorkout({ ...emptyWorkout({ date: '2026-10-08', name: 'Seduta B', source: { programId: program.id, versionId: version.id, sessionId: 'sb' } }, at), skipReason: 'Impegni' }, 'saltata', at));
  await r.saveEvent({ type: 'torneo', title: 'Nazionali', date: '2026-11-20', endDate: '2026-11-22', gamesPlanned: 6, priority: 'A' });
  await r.saveTest({ typeId: 'cmj', date: '2026-10-01', value: 40, protocol: 'mani sui fianchi' });
  return { r, program, version, w };
}

async function input(r, today = '2026-10-12') {
  return { today, profile: await r.getProfile(), programs: await r.listProgramsFull(), workouts: await r.listWorkouts(), events: await r.listEvents(), tests: await r.listTests(), testTypes: await r.testTypes(), exercises: await r.listExercises(), versioneApp: '0.3.0' };
}

test('riepilogo: niente nome, niente campi vuoti, note escluse, dati reali', async () => {
  const { r } = await scenario();
  const s = buildSummary(await input(r));
  const json = JSON.stringify(s);
  assert.equal(s.schemaVersion, 1);
  assert.ok(!json.includes('Nome Segreto'), 'il nome non viene mai incluso');
  assert.ok(!json.includes('nota privata'), 'le note libere sono escluse di default');
  assert.equal(s.athlete.limitazioni, 'Fastidio al ginocchio dx in passato');
  assert.equal(s.athlete.eta, 30);
  assert.ok(!('ruoli' in s.athlete) && !('altezzaCm' in s.athlete), 'i campi vuoti non compaiono');
  assert.equal(s.currentProgram.name, 'Blocco');
  assert.equal(s.currentProgram.sessions[0].exercises[0].exerciseId, 'goblet_squat');
  assert.equal(s.recentWorkouts.length, 2);
  assert.equal(s.recentWorkouts[0].exercises[0].sets[0].kg, 24);
  assert.equal(s.recentWorkouts[1].skipReason, undefined);
  assert.equal(buildSummary(await input(r), { testoLibero: true }).recentWorkouts[1].skipReason, 'Impegni');
  assert.equal(s.events[0].title, undefined);
  assert.equal(buildSummary(await input(r), { testoLibero: true }).events[0].title, 'Nazionali');
  assert.equal(s.tests[0].protocol, undefined);
  assert.equal(buildSummary(await input(r), { testoLibero: true }).tests[0].protocol, 'mani sui fianchi');
  assert.ok(s.allowedExercises.length >= 59 && s.allowedExercises.every((e) => e.id && e.name));
  assert.ok(!json.includes('instructions'), 'niente istruzioni lunghe del catalogo');
});

test('riepilogo: le opzioni tolgono interi blocchi e le dichiarazioni sono oneste', async () => {
  const { r } = await scenario();
  const s = buildSummary(await input(r), { profilo: false, storico: false, eventi: false, test: false, limitazioni: false, richiestaUtente: 'Più potenza per i Nazionali' });
  assert.equal(s.athlete, undefined);
  assert.equal(s.recentWorkouts, undefined);
  assert.equal(s.events, undefined);
  assert.equal(s.tests, undefined);
  assert.equal(s.userRequest, 'Più potenza per i Nazionali');
  assert.ok(s.criticalMissing.some((x) => x.includes('non inclusi')));
  const solo = buildSummary(await input(r), { limitazioni: false });
  assert.ok(!('limitazioni' in solo.athlete));
});

test('riepilogo: profilo vuoto → dati critici mancanti e richiesta di domande', async () => {
  const r = mk();
  const s = buildSummary(await input(r));
  assert.ok(s.criticalMissing.length >= 6);
  assert.ok(s.missingData.some((x) => x.includes('Nessuna seduta registrata')));
  const testo = buildRequestText(s);
  assert.match(testo, /NON proporre ancora la scheda/);
  assert.match(testo, /"type": "questions"/);
});

test('richiesta: regole del metodo, formato, JSON integro e conteggi', async () => {
  const { r } = await scenario();
  const s = buildSummary(await input(r));
  const testo = buildRequestText(s);
  for (const frase of ['Non fare una scheda generica da bodybuilding', 'NON promettere che migliorino il lancio', 'NON fare diagnosi', 'Usa SOLO esercizi presenti in "allowedExercises"', 'NON inventare i dati mancanti', 'UN SOLO oggetto JSON']) assert.ok(testo.includes(frase), frase);
  const dati = testo.slice(testo.lastIndexOf('DATI (JSON)') + 'DATI (JSON)'.length).trim();
  assert.deepEqual(JSON.parse(dati), s, 'il JSON in fondo è esattamente il riepilogo mostrato');
  assert.ok(!/api[_-]?key|sk-ant/i.test(testo));
  const ri = riassuntoContenuto(s, testo);
  assert.equal(ri.caratteri, testo.length);
  assert.ok(ri.righe.some((x) => x.includes('mai il nome')));
});

const planValido = (over = {}) => ({
  type: 'plan', schemaVersion: 1, name: 'Blocco di potenza', goal: 'Potenza e robustezza',
  rationale: 'Dato che sei in stagione con due gare ravvicinate, privilegio qualità e volume contenuto.',
  sessions: [
    { name: 'Seduta A', weekdays: [1], exercises: [
      { exerciseId: 'goblet_squat', sets: 3, repsMin: 5, repsMax: 6, rpe: 7, restSec: 150, rationale: 'Forza di base degli arti inferiori', alternatives: ['reverse_lunge'] },
      { exerciseId: 'side_plank', sets: 2, durationMin: 20, durationMax: 30, rationale: 'Anti-flessione laterale' },
    ] },
    { name: 'Seduta C', weekdays: [5], exercises: [{ exerciseId: 'cmj', sets: 3, repsMin: 3, repsMax: 3, rationale: 'Potenza verticale, poche ripetizioni' }] },
  ],
  assumptions: ['Hai due ore di recupero tra le gare'], uncertainties: [{ topic: 'Volume in gara', level: 'alta', note: 'Dipende dal recupero' }], missingData: [], warnings: ['Se senti dolore, fermati'],
  ...over,
});
const ctxV = (profile = {}) => ({ knownIds: known, profile, esercizi: exMap });

test('lettura: JSON puro, blocco di codice, testo attorno, errori chiari', () => {
  const o = { a: 1 };
  assert.deepEqual(estraiJson(JSON.stringify(o)).obj, o);
  assert.deepEqual(estraiJson('Ecco:\n```json\n{"a":1}\n```\nBuon lavoro').obj, o);
  assert.deepEqual(estraiJson('Certo! {"a":1, "b":"} non chiude"} fine').obj, { a: 1, b: '} non chiude' });
  assert.ok(estraiJson('').error);
  assert.ok(estraiJson('niente json').error);
  assert.ok(estraiJson('{"a": ').error);
});

test('validazione: proposta valida accettata, con ID nuovi e campi normalizzati', () => {
  const r = validaRisposta('```json\n' + JSON.stringify(planValido()) + '\n```', ctxV({ giorniSettimana: 3, attrezzatura: ['manubri', 'corpo-libero', 'box'] }));
  assert.equal(r.ok, true, (r.errors || []).join(' | '));
  assert.equal(r.tipo, 'plan');
  assert.match(r.proposta.sessions[0].exercises[0].id, /^pe_/);
  assert.deepEqual(r.proposta.sessions[0].weekdays, [1]);
  assert.equal(r.proposta.sessions[0].exercises[1].durationMax, 30);
  assert.equal(r.proposta.uncertainties[0].level, 'alta');
});

test('validazione: rifiuta ID sconosciuti, valori fuori limite e campi obbligatori mancanti', () => {
  const casi = [
    [planValido({ sessions: [{ name: 'A', exercises: [{ exerciseId: 'inventato', sets: 3, repsMin: 5, rationale: 'xxxxxx' }] }] }), 'sconosciuto'],
    [planValido({ sessions: [{ name: 'A', exercises: [{ exerciseId: 'rdl', sets: 11, repsMin: 5, rationale: 'xxxxxx' }] }] }), 'sets'],
    [planValido({ sessions: [{ name: 'A', exercises: [{ exerciseId: 'rdl', sets: 3, repsMin: 9, repsMax: 5, rationale: 'xxxxxx' }] }] }), 'supera'],
    [planValido({ sessions: [{ name: 'A', exercises: [{ exerciseId: 'rdl', sets: 3, repsMin: 5, rpe: 12, rationale: 'xxxxxx' }] }] }), 'rpe'],
    [planValido({ sessions: [{ name: 'A', exercises: [{ exerciseId: 'rdl', sets: 3, repsMin: 5 }] }] }), 'rationale'],
    [planValido({ sessions: [{ name: 'A', exercises: [{ exerciseId: 'rdl', sets: 3 , rationale: 'xxxxxx'}] }] }), 'ripetizioni'],
    [planValido({ sessions: [{ name: 'A', weekdays: [1, 1], exercises: [{ exerciseId: 'rdl', sets: 3, repsMin: 5, rationale: 'xxxxxx' }] }] }), 'weekdays'],
    [planValido({ sessions: Array.from({ length: LIMITI.sedute + 1 }, (_, i) => ({ name: `S${i}`, exercises: [{ exerciseId: 'rdl', sets: 3, repsMin: 5, rationale: 'xxxxxx' }] })) }), 'troppe sedute'],
    [planValido({ rationale: '' }), 'rationale'],
    [planValido({ uncertainties: [] }), 'uncertainties'],
    [planValido({ uncertainties: [{ topic: 'x', level: 'forse' }] }), 'level'],
    [planValido({ assumptions: undefined }), 'assumptions'],
    [planValido({ warnings: 'attenzione' }), 'warnings'],
    [planValido({ schemaVersion: 7 }), 'schemaVersion'],
    [{ ...planValido(), type: 'altro' }, 'type'],
    [planValido({ name: 'x'.repeat(200) }), 'troppo lungo'],
  ];
  for (const [obj, parola] of casi) {
    const r = validaRisposta(JSON.stringify(obj), ctxV());
    assert.equal(r.ok, false, `doveva essere rifiutata: ${parola}`);
    assert.ok(r.errors.join(' ').toLowerCase().includes(parola.toLowerCase()), `errore atteso «${parola}», trovato: ${r.errors.join(' | ')}`);
    assert.equal(r.proposta, undefined, 'nulla da importare se non passa');
  }
  assert.equal(validaRisposta('{rotto', ctxV()).ok, false);
});

test('validazione: domande di chiarimento', () => {
  const ok = validaRisposta(JSON.stringify({ type: 'questions', schemaVersion: 1, questions: ['Quante settimane mancano ai Nazionali?', 'Hai una panca?'] }), ctxV());
  assert.deepEqual([ok.ok, ok.tipo, ok.domande.length], [true, 'questions', 2]);
  assert.equal(validaRisposta(JSON.stringify({ type: 'questions', questions: [] }), ctxV()).ok, false);
  assert.equal(validaRisposta(JSON.stringify({ type: 'questions', questions: Array(9).fill('Domanda?') }), ctxV()).ok, false);
});

test('controlli dell\'app: giorni, attrezzatura, pliometria, tempo', () => {
  const base = validaRisposta(JSON.stringify(planValido()), ctxV());
  const livelli = (c) => c.map((x) => x.livello);
  // nessuna segnalazione di attenzione (le note informative sulle capacità mancanti sono ammesse)
  assert.ok(!livelli(controlliApp(base.proposta, ctxV({ giorniSettimana: 3, attrezzatura: ['manubri', 'box', 'corpo-libero'], minutiSeduta: 90 }))).some((l) => l === 'avviso' || l === 'importante'));
  const pochiGiorni = controlliApp(base.proposta, ctxV({ giorniSettimana: 1 }));
  assert.ok(pochiGiorni.some((x) => x.testo.includes('2 giorni diversi') && x.livello === 'avviso'));
  const senzaAttrezzi = controlliApp(base.proposta, ctxV({ attrezzatura: ['banda'] }));
  assert.ok(senzaAttrezzi.some((x) => x.testo.includes('Goblet squat') && x.testo.includes('attrezzatura')));
  const plio = validaRisposta(JSON.stringify(planValido({ sessions: [{ name: 'P', exercises: [{ exerciseId: 'box_jump', sets: 10, repsMin: 9, repsMax: 9, rationale: 'xxxxxx' }] }] })), ctxV());
  assert.ok(controlliApp(plio.proposta, ctxV()).some((x) => x.testo.includes('pliometrici')));
  const lunga = validaRisposta(JSON.stringify(planValido({ sessions: [{ name: 'L', exercises: Array.from({ length: 9 }, () => ({ exerciseId: 'rdl', sets: 4, repsMin: 5, restSec: 120, rationale: 'xxxxxx' })) }] })), ctxV({ minutiSeduta: 45 }));
  assert.ok(controlliApp(lunga.proposta, ctxV({ minutiSeduta: 45 })).some((x) => x.testo.includes('45 minuti')));
});

test('confronto con la scheda attuale', async () => {
  const { version } = await scenario();
  const prop = validaRisposta(JSON.stringify(planValido({ sessions: [
    { name: 'Seduta A', weekdays: [1], exercises: [
      { exerciseId: 'goblet_squat', sets: 4, repsMin: 6, repsMax: 8, rpe: 7, restSec: 120, rationale: 'più volume' },
      { exerciseId: 'bird_dog', sets: 2, repsMin: 8, rationale: 'controllo del tronco' },
    ] },
    { name: 'Seduta C', weekdays: [5], exercises: [{ exerciseId: 'cmj', sets: 3, repsMin: 3, repsMax: 3, rationale: 'potenza' }] },
  ] })), ctxV()).proposta;
  const c = confrontaConAttuale(version.sessions, prop.sessions, exMap);
  const A = c.sedute.find((s) => s.nome === 'Seduta A');
  assert.equal(A.stato, 'modificata');
  assert.deepEqual(A.esercizi.map((e) => [e.nome, e.stato]), [['Goblet squat', 'modificato'], ['Bird dog', 'aggiunto'], ['Plank laterale', 'tolto']]);
  // «Seduta B» sparisce, «Seduta C» prende il suo posto per posizione (rinominata)
  assert.ok(c.sedute.some((s) => s.nome === 'Seduta C' && s.stato !== 'nuova'), 'abbinata per posizione');
  assert.equal(c.riepilogo.aggiunti >= 2, true);
  const uguale = confrontaConAttuale(version.sessions, version.sessions, exMap);
  assert.ok(uguale.sedute.every((s) => s.stato === 'uguale'));
  // nuova versione: le sedute con lo stesso nome riprendono identità e giorni
  const rid = sedutePerNuovaVersione(version.sessions, [{ name: 'seduta a', weekdays: [], exercises: [] }, { name: 'Nuova', weekdays: [2], exercises: [] }]);
  assert.equal(rid[0].id, 'sa');
  assert.deepEqual(rid[0].weekdays, [1]);
  assert.notEqual(rid[1].id, 'sa');
});

test('approvazione: nuova versione senza toccare storico né versioni precedenti', async () => {
  const { r, program, version, w } = await scenario();
  const prima = { workouts: JSON.stringify(await r.listWorkouts()), eventi: JSON.stringify(await r.listEvents()), v1: JSON.stringify(await r.getVersion(version.id)) };
  const val = validaRisposta(JSON.stringify(planValido()), ctxV());
  const rec = await r.createProposal({ proposal: val.proposta, controlli: val.controlli, meta: { chars: 1000 } });
  assert.equal(rec.status, 'in_revisione');
  assert.equal((await r.getProgram(program.id)).versions.length, 1, 'finché non approvi, la scheda non cambia');
  // la versione 1 è già stata usata da una seduta: la nuova versione ne crea un'altra
  const res = await r.approveProposal(rec.id, { modo: 'versione', programId: program.id });
  assert.equal(res.version.number, 2);
  assert.equal(res.version.origin, 'ai');
  const p = await r.getProgram(program.id);
  assert.equal(p.versions.length, 2);
  assert.equal(JSON.stringify(await r.getVersion(version.id)), prima.v1, 'la versione precedente è intatta');
  assert.equal(JSON.stringify(await r.listWorkouts()), prima.workouts, 'lo storico delle sedute è intatto');
  assert.equal(JSON.stringify(await r.listEvents()), prima.eventi);
  assert.equal(p.active.sessions[0].id, 'sa', 'la seduta A mantiene la sua identità');
  assert.equal((await r.getProposal(rec.id)).status, 'approvata');
  assert.equal((await r.getProposal(rec.id)).result.versionNumber, 2);
  // ripetere l'approvazione (doppio tocco, riprova dopo un errore di rete) non crea una terza versione
  const ancora = await r.approveProposal(rec.id, { modo: 'versione', programId: program.id });
  assert.equal(ancora.giaApprovata, true);
  assert.equal(ancora.version.id, res.version.id);
  assert.equal((await r.getProgram(program.id)).versions.length, 2);
  assert.equal(w.status, 'completata');
});

test('approvazione come scheda nuova, rifiuto, riapertura e cancellazione recuperabile', async () => {
  const { r, program } = await scenario();
  const val = validaRisposta(JSON.stringify(planValido()), ctxV());
  const a = await r.createProposal({ proposal: val.proposta });
  const nuova = await r.approveProposal(a.id, { modo: 'nuova', impostaAttuale: false });
  assert.equal(nuova.version.origin, 'ai');
  assert.equal(nuova.program.name, 'Blocco di potenza');
  assert.equal((await r.listPrograms()).find((x) => x.isCurrent).id, program.id, 'la scheda attuale resta quella di prima');
  const b = await r.createProposal({ proposal: val.proposta });
  await r.rejectProposal(b.id);
  assert.equal((await r.getProposal(b.id)).status, 'rifiutata');
  assert.equal((await r.listPrograms()).length, 2, 'un rifiuto non crea nulla');
  assert.equal((await r.reopenProposal(b.id)).status, 'in_revisione');
  await r.deleteProposal(b.id);
  assert.ok(!(await r.listProposals()).some((x) => x.id === b.id));
  await r.restoreProposal(b.id);
  assert.ok((await r.listProposals()).some((x) => x.id === b.id));
  assert.equal((await r.rejectProposal(a.id)).status, 'approvata', 'una proposta approvata non si rifiuta');
});

test('backup: formato 4, i file dei formati 1, 2 e 3 si importano senza perdite', async () => {
  assert.equal(FORMATO, 4);
  for (const nome of ['backup-formato1.json', 'backup-formato2.json', 'backup-formato3.json']) {
    const old = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', nome), 'utf8'));
    const mig = migrateBackup(old);
    assert.equal(mig.formato, 4);
    assert.ok(validateBackup(mig).ok, nome);
    const r = mk();
    assert.ok((await r.importBackup(old)).ok, nome);
    const dump = (await r.exportBackup()).data;
    for (const k of Object.keys(old.data)) assert.deepEqual([...dump[k]].sort((a, b) => a.id.localeCompare(b.id)), [...old.data[k]].sort((a, b) => a.id.localeCompare(b.id)), `${nome}: archivio ${k}`);
    assert.deepEqual(dump.recovery, [], 'il diario del recupero parte vuoto');
    if (!old.data.proposals?.length) assert.deepEqual(dump.proposals, []);
  }
  // un backup con proposte fa il giro completo
  const { r } = await scenario();
  const val = validaRisposta(JSON.stringify(planValido()), ctxV());
  const rec = await r.createProposal({ proposal: val.proposta, meta: { chars: 5 } });
  const file = JSON.parse(JSON.stringify(await r.exportBackup()));
  assert.equal(file.formato, 4);
  const r2 = mk();
  assert.ok((await r2.importBackup(file)).ok);
  assert.equal((await r2.getProposal(rec.id)).proposal.name, 'Blocco di potenza');
  const rotto = JSON.parse(JSON.stringify(file));
  rotto.data.proposals[0].status = 'boh';
  assert.equal(validateBackup(rotto).ok, false);
});

// ---- programmazione adattiva: serie per lato, ruolo e continuità degli esercizi principali
const sess = (...es) => [{ name: 'Seduta A', weekdays: [1], exercises: es.map((id) => ({ exerciseId: id, sets: 3, repsMin: 5, repsMax: 6, rationale: 'Motivo dell\'esercizio' })) }];

test('validazione: nei lavori unilaterali le serie sono per lato; il ruolo, se indicato, deve essere valido', () => {
  const r = validaRisposta(JSON.stringify(planValido({ sessions: sess('bulgarian_split_squat', 'back_squat') })), ctxV());
  assert.equal(r.ok, true, (r.errors || []).join(' | '));
  const [uni, bil] = r.proposta.sessions[0].exercises;
  assert.equal(uni.perLato, true);
  assert.equal(bil.perLato, false);
  const conRuolo = validaRisposta(JSON.stringify(planValido({ sessions: [{ name: 'A', weekdays: [1], exercises: [{ exerciseId: 'back_squat', sets: 3, repsMin: 5, rationale: 'Motivo', role: 'principale' }] }] })), ctxV());
  assert.equal(conRuolo.proposta.sessions[0].exercises[0].ruolo, 'principale');
  const sbagliato = validaRisposta(JSON.stringify(planValido({ sessions: [{ name: 'A', weekdays: [1], exercises: [{ exerciseId: 'back_squat', sets: 3, repsMin: 5, rationale: 'Motivo', role: 'eroe' }] }] })), ctxV());
  assert.equal(sbagliato.ok, false);
});

test('controlli: un esercizio principale sostituito senza spiegazione è un avviso; spiegato è solo un suggerimento', () => {
  const attuale = { sessions: [{ id: 's1', name: 'Seduta A', exercises: [{ id: 'p1', exerciseId: 'back_squat', sets: 4, repsMin: 3, repsMax: 6 }, { id: 'p2', exerciseId: 'db_bench_press', sets: 3, repsMin: 6, repsMax: 10 }] }] };
  const senza = validaRisposta(JSON.stringify(planValido({ sessions: sess('front_squat', 'db_shoulder_press') })), ctxV());
  const c1 = controlliApp(senza.proposta, { ...ctxV(), attuale });
  const squat = c1.find((x) => /Back squat/.test(x.testo));
  assert.equal(squat.livello, 'avviso');
  assert.match(squat.testo, /senza una spiegazione/);
  assert.ok(!c1.some((x) => /Panca con manubri/.test(x.testo)), 'un complementare cambiato non serve spiegarlo');
  const con = validaRisposta(JSON.stringify(planValido({ sessions: sess('front_squat', 'db_shoulder_press'), changes: [{ what: 'Back squat sostituito con front squat', why: 'Stallo da quattro sedute a 100 kg' }] })), ctxV());
  const c2 = controlliApp(con.proposta, { ...ctxV(), attuale });
  assert.equal(c2.find((x) => /Back squat/.test(x.testo)).livello, 'suggerimento');
});

test('confronto con la scheda attuale: «per lato» e «righe» non sono la stessa prescrizione', () => {
  const a = [{ name: 'A', exercises: [{ exerciseId: 'bulgarian_split_squat', sets: 3, repsMin: 5, repsMax: 8, rpe: null, restSec: null }] }];
  const p = [{ name: 'A', weekdays: [], exercises: [{ exerciseId: 'bulgarian_split_squat', sets: 3, repsMin: 5, repsMax: 8, rpe: null, restSec: null, perLato: true }] }];
  const r = confrontaConAttuale(a, p, exMap);
  assert.equal(r.sedute[0].esercizi[0].stato, 'modificato');
});

test('riepilogo: riferimenti di carico (misurato, stimato, ultimo), volume settimanale e fase, senza nome', async () => {
  const { r, program, version } = await scenario();
  const at = '2026-10-10T10:00:00.000Z';
  // due sedute in più di goblet squat con RPE, e una prova di forza
  for (const [d, kg] of [['2026-10-06', 26], ['2026-10-09', 28]]) {
    let w = emptyWorkout({ date: d, name: 'Seduta A', source: { programId: program.id, versionId: version.id, sessionId: 'sa' } }, at);
    const e = addSet(addSet(newEntry(exMap.get('goblet_squat'), { sets: 3 }, at), { load: kg, reps: 8, rpe: 8, done: true }, at), { load: kg, reps: 8, rpe: 8, done: true, warmup: false }, at);
    await r.saveWorkout(finishWorkout({ ...w, entries: [e], sessionRpe: 7, durationMin: 50 }, 'completata', at));
  }
  await r.saveTest({ typeId: 'forza', date: '2026-10-02', value: 40, reps: 5, exerciseId: 'goblet_squat', protocol: 'ultima ripetizione al limite' });
  const s = buildSummary(await input(r, '2026-10-12'));
  const ref = s.loadReferences.find((x) => x.exerciseId === 'goblet_squat');
  assert.equal(ref.tested.kg, 40);
  assert.equal(ref.tested.reps, 5);
  assert.ok(ref.estimated.e1rmKg > 0 && ref.estimated.sessions >= 2 && ['bassa', 'media', 'alta'].includes(ref.estimated.reliability));
  assert.equal(ref.lastUsed.kg, 28);
  assert.ok(s.weeklyVolume.length >= 1 && s.weeklyVolume[0].setsByMuscle);
  assert.ok(s.plannedWeeklyVolume.setsByMuscle.quadricipiti >= 3);
  assert.equal(s.phase.phase, 'lontano');
  assert.ok(!JSON.stringify(s).includes('Nome Segreto'));
  // gli esercizi consentiti dicono il ruolo e da dove partire; le serie unilaterali sono per lato
  const bulg = s.allowedExercises.find((x) => x.id === 'bulgarian_split_squat');
  assert.equal(bulg.role, 'principale');
  assert.match(bulg.start, /per lato/);
  // senza storico né test non ci sono riferimenti né volume; senza eventi non c'è la fase
  const nulla = buildSummary(await input(r), { storico: false, test: false, eventi: false });
  assert.equal(nulla.loadReferences, undefined);
  assert.equal(nulla.weeklyVolume, undefined);
  assert.equal(nulla.phase, undefined);
  const testo = buildRequestText(s, { base: true });
  for (const k of ['CONTINUITÀ', 'CARICHI', 'PER LATO', 'CALENDARIO', 'ADATTAMENTO']) assert.ok(testo.includes(k), k);
  assert.ok(riassuntoContenuto(s, testo, { base: true }).righe.some((x) => /Riferimenti di carico/.test(x)));
});

test('riepilogo: una prescrizione unilaterale vecchia dice che le sue serie sono righe totali; la nuova è «per lato»', async () => {
  const r = mk();
  const base = { restSec: null, rpe: null, intent: '', loadCriterion: '', note: '', progression: '', rationale: '', alternatives: [], repsMin: 5, repsMax: 8 };
  const { program } = await r.createProgram({ name: 'Mista', goal: '', sessions: [{ id: 'sa', name: 'A', order: 0, weekdays: [], exercises: [
    { id: 'p1', exerciseId: 'bulgarian_split_squat', sets: 6, ...base },
    { id: 'p2', exerciseId: 'walking_lunge', sets: 3, perLato: true, ...base },
    { id: 'p3', exerciseId: 'back_squat', sets: 3, ...base },
  ] }] });
  await r.setCurrentProgram(program.id, '2026-09-01');
  const s = buildSummary(await input(r));
  const [vecchia, nuova, bil] = s.currentProgram.sessions[0].exercises;
  assert.equal(vecchia.setsMeaning, 'total_rows_both_sides');
  assert.equal(vecchia.perSide, undefined);
  assert.equal(nuova.perSide, true);
  assert.equal(nuova.setsMeaning, undefined);
  assert.equal(bil.setsMeaning, undefined, 'un bilaterale non ha lati');
  const testo = buildRequestText(s, { base: false });
  assert.ok(testo.includes('total_rows_both_sides'), 'il testo spiega il significato');
  assert.ok(!testo.includes('"flag"'), 'nessun riferimento a dati di disagio che non si inviano');
});

test('la proposta AI rifiuta una prescrizione che la seduta non può registrare', () => {
  const plan = planValido();
  Object.assign(plan.sessions[0].exercises[1], { durationMin: null, durationMax: null, repsMin: 5 });
  const result = validaRisposta(JSON.stringify(plan), ctxV());
  assert.equal(result.ok, false);
  assert.match(result.errors.join(), /si registra a tempo/);
});

test('la richiesta con profilo completo include le regole per recupero, distribuzione e test', async () => {
  const { r } = await scenario();
  const summary = buildSummary(await input(r));
  assert.equal(summary.criticalMissing, undefined);
  const testo = buildRequestText(summary, { base: false });
  assert.match(testo, /COM'È ANDATA E RECUPERO/);
  assert.match(testo, /DISTRIBUZIONE/);
  assert.match(testo, /stesso test, protocollo, lato, esercizio e unità/);
  assert.doesNotMatch(testo, /DATI NECESSARI CHE MANCANO/);
});

test('la fase esportata rispetta la selezione dello storico e distingue il rientro dopo gara', async () => {
  const { r, w } = await scenario();
  const dati = await input(r);
  const set = countedSets(w.entries[0])[0];
  const intensa = (date) => ({
    ...w, id: date, date,
    entries: [{ ...w.entries[0], sets: [1, 2].map((id) => ({ ...set, id: String(id), rpe: 10 })) }],
  });
  const workouts = ['2026-10-10', '2026-10-11'].map(intensa);
  assert.equal(buildSummary({ ...dati, workouts }).phase.canIncreaseLoads, false);
  assert.equal(buildSummary({ ...dati, workouts }, { storico: false }).phase.canIncreaseLoads, undefined);
  const eventiSvolti = dati.events.map((e) => ({ ...e, status: 'svolto' }));
  const rientro = buildSummary({ ...dati, today: '2026-11-23', events: eventiSvolti }, { storico: false }).phase;
  assert.equal(rientro.phase, 'dopo-torneo');
  assert.equal(rientro.canIncreaseLoads, false);
  assert.equal(rientro.daysSinceEvent, 1);
  assert.equal(rientro.daysToEvent, undefined);
});

test('richiesta a Claude: priorità e giorni nel profilo, esercizi evitati esclusi, durata stimata e controlli della scheda attuale', async () => {
  const { buildSummary, buildRequestText } = await import('../public/js/core/proposteAI.js');
  const { CATALOGO } = await import('../public/js/core/catalog.js');
  const profile = { esperienzaPalestra: '1–3 anni', giorniSettimana: 2, minutiSeduta: 60, attrezzatura: ['bilanciere'], priorita: ['frenata'], giorniPartita: [7], eserciziEvitati: ['back_squat'], nome: 'X' };
  const v = { id: 'v1', number: 1, sessions: [{ id: 's1', name: 'A', order: 0, weekdays: [6], exercises: [{ id: 'p1', exerciseId: 'trap_bar_deadlift', sets: 4, repsMin: 3, repsMax: 5, rpe: 8, restSec: 180 }] }] };
  const programs = [{ id: 'prg', name: 'S', isCurrent: true, activeVersionId: 'v1', versions: [v], planPeriods: [{ start: '2026-11-01', end: null }] }];
  const s = buildSummary({ today: '2026-12-01', profile, programs, exercises: CATALOGO });
  assert.deepEqual(s.athlete.priorita, ['frenata']);
  assert.deepEqual(s.athlete.giorniPartita, [7]);
  assert.equal(s.athlete.nome, undefined);
  assert.ok(!s.allowedExercises.some((e) => e.id === 'back_squat'));
  assert.ok(s.currentProgram.sessions[0].estimatedMin > 0);
  assert.ok(s.currentProgram.qualityChecks.some((c) => /partita/i.test(c.text)), JSON.stringify(s.currentProgram.qualityChecks));
  assert.match(buildRequestText(s), /PRIORITÀ E VINCOLI/);
});

test('riepilogo: l\'obiettivo scelto basta, quello a parole non è un dato critico mancante (0.43.0)', async () => {
  const r = mk();
  await r.saveProfile({ eta: 30, giorniSettimana: 3, minutiSeduta: 60, esperienzaPalestra: '1–3 anni', faseStagione: 'In stagione', obiettivoPrimario: 'Forza', attrezzatura: ['manubri'] });
  const s = buildSummary(await input(r));
  assert.ok(!(s.criticalMissing || []).some((x) => /Obiettivi/.test(x)), String(s.criticalMissing));
  const r2 = mk();
  await r2.saveProfile({ eta: 30, giorniSettimana: 3, minutiSeduta: 60, esperienzaPalestra: '1–3 anni', faseStagione: 'In stagione', attrezzatura: ['manubri'] });
  assert.ok((buildSummary(await input(r2)).criticalMissing || []).some((x) => /Obiettivi/.test(x)), 'senza nessun obiettivo resta mancante');
});

// ---------------------------------------------------------------- cambiare un esercizio prima di approvare (0.69)
async function daRivedere(over = {}, profilo = {}) {
  const { r, program } = await scenario();
  const letta = validaRisposta(JSON.stringify(planValido(over)), ctxV(profilo));
  assert.equal(letta.ok, true, (letta.errors || []).join(' | '));
  const rec = await r.createProposal({ proposal: letta.proposta, controlli: letta.controlli });
  return { r, program, rec };
}
const salvaCambio = (r, rec, n) => r.modificaProposta(rec.id, { proposal: n.proposal, originale: n.originale, sostituzioni: n.sostituzioni, controlli: n.controlli });

test('sostituire prima di approvare: restano posto e dose, le parole del vecchio esercizio no, e si torna indietro', async () => {
  const { r, rec } = await daRivedere(); const intatta = JSON.stringify(rec);
  const pe = rec.proposal.sessions[0].exercises[0];
  const n = sostituisciInProposta(rec, pe.id, exMap.get('back_squat') || exMap.get('front_squat'), ctxV());
  const nuovo = n.proposal.sessions[0].exercises[0];
  assert.notEqual(nuovo.exerciseId, 'goblet_squat'); assert.equal(nuovo.id, pe.id);
  assert.deepEqual([nuovo.sets, nuovo.repsMin, nuovo.repsMax, nuovo.rpe, nuovo.restSec], [3, 5, 6, 7, 150]);
  assert.equal(nuovo.rationale, ''); assert.deepEqual(n.sostituzioni, [{ peId: pe.id, da: 'goblet_squat', a: nuovo.exerciseId }]);
  assert.equal(JSON.stringify(rec), intatta, 'il record di partenza non si tocca');
  const salvato = await salvaCambio(r, rec, n); assert.equal(salvato.proposal.sessions[0].exercises[0].exerciseId, nuovo.exerciseId);
  // un secondo cambio parte sempre dalla prescrizione di Claude; tornare all'esercizio di prima la rimette intera
  const indietro = sostituisciInProposta(salvato, pe.id, exMap.get('goblet_squat'), ctxV());
  assert.deepEqual(indietro.proposal.sessions[0].exercises[0], pe); assert.deepEqual(indietro.sostituzioni, []);
});

test('sostituire prima di approvare: niente doppioni nella seduta, dose rifatta se cambia il tipo di lavoro, controlli rifatti', async () => {
  const { rec } = await daRivedere(); const [squat, plank] = rec.proposal.sessions[0].exercises;
  assert.match(sostituisciInProposta(rec, squat.id, exMap.get('side_plank'), ctxV()).errore, /già/);
  assert.match(sostituisciInProposta(rec, 'non-esiste', exMap.get('rdl'), ctxV()).errore, /non trovato/);
  const n = sostituisciInProposta(rec, plank.id, exMap.get('pallof_press'), ctxV()); const x = n.proposal.sessions[0].exercises[1];
  assert.equal(x.durationMin ?? null, null); assert.ok(x.repsMin > 0, 'un lavoro a ripetizioni ha ripetizioni');
  assert.equal(x.sets, 2);
  const senzaCavi = sostituisciInProposta(rec, plank.id, exMap.get('pallof_press'), ctxV({ attrezzatura: ['manubri'] }));
  assert.notDeepEqual(senzaCavi.controlli, rec.controlli, 'i controlli si rifanno sulla scheda cambiata');
});

test('sostituire prima di approvare: un superset non più compatibile si scioglie con l\'esercizio che lo formava', async () => {
  const { rec } = await daRivedere({ sessions: [{ name: 'Seduta A', weekdays: [1], exercises: [
    { exerciseId: 'barbell_bench_press', sets: 3, repsMin: 8, repsMax: 10, rationale: 'Spinta' }, { exerciseId: 'seated_cable_row', sets: 3, repsMin: 8, repsMax: 10, pairedWithPrevious: true, rationale: 'Tirata' }] }] });
  const [a, b] = rec.proposal.sessions[0].exercises;
  assert.equal(b.abbinato, true, 'la coppia di partenza è valida');
  const n = sostituisciInProposta(rec, a.id, exMap.get('cmj'), ctxV());
  assert.ok(!n.proposal.sessions[0].exercises[1].abbinato); assert.equal(n.sciolti.length, 1);
});

test('la scheda approvata ha gli esercizi scelti; una proposta già decisa non cambia più; il backup resta valido', async () => {
  const { r, program, rec } = await daRivedere(); const pe = rec.proposal.sessions[0].exercises[0];
  const n = sostituisciInProposta(rec, pe.id, exMap.get('reverse_lunge'), ctxV()); await salvaCambio(r, rec, n);
  const res = await r.approveProposal(rec.id, { modo: 'versione', programId: program.id });
  assert.equal(res.version.sessions[0].exercises[0].exerciseId, 'reverse_lunge'); assert.match(res.version.note, /1 esercizio scelto da te/);
  const dopo = await r.modificaProposta(rec.id, { proposal: rec.proposal, originale: rec.proposal.sessions, sostituzioni: [], controlli: [] });
  assert.equal(dopo.status, 'approvata'); assert.equal((await r.getProposal(rec.id)).proposal.sessions[0].exercises[0].exerciseId, 'reverse_lunge');
  const b = await r.exportBackup(); assert.equal(validateBackup(migrateBackup(JSON.parse(JSON.stringify(b)))).ok, true);
});
