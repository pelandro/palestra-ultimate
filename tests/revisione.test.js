// Revisione dei dati: durata delle riaperture, sostituzione degli esercizi, peso corporeo e coerenza delle metriche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { emptyWorkout, finishWorkout, reopenedWorkout, elapsedMs, closedMs, newEntry, addSet, replaceEntry, suggestStatus, autoBodyweightPatch, visibleSets, doneSetsOf } from '../public/js/core/workout.js';
import { workoutSummary, exerciseHistory, personalRecords } from '../public/js/core/calc.js';
import { workoutLoad } from '../public/js/core/carico.js';
import { seriesMetric, exerciseTrend, workoutRecords } from '../public/js/core/tendenze.js';
import { prefillSets } from '../public/js/core/programs.js';

const at = (min) => new Date(Date.UTC(2026, 10, 2, 10, 0, 0) + min * 60000).toISOString();

// ---------------------------------------------------------------- A. durata delle sedute riaperte
test('durata: la pausa tra chiusura e riapertura non conta e i tratti si sommano', () => {
  let w = emptyWorkout({ date: '2026-11-02' }, at(0));
  w = finishWorkout(w, 'completata', at(40)); // 40 minuti
  assert.equal(w.durationMin, 40);
  assert.equal(w.activeMs, 40 * 60000);
  w = reopenedWorkout(w, at(300)); // riaperta cinque ore dopo
  assert.equal(elapsedMs(w, Date.parse(at(310))), 50 * 60000, 'dieci minuti dopo la riapertura: 40 + 10');
  w = finishWorkout(w, 'completata', at(315)); // altri 15 minuti
  assert.equal(w.durationMin, 55, 'non 315 minuti dall\'inizio');
  w = reopenedWorkout(w, at(1000));
  w = finishWorkout(w, 'parziale', at(1005));
  assert.equal(w.durationMin, 60, 'anche la seconda riapertura accumula');
});

test('durata: una seduta salvata dalle versioni precedenti riparte dalla durata registrata', () => {
  const vecchia = { ...emptyWorkout({ date: '2026-11-02' }, at(0)), status: 'completata', endedAt: at(45), durationMin: 45, activeMs: undefined };
  delete vecchia.activeMs;
  delete vecchia.resumedAt;
  assert.equal(closedMs(vecchia), 45 * 60000);
  const r = reopenedWorkout(vecchia, at(500));
  assert.equal(elapsedMs(r, Date.parse(at(510))), 55 * 60000);
  assert.equal(finishWorkout(r, 'completata', at(520)).durationMin, 65);
  // senza durata registrata vale l'intervallo tra inizio e fine
  const senza = { ...vecchia, durationMin: null };
  assert.equal(closedMs(senza), 45 * 60000);
});

test('durata: una correzione a mano diventa la base delle riaperture successive', () => {
  let w = emptyWorkout({ date: '2026-11-02' }, at(0));
  w = finishWorkout(w, 'completata', at(240), { durationMin: 70 }); // il cronometro era rimasto acceso
  assert.equal(w.durationMin, 70);
  w = reopenedWorkout(w, at(600));
  w = finishWorkout(w, 'completata', at(610));
  assert.equal(w.durationMin, 80);
});

test('durata: il carico allenante usa la durata effettiva e si aggiorna con la riapertura', () => {
  let w = { ...emptyWorkout({ date: '2026-11-02' }, at(0)), sessionRpe: 7 };
  w = finishWorkout(w, 'completata', at(60));
  assert.equal(workoutLoad(w), 420);
  w = finishWorkout(reopenedWorkout(w, at(900)), 'completata', at(930)); // +30 minuti, non +900
  assert.equal(w.durationMin, 90);
  assert.equal(workoutLoad(w), 630);
  assert.equal(workoutLoad({ ...w, status: 'in_corso' }), null, 'una seduta in corso non è lavoro svolto');
});

test('durata: il repository riapre con il tratto nuovo e rifiuta due sedute in corso', async () => {
  const repo = createRepo(memoryBackend());
  let w = await repo.saveWorkout(finishWorkout(emptyWorkout({ date: '2026-11-02' }, at(0)), 'completata', at(30)));
  const r = await repo.reopenWorkout(w.id);
  assert.equal(r.status, 'in_corso');
  assert.equal(r.activeMs, 30 * 60000);
  assert.ok(r.resumedAt);
  const altra = await repo.saveWorkout(finishWorkout(emptyWorkout({ date: '2026-11-03' }, at(0)), 'completata', at(30)));
  await assert.rejects(() => repo.reopenWorkout(altra.id), /in corso/);
});

