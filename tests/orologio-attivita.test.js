// 0.35.0: attività dell'orologio riconosciute (Ultimate, corsa) e aggiunte da sole al calendario, con le proprie misure.
// Dati di esempio, non di nessuno.
import test from 'node:test';
import assert from 'node:assert/strict';
import { categoriaTipo, misureOrologio, passoSecKm, passoTesto, kmTesto, pianoRegistrazione, giorniDaRisposta } from '../public/js/core/garmin.js';
import { normalizeEvent, validateEvent, TIPI_EVENTO, loadByDay } from '../public/js/core/eventi.js';
import { buildSuggestions } from '../public/js/core/suggerimenti.js';
import { validateBackup } from '../public/js/core/backup.js';
import { confrontaBlocchi } from '../public/js/core/confrontoBlocchi.js';
import { sommaCarico } from '../public/js/core/carico.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';

const OGGI = '2026-12-10';
const a = (id, date, ora, tipo, durataMin, extra = {}) => ({ id: String(id), date, ora, tipo, durataMin, distanzaM: null, fcMedia: null, fcMax: null, ...extra });
const giorno = (date, attivita) => ({ id: `garmin-${date}`, tipo: 'garmin-giorno', date, attivita });

test('categoria: la scelta dell\'utente vince, poi la scelta delle versioni precedenti, poi il nome (supposto)', () => {
  assert.deepEqual(categoriaTipo('running'), { categoria: 'corsa', supposta: true });
  for (const t of ['trail_running', 'treadmill_running', 'track_running', 'virtual_run', 'indoor_running']) assert.equal(categoriaTipo(t).categoria, 'corsa', t);
  for (const t of ['rowing', 'indoor_rowing', 'walking', 'strength_training', 'cycling', 'soccer']) assert.equal(categoriaTipo(t).categoria, null, t);
  assert.deepEqual(categoriaTipo('ultimate_disc'), { categoria: 'ultimate', supposta: true });
  assert.deepEqual(categoriaTipo('soccer', { garminCategorie: { soccer: 'ultimate' } }), { categoria: 'ultimate', supposta: false });
  assert.deepEqual(categoriaTipo('running', { garminCategorie: { running: 'ignora' } }), { categoria: null, supposta: false });
  // impostazione della 0.23.0: i tipi elencati sono Ultimate, quelli con «ultimate» spenti restano spenti
  assert.equal(categoriaTipo('soccer', { garminTipiUltimate: ['soccer'] }).categoria, 'ultimate');
  assert.equal(categoriaTipo('ultimate_disc', { garminTipiUltimate: [] }).categoria, null);
  assert.equal(categoriaTipo('running', { garminTipiUltimate: [] }).categoria, 'corsa', 'la corsa non dipendeva da quell\'impostazione');
});

test('misure: somme, battito pesato sui minuti, distanza e battito solo se li hanno tutte; passo calcolato', () => {
  const m = misureOrologio([a(1, OGGI, '10:00', 'running', 30, { distanzaM: 6000, fcMedia: 150, fcMax: 170 }), a(2, OGGI, '11:00', 'running', 10, { distanzaM: 1500, fcMedia: 130, fcMax: 180 })]);
  assert.deepEqual(m, { durataMin: 40, distanzaM: 7500, fcMedia: 145, fcMax: 180, n: 2 });
  const parziale = misureOrologio([a(1, OGGI, '', 'x', 30, { distanzaM: 6000, fcMedia: 150 }), a(2, OGGI, '', 'x', 20)]);
  assert.equal(parziale.distanzaM, null, 'una somma parziale sembrerebbe completa');
  assert.equal(parziale.fcMedia, null);
  assert.equal(misureOrologio([]), null);
  assert.equal(passoSecKm(8200, 42), 307);
  assert.equal(passoTesto(307), '5:07 /km');
  assert.equal(kmTesto(8240), '8,24 km');
  assert.equal(passoSecKm(null, 42), null, 'senza distanza niente passo');
});

