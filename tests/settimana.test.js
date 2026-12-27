// «Questa settimana è diversa» (0.55): meno giorni, meno minuti, gare e rientri, senza toccare la scheda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP as M, ruoloDi } from '../public/js/core/catalog.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { pianificaSettimana, contestoSettimana } from '../public/js/core/settimana.js';
import { addDays } from '../public/js/core/dates.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { direzioneDi } from '../public/js/core/identita.js';
import { occurrences, resolvePlan, planInRange, sedutaPrevista } from '../public/js/core/pianificazione.js';
import { storicoPerSeduta } from '../public/js/core/progressione.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { startFromProgram } from '../public/js/data/sessione.js';
import { PROFILI } from './aiuti/profili.js';

const LUN = '2026-11-02'; // lunedì
const g = (n) => `2026-11-${String(n).padStart(2, '0')}`;
const bozze = Object.fromEntries(Object.entries(PROFILI).map(([k, prof]) => {
  const { draft } = generaBozza({ profilo: prof, esercizi: CATALOGO, opzioni: {}, misure: {} });
  return [k, { id: 'v1', programId: 'p1', number: 1, createdAt: '2026-01-01', sessions: draft.sessions.map((x, i) => ({ ...x, id: x.id || `s${i}`, weekdays: x.weekdays?.length ? x.weekdays : [[1], [3], [5], [2], [4], [6]][i] })) }];
}));
const minuti = (s) => durataSeduta(s, M).secondi / 60;
const ruolo = (pe) => pe.ruolo || ruoloDi(M.get(pe.exerciseId));
const macro = (s) => new Set(s.exercises.map((pe) => { const e = M.get(pe.exerciseId); return e.gruppo === 'gambe' && e.categoria === 'forza' ? 'gambe' : direzioneDi(e)?.split('-')[0] || (e.pattern === 'pull' ? 'tirata' : null); }));

test('meno sedute: restano gambe, spinta e tirata, la scheda non cambia e il tempo non aumenta', () => {
  for (const [nome, version] of Object.entries(bozze)) {
    const prima = JSON.stringify(version);
    const n = version.sessions.length;
    const tetto = Math.max(...version.sessions.map(minuti));
    for (let k = 1; k < n; k++) {
      const date = [2, 4, 6, 7, 8].slice(0, k).map(g);
      const r = pianificaSettimana({ version, exMap: M, date });
      assert.equal(r.sessions.length, k, `${nome}: ${k} sedute`);
      const tutte = new Set(r.sessions.flatMap((s) => [...macro(s)]));
      const originali = new Set(version.sessions.flatMap((s) => [...macro(s)]));
      for (const m of ['gambe', 'spinta', 'tirata']) if (originali.has(m)) assert.ok(tutte.has(m), `${nome} con ${k}: manca ${m}`);
      assert.ok(r.sessions.some((s) => s.exercises.some((pe) => { const e = M.get(pe.exerciseId); return e.gruppo === 'gambe' && ruolo(pe) === 'principale'; })), `${nome} con ${k}: resta un lavoro pesante per le gambe`);
      for (const s of r.sessions) {
        assert.ok(minuti(s) <= tetto + 1, `${nome} con ${k}: ${s.name} dura ${minuti(s)} minuti, più del solito (${tetto})`);
        assert.equal(new Set(s.exercises.map((x) => x.exerciseId)).size, s.exercises.length, 'nessun esercizio due volte');
        assert.equal(new Set(s.exercises.map((x) => x.id)).size, s.exercises.length, 'ID diversi');
      }
      assert.ok(r.cambi.length, 'spiega che cosa cambia');
    }
    assert.equal(JSON.stringify(version), prima, 'la scheda resta identica');
  }
});

test('stessi giorni e stesso tempo: non cambia niente', () => {
  const version = bozze['intermedio forza e massa'];
  const date = version.sessions.map((s) => g(1 + s.weekdays[0])).sort();
  const r = pianificaSettimana({ version, exMap: M, date });
  assert.equal(r.uguale, true);
});