// ---------------------------------------------------------------- B. sostituzione con serie già svolte
const squat = { id: 'back_squat', name: 'Back squat', measure: 'kg_reps', laterality: 'bilaterale' };
const goblet = { id: 'goblet_squat', name: 'Goblet squat', measure: 'kg_reps', laterality: 'bilaterale' };
const conSerie = (n, fatte) => {
  let e = newEntry(squat, { sets: n, repsMin: 5, repsMax: 5 }, at(0));
  for (let i = 0; i < n; i++) e = addSet(e, { load: 80, reps: 5, done: i < fatte }, at(0));
  return e;
};

test('sostituzione: 3 serie previste, 1 svolta → la prima resta, il nuovo esercizio ne prevede 2', () => {
  const e = conSerie(3, 1);
  const { keep, fresh, remaining, bloccata } = replaceEntry(e, goblet, at(5));
  assert.equal(bloccata, false);
  assert.equal(remaining, 2);
  assert.equal(doneSetsOf(keep).length, 1, 'la serie svolta resta associata all\'originale');
  assert.equal(visibleSets(keep).length, 1, 'le serie non svolte dell\'originale non restano da fare');
  assert.equal(keep.plan.sets, 1);
  assert.equal(fresh.plan.sets, 2);
  assert.equal(fresh.replacedFrom, 'back_squat');
  // totali coerenti: 3 previste, 1 svolta, 2 mancanti (e non 6 previste)
  const w = { ...emptyWorkout({ date: '2026-11-02' }, at(0)), entries: [keep, { ...fresh, sets: [addSet(fresh, {}, at(5)).sets[0], addSet(fresh, {}, at(5)).sets[0]] }] };
  const s = workoutSummary(w);
  assert.equal(s.planned, 3);
  assert.equal(s.sets, 1);
  assert.equal(suggestStatus(w), 'parziale');
});

test('sostituzione: completando le serie rimaste la seduta risulta completa', () => {
  const { keep, fresh } = replaceEntry(conSerie(3, 1), goblet, at(5));
  let f = fresh;
  f = addSet(f, { load: 20, reps: 8, done: true }, at(6));
  f = addSet(f, { load: 20, reps: 8, done: true }, at(7));
  const w = { ...emptyWorkout({ date: '2026-11-02' }, at(0)), entries: [keep, f] };
  assert.equal(workoutSummary(w).sets, 3);
  assert.equal(suggestStatus(w), 'completata');
});

test('sostituzione: nessuna serie svolta → il nuovo esercizio eredita tutta la prescrizione', () => {
  const { keep, fresh, remaining } = replaceEntry(conSerie(3, 0), goblet, at(5));
  assert.equal(keep.skipped, true);
  assert.equal(keep.skipReason, 'sostituito');
  assert.equal(fresh.plan.sets, 3);
  assert.equal(remaining, 3);
});

test('sostituzione: con tutte le serie già svolte non c\'è niente da sostituire', () => {
  const e = conSerie(3, 3);
  const r = replaceEntry(e, goblet, at(5));
  assert.equal(r.bloccata, true);
  assert.equal(r.fresh, null);
  assert.equal(r.keep, e, 'l\'originale non cambia');
});

test('sostituzione: esercizio aggiunto senza prescrizione usa le serie visibili', () => {
  let e = newEntry(squat, null, at(0));
  for (let i = 0; i < 3; i++) e = addSet(e, { load: 60, reps: 8, done: i === 0 }, at(0));
  const r = replaceEntry(e, goblet, at(5));
  assert.equal(r.remaining, 2);
  assert.equal(r.keep.plan, null);
  assert.equal(visibleSets(r.keep).length, 1);
});

// ---------------------------------------------------------------- C. peso corporeo, record, metriche
const serie = (load, reps, extra = {}) => ({ id: `s${load}-${reps}-${Math.random()}`, load, reps, done: true, deletedAt: null, ...extra });
const seduta = (id, date, sets, extra = {}) => ({ id, date, startedAt: date, status: 'completata', entries: [{ exerciseId: 'pull_up', exerciseName: 'Trazioni', skipped: false, usesBodyweight: true, sets }], ...extra });

test('peso corporeo automatico: non è un carico nei record né nel massimale stimato', () => {
  const ws = [
    seduta('a', '2026-10-01', [serie(76, 10, { autoBodyweight: true, bodyKg: 76 })]),
    seduta('b', '2026-10-08', [serie(77, 12, { autoBodyweight: true, bodyKg: 77 })]), // il peso del profilo è cambiato
  ];
  const h = exerciseHistory(ws, 'pull_up');
  assert.deepEqual(h.map((p) => [p.topLoad, p.e1rm, p.bwMaxReps]), [[null, null, 10], [null, null, 12]]);
  const r = personalRecords(ws, 'pull_up');
  assert.equal(r.maxLoad, null);
  assert.equal(r.bestE1rm, null);
  assert.deepEqual(r.byReps, {});
  assert.equal(r.maxReps.reps, 12);
  assert.deepEqual(workoutRecords(ws, ws[1]), [], 'salire da 76 a 77 kg di peso del profilo non è un record di carico');
  // ma nel volume conta come carico reale e il volume scritto no
  assert.equal(h[1].volume, 77 * 12);
  assert.equal(h[1].volumeScritto, 0);
});

