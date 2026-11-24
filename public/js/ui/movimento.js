// Movimento dell'interfaccia: animazioni brevi, interrompibili e sempre spente con «Riduci movimento».
// Nessuna libreria: CSS e Web Animations API bastano (l'app non ha build né dipendenze a runtime).
// Regole: durate tra 150 e 240 ms, una sola curva (quella di iOS per gli elementi che arrivano), nessuna animazione continua.

export const CURVA = 'cubic-bezier(0.2, 0.9, 0.3, 1)';
export const CURVA_ESCE = 'cubic-bezier(0.4, 0, 1, 1)';
export const DURATA = 220;

export const riduci = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Anima un elemento (Web Animations API). Restituisce l'animazione o null (movimento ridotto, browser senza supporto).
export function anima(el, keyframes, opts = {}) {
  if (!el?.animate || riduci()) return null;
  try { return el.animate(keyframes, { duration: DURATA, easing: CURVA, ...opts }); } catch { return null; }
}

// Fine di un'animazione come promessa (subito se non c'è animazione).
export const fine = (a) => (a ? a.finished.catch(() => {}) : Promise.resolve());

// Entrata di una schermata: «avanti» arriva da destra, «indietro» da sinistra, «scheda» (cambio di sezione) in dissolvenza.
// Si anima solo la schermata nuova: la vecchia è già stata tolta (mai due copie della stessa pagina nel documento).
export function entraPagina(el, verso) {
  if (verso === 'avanti') return anima(el, [{ transform: 'translateX(48px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 240 });
  if (verso === 'indietro') return anima(el, [{ transform: 'translateX(-40px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 240 });
  return anima(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
}

// Le animazioni d'ingresso dei grafici e degli anelli partono solo quando si arriva su una schermata, non a ogni
// aggiornamento della stessa (per esempio dopo aver chiuso un suggerimento).
let entrataAl = 0;
export const segnaEntrata = () => { entrataAl = globalThis.performance?.now?.() ?? Date.now(); };
export const inEntrata = () => !riduci() && (globalThis.performance?.now?.() ?? Date.now()) - entrataAl < 900;

// FLIP: elementi con `data-flip` che cambiano posto dopo `cambia()` scivolano dalla posizione vecchia alla nuova;
// quelli nuovi compaiono. Funziona anche se `cambia()` ricostruisce il DOM (gli elementi si riconoscono dalla chiave).
export function flip(radice, cambia) {
  if (riduci() || !radice) { cambia(); return; }
  const prima = new Map([...radice.querySelectorAll('[data-flip]')].map((n) => [n.dataset.flip, n.getBoundingClientRect()]));
  cambia();
  for (const n of radice.querySelectorAll('[data-flip]')) {
    const r = n.getBoundingClientRect();
    const p = prima.get(n.dataset.flip);
    if (!p) { anima(n, [{ opacity: 0, transform: 'scale(0.97)' }, { opacity: 1, transform: 'none' }], { duration: 200 }); continue; }
    const dy = p.top - r.top;
    const dx = p.left - r.left;
    if (Math.abs(dy) < 1 && Math.abs(dx) < 1) continue;
    anima(n, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 240 });
  }
}

// Comparsa di un elemento appena aggiunto (una serie, una riga).
export const compare = (el) => anima(el, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 200 });

// Piccolo «rimbalzo» di conferma (serie fatta).
export const conferma = (el) => anima(el, [{ transform: 'scale(0.6)' }, { transform: 'scale(1.18)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });

// ---- Feedback tattile, solo dove esiste davvero.
// Android e altri: navigator.vibrate. iPhone: Safari non ha vibrate; da iOS 18 l'interruttore nativo
// (<input type="checkbox" switch>) dà un leggero tocco quando cambia, e funziona solo dentro un gesto dell'utente.
// Lo si usa nascosto fuori da #app (che diventa inerte con i pannelli aperti). Se non è supportato non succede nulla.
let interruttore = null;
// La vibrazione è permessa solo dopo che l'utente ha toccato la pagina: prima il browser la blocca (e lo segnala).
export function vibra(schema) {
  try {
    if (typeof navigator.vibrate !== 'function') return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    navigator.vibrate(schema);
  } catch { /* nessuna vibrazione: non importa */ }
}
export function tocco(forza = 'leggero') {
  try {
    if (typeof navigator.vibrate === 'function' && !/iPhone|iPad|iPod/.test(navigator.userAgent)) { vibra(forza === 'forte' ? [12, 40, 12] : 10); return; }
    if (!/iPhone|iPad|iPod/.test(navigator.userAgent || '')) return;
    if (!interruttore) {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      interruttore = document.createElement('label');
      interruttore.setAttribute('aria-hidden', 'true');
      interruttore.className = 'tocco';
      interruttore.append(input);
      document.body.append(interruttore);
    }
    interruttore.click();
  } catch { /* il feedback tattile è un di più: se non c'è, l'app funziona lo stesso */ }
}