test('meno minuti: ci sta, i principali e la prevenzione restano', () => {
  const version = bozze.ultimate;
  const date = version.sessions.map((s, i) => g(2 + i * 2));
  const r = pianificaSettimana({ version, exMap: M, date, minuti: 40, gioca: true });
  for (const s of r.sessions) {
    const orig = version.sessions.find((x) => x.id === s.id);
    assert.ok(minuti(s) <= 41 || s.oltre, `${s.name}: ${minuti(s)} minuti`);
    for (const pe of orig.exercises.filter((x) => ruolo(x) === 'principale')) assert.ok(s.exercises.some((x) => x.exerciseId === pe.exerciseId), `${s.name}: resta ${pe.exerciseId}`);
  }
});

test('partita sabato: gambe pesanti e salti restano fuori dalle 48 ore prima, se i giorni lo permettono', () => {
  const version = bozze['intermedio forza e massa'];
  const partita = { id: 'e', type: 'partita', date: g(7), status: 'programmato', priority: 'B', title: 'Partita' };
  const r = pianificaSettimana({ version, exMap: M, date: [2, 3, 4, 6].map(g), eventi: [partita] });
  const pesante = (s) => s.exercises.some((pe) => { const e = M.get(pe.exerciseId); return e.gruppo === 'gambe' && e.categoria === 'forza' && ruolo(pe) === 'principale'; });
  const venerdi = r.sessions.find((s) => s.weekdays[0] === 5);
  assert.ok(venerdi && !pesante(venerdi), 'venerdì niente gambe pesanti');
});

test('settimana leggera: circa metà delle serie, prevenzione intera; proposta prima di un torneo, mai imposta', () => {
  const version = bozze.ultimate;
  const date = version.sessions.map((s, i) => g(2 + i * 2));
  const torneo = { id: 't', type: 'torneo', date: g(7), endDate: g(8), status: 'programmato', title: 'Torneo' };
  const c = contestoSettimana({ date, eventi: [torneo], workouts: [] });
  assert.equal(c.leggera, true);
  assert.match(c.perche, /Torneo/);
  assert.equal(contestoSettimana({ date, eventi: [], workouts: [] }).leggera, false);
  const r = pianificaSettimana({ version, exMap: M, date, leggera: true });
  const serie = (ss, f) => ss.flatMap((s) => s.exercises).filter(f).reduce((a, x) => a + x.sets, 0);
  const lavoro = (x) => !['prevenzione', 'mobilita'].includes(ruolo(x));
  const quota = serie(r.sessions, lavoro) / serie(version.sessions, lavoro);
  assert.ok(quota >= 0.4 && quota <= 0.67, `serie rimaste: ${quota}`);
  assert.equal(serie(r.sessions, (x) => ruolo(x) === 'prevenzione'), serie(version.sessions, (x) => ruolo(x) === 'prevenzione'));
});

test('rientro dopo tre settimane senza palestra: circa metà delle serie, poi tre quarti, poi la scheda', () => {
  const version = bozze['principiante massa'];
  const date = version.sessions.map((s) => g(1 + s.weekdays[0])).sort();
  const workouts = [{ id: 'w', date: '2026-10-05', status: 'completata', entries: [{ id: 'e', exerciseId: 'back_squat', sets: [{ id: 's', done: true, reps: 5, load: 50 }] }] }];
  const r = pianificaSettimana({ version, exMap: M, date, workouts });
  const tot = (ss) => ss.flatMap((s) => s.exercises).reduce((a, x) => a + x.sets, 0);
  const quota = (x) => tot(x.sessions) / tot(version.sessions);
  assert.ok(quota(r) >= 0.45 && quota(r) <= 0.62, `prima settimana: ${quota(r)}`);
  assert.ok(r.cambi.some((x) => /Circa metà delle serie/.test(x)));
  // ripreso: la settimana dopo è la seconda, quella dopo ancora è normale
  const ripreso = [...workouts, { ...workouts[0], id: 'w2', date: date[0] }]; const tra = (n) => date.map((d) => addDays(d, n));
  const due = pianificaSettimana({ version, exMap: M, date: tra(7), workouts: ripreso });
  assert.ok(quota(due) >= 0.68 && quota(due) <= 0.85, `seconda settimana: ${quota(due)}`); assert.ok(due.cambi.some((x) => /Seconda settimana/.test(x)));
  assert.equal(quota(pianificaSettimana({ version, exMap: M, date: tra(14), workouts: ripreso })), 1);
});

