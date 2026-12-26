// Le prossime settimane viste insieme (0.65): gare, seduta saltata, seduta da spostare. Si propone, mai lavoro in più, mai la scheda modificata.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orizzonte, conseguenzeSalto, giorniPerSpostare, percheSettimana, MOTIVI_SALTO } from '../public/js/core/orizzonte.js';
import { buildSuggestions } from '../public/js/core/suggerimenti.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { CATALOGO_MAP as M } from '../public/js/core/catalog.js';
import { planInRange } from '../public/js/core/pianificazione.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { p } from '../public/js/core/parametri.js';

const LUN = '2026-11-02'; const DOM = '2026-11-08';
const g = (n) => `2026-11-${String(n).padStart(2, '0')}`;
const GIORNI = { 2: [1, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5] };
const ULTIMATE = { sport: 'Ultimate', obiettivoPrimario: 'Prestazione nello sport', giorniSettimana: 2, minutiSeduta: 60, esperienzaPalestra: '1–3 anni', giorniDisponibili: [1, 5], giorniCampo: [2] };
function scheda(profilo) {
  const sessions = generaBozza({ profilo, esercizi: [...M.values()], misure: { oggi: LUN } }).draft.sessions
    .map((s, i) => ({ ...s, id: `s${i}`, weekdays: s.weekdays?.length ? s.weekdays : [GIORNI[profilo.giorniSettimana][i]] }));
  return { id: 'p1', name: 'Prova', isCurrent: true, activeVersionId: 'v1', planPeriods: [{ start: '2026-10-01' }], versions: [{ id: 'v1', programId: 'p1', number: 1, createdAt: '2026-01-01', sessions }], settimane: [] };
}
const gara = (x) => ({ id: `e-${x.date}`, type: 'torneo', title: 'Torneo di prova', status: 'programmato', priority: 'A', deletedAt: null, endDate: '', ...x });
const base = (profilo, extra = {}) => { const program = scheda(profilo); return { program, programs: [program], profilo, exMap: M, oggi: LUN, ...extra }; };
const occDi = (b, d) => planInRange(b.programs, b.workouts || [], LUN, DOM, LUN).items.find((o) => o.date === d);
const saltata = (o) => ({ id: `w-${o.date}`, date: o.date, plannedDate: o.date, status: 'saltata', entries: [], source: { programId: o.programId, versionId: o.versionId, sessionId: o.sessionId }, createdAt: `${LUN}T10:00:00Z`, updatedAt: `${LUN}T10:00:00Z` });

test('settimane normali: tre settimane, nessuna proposta', () => {
  const xs = orizzonte(base(ULTIMATE));
  assert.equal(xs.length, p('orizzonte.settimane'));
  assert.ok(xs.every((s) => s.tipo === 'normale' && !s.piano && !s.conflitto));
});

test('torneo sabato: meno serie, giorno prima libero, gambe lontane dalla gara; la scheda non cambia', () => {
  const b = base(ULTIMATE, { events: [gara({ date: g(7), endDate: g(8) })] });
  const copia = structuredClone(b.program);
  const [questa, dopo] = orizzonte(b);
  assert.equal(questa.tipo, 'gara'); assert.ok(questa.piano);
  assert.ok(questa.piano.passi.some((x) => x.riposo && x.data === g(6)));
  assert.ok(questa.piano.date.every((d) => d < g(6)));
  const serie = (s) => s.reduce((n, x) => n + x.exercises.reduce((m, y) => m + y.sets, 0), 0);
  assert.ok(serie(questa.piano.foglio.sessions) < serie(b.program.versions[0].sessions));
  assert.equal(dopo.tipo, 'rientro');
  assert.deepEqual(b.program, copia);
  assert.ok(percheSettimana(questa).testo && percheSettimana(questa).affidabilita);
});

test('gara secondaria: non cambia niente; torneo lontano: solo un\'indicazione', () => {
  assert.ok(orizzonte(base(ULTIMATE, { events: [gara({ date: g(7), priority: 'C' })] })).every((s) => !s.piano));
  const [questa] = orizzonte(base(ULTIMATE, { events: [gara({ date: g(14) })] }));
  assert.equal(questa.tipo, 'avvicinamento'); assert.equal(questa.piano, null);
});

