// Componenti dell'interfaccia, ispirati ai controlli di iOS. I testi dell'utente passano sempre da
// textContent (h); l'unico HTML statico è quello delle icone.
import { h, append, clear } from './dom.js';
import { anima, fine, gel, riduci, MOLLE, CURVA, CURVA_ESCE } from './movimento.js';

// Icone a tratto (24×24): percorsi statici, mai dati dell'utente.
const ICONE = {
  oggi: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.6"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  schede: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  progressi: '<path d="M5 20v-7M10 20V5M15 20v-10M20 20V8"/>',
  profilo: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>',
  indietro: '<path d="M15 5l-7 7 7 7"/>',
  avanti: '<path d="M9 5l7 7-7 7"/>',
  piu: '<path d="M12 5v14M5 12h14"/>',
  righe: '<path d="M5 9h14M5 15h14"/>',
  menu: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  spunta: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chiudi: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  pausa: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  video: '<rect x="3" y="5.5" width="18" height="13" rx="3.5"/><path d="M10 9.5v5l4.5-2.5z"/>',
  su: '<path d="M6 14.5l6-6 6 6"/>',
  meno: '<path d="M6 12h12"/>',
  giu: '<path d="M6 9.5l6 6 6-6"/>',
  cestino: '<path d="M4.5 7h15M10 7V4.5h4V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  matita: '<path d="M4 20l1-4.5L15.5 5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5"/>',
  scarica: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  carica: '<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>',
  copia: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  // Dx e Sx: valori separati (frecce che si allontanano dal centro) o uguali (frecce che si incontrano)
  dividi: '<path d="M12 4v16M8.5 12H3M5.5 9 2.5 12l3 3M15.5 12H21M18.5 9l3 3-3 3"/>',
  unisci: '<path d="M12 4v16M2.5 12H9M6 9l3 3-3 3M21.5 12H15M18 9l-3 3 3 3"/>',
  scambia: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  salta: '<path d="M5 5.5l9 6.5-9 6.5zM17.5 5.5v13"/>',
  disco: '<ellipse cx="12" cy="12.5" rx="9" ry="4.8"/><ellipse cx="12" cy="11.3" rx="4.8" ry="2"/>',
  trofeo: '<path d="M8 4h8v4.5a4 4 0 0 1-8 0z"/><path d="M8 6H5.2a3 3 0 0 0 2.9 4M16 6h2.8a3 3 0 0 1-2.9 4M12 12.5v3.5M8.5 20.5h7M9.5 16h5v4.5h-5z"/>',
  partita: '<path d="M5.5 21V3.5M5.5 4h12l-2.5 4.5 2.5 4.5h-12"/>',
  luna: '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z"/>',
  cronometro: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 10v3.5l2.5 2M9.5 2.5h5M12 2.5V6M18.5 6.5l1.3-1.3"/>',
  stella: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
  lampadina: '<path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2v.5h5V16c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
  attenzione: '<path d="M12 3.8l9 15.7H3z"/><path d="M12 10v4.3M12 17.2v.1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
  regola: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  archivio: '<rect x="3" y="4" width="18" height="4.5" rx="1.5"/><path d="M4.5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V8.5M10 12.5h4"/>',
  riscalda: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M5.6 18.4l1.5-1.5M16.9 7.1l1.5-1.5"/>',
  fiamma: '<path d="M12 21c3.9 0 6.8-2.6 6.8-6.3 0-3.2-2.3-5.3-3.8-7.2-.4 2-1.5 3.2-2.9 3.4.5-2.9-.9-5.8-3.9-7.4.3 3.2-2.9 5.5-2.9 9.2C5.3 18.4 8.1 21 12 21z"/>',
  tendenza: '<path d="M3.5 17l5.5-5.5 4 4 7.5-7.5M15 8h5.5v5.5"/>',
  medaglia: '<circle cx="12" cy="15" r="5.2"/><path d="M8.6 3h6.8l-2.2 7.2M10.8 10.2L8.6 3M12 13v4"/>',
  sposta: '<path d="M4.5 12h15M13.5 6l6 6-6 6"/>',
  ripristina: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  suono: '<path d="M4 9.5v5h3.5l5 4v-13l-5 4zM16 8.8a4.6 4.6 0 0 1 0 6.4M18.6 6.3a8.2 8.2 0 0 1 0 11.4"/>',
  luogo: '<path d="M12 21s-7-6.1-7-11.4a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.6" r="2.4"/>',
  orologio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.3 2"/>',
  lista: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6v.1M4.5 12v.1M4.5 18v.1"/>',
  cerca: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  anelli: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/>',
  cuore: '<path d="M12 20s-7.5-4.4-7.5-10A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7.5 3c0 5.6-7.5 10-7.5 10z"/>',
  esci: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 16l4-4-4-4M14 12H4"/>',
  // categorie degli esercizi: un simbolo per significato (salti, core, prevenzione non riusano icone di altre funzioni)
  salto: '<path d="M4 20.5h16M12 16.5V4M7.5 8.5 12 4l4.5 4.5"/>',
  core: '<rect x="7" y="3.5" width="10" height="17" rx="4"/><path d="M7 9.2h10M7 14.8h10M12 3.5v17"/>',
  scudo: '<path d="M12 3.5 5 6.2v5.3c0 4.4 3 7.8 7 9 4-1.2 7-4.6 7-9V6.2z"/><path d="m9 12 2.2 2.2L15.3 10"/>',
  // orologio da polso (dati dell'orologio): diverso dall'orologio dei promemoria e dal cuore del diario
  corsa: '<path d="M3.5 17V9.2l3.4-1.4 1.7 2.7 2.4-.8-.8-2.3 2.6-1.1 2.5 4.4 4.2 1.1a2.8 2.8 0 0 1 2 2.7V17z"/><path d="M3.5 20h17M11.6 12.2l1.4-.5M12.9 14.4l1.4-.5"/>',
  polso: '<rect x="6.5" y="7" width="11" height="10" rx="3"/><path d="M9 7l.7-3.5h4.6L15 7M9 17l.7 3.5h4.6L15 17M12 10v2.3l1.5 1"/>',
};