test('piano: crea Ultimate (uno per giorno) e una corsa per uscita, con misure e fatica vuota', () => {
  const giorni = [giorno('2026-12-09', [a(11, '2026-12-09', '19:00', 'ultimate_disc', 50, { distanzaM: 4000, fcMedia: 140, fcMax: 180 }), a(12, '2026-12-09', '20:00', 'ultimate_disc', 40, { distanzaM: 3000, fcMedia: 150, fcMax: 185 }), a(13, '2026-12-09', '07:30', 'running', 42, { distanzaM: 8200, fcMedia: 152, fcMax: 171 }), a(14, '2026-12-09', '12:00', 'walking', 30)])];
  const piano = pianoRegistrazione({ giorni, events: [], impostazioni: {}, today: OGGI });
  assert.equal(piano.length, 2, 'un allenamento di Ultimate e una corsa; la camminata no');
  const ult = piano.find((x) => x.evento.type === 'ultimate').evento;
  assert.deepEqual(ult.garminIds, ['11', '12']);
  assert.equal(ult.time, '19:00');
  assert.equal(ult.actual.durationMin, 90);
  assert.equal(ult.actual.rpe, null, 'la fatica non si deduce');
  assert.equal(ult.orologio.distanzaM, 7000);
  const corsa = piano.find((x) => x.evento.type === 'corsa').evento;
  assert.equal(corsa.status, 'svolto');
  assert.equal(corsa.origine, 'orologio');
  assert.deepEqual(corsa.orologio, { durataMin: 42, distanzaM: 8200, fcMedia: 152, fcMax: 171, n: 1 });
  const rec = normalizeEvent({ id: 'ev-x', ...corsa, createdAt: OGGI, updatedAt: OGGI });
  assert.deepEqual(validateEvent(rec), []);
  assert.deepEqual(loadByDay(rec), [], 'senza fatica il carico manca (non si stima)');
});

test('piano: collega a ciò che c\'è già, non sovrascrive l\'utente, non riprende le eliminate, rispetta le saltate', () => {
  const giorni = [giorno('2026-12-08', [a(21, '2026-12-08', '19:00', 'ultimate_disc', 95)]), giorno('2026-12-09', [a(22, '2026-12-09', '18:00', 'running', 30, { distanzaM: 5000 })])];
  const prevista = { id: 'ev-u', type: 'ultimate', date: '2026-12-08', endDate: '2026-12-08', time: '', status: 'programmato', actual: null };
  let piano = pianoRegistrazione({ giorni, events: [prevista], impostazioni: {}, today: OGGI });
  const col = piano.find((x) => x.azione === 'collega');
  assert.equal(col.id, 'ev-u');
  assert.equal(col.campi.status, 'svolto', 'la prevista diventa svolta');
  assert.equal(col.campi.actual.durationMin, 95);
  assert.equal(col.campi.time, '19:00');
  // svolta con minuti e fatica scritti dall'utente: si collega senza toccarli
  const scritta = { ...prevista, status: 'svolto', actual: { durationMin: 80, rpe: 7, games: null, note: 'ok' } };
  piano = pianoRegistrazione({ giorni, events: [scritta], impostazioni: {}, today: OGGI });
  assert.equal(piano.find((x) => x.id === 'ev-u').campi.actual, undefined, 'minuti e fatica dell\'utente restano');
  // saltata: non si tocca e non si crea un doppione
  piano = pianoRegistrazione({ giorni, events: [{ ...prevista, status: 'saltato' }], impostazioni: {}, today: OGGI });
  assert.equal(piano.filter((x) => x.evento?.type === 'ultimate' || x.id === 'ev-u').length, 0);
  // già legate (anche se eliminate): niente
  piano = pianoRegistrazione({ giorni, events: [{ id: 'ev-d', type: 'corsa', date: '2026-12-09', status: 'svolto', garminIds: ['22'], deletedAt: '2026-12-09T20:00:00Z' }, { id: 'ev-k', type: 'ultimate', date: '2026-12-08', status: 'svolto', garminIds: ['21'] }], impostazioni: {}, today: OGGI });
  assert.equal(piano.length, 0);
  // torneo di più giorni: solo il collegamento, le giornate le registra l'utente
  const torneo = { id: 'ev-t', type: 'torneo', date: '2026-12-07', endDate: '2026-12-08', status: 'programmato', actual: null };
  piano = pianoRegistrazione({ giorni, events: [torneo], impostazioni: {}, today: OGGI });
  assert.deepEqual(piano.find((x) => x.id === 'ev-t').campi, { garminIds: ['21'] });
  // corsa già in calendario senza orologio: si collega
  piano = pianoRegistrazione({ giorni, events: [{ id: 'ev-c', type: 'corsa', date: '2026-12-09', status: 'programmato', actual: null }], impostazioni: {}, today: OGGI });
  assert.equal(piano.find((x) => x.id === 'ev-c').campi.orologio.distanzaM, 5000);
  // tipi spenti e giorni troppo vecchi: niente
  assert.equal(pianoRegistrazione({ giorni, events: [], impostazioni: { garminCategorie: { running: 'ignora', ultimate_disc: 'ignora' } }, today: OGGI }).length, 0);
  assert.equal(pianoRegistrazione({ giorni, events: [], impostazioni: {}, today: '2027-01-30' }).length, 0);
});

