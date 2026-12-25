// Avvio dell'app: archivio, tema, navigazione, aggiornamenti.
import { copiaAutomatica } from './ui/copiaAutomatica.js';
import { openBackend } from './data/backends.js';
import { createRepo } from './data/repo.js';
import { creaEmergenza, recuperaEmergenza } from './ui/emergenza.js';
import { h, clear, icon, skeleton, toast, chiudiPannelli, pannelliAperti, chiudiPannelliConConferma } from './ui/kit.js';
import * as oggi from './ui/oggi.js';
import * as calendario from './ui/calendario.js';
import * as attivita from './ui/attivita.js';
import * as schede from './ui/schede.js';
import * as assistente from './ui/assistente.js';
import * as guidata from './ui/guidata.js';
import * as esercizi from './ui/esercizi.js';
import * as progressi from './ui/progressi.js';
import * as test from './ui/testatletici.js';
import * as profilo from './ui/profilo.js';
import * as garmin from './ui/garmin.js';
import * as recupero from './ui/recupero.js';
import * as resoconto from './ui/resoconto.js';
import * as seduta from './ui/seduta.js';
import * as progressione from './ui/progressione.js';
import * as confronto from './ui/confronto.js';
import { applyTheme } from './ui/tema.js';
import { proteggiVista, seguiTastiera } from './ui/vista.js';
import { entraPagina, segnaEntrata, installaMolle } from './ui/movimento.js';
import { disegnaBarra, trascinaBarra, riduciAlloScorrimento, luceAlTocco } from './ui/vetro.js';
import { indietroConGesto } from './ui/gesti.js';
import { restMini } from './ui/restmini.js';
import { avviaBarraNativa } from './ui/barraNativa.js';
import { nativa } from './ui/piattaforma.js';
import { aggiornaSchermoBlocco } from './ui/schermoBlocco.js';

const TABS = [
  { id: 'oggi', label: 'Oggi', href: '#/oggi', icon: 'oggi' },
  { id: 'calendario', label: 'Calendario', href: '#/calendario', icon: 'calendario' },
  { id: 'schede', label: 'Schede', href: '#/schede', icon: 'schede' },
  { id: 'progressi', label: 'Progressi', href: '#/progressi', icon: 'progressi' },
  { id: 'profilo', label: 'Profilo', href: '#/profilo', icon: 'profilo' },
];

