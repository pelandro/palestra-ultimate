// Fase del calendario: avvicinamento, settimana di gara, torneo, dopo il torneo, senza calendario; carico reale per giornata.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faseDelGiorno, conflittiCalendario, indicazioneRuolo, FASI } from '../public/js/core/fase.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';

const ev = (extra) => ({ id: `ev-${extra.date}-${extra.type}`, type: 'torneo', title: 'Torneo', status: 'programmato', priority: 'A', deletedAt: null, endDate: '', ...extra });
const oggi = '2026-11-10';

test('senza eventi in calendario la fase non si deduce e lo si dice', () => {
  const f = faseDelGiorno({ today: oggi, events: [] });
  assert.equal(f.fase, 'senza-calendario');
  assert.equal(f.datiInsufficienti, true);
  assert.match(f.indicazione, /calendario/);
});

test('lontano da una gara: si può progredire', () => {
  const f = faseDelGiorno({ today: oggi, events: [ev({ date: '2026-12-20' })] });
  assert.equal(f.fase, 'lontano');
  assert.equal(f.consentiAumenti, true);
});

test('avvicinamento: gara tra 5 e 14 giorni → niente aumenti, niente volume nuovo', () => {
  const f = faseDelGiorno({ today: oggi, events: [ev({ date: '2026-11-18' })] });
  assert.equal(f.fase, 'avvicinamento');
  assert.equal(f.giorni, 8);
  assert.equal(f.consentiAumenti, false);
  assert.match(f.indicazione, /volume/);
});

test('settimana di gara: gara entro 4 giorni', () => {
  const f = faseDelGiorno({ today: oggi, events: [ev({ date: '2026-11-13', type: 'partita' })] });
  assert.equal(f.fase, 'settimana-gara');
  assert.equal(f.consentiAumenti, false);
  assert.equal(indicazioneRuolo('settimana-gara', 'principale') !== null, true);
  assert.equal(indicazioneRuolo('lontano', 'principale'), null);
});

test('durante il torneo: il carico reale di ogni giornata, mai ripartito', () => {
  const t = ev({ date: '2026-11-09', endDate: '2026-11-11', status: 'programmato', dailyActual: { '2026-11-09': { games: 3, durationMin: 150, rpe: 7 } } });
  const f = faseDelGiorno({ today: oggi, events: [t] });
  assert.equal(f.fase, 'torneo');
  assert.equal(f.giornate.length, 3);
  assert.deepEqual(f.giornate.map((g) => g.registrata), [true, false, false]);
  assert.equal(f.giornate[0].load, 1050);
  assert.equal(f.giornate[1].load, null, 'una giornata senza dati non ha un carico inventato');
});

test('dopo il torneo: rientro graduale nei giorni successivi, poi si torna alla normalità', () => {
  const t = ev({ date: '2026-11-06', endDate: '2026-11-08', status: 'svolto' });
  assert.equal(faseDelGiorno({ today: oggi, events: [t] }).fase, 'dopo-torneo');
  assert.equal(faseDelGiorno({ today: '2026-11-15', events: [t] }).fase, 'lontano');
});

test('una gara di priorità C non cambia la fase; una saltata o annullata nemmeno', () => {
  // il calendario c'è, ma nessuna gara rilevante vicina: non è «senza calendario», è lontano dalle gare
  assert.equal(faseDelGiorno({ today: oggi, events: [ev({ date: '2026-11-13', priority: 'C' }), ev({ date: '2026-11-12', status: 'saltato' })] }).fase, 'lontano');
  assert.equal(faseDelGiorno({ today: oggi, events: [ev({ date: '2026-11-13', status: 'annullato' })] }).fase, 'senza-calendario');
});