// ---------------------------------------------------------------- calendario e archivio
const PE = (id, exerciseId, extra = {}) => ({ id, exerciseId, sets: 3, repsMin: 5, repsMax: 8, rpe: 8, restSec: 120, ...extra });
async function prepara() {
  const backend = memoryBackend();
  const repo = createRepo(backend, { now: () => '2026-11-01T08:00:00.000Z' });
  const { program, version } = await repo.createProgram({ name: 'Prova', sessions: [
    { id: 'A', name: 'Seduta A', order: 0, weekdays: [1], exercises: [PE('a1', 'back_squat'), PE('a2', 'barbell_bench_press')] },
    { id: 'B', name: 'Seduta B', order: 1, weekdays: [3], exercises: [PE('b1', 'rdl'), PE('b2', 'pull_up')] },
    { id: 'C', name: 'Seduta C', order: 2, weekdays: [5], exercises: [PE('c1', 'front_squat'), PE('c2', 'barbell_row')] }] });
  await repo.setCurrentProgram(program.id);
  await backend.put('programs', { ...(await backend.get('programs', program.id)), planPeriods: [{ start: '2026-10-01', end: null }] });
  await backend.put('programVersions', { ...(await backend.get('programVersions', version.id)), createdAt: '2026-10-01T08:00:00.000Z' });
  return { backend, repo, program, version };
}

test('la settimana modificata è un foglio sopra la scheda: calendario, seduta e annullamento', async () => {
  const { backend, repo, program, version } = await prepara();
  const fotografia = async () => JSON.stringify([await backend.getAll('programs'), await backend.getAll('programVersions')]);
  const prima = await fotografia();
  const r = pianificaSettimana({ version, exMap: M, date: [g(3), g(5)] });
  const rec = await repo.salvaSettimana({ programId: program.id, versionId: version.id, weekStart: LUN, dal: LUN, sessions: r.sessions, cambi: r.cambi, scelte: { minuti: null, leggera: false } });
  assert.equal(await fotografia(), prima, 'scheda e versioni identiche byte per byte');

  const programs = await repo.listProgramsFull();
  const occ = occurrences(programs, LUN, g(15));
  assert.deepEqual(occ.filter((o) => o.date <= g(8)).map((o) => o.date), [g(3), g(5)], 'questa settimana i giorni nuovi');
  assert.deepEqual(occ.filter((o) => o.date > g(8)).map((o) => o.date), [g(9), g(11), g(13)], 'la prossima torna la scheda');
  assert.deepEqual(sedutaPrevista(programs, occ[0]).exercises, r.sessions.find((s) => s.id === occ[0].sessionId).exercises);

  const w = await startFromProgram(repo, program.id, version.id, occ[0].sessionId, { date: g(3), plannedDate: g(3), settimana: occ[0].settimana });
  assert.deepEqual(w.entries.map((e) => e.exerciseId), occ[0].seduta.exercises.map((x) => x.exerciseId), 'la seduta copia la prescrizione della settimana');
  assert.equal(w.adattamento, 'settimana');

  await repo.annullaSettimana(rec.id);
  assert.deepEqual(occurrences(await repo.listProgramsFull(), LUN, g(8)).map((o) => o.date), [g(2), g(4), g(6)], 'si torna alla scheda');
  assert.equal(await fotografia(), prima);
});

