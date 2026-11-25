// Collegamento Garmin (in prova): controlli dell'indirizzo e del token, intervallo, lettura della risposta, struttura senza valori.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { normalizzaIndirizzo, validaToken, intervalloProva, messaggioErrore, campi, strutturaSenzaValori, leggiRisposta, MAX_GIORNI, giorniDaRisposta, giornoGarminValido, unisciGiorno, confrontoRecupero, testoGiorno, serieMetrica, riferimentoPersonale } from '../public/js/core/garmin.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { addDays } from '../public/js/core/dates.js';
import { p } from '../public/js/core/parametri.js';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');

test('indirizzo del Worker: solo https, solo l\'origine, niente credenziali', () => {
  assert.deepEqual(normalizzaIndirizzo('https://esempio.workers.dev/api/x?y=1'), { ok: true, url: 'https://esempio.workers.dev' });
  assert.equal(normalizzaIndirizzo('esempio.workers.dev').url, 'https://esempio.workers.dev', 'senza https:// lo aggiunge');
  for (const male of ['', '   ', 'http://esempio.workers.dev', 'https://utente:pw@esempio.workers.dev', 'https://localhost', 'ftp://x.dev']) assert.equal(normalizzaIndirizzo(male).ok, false, male);
});

test('token: abbastanza lungo e senza spazi', () => {
  assert.equal(validaToken('corto').ok, false);
  assert.equal(validaToken('con spazi dentro il token lungo abbastanza').ok, false);
  assert.equal(validaToken('  un-token-lungo-abbastanza-1234  ').token, 'un-token-lungo-abbastanza-1234', 'toglie gli spazi ai lati');
});

test('intervallo della prova: ultimi giorni, estremi inclusi, mai oltre il limite del Worker', () => {
  assert.deepEqual(intervalloProva('2026-11-25', 7), { from: '2026-11-19', to: '2026-11-25' });
  assert.deepEqual(intervalloProva('2026-11-25', 1), { from: '2026-11-25', to: '2026-11-25' });
  const lungo = intervalloProva('2026-11-25', 500);
  assert.equal((Date.parse(lungo.to) - Date.parse(lungo.from)) / 86400000 + 1, MAX_GIORNI);
});

test('errori del Worker: un messaggio chiaro per ogni codice', () => {
  for (const c of [400, 401, 403, 404, 502, 503]) assert.ok(messaggioErrore(c).length > 20, String(c));
  assert.match(messaggioErrore(401), /GARMIN_APP_TOKEN/);
  assert.match(messaggioErrore(403), /APP_ORIGIN/);
  assert.match(messaggioErrore(418), /418/);
});

test('campi: percorsi, tipi, quante volte hanno un valore; le liste contano come []', () => {
  const k = campi([{ data: '2026-11-24', hrv: 42, nota: null }, { data: '2026-11-25', hrv: 51.5, extra: { a: true } }]);
  const per = Object.fromEntries(k.map((x) => [x.percorso, x]));
  assert.equal(per['[].hrv'].conValore, 2);
  assert.equal(per['[].hrv'].esempio, 51.5);
  assert.equal(per['[].nota'].n, 1); assert.equal(per['[].nota'].conValore, 0, 'un valore vuoto non conta come dato');
  assert.equal(per['[].extra.a'].tipo, 'sì/no');
  assert.deepEqual(campi([]).map((x) => x.tipo), ['lista vuota']);
  assert.ok(campi(Array.from({ length: 50 }, (_, i) => ({ [`c${i}`]: i })), { massimo: 10 }).length <= 10, 'l\'elenco ha un tetto');
});

test('struttura senza valori: nessun numero né testo né data della persona', () => {
  const r = { dati: [{ giorno: '2026-11-24', battito: 48, nome: 'Mario Rossi' }, { giorno: '2026-11-25', battito: 50 }, { giorno: 'x', battito: 1 }] };
  const s = strutturaSenzaValori(r);
  const testo = JSON.stringify(s);
  assert.ok(!/2026|Mario|48|50/.test(testo), 'nessun valore reale nella copia');
  assert.equal(s.dati[0].battito, 'numero'); assert.equal(s.dati[0].giorno, 'testo');
  assert.equal(s.dati.length, 3, 'due elementi e il conteggio degli altri'); assert.match(s.dati[2], /3 elementi/);
});

