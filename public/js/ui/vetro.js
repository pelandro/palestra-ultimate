// Vetro liquido (Liquid Glass): barra delle schede flottante e luce al tocco, ripresi da Ultimate Frisbee Stats
// (js/32-render.js per la pastiglia, js/31a-barra-schede.js per «premi e trascina», js/39-gestori-input.js per la luce al tocco).
// Il materiale è tutto in css/app.css; qui ci sono solo il movimento e i gesti.
//
// · Pastiglia: il vetro sotto la scheda attiva scivola con la molla «gel» quando si cambia sezione.
// · Premi e trascina: tenendo il dito sulla barra e spostandolo, la pastiglia si solleva come una lente e segue il dito; al rilascio
//   si va alla scheda sotto il dito. Un tocco semplice resta un tocco (lo gestisce il link). Un gesto interrotto dal sistema
//   (pointercancel) non cambia scheda e rimette la pastiglia a posto.
// · Barra ridotta: scorrendo verso il basso restano le sole icone, risalendo (o vicino alla cima) torna intera.
import { h, clear } from './dom.js';
import { icon } from './kit.js';
import { gel, riduci, tocco } from './movimento.js';

const SOGLIA = 8; // px oltre i quali un tocco sulla barra diventa trascinamento
let ultimo = null; // { chiave, i }: ultima scheda attiva disegnata (per far scivolare la pastiglia da lì)
let partenza = null; // posizione (in schede, anche frazionaria) da cui far partire la pastiglia al prossimo disegno (dopo un trascinamento)

// Disegna la barra. `schede`: [{ id, label, href, icon }]; `attiva`: id della sezione; `tocca(e, scheda)`: tocco sulla scheda già attiva.
export function disegnaBarra(bar, schede, attiva, visibile, tocca) {
  bar.classList.toggle('hidden', !visibile);
  const n = schede.length;
  const i = schede.findIndex((t) => t.id === attiva);
  const pastiglia = i >= 0 ? h('i', { class: 'pastiglia', 'aria-hidden': 'true', style: `--n:${n};--i:${i}` }) : null;
  clear(bar).append(h('div', { class: 'in', style: `--n:${n}` }, pastiglia,
    schede.map((t) => h('a', { class: 'tab', href: t.href, 'aria-current': t.id === attiva ? 'page' : null, onClick: (e) => tocca(e, t) }, icon(t.icon, 'vuota'), icon(t.icon, 'piena', { piena: true }), h('span', null, t.label)))));
  const chiave = schede.map((t) => t.id).join();
  const da = partenza ?? (ultimo && ultimo.chiave === chiave ? ultimo.i : null);
  partenza = null;
  if (pastiglia && visibile && da != null && Math.abs(da - i) > 0.01 && !riduci()) {
    const larghezza = bar.querySelector('.in').getBoundingClientRect().width / n;
    gel(pastiglia, (da - i) * larghezza);
  }
  ultimo = i >= 0 ? { chiave, i } : null;
}

