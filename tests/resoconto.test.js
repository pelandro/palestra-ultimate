// Resoconto di una scheda («com'è andata»), richiesta a Claude con periodo, resoconto e recupero.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { periodoScheda, resocontoPeriodo, resocontoPerAI } from '../public/js/core/resoconto.js';
import { buildSummary, riassuntoContenuto, buildRequestText } from '../public/js/core/proposteAI.js';
import { confrontaValori } from '../public/js/core/garmin.js';
import { CATALOGO } from '../public/js/core/catalog.js';
import { newEntry, newSet, emptyWorkout } from '../public/js/core/workout.js';
import { addDays } from '../public/js/core/dates.js';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const NOW = '2026-10-01T10:00:00Z';
const squat = CATALOGO.find((e) => e.id === 'back_squat');
const plank = CATALOGO.find((e) => e.measure === 'time' && e.categoria === 'core');
const OGGI = '2026-11-23'; // lunedì

const scheda = (extra = {}) => ({ id: 'p1', name: 'Blocco forza', goal: 'forza', isCurrent: true, archived: false, activeVersionId: 'v1', planPeriods: [{ start: '2026-10-05', end: null }],
  versions: [{ id: 'v1', number: 1, createdAt: '2026-10-05T10:00:00Z', changeLog: [{ at: '2026-11-02T10:00:00Z', tipo: 'serie', da: 3, a: 4, motivo: 'progressione' }],
    sessions: [{ id: 's1', name: 'A', order: 0, weekdays: [1], exercises: [{ id: 'pe1', exerciseId: 'back_squat', sets: 3, repsMin: 10, repsMax: 12 }] }] }], ...extra });
const seduta = (date, kg, { stato = 'completata', plannedDate = date, entries = null } = {}) => ({ ...emptyWorkout({ date, name: 'A', source: { programId: 'p1', versionId: 'v1', sessionId: 's1' } }, NOW), id: `w-${date}`, status: stato, plannedDate, sessionRpe: 7, durationMin: 60,
  entries: entries || [{ ...newEntry(squat, { sets: 3 }, NOW), sets: [0, 1, 2].map(() => newSet({ done: true, load: kg, reps: 12, rpe: 7 }, NOW)) }] });
// 5 lunedì previsti (5, 12, 19, 26 ottobre e 2 novembre): 4 svolti con carico crescente, 1 saltato
const sedute = () => [seduta('2026-10-05', 60), seduta('2026-10-12', 65), seduta('2026-10-19', 70), seduta('2026-10-26', 0, { stato: 'saltata', entries: [] }), seduta('2026-11-02', 75)];

test('periodo di una scheda: la attuale arriva a oggi, una lasciata all\'ultimo giorno in cui è stata usata, mai usata = niente', () => {
  assert.deepEqual(periodoScheda(scheda(), sedute(), OGGI), { from: '2026-10-05', to: OGGI });
  const lasciata = scheda({ isCurrent: false, planPeriods: [{ start: '2026-10-05', end: '2026-11-08' }] });
  assert.deepEqual(periodoScheda(lasciata, sedute(), OGGI), { from: '2026-10-05', to: '2026-11-08' });
  assert.equal(periodoScheda(scheda({ planPeriods: [] }), [], OGGI), null);
});

test('resoconto: sedute, costanza, volume, sforzo e come cambia un esercizio (stessa misura)', () => {
  const r = resocontoPeriodo({ program: scheda(), programs: [scheda()], workouts: sedute(), exercises: CATALOGO, from: '2026-10-05', to: '2026-11-08', today: OGGI });
  assert.equal(r.sedute.svolte, 4); assert.equal(r.sedute.saltate, 1);
  assert.equal(r.sedute.previste, 5); assert.equal(r.sedute.previsteSvolte, 4); assert.equal(r.sedute.costanzaPct, 80);
  assert.equal(r.volume.serie, 12);
  assert.equal(r.sforzo.rpeMedioSerie, 7);
  const e = r.esercizi.find((x) => x.exerciseId === 'back_squat');
  assert.deepEqual([e.primo, e.ultimo, e.delta, e.pct, e.sedute], [62.5, 72.5, 10, 16, 4], 'la media delle prime due contro le ultime due: con 4 sedute se ne usano due per parte');
  assert.equal(e.metrica, 'carico massimo', '12 ripetizioni: niente stima del massimale, si segue il carico scritto');
  assert.deepEqual(r.variazioni.map((v) => [v.versione, v.tipo, v.da, v.a]), [[1, 'serie', 3, 4]], 'variazioni applicate nel periodo');
  assert.ok(!/miglior|peggior|bene\b|male\b|rischio|colpa/i.test(JSON.stringify(r)), 'nessun giudizio né causa');
});

