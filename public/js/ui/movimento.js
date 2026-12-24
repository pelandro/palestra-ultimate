// Movimento dell'interfaccia: animazioni brevi, interrompibili e sempre spente con «Riduci movimento».
// Nessuna libreria: CSS e Web Animations API bastano (l'app non ha build né dipendenze a runtime).
// Regole: durate tra 150 e 240 ms, una sola curva (quella di iOS per gli elementi che arrivano), nessuna animazione continua.
import { toccoNativo } from './piattaforma.js';

export const CURVA = 'cubic-bezier(0.2, 0.9, 0.3, 1)';
export const CURVA_ESCE = 'cubic-bezier(0.4, 0, 1, 1)';
export const DURATA = 220;

export const riduci = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Anima un elemento (Web Animations API). Restituisce l'animazione o null (movimento ridotto, browser senza supporto).
export function anima(el, keyframes, opts = {}) {
  if (!el?.animate || riduci()) return null;
  try { return el.animate(keyframes, { duration: DURATA, easing: CURVA, ...opts }); } catch { return null; }
}

// ---- Molle stile iOS (come SwiftUI: «response» e «dampingFraction»), riprese da Ultimate Frisbee Stats (js/02-molle-ios.js).
// Si simula una molla smorzata e se ne ricava una curva `linear(…)` di CSS: il movimento fa quasi tutto nei primi 150 ms e poi si
// assesta, come in iOS. Dove `linear()` non c'è, una cubic-bezier simile. Le usano la barra delle schede, il cursore dei controlli
// segmentati e i pannelli (variabili --spr-*, scritte da installaMolle all'avvio).
function molla(risposta, smorzamento) {
  const k = (2 * Math.PI / risposta) ** 2; const c = 4 * Math.PI * smorzamento / risposta; const w0 = Math.sqrt(k); const z = c / (2 * w0); const wd = w0 * Math.sqrt(Math.max(1e-6, 1 - z * z));
  const x = (t) => (z < 1 ? 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + (z * w0 / wd) * Math.sin(wd * t)) : 1 - (1 + w0 * t) * Math.exp(-w0 * t));
  let fineT = 0;
  for (let t = 0; t < 3; t += 0.004) if (Math.abs(x(t) - 1) > 0.0025) fineT = t;
  fineT = Math.max(0.2, fineT + 0.004);
  const n = Math.min(70, Math.max(26, Math.round(fineT * 64))); const punti = [];
  for (let i = 0; i <= n; i++) punti.push(+x((fineT * i) / n).toFixed(4));
  punti[n] = 1;
  return { easing: `linear(${punti.join(', ')})`, durata: Math.round(fineT * 1000) };
}
const conLinear = (() => { try { return !!globalThis.CSS?.supports?.('transition-timing-function', 'linear(0, 0.5, 1)'); } catch { return false; } })();
const RISERVA = { morbida: 'cubic-bezier(0.25, 0.8, 0.3, 1)', rimbalzo: 'cubic-bezier(0.3, 1.3, 0.45, 1)', pannello: 'cubic-bezier(0.22, 1.06, 0.36, 1)', gel: 'cubic-bezier(0.3, 1.42, 0.45, 1)' };
const BASE = { morbida: molla(0.26, 1), rimbalzo: molla(0.3, 0.72), pannello: molla(0.3, 0.88), gel: molla(0.36, 0.66) };
export const MOLLE = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, conLinear ? v : { easing: RISERVA[k], durata: Math.min(360, v.durata) }]));
export function installaMolle() {
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries(MOLLE)) { r.setProperty(`--spr-${k}`, v.easing); r.setProperty(`--spr-${k}-d`, `${v.durata}ms`); }
}

// Scivolamento «gel» (barra delle schede, cursore dei controlli segmentati): l'elemento parte da `dx` px di distanza, a metà corsa
// si allunga nel verso del movimento e si schiaccia un poco, poi si assesta con la molla. Solo transform: niente ricalcolo del layout.
export function gel(el, dx) {
  if (!dx) return null;
  const allunga = Math.min(1.22, 1 + Math.abs(dx) / 400);
  return anima(el, [
    { transform: `translateX(${dx}px)` },
    { transform: `translateX(${dx * 0.38}px) scale(${allunga.toFixed(3)}, 0.88)`, offset: 0.38 },
    { transform: 'none' },
  ], { duration: MOLLE.gel.durata, easing: MOLLE.gel.easing });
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
    if (toccoNativo('successo')) return; // app nativa: vibrazione di sistema (recupero finito)
    if (typeof navigator.vibrate !== 'function') return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    navigator.vibrate(schema);
  } catch { /* nessuna vibrazione: non importa */ }
}
// Tre segnali diversi, da riconoscere senza guardare: serie fatta (un colpo), recupero finito (due), record (una sequenza).
export function segnale(tipo) {
  if (tipo === 'record') {
    if (toccoNativo('successo')) setTimeout(() => toccoNativo('forte'), 250); else vibraSchema([30, 60, 30, 60, 160]);
  } else if (tipo === 'recupero') {
    if (!toccoNativo('avviso')) vibraSchema([120, 80, 120]);
  } else tocco('forte');
}
function vibraSchema(schema) {
  try {
    if (typeof navigator.vibrate === 'function' && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(schema);
  } catch { /* nessuna vibrazione: non importa */ }
}
export function tocco(forza = 'leggero') {
  try {
    if (toccoNativo(forza === 'forte' ? 'medio' : 'leggero')) return; // app nativa: feedback tattile di sistema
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