test('peso corporeo: un carico scritto è un totale e resta separato dai confronti con il solo corpo libero', () => {
  const ws = [
    seduta('a', '2026-10-01', [serie(76, 10, { autoBodyweight: true, bodyKg: 76 })]),
    seduta('b', '2026-10-08', [serie(86, 6, { bodyKg: 76 })]),
    seduta('c', '2026-10-15', [serie(91, 5, { bodyKg: 76 }), serie(76, 12, { autoBodyweight: true, bodyKg: 76 })]),
  ];
  const r = personalRecords(ws, 'pull_up');
  assert.equal(r.maxLoad.load, 91);
  assert.equal(r.maxLoad.totale, true, 'negli esercizi con peso corporeo il carico è il totale');
  assert.equal(r.maxReps.reps, 12);
  // il record di carico del 15/10 si confronta solo con i carichi scritti (86), non con il peso corporeo automatico (76)
  assert.deepEqual(workoutRecords(ws, ws[2]).map((x) => [x.load, x.prev, x.totale]), [[91, 86, true]]);
  assert.deepEqual(workoutRecords(ws, ws[1]), [], 'il primo carico scritto non è un record');
});

test('peso corporeo: il valore copiato dalla volta precedente non diventa un carico scritto', () => {
  const ultimo = { sets: [serie(76, 10, { autoBodyweight: true })] };
  const [s0] = prefillSets({ sets: 1, repsMin: 8 }, 'kg_reps', ultimo);
  assert.equal(s0.load, null);
  assert.equal(s0.reps, 10);
  const scritto = { sets: [serie(86, 6)] };
  assert.equal(prefillSets({ sets: 1 }, 'kg_reps', scritto)[0].load, 86);
});

test('peso corporeo: si ricorda il peso del giorno anche con un carico scritto', () => {
  const riga = newEntry({ id: 'pull_up', name: 'Trazioni', measure: 'kg_reps', laterality: 'bilaterale', pesoCorporeo: true }, null, at(0));
  assert.deepEqual(autoBodyweightPatch(riga, { load: 86 }, 76), { bodyKg: 76 });
  assert.deepEqual(autoBodyweightPatch(riga, { load: null }, 76), { load: 76, autoBodyweight: true, bodyKg: 76 });
});

// ---------------------------------------------------------------- G. una sola metrica per serie storica
const punto = (date, o = {}) => ({ date, workoutId: date, topLoad: null, e1rm: null, bwMaxReps: null, maxSetReps: null, maxDuration: null, ...o });

test('metriche: un massimale stimato non si confronta mai con un carico massimo', () => {
  // la terza seduta ha solo serie oltre 10 ripetizioni: niente stima, ma c'è il carico
  const pts = [
    punto('2026-10-01', { topLoad: 100, e1rm: 110 }),
    punto('2026-10-08', { topLoad: 100, e1rm: 112 }),
    punto('2026-10-15', { topLoad: 60 }),
    punto('2026-10-22', { topLoad: 102, e1rm: 114 }),
  ];
  const sm = seriesMetric(pts, 'kg_reps');
  assert.equal(sm.key, 'carico', 'la stima manca in una seduta: tutta la serie usa il carico massimo');
  assert.deepEqual(sm.values.map((v) => v.v), [100, 100, 60, 102]);
  const tutte = pts.map((p) => ({ ...p, e1rm: p.e1rm || 90 }));
  assert.equal(seriesMetric(tutte, 'kg_reps').key, 'e1rm');
  assert.deepEqual(seriesMetric(tutte, 'kg_reps').values.map((v) => v.v), [110, 112, 90, 114]);
});

test('metriche: ripetizioni e durata non si mescolano con i carichi', () => {
  const pts = [punto('a', { bwMaxReps: 8 }), punto('b', { bwMaxReps: 9 }), punto('c', { topLoad: 86, e1rm: 100, maxSetReps: 5 }), punto('d', { bwMaxReps: 12 })];
  const sm = seriesMetric(pts, 'kg_reps');
  assert.equal(sm.key, 'rip');
  assert.deepEqual(sm.values.map((v) => v.v), [8, 9, 12], 'la seduta con zavorra (86 kg × 5) non entra tra le ripetizioni a corpo libero');
  assert.equal(seriesMetric([punto('a', { maxDuration: 30 }), punto('b', { maxDuration: 40 })], 'time').key, 'durata');
  assert.equal(seriesMetric([punto('a')], 'kg_reps'), null);
  const t = exerciseTrend([punto('2026-09-07', { bwMaxReps: 8 }), punto('2026-09-14', { bwMaxReps: 9 }), punto('2026-09-21', { bwMaxReps: 10 }), punto('2026-09-28', { bwMaxReps: 12 })], 'kg_reps');
  assert.equal(t.label, 'ripetizioni nella serie migliore');
  assert.equal(t.unit, 'rip');
});

