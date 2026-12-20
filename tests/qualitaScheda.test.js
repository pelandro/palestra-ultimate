// Controllo di qualità della scheda intera e durata stimata: livelli, perché, fonte, soluzione, controlli ignorabili.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { controlliProgramma, riassuntoControlli, LIVELLI_CONTROLLO, AREE } from '../public/js/core/qualitaProgramma.js';
import { durataSeduta, proposteRiduzione } from '../public/js/core/durata.js';
import { conflittiCalendario } from '../public/js/core/fase.js';
import { emptyProfile } from '../public/js/core/profile.js';
import { createRepo } from '../public/js/data/repo.js';
import { memoryBackend } from '../public/js/data/backends.js';

const exMap = CATALOGO_MAP;
const pe = (exerciseId, sets = 3, extra = {}) => ({ id: `pe-${exerciseId}-${sets}`, exerciseId, sets, repsMin: 5, repsMax: 8, restSec: 120, ...extra });
const seduta = (id, weekdays, ...exercises) => ({ id, name: `Seduta ${id}`, weekdays, exercises });
const profilo = (x = {}) => ({ ...emptyProfile(), ...x });
const ids = (c) => c.map((x) => x.id.split(':')[0]);

test('durata: riscaldamento, ripetizioni, preparazione, recuperi e cambi; i lati raddoppiano il lavoro, non il recupero', () => {
  const s = seduta('A', [], pe('back_squat', 3, { repsMin: 5, repsMax: 5, restSec: 180 }));
  const d = durataSeduta(s, exMap);
  // 10 min riscaldamento + 3 × (5 × 4 s + 20 s) + 2 × 180 s = 600 + 120 + 360 = 1080 s
  assert.equal(d.secondi, 1080);
  const uni = durataSeduta(seduta('B', [], pe('bulgarian_split_squat', 3, { repsMin: 5, repsMax: 5, restSec: 90, perLato: true })), exMap, { riscaldamento: false });
  // 6 righe × 20 s + 3 serie × 20 s + 2 recuperi × 90 s
  assert.equal(uni.secondi, 6 * 20 + 3 * 20 + 2 * 90);
  // superset: un solo recupero per giro, il più lungo
  const sup = durataSeduta(seduta('C', [], pe('db_bench_press', 3, { repsMin: 8, repsMax: 8, restSec: 60 }), pe('one_arm_db_row', 3, { repsMin: 8, repsMax: 8, restSec: 90, perLato: false, abbinato: true })), exMap, { riscaldamento: false });
  const senza = durataSeduta(seduta('C', [], pe('db_bench_press', 3, { repsMin: 8, repsMax: 8, restSec: 60 }), pe('one_arm_db_row', 3, { repsMin: 8, repsMax: 8, restSec: 90, perLato: false })), exMap, { riscaldamento: false });
  assert.ok(sup.secondi < senza.secondi);
  assert.equal(sup.blocchi.length, 1);
  assert.equal(sup.blocchi[0].secondi, sup.secondi);
  // senza recupero scritto si usa quello predefinito
  assert.ok(durataSeduta(seduta('D', [], { exerciseId: 'goblet_squat', sets: 3, repsMin: 8, repsMax: 8 }), exMap, { recuperoPredefinito: 120 }).secondi > durataSeduta(seduta('D', [], { exerciseId: 'goblet_squat', sets: 3, repsMin: 8, repsMax: 8 }), exMap, { recuperoPredefinito: 60 }).secondi);
});

test('durata: oltre il tempo disponibile si propone di togliere prima i complementari non prioritari, mai la prevenzione', () => {
  const s = seduta('A', [], pe('back_squat', 4), pe('bulgarian_split_squat', 3, { perLato: true }), pe('db_curl', 3), pe('triceps_pushdown', 3), pe('nordic_curl', 3));
  const r = proposteRiduzione(s, exMap, { minuti: 30, priorita: ['forza'] });
  assert.ok(r.eccessoMin > 0);
  assert.match(r.proposte[0].testo, /Panca|Pushdown|Push|Curl|tricipiti|curl/i);
  assert.ok(!r.proposte.some((x) => /Nordic/.test(x.testo)), 'la prevenzione non si toglie');
  assert.deepEqual(proposteRiduzione(s, exMap, { minuti: 300 }).proposte, []);
  const solo = seduta('B', [], pe('back_squat', 4), pe('db_curl', 3));
  const daTogliere = proposteRiduzione(solo, exMap, { minuti: 15, priorita: ['forza'] }).proposte[0];
  assert.equal(daTogliere.risparmioSec, durataSeduta(solo, exMap).secondi - durataSeduta({ exercises: solo.exercises.slice(0, 1) }, exMap).secondi);
});

