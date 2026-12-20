// Revisione di prodotto 0.40.0: metodo (stima del massimale, stallo), dischi, rampa di riscaldamento, blocchi, serie a tempo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseHistory, personalRecords } from '../public/js/core/calc.js';
import { riferimentoCarico } from '../public/js/core/carichi.js';
import { seriesMetric } from '../public/js/core/tendenze.js';
import { stimaSensata, eBalistico, andamentoSignificativo } from '../public/js/core/stimabile.js';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { buildSuggestions } from '../public/js/core/suggerimenti.js';

const serie = (load, reps, extra = {}) => ({ id: `s${Math.random()}`, load, reps, done: true, deletedAt: null, warmup: false, ...extra });
const seduta = (date, sets, exerciseId) => ({ id: `w-${date}-${exerciseId}`, date, startedAt: `${date}T10:00:00Z`, status: 'completata', entries: [{ exerciseId, skipped: false, sets }] });
const ex = (id) => CATALOGO_MAP.get(id);

test('stima del massimale: non per i lavori balistici (swing, girate, salti), sì per la forza', () => {
  assert.equal(eBalistico(ex('kb_swing')), true);
  assert.equal(eBalistico(ex('hang_power_clean')), true);
  assert.equal(stimaSensata(ex('back_squat')), true);
  assert.equal(stimaSensata(ex('kb_swing')), false);
  assert.equal(stimaSensata(undefined), true, 'esercizio sconosciuto: comportamento di sempre');
});

test('con stima:false lo storico non porta e1RM e la serie storica segue il carico', () => {
  const w = [seduta('2026-11-02', [serie(24, 8)], 'kb_swing'), seduta('2026-11-09', [serie(28, 8)], 'kb_swing'), seduta('2026-11-16', [serie(32, 8)], 'kb_swing'), seduta('2026-11-23', [serie(32, 8)], 'kb_swing')];
  const con = exerciseHistory(w, 'kb_swing');
  assert.ok(con.every((x) => x.e1rm), 'senza la regola c\'è una stima');
  const senza = exerciseHistory(w, 'kb_swing', { stima: false });
  assert.ok(senza.every((x) => x.e1rm == null));
  assert.equal(seriesMetric(senza, 'kg_reps').key, 'carico');
  assert.equal(personalRecords(w, 'kb_swing', { stima: false }).bestE1rm, null);
  assert.ok(personalRecords(w, 'kb_swing', { stima: false }).maxLoad, 'il carico massimo resta');
});

test('riferimento di carico senza stima: restano prova e ultimo carico usato', () => {
  const w = [seduta('2026-11-02', [serie(24, 8)], 'kb_swing'), seduta('2026-11-09', [serie(28, 8)], 'kb_swing'), seduta('2026-11-16', [serie(32, 8)], 'kb_swing')];
  const r = riferimentoCarico({ workouts: w, exerciseId: 'kb_swing', today: '2026-11-20', stima: false });
  assert.equal(r.stima, null);
  assert.equal(r.e1rm, null);
  assert.equal(r.ultimo.load, 32);
});

test('suggerimento «andamento stabile»: solo forza principale o complementare, mai core, prevenzione o potenza', () => {
  assert.equal(andamentoSignificativo(ex('back_squat')), true);
  assert.equal(andamentoSignificativo(ex('dead_bug')), false);
  assert.equal(andamentoSignificativo(ex('nordic_curl')), false);
  assert.equal(andamentoSignificativo(ex('kb_swing')), false);
  const exercises = CATALOGO;
  const dates = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09'];
  const sedute = [...dates.map((d) => seduta(d, [serie(0, 8)], 'dead_bug')), ...dates.map((d) => seduta(d, [serie(60, 5)], 'back_squat'))];
  const s = buildSuggestions({ today: '2026-11-12', plan: [], events: [], workouts: sedute, exercises, profileEmpty: false, scheduleSet: true, dismissed: [], giorniCampo: [] });
  const stabili = s.filter((x) => x.id.startsWith('stabile:'));
  assert.ok(stabili.some((x) => x.id.includes('back_squat')), 'la forza ferma si segnala');
  assert.ok(!stabili.some((x) => x.id.includes('dead_bug')), 'il core fermo non si segnala');
});

test('dischi: carico totale → dischi per lato, con il resto dichiarato', async () => {
  const { dischiPerLato, testoDischi, usaDischi } = await import('../public/js/core/dischi.js');
  const r = dischiPerLato(100);
  assert.deepEqual(r.perLato, [25, 15]);
  assert.equal(r.esatto, true);
  assert.equal(dischiPerLato(20).soloBarra, true);
  const x = dischiPerLato(21);
  assert.equal(x.esatto, false);
  assert.ok(testoDischi(r).includes('25'));
  assert.equal(usaDischi({ equipment: ['bilanciere', 'rack'] }), true);
  assert.equal(usaDischi({ equipment: ['manubri'] }), false);
});