test('metriche: negli esercizi con peso corporeo l\'etichetta dice che il carico è totale', () => {
  const pts = [punto('a', { topLoad: 86, usesBodyweight: true }), punto('b', { topLoad: 91, usesBodyweight: true })];
  assert.equal(seriesMetric(pts, 'kg_reps').label, 'carico totale massimo');
});

// ---------------------------------------------------------------- F. operazioni su più record
import { validaProfilo, parseNumeroProfilo, PROFILE_FIELDS } from '../public/js/core/profile.js';
import { impostaAttuale } from '../public/js/data/repo.js';

const sessioneBase = (id = 'sa') => ({ id, name: 'A', order: 0, weekdays: [2], exercises: [{ id: 'pe1', exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 5 }] });

test('schede: una sola scheda attuale e periodi coerenti anche cambiando più volte', async () => {
  const r = createRepo(memoryBackend());
  const a = (await r.createProgram({ name: 'A', sessions: [sessioneBase()] })).program;
  const b = (await r.createProgram({ name: 'B', sessions: [sessioneBase('sb')] })).program;
  await r.setCurrentProgram(a.id, '2026-11-02');
  await r.setCurrentProgram(b.id, '2026-11-10');
  await r.setCurrentProgram(a.id, '2026-11-20');
  const tutte = await r.listProgramsFull();
  assert.deepEqual(tutte.filter((p) => p.isCurrent).map((p) => p.name), ['A']);
  const pa = tutte.find((p) => p.name === 'A');
  assert.deepEqual(pa.planPeriods, [{ start: '2026-11-02', end: '2026-11-09' }, { start: '2026-11-20', end: null }]);
  assert.deepEqual(tutte.find((p) => p.name === 'B').planPeriods, [{ start: '2026-11-10', end: '2026-11-19' }]);
});

test('batch: se una scrittura non è valida non cambia nulla (nessun dato a metà)', async () => {
  const b = memoryBackend();
  await b.put('kv', { id: 'x', v: 1 });
  await assert.rejects(() => b.batch([{ store: 'kv', put: { id: 'x', v: 2 } }, { store: 'archivio-inesistente', put: { id: 'y' } }]));
  assert.equal((await b.get('kv', 'x')).v, 1);
  await b.batch([{ store: 'kv', put: { id: 'x', v: 3 } }, { store: 'programs', put: { id: 'p' } }, { store: 'kv', delete: 'x' }]);
  assert.equal(await b.get('kv', 'x'), null);
  assert.ok(await b.get('programs', 'p'));
});

test('approvazione: un errore a metà non lascia schede né proposte modificate', async () => {
  const b = memoryBackend();
  const r = createRepo(b);
  const prima = (await r.createProgram({ name: 'Attuale', sessions: [sessioneBase()] })).program;
  await r.setCurrentProgram(prima.id, '2026-11-02');
  const rec = await r.createProposal({ proposal: { name: 'Nuova', goal: '', rationale: 'perché', sessions: [sessioneBase('sx')] } });
  const originale = b.batch.bind(b);
  b.batch = async () => { throw new Error('disco pieno'); };
  await assert.rejects(() => r.approveProposal(rec.id, { modo: 'nuova', impostaAttuale: true }), /disco pieno/);
  b.batch = originale;
  assert.equal((await r.listPrograms()).length, 1, 'nessuna scheda creata');
  assert.equal((await r.getProposal(rec.id)).status, 'in_revisione', 'la proposta resta in revisione');
  assert.equal((await r.listProgramsFull()).filter((p) => p.isCurrent).length, 1);
  // riprovando funziona e le schede attuali restano una sola
  const ok = await r.approveProposal(rec.id, { modo: 'nuova', impostaAttuale: true });
  const tutte = await r.listProgramsFull();
  assert.deepEqual(tutte.filter((p) => p.isCurrent).map((p) => p.id), [ok.program.id]);
  assert.equal((await r.getProposal(rec.id)).result.programId, ok.program.id);
});

test('approvazione: due richieste insieme creano una sola scheda', async () => {
  const r = createRepo(memoryBackend());
  const rec = await r.createProposal({ proposal: { name: 'Nuova', goal: '', rationale: 'perché', sessions: [sessioneBase()] } });
  const [x, y] = await Promise.all([r.approveProposal(rec.id, { modo: 'nuova' }), r.approveProposal(rec.id, { modo: 'nuova' })]);
  assert.equal(x.program.id, y.program.id);
  assert.equal((await r.listPrograms()).length, 1);
});