test('la settimana modificata resta nel backup e un archivio senza non cambia', async () => {
  const { repo, program, version } = await prepara();
  const r = pianificaSettimana({ version, exMap: M, date: [g(3)] });
  await repo.salvaSettimana({ programId: program.id, versionId: version.id, weekStart: LUN, dal: LUN, sessions: r.sessions, cambi: r.cambi });
  const b = await repo.exportBackup();
  const altro = createRepo(memoryBackend());
  await altro.importBackup(b);
  assert.deepEqual(occurrences(await altro.listProgramsFull(), LUN, g(8)).map((o) => o.date), [g(3)]);
});

test('prima di «dal» resta la scheda; spostamenti e salti fatti prima della modifica non rientrano', async () => {
  const { repo, program, version } = await prepara();
  // B era stata spostata da mercoledì a sabato, poi la settimana viene rifatta: B torna mercoledì una volta sola
  await repo.moveOccurrence({ programId: program.id, versionId: version.id, sessionId: 'B', sessionName: 'Seduta B', date: g(4), planned: g(4) }, g(7));
  const r = pianificaSettimana({ version, exMap: M, date: [g(4), g(6)], escluse: ['A'] });
  assert.deepEqual(r.sessions.map((s) => s.id).sort(), ['B', 'C']);
  await repo.salvaSettimana({ programId: program.id, versionId: version.id, weekStart: LUN, dal: g(3), sessions: r.sessions, cambi: r.cambi, now: '2026-11-03T08:00:00.000Z' });
  const plan = planInRange(await repo.listProgramsFull(), await repo.listWorkouts(), LUN, g(8), g(3));
  assert.deepEqual(plan.items.filter((o) => o.status !== 'spostata').map((o) => [o.sessionId, o.date, o.status]), [['A', g(2), 'non_registrata'], ['B', g(4), 'programmata'], ['C', g(6), 'programmata']]);
});

test('una seduta persa e spostata dentro la settimana modificata non compare due volte', () => {
  const version = { id: 'v', number: 1, createdAt: '2026-01-01', sessions: [{ id: 'A', name: 'A', weekdays: [1], exercises: [] }, { id: 'B', name: 'B', weekdays: [5], exercises: [] }] };
  const p = { id: 'p', name: 'P', planPeriods: [{ start: '2026-01-01' }], versions: [version], settimane: [{ id: 'x', versionId: 'v', weekStart: LUN, dal: g(3), createdAt: '2026-11-03T08:00:00Z', sostituite: [`p|A|${LUN}`], sessions: [{ id: 'A', name: 'A', weekdays: [4], exercises: [] }] }] };
  const mossa = { id: 'm', status: 'spostata', date: LUN, plannedDate: LUN, movedTo: g(5), updatedAt: '2026-11-02T20:00:00Z', source: { programId: 'p', sessionId: 'A' } };
  const { items } = resolvePlan(occurrences([p], LUN, g(8)), [mossa], g(3));
  assert.deepEqual(items.map((o) => [o.sessionId, o.date, o.status]), [['A', g(5), 'programmata']]);
});

test('un esercizio portato in un\'altra seduta conserva la propria storia', () => {
  const w = { id: 'w', date: g(3), source: { programId: 'p', sessionId: 'A' }, entries: [{ id: '1', exerciseId: 'back_squat', plan: {} }, { id: '2', exerciseId: 'rdl', plan: { daSeduta: 'B' } }] };
  const storia = (sessionId) => storicoPerSeduta([w], { programId: 'p', sessionId, separa: true }).flatMap((x) => x.entries.map((e) => e.exerciseId));
  assert.deepEqual(storia('A'), ['back_squat']);
  assert.deepEqual(storia('B'), ['rdl']);
});
