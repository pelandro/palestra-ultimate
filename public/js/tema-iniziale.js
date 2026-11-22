// Imposta il tema prima del primo disegno, per evitare il lampo scuro a chi usa il tema chiaro.
// Il tema vero sta nelle impostazioni; qui se ne legge solo una copia comoda (localStorage).
try {
  const t = globalThis.localStorage.getItem('pu-tema');
  const chiaro = t === 'chiaro' || (t === 'auto' && globalThis.matchMedia('(prefers-color-scheme: light)').matches);
  if (chiaro) {
    globalThis.document.documentElement.dataset.theme = 'chiaro';
    globalThis.document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#F4F6F8');
  }
} catch { /* senza localStorage resta il tema predefinito */ }