test('integrità: più schede attuali (interruzione di una vecchia versione) tornano una sola', async () => {
  const b = memoryBackend();
  const r = createRepo(b);
  const p1 = (await r.createProgram({ name: 'Vecchia', sessions: [sessioneBase()] })).program;
  const p2 = (await r.createProgram({ name: 'Nuova', sessions: [sessioneBase('sb')] })).program;
  await b.put('programs', { ...p1, isCurrent: true, updatedAt: '2026-11-01T00:00:00.000Z', planPeriods: [{ start: '2026-11-01', end: null }] });
  await b.put('programs', { ...p2, isCurrent: true, updatedAt: '2026-11-05T00:00:00.000Z', planPeriods: [{ start: '2026-11-05', end: null }] });
  const fatte = await r.verificaIntegrita();
  assert.equal(fatte.length, 1);
  assert.deepEqual((await r.listProgramsFull()).filter((p) => p.isCurrent).map((p) => p.name), ['Nuova']);
  assert.deepEqual(await r.verificaIntegrita(), [], 'idempotente: una seconda verifica non cambia nulla');
});

test('integrità: versione attiva mancante → ultima versione esistente', async () => {
  const b = memoryBackend();
  const r = createRepo(b);
  const { program, version } = await r.createProgram({ name: 'A', sessions: [sessioneBase()] });
  await b.put('programs', { ...program, activeVersionId: 'ver-sparita' });
  await r.verificaIntegrita();
  assert.equal((await b.get('programs', program.id)).activeVersionId, version.id);
});

test('impostaAttuale: riscrive solo le schede che cambiano', () => {
  const progs = [{ id: 'a', isCurrent: true, planPeriods: [{ start: '2026-11-01', end: null }] }, { id: 'b', isCurrent: false, planPeriods: [] }, { id: 'c', isCurrent: false, planPeriods: [{ start: '2026-10-01', end: '2026-10-31' }] }];
  const out = impostaAttuale(progs, 'b', '2026-11-10');
  assert.deepEqual(out.map((p) => p.id).sort(), ['a', 'b']);
  assert.equal(out.find((p) => p.id === 'a').planPeriods[0].end, '2026-11-09');
});

// ---------------------------------------------------------------- D. validazione del profilo
test('profilo: i numeri accettano virgola e punto, rifiutano segni, lettere ed esponenti', () => {
  const peso = PROFILE_FIELDS[0].items.find((f) => f.key === 'pesoKg');
  assert.equal(parseNumeroProfilo('76,5', peso).value, 76.5);
  assert.equal(parseNumeroProfilo('76.54', peso).value, 76.5, 'un solo decimale');
  assert.equal(parseNumeroProfilo(' 80 ', peso).value, 80);
  assert.equal(parseNumeroProfilo('', peso).value, '');
  for (const male of ['-5', '1e3', 'abc', '76 kg', '7,6,5', '+80', '∞']) assert.ok(parseNumeroProfilo(male, peso).error, `«${male}» va rifiutato`);
  assert.ok(parseNumeroProfilo('29,9', peso).error, 'sotto il minimo');
  assert.ok(parseNumeroProfilo('250,1', peso).error, 'sopra il massimo');
  assert.ok(parseNumeroProfilo(NaN, peso).error);
  assert.ok(parseNumeroProfilo(Infinity, peso).error);
});

test('profilo: limiti di età, altezza, giorni e durata; interi dove servono', () => {
  const base = { eta: 19, altezzaCm: 181, pesoKg: 76, giorniSettimana: 3, minutiSeduta: 100 };
  assert.equal(validaProfilo(base).ok, true);
  assert.equal(validaProfilo({ ...base, eta: 9 }).errors.eta.includes('da 10 a 99'), true);
  assert.ok(validaProfilo({ ...base, eta: 19.5 }).errors.eta, 'l\'età è un numero intero');
  assert.ok(validaProfilo({ ...base, altezzaCm: 99 }).errors.altezzaCm);
  assert.ok(validaProfilo({ ...base, altezzaCm: 231 }).errors.altezzaCm);
  assert.ok(validaProfilo({ ...base, giorniSettimana: 8 }).errors.giorniSettimana);
  assert.ok(validaProfilo({ ...base, giorniSettimana: -1 }).errors.giorniSettimana);
  assert.ok(validaProfilo({ ...base, minutiSeduta: 9 }).errors.minutiSeduta);
  assert.ok(validaProfilo({ ...base, minutiSeduta: 241 }).errors.minutiSeduta);
  assert.equal(validaProfilo({ ...base, giorniSettimana: 0 }).ok, true);
  const v = validaProfilo({ ...base, pesoKg: '76,55', ruoli: '  Cutter  ' });
  assert.equal(v.fields.pesoKg, 76.6);
  assert.equal(v.fields.ruoli, 'Cutter');
});

