// Service worker: l'app funziona anche senza rete.
// Ogni versione ha una cache propria («palestra-<impronta>»), riempita tutta insieme all'installazione:
// se un file manca, l'installazione fallisce e resta la versione precedente, intera.
// I file dell'app si servono dalla cache della versione attiva (sempre coerenti tra loro); la nuova
// versione si attiva solo quando l'utente tocca «Aggiorna» o chiude l'app, mai a metà seduta.
// L'impronta la scrive `npm run precache`.
const VERSIONE = '86c98360e271';
const CACHE = `palestra-${VERSIONE}`;

// Una risposta passata da un reindirizzamento non può servire una navigazione: la si ricostruisce.
function pulita(res) {
  if (!res.redirected) return res;
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const files = await (await fetch('./precache.json', { cache: 'no-store' })).json();
      const cache = await caches.open(CACHE);
      try {
        for (const f of files) {
          const r = await fetch(new Request(f, { cache: 'reload' }));
          if (!r.ok) throw new Error(`precache: ${f} ${r.status}`);
          await cache.put(f, pulita(r));
        }
      } catch (e) {
        await caches.delete(CACHE);
        throw e;
      }
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'aggiorna') self.skipWaiting();
  // la pagina chiede quale versione dei file sta usando (mostrata in Profilo)
  if (event.data === 'versione') event.ports[0]?.postMessage(VERSIONE);
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE && (k.startsWith('palestra-') || k === 'palestra-ultimate-shell')) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const key = req.mode === 'navigate' ? './' : req;
      const hit = await cache.match(key, { ignoreSearch: true });
      if (hit) return hit;
      try {
        return await fetch(req);
      } catch {
        return (await cache.match('./')) || new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })(),
  );
});
