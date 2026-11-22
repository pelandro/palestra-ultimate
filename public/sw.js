// Service worker: l'app funziona anche senza rete.
// Strategia «rete prima, cache come ripiego» con un breve tempo massimo: online si ha sempre
// l'ultima versione (nessuna cache da svecchiare a mano), offline si usa l'ultima copia salvata.
const CACHE = 'palestra-ultimate-shell';
const ATTESA_RETE_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const res = await fetch('./precache.json', { cache: 'no-store' });
      const files = await res.json();
      await cache.addAll(files.map((f) => new Request(f, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function conTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await conTimeout(fetch(req), ATTESA_RETE_MS);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        const hit = (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' && (await cache.match('./index.html')));
        if (hit) return hit;
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })(),
  );
});