test('partita sabato: si sposta al massimo una seduta, mai verso un problema uguale', () => {
  for (const giorniCampo of [[2], [2, 4]]) {
    const b = base({ ...ULTIMATE, giorniCampo }, { events: [gara({ type: 'partita', title: 'Partita', priority: 'B', date: g(7) })] });
    const [s] = orizzonte(b);
    assert.equal(s.tipo, 'partita');
    if (!s.piano) continue;
    assert.equal(s.piano.tipo, 'sposta');
    assert.ok(s.piano.date <= g(5) || s.piano.date === g(8));
    assert.ok(!giorniCampo.includes(new Date(`${s.piano.date}T12:00:00Z`).getUTCDay()));
  }
});

test('una settimana già sistemata non si ripropone', () => {
  const b = base(ULTIMATE, { events: [gara({ date: g(7) })] });
  const { foglio } = orizzonte(b)[0].piano;
  b.program.settimane = [{ ...foglio, id: 'settimana-p1', createdAt: `${LUN}T09:00:00Z` }];
  const [s] = orizzonte(b);
  assert.equal(s.modificata, true); assert.equal(s.piano, null); assert.match(s.testo, /Già sistemata/);
});

test('seduta saltata: scambi e mai lavoro in più, né minuti oltre il tempo, su molte schede', () => {
  let conScambi = 0;
  for (const k of [2, 3, 4]) for (const obiettivoPrimario of ['Forza', 'Massa muscolare', 'Prestazione nello sport']) for (const minutiSeduta of [45, 60, 75]) for (const sport of ['Ultimate', 'Nessuno sport']) {
    const profilo = { sport, obiettivoPrimario, giorniSettimana: k, minutiSeduta, esperienzaPalestra: '1–3 anni', giorniDisponibili: GIORNI[k], giorniCampo: [] };
    const b = base(profilo); const occ = occDi(b, LUN); b.workouts = [saltata(occ)];
    const r = conseguenzeSalto({ ...b, occ, motivo: 'Impegni' });
    assert.ok(r.testo); assert.ok(r.scambi.length <= p('orizzonte.scambiMax'));
    if (!r.scambi.length) { assert.equal(r.foglio, null); continue; }
    conScambi += 1;
    for (const s of r.foglio.sessions) {
      const prima = b.program.versions[0].sessions.find((x) => x.id === s.id);
      const serie = (x) => x.exercises.reduce((n, y) => n + y.sets, 0);
      assert.ok(serie(s) <= serie(prima), 'le serie non aumentano');
      assert.ok(durataSeduta(s, M).secondi <= Math.max(durataSeduta(prima, M).secondi, minutiSeduta * 60), 'il tempo basta');
      const via = prima.exercises.filter((x) => !s.exercises.some((y) => y.id === x.id));
      assert.ok(via.every((x) => (x.ruolo || M.get(x.exerciseId).ruolo) === 'complementare'), 'escono solo complementari');
    }
  }
  assert.ok(conScambi > 0);
});

test('stanchezza, dolore o partita: nessun lavoro da recuperare', () => {
  const b = base({ ...ULTIMATE, minutiSeduta: 45, giorniCampo: [] }); const occ = occDi(b, LUN); b.workouts = [saltata(occ)];
  for (const motivo of ['Stanchezza', 'Dolore o disagio', 'Partita o torneo']) {
    assert.ok(MOTIVI_SALTO.includes(motivo));
    const r = conseguenzeSalto({ ...b, occ, motivo });
    assert.equal(r.scambi.length, 0); assert.equal(r.foglio, null);
  }
});

