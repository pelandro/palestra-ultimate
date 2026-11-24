// Gesto «indietro» dal bordo sinistro, come nelle app di iPhone.
// Solo con l'app installata sulla schermata Home: in Safari il gesto c'è già (e si tornerebbe indietro due volte).
// Si attiva solo partendo dal bordo, se la schermata ha un pulsante «indietro» e nessun pannello è aperto.
import { anima, riduci, CURVA } from './movimento.js';

const BORDO = 22; // px dal bordo sinistro in cui deve iniziare il gesto
const installata = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function indietroConGesto() {
  if (!installata()) return;
  let st = null;
  const pagina = () => document.querySelector('#view > .page');
  const indietro = () => pagina()?.querySelector('.nav .back');
  // Il listener che può bloccare lo scorrimento (non passivo) si aggiunge solo quando il dito parte dal bordo:
  // così lo scorrimento normale dell'app non aspetta mai questo codice.
  const muovi = (e) => {
    if (!st) return;
    const t = e.touches[0];
    const dx = t.clientX - st.x;
    const dy = t.clientY - st.y;
    if (!st.attivo) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { st = null; stacca(); return; } // è uno scorrimento verticale
      if (dx < 10) return;
      st.attivo = true;
    }
    e.preventDefault();
    st.dx = Math.max(0, dx);
    if (!riduci()) { st.el.style.transform = `translateX(${st.dx}px)`; st.el.style.opacity = String(1 - Math.min(0.5, st.dx / innerWidth)); }
  };
  const stacca = () => document.removeEventListener('touchmove', muovi);
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (e.touches.length !== 1 || t.clientX > BORDO || document.querySelector('#layer .sheet') || !indietro()) { st = null; return; }
    st = { x: t.clientX, y: t.clientY, t: performance.now(), dx: 0, attivo: false, el: pagina() };
    document.addEventListener('touchmove', muovi, { passive: false });
  }, { passive: true });
  const termina = () => {
    stacca();
    if (!st?.attivo) { st = null; return; }
    const { el, dx, t } = st;
    st = null;
    const vel = dx / Math.max(1, performance.now() - t);
    el.style.transform = ''; el.style.opacity = '';
    if (dx > innerWidth * 0.33 || (vel > 0.5 && dx > 40)) { indietro()?.click(); return; }
    anima(el, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 200, easing: CURVA });
  };
  document.addEventListener('touchend', termina);
  // Un gesto interrotto dal sistema (touchcancel) non è un «indietro»: la schermata torna al suo posto senza cambiare.
  document.addEventListener('touchcancel', () => {
    stacca();
    if (!st?.attivo) { st = null; return; }
    const { el, dx } = st;
    st = null;
    el.style.transform = ''; el.style.opacity = '';
    anima(el, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 200, easing: CURVA });
  });
}