export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONE[name] || ''}</svg>`;
  return span.firstChild;
}

export function tile(name, tint = 't-gray', lg = false) {
  return h('span', { class: `tile ${tint}${lg ? ' lg' : ''}`, 'aria-hidden': 'true' }, icon(name));
}

const layer = () => document.getElementById('layer');

// ---- Avvisi brevi, con azione facoltativa (per esempio «Annulla» dopo una cancellazione)
let toastTimer;
// `soloQui`: l'avviso riguarda solo questa schermata (per esempio «Annulla» su una serie) e sparisce cambiando schermata.
export function toast(msg, { action, duration = 3200, soloQui = false } = {}) {
  const L = layer();
  L.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = h('div', { class: 'toast', role: 'status', 'data-solo-qui': soloQui ? '1' : null }, h('span', null, msg),
    action ? h('button', { onClick: () => { t.remove(); action.fn(); } }, action.label) : null);
  L.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), action ? Math.max(duration, 5000) : duration);
}

// ---- Pannello a comparsa dal basso. `build(close, cancel)` restituisce il contenuto.
// `close(risultato)` chiude subito; `cancel()` è il «Annulla» dell'utente: con `guard: true`, se nel pannello è stato
// modificato qualcosa (campo scritto o scelta toccata), chiede conferma prima di scartare le modifiche. Vale anche per
// il tocco sullo sfondo e per il tasto Esc, così un clic accidentale non fa perdere ciò che si è scritto.
// Accessibilità: il resto dell'app è inerte finché il pannello è aperto, Tab resta dentro il pannello, Esc lo chiude
// (solo quello in primo piano) e alla chiusura il fuoco torna dov'era.
const sheetStack = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const visibleFocusables = (root) => [...root.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === document.activeElement);

// Cambiando schermata (tasto «indietro» di Safari, gesto di sistema) i pannelli della schermata precedente si chiudono, tranne quelli
// con modifiche non salvate: quelli restano aperti e chiedono prima di scartare. Restituisce quanti ne restano.
export function chiudiPannelli() {
  for (const en of [...sheetStack].reverse()) if (!en.domanda) en.chiudi(); // una domanda aperta aspetta la sua risposta
  return sheetStack.length;
}
export const pannelliAperti = () => sheetStack.length;
// Come chiudiPannelli, ma per i pannelli con modifiche non salvate chiede all'utente (una volta per pannello, dall'alto):
// «Scarta» li chiude, «Continua a modificare» li lascia aperti. Restituisce true solo se alla fine non resta nessun pannello.
export async function chiudiPannelliConConferma() {
  for (const en of [...sheetStack].reverse()) {
    if (!sheetStack.includes(en)) continue;
    // una domanda già aperta (per esempio «Scartare le modifiche?» dopo Esc): vale la sua risposta, non se ne fa un'altra
    if (en.domanda) { if (!(await en.chiusa)) return false; continue; }
    if (!(await en.annulla())) return false;
  }
  return sheetStack.length === 0;
}

export function openSheet(build, { onClose, label, guard = false, domanda = false, classe = '' } = {}) {
  const L = layer();
  const scrim = h('div', { class: 'scrim' });
  // `sh` porta l'aspetto; `sheet` dice che il pannello è aperto (alla chiusura si toglie subito, mentre scende)
  const sheet = h('div', { class: `sheet sh${classe ? ` ${classe}` : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label || null }, h('div', { class: 'grab', 'aria-hidden': 'true' }));
  const previous = document.activeElement;
  const daTastiera = !!previous?.matches?.(':focus-visible'); // chi usa la tastiera ritrova l'anello del fuoco, chi tocca no
  // chiudi(): chiude solo se non ci sono modifiche da perdere. annulla(): come il «Annulla» dell'utente (chiede se serve);
  // entrambe dicono se il pannello è stato chiuso.
  // `domanda`: una conferma (askConfirm). Non si chiude mai da sola cambiando schermata: si aspetta la risposta (`chiusa`).
  let rispondi = null;
  const entry = { sheet, domanda, chiusa: new Promise((r) => { rispondi = r; }), chiudi: () => (guard && dirty ? false : (close(), true)), annulla: () => cancel() };
  let closed = false;
  let dirty = false;
  let pulisciGesti = null;
  const close = (result) => {
    if (closed) return;
    closed = true;
    pulisciGesti?.();
    // Il pannello smette subito di essere un pannello aperto (niente doppioni se se ne apre un altro), poi scende.
    sheet.classList.remove('sheet');
    sheet.removeAttribute('role');
    sheet.removeAttribute('aria-modal');
    sheet.inert = true;
    scrim.classList.add('out');
    const da = sheet.style.transform || 'translateY(0)';
    const a = anima(sheet, [{ transform: da }, { transform: 'translateY(calc(100% + 60px))' }], { duration: 220, easing: CURVA_ESCE, fill: 'forwards' });
    anima(scrim, [{ opacity: getComputedStyle(scrim).opacity }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
    fine(a).then(() => { scrim.remove(); sheet.remove(); });
    document.removeEventListener('keydown', onKey);
    const i = sheetStack.indexOf(entry);
    if (i >= 0) sheetStack.splice(i, 1);
    if (!sheetStack.length) document.getElementById('app')?.removeAttribute('inert');
    previous?.focus?.({ preventScroll: true, focusVisible: daTastiera });
    onClose?.(result);
    rispondi(result === true);
  };
  // Una sola richiesta di conferma alla volta: Esc ripetuto, tocco sullo sfondo e cambio di schermata non ne aprono due.
  let chiedendo = null;
  const cancel = async () => {
    if (closed) return true;
    if (guard && dirty) {
      if (!chiedendo) chiedendo = askConfirm({ title: 'Scartare le modifiche?', text: 'Quello che hai scritto in questa finestra andrà perso.', ok: 'Scarta', cancel: 'Continua a modificare', danger: true });
      const attesa = chiedendo;
      const ok = await attesa;
      if (chiedendo === attesa) chiedendo = null;
      if (!ok) return false;
    }
    close();
    return true;
  };
  const onKey = (e) => {
    if (sheetStack[sheetStack.length - 1] !== entry) return;
    if (e.key === 'Escape') { e.preventDefault(); cancel(); return; }
    if (e.key === 'Tab') {
      const f = visibleFocusables(sheet);
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !sheet.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !sheet.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  };
  if (guard) {
    const mark = () => { dirty = true; };
    sheet.addEventListener('input', mark);
    sheet.addEventListener('change', mark);
    sheet.addEventListener('click', (e) => { if (e.target.closest?.('[aria-pressed]')) mark(); });
  }
  document.addEventListener('keydown', onKey);
  // Un doppio tocco sul pulsante che ha aperto il pannello arriva sullo sfondo appena comparso: non deve richiuderlo.
  const apertoAl = globalThis.performance?.now?.() ?? Date.now();
  scrim.addEventListener('click', () => { if ((globalThis.performance?.now?.() ?? Date.now()) - apertoAl < 350) return; cancel(); });
  pulisciGesti = trascinabile(sheet, scrim, {
    chiudi: () => { if (guard && dirty) return false; close(); return true; },
    annulla: () => cancel(),
  });
  append(sheet, [build(close, cancel)]);
  L.append(scrim, sheet);
  sheetStack.push(entry);
  document.getElementById('app')?.setAttribute('inert', '');
  const first = sheet.querySelector('[autofocus]') || sheet.querySelector('button, a, input, select, textarea');
  first?.focus?.({ preventScroll: true });
  return close;
}

// Trascinare verso il basso chiude il pannello, come su iPhone: dalla maniglia o dalla barra in alto, oppure dal
// contenuto quando è già in cima. Non parte mai da campi, menu, contatori e grafici (lì il dito serve ad altro).
// Verso l'alto il pannello resiste (effetto elastico). Se ci sono modifiche non salvate, il pannello torna su e chiede.
function trascinabile(sheet, scrim, { chiudi, annulla }) {
  let st = null;
  const puo = (t) => !t.closest('input, select, textarea, .stepper, .chart, .chips, .segmented, [role="slider"]') && (!!t.closest('.grab, .sheet-bar') || sheet.scrollTop <= 0);
  const inizia = (y, t) => { st = puo(t) ? { y0: y, y, t: performance.now(), vt: performance.now(), vy: y, v: 0, dy: 0, attivo: false } : null; };
  const muovi = (y) => {
    if (!st) return false;
    const dy = y - st.y0;
    if (!st.attivo) {
      if (dy < -6) { st = null; return false; } // verso l'alto: è lo scorrimento del contenuto
      if (dy < 6) return false;
      st.attivo = true;
      // se il pannello sta ancora entrando, l'animazione d'entrata finisce subito: altrimenti coprirebbe la posizione del dito
      // e il pannello, invece di seguirlo, salterebbe alla fine dell'animazione
      sheet.getAnimations?.().forEach((a) => a.finish());
    }
    // velocità su intervalli di almeno 16 ms: eventi ravvicinati darebbero valori assurdi
    const now = performance.now();
    if (now - st.vt >= 16) { st.v = (y - st.vy) / (now - st.vt); st.vy = y; st.vt = now; }
    st.dy = dy > 0 ? dy : -Math.sqrt(-dy) * 2;
    sheet.style.transform = `translateY(${st.dy}px)`;
    scrim.style.opacity = String(Math.max(0.2, 1 - st.dy / Math.max(1, sheet.offsetHeight)));
    return true;
  };
  const torna = () => {
    const da = sheet.style.transform;
    sheet.style.transform = '';
    scrim.style.opacity = '';
    anima(sheet, [{ transform: da || 'none' }, { transform: 'none' }], { duration: 240, easing: CURVA });
  };
  const termina = () => {
    if (!st?.attivo) { st = null; return; }
    const { dy, v } = st;
    st = null;
    if (dy > Math.min(160, sheet.offsetHeight * 0.3) || (v > 0.6 && dy > 50)) {
      if (!chiudi()) { torna(); annulla(); }
      return;
    }
    torna();
  };
  // Un gesto interrotto non è un dito alzato: il sistema lo ha annullato (touchcancel/pointercancel: una chiamata, il centro di
  // controllo, un gesto di sistema) oppure è arrivato un secondo dito (zoom, appoggio del palmo). Il pannello torna al suo posto,
  // non si chiude mai, e lo stato del gesto si azzera: il gesto successivo parte da zero.
  const interrompi = () => { const attivo = st?.attivo; st = null; if (attivo) torna(); };
  sheet.addEventListener('touchstart', (e) => { if (e.touches.length === 1) inizia(e.touches[0].clientY, e.target); else interrompi(); }, { passive: true });
  sheet.addEventListener('touchmove', (e) => { if (e.touches.length === 1 && muovi(e.touches[0].clientY)) e.preventDefault(); }, { passive: false });
  sheet.addEventListener('touchend', (e) => { if (!e.touches.length) termina(); }); // con un secondo dito ancora a contatto non si conclude nulla
  sheet.addEventListener('touchcancel', interrompi);
  // con il mouse o la penna (computer, prove automatiche): stesso comportamento, con gli ascoltatori sul documento
  // tolti sempre: al rilascio, all'annullamento e se il pannello si chiude mentre si trascina.
  let pulisciPuntatore = null;
  sheet.addEventListener('pointerdown', (e) => {
    if ((e.pointerType !== 'mouse' && e.pointerType !== 'pen') || e.button !== 0) return;
    pulisciPuntatore?.();
    inizia(e.clientY, e.target);
    const mv = (ev) => { if (muovi(ev.clientY)) ev.preventDefault(); };
    const via = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', su); document.removeEventListener('pointercancel', canc); pulisciPuntatore = null; };
    const su = () => { via(); termina(); };
    const canc = () => { via(); interrompi(); };
    document.addEventListener('pointermove', mv);
    document.addEventListener('pointerup', su);
    document.addEventListener('pointercancel', canc);
    pulisciPuntatore = () => { via(); st = null; };
  });
  return () => pulisciPuntatore?.();
}

// Intestazione dei pannelli-modulo: Annulla · titolo · Fine (come iOS).
// `onClose`: il pannello si consulta e basta. La ✕ è neutra: il pulsante pieno si usa solo quando c'è qualcosa da confermare.
export function sheetBar(title, { onCancel, onDone, onClose, doneLabel = 'Fine', cancelLabel = 'Annulla' } = {}) {
  return h('div', { class: `sheet-bar${onClose && !onDone && !onCancel ? ' consulta' : ''}` },
    onCancel ? h('button', { class: 'navbtn', style: 'justify-self:start', onClick: onCancel }, cancelLabel) : h('span'),
    h('div', { class: 'ttl' }, title),
    onDone ? h('button', { class: 'navbtn strong r', onClick: onDone }, doneLabel)
      : onClose ? h('button', { class: 'navbtn r tondo', 'aria-label': 'Chiudi', onClick: () => onClose() }, icon('chiudi')) : h('span'));
}

// ---- Conferma con pannello proprio (mai le finestre del browser). Restituisce una Promise<boolean>.
export function askConfirm({ title, text = '', ok = 'Conferma', cancel = 'Annulla', danger = false }) {
  return new Promise((resolve) => {
    let decided = false;
    openSheet(
      (close) => h('div', null,
        h('h2', null, title),
        text && h('p', { class: 'muted mb-4', style: 'line-height:1.4' }, text),
        h('div', { class: 'stack' },
          h('button', { class: `btn block ${danger ? 'danger' : 'primary'}`, onClick: () => { decided = true; resolve(true); close(true); } }, ok),
          h('button', { class: 'btn block gray', onClick: () => { decided = true; resolve(false); close(false); } }, cancel))),
      { onClose: () => { if (!decided) resolve(false); }, label: title, domanda: true },
    );
  });
}

// Scelta tra più azioni (foglio azioni di iOS). options: [{label, value, danger}]
export function chooseAction(title, options, text = '') {
  return new Promise((resolve) => {
    let decided = false;
    openSheet((close) => h('div', null,
      h('h2', null, title),
      text ? h('p', { class: 'muted mb-4' }, text) : null,
      h('div', { class: 'list' }, options.map((o) => h('button', { class: `cell${o.danger ? ' danger' : ' accent'}`, onClick: () => { decided = true; resolve(o.value); close(); } },
        o.icon ? icon(o.icon, '') : null, h('span', { class: 't grow' }, o.label)))),
      h('button', { class: 'btn block gray mt-3', onClick: () => close() }, 'Annulla')),
    { onClose: () => { if (!decided) resolve(null); }, label: title });
  });
}

let lastIO = null;
// ---- Pagina: barra di navigazione traslucida + titolo grande che si compatta scorrendo.
// (0.58.0) Le schermate principali (senza «indietro») hanno titolo grande e pulsanti sulla stessa riga: niente fascia vuota sopra il titolo.
export function page({ title, sub, eyebrow, back, actions = [], large = true }, ...children) {
  const radice = large && !back;
  const nav = h('header', { class: `nav${large ? '' : ' solid'}${radice ? ' radice' : ''}` },
    h('div', { class: 'left' }, back ? backLink(back) : null),
    h('div', { class: 'ctitle', 'aria-hidden': large ? 'true' : null }, title),
    h('div', { class: 'right' }, actions));
  const big = large ? h('div', { class: `largetitle${radice ? ` radice${[].concat(actions).filter(Boolean).length ? ' con-azioni' : ''}` : ''}` }, eyebrow ? h('div', { class: 'eyebrow-date' }, eyebrow) : null, h('h1', null, title), sub ? h('div', { class: 'sub' }, sub) : null) : null;
  const root = h('div', { class: 'page' }, nav, big, children);
  if (big && 'IntersectionObserver' in globalThis) {
    lastIO?.disconnect();
    requestAnimationFrame(() => {
      // il titolo compatto compare quando quello grande è (quasi) uscito: sotto la barra, o sotto l'area sicura se stanno sulla stessa riga
      const soglia = radice ? Math.round((parseFloat(getComputedStyle(nav).paddingTop) || 6) + 18) : 60;
      const io = new IntersectionObserver(([e]) => nav.classList.toggle('compact', !e.isIntersecting), { root: document.getElementById('view'), rootMargin: `-${soglia}px 0px 0px 0px` });
      io.observe(big.querySelector('h1'));
      lastIO = io;
    });
  }
  return root;
}

function backLink({ href, label = 'Indietro', onClick }) {
  // «Annulla» è un'azione, non un «indietro»: testo semplice, senza la freccia
  const annulla = label === 'Annulla';
  const a = h(onClick ? 'button' : 'a', { class: 'back', href: onClick ? null : href, 'aria-label': annulla ? 'Annulla' : `Indietro: ${label}`, onClick }, annulla ? null : icon('indietro'), h('span', null, label));
  return a;
}

export function navButton(content, { href, onClick, label, strong } = {}) {
  return h(href ? 'a' : 'button', { class: `navbtn${strong ? ' strong' : ''}`, href, onClick, 'aria-label': label || null }, ICONE[content] ? icon(content) : content);
}

// ---- Sezioni, liste, celle
export function section(title, { action, id, info: spiegazione } = {}, ...children) {
  // `info`: la spiegazione della sezione sta dietro una «ⓘ» accanto al titolo (testo, oppure [testo, testo…])
  const titolo = h('div', { class: 'sec-title' }, h('h2', null, title), spiegazione ? info(title, ...[].concat(spiegazione)) : null);
  return h('section', { class: 'sec', id }, title ? h('div', { class: 'sec-head' }, titolo, action || null) : null, children);
}

// ---- Spiegazioni a un tocco. Visibile: una riga al massimo; il resto (come si calcola, da dove viene, che cosa non dice) dietro una «ⓘ».
// Restano scritte solo le avvertenze che cambiano una decisione (una stima, dati che non bastano, un invito alla prudenza).
export function apriInfo(titolo, contenuto = []) {
  // (0.59.0) si chiude con la ✕ in alto come ogni pannello da consultare: prima un «Chiudi» in fondo, che nei testi lunghi restava fuori vista
  openSheet((close) => h('div', { class: 'spiegazione' }, sheetBar(titolo, { onClose: close }),
    ...contenuto.filter(Boolean).map((c) => (typeof c === 'string' ? h('p', { class: 'muted' }, c) : c))), { label: titolo });
}
export function info(titolo, ...contenuto) {
  return h('button', { class: 'info-btn', 'aria-label': `Spiegazione: ${titolo}`, onClick: () => apriInfo(titolo, contenuto) }, icon('info'));
}

export function list(...cells) {
  return h('div', { class: 'list' }, cells);
}

export function cell({ icon: ic, tint = 't-gray', title, sub, value, href, onClick, chevron, cls = '', right, bold, label, tileLg }) {
  const tag = href ? 'a' : onClick ? 'button' : 'div';
  const showChev = chevron ?? !!(href || onClick);
  return h(tag, { class: `cell${ic ? ' has-ico' : ''} ${cls}`, href, onClick, 'aria-label': label || null },
    ic ? tile(ic, tint, tileLg) : null,
    h('div', { class: 'grow' }, h('div', { class: `t${bold ? ' b' : ''}` }, title), sub ? h('div', { class: 's' }, sub) : null),
    accessori(value != null && value !== '' ? h('span', { class: 'v' }, value) : null, right || null, showChev ? icon('avanti', 'chev') : null));
}
// Valore, stato e freccia a destra stanno in un blocco solo: con testo grande su schermo stretto vanno a capo insieme,
// sotto il titolo e allineati a destra, invece di lasciare la freccia da sola su una riga.
function accessori(...parti) {
  const p = parti.filter(Boolean);
  if (!p.length) return null;
  return p.length === 1 ? p[0] : h('span', { class: 'acc' }, p);
}

// Intestazione di una card: icona, titolo (colorato secondo il tipo) e, a destra, un dato secondario (data, scheda…).
// Una sola forma per tutte le card, così titoli e allineamenti sono uguali in ogni schermata.
export function cardHead(iconName, title, { tint = '', when = null, info: spiegazione } = {}) {
  return h('div', { class: `card-h${tint ? ` ${tint}` : ''}` }, icon(iconName), h('span', null, title), spiegazione ? info(title, ...[].concat(spiegazione)) : null, when != null && when !== '' ? h('span', { class: 'when' }, when) : null);
}

// Pochi numeri che si leggono insieme (durata, sforzo, carico…) in una scheda sola, uno accanto all'altro: mai una scheda per numero.
// voci: [etichetta, valore, unità]; le voci nulle si saltano, un valore mancante si scrive «—».
export function misure(...voci) {
  return h('div', { class: 'card' }, numeri(...voci));
}
// Gli stessi numeri affiancati, da mettere dentro una card che ha già un'intestazione.
export function numeri(...voci) {
  const vere = voci.filter(Boolean);
  return h('div', { class: `misure${vere.length === 4 ? ' quattro' : ''}` }, vere.map(([k, v, u]) => h('div', null, h('div', { class: 'foot' }, k),
    h('div', { class: 'mid' }, v == null || v === '' ? '—' : v, u && v != null && v !== '' ? h('small', { class: 'muted fs-sub' }, ` ${u}`) : null))));
}

// Elenco lungo: le prime righe subito e, come ultima riga dello stesso elenco, «Tutte (n)» / «Mostra meno».
export function elencoConResto(righe, voce, primi = 3) {
  if (righe.length <= primi) return list(...righe);
  const resto = righe.slice(primi).map((r) => { r.hidden = true; return r; });
  const etichetta = h('span', { class: 't' }, `${voce} (${righe.length})`);
  const freccia = h('span', { class: 'acc' }, icon('giu', 'chev'));
  const comando = h('button', { type: 'button', class: 'cell altre', 'aria-expanded': 'false', onClick: () => {
    const apri = resto[0].hidden;
    for (const r of resto) r.hidden = !apri;
    comando.setAttribute('aria-expanded', String(apri));
    etichetta.textContent = apri ? 'Mostra meno' : `${voce} (${righe.length})`;
    freccia.replaceChildren(icon(apri ? 'su' : 'giu', 'chev'));
  } }, h('div', { class: 'grow' }, etichetta), freccia);
  return list(...righe.slice(0, primi), ...resto, comando);
}

// Parte che si apre con un tocco: una riga come le altre con la freccia, il contenuto compare sotto. Un solo modo in tutta l'app.
// `contenuto`: nodi, oppure una funzione che li prepara alla prima apertura.
export function apribile(titolo, contenuto, opzioni = {}) {
  const [riga, corpo] = rigaApribile(titolo, contenuto, opzioni);
  corpo.classList.add('apribile-corpo');
  return h('div', { class: 'apribile' }, list(riga), corpo);
}
// Più righe che si aprono nello stesso elenco: il contenuto compare subito sotto la riga toccata. voci: [titolo, contenuto, opzioni].
export const elencoApribile = (voci) => list(...voci.map(([titolo, contenuto, opzioni]) => {
  const [riga, corpo] = rigaApribile(titolo, contenuto, opzioni);
  corpo.classList.add('cell-corpo');
  return [riga, corpo];
}).flat());
function rigaApribile(titolo, contenuto, { valore, sub, icon: ic, tint, aperto = false, onCambio } = {}) {
  const corpo = h('div', { hidden: true });
  const freccia = h('span', { class: 'acc' });
  const riga = h('button', { type: 'button', class: `cell${sub ? '' : ' mono'}`, onClick: () => { mostra(corpo.hidden); onCambio?.(!corpo.hidden); } },
    ic ? tile(ic, tint) : null, h('div', { class: 'grow' }, h('div', { class: 't' }, titolo), sub ? h('div', { class: 's' }, sub) : null),
    valore != null ? h('span', { class: 'v' }, valore) : null, freccia);
  const mostra = (si) => {
    if (si && !corpo.firstChild) corpo.append(...[typeof contenuto === 'function' ? contenuto() : contenuto].flat(3).filter(Boolean));
    corpo.hidden = !si;
    riga.setAttribute('aria-expanded', String(si));
    freccia.replaceChildren(icon(si ? 'su' : 'giu', 'chev'));
  };
  mostra(aperto);
  return [riga, corpo];
}

// `spiegazione`: «ⓘ» accanto al nome del gruppo (testo, oppure [testo, testo…]), invece di una riga in più sotto l'elenco.
export const groupH = (t, spiegazione = null) => h('div', { class: `group-h${spiegazione ? ' con-info' : ''}` }, spiegazione ? h('span', null, t) : t, spiegazione ? info(t, ...[].concat(spiegazione)) : null);
// Nota sotto un gruppo: una riga breve resta scritta; una più lunga diventa «ⓘ Come si legge» che apre la spiegazione.
// `visibile: true` la lascia sempre scritta (avvertenze che non si possono nascondere); `titolo` dà il nome al pannello.
const SOGLIA_NOTA = 96;
export function groupF(t, { titolo = 'Come si legge', visibile = false } = {}) {
  if (!visibile && typeof t === 'string' && t.length > SOGLIA_NOTA) {
    return h('div', { class: 'group-f' }, h('button', { class: 'info-riga', onClick: () => apriInfo(titolo, [t]) }, icon('info'), titolo));
  }
  return h('div', { class: 'group-f' }, t);
}

// Controllo segmentato. items: [[valore, etichetta]]
// `piccolo`: per scegliere un periodo o un filtro dentro una schermata, così non sembra una seconda barra di sezioni.
export function segmented(items, current, onChange, label, { piccolo = false } = {}) {
  const box = h('div', { class: `segmented${piccolo ? ' sm' : ''}`, role: 'group', 'aria-label': label });
  const draw = (cur) => box.replaceChildren(...items.map(([v, l]) => h('button', { 'aria-pressed': String(v === cur), onClick: () => {
    const prima = piccolo ? null : posizioneScelta(box);
    draw(v); scivolaCursore(box, prima); onChange(v);
  } }, l)));
  draw(current);
  return box;
}

// Cursore di vetro dei controlli segmentati (come in Ultimate Frisbee Stats, js/31-effetti.js «postTap»): dopo il cambio di scelta
// un cursore scivola dalla scelta vecchia alla nuova con la molla «gel». Solo transform; con «Riduci movimento» nessun movimento.
const posizioneScelta = (box) => { const on = box.querySelector('[aria-pressed="true"], [aria-current="page"]'); if (!on) return null; return { x: on.getBoundingClientRect().left - box.getBoundingClientRect().left }; };
function scivolaCursore(box, prima) {
  if (!prima || riduci() || !box.isConnected) return;
  const nuovo = box.querySelector('[aria-pressed="true"], [aria-current="page"]');
  if (!nuovo) return;
  const rb = box.getBoundingClientRect(); const rn = nuovo.getBoundingClientRect();
  const x = rn.left - rb.left;
  if (Math.abs(x - prima.x) < 2) return;
  const c = h('i', { class: 'cursore-seg', 'aria-hidden': 'true', style: `left:${x}px;top:${rn.top - rb.top}px;width:${rn.width}px;height:${rn.height}px` });
  box.classList.add('scorre');
  box.append(c);
  const a = gel(c, prima.x - x);
  const via = () => { c.remove(); box.classList.remove('scorre'); };
  if (a) { a.onfinish = via; a.oncancel = via; setTimeout(via, MOLLE.gel.durata + 150); } else via();
}

export function segLinks(items) {
  return h('nav', { class: `segmented${items.length > 3 ? ' molte' : ''}`, 'aria-label': 'Sezioni' }, items.map(([href, l, cur]) => h('a', { href, 'aria-current': cur ? 'page' : null }, l)));
}

export function switchEl(checked, onChange, label) {
  const input = h('input', { type: 'checkbox', role: 'switch', checked, 'aria-label': label, onChange: (e) => onChange(e.target.checked) });
  return h('span', { class: 'switch' }, input, h('span'));
}

// ---- Righe con un comando a destra (impostazioni e pannelli): etichetta a sinistra, una riga di aiuto se serve, il resto dietro «ⓘ».
export function riga(etichetta, controllo, { sub, spiega } = {}) {
  return h('div', { class: 'cell con-controllo' }, h('div', { class: 'grow' },
    h('div', { class: 't' }, h('span', null, etichetta), spiega ? info(etichetta, ...[].concat(spiega)) : null),
    sub ? h('div', { class: 's' }, sub) : null), controllo);
}
export const rigaInterruttore = (etichetta, valore, onChange, opzioni) => riga(etichetta, switchEl(!!valore, onChange, etichetta), opzioni);

// Lo sforzo da 1 a 10 (RPE) di una seduta o di un'attività: la stessa domanda, gli stessi estremi e la stessa spiegazione ovunque (0.59.0: erano
// quattro versioni diverse). Un secondo tocco toglie il valore: è sempre facoltativo.
export function scalaSforzo({ titolo = 'Quanto è stata dura?', valore = null, nome = 'Sforzo percepito da 1 a 10', onChange }) {
  let v = valore;
  const griglia = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': nome });
  const disegna = () => griglia.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => h('button', { type: 'button', 'aria-pressed': String(v === n), onClick: () => { v = v === n ? null : n; onChange(v); disegna(); } }, String(n))));
  disegna();
  return h('div', { class: 'scala' },
    h('div', { class: 'scala-h' }, h('span', { class: 'sec-title' }, titolo, info(titolo, 'Da 1 (facilissima) a 10 (il massimo che potevi dare), pensando a tutto l\'allenamento. È facoltativo.', 'Con sforzo e durata l\'app calcola il carico (RPE × minuti). Se non li sai lasciali vuoti: non viene stimato nulla.')),
      h('span', { class: 'foot' }, '1 facile · 10 massima')), griglia);
}