test('piano: una seconda partita dello stesso giorno aggiorna i minuti presi dall\'orologio, non quelli scritti', () => {
  const g1 = [giorno('2026-12-09', [a(31, '2026-12-09', '10:00', 'ultimate_disc', 30)])];
  const [crea] = pianoRegistrazione({ giorni: g1, events: [], impostazioni: {}, today: OGGI });
  const ev = normalizeEvent({ id: 'ev-1', ...crea.evento });
  const g2 = [giorno('2026-12-09', [...g1[0].attivita, a(32, '2026-12-09', '14:00', 'ultimate_disc', 25)])];
  const [col] = pianoRegistrazione({ giorni: g2, events: [ev], impostazioni: {}, today: OGGI });
  assert.equal(col.id, 'ev-1');
  assert.deepEqual(col.campi.garminIds, ['31', '32']);
  assert.equal(col.campi.actual.durationMin, 55);
  const manuale = normalizeEvent({ ...ev, actual: { ...ev.actual, fonteDurata: 'manuale', rpe: 5 } });
  const [collega] = pianoRegistrazione({ giorni: g2, events: [manuale], impostazioni: {}, today: OGGI });
  assert.equal(collega.campi.orologio.durataMin, 55);
  assert.equal(collega.campi.actual, undefined, 'anche a parità di minuti, la durata confermata a mano resta');
  assert.equal(loadByDay(manuale)[0].load, 150);
});

test('repo: registra da solo, è ripetibile, rispetta l\'interruttore; backup e carico', async () => {
  const repo = createRepo(memoryBackend());
  const res = { data: { activities: [
    { activityId: 41, startTimeLocal: '2026-12-09 07:30:00', duration: 42 * 60, distance: 8200, averageHR: 152, maxHR: 171, activityType: { typeKey: 'running' } },
    { activityId: 42, startTimeLocal: '2026-12-09 19:00:00', duration: 90 * 60, activityType: { typeKey: 'ultimate_disc' } },
  ] }, errors: {} };
  await repo.saveGarminGiorni(giorniDaRisposta(res));
  await repo.saveSettings({ garminRegistraAuto: false });
  assert.deepEqual(await repo.registraDaOrologio({ today: OGGI }), { creati: [], collegati: [] }, 'spento: nulla');
  await repo.saveSettings({ garminRegistraAuto: true });
  const r = await repo.registraDaOrologio({ today: OGGI });
  assert.equal(r.creati.length, 2);
  assert.equal((await repo.registraDaOrologio({ today: OGGI })).creati.length, 0, 'nessun doppione');
  const evs = await repo.listEvents();
  const corsa = evs.find((e) => e.type === 'corsa');
  assert.equal(corsa.orologio.distanzaM, 8200);
  // eliminata: non torna
  await repo.deleteEvent(corsa.id);
  assert.equal((await repo.registraDaOrologio({ today: OGGI })).creati.length, 0);
  await repo.restoreEvent(corsa.id);
  // la fatica la scrive l'utente: allora c'è il carico (fuori palestra)
  await repo.saveEvent({ id: corsa.id, actual: { ...corsa.actual, rpe: 6 } });
  const tutte = await repo.listEvents();
  assert.equal(sommaCarico([], tutte, OGGI.slice(0, 8) + '01', OGGI).sport, 6 * 42);
  // backup: la corsa e le sue misure si esportano e si rileggono
  const backup = await repo.exportBackup();
  assert.deepEqual(validateBackup(backup).errors, []);
  assert.equal(validateBackup(backup).ok, true);
  assert.ok(backup.data.events.some((e) => e.type === 'corsa' && e.orologio?.distanzaM === 8200));
  assert.ok(TIPI_EVENTO.corsa);
});

