// Il Worker dell'orologio (garmin-worker/): accetta solo l'origine e il token configurati e delle attività restituisce solo i campi
// che servono. Nessuna chiamata vera: `fetch` è finto.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../garmin-worker/src/index.js';

const env = { GARMIN_PERSONAL_API_KEY: 'chiave-finta', GARMIN_APP_TOKEN: 'token-finto', APP_ORIGIN: 'https://app.example,capacitor://localhost' };
const richiesta = (origin, token, body) => new Request('https://worker.example/api/garmin/sync', {
  method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const giorno = { from: '2026-10-05', to: '2026-10-05' };

test('senza origine ammessa o token giusto non si passa, e a Garmin non parte nulla', async (t) => {
  const chiamate = t.mock.method(globalThis, 'fetch', async () => new Response('{}'));
  assert.equal((await worker.fetch(richiesta('https://altro.example', 'token-finto', giorno), env)).status, 403);
  assert.equal((await worker.fetch(richiesta('capacitor://localhost', 'sbagliato', giorno), env)).status, 401);
  assert.equal(chiamate.mock.callCount(), 0);
});

test('delle attività restano solo i campi usati dall\'app: niente nome né posizione', async (t) => {
  const attivita = [{ activityId: 7, startTimeLocal: '2026-10-05 18:00:00', duration: 3600, distance: 4000, averageHR: 140, maxHR: 180, activityName: 'Allenamento al campo X', startLatitude: 45.1, activityType: { typeKey: 'ultimate_disc', typeId: 9 } }];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.endsWith('/token')) return new Response('accesso-finto');
    if (u.includes('/activitylist-service/')) return new Response(JSON.stringify(attivita));
    return new Response('{}');
  });
  const r = await worker.fetch(richiesta('capacitor://localhost', 'token-finto', giorno), env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), 'capacitor://localhost');
  const corpo = await r.json();
  assert.deepEqual(corpo.data.activities, [{ activityId: 7, startTimeLocal: '2026-10-05 18:00:00', duration: 3600, distance: 4000, averageHR: 140, maxHR: 180, activityType: { typeKey: 'ultimate_disc' } }]);
});
