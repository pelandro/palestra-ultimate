// Carico complessivo: palestra + Ultimate + partite + tornei, registrato / stimato / mancante, confronto con il «solito» dell'atleta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sommaCarico, caricoMobile, confrontoSettimane, settimaneConfrontate, gareDellaSettimana, weeklyLoad, workoutLoad } from '../public/js/core/carico.js';
import { faseDelGiorno } from '../public/js/core/fase.js';
import { eventLoad } from '../public/js/core/eventi.js';

const palestra = (date, rpe, min, status = 'completata') => ({ id: `w-${date}-${status}`, date, status, sessionRpe: rpe, durationMin: min, entries: [] });
const att = (date, rpe, min, extra = {}) => ({ id: `u-${date}`, type: 'ultimate', date, status: 'svolto', deletedAt: null, actual: rpe || min ? { rpe, durationMin: min } : undefined, ...extra });
const torneo = (date, endDate, extra = {}) => ({ id: `t-${date}`, type: 'torneo', title: 'Torneo di prova', date, endDate, status: 'svolto', deletedAt: null, ...extra });

test('il carico di una seduta è sforzo × durata, solo con entrambi; non si inventa', () => {
  assert.equal(workoutLoad(palestra('2026-11-02', 7, 60)), 420);
  assert.equal(workoutLoad({ ...palestra('2026-11-02', null, 60) }), null);
  assert.equal(workoutLoad({ ...palestra('2026-11-02', 7, null) }), null);
});

test('somma per fonte: palestra e campo restano distinti, e le sedute non svolte non contano', () => {
  const w = [palestra('2026-11-02', 7, 60), palestra('2026-11-03', 8, 50, 'saltata'), palestra('2026-11-04', 9, 40, 'annullata'), palestra('2026-11-05', 8, 50, 'in_corso')];
  const e = [att('2026-11-03', 6, 90), { ...att('2026-11-04', 9, 60), status: 'programmato' }, { type: 'riposo', id: 'r', date: '2026-11-05', status: 'svolto', deletedAt: null }];
  const s = sommaCarico(w, e, '2026-11-02', '2026-11-08');
  assert.equal(s.gym, 420, 'solo la seduta completata');
  assert.equal(s.sport, 540, 'solo l\'attività svolta (non quella solo in programma, non il riposo)');
  assert.equal(s.totale, 960);
  assert.equal(s.stimato, 0);
});

test('dati mancanti: si contano a parte, non si stimano e non fanno salire né scendere il totale', () => {
  const w = [palestra('2026-11-02', null, 60), palestra('2026-11-04', 7, 60)];
  const e = [att('2026-11-03', null, null, { actual: undefined }), att('2026-11-05', 6, 60)];
  const s = sommaCarico(w, e, '2026-11-02', '2026-11-08');
  assert.equal(s.gym, 420);
  assert.equal(s.sport, 360);
  assert.equal(s.gymMancanti, 1, 'una seduta senza sforzo');
  assert.equal(s.sportMancanti, 1, 'un\'attività svolta senza durata né sforzo');
});

test('un torneo su più giornate: carico reale per giornata, e un blocco unico è una stima dichiarata', () => {
  const giornaliero = torneo('2026-11-07', '2026-11-08', { dailyActual: { '2026-11-07': { games: 3, durationMin: 120, rpe: 7 }, '2026-11-08': { games: 2, durationMin: 90, rpe: 8 } } });
  const s = sommaCarico([], [giornaliero], '2026-11-02', '2026-11-08');
  assert.equal(s.sport, 120 * 7 + 90 * 8);
  assert.equal(s.stimato, 0, 'registrato giornata per giornata: dato reale');
  const unico = torneo('2026-11-07', '2026-11-08', { actual: { durationMin: 200, rpe: 7 } });
  const u = sommaCarico([], [unico], '2026-11-02', '2026-11-08');
  assert.equal(u.sport, 1400);
  assert.equal(u.stimato, 1400, 'ripartito in parti uguali: tutto stimato');
  // giornate non registrate di un torneo giornaliero: non si stimano
  const metà = torneo('2026-11-07', '2026-11-08', { dailyActual: { '2026-11-07': { games: 3, durationMin: 120, rpe: 7 } } });
  assert.equal(sommaCarico([], [metà], '2026-11-02', '2026-11-08').sport, 840);
});

test('nessun conteggio doppio: un torneo a cavallo di due settimane conta ogni giornata una volta, nella sua settimana', () => {
  const t = torneo('2026-11-07', '2026-11-09', { dailyActual: { '2026-11-07': { durationMin: 100, rpe: 7 }, '2026-11-08': { durationMin: 100, rpe: 7 }, '2026-11-09': { durationMin: 100, rpe: 7 } } });
  const a = sommaCarico([], [t], '2026-11-02', '2026-11-08').sport;
  const b = sommaCarico([], [t], '2026-11-09', '2026-11-15').sport;
  assert.equal(a, 1400);
  assert.equal(b, 700);
  assert.equal(a + b, eventLoad(t), 'la somma delle settimane è il carico del torneo');
  const sett = weeklyLoad([], [t], '2026-11-02', '2026-11-15');
  assert.equal(sett[0].sport + sett[1].sport, eventLoad(t));
});

