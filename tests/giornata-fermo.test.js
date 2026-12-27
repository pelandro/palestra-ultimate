// «Sono fermo» e la seduta secondo «Come stai»: l'app chiede, non decide; ciò che era previsto nei giorni di pausa non risulta saltato.
import test from 'node:test';
import assert from 'node:assert/strict';
import { erroreFermo, fermoIl, riprendi } from '../public/js/core/fermo.js';
import { occurrences, planInRange, adherence } from '../public/js/core/pianificazione.js';
import { sensazioniPeggiori, propostaGiornata, sedutaMenoUna } from '../public/js/core/giornata.js';
import { buildSuggestions } from '../public/js/core/suggerimenti.js';
import { createRepo } from '../public/js/data/repo.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { addDays } from '../public/js/core/dates.js';

const LUN = '2026-03-02';
const prog = (ferme) => ({ id: 'p', name: 'S', isCurrent: true, planPeriods: [{ start: '2026-02-01' }], activeVersionId: 'v', versions: [{ id: 'v', number: 1, createdAt: '2026-02-01', sessions: [{ id: 'a', name: 'A', weekdays: [1, 3, 5], exercises: [] }] }], ...(ferme ? { ferme } : {}) });

test('fermo: in quei giorni niente è previsto, niente è saltato e la presenza non cala', () => {
  const f = [{ id: 'f', dal: '2026-03-04', al: '2026-03-10', motivo: 'malattia' }];
  assert.deepEqual(occurrences([prog(f)], LUN, '2026-03-15').map((o) => o.date), [LUN, '2026-03-11', '2026-03-13']);
  const w = [{ id: 'w', status: 'completata', date: LUN, plannedDate: LUN, source: { programId: 'p', sessionId: 'a' } }];
  const c = adherence(planInRange([prog(f)], w, LUN, '2026-03-10', '2026-03-10').items, LUN, '2026-03-10', '2026-03-10');
  assert.deepEqual([c.planned, c.pct], [1, 100]);
  assert.equal(occurrences([prog([{ id: 'f', dal: LUN, al: '' }])], LUN, '2026-04-30').length, 0, 'senza fine dura finché non si riprende');
});

test('fermo: date controllate, periodi che non si accavallano, ripresa', () => {
  const f = [{ id: 'f', dal: '2026-03-04', al: '' }];
  assert.match(erroreFermo({ dal: '2026-03-05', al: '2026-03-01' }), /non può precedere/); assert.match(erroreFermo({ dal: '' }), /inizio/);
  assert.match(erroreFermo({ dal: '2026-04-01', al: '' }, f), /già un periodo/); assert.equal(erroreFermo({ dal: '2026-03-01', al: '2026-03-03', motivo: 'viaggio' }, f), null);
  assert.deepEqual(riprendi(f, 'f', '2026-03-09'), [{ id: 'f', dal: '2026-03-04', al: '2026-03-08' }]); assert.deepEqual(riprendi(f, 'f', '2026-03-04'), []);
  assert.equal(fermoIl(riprendi(f, 'f', '2026-03-09'), '2026-03-09'), null);
});

test('fermo: durante la pausa non si invita a riprendere', () => {
  const args = { today: '2026-03-30', plan: [{ key: 'k', date: '2026-04-06', status: 'programmata', sessionName: 'A' }], events: [], workouts: [{ id: 'w', status: 'completata', date: '2026-03-01', entries: [] }] };
  const ha = (x) => buildSuggestions(x).some((s) => s.id.startsWith('pausa:'));
  assert.equal(ha(args), true); assert.equal(ha({ ...args, fermo: { dal: '2026-03-02' } }), false);
});

test('fermo: le schede lo portano con sé, nel backup resta e i dati di prima si leggono', async () => {
  const repo = createRepo(memoryBackend()); await repo.createProgram({ name: 'S', sessions: [{ name: 'A', exercises: [] }] });
  assert.equal('ferme' in (await repo.listProgramsFull())[0], false);
  await repo.saveSettings({ ferme: [{ id: 'f', dal: LUN, al: '', motivo: 'altro' }] }); assert.equal((await repo.listProgramsFull())[0].ferme.length, 1);
  assert.match(JSON.stringify(await repo.exportBackup()), /"ferme"/);
});

const OGGI = '2026-03-20'; const rec = (date, sonno, stanchezza, indolenzimento, recupero) => ({ id: date, date, sonno, stanchezza, indolenzimento, recupero });
const storia = (...v) => Array.from({ length: 6 }, (_, i) => rec(addDays(OGGI, -(i + 1)), ...v));
test('come stai: servono più sensazioni peggiori del proprio solito, non una e non un numero assoluto', () => {
  const basta = (r, prima = storia(4, 2, 2, 4)) => sensazioniPeggiori([...prima, r], OGGI).basta;
  assert.equal(basta(rec(OGGI, 2, 4, 2, 4)), true); assert.equal(basta(rec(OGGI, 4, 5, 2, 4)), false, 'una sola è normale');
  assert.equal(basta(rec(OGGI, 3, 3, 3, 3)), false, 'un po\' sotto il solito non basta'); assert.equal(basta(rec(OGGI, 2, 4, 4, 2), storia(2, 4, 4, 2)), false, 'chi sta sempre così non è peggio del solito');
  assert.equal(basta(rec(OGGI, 2, 4, 2, 4), []), false); assert.equal(basta(rec(OGGI, 2, 4, 4, 4), []), true, 'senza storia ne servono tre');
  assert.equal(sensazioniPeggiori(storia(1, 5, 5, 1), OGGI).basta, false, 'senza la risposta di oggi non si chiede');
});

test('come stai: una serie in meno solo ai secondari, mai sotto una serie; principali e prevenzione uguali', () => {
  const pe = (id, exerciseId, sets, ruolo) => ({ id, exerciseId, sets, repsMin: 8, repsMax: 10, ...(ruolo ? { ruolo } : {}) });
  const seduta = { id: 'a', exercises: [pe('1', 'back_squat', 4, 'principale'), pe('2', 'leg_curl', 3, 'complementare'), pe('3', 'panca_piana', 1, 'complementare'), pe('4', 'copenhagen_plank', 2, 'prevenzione')].filter((x) => CATALOGO_MAP.has(x.exerciseId)) };
  const g = propostaGiornata({ recovery: [...storia(4, 2, 2, 4), rec(OGGI, 2, 4, 2, 4)], oggi: OGGI, seduta, exMap: CATALOGO_MAP });
  assert.deepEqual(g.session.exercises.map((x) => x.sets), seduta.exercises.map((x) => (x.exerciseId === 'leg_curl' ? 2 : x.sets)));
  assert.match(g.testo, /\?/, 'è una domanda'); assert.ok(!/punteggio|prontezza|rischio/i.test(g.testo + g.perche)); assert.match(g.perche, /il sonno e la stanchezza/);
  const soli = { id: 'a', exercises: [seduta.exercises[0]] }; assert.equal(propostaGiornata({ recovery: [...storia(4, 2, 2, 4), rec(OGGI, 2, 4, 2, 4)], oggi: OGGI, seduta: soli, exMap: CATALOGO_MAP }), null);
  assert.equal(sedutaMenoUna(soli, CATALOGO_MAP).exercises[0], soli.exercises[0]);
});