test('rampa di riscaldamento: carichi crescenti, mai uguali al lavoro, nulla sotto la soglia', async () => {
  const { rampaRiscaldamento } = await import('../public/js/core/rampa.js');
  const r = rampaRiscaldamento({ caricoLavoro: 100 });
  assert.deepEqual(r.map((x) => x.load), [40, 60, 80]);
  assert.ok(r.every((x) => x.load < 100));
  assert.deepEqual(rampaRiscaldamento({ caricoLavoro: 25 }), []);
  assert.deepEqual(rampaRiscaldamento({ caricoLavoro: 0 }), []);
});

test('blocco: settimana n di N, scarico solo nell\'ultima settimana, fine blocco', async () => {
  const { statoBlocco, bloccoValido } = await import('../public/js/core/blocco.js');
  const prog = { blocco: { settimane: 6, scarico: true, inizio: '2026-10-05' }, planPeriods: [] };
  assert.equal(statoBlocco({ program: prog, today: '2026-10-05' }).settimana, 1);
  assert.equal(statoBlocco({ program: prog, today: '2026-10-19' }).testo, 'Settimana 3 di 6');
  const ult = statoBlocco({ program: prog, today: '2026-11-10' });
  assert.equal(ult.settimana, 6); assert.equal(ult.scarico, true); assert.equal(ult.finito, false);
  const fine = statoBlocco({ program: prog, today: '2026-11-16' });
  assert.equal(fine.finito, true); assert.equal(fine.scarico, false);
  assert.equal(statoBlocco({ program: { planPeriods: [] }, today: '2026-10-05' }), null);
  assert.equal(statoBlocco({ program: prog, today: '2026-10-01' }), null);
  assert.equal(bloccoValido({ settimane: 1 }), false);
  assert.equal(bloccoValido({ settimane: 99 }), false);
  // senza una data scelta, parte dall'inizio del periodo in cui la scheda è attuale
  assert.equal(statoBlocco({ program: { blocco: { settimane: 4 }, planPeriods: [{ start: '2026-10-05', end: null }] }, today: '2026-10-13' }).settimana, 2);
});

test('fine seduta: confronto descrittivo con l\'ultima volta, stessa misura, riscaldamento escluso', async () => {
  const { confrontoEsercizio } = await import('../public/js/core/fineSeduta.js');
  const serie = (load, reps, extra = {}) => ({ id: Math.random().toString(36), load, reps, done: true, ...extra });
  const prima = { id: 'a', date: '2026-10-01', status: 'completata', entries: [{ exerciseId: 'back_squat', sets: [serie(80, 5)] }] };
  const oggi = { exerciseId: 'back_squat', exerciseName: 'Squat', workoutId: 'b', sets: [serie(40, 8, { warmup: true }), serie(82.5, 5)] };
  const c = confrontoEsercizio(oggi, [prima]);
  assert.equal(c.verso, 1);
  assert.match(c.testo, /82,5 kg \(\+2,5 kg\)/);
  assert.equal(confrontoEsercizio(oggi, []), null);
});

test('repo.impostaBlocco: salva il blocco sulla scheda, lo toglie, rifiuta durate fuori limite e non perde i dati', async () => {
  const { memoryBackend } = await import('../public/js/data/backends.js');
  const { createRepo } = await import('../public/js/data/repo.js');
  const r = createRepo(memoryBackend());
  const { program } = await r.createProgram({ name: 'P', sessions: [{ id: 's1', name: 'A', order: 0, weekdays: [1], exercises: [{ id: 'pe1', exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 5 }] }] });
  await r.impostaBlocco(program.id, { settimane: 6, scarico: true, inizio: '2026-10-05' });
  let p = await r.getProgram(program.id);
  assert.deepEqual(p.blocco, { settimane: 6, scarico: true, inizio: '2026-10-05' });
  assert.equal(p.active.sessions.length, 1);
  await assert.rejects(() => r.impostaBlocco(program.id, { settimane: 40 }));
  await r.impostaBlocco(program.id, null);
  p = await r.getProgram(program.id);
  assert.equal(p.blocco, undefined);
});

test('richiesta a Claude: stesso contenuto, molto meno testo (serie uguali raggruppate, elenchi una riga per voce)', async () => {
  const { jsonCompatto, raggruppaSerie } = await import('../public/js/core/proposteAI.js');
  const x = { a: 1, lista: [{ id: 'a', n: [1, 2] }, { id: 'b' }], oggetto: { d: [1], e: { f: 'g' } }, vuoto: [] };
  assert.deepEqual(JSON.parse(jsonCompatto(x)), x);
  assert.ok(jsonCompatto(x).length < JSON.stringify(x, null, 2).length);
  assert.deepEqual(raggruppaSerie([{ kg: 80, reps: 5 }, { kg: 80, reps: 5 }, { kg: 80, reps: 5 }, { kg: 85, reps: 3 }]), [{ kg: 80, reps: 5, n: 3 }, { kg: 85, reps: 3 }]);
  // le serie con lato restano separate: Dx e Sx sono un dato
  assert.equal(raggruppaSerie([{ reps: 5, side: 'dx' }, { reps: 5, side: 'dx' }]).length, 2);
});