test('finestra mobile: di lunedì, dopo una domenica dura, il carico recente c\'è (la settimana di calendario sarebbe vuota)', () => {
  const lunedi = '2026-11-16';
  const e = [att('2026-11-09', 6, 60), att('2026-11-15', 8, 150)]; // la domenica 15 è pesante
  const m = caricoMobile({ workouts: [], events: e, today: lunedi });
  assert.equal(m.ultima.sport, 8 * 150, 'gli ultimi 7 giorni comprendono la domenica');
  assert.equal(weeklyLoad([], e, '2026-10-26', lunedi).at(-1).sport, 0, 'la settimana di calendario di lunedì è ancora vuota');
  // un solo periodo precedente con dati: non basta per un «solito»
  assert.equal(m.mediaSport, null);
});

test('il carico alto sul campo, anche appena prima di lunedì, ferma gli aumenti di carico in palestra (e lo dice)', () => {
  const lunedi = '2026-11-16';
  const e = [att('2026-10-26', 6, 60), att('2026-11-02', 6, 60), att('2026-11-09', 6, 60), att('2026-11-15', 8, 150)];
  const f = faseDelGiorno({ today: lunedi, events: e });
  assert.equal(f.consentiAumenti, false);
  assert.ok(f.motivi.some((m) => /ultimi giorni/.test(m)));
  assert.ok(f.note.some((n) => /ultimi giorni/.test(n)));
  assert.equal(f.carico.sportMediaPrecedenti, 360);
  assert.equal(f.carico.sportUltimaSettimana, 1200);
});

test('dati insufficienti: con poche settimane registrate non si dice «più alto del solito»', () => {
  const lunedi = '2026-11-16';
  const f = faseDelGiorno({ today: lunedi, events: [att('2026-11-09', 6, 60), att('2026-11-15', 9, 200)] });
  assert.equal(f.consentiAumenti, true, 'senza un «solito» l\'app non penalizza');
  assert.equal(f.carico.sportMediaPrecedenti, null);
  assert.equal(f.note.length, 0);
});

test('i dati mancanti non penalizzano: una settimana senza carico registrato non entra nella media', () => {
  const lunedi = '2026-11-16';
  // due settimane con dati e una vuota: il solito è la media delle due, non di tre
  const e = [att('2026-10-26', 6, 60), att('2026-11-09', 6, 60), att('2026-11-15', 6, 100)];
  const m = caricoMobile({ workouts: [], events: e, today: lunedi });
  assert.equal(m.mediaSport, 360);
});

test('confronto delle settimane (palestra + campo): una settimana molto più carica del solito, con le gare vicine', () => {
  const w = [palestra('2026-10-12', 7, 60), palestra('2026-10-19', 7, 60), palestra('2026-10-26', 7, 60)];
  const e = [att('2026-10-13', 6, 60), att('2026-10-20', 6, 60), att('2026-10-27', 6, 60), torneo('2026-11-07', '2026-11-08', { actual: { durationMin: 400, rpe: 8 } })];
  const sett = settimaneConfrontate(w, e, '2026-10-26', '2026-11-08');
  const ultima = sett.at(-1);
  assert.equal(ultima.week, '2026-11-02');
  assert.equal(ultima.totale, 3200);
  assert.equal(ultima.media, 780, 'media delle 3 settimane precedenti con carico (780, 780, 780: l\'ultima è di 780 anche essa)');
  assert.equal(ultima.piuAltaDelSolito, true);
  assert.deepEqual(gareDellaSettimana(e, ultima.week), ['Torneo di prova']);
  assert.equal(sett[0].piuAltaDelSolito, false, 'la prima settimana non è più alta del solito');
});

test('confronto delle settimane: senza abbastanza settimane precedenti nessuna conclusione', () => {
  const sett = confrontoSettimane([{ week: '2026-11-02', gym: 100, sport: 100 }, { week: '2026-11-09', gym: 900, sport: 900 }]);
  assert.equal(sett[1].media, null, 'una sola settimana precedente non basta');
  assert.equal(sett[1].piuAltaDelSolito, false);
});

test('partite e tornei saltati o annullati non contano come vicinanza alle gare', () => {
  const e = [torneo('2026-11-07', '2026-11-08', { status: 'saltato' }), { ...torneo('2026-11-03', '2026-11-03'), type: 'partita', title: 'Partita', status: 'programmato' }];
  assert.deepEqual(gareDellaSettimana(e, '2026-11-02'), ['Partita']);
});
