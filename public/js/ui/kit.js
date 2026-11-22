import { h, append, clear } from './dom.js';

// Icone a tratto: percorsi statici, mai dati dell'utente.
const ICONE = {
  oggi: '<path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  schede: '<path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/>',
  progressi: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  profilo: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  indietro: '<path d="M15 5l-7 7 7 7"/>',
  avanti: '<path d="M9 5l7 7-7 7"/>',
  piu: '<path d="M12 5v14M5 12h14"/>',
  menu: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  spunta: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chiudi: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  video: '<rect x="3" y="5.5" width="18" height="13" rx="3.5"/><path d="M10 9.5v5l4.5-2.5z"/>',
  su: '<path d="M6 14l6-6 6 6"/>',
  giu: '<path d="M6 10l6 6 6-6"/>',
  cestino: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  matita: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  scarica: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  carica: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  copia: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
  scambia: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  salta: '<path d="M5 5l9 7-9 7zM17 5v14"/>',
  attrezzo: '<path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/>',
};

export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.style.display = 'contents';
  span.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONE[name] || ''}</svg>`;
  return span.firstChild;
}

const layer = () => document.getElementById('layer');

// ---- Avvisi brevi
let toastTimer;
export function toast(msg) {
  const L = layer();
  L.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  L.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2600);
}

// ---- Pannello a comparsa dal basso. `build(close)` restituisce il contenuto.
export function openSheet(build, { onClose } = {}) {
  const L = layer();
  const scrim = h('div', { class: 'scrim' });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'grab' }));
  const previous = document.activeElement;
  let closed = false;
  const close = (result) => {
    if (closed) return;
    closed = true;
    scrim.remove();
    sheet.remove();
    document.removeEventListener('keydown', onKey);
    previous?.focus?.();
    onClose?.(result);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  scrim.addEventListener('click', () => close());
  append(sheet, [build(close)]);
  L.append(scrim, sheet);
  sheet.querySelector('input,textarea,select,button')?.focus?.({ preventScroll: true });
  return close;
}

// ---- Conferma con pannello proprio (mai le finestre del browser). Restituisce una Promise<boolean>.
export function askConfirm({ title, text = '', ok = 'Conferma', cancel = 'Annulla', danger = false }) {
  return new Promise((resolve) => {
    let decided = false;
    openSheet(
      (close) => h('div', null,
        h('h2', null, title),
        text && h('p', { class: 'muted', style: 'margin-bottom:16px' }, text),
        h('div', { class: 'row' },
          h('button', { class: 'btn ghost grow', onClick: () => { decided = true; resolve(false); close(); } }, cancel),
          h('button', { class: `btn grow ${danger ? 'danger' : 'primary'}`, onClick: () => { decided = true; resolve(true); close(); } }, ok),
        ),
      ),
      { onClose: () => { if (!decided) resolve(false); } },
    );
  });
}

// ---- Stati vuoti, caricamento, intestazione di schermata
export function empty(iconName, title, text, ...actions) {
  return h('div', { class: 'card empty' }, icon(iconName, 'icon'), h('h2', null, title), h('p', null, text), actions.length ? h('div', { class: 'stack', style: 'margin-top:16px' }, actions) : null);
}

export function skeleton(n = 3) {
  const w = h('div', { 'aria-busy': 'true', 'aria-label': 'Caricamento' });
  for (let i = 0; i < n; i++) w.append(h('div', { class: 'skeleton' }));
  return w;
}

export function topBar(title, { back, sub, actions = [] } = {}) {
  return h('header', { class: 'top' },
    back ? h('button', { class: 'back', 'aria-label': 'Indietro', onClick: () => (typeof back === 'function' ? back() : history.length > 1 ? history.back() : (location.hash = back)) }, icon('indietro')) : null,
    h('div', { class: 'grow' }, h('h1', null, title), sub ? h('div', { class: 'sub' }, sub) : null),
    actions,
  );
}

export function badge(status) {
  const labels = { completata: 'Completata', parziale: 'Parziale', saltata: 'Saltata', in_corso: 'In corso', annullata: 'Annullata', spostata: 'Spostata', programmata: 'Programmata' };
  return h('span', { class: `badge ${status}` }, labels[status] || status);
}

export { h, append, clear };
