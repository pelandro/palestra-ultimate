// 0.24.0: fase della stagione dai mesi del profilo e allenamenti di Ultimate dall'orologio (Garmin) proposti in Oggi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faseDaMesi } from '../public/js/core/fase.js';
import { contesto } from '../public/js/core/obiettivi.js';
import { validaProfilo, emptyProfile } from '../public/js/core/profile.js';
import { giorniDaRisposta, unisciGiorno, attivitaDaElemento, tipiAttivita, tipiUltimate, ultimateDaOrologio, leggiRisposta, CATEGORIE } from '../public/js/core/garmin.js';
import { buildSuggestions } from '../public/js/core/suggerimenti.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { CATALOGO } from '../public/js/core/catalog.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';

// Una stagione di esempio (non i dati di nessuno): gare in ottobre-novembre e da marzo a giugno.
const MESI = [3, 4, 5, 6, 10, 11];

test('stagione dai mesi: in stagione nei mesi delle gare, preparazione nelle settimane prima, fuori stagione altrimenti', () => {
  assert.equal(faseDaMesi(MESI, '2026-12-07'), 'off');
  assert.equal(faseDaMesi(MESI, '2027-01-25'), 'pre', 'marzo inizia entro 42 giorni');
  assert.equal(faseDaMesi(MESI, '2027-04-10'), 'in');
  assert.equal(faseDaMesi(MESI, '2026-09-01'), 'pre', 'ottobre inizia entro 42 giorni');
  assert.equal(faseDaMesi(MESI, '2026-08-15'), 'off');
  assert.equal(faseDaMesi([], '2026-08-15'), null, 'senza mesi non si stima nulla');
  assert.equal(faseDaMesi([0, 13, 'x'], '2026-08-15'), null, 'mesi non validi ignorati');
});

test('profilo: i mesi della stagione si validano (1–12, senza doppioni, ordinati)', () => {
  const ok = validaProfilo({ ...emptyProfile(), mesiStagione: [11, 3, 3, 10] });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.fields.mesiStagione, [3, 10, 11]);
  assert.equal(validaProfilo({ ...emptyProfile(), mesiStagione: [13] }).ok, false);
  assert.deepEqual(emptyProfile().mesiStagione, []);
});

test('contesto: la fase si stima prima dalle gare in calendario, poi dai mesi; la risposta vince e una risposta vecchia si segnala', () => {
  const base = { ...emptyProfile(), sport: 'Ultimate', mesiStagione: MESI };
  const daMesi = contesto(base, {}, { oggi: '2027-01-25' });
  assert.equal(daMesi.stagione, 'pre');
  assert.equal(daMesi.stagioneStimata, true);
  assert.equal(daMesi.stagioneStimataDa, 'mesi');
  assert.equal(daMesi.dati.find((d) => d.chiave === 'faseStagione').origine, 'stimato');
  assert.match(daMesi.dati.find((d) => d.chiave === 'faseStagione').valore, /mesi della stagione/);

  const daGare = contesto(base, {}, { oggi: '2027-01-25', gare: { future: 2, passate: 1 } });
  assert.equal(daGare.stagione, 'in', 'le gare in calendario sono più precise dei mesi');
  assert.equal(daGare.stagioneStimataDa, 'gare');

  const vecchia = contesto({ ...base, faseStagione: 'In stagione' }, {}, { oggi: '2026-12-20' });
  assert.equal(vecchia.stagione, 'in', 'la risposta dell\'utente vince');
  assert.equal(vecchia.stagioneDiversa, 'off', 'ma si segnala che il calendario dice altro');
  assert.match(vecchia.dati.find((d) => d.chiave === 'faseStagione').valore, /aggiorna la risposta/);
  const bozza = generaBozza({ profilo: { ...base, faseStagione: 'In stagione', giorniSettimana: 2, minutiSeduta: 60 }, esercizi: CATALOGO, misure: { oggi: '2026-12-20' } });
  assert.ok(bozza.spiegazione.some((x) => /aggiorna la risposta/.test(x)), 'anche il «Perché così» lo dice');

  assert.equal(contesto({ ...base, faseStagione: 'Pausa o recupero' }, {}, { oggi: '2026-12-20' }).stagioneDiversa, null, 'pausa e fuori stagione sono compatibili');
  assert.equal(contesto({ ...base, sport: 'Nessuno sport' }, {}, { oggi: '2027-04-10' }).stagione, null, 'senza sport di campo non si stima');
});