test('risposta del Worker: stati per categoria, senza inventare nulla', () => {
  assert.equal(leggiRisposta(null).ok, false);
  assert.equal(leggiRisposta({ data: null }).ok, false);
  const r = leggiRisposta({ from: '2026-11-19', to: '2026-11-25', data: { hrv: [{ d: 1 }], sleep: null, heartRate: [{ date: 'a', data: { x: 1 } }, { date: 'b', error: 'HTTP 500' }] }, errors: { stress: 'Garmin API: HTTP 404' } });
  const per = Object.fromEntries(r.categorie.map((c) => [c.id, c]));
  assert.equal(per.hrv.stato, 'ricevuto'); assert.ok(per.hrv.campi.length);
  assert.equal(per.sleep.stato, 'senza-dati');
  assert.equal(per.stress.stato, 'errore'); assert.match(per.stress.errore, /404/);
  assert.equal(per.bodyBattery.stato, 'assente', 'ciò che non arriva resta «non arrivato»');
  assert.equal(per.heartRate.giorniConErrore, 1);
});

test('i dati dei giorni si salvano solo tramite il repository; indirizzo e token solo sul dispositivo', () => {
  const ui = fs.readFileSync(path.join(root, 'public/js/ui/garmin.js'), 'utf8');
  assert.ok(!/backend\.|indexedDB/.test(ui), 'la schermata non scrive direttamente nell\'archivio');
  assert.match(ui, /ctx\.repo\.saveGarminGiorni/);
  assert.match(ui, /localStorage\.setItem\(CHIAVE, JSON\.stringify\(v\)\)/, 'indirizzo e token stanno sul dispositivo');
  const backup = fs.readFileSync(path.join(root, 'public/js/core/backup.js'), 'utf8');
  assert.ok(!/garmin|token/i.test(backup), 'il backup non conosce né il token né l\'indirizzo');
});

// ---------------------------------------------------------------- dati per giorno
const RISPOSTA = () => ({
  from: '2026-11-19', to: '2026-11-25',
  data: {
    hrv: { hrvSummaries: [{ calendarDate: '2026-11-24', lastNightAvg: 61, weeklyAvg: 58, status: 'BALANCED', feedbackPhrase: 'x' }, { calendarDate: '2026-11-25', lastNightAvg: 55, weeklyAvg: 58 }] },
    sleep: [{ calendarDate: '2026-11-25', sleepTimeSeconds: 27000, deepSleepSeconds: 5400, lightSleepSeconds: 14400, remSleepSeconds: 5400, awakeSleepSeconds: 1800, sleepScores: { overall: { value: 80 } }, sleepScoreFeedback: 'GOOD' }],
    stress: [{ calendarDate: '2026-11-25', values: { overallStressLevel: 31 } }, { calendarDate: '2026-11-24', values: { overallStressLevel: -1 } }],
    bodyBattery: [{ date: '2026-11-25', charged: 62, drained: 55 }],
    heartRate: [{ date: '2026-11-25', data: { restingHeartRate: 49, heartRateValues: [[1, 60]] } }, { date: '2026-11-24', error: 'HTTP 500' }],
  },
});

test('giorni dalla risposta: solo numeri misurati, nessun punteggio né testo di Garmin, i mancanti restano mancanti', () => {
  const g = giorniDaRisposta(RISPOSTA(), '2026-11-25T20:00:00Z');
  assert.deepEqual(g.map((x) => x.date), ['2026-11-24', '2026-11-25']);
  const ieri = g[0]; const oggi = g[1];
  assert.equal(ieri.id, 'garmin-2026-11-24');
  assert.equal(ieri.hrvNotte, 61); assert.equal(ieri.stress, null, '-1 = non misurato: non è un valore'); assert.equal(ieri.restingHr, null, 'giorno con errore: nessun valore');
  assert.equal(oggi.restingHr, 49); assert.equal(oggi.sonnoSec, 27000); assert.equal(oggi.bbCarica, 62); assert.equal(oggi.stress, 31);
  const testo = JSON.stringify(g);
  assert.ok(!/BALANCED|GOOD|feedback|sleepScores|heartRateValues|score/i.test(testo), 'punteggi e interpretazioni di Garmin non si prendono');
  assert.ok(g.every(giornoGarminValido));
});