test('controlli: ogni voce ha livello, area, perché, affidabilità e soluzione', () => {
  const v = { sessions: [seduta('A', [1], pe('back_squat', 7), pe('box_jump', 10, { repsMin: 9, repsMax: 9 }))] };
  const c = controlliProgramma({ version: v, exMap, profile: profilo({ giorniSettimana: 3, minutiSeduta: 20 }) });
  assert.ok(c.length > 2);
  for (const x of c) {
    assert.ok(LIVELLI_CONTROLLO[x.livello], `${x.id}: livello ${x.livello}`);
    assert.ok(AREE[x.area], `${x.id}: area ${x.area}`);
    assert.ok(x.testo && x.perche && x.affidabilita && x.soluzione, `${x.id}: campi`);
  }
  // in ordine: prima gli importanti, poi gli avvisi, poi i suggerimenti
  const ord = c.map((x) => ['importante', 'avviso', 'suggerimento'].indexOf(x.livello));
  assert.deepEqual(ord, [...ord].sort((a, b) => a - b));
  assert.ok(ids(c).includes('durata'));
  assert.match(c.find((x) => x.id.startsWith('durata')).testo, /20 minuti/);
});

test('controlli: attrezzatura mancante è importante e propone alternative che si possono fare', () => {
  const v = { sessions: [seduta('A', [], pe('back_squat'))] };
  const c = controlliProgramma({ version: v, exMap, profile: profilo({ attrezzatura: ['manubri'] }) }).find((x) => x.id.startsWith('attrezzi'));
  assert.equal(c.livello, 'importante');
  assert.match(c.soluzione, /Goblet squat|Affondo|Split/);
});

test('controlli: equilibrio spinta/tirata e ginocchio/anca, con la possibilità che sia voluto', () => {
  const v = { sessions: [seduta('A', [], pe('db_bench_press', 4), pe('push_up', 4), pe('one_arm_db_row', 1, { perLato: true }), pe('back_squat', 4), pe('goblet_squat', 3))] };
  const c = controlliProgramma({ version: v, exMap, profile: profilo() });
  const sp = c.find((x) => x.id === 'equilibrio:spinta-tirata');
  assert.ok(sp && sp.livello === 'suggerimento' && sp.voluto);
  assert.ok(c.some((x) => x.id === 'equilibrio:ginocchio-anca'));
  // bilanciato: nessuna segnalazione
  const ok = controlliProgramma({ version: { sessions: [seduta('A', [], pe('db_bench_press', 3), pe('one_arm_db_row', 3, { perLato: true }))] }, exMap, profile: profilo() });
  assert.ok(!ok.some((x) => x.id.startsWith('equilibrio')));
});

test('controlli: priorità non allenate e forza in una sola seduta', () => {
  const v = { sessions: [seduta('A', [1], pe('back_squat'), pe('nordic_curl')), seduta('B', [4], pe('db_bench_press'), pe('pallof_press'))] };
  const c = controlliProgramma({ version: v, exMap, profile: profilo({ priorita: ['frenata', 'forza'] }) });
  const fr = c.find((x) => x.id === 'priorita:frenata');
  assert.ok(fr && fr.livello === 'avviso' && /Aggiungi/.test(fr.soluzione));
  assert.ok(!c.some((x) => x.id === 'priorita:forza'), 'la forza ha esercizi: niente «non allenata»');
  // panca con manubri è forza (spinta): due sedute → nessuna segnalazione di frequenza
  assert.ok(!c.some((x) => x.id === 'priorita:forza-frequenza'));
  const una = controlliProgramma({ version: { sessions: [seduta('A', [1], pe('back_squat')), seduta('B', [4], pe('pallof_press'))] }, exMap, profile: profilo({ priorita: ['forza'] }) });
  assert.ok(una.find((x) => x.id === 'priorita:forza-frequenza').affidabilita.includes('MB32'));
});