test('profilo: scelte, attrezzatura e lunghezza dei testi', () => {
  assert.ok(validaProfilo({ faseStagione: 'Inventata' }).errors.faseStagione);
  assert.ok(validaProfilo({ attrezzatura: ['rack', 'razzo'] }).errors.attrezzatura);
  assert.ok(validaProfilo({ ruoli: 'x'.repeat(201) }).errors.ruoli);
  assert.ok(validaProfilo({ obiettivi: 'x'.repeat(4001) }).errors.obiettivi);
  assert.equal(validaProfilo({ obiettivi: 'x'.repeat(4000) }).ok, true);
  assert.equal(validaProfilo({}).ok, true, 'tutto facoltativo');
});

test('profilo: il repository blocca i valori impossibili e non salva nulla', async () => {
  const r = createRepo(memoryBackend());
  await r.saveProfile({ eta: 19, pesoKg: '76,5' });
  assert.equal((await r.getProfile()).pesoKg, 76.5);
  await assert.rejects(() => r.saveProfile({ eta: 150, pesoKg: 80 }), (e) => e.errors.eta && !e.errors.pesoKg);
  const dopo = await r.getProfile();
  assert.equal(dopo.eta, 19, 'il valore buono resta');
  assert.equal(dopo.pesoKg, 76.5, 'nemmeno i campi validi dello stesso salvataggio vengono scritti');
  assert.equal((await r.profileHistory()).length, 1);
});

// ---------------------------------------------------------------- E. data effettiva e giorno previsto
import { occurrences, resolvePlan, adherence } from '../public/js/core/pianificazione.js';
import { startFromProgram } from '../public/js/data/sessione.js';

async function schedaConGiorni() {
  const r = createRepo(memoryBackend());
  const { program, version } = await r.createProgram({ name: 'Piano', sessions: [{ ...sessioneBase('sa'), weekdays: [2] }, { ...sessioneBase('sb'), name: 'B', weekdays: [4] }] });
  await r.setCurrentProgram(program.id, '2026-11-02');
  return { r, program, version };
}
const piano = async (r, da, a, oggi) => resolvePlan(occurrences(await r.listProgramsFull(), da, a), await r.listWorkouts(), oggi);

test('data: spostare la data di una seduta prevista non la rende un allenamento extra', async () => {
  const { r, program, version } = await schedaConGiorni();
  // martedì 3 novembre: seduta A svolta e conclusa
  const w = await startFromProgram(r, program.id, version.id, 'sa', { date: '2026-11-03', plannedDate: '2026-11-03', now: at(0) });
  await r.saveWorkout(finishWorkout(await r.getWorkout(w.id), 'completata', at(30)));
  let p = await piano(r, '2026-11-02', '2026-11-08', '2026-11-08');
  assert.equal(p.items.find((o) => o.sessionId === 'sa').status, 'completata');
  // l'utente si accorge di aver sbagliato giorno e la sposta a mercoledì 4
  await r.setWorkoutDate(w.id, '2026-11-04');
  p = await piano(r, '2026-11-02', '2026-11-08', '2026-11-08');
  const a = p.items.find((o) => o.sessionId === 'sa');
  assert.equal(a.status, 'completata', 'la seduta prevista resta svolta');
  assert.equal(a.workoutId, w.id);
  assert.equal(a.date, '2026-11-03', 'resta nel giorno previsto');
  assert.equal(a.doneOn, '2026-11-04');
  assert.equal(p.extra.length, 0, 'non è un allenamento extra');
  const ad = adherence(p.items, '2026-11-02', '2026-11-08', '2026-11-08');
  assert.deepEqual([ad.planned, ad.completed, ad.missing], [2, 1, 1], 'A svolta, B non registrata: la costanza non cala per lo spostamento');
});

test('data: una seduta salvata dalle versioni precedenti (senza plannedDate) resta collegata dopo il cambio', async () => {
  const { r, program, version } = await schedaConGiorni();
  const w = await startFromProgram(r, program.id, version.id, 'sa', { date: '2026-11-03', now: at(0) }); // nessuna plannedDate, come prima
  await r.saveWorkout(finishWorkout(await r.getWorkout(w.id), 'completata', at(30)));
  assert.equal((await r.getWorkout(w.id)).plannedDate, null);
  await r.setWorkoutDate(w.id, '2026-11-05');
  assert.equal((await r.getWorkout(w.id)).plannedDate, '2026-11-03', 'il giorno di prima diventa il giorno previsto');
  const p = await piano(r, '2026-11-02', '2026-11-08', '2026-11-08');
  assert.equal(p.items.find((o) => o.sessionId === 'sa').workoutId, w.id);
  assert.equal(p.extra.length, 0);
  // una seconda modifica non cambia il giorno previsto
  await r.setWorkoutDate(w.id, '2026-11-06');
  assert.equal((await r.getWorkout(w.id)).plannedDate, '2026-11-03');
});