test('resoconto: il riscaldamento non conta, un esercizio saltato sempre è dichiarato, senza sedute = vuoto e lo dice', () => {
  const ws = sedute();
  ws[0].entries[0].sets.push(newSet({ done: true, load: 200, reps: 5, warmup: true }, NOW));
  const salta = { ...newEntry(plank, { sets: 2 }, NOW), skipped: true, skipReason: 'saltato', sets: [] };
  ws[1].entries.push(salta);
  const r = resocontoPeriodo({ program: scheda(), programs: [scheda()], workouts: ws, exercises: CATALOGO, from: '2026-10-05', to: '2026-11-08', today: OGGI });
  assert.equal(r.volume.serie, 12, 'il riscaldamento non entra nelle serie');
  assert.equal(r.esercizi.find((x) => x.exerciseId === 'back_squat').ultimo, 72.5);
  assert.deepEqual(r.eserciziSaltati.map((x) => x.exerciseId), [plank.id]);
  const vuoto = resocontoPeriodo({ program: scheda(), programs: [scheda()], workouts: [], exercises: CATALOGO, from: '2026-10-05', to: '2026-11-08', today: OGGI });
  assert.equal(vuoto.vuoto, true); assert.ok(vuoto.note.some((n) => /Nessuna seduta svolta/.test(n)));
});

test('confronto di due gruppi di valori: pochi dati, senza confronto, in linea / più alta / più bassa', () => {
  assert.equal(confrontaValori([50, 50], [50, 50, 50, 50, 50, 50, 50]).stato, 'pochi-dati');
  assert.equal(confrontaValori([50, 50, 50, 50], [50, 51]).stato, 'senza-confronto');
  const base = [48, 50, 52, 50, 49, 51, 50, 50];
  assert.equal(confrontaValori([50, 51, 50, 50], base).esito, 'in-linea');
  assert.equal(confrontaValori([60, 61, 60, 62], base).esito, 'piu-alta');
  assert.equal(confrontaValori([40, 41, 40, 42], base).esito, 'piu-bassa');
});

test('resoconto: recupero (sensazioni e orologio) rispetto ai giorni prima, in parole e senza stimare', () => {
  const giorno = (d, hr) => ({ id: `garmin-${d}`, tipo: 'garmin-giorno', date: d, restingHr: hr, hrvNotte: null, sonnoSec: null, stress: null, bbCarica: null });
  const garmin = [];
  for (let i = 0; i < 20; i++) garmin.push(giorno(addDays('2026-10-04', -i), [48, 50, 52, 50, 49, 51][i % 6])); // 20 giorni prima della scheda
  for (let i = 0; i < 10; i++) garmin.push(giorno(addDays('2026-10-05', i), 58 + (i % 2)));
  const recovery = [{ id: 'rec-2026-10-10', date: '2026-10-10', sonno: 4, stanchezza: 2, indolenzimento: 3, recupero: 4, note: 'Dormito poco, ginocchio?', deletedAt: null }];
  const r = resocontoPeriodo({ program: scheda(), programs: [scheda()], workouts: sedute(), exercises: CATALOGO, garmin, recovery, from: '2026-10-05', to: '2026-11-08', today: OGGI });
  const riposo = r.recupero.orologio.find((o) => o.id === 'riposo');
  assert.equal(riposo.giorni, 10); assert.equal(riposo.confronto.esito, 'piu-alta');
  assert.ok(!r.recupero.orologio.some((o) => o.id === 'hrv'), 'un dato che non c\'è non compare e non si stima');
  assert.equal(r.recupero.sensazioni.sonno, 4);
  assert.ok(!JSON.stringify(resocontoPerAI(r)).includes('Dormito'), 'le note non vanno mai a Claude');
});