// Premi e trascina sulla barra (eventi del puntatore: tocco, mouse e penna allo stesso modo).
export function trascinaBarra(bar) {
  let d = null; // gesto in corso
  let ignoraClickFino = 0;
  const geometria = () => {
    const riga = bar.querySelector('.in'); const p = bar.querySelector('.pastiglia');
    const schede = riga ? [...riga.querySelectorAll('.tab')] : [];
    if (!riga || !p || !schede.length) return null;
    const r = riga.getBoundingClientRect();
    return { p, schede, x0: r.left, w: r.width, n: schede.length, larga: r.width / schede.length };
  };
  const indice = (g, x) => Math.max(0, Math.min(g.n - 1, Math.floor((x - g.x0) / g.larga)));
  const attiva = (g) => g.schede.findIndex((t) => t.getAttribute('aria-current') === 'page');
  const segui = (g, x) => {
    // la pastiglia (posizionata sulla scheda attiva) si sposta fino al dito, restando dentro la barra; più veloce, più si allunga
    const centro = Math.max(g.larga / 2, Math.min(g.w - g.larga / 2, x - g.x0));
    const k = Math.min(0.16, Math.abs(d.v) / 9000);
    d.pos = (centro - g.larga / 2) / g.larga; // posizione in schede
    const dx = (d.pos - d.da) * g.larga;
    g.p.style.transform = riduci() ? `translateX(${dx}px)` : `translateX(${dx}px) scale(${(1.16 + k).toFixed(3)}, ${(1.22 - k * 0.7).toFixed(3)})`;
    const j = indice(g, x);
    g.schede.forEach((t, q) => t.classList.toggle('sopra', q === j));
    if (j !== d.sopra) { if (d.sopra >= 0) tocco(); d.sopra = j; }
  };
  const pulisci = (g) => {
    bar.classList.remove('trascina');
    if (!g) return;
    g.schede.forEach((t) => t.classList.remove('sopra'));
  };
  bar.addEventListener('pointerdown', (e) => {
    if (d || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || !e.target.closest?.('.tab')) return;
    d = { id: e.pointerId, x: e.clientX, px: e.clientX, pt: performance.now(), v: 0, sopra: -1, pos: 0, da: 0, trascina: false };
  });
  bar.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const g = geometria();
    if (!g) return;
    if (!d.trascina) {
      if (Math.abs(e.clientX - d.x) < SOGLIA) return;
      d.trascina = true;
      d.da = Math.max(0, attiva(g));
      try { bar.setPointerCapture(e.pointerId); } catch { /* senza cattura il gesto funziona lo stesso */ }
      bar.classList.add('trascina');
      bar.querySelectorAll('.premuto').forEach((t) => t.classList.remove('premuto')); // la luce del tocco non resta sulla scheda di partenza
      g.p.getAnimations?.().forEach((a) => a.cancel());
    }
    const t = performance.now();
    d.v = d.v * 0.6 + ((e.clientX - d.px) / Math.max(1, t - d.pt)) * 400;
    d.px = e.clientX; d.pt = t;
    if (e.cancelable) e.preventDefault();
    segui(g, e.clientX);
  });
  const fine = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const gesto = d;
    d = null;
    if (!gesto.trascina) return; // era un tocco: ci pensa il link
    try { bar.releasePointerCapture(e.pointerId); } catch { /* già rilasciata */ }
    const g = geometria();
    pulisci(g);
    if (!g) return;
    g.p.style.transform = '';
    const da = Math.max(0, attiva(g));
    const verso = e.type === 'pointerup' ? indice(g, e.clientX) : da; // interrotto dal sistema: si resta dove si era
    ignoraClickFino = performance.now() + 500;
    if (verso === da) { if (!riduci()) gel(g.p, (gesto.pos - da) * g.larga); return; } // la pastiglia torna a posto
    partenza = gesto.pos; // al prossimo disegno la pastiglia parte da dove l'ha lasciata il dito
    location.hash = g.schede[verso].getAttribute('href');
  };
  bar.addEventListener('pointerup', fine);
  bar.addEventListener('pointercancel', fine);
  // il click che il browser manda dopo un trascinamento non deve scegliere un'altra scheda
  bar.addEventListener('click', (e) => { if (performance.now() < ignoraClickFino) { e.preventDefault(); e.stopPropagation(); } }, true);
}

// Scorrendo il contenuto verso il basso la barra si riduce alle sole icone; risalendo, o vicino alla cima, torna intera.
export function riduciAlloScorrimento(view, bar) {
  let ultimaY = 0; let mini = false; let inAttesa = 0;
  const imposta = (m) => { if (m === mini) return; mini = m; bar.classList.toggle('mini', m); document.body.classList.toggle('barra-mini', m); };
  view.addEventListener('scroll', () => {
    if (inAttesa) return;
    inAttesa = requestAnimationFrame(() => {
      inAttesa = 0;
      const y = view.scrollTop; const dy = y - ultimaY;
      if (y < 90 || document.querySelector('#layer .sheet')) imposta(false);
      else if (dy > 14) imposta(true);
      else if (dy < -14) imposta(false);
      if (Math.abs(dy) > 14 || y < 90) ultimaY = y;
    });
  }, { passive: true });
  return () => { ultimaY = 0; imposta(false); }; // nuova schermata: barra intera
}

// Luce al punto del tocco sui pulsanti (la disegna il CSS con --px e --py): un riscontro immediato, anche prima che l'azione finisca.
export function luceAlTocco() {
  let premuto = null;
  const togli = () => { if (premuto) { premuto.classList.remove('premuto'); premuto = null; } };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('.btn, .navbtn, .iconbtn, .tab, .back');
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--px', `${(e.clientX - r.left).toFixed(1)}px`);
    b.style.setProperty('--py', `${(e.clientY - r.top).toFixed(1)}px`);
    togli();
    b.classList.add('premuto');
    premuto = b;
  }, { passive: true, capture: true });
  for (const t of ['pointerup', 'pointercancel', 'dragstart']) document.addEventListener(t, togli, { passive: true, capture: true });
}