// [percorso, schermata, scheda evidenziata, barra in basso visibile]
const ROUTES = [
  ['oggi', oggi.view, 'oggi', true],
  ['calendario', calendario.view, 'calendario', true],
  ['calendario/elenco', calendario.elenco, 'calendario', true],
  ['calendario/:mese', calendario.view, 'calendario', true],
  ['calendario/settimana/:data', calendario.settimana, 'calendario', true],
  ['calendario/giorno/:data', calendario.giorno, 'calendario', true],
  ['attivita/nuova', attivita.form, 'calendario', false],
  ['attivita/:id', attivita.detail, 'calendario', true],
  ['attivita/:id/modifica', attivita.form, 'calendario', false],
  ['schede', schede.list, 'schede', true],
  ['schede/nuova', schede.editor, 'schede', false],
  ['schede/guidata', guidata.view, 'schede', true],
  ['schede/claude', assistente.hub, 'schede', true],
  ['schede/claude/proposta/:id', assistente.proposta, 'schede', true],
  ['schede/importa', schede.importa, 'schede', true],
  ['schede/:id', schede.detail, 'schede', true],
  ['schede/:id/modifica', schede.editor, 'schede', false],
  ['schede/:id/progressione', progressione.view, 'schede', true],
  ['schede/:id/resoconto', resoconto.view, 'schede', true],
  ['esercizi', esercizi.list, 'schede', true],
  ['esercizi/nuovo', esercizi.form, 'schede', false],
  ['esercizi/per/:m', esercizi.list, 'schede', true], // un movimento del catalogo (o «tutti»)
  ['esercizi/:id', esercizi.detail, 'schede', true],
  ['esercizi/:id/modifica', esercizi.form, 'schede', false],
  ['progressi', progressi.riepilogo, 'progressi', true],
  ['progressi/storico', calendario.elenco, 'calendario', true], // vecchio indirizzo: lo storico sta ora nel Calendario («Elenco»)
  ['progressi/esercizi', progressi.elencoEsercizi, 'progressi', true],
  ['progressi/esercizio/:id', esercizi.dettaglioDati, 'progressi', true], // stessa pagina dell'esercizio, aperta su «I tuoi dati»
  ['progressi/atleta', test.elenco, 'progressi', true], // vecchio indirizzo: l'analisi dei test sta ora in «Test»
  ['progressi/confronto', confronto.view, 'progressi', true],
  ['progressi/recupero', recupero.schermata, 'progressi', true],
  ['progressi/test', test.elenco, 'progressi', true],
  ['progressi/test/:chiave', test.serie, 'progressi', true],
  ['seduta/:id', seduta.view, 'oggi', false],
  ['profilo', profilo.hub, 'profilo', true],
  ['profilo/dati', profilo.dati, 'profilo', true],
  ['profilo/dati/:sezione', profilo.dati, 'profilo', true],
  ['profilo/impostazioni', profilo.impostazioni, 'profilo', true],
  ['profilo/backup', profilo.backup, 'profilo', true],
  ['profilo/garmin', garmin.view, 'profilo', true],
  ['profilo/promemoria', profilo.promemoria, 'profilo', true],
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

// Toccare la sezione in cui si è già, sulla sua schermata principale, riporta in cima (come su iPhone).
function tocca(e, t) {
  if (location.hash.replace(/\?.*$/, '') !== t.href) return;
  e.preventDefault();
  document.getElementById('view')?.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// Barra delle schede: capsula di vetro flottante con la pastiglia che scivola (ui/vetro.js, materiale in app.css).
let barraIntera = null; // rimette la barra intera (dopo che si era ridotta scorrendo)
function renderTabs(active, visible) {
  const bar = document.getElementById('tabbar');
  document.body.classList.toggle('no-tabs', !visible);
  disegnaBarra(bar, TABS, active, visible, tocca);
}

// Apre la sezione scelta dalla barra nativa (stesso gesto di un tocco sulla barra web).
function vaiAScheda(id) {
  const t = TABS.find((x) => x.id === id);
  if (!t) return;
  if (location.hash.replace(/\?.*$/, '') === t.href) tocca({ preventDefault() {} }, t);
  else location.hash = t.href;
}

// Storia di navigazione in memoria, per sapere se si va avanti, indietro o si cambia sezione, e per ritrovare il punto
// in cui si era in una schermata quando ci si torna con «indietro».
const storia = [];
const scorrimento = new Map();
let sezione = null;
function verso(key, tab) {
  if (storia.length && storia[storia.length - 1] === key) return null;
  if (storia.length > 1 && storia[storia.length - 2] === key) { storia.pop(); return 'indietro'; }
  if (sezione && tab !== sezione) { storia.length = 0; storia.push(key); return 'scheda'; }
  storia.push(key);
  if (storia.length > 40) storia.shift();
  return storia.length > 1 ? 'avanti' : 'scheda';
}

// Cambio di schermata con pannelli aperti (tasto «indietro» di Safari, gesto, link, codice). I pannelli senza modifiche si chiudono
// e si va avanti. Se un pannello ha modifiche non salvate, la schermata NON cambia: si annulla il passo nella cronologia (indietro,
// avanti o voce nuova, senza lasciare voci doppie) e si chiede se scartarle; con «Scarta» si ripete il passo verso la destinazione,
// con «Continua a modificare» si resta nel pannello. Mai un pannello sopra una schermata diversa dalla sua, mai due richieste.
// Ogni voce della cronologia porta un numero crescente (`history.state.pu`) per capire in che direzione si è andati.
let rottaMostrata = '';
let voceMostrata = 0;
let contatoreVoci = 0;
let inConferma = false;
function segnaVoce() {
  rottaMostrata = location.hash;
  const st = history.state;
  if (st && Number.isFinite(st.pu)) { voceMostrata = st.pu; return; }
  voceMostrata = Date.now() * 100 + (contatoreVoci++ % 100);
  try { history.replaceState({ ...(st && typeof st === 'object' ? st : {}), pu: voceMostrata }, ''); } catch { /* la cronologia è solo un aiuto */ }
}
async function alCambioRotta() {
  const dest = location.hash;
  if (rottaMostrata && dest === rottaMostrata) return; // si è tornati alla schermata mostrata (passo annullato): nulla da fare
  if (pannelliAperti() && (inConferma || chiudiPannelli() > 0)) {
    const st = history.state;
    const verso = !st || !Number.isFinite(st.pu) ? 'nuova' : st.pu < voceMostrata ? 'indietro' : 'avanti';
    if (verso === 'indietro') history.forward(); else history.back(); // si torna alla voce della schermata mostrata
    if (inConferma) return; // una richiesta è già aperta: non se ne apre un'altra
    inConferma = true;
    let ok = false;
    try { ok = await chiudiPannelliConConferma(); } finally { inConferma = false; }
    if (!ok) return; // si resta dove si era, con il pannello e le sue modifiche
    if (verso === 'nuova') location.hash = dest; else if (verso === 'indietro') history.back(); else history.forward();
    return;
  }
  render();
}

let renderId = 0;
export async function render() {
  const myId = ++renderId;
  const view = document.getElementById('view');
  const [path, qs = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const parts = (path || 'oggi').split('/').filter(Boolean);
  let found = null;
  for (const r of ROUTES) {
    const params = match(r[0], parts);
    if (params) { found = { r, params }; break; }
  }
  if (!found) { location.replace('#/oggi'); return; }
  found.params.query = new URLSearchParams(qs);
  const [, fn, tab, tabs] = found.r;
  app.destroy?.();
  app.destroy = null;
  document.body.classList.remove('has-rest');
  renderTabs(tab, tabs);
  const key = parts.join('/');
  segnaVoce(); // da qui la schermata mostrata (o in arrivo) è questa
  const first = view.dataset.route !== key;
  if (first && view.dataset.route) scorrimento.set(view.dataset.route, view.scrollTop);
  const dir = first ? verso(key, tab) : null;
  sezione = tab;
  view.dataset.route = key;
  // tornando indietro si ritrova il punto in cui si era; andando avanti si parte dall'alto
  const keep = first ? (dir === 'indietro' ? scorrimento.get(key) || 0 : 0) : view.scrollTop;
  // lo scheletro compare solo se il caricamento è lento: altrimenti sarebbe un lampo inutile
  let attesa = null;
  if (first) segnaEntrata(); // grafici e anelli si animano solo arrivando su una schermata
  if (first) document.querySelectorAll('.toast[data-solo-qui]').forEach((t) => t.remove());
  if (first) chiudiPannelli(); // cambiando schermata (per esempio con «indietro» di Safari) non resta un pannello della schermata vecchia
  if (first) barraIntera?.(); // schermata nuova: barra delle schede intera
  if (first) attesa = setTimeout(() => { if (myId === renderId) clear(view).append(skeleton(2)); }, 120);
  try {
    const out = await fn({ repo: app.repo, app, go, toast, render }, found.params);
    clearTimeout(attesa);
    if (myId !== renderId) { out?.destroy?.(); return; }
    clear(view);
    const nodo = out?.node || out;
    view.append(nodo);
    app.destroy = out?.destroy || null;
    view.scrollTop = keep;
    // pulsante «indietro» con un nome troppo lungo per lo spazio (schermo stretto, testo grande): resta la freccia, come in iOS
    // (il nome completo resta nell'etichetta accessibile)
    for (const s of nodo?.querySelectorAll?.('.nav .back span') || []) s.closest('.back').classList.toggle('corta', s.scrollWidth > s.clientWidth + 1);
    if (first) {
      if (nodo?.classList?.contains('page')) entraPagina(nodo, dir);
      view.focus({ preventScroll: true });
    }
    restMini.aggiorna(key);
    if (parts[0] !== 'seduta') allineaSchermoBlocco(); // nella seduta ci pensa la seduta, a ogni serie
  } catch (e) {
    clearTimeout(attesa);
    console.error(e);
    clear(view).append(h('div', { class: 'page' }, h('div', { style: 'height:calc(var(--sat) + 60px)' }), h('div', { class: 'card empty' },
      h('h2', null, 'Qualcosa non ha funzionato'),
      h('p', null, 'I dati salvati non sono stati toccati. Riprova o torna alla schermata Oggi.'),
      h('div', { class: 'row', style: 'justify-content:center;margin-top:16px' },
        h('button', { class: 'btn sm primary', onClick: render }, 'Riprova'),
        h('a', { class: 'btn sm gray', href: '#/oggi' }, 'Vai a Oggi')))));
  }
}

// Solo app per iPhone: la schermata di blocco segue la seduta in corso anche fuori dalla sua schermata (dopo aver riaperto l'app, o se la
// seduta è stata annullata da un'altra parte); senza seduta in corso si pulisce.
function allineaSchermoBlocco(forza = false) {
  if (!nativa() || !app.repo) return;
  app.repo.inProgress().then((w) => aggiornaSchermoBlocco(w, { settings: app.settings, forza })).catch(() => {});
}

// Un aggiornamento dell'app si attiva solo quando l'utente lo chiede (mai a metà seduta).
function offriAggiornamento(reg) {
  if (document.querySelector('.banner-update')) return;
  const b = h('div', { class: 'banner-update', role: 'status' }, icon('carica'), h('span', { class: 'grow' }, 'Aggiornamento disponibile'),
    h('button', { class: 'btn sm primary', onClick: () => { reg.waiting?.postMessage('aggiorna'); b.remove(); } }, 'Aggiorna'),
    h('button', { class: 'iconbtn sm', 'aria-label': 'Più tardi', onClick: () => b.remove() }, icon('chiudi')));
  document.body.append(b);
}

async function registraSW() {
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost')) return;
  // Se la pagina era già servita da una versione dell'app lo si legge PRIMA di registrare: alla prima apertura la prima versione,
  // appena installata, prende la pagina (clients.claim) e il controller compare dopo. Letto dopo `register`, su una macchina lenta
  // sembrava un aggiornamento e l'app si ricaricava da sola pochi secondi dopo la prima apertura.
  const controllava = !!navigator.serviceWorker.controller;
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    if (reg.waiting && controllava) offriAggiornamento(reg);
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && controllava) offriAggiornamento(reg); });
    });
    let ricaricato = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (controllava && !ricaricato) { ricaricato = true; location.reload(); } });
  } catch { /* senza service worker l'app funziona lo stesso, solo non offline */ }
}