test('giorni: un giorno senza alcun numero non si salva; date e tipi sporchi si scartano', () => {
  assert.deepEqual(giorniDaRisposta({ data: { stress: [{ calendarDate: '2026-11-25', values: { overallStressLevel: -2 } }] } }), []);
  assert.deepEqual(giorniDaRisposta({ data: { hrv: { hrvSummaries: [{ calendarDate: 'ieri', lastNightAvg: 50 }, null, { calendarDate: '2026-11-25', lastNightAvg: 'x' }] } } }), []);
  assert.deepEqual(giorniDaRisposta(null), []);
});

test('unisci: un valore nuovo sostituisce il vecchio, uno mancante non cancella', () => {
  const vecchio = { id: 'garmin-2026-11-25', tipo: 'garmin-giorno', date: '2026-11-25', restingHr: 50, hrvNotte: 60, sonnoSec: null, aggiornatoAl: 'a' };
  const nuovo = { id: 'garmin-2026-11-25', tipo: 'garmin-giorno', date: '2026-11-25', restingHr: 48, hrvNotte: null, sonnoSec: 25000, aggiornatoAl: 'b' };
  const u = unisciGiorno(vecchio, nuovo);
  assert.deepEqual([u.restingHr, u.hrvNotte, u.sonnoSec, u.aggiornatoAl], [48, 60, 25000, 'b']);
});

test('repository: un record per giorno, riscaricare non duplica, backup e ripristino, cancellazione', async () => {
  const repo = createRepo(memoryBackend(), { now: () => '2026-11-25T20:00:00.000Z' });
  const g = giorniDaRisposta(RISPOSTA(), '2026-11-25T20:00:00Z');
  assert.equal(await repo.saveGarminGiorni(g), 2);
  assert.equal(await repo.saveGarminGiorni(g), 2);
  assert.equal((await repo.listGarminGiorni()).length, 2, 'nessun duplicato');
  assert.equal(await repo.saveGarminGiorni([{ id: 'x', tipo: 'altro' }, null]), 0, 'record non validi scartati');
  const backup = JSON.parse(JSON.stringify(await repo.exportBackup()));
  assert.ok(JSON.stringify(backup).includes('garmin-2026-11-25'), 'i giorni salvati sono nel backup');
  const nuovo = createRepo(memoryBackend());
  await nuovo.importBackup(backup);
  assert.equal((await nuovo.listGarminGiorni()).length, 2, 'dopo il ripristino ci sono ancora');
  assert.equal(await nuovo.deleteGarminGiorni(), 2);
  assert.equal((await nuovo.listGarminGiorni()).length, 0);
  assert.ok((await nuovo.getSettings()), 'le impostazioni restano');
});

// ---------------------------------------------------------------- confronto con la propria media
const serie = (n, valore, fine = '2026-11-25') => Array.from({ length: n }, (_, i) => ({ id: `garmin-${addDays(fine, -i)}`, tipo: 'garmin-giorno', date: addDays(fine, -i), restingHr: valore(i), hrvNotte: null, sonnoSec: null, stress: null, bbCarica: null }));
const riposo = (r) => r.find((x) => x.id === 'riposo');

test('confronto: pochi giorni recenti = nessuna conclusione', () => {
  const r = riposo(confrontoRecupero(serie(3, () => 50), '2026-11-25'));
  assert.equal(r.stato, 'pochi-dati'); assert.equal(r.recenti, 3);
  assert.equal(r.esito, undefined);
});

test('confronto: senza abbastanza giorni precedenti si dà solo la media recente, senza paragone', () => {
  const r = riposo(confrontoRecupero(serie(9, () => 50), '2026-11-25')); // 7 recenti + 2 precedenti
  assert.equal(r.stato, 'senza-confronto'); assert.equal(r.mediaRecente, 50); assert.equal(r.esito, undefined);
});

test('confronto con la propria media: in linea, più alta, più bassa (mai migliore o peggiore)', () => {
  const base = (v) => (i) => (i < 7 ? v.recente : v.base[(i - 7) % v.base.length]);
  const mk = (recente) => riposo(confrontoRecupero(serie(35, base({ recente, base: [48, 50, 52, 50, 49, 51] })), '2026-11-25'));
  assert.equal(mk(50.5).esito, 'in-linea');
  assert.equal(mk(58).esito, 'piu-alta');
  assert.equal(mk(42).esito, 'piu-bassa');
  const r = mk(58);
  assert.equal(r.stato, 'confronto'); assert.equal(r.recenti, 7); assert.equal(r.base, 28);
  assert.ok(!/miglior|peggior|bene|male|rischio/i.test(JSON.stringify(r)), 'nessun giudizio');
});