test('richiesta a Claude: resoconto e recupero opzionali, periodo a scelta, regola di cautela', () => {
  const garmin = Array.from({ length: 12 }, (_, i) => ({ id: `garmin-${addDays(OGGI, -i)}`, tipo: 'garmin-giorno', date: addDays(OGGI, -i), restingHr: 50 + (i % 3), hrvNotte: null, sonnoSec: null, stress: null, bbCarica: null }));
  const input = { today: OGGI, profile: { nome: 'Mario Rossi', obiettivi: 'forza' }, programs: [scheda()], workouts: sedute(), exercises: CATALOGO, garmin, recovery: [{ id: 'rec-2026-11-20', date: '2026-11-20', sonno: 3, stanchezza: 4, indolenzimento: 3, recupero: 2, note: 'segreto', deletedAt: null }] };
  const s = buildSummary(input, {});
  assert.ok(s.previousProgramReport, 'com\'è andata la scheda attuale'); assert.equal(s.previousProgramReport.program, 'Blocco forza');
  assert.equal(s.previousProgramReport.sessions.completed, 4);
  assert.ok(s.recentRecovery.watchLast7DaysVersusEarlier28 || s.recentRecovery.selfRated1to5Last14Days);
  assert.equal(s.recentRecovery.selfRated1to5Last14Days.fatigue, 4);
  const testo = buildRequestText(s);
  assert.ok(!/Mario|Rossi|segreto/.test(testo), 'né il nome né le note');
  assert.match(testo, /COM'È ANDATA E RECUPERO/); assert.match(testo, /mai una diagnosi/);
  const ri = riassuntoContenuto(s, testo).righe.join(' | ');
  assert.match(ri, /Com'è andata la scheda attuale/); assert.match(ri, /Recupero:/);
  // si possono escludere
  const senza = buildSummary(input, { resoconto: false, recupero: false });
  assert.equal(senza.previousProgramReport, undefined); assert.equal(senza.recentRecovery, undefined);
  assert.equal(buildSummary(input, { storico: false }).previousProgramReport, undefined, 'senza le sedute non c\'è resoconto');
  const conTest = { ...input, tests: [{ id: 't1', typeId: 'cmj', date: '2026-10-10', value: 30, createdAt: NOW, deletedAt: null }, { id: 't2', typeId: 'cmj', date: '2026-11-10', value: 33, createdAt: NOW, deletedAt: null }], testTypes: [{ id: 'cmj', label: 'CMJ', unit: 'cm', better: 'higher', dec: 1 }] };
  assert.ok(buildSummary(conTest, {}).previousProgramReport.tests, 'con i test inclusi il resoconto li riporta');
  assert.equal(buildSummary(conTest, { test: false }).previousProgramReport.tests, undefined, 'escludendo i test non compaiono nemmeno nel resoconto');
  const soloResoconto = buildSummary(input, { recupero: false });
  assert.equal(soloResoconto.previousProgramReport.recovery, undefined, 'senza recupero il resoconto non contiene né sensazioni né orologio');
  // periodo: «dalla scheda» parte da quando si segue la scheda
  const dallaScheda = buildSummary(input, { periodoScheda: true });
  assert.equal(dallaScheda.adherence.days, 50, '5 ottobre → 23 novembre = 50 giorni');
  assert.equal(buildSummary(input, { periodoGiorni: 28 }).adherence.days, 28);
  assert.equal(buildSummary({ ...input, programs: [] }, {}).previousProgramReport, undefined, 'senza scheda attuale non c\'è nessun resoconto');
});

test('schermate: resoconto dal dettaglio e al cambio di scheda; periodo scelto nella richiesta', () => {
  const l = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  assert.match(l('public/js/main.js'), /'schede\/:id\/resoconto', resoconto\.view/);
  const sc = l('public/js/ui/schede.js');
  assert.match(sc, /resocontoPrimaDelCambio\(ctx, attuale, prog\)\) !== 'cambia'\) return;/, 'cambiando scheda si vede com\'è andata la precedente e si può annullare');
  assert.match(sc, /Com\\'è andata/);
  const a = l('public/js/ui/assistente.js');
  assert.match(a, /Periodo da analizzare/); assert.match(a, /sw\('resoconto'/); assert.match(a, /sw\('recupero'/);
  const r = l('public/js/ui/resoconto.js');
  assert.match(r, /non dà voti e non dice perché le cose sono andate così/);
});