async function boot() {
  installaMolle();
  proteggiVista();
  seguiTastiera();
  luceAlTocco();
  trascinaBarra(document.getElementById('tabbar'));
  barraIntera = riduciAlloScorrimento(document.getElementById('view'), document.getElementById('tabbar'));
  const backend = await openBackend();
  app.repo = createRepo(backend);
  if (backend.fallbackReason) app.warn = 'Archivio del dispositivo non disponibile: i dati NON vengono conservati alla chiusura. Esporta spesso un backup.';
  // una seduta che l'archivio non era riuscito a salvare torna al suo posto prima di disegnare le schermate
  let recuperata = null;
  if (backend.kind === 'indexeddb') recuperata = await recuperaEmergenza(app.repo, creaEmergenza()).catch(() => null);
  app.repo.verificaIntegrita().catch(() => { /* il controllo è un aiuto: se fallisce l'app funziona lo stesso */ });
  await app.repo.chiudiSchedeScadute().catch(() => []); // una scheda oltre la data di chiusura scelta si chiude prima di disegnare Oggi
  app.settings = await app.repo.getSettings();
  applyTheme(app.settings.theme);
  copiaAutomatica(app.repo, app.settings);
  // app nativa: la schermata di blocco segue la seduta in corso (anche dopo aver chiuso e riaperto l'app); senza seduta si pulisce
  allineaSchermoBlocco(true);
  document.addEventListener('pu-impostazioni', () => allineaSchermoBlocco(true));
  avviaBarraNativa({ schede: TABS, vai: vaiAScheda, abilitata: () => app.settings?.barraNativa !== false });
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => applyTheme(app.settings.theme));
  try { app.persisted = (await navigator.storage?.persist?.()) ?? null; } catch { app.persisted = null; }
  window.addEventListener('hashchange', alCambioRotta);
  indietroConGesto();
  restMini.avvia(app);
  registraSW();
  await render();
  if (recuperata) toast('Ho recuperato la seduta che non si era salvata');
  // Dati Garmin: aggiornamento automatico (solo se collegato e se serve); la pagina Progressi si ridisegna se è aperta e senza pannelli
  const ridisegnaSeServe = () => { if ((location.hash.startsWith('#/progressi') || location.hash === '' || location.hash.startsWith('#/oggi') || location.hash.startsWith('#/calendario')) && !document.querySelector('#layer .sheet')) render(); };
  const garminAuto = () => garmin.aggiornaSeServe({ repo: app.repo }, { dopo: ridisegnaSeServe });
  // le attività dell'orologio già salvate (anche prima di questa versione) entrano nel calendario all'apertura, senza aspettare un aggiornamento
  garmin.registraAttivita({ repo: app.repo }).then((n) => { if (n) ridisegnaSeServe(); });
  garminAuto();
  document.addEventListener('visibilitychange', () => { 
    if (document.visibilityState !== 'visible') return;
    garminAuto();
    app.repo.chiudiSchedeScadute().then((chiuse) => { if (chiuse.length) ridisegnaSeServe(); }).catch(() => {});
  });
}

boot();
