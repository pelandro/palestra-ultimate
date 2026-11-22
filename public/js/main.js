// Avvio dell'app: archivio, tema, navigazione.
import { openBackend } from './data/backends.js';
import { createRepo } from './data/repo.js';
import { h, clear, icon, skeleton, toast } from './ui/kit.js';
import * as oggi from './ui/oggi.js';
import * as calendario from './ui/calendario.js';
import * as schede from './ui/schede.js';
import * as esercizi from './ui/esercizi.js';
import * as progressi from './ui/progressi.js';
import * as profilo from './ui/profilo.js';
import * as seduta from './ui/seduta.js';
import { applyTheme } from './ui/tema.js';

const TABS = [
  { id: 'oggi', label: 'Oggi', href: '#/oggi' },
  { id: 'calendario', label: 'Calendario', href: '#/calendario' },
  { id: 'schede', label: 'Schede', href: '#/schede' },
  { id: 'progressi', label: 'Progressi', href: '#/progressi' },
  { id: 'profilo', label: 'Profilo', href: '#/profilo' },
];

// [percorso, schermata, tab evidenziata, barra di navigazione visibile]
const ROUTES = [
  ['oggi', oggi.view, 'oggi', true],
  ['calendario', calendario.view, 'calendario', true],
  ['calendario/:mese', calendario.view, 'calendario', true],
  ['schede', schede.list, 'schede', true],
  ['schede/nuova', schede.editor, 'schede', false],
  ['schede/importa', schede.importa, 'schede', true],
  ['schede/:id', schede.detail, 'schede', true],
  ['schede/:id/modifica', schede.editor, 'schede', false],
  ['esercizi', esercizi.list, 'schede', true],
  ['esercizi/nuovo', esercizi.form, 'schede', false],
  ['esercizi/:id', esercizi.detail, 'schede', true],
  ['esercizi/:id/modifica', esercizi.form, 'schede', false],
  ['progressi', progressi.riepilogo, 'progressi', true],
  ['progressi/storico', progressi.storico, 'progressi', true],
  ['progressi/esercizi', progressi.elencoEsercizi, 'progressi', true],
  ['progressi/esercizio/:id', progressi.esercizio, 'progressi', true],
  ['seduta/:id', seduta.view, 'oggi', false],
  ['profilo', profilo.hub, 'profilo', true],
  ['profilo/dati', profilo.dati, 'profilo', true],
  ['profilo/impostazioni', profilo.impostazioni, 'profilo', true],
  ['profilo/backup', profilo.backup, 'profilo', true],
];

export const app = { repo: null, settings: null, warn: null, persisted: null, destroy: null };

function match(pattern, parts) {
  const p = pattern.split('/');
  if (p.length !== parts.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(parts[i]);
    else if (p[i] !== parts[i]) return null;
  }
  return params;
}

export function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function renderTabs(active, visible) {
  const bar = document.getElementById('tabbar');
  bar.classList.toggle('hidden', !visible);
  clear(bar);
  for (const t of TABS) {
    const a = h('a', { class: 'tab', href: t.href, 'aria-current': t.id === active ? 'page' : null }, icon(t.id), h('span', null, t.label));
    bar.append(a);
  }
}

let renderId = 0;
export async function render() {
  const myId = ++renderId;
  const view = document.getElementById('view');
  const parts = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'oggi').split('/').filter(Boolean);
  let found = null;
  for (const r of ROUTES) {
    const params = match(r[0], parts);
    if (params) { found = { r, params }; break; }
  }
  if (!found) { location.replace('#/oggi'); return; }
  const [, fn, tab, tabs] = found.r;
  app.destroy?.();
  app.destroy = null;
  renderTabs(tab, tabs);
  const first = !view.dataset.route || view.dataset.route !== parts.join('/');
  view.dataset.route = parts.join('/');
  clear(view).append(skeleton(2));
  try {
    const out = await fn({ repo: app.repo, app, go, toast, render }, found.params);
    if (myId !== renderId) { out?.destroy?.(); return; }
    clear(view);
    const node = out?.node || out;
    view.append(node);
    app.destroy = out?.destroy || null;
    if (first) view.scrollTop = 0;
    view.focus({ preventScroll: true });
  } catch (e) {
    console.error(e);
    clear(view).append(h('div', { class: 'card empty' },
      h('h2', null, 'Qualcosa non ha funzionato'),
      h('p', null, 'I dati salvati non sono stati toccati. Riprova o torna alla schermata Oggi.'),
      h('div', { class: 'row', style: 'justify-content:center;margin-top:14px' },
        h('button', { class: 'btn', onClick: render }, 'Riprova'),
        h('a', { class: 'btn ghost', href: '#/oggi' }, 'Vai a Oggi'))));
  }
}

async function boot() {
  const backend = await openBackend();
  app.repo = createRepo(backend);
  if (backend.fallbackReason) app.warn = 'Archivio del dispositivo non disponibile: i dati NON vengono conservati alla chiusura. Esporta spesso un backup.';
  app.settings = await app.repo.getSettings();
  applyTheme(app.settings.theme);
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => applyTheme(app.settings.theme));
  try { app.persisted = (await navigator.storage?.persist?.()) ?? null; } catch { app.persisted = null; }
  window.addEventListener('hashchange', render);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  await render();
}

boot();