test('confronto: un dato mancante non viene stimato (giorni con valore soltanto)', () => {
  const g = serie(7, (i) => (i % 2 ? 50 : null)); // 3 giorni su 7 con il dato
  const r = riposo(confrontoRecupero(g, '2026-11-25'));
  assert.equal(r.recenti, 3); assert.equal(r.stato, 'pochi-dati');
});

test('i parametri garmin.* sono dichiarati con la loro provenienza', () => {
  for (const k of ['garmin.giorniRecenti', 'garmin.giorniBase', 'garmin.minimoRecenti', 'garmin.minimoBase', 'garmin.sogliaDeviazioni', 'garmin.giorniAggiornamento']) assert.ok(p(k) > 0, k);
});

test('la card Recupero mostra i dati Garmin senza giudizi e dice quando servono più giorni', () => {
  const r = fs.readFileSync(path.join(root, 'public/js/ui/recupero.js'), 'utf8');
  assert.match(r, /Non dicono se stai bene o male né come allenarti/);
  assert.match(r, /confrontoRecupero\(giorni, dateStr\(\)\)/);
  assert.match(r, /servono almeno \$\{p\('garmin\.minimoBase'\)\} giorni precedenti/);
});

test('la politica di sicurezza lascia chiamare solo il proprio dominio e i Worker', () => {
  const h = fs.readFileSync(path.join(root, 'public/_headers'), 'utf8');
  assert.match(h, /connect-src 'self' https:\/\/\*\.workers\.dev;/);
});

test('aggiornamento automatico: solo se collegato, attivo, vecchio e senza tentativi recenti; mai un avviso se fallisce', () => {
  const ui = fs.readFileSync(path.join(root, 'public/js/ui/garmin.js'), 'utf8');
  const f = ui.slice(ui.indexOf('export async function aggiornaSeServe'), ui.indexOf('function schedaCategoria'));
  assert.match(f, /!config \|\| !config\.auto \|\| inCorso \|\| navigator\.onLine === false/);
  assert.match(f, /p\('garmin\.minutiTraTentativi'\)/);
  assert.match(f, /p\('garmin\.oreAggiornamento'\)/);
  assert.ok(!/toast\(/.test(f), 'nessun avviso se l\'aggiornamento automatico fallisce');
  const main = fs.readFileSync(path.join(root, 'public/js/main.js'), 'utf8');
  assert.match(main, /garminAuto\(\);/); assert.match(main, /visibilitychange/);
  assert.match(main, /!document\.querySelector\('#layer \.sheet'\)/, 'non ridisegna la pagina sotto un pannello aperto');
});

test('testo di un giorno e serie per i grafici: solo i dati che ci sono, il sonno in ore', () => {
  const g = { id: 'garmin-2026-11-25', tipo: 'garmin-giorno', date: '2026-11-25', restingHr: 49, hrvNotte: 58, sonnoSec: 27000, stress: null, bbCarica: 62 };
  assert.equal(testoGiorno(g), 'Riposo 49 bpm · HRV 58 ms · Sonno 7,5 h · Body Battery 62');
  assert.equal(testoGiorno(null), '');
  const giorni = serie(5, (i) => 50 + i);
  const s = serieMetrica(giorni, 'riposo', '2026-11-21', '2026-11-25');
  assert.deepEqual(s.map((x) => x.date), ['2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25'], 'in ordine di data');
  assert.deepEqual(serieMetrica(giorni, 'hrv', '2026-11-21', '2026-11-25'), [], 'nessun dato = nessun punto, mai un valore inventato');
  assert.equal(serieMetrica(giorni, 'inesistente', 'a', 'b').length, 0);
});

test('propria media per i grafici: solo con abbastanza giorni precedenti, con la fascia di variazione', () => {
  assert.equal(riferimentoPersonale(serie(9, () => 50), 'riposo', '2026-11-25'), null, 'pochi giorni precedenti');
  const giorni = serie(35, (i) => (i < 7 ? 60 : [48, 50, 52, 50, 49, 51][(i - 7) % 6]));
  const r = riferimentoPersonale(giorni, 'riposo', '2026-11-25');
  assert.equal(r.giorni, 28);
  assert.ok(r.media > 49 && r.media < 51 && r.sd > 0 && r.da < r.media && r.a > r.media);
});
