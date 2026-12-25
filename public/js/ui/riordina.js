// Riordinare un elenco trascinando la maniglia, come negli elenchi di iPhone.
// `sposta(da, a)` si chiama una volta sola, quando il dito si alza; un gesto interrotto (pointercancel, un secondo dito, Esc) rimette tutto
// com'era. Con la tastiera la maniglia si muove con le frecce su e giù. Chi usa un lettore di schermo ha anche «Sposta su» e «Sposta giù»
// nel pannello dell'esercizio.
import { h, icon } from './kit.js';
import { tocco } from './movimento.js';

const MARGINE = 72; // px dal bordo visibile entro cui l'elenco scorre da solo
const PASSO_MAX = 8; // px per fotogramma: più in fretta non si riesce a scegliere il posto

export function maniglia({ nome, chiave, indice, righe, sposta }) {
  const el = h('button', { type: 'button', class: 'maniglia', 'data-maniglia': chiave, 'aria-label': `Riordina ${nome}`, title: 'Trascina, oppure usa le frecce su e giù' }, icon('righe'));
  el.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    const a = indice + d;
    if (a < 0 || a >= righe().length) return;
    sposta(indice, a);
    document.querySelector(`[data-maniglia="${CSS.escape(chiave)}"]`)?.focus();
  });
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button)) return;
    e.preventDefault();
    const elenco = righe();
    const riga = elenco[indice];
    if (!riga || elenco.length < 2) return;
    const vista = document.getElementById('view');
    const box = elenco.map((x) => { const r = x.getBoundingClientRect(); return { top: r.top, h: r.height }; });
    const scorri0 = vista.scrollTop;
    let y = e.clientY;
    let a = indice;
    let vivo = true;
    let giro = 0;
    el.setPointerCapture?.(e.pointerId);
    riga.classList.add('trascinata');
    tocco();
    const disegna = () => {
      const dy = y - e.clientY + vista.scrollTop - scorri0;
      riga.style.transform = `translateY(${dy}px)`;
      const sopra = box[indice].top + dy;
      const sotto = sopra + box[indice].h;
      let nuovo = indice;
      box.forEach((b, i) => { const m = b.top + b.h / 2; if (i < indice && sopra < m) nuovo = Math.min(nuovo, i); if (i > indice && sotto > m) nuovo = Math.max(nuovo, i); });
      if (nuovo !== a) { a = nuovo; tocco(); }
      elenco.forEach((x, i) => {
        if (i === indice) return;
        const passo = i > indice && i <= a ? -box[indice].h : i < indice && i >= a ? box[indice].h : 0;
        x.style.transform = passo ? `translateY(${passo}px)` : '';
      });
    };
    const scorre = () => {
      if (!vivo) return;
      const r = vista.getBoundingClientRect();
      // solo se il dito va verso quel bordo: prendere una riga che è già in basso non deve far partire l'elenco
      const mosso = y - e.clientY;
      const v = mosso < -8 && y < r.top + MARGINE ? y - (r.top + MARGINE) : mosso > 8 && y > r.bottom - MARGINE ? y - (r.bottom - MARGINE) : 0;
      if (v) { const prima = vista.scrollTop; vista.scrollTop += Math.sign(v) * Math.min(PASSO_MAX, Math.abs(v) / 8); if (vista.scrollTop !== prima) disegna(); }
      giro = requestAnimationFrame(scorre);
    };
    const muovi = (ev) => { if (ev.pointerId !== e.pointerId) return; y = ev.clientY; disegna(); };
    const fine = (ok) => {
      if (!vivo) return;
      vivo = false; cancelAnimationFrame(giro);
      el.removeEventListener('pointermove', muovi); el.removeEventListener('pointerup', su); el.removeEventListener('pointercancel', giu);
      document.removeEventListener('pointerdown', altro, true); document.removeEventListener('keydown', esc, true);
      // il nuovo ordine si scrive prima di togliere gli spostamenti: chi ridisegna parte da dove si vedono le righe
      if (ok && a !== indice) sposta(indice, a);
      riga.classList.remove('trascinata');
      for (const x of elenco) x.style.transform = '';
    };
    const su = () => fine(true);
    const giu = () => fine(false);
    const altro = (ev) => { if (ev.pointerId !== e.pointerId) fine(false); };
    const esc = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); fine(false); } };
    el.addEventListener('pointermove', muovi); el.addEventListener('pointerup', su); el.addEventListener('pointercancel', giu);
    document.addEventListener('pointerdown', altro, true); document.addEventListener('keydown', esc, true);
    giro = requestAnimationFrame(scorre);
  });
  return el;
}