test('Oggi: chiede la fatica delle attività aggiunte dall\'orologio, con le loro misure', () => {
  const ev = normalizeEvent({ id: 'ev-c', type: 'corsa', date: '2026-12-09', status: 'svolto', origine: 'orologio', garminIds: ['41'], orologio: { durataMin: 42, distanzaM: 8200, fcMedia: 152, fcMax: 171 }, actual: { durationMin: 42, rpe: null } });
  const hints = buildSuggestions({ today: OGGI, plan: [], events: [ev], workouts: [], scheduleSet: true });
  const h = hints.find((x) => x.id === 'fatica:ev-c');
  assert.ok(h, 'il suggerimento c\'è');
  assert.match(h.title, /^Corsa di ieri/);
  assert.match(h.text, /8,2 km · 5:07 \/km · battito medio 152/);
  assert.equal(h.actions[0].href, '#/attivita/ev-c?registra=1');
  const fatta = buildSuggestions({ today: OGGI, plan: [], events: [{ ...ev, actual: { durationMin: 42, rpe: 5 } }], workouts: [], scheduleSet: true });
  assert.equal(fatta.some((x) => x.id === 'fatica:ev-c'), false, 'con la fatica scritta non si chiede più');
});

test('confronto tra periodi: corse e chilometri (solo se tutte hanno la distanza)', () => {
  const corsa = (id, date, distanzaM) => normalizeEvent({ id, type: 'corsa', date, status: 'svolto', actual: { durationMin: 40, rpe: 5 }, ...(distanzaM ? { orologio: { durataMin: 40, distanzaM } } : {}) });
  const events = [corsa('c1', '2026-11-03', 8000), corsa('c2', '2026-11-05', 6000), corsa('c3', '2026-12-02', 10000)];
  const out = confrontaBlocchi({ workouts: [], events, a: { from: '2026-11-01', to: '2026-11-30' }, b: { from: '2026-12-01', to: '2026-12-30' } });
  const flat = JSON.stringify(out);
  assert.match(flat, /"Corse"/);
  assert.match(flat, /"km-corsa".*?"a":14.*?"b":10/);
});

test('Oggi con la registrazione automatica spenta: propone anche la corsa, con minuti e distanza', () => {
  const hints = buildSuggestions({ today: OGGI, plan: [], events: [], workouts: [], scheduleSet: true, ultimateOrologio: [{ tipo: 'corsa', date: '2026-12-09', ids: ['41'], minuti: 42, ora: '07:30', n: 1, distanzaM: 8200 }] });
  const h = hints.find((x) => x.id === 'orologio:2026-12-09:41');
  assert.match(h.title, /^Corsa di .*: 42 minuti dall'orologio, 8,2 km$/);
  assert.match(h.actions[0].href, /tipo=corsa/);
  assert.match(h.actions[0].href, /garmin=41/);
});
