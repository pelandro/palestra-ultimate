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
// App installata sulla schermata Home (iPhone) o app nativa per TestFlight (ios-app): serve all'impaginazione del fondo dello schermo (app.css, html.installata).
try {
  if (globalThis.Capacitor?.isNativePlatform?.() || globalThis.navigator.standalone === true || globalThis.matchMedia('(display-mode: standalone)').matches) globalThis.document.documentElement.classList.add('installata');
} catch { /* è solo un aiuto per l'impaginazione */ }
// iPhone con l'app installata: a volte l'area della pagina (innerHeight) è più corta dello schermo di circa 60 px e il fondo resta nero,
// con il contenuto tagliato in modo squadrato. Qui si misura l'altezza vera dello schermo e quanto manca alla pagina:
// --schermo-h e --fondo-extra (usati in app.css con html.installata). Solo su iPhone installato (navigator.standalone, schermo stretto):
// su iPad (finestre ridimensionabili), computer e Android la pagina non si tocca.
try {
  const w = globalThis;
  const r = w.document.documentElement;
  if (w.navigator.standalone === true && Math.min(w.screen.width, w.screen.height) < 500) {
    const misura = () => {
      const lungo = Math.max(w.screen.width, w.screen.height);
      const corto = Math.min(w.screen.width, w.screen.height);
      const h = w.innerWidth > w.innerHeight ? corto : lungo; // in orizzontale lo schermo è largo e basso
      const extra = Math.max(0, Math.round(h - w.innerHeight));
      // più di 120 px non è la fascia dell'area sicura: non è questo caso, si lascia com'è
      if (extra > 0 && extra <= 120) { r.style.setProperty('--schermo-h', `${h}px`); r.style.setProperty('--fondo-extra', `${extra}px`); } else { r.style.removeProperty('--schermo-h'); r.style.removeProperty('--fondo-extra'); }
    };
    misura();
    w.addEventListener('resize', misura);
    w.addEventListener('pageshow', misura);
    w.addEventListener('orientationchange', () => { w.setTimeout(misura, 120); w.setTimeout(misura, 500); });
  }
} catch { /* è solo un aiuto per l'impaginazione */ }