// ---------------------------------------------------------------- orologio
const att = (id, inizio, minuti, tipo = 'ultimate_disc', extra = {}) => ({ activityId: id, startTimeLocal: inizio, duration: minuti * 60, activityType: { typeKey: tipo }, averageHR: 141, maxHR: 182, distance: 6100, ...extra });

test('attività dell\'orologio: si tengono solo i dati misurati che servono (niente nome, posizione o punteggi)', () => {
  const a = attivitaDaElemento(att(11, '2026-12-07 20:31:05', 95, 'ultimate_disc', { activityName: 'Allenamento', startLatitude: 45.1, aerobicTrainingEffect: 3.2, activityTrainingLoad: 150 }));
  assert.deepEqual(a, { id: '11', date: '2026-12-07', ora: '20:31', tipo: 'ultimate_disc', durataMin: 95, distanzaM: 6100, fcMedia: 141, fcMax: 182 });
  assert.equal(attivitaDaElemento({ activityId: 1, startTimeLocal: 'ieri', duration: 100 }), null, 'data non valida');
  assert.equal(attivitaDaElemento({ activityId: 1, startTimeLocal: '2026-12-07 10:00:00' }), null, 'senza durata non si salva');
  assert.equal(CATEGORIE.activities, 'Attività');
});

test('attività dell\'orologio: salvate nel giorno, unite per id senza doppioni, un giorno con sole attività si salva', () => {
  const res = { from: '2026-12-01', to: '2026-12-07', data: { activities: [att(11, '2026-12-07 20:31:05', 95), att(12, '2026-12-07 22:10:00', 10, 'walking'), att(11, '2026-12-07 20:31:05', 95)] }, errors: {} };
  const giorni = giorniDaRisposta(res, '2026-12-07T23:00:00Z');
  assert.equal(giorni.length, 1);
  assert.equal(giorni[0].attivita.length, 2, 'lo stesso id una volta sola');
  const prima = { ...giorni[0], restingHr: 50, attivita: [{ ...giorni[0].attivita[0], durataMin: 90 }, { id: '9', date: '2026-12-07', ora: '07:00', tipo: 'running', durataMin: 30 }] };
  const unito = unisciGiorno(prima, giorni[0]);
  assert.equal(unito.restingHr, 50, 'un valore che manca non cancella quello salvato');
  assert.deepEqual(unito.attivita.map((x) => [x.id, x.durataMin]), [['9', 30], ['11', 95], ['12', 10]], 'riscaricare aggiorna, non duplica, non toglie');
  const letta = leggiRisposta(res).categorie.find((c) => c.id === 'activities');
  assert.equal(letta.stato, 'ricevuto');
});

test('tipi che contano come Ultimate: scelti dall\'utente, altrimenti quelli con «ultimate» nella chiave', () => {
  const giorni = [{ attivita: [{ tipo: 'ultimate_disc' }, { tipo: 'running' }, { tipo: 'running' }] }];
  assert.deepEqual(tipiAttivita(giorni), [{ tipo: 'running', volte: 2 }, { tipo: 'ultimate_disc', volte: 1 }]);
  assert.deepEqual([...tipiUltimate(undefined, tipiAttivita(giorni))], ['ultimate_disc']);
  assert.deepEqual([...tipiUltimate(['soccer'], tipiAttivita(giorni))], ['soccer'], 'la scelta dell\'utente vince');
  assert.deepEqual([...tipiUltimate([], tipiAttivita(giorni))], [], 'anche una scelta vuota');
  const due = [{ date: '2026-12-06', attivita: [{ id: '1', tipo: 'ultimate_disc', ora: '16:00', durataMin: 40 }, { id: '2', tipo: 'ultimate_disc', ora: '11:00', durataMin: 45 }, { id: '3', tipo: 'running', ora: '09:00', durataMin: 20 }] }];
  assert.deepEqual(ultimateDaOrologio(due, new Set(['ultimate_disc']), '2026-12-01', '2026-12-07'), [{ date: '2026-12-06', ids: ['1', '2'], minuti: 85, ora: '11:00', n: 2 }]);
});