test('controlli: campo e partite abituali, gambe pesanti in giorni consecutivi', () => {
  const v = { sessions: [seduta('A', [5], pe('back_squat')), seduta('B', [6], pe('trap_bar_deadlift')), seduta('C', [2], pe('box_jump', 3, { repsMin: 3, repsMax: 3 }))] };
  const c = controlliProgramma({ version: v, exMap, profile: profilo({ giorniPartita: [7], giorniCampo: [2] }) });
  const k = ids(c);
  assert.ok(k.includes('partita-prima'), 'sabato gambe pesanti, domenica partita');
  assert.ok(k.includes('campo-stesso'), 'martedì salti e campo');
  assert.ok(k.includes('gambe-consecutive'), 'venerdì e sabato');
  assert.ok(c.find((x) => x.id.startsWith('partita-prima')).affidabilita.includes('MB25'));
  assert.ok(c.find((x) => x.id.startsWith('campo-stesso')).affidabilita.includes('MB35'));
  // senza giorni nel profilo nessun controllo sul campo
  assert.ok(!ids(controlliProgramma({ version: v, exMap, profile: profilo() })).some((x) => x.startsWith('partita') || x.startsWith('campo')));
});

test('controlli: livello avanzato con poca esperienza, esercizi da evitare, core prima della forza', () => {
  const v = { sessions: [seduta('A', [], pe('ab_rollout'), pe('back_squat'), pe('depth_jump', 3, { repsMin: 2, repsMax: 3 }))] };
  const c = controlliProgramma({ version: v, exMap, profile: profilo({ esperienzaPalestra: 'Nessuna o quasi', eserciziEvitati: ['depth_jump'] }) });
  const lv = c.find((x) => x.id === 'livello:A:back_squat');
  assert.ok(lv && /Goblet squat/.test(lv.soluzione));
  assert.ok(c.some((x) => x.id === 'evitato:A:depth_jump' && x.livello === 'avviso'));
  assert.ok(c.some((x) => x.id === 'ordine-core:A'));
});

test('controlli ignorati: restano con il motivo, non contano nel riassunto e si salvano sulla scheda', async () => {
  const v = { sessions: [seduta('A', [], pe('db_bench_press', 4), pe('push_up', 4))] };
  const prima = controlliProgramma({ version: v, exMap, profile: profilo() });
  const id = prima.find((x) => x.id.startsWith('equilibrio')).id;
  const dopo = controlliProgramma({ version: v, exMap, profile: profilo(), ignorati: [{ id, motivo: 'Scheda solo per la spinta', at: 'x' }] });
  assert.equal(dopo.find((x) => x.id === id).ignorato.motivo, 'Scheda solo per la spinta');
  assert.equal(riassuntoControlli(dopo).suggerimento, riassuntoControlli(prima).suggerimento - 1);
  const repo = createRepo(memoryBackend());
  const { program } = await repo.createProgram({ name: 'S', sessions: v.sessions });
  await repo.ignoraControllo(program.id, id, '  voluto  ');
  let p = await repo.getProgram(program.id);
  assert.deepEqual(p.controlliIgnorati.map((x) => [x.id, x.motivo]), [[id, 'voluto']]);
  assert.equal(p.versions.length, 1, 'nessuna nuova versione');
  await repo.ignoraControllo(program.id, id, null);
  p = await repo.getProgram(program.id);
  assert.deepEqual(p.controlliIgnorati, []);
});

test('calendario: gambe pesanti il giorno prima di una partita in calendario', () => {
  const versione = { id: 'v1', sessions: [seduta('A', [6], pe('back_squat'))] };
  const occs = [{ key: 'k1', date: '2026-12-12', versionId: 'v1', sessionId: 'A', sessionName: 'Seduta A' }];
  const events = [{ id: 'e1', type: 'partita', date: '2026-12-13', status: 'programmato', title: 'Campionato' }];
  const c = conflittiCalendario({ occs, events, exMap, versioni: new Map([['v1', versione]]) });
  assert.ok(c.some((x) => x.id.startsWith('prima-gara') && x.livello === 'attenzione'));
});
