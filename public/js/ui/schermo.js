// Schermo acceso durante la seduta (Screen Wake Lock API). Tra una serie e l'altra il blocco automatico di iPhone
// spegnerebbe lo schermo e bisognerebbe sbloccarlo a ogni serie. Su iPhone: Safari da iOS 16.4, app installata sulla
// schermata Home da iOS 18.4. Dove non c'è, non succede nulla (e l'app non lo promette).
// iOS toglie la richiesta quando l'app va in background: al ritorno in primo piano la si chiede di nuovo.
let richiesta = null; // WakeLockSentinel attivo
let voluto = false;
let inCorso = null;
let ascolta = false;

export const schermoAccesoDisponibile = () => typeof navigator !== 'undefined' && typeof navigator.wakeLock?.request === 'function';

async function prendi() {
  if (!voluto || richiesta || inCorso || !schermoAccesoDisponibile() || document.visibilityState !== 'visible') return;
  inCorso = (async () => {
    try {
      const r = await navigator.wakeLock.request('screen');
      if (!voluto) { r.release?.().catch?.(() => {}); return; } // nel frattempo la seduta è stata lasciata
      richiesta = r;
      r.addEventListener?.('release', () => { if (richiesta === r) richiesta = null; });
    } catch { richiesta = null; /* non consentito (batteria scarica, impostazioni): l'app funziona lo stesso */ }
  })();
  await inCorso;
  inCorso = null;
}

// attivo = true: lo schermo resta acceso finché non si chiama di nuovo con false (o l'app va in background).
export function schermoAcceso(attivo) {
  if (!ascolta && typeof document !== 'undefined') {
    ascolta = true;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') prendi(); });
  }
  voluto = !!attivo;
  if (voluto) { prendi(); return; }
  const r = richiesta;
  richiesta = null;
  r?.release?.().catch?.(() => {});
}