test('Oggi: un allenamento dell\'orologio non registrato si propone con i minuti misurati; mai se è già nell\'app o troppo vecchio', () => {
  const base = { today: '2026-12-08', plan: [], workouts: [], giorniCampo: [1, 3] };
  const o = { date: '2026-12-07', ids: ['11'], minuti: 95, ora: '20:31', n: 1 };
  const s = buildSuggestions({ ...base, events: [], ultimateOrologio: [o] });
  const h = s.find((x) => x.id.startsWith('orologio:'));
  assert.ok(h, 'proposto');
  assert.match(h.title, /95 minuti dall'orologio/);
  assert.match(h.actions[0].href, /^#\/attivita\/nuova\?/);
  const q = new URLSearchParams(h.actions[0].href.split('?')[1]);
  assert.deepEqual([q.get('data'), q.get('tipo'), q.get('min'), q.get('ora'), q.get('garmin')], ['2026-12-07', 'ultimate', '95', '20:31', '11']);
  assert.ok(!s.some((x) => x.id === 'campo:2026-12-07'), 'il promemoria del campo dello stesso giorno non si ripete');
  assert.match(h.why, /la fatica \(RPE\) la scrivi tu/);

  const registrato = { id: 'e1', type: 'ultimate', date: '2026-12-07', status: 'svolto', deletedAt: null };
  assert.ok(!buildSuggestions({ ...base, events: [registrato], ultimateOrologio: [o] }).some((x) => x.id.startsWith('orologio:')), 'già registrato');
  const torneo = { id: 'e2', type: 'torneo', date: '2026-12-06', endDate: '2026-12-07', status: 'programmato', deletedAt: null };
  assert.ok(!buildSuggestions({ ...base, events: [torneo], ultimateOrologio: [o] }).some((x) => x.id.startsWith('orologio:')), 'dentro un torneo si registra per giornata');
  assert.ok(!buildSuggestions({ ...base, today: '2026-12-14', events: [], ultimateOrologio: [o] }).some((x) => x.id.startsWith('orologio:')), 'dopo 7 giorni non si propone più');
  const oggi = buildSuggestions({ ...base, today: '2026-12-07', events: [], ultimateOrologio: [o] }).find((x) => x.id.startsWith('orologio:'));
  assert.match(oggi.title, /^Ultimate di oggi/, 'anche lo stesso giorno, la sera');
  assert.ok(!buildSuggestions({ ...base, events: [], ultimateOrologio: [o], dismissed: [h.id] }).some((x) => x.id === h.id), 'chiudibile');
});

test('repo: le attività finiscono nel record del giorno e nel backup, senza duplicati', async () => {
  const repo = createRepo(memoryBackend());
  const res = { data: { activities: [att(11, '2026-12-07 20:31:05', 95)], heartRate: [{ date: '2026-12-07', data: { restingHeartRate: 49 } }] }, errors: {} };
  await repo.saveGarminGiorni(giorniDaRisposta(res));
  await repo.saveGarminGiorni(giorniDaRisposta(res));
  const giorni = await repo.listGarminGiorni();
  assert.equal(giorni.length, 1);
  assert.equal(giorni[0].attivita.length, 1);
  assert.equal(giorni[0].restingHr, 49);
  const backup = await repo.exportBackup();
  assert.ok(JSON.stringify(backup).includes('ultimate_disc'));
});
