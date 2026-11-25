// Collegamento Garmin (in prova): controlli dell'indirizzo e del token, intervallo, lettura della risposta, struttura senza valori.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { normalizzaIndirizzo, validaToken, intervalloProva, messaggioErrore, campi, strutturaSenzaValori, leggiRisposta, MAX_GIORNI } from '../public/js/core/garmin.js';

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

test('nessun dato di Garmin viene salvato e nulla finisce nel backup', () => {
  const ui = fs.readFileSync(path.join(root, 'public/js/ui/garmin.js'), 'utf8');
  assert.ok(!/repo\.|backend\.|indexedDB/.test(ui), 'la schermata non scrive nell\'archivio dell\'app');
  assert.match(ui, /localStorage/, 'indirizzo e token stanno sul dispositivo');
  assert.ok(!/localStorage\.setItem\([^)]*(risposta|categorie|valore)/.test(ui), 'solo la configurazione si salva, mai i dati');
  const backup = fs.readFileSync(path.join(root, 'public/js/core/backup.js'), 'utf8');
  assert.ok(!/garmin|localStorage/i.test(backup), 'il backup non sa nulla di Garmin');
});

test('la politica di sicurezza lascia chiamare solo il proprio dominio e i Worker', () => {
  const h = fs.readFileSync(path.join(root, 'public/_headers'), 'utf8');
  assert.match(h, /connect-src 'self' https:\/\/\*\.workers\.dev;/);
});