test('data: una seduta libera resta libera e una prevista svolta in un altro giorno lo ricorda', async () => {
  const { r, program, version } = await schedaConGiorni();
  const libera = await r.saveWorkout(finishWorkout(emptyWorkout({ date: '2026-11-03' }, at(0)), 'completata', at(20)));
  await r.setWorkoutDate(libera.id, '2026-11-04');
  assert.equal((await r.getWorkout(libera.id)).plannedDate, null);
  const p = await piano(r, '2026-11-02', '2026-11-08', '2026-11-08');
  assert.equal(p.extra.length, 0, 'una seduta libera non fa parte del piano: né extra né svolta prevista');
  assert.ok(p.items.every((o) => o.status !== 'completata'));
  // seduta B prevista giovedì 5, avviata e svolta sabato 7 sulla seduta prevista di giovedì
  const w = await startFromProgram(r, program.id, version.id, 'sb', { date: '2026-11-07', plannedDate: '2026-11-05', now: at(0) });
  await r.saveWorkout(finishWorkout(await r.getWorkout(w.id), 'completata', at(25)));
  const q = await piano(r, '2026-11-02', '2026-11-08', '2026-11-08');
  const b = q.items.find((o) => o.sessionId === 'sb');
  assert.deepEqual([b.status, b.date, b.doneOn], ['completata', '2026-11-05', '2026-11-07']);
});

test('data: una seduta saltata resta saltata e la sua data non crea sedute svolte', async () => {
  const { r } = await schedaConGiorni();
  const occ = (await piano(r, '2026-11-02', '2026-11-08', '2026-11-08')).items.find((o) => o.sessionId === 'sa');
  const sk = await r.skipOccurrence(occ, 'raffreddore');
  await r.setWorkoutDate(sk.id, '2026-11-04');
  const q = await piano(r, '2026-11-02', '2026-11-08', '2026-11-08');
  assert.equal(q.extra.length, 0, 'una seduta saltata non è mai lavoro svolto');
});

// ---------------------------------------------------------------- 2. tornei: carico per singola giornata
import { newEvent, normalizeEvent, validateEvent, eventLoad, loadByDay, eventLoadInRange, eventTotals, eventDayRows, recordingMode } from '../public/js/core/eventi.js';
import { weeklyLoad } from '../public/js/core/carico.js';

const torneo = (extra = {}) => ({ ...newEvent({ type: 'torneo', date: '2026-12-05', endDate: '2026-12-06', title: 'DDT' }, at(0)), status: 'svolto', ...extra });

test('torneo: il carico è la somma delle giornate registrate, non una ripartizione', () => {
  const e = torneo({ dailyActual: { '2026-12-05': { games: 4, durationMin: 120, rpe: 8, note: 'caldo' }, '2026-12-06': { games: 2, durationMin: 40, rpe: 5 } } });
  const rows = eventDayRows(e);
  assert.deepEqual(rows.map((r) => r.load), [960, 200]);
  assert.equal(eventLoad(e), 1160);
  assert.deepEqual(loadByDay(e), [{ date: '2026-12-05', load: 960, stimato: false }, { date: '2026-12-06', load: 200, stimato: false }]);
  const t = eventTotals(e);
  assert.deepEqual([t.registrate, t.giorni, t.games, t.durationMin, t.load, t.mode], [2, 2, 6, 160, 1160, 'giornaliera']);
});

test('torneo: i dati sono facoltativi e un giorno senza durata o RPE non ha carico (nessuna stima)', () => {
  const e = torneo({ dailyActual: { '2026-12-05': { games: 3 }, '2026-12-06': { durationMin: 60, rpe: 6 } } });
  assert.deepEqual(eventDayRows(e).map((r) => [r.registrata, r.load]), [[true, null], [true, 360]]);
  assert.equal(eventLoad(e), 360);
  assert.equal(eventTotals(e).conCarico, 1);
  const solo = torneo({ dailyActual: { '2026-12-05': { games: 3 } } });
  assert.equal(eventLoad(solo), null);
  assert.deepEqual(loadByDay(solo), []);
  assert.equal(eventDayRows(solo)[1].registrata, false, 'la giornata non compilata resta «da registrare»');
});