// Un tempo breve come si legge in seduta («45″», «1′30», «3′») e come si scrive: secondi, oppure minuti e secondi («1:30»).
export const tempoBreve = (s) => (s == null ? '' : s < 60 ? `${s}″` : `${Math.floor(s / 60)}′${s % 60 ? String(s % 60).padStart(2, '0') : ''}`);
export const leggiTempo = (t) => { const m = /^(\d+)\s*[:′'.]\s*(\d{0,2})$/.exec(t); return t === '' ? null : m ? Number(m[1]) * 60 + Number(m[2] || 0) : Number(t.replace(/[″"s]\s*$/, '')); };

// Un numero con «−» e «+» (editor delle schede, durata di una seduta): si cambia con un tocco, o si scrive toccando il numero.
// `mostra` e `leggi` servono quando ciò che si legge non è il numero nudo (1′30 al posto di 90). `imposta(v)` aggiorna solo il campo.
export function numeroStepper(etichetta, { valore = null, passo = 1, min = 0, max = 9999, mostra = (v) => (v == null ? '' : String(v).replace('.', ',')), leggi, decimali = false, vuoto = '—', nome = etichetta, onChange }) {
  let v = valore;
  const campo = h('input', { type: 'text', inputmode: decimali ? 'decimal' : 'numeric', class: 'num', 'aria-label': nome, placeholder: vuoto,
    onFocus: () => { if (leggi) campo.value = v ?? ''; campo.select?.(); }, // un tempo si legge «1′30» e si scrive in secondi
    onInput: (e) => {
      const t = e.target.value.trim();
      const n = leggi ? leggi(t) : t === '' ? null : Number(t.replace(',', '.'));
      v = n; onChange(v); stato();
    },
    onBlur: () => { if (!Number.isNaN(v)) campo.value = mostra(v); } });
  const muovi = (d) => { const base = Number(v) || 0; v = Math.min(max, Math.max(min, Math.round((base + d) * 100) / 100)); campo.value = mostra(v); onChange(v, true); stato(); };
  const meno = h('button', { type: 'button', 'aria-label': `Diminuisci: ${etichetta}`, onClick: () => muovi(-passo) }, '−');
  const piu = h('button', { type: 'button', 'aria-label': `Aumenta: ${etichetta}`, onClick: () => muovi(passo) }, '+');
  const stato = () => { meno.disabled = v != null && v <= min; piu.disabled = v != null && v >= max; };
  const el = h('span', { class: 'contatore' }, meno, campo, piu);
  el.imposta = (n) => { v = n; campo.value = mostra(v); stato(); };
  el.imposta(valore);
  return el;
}
export function rigaNumero(etichetta, opzioni) {
  const contatore = numeroStepper(etichetta, opzioni);
  const el = riga(etichetta, contatore, opzioni);
  el.imposta = contatore.imposta;
  return el;
}

const STATO_LABEL = {
  completata: 'Completata', parziale: 'Parziale', saltata: 'Saltata', in_corso: 'In corso', annullata: 'Annullata', spostata: 'Spostata',
  programmata: 'In programma', non_registrata: 'Senza esito',
  programmato: 'In programma', svolto: 'Svolto', saltato: 'Saltato', annullato: 'Annullato',
};
export const statoLabel = (s) => STATO_LABEL[s] || s;

export function badge(status, text) {
  return h('span', { class: `status ${status}` }, h('i', { 'aria-hidden': 'true' }), text || statoLabel(status));
}

// ---- Stati vuoti e caricamento
export function empty(iconName, title, text, ...actions) {
  return h('div', { class: 'card empty' }, h('div', { class: 'ebadge' }, icon(iconName)), h('h2', null, title), h('p', null, text),
    actions.length ? h('div', { class: 'stack mt-4' }, actions) : null);
}

export function skeleton(n = 3) {
  const w = h('div', { class: 'page', 'aria-busy': 'true', 'aria-label': 'Caricamento' }, h('div', { style: 'height:calc(var(--sat) + 70px)' }));
  for (let i = 0; i < n; i++) w.append(h('div', { class: 'skeleton' }));
  return w;
}

export function notice(kind, text, ...rest) {
  const ic = { warn: 'attenzione', danger: 'attenzione', info: 'info' }[kind] || 'info';
  // (0.44.0) un avviso informativo che ha già la sua ⓘ non ripete l'icona «info» a sinistra: due «i» nella stessa riga confondono
  const conInfo = kind === 'info' && rest.flat(Infinity).some((x) => x?.classList?.contains('info-btn'));
  return h('div', { class: `notice ${kind}${conInfo ? ' senza-icona' : ''}`, role: kind === 'danger' ? 'alert' : null }, conInfo ? null : icon(ic), h('div', { class: 'grow' }, text, rest));
}

export { h, append, clear };