test('sforzo percepito molto alto nelle ultime sedute: niente aumenti, anche lontano dalle gare', () => {
  const w = (date) => ({ id: date, date, startedAt: `${date}T10:00:00Z`, status: 'completata', entries: [{ exerciseId: 'back_squat', sets: [1, 2, 3].map(() => ({ done: true, deletedAt: null, rpe: 9.5, load: 100, reps: 5 })) }] });
  const f = faseDelGiorno({ today: oggi, events: [ev({ date: '2026-12-20' })], workouts: [w('2026-11-03'), w('2026-11-06')] });
  assert.equal(f.fase, 'lontano');
  assert.equal(f.consentiAumenti, false);
  assert.ok(f.motivi.some((m) => /Sforzo medio/.test(m)));
});

test('il carico sportivo registrato molto più alto del solito si segnala', () => {
  const att = (date, rpe, min) => ({ id: `u-${date}`, type: 'ultimate', date, status: 'svolto', priority: '', deletedAt: null, actual: { rpe, durationMin: min } });
  const events = [att('2026-10-19', 6, 60), att('2026-10-26', 6, 60), att('2026-11-02', 6, 60), att('2026-11-09', 8, 120)];
  const f = faseDelGiorno({ today: oggi, events });
  assert.ok(f.note.some((n) => /sport/.test(n)));
  assert.equal(f.consentiAumenti, false);
});

test('il diario del recupero è solo contesto: nessuna soglia, nessun consiglio', () => {
  const rec = [{ id: 'r', date: '2026-11-09', deletedAt: null, sonno: 1, stanchezza: 1 }];
  const f = faseDelGiorno({ today: oggi, events: [ev({ date: '2026-12-20' })], recovery: rec });
  assert.equal(f.consentiAumenti, true);
  assert.deepEqual(f.recupero, { giorni: 1 });
});

test('seduta pesante per le gambe nello stesso giorno di un allenamento di Ultimate: si segnala', () => {
  const versioni = new Map([['v1', { sessions: [{ id: 's1', name: 'Lower', exercises: [{ id: 'p', exerciseId: 'back_squat', sets: 4 }] }, { id: 's2', name: 'Upper', exercises: [{ id: 'q', exerciseId: 'pull_up', sets: 3 }] }] }]]);
  const occs = [{ key: 'k1', date: '2026-11-12', sessionName: 'Lower', versionId: 'v1', sessionId: 's1' }, { key: 'k2', date: '2026-11-12', sessionName: 'Upper', versionId: 'v1', sessionId: 's2' }];
  const events = [{ id: 'e1', type: 'ultimate', title: 'Allenamento di squadra', date: '2026-11-12', status: 'programmato', deletedAt: null }];
  const c = conflittiCalendario({ occs, events, exMap: CATALOGO_MAP, versioni });
  assert.equal(c.length, 1);
  assert.match(c[0].testo, /Lower/);
  assert.ok(c[0].perche.length > 20);
});

test('ogni fase ha un\'etichetta e un testo', () => {
  for (const k of Object.keys(FASI)) assert.ok(FASI[k].length > 3);
});

test('campionato: una partita non «Principale» ferma gli aumenti solo nei giorni subito prima', () => {
  const partita = (date, priority = '') => ev({ date, type: 'partita', priority });
  const lontana = faseDelGiorno({ today: oggi, events: [partita('2026-11-14')] });
  assert.equal(lontana.fase, 'lontano');
  assert.equal(lontana.consentiAumenti, true);
  const vicina = faseDelGiorno({ today: oggi, events: [partita('2026-11-12')] });
  assert.equal(vicina.fase, 'vigilia-partita');
  assert.equal(vicina.consentiAumenti, false);
  // il giorno dopo una partita di campionato non c'è «rientro»
  assert.equal(faseDelGiorno({ today: oggi, events: [{ ...partita('2026-11-09'), status: 'svolto' }] }).fase, 'lontano');
  // una partita segnata «Principale» conta come un torneo
  assert.equal(faseDelGiorno({ today: oggi, events: [partita('2026-11-18', 'A')] }).fase, 'avvicinamento');
});
