// Gesto «indietro» dal bordo sinistro, come nelle app di iPhone.
// Solo con l'app installata sulla schermata Home: in Safari il gesto c'è già (e si tornerebbe indietro due volte).
// Si attiva solo partendo dal bordo, se la schermata ha un pulsante «indietro» e nessun pannello è aperto.
//
// Interruzioni: un gesto che il sistema annulla (touchcancel) o che cambia natura (arriva un secondo dito) NON è un «indietro»:
// la schermata torna al suo posto, non si cambia pagina e lo stato del gesto si azzera. Solo un dito alzato conclude il gesto.
import { anima, riduci, fine, CURVA, CURVA_ESCE } from './movimento.js';

const BORDO = 22; // px dal bordo sinistro in cui deve iniziare il gesto
const installata = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function indietroConGesto() {
  if (!installata()) return;
  let st = null;
  const pagina = () => document.querySelector('#view > .page');
  const indietro = () => pagina()?.querySelector('.nav .back');
  // Il listener che può bloccare lo scorrimento (non passivo) si aggiunge solo quando il dito parte dal bordo:
  // così lo scorrimento normale dell'app non aspetta mai questo codice. È sempre lo stesso riferimento (`muovi`),
  // quindi non si duplica, e si toglie a ogni fine, annullamento o scorrimento verticale.
  const muovi = (e) => {
    if (!st || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - st.x;
    const dy = t.clientY - st.y;
    if (!st.attivo) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { st = null; stacca(); return; } // è uno scorrimento verticale: lo gestisce il browser
      if (dx < 10) return;
      st.attivo = true;
      st.el.getAnimations?.().forEach((a) => a.finish()); // la schermata appena entrata non deve «saltare» sotto il dito
    }
    e.preventDefault();
    st.dx = Math.max(0, dx);
    if (!riduci()) { st.el.style.transform = `translateX(${st.dx}px)`; st.el.style.opacity = String(1 - Math.min(0.5, st.dx / innerWidth)); }
  };
  const stacca = () => document.removeEventListener('touchmove', muovi);
  // la schermata torna dov'era, senza cambiare pagina
  const ripristina = () => {
    stacca();
    const { el, dx, attivo } = st || {};
    st = null;
    if (!attivo || !el) return;
    el.style.transform = ''; el.style.opacity = '';
    anima(el, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 200, easing: CURVA });
  };
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (e.touches.length !== 1) { ripristina(); return; } // un secondo dito: il gesto non è più un «indietro»
    // non dalla barra delle schede: lì il dito che scorre sceglie una scheda (ui/vetro.js, «premi e trascina»)
    if (t.clientX > BORDO || document.querySelector('#layer .sheet') || !indietro() || e.target.closest?.('#tabbar')) { st = null; return; }
    st = { x: t.clientX, y: t.clientY, t: performance.now(), dx: 0, attivo: false, el: pagina() };
    document.addEventListener('touchmove', muovi, { passive: false });
  }, { passive: true });
  const termina = (e) => {
    if (e.touches.length) return; // un altro dito è ancora a contatto: il gesto si conclude solo quando l'ultimo si alza
    stacca();
    if (!st?.attivo) { st = null; return; }
    const { el, dx, t } = st;
    st = null;
    const vel = dx / Math.max(1, performance.now() - t);
    const link = indietro();
    if (link && (dx > innerWidth * 0.33 || (vel > 0.5 && dx > 40))) {
      // Gesto riuscito: la schermata finisce di uscire da dove il dito l'ha lasciata (senza tornare al centro per poi rientrare),
      // poi si cambia pagina. Se per qualunque motivo la pagina non cambia, la schermata torna al suo posto.
      const esce = anima(el, [{ transform: `translateX(${dx}px)`, opacity: el.style.opacity || 1 }, { transform: `translateX(${innerWidth}px)`, opacity: 0.4 }], { duration: 160, easing: CURVA_ESCE, fill: 'forwards' });
      el.style.transform = ''; el.style.opacity = '';
      fine(esce).then(() => link.click());
      setTimeout(() => { if (el.isConnected) { esce?.cancel(); el.style.transform = ''; el.style.opacity = ''; } }, 1500);
      return;
    }
    el.style.transform = ''; el.style.opacity = '';
    anima(el, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 200, easing: CURVA });
  };
  document.addEventListener('touchend', termina);
  // Un gesto interrotto dal sistema (touchcancel) non è un «indietro»: la schermata torna al suo posto senza cambiare.
  document.addEventListener('touchcancel', ripristina);
}