test('torneo: la registrazione complessiva delle versioni precedenti funziona ancora, ma è segnata come ripartita', () => {
  const vecchio = torneo({ actual: { durationMin: 200, rpe: 8, games: 6, note: '' } });
  assert.equal(recordingMode(vecchio), 'complessiva');
  assert.equal(eventLoad(vecchio), 1600);
  assert.deepEqual(loadByDay(vecchio), [{ date: '2026-12-05', load: 800, stimato: true }, { date: '2026-12-06', load: 800, stimato: true }]);
  // un evento di un giorno non è mai «stimato»
  const giorno = { ...newEvent({ type: 'ultimate', date: '2026-12-02' }, at(0)), status: 'svolto', actual: { durationMin: 90, rpe: 7 } };
  assert.deepEqual(loadByDay(giorno), [{ date: '2026-12-02', load: 630, stimato: false }]);
  // aggiungere le giornate sostituisce il blocco nel carico (il blocco resta salvato)
  const nuovo = { ...vecchio, dailyActual: { '2026-12-05': { durationMin: 150, rpe: 9 } } };
  assert.equal(eventLoad(nuovo), 1350);
  assert.equal(nuovo.actual.durationMin, 200);
});

test('torneo: il carico di ogni giornata va nella sua settimana (anche a cavallo di due settimane)', () => {
  const e = torneo({ date: '2026-12-06', endDate: '2026-12-07', dailyActual: { '2026-12-06': { durationMin: 100, rpe: 8 }, '2026-12-07': { durationMin: 50, rpe: 6 } } });
  const w = weeklyLoad([], [e], '2026-11-30', '2026-12-13');
  assert.deepEqual(w.map((r) => [r.week, r.sport, r.sportStimato]), [['2026-11-30', 800, false], ['2026-12-07', 300, false]]);
  assert.deepEqual(eventLoadInRange(e, '2026-12-07', '2026-12-13'), { load: 300, stimato: false, giorni: 1 });
  // il blocco unico, invece, è ripartito e la settimana lo dichiara
  const v = torneo({ date: '2026-12-06', endDate: '2026-12-07', actual: { durationMin: 200, rpe: 8 } });
  const wv = weeklyLoad([], [v], '2026-11-30', '2026-12-13');
  assert.deepEqual(wv.map((r) => [r.sport, r.sportStimato]), [[800, true], [800, true]]);
});

test('torneo: ogni giornata mancante è segnalata senza stimare', () => {
  const e = torneo({ dailyActual: { '2026-12-05': { durationMin: 90, rpe: 7 } } });
  const w = weeklyLoad([], [e], '2026-11-30', '2026-12-06');
  assert.equal(w[0].sport, 630);
  assert.equal(w[0].sportMissing, 1, 'una giornata senza dati');
  const nessuno = weeklyLoad([], [torneo()], '2026-11-30', '2026-12-06');
  assert.deepEqual([nessuno[0].sport, nessuno[0].sportMissing], [0, 2]);
});

test('torneo: validazione delle giornate e protezione dai dati fuori dalle date', () => {
  assert.deepEqual(validateEvent(normalizeEvent(torneo({ dailyActual: { '2026-12-05': { rpe: 7, durationMin: 60 } } }))), []);
  assert.ok(validateEvent(normalizeEvent(torneo({ dailyActual: { '2026-12-05': { rpe: 11 } } }))).some((x) => x.includes('RPE')));
  assert.ok(validateEvent(normalizeEvent(torneo({ dailyActual: { '2026-12-05': { durationMin: 2000 } } }))).some((x) => x.includes('minuti')));
  assert.ok(validateEvent(normalizeEvent(torneo({ dailyActual: { '2026-12-05': { games: 31 } } }))).some((x) => x.includes('Partite')));
  // accorciare il torneo non cancella in silenzio una giornata già registrata
  const accorciato = normalizeEvent(torneo({ endDate: '2026-12-05', dailyActual: { '2026-12-05': { rpe: 7 }, '2026-12-06': { rpe: 8, durationMin: 60 } } }));
  assert.ok(validateEvent(accorciato).some((x) => x.includes('fuori dalle nuove date')));
  // giornate vuote non si conservano
  assert.equal(normalizeEvent(torneo({ dailyActual: { '2026-12-05': { games: '', durationMin: '', rpe: null, note: ' ' } } })).dailyActual, undefined);
});

test('torneo: il repository salva le giornate e lo stato; togliendo tutto torna in programma', async () => {
  const r = createRepo(memoryBackend());
  const t = await r.saveEvent({ type: 'torneo', date: '2026-12-05', endDate: '2026-12-06', title: 'DDT' });
  const s = await r.saveEvent({ id: t.id, dailyActual: { '2026-12-05': { games: 3, durationMin: 80, rpe: 7 } }, status: 'svolto' });
  assert.equal(s.status, 'svolto');
  assert.equal(eventLoad(s), 560);
  await assert.rejects(() => r.saveEvent({ id: t.id, dailyActual: { '2026-12-05': { rpe: 12 } } }), /RPE/);
  assert.equal(eventLoad(await r.getEvent(t.id)), 560, 'il dato non valido non sostituisce quello buono');
  const v = await r.saveEvent({ id: t.id, dailyActual: {}, status: 'programmato' });
  assert.equal(v.dailyActual, undefined);
  assert.equal(eventLoad(v), null);
});