test('lo scambio si applica e si annulla; togliendo «saltata» torna la settimana di prima', async () => {
  const profilo = { sport: 'Nessuno sport', obiettivoPrimario: 'Massa muscolare', giorniSettimana: 2, minutiSeduta: 75, esperienzaPalestra: '1–3 anni', giorniDisponibili: [1, 4], giorniCampo: [] };
  const repo = createRepo(memoryBackend()); await repo.init?.();
  let provati = 0;
  for (const obiettivoPrimario of ['Forza', 'Massa muscolare', 'Prestazione nello sport']) for (const minutiSeduta of [45, 60, 75]) {
    const b = base({ ...profilo, obiettivoPrimario, minutiSeduta }); const occ = occDi(b, LUN);
    b.program.id = `p-${obiettivoPrimario}-${minutiSeduta}`; b.program.versions[0].programId = b.program.id;
    const o = { ...occ, programId: b.program.id };
    const rec = await repo.skipOccurrence(o, 'Impegni');
    const r = conseguenzeSalto({ ...b, workouts: [rec], occ: { ...o, key: `${o.programId}|${o.sessionId}|${o.date}` }, motivo: 'Impegni' });
    if (!r.foglio) continue;
    provati += 1;
    const { rec: foglio } = await repo.applicaFoglio(r.foglio);
    const conFoglio = { ...b.program, settimane: await repo.listSettimane() };
    const items = planInRange([conFoglio], [rec], LUN, DOM, LUN).items;
    assert.equal(items.filter((x) => x.sessionId === o.sessionId && x.status === 'programmata').length, 0, 'la seduta saltata resta saltata');
    await repo.cancelWorkout(rec.id);
    assert.equal((await repo.getSettimana(foglio.id)).annullata, true);
  }
  assert.ok(provati > 0);
});

test('annullare un foglio riporta alla settimana già modificata, non alla scheda', async () => {
  const repo = createRepo(memoryBackend());
  const f = { programId: 'p1', versionId: 'v1', weekStart: LUN, dal: LUN, sessions: [{ id: 's0', name: 'A', exercises: [], weekdays: [1] }], cambi: ['prima'] };
  await repo.applicaFoglio(f);
  const { annulla } = await repo.applicaFoglio({ ...f, cambi: ['dopo'] });
  await annulla();
  assert.deepEqual((await repo.listSettimane()).map((x) => x.cambi), [['prima']]);
});

test('spostare: i giorni di gara e quelli occupati stanno in fondo, con il motivo', () => {
  const b = base({ ...ULTIMATE, giorniCampo: [] }, { events: [gara({ date: g(7) })] });
  const xs = giorniPerSpostare({ ...b, occ: occDi(b, LUN) });
  assert.equal(xs.length, p('orizzonte.giorniSposta') - 1, 'tutti i giorni restano possibili, tranne quello di adesso');
  const torneo = xs.find((x) => x.date === g(7)); const altra = xs.find((x) => x.date === g(6));
  assert.ok(torneo.vicina && /Torneo di prova/.test(torneo.nota)); assert.ok(altra.occupato);
  assert.ok(!xs[0].vicina && !xs[0].occupato);
});

test('Oggi: la proposta pronta prende il posto del consiglio generico, una per gara', () => {
  const b = base(ULTIMATE, { events: [gara({ date: g(7) })] });
  const plan = planInRange(b.programs, [], LUN, DOM, LUN).items;
  const s = buildSuggestions({ today: LUN, plan, events: b.events, workouts: [], settimane: orizzonte(b) });
  assert.equal(s.filter((x) => x.id.startsWith('piano:')).length, 1);
  assert.ok(!s.some((x) => x.id.startsWith('gara:')));
  const lontano = base(ULTIMATE, { events: [gara({ date: g(14) })] });
  assert.ok(!buildSuggestions({ today: LUN, plan, events: lontano.events, workouts: [], settimane: orizzonte(lontano) }).some((x) => x.id.startsWith('piano:')), 'a più di una settimana si vede solo nel Calendario');
});

test('diverse sedute saltate: il motivo scritto decide la proposta', () => {
  const plan = (reason) => [2, 4, 6].map((n) => ({ key: `k${n}`, date: g(n), status: 'saltata', reason, sessionName: 'A' }));
  const di = (reason) => buildSuggestions({ today: g(9), plan: plan(reason), events: [], workouts: [] }).find((x) => x.id.startsWith('saltate:'));
  assert.equal(di('Impegni — lavoro').actions[0].kind, 'settimana');
  assert.equal(di('Stanchezza').actions[0].leggera, true);
  assert.equal(di('Dolore o disagio').actions.length, 0); assert.match(di('Dolore o disagio').text, /professionista/);
  assert.equal(di('').actions.length, 0);
});
