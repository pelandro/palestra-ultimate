// Mappa dei muscoli (0.41.0): una sagoma vista davanti e dietro, disegnata in SVG senza immagini esterne. I colori vengono solo
// dalle classi di app.css (token --mm-corpo e --c-muscolo); la forma (pieno, tenue e tratteggiato) distingue i muscoli diretti
// dagli indiretti anche senza colori. La sagoma è un aiuto: i nomi dei muscoli restano sempre scritti accanto (la mappa non ha
// testo dentro ed è nascosta ai lettori di schermo).
//
// Due usi:
//  - mappaEsercizio(ex): muscoli diretti e indiretti di un esercizio (core/muscoli.js, `muscoliPerMappa`);
//  - mappaVolume(muscoli): serie frazionarie per muscolo di una settimana tipo (`volumeFrazionario`), in gradini di colore
//    (`livelliMuscoli`), con i numeri in tabella.
import { h } from './dom.js';
import { groupF } from './kit.js';
import { MUSCOLI, muscoliPerMappa, livelliMuscoli } from '../core/muscoli.js';
import { p } from '../core/parametri.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  for (const k of kids) n.append(k);
  return n;
};

// Geometria (viewBox 0 0 100 232). Le forme sono disegnate per il lato sinistro dell'immagine e ripetute a specchio;
// quelle con `centro` stanno sull'asse e non si ripetono.
const CORPO = [
  { e: 'ellipse', a: { cx: 50, cy: 13, rx: 8.5, ry: 10.5 }, centro: true },
  { e: 'rect', a: { x: 45, y: 20, width: 10, height: 11, rx: 3 }, centro: true },
  { d: 'M50,29 C44,29 36,30 30,33 C25,35 23,40 24,46 L30,60 C32,72 33,86 34,98 C33,104 32,108 32,114 L50,117 Z' },
  { d: 'M25,36 C19,38 17,46 17,56 L16,80 C17,85 25,85 26,80 L30,58 Z' },
  { d: 'M16,82 C14,92 12,104 12,118 L13,124 C15,126 19,126 20,124 C21,112 24,96 26,84 Z' },
  { e: 'ellipse', a: { cx: 15.5, cy: 131, rx: 4.5, ry: 7 } },
  { d: 'M32,110 C30,124 31,142 35,164 C37,169 46,169 47,164 C48,148 49,132 50,116 Z' },
  { d: 'M35,166 C34,180 36,196 39,212 L46,212 C47,196 48,180 47,166 Z' },
  { d: 'M38,211 L47,211 L48,220 C45,222 36,222 34,219 Z' },
];

const SPALLA = 'M25,36 C29,32 36,32 38,35 C36,40 32,46 29,50 C26,48 23,43 25,36 Z';
const BRACCIO = 'M24,50 C19,52 18,62 19,72 C20,76 24,76 25,72 C27,64 27,56 24,50 Z';
const AVAMBRACCIO = 'M18,86 C15,94 14,104 14,114 C15,117 18,117 19,114 C21,104 23,94 24,86 Z';

const DAVANTI = [
  { m: 'spalle', d: SPALLA, spalla: 'davanti' },
  { m: 'petto', d: 'M49,37 C43,36 37,37 35,40 C33,46 33,52 36,56 C40,59 46,59 49,57 Z' },
  { m: 'bicipiti', d: BRACCIO },
  { m: 'avambracci', d: AVAMBRACCIO },
  { m: 'core', d: 'M42,61 C46,60 54,60 58,61 L60,80 C59,90 58,98 57,104 L43,104 C42,98 41,90 40,80 Z', centro: true },
  { m: 'quadricipiti', d: 'M34,120 C33,132 35,148 38,160 C40,163 44,163 45,160 C46,148 46,132 44,120 C41,117 36,117 34,120 Z' },
  { m: 'adduttori', d: 'M46,120 L50,119 C50,128 49,138 47,146 C46,140 45,130 46,120 Z' },
  { m: 'tibiali', d: 'M37,172 C36,182 37,192 39,202 C40,204 42,204 42,202 C42,192 41,182 40,172 Z' },
];

const DIETRO = [
  { m: 'trapezi', d: 'M50,26 C47,30 40,32 34,34 C40,38 45,46 50,62 C55,46 60,38 66,34 C60,32 53,30 50,26 Z', centro: true },
  { m: 'spalle', d: SPALLA, spalla: 'dietro' },
  { m: 'dorsali', d: 'M35,44 C40,46 46,52 48,60 L48,84 C44,82 39,78 36,74 C34,64 33,52 35,44 Z' },
  { m: 'lombari', d: 'M44,86 L56,86 L57,104 L43,104 Z', centro: true },
  { m: 'tricipiti', d: BRACCIO },
  { m: 'avambracci', d: AVAMBRACCIO },
  { m: 'glutei', d: 'M33,108 C32,116 34,124 39,128 C44,130 49,128 50,124 L50,106 C44,104 37,104 33,108 Z' },
  { m: 'ischiocrurali', d: 'M34,132 C34,144 36,154 38,162 C40,165 45,165 46,162 C47,152 48,142 48,132 C44,129 38,129 34,132 Z' },
  { m: 'polpacci', d: 'M36,170 C34,178 35,186 38,194 C40,196 44,196 45,194 C47,186 47,178 46,170 C43,167 39,167 36,170 Z' },
];

const SPECCHIO = 'matrix(-1 0 0 1 100 0)';

function forma(f, cls) {
  return f.e ? el(f.e, { ...f.a, class: cls }) : el('path', { d: f.d, class: cls });
}

// `stato(m, forma)` → classi della forma del muscolo m ('' = non coinvolto).
function sagoma(forme, stato) {
  const svg = el('svg', { viewBox: '0 0 100 232', class: 'mm-svg', 'aria-hidden': 'true', focusable: 'false' });
  // prima tutta la sagoma (le due metà), poi tutti i muscoli: altrimenti la metà a specchio coprirebbe quelli sull'asse
  const strato = (lista, classe) => {
    const sinistra = el('g');
    const destra = el('g', { transform: SPECCHIO });
    for (const f of lista) {
      sinistra.append(forma(f, classe(f)));
      if (!f.centro) destra.append(forma(f, classe(f)));
    }
    svg.append(sinistra, destra);
  };
  strato(CORPO, () => 'mm-corpo');
  strato(forme, (f) => `mm-m ${stato(f.m, f)}`.trim());
  return svg;
}

function vista(titolo, forme, stato) {
  return h('div', { class: 'mm-vista' }, sagoma(forme, stato), h('div', { class: 'mm-didascalia' }, titolo));
}

function figura(stato) {
  return h('div', { class: 'mappa-muscoli' }, vista('Davanti', DAVANTI, stato), vista('Dietro', DIETRO, stato));
}

const nomi = (lista) => lista.map((m) => MUSCOLI[m] || m).join(', ');

// Pagina e pannello dell'esercizio. Restituisce null se l'esercizio non ha mappa (mobilità, condizionamento, movimento ignoto).
export function mappaEsercizio(ex) {
  const { diretti, indiretti, indicativo, spalla } = muscoliPerMappa(ex);
  if (!diretti.length) return null;
  const d = new Set(diretti);
  const i = new Set(indiretti);
  const stato = (m, f) => {
    if (f.spalla && spalla !== 'entrambe' && f.spalla !== spalla) return ''; // spinta: spalla davanti; tirata: dietro
    return d.has(m) ? 'mm-l3' : i.has(m) ? 'mm-l1 mm-ind' : '';
  };
  return h('div', { class: 'mappa-blocco' },
    figura(stato),
    h('div', { class: 'mm-legenda' },
      h('div', { class: 'mm-voce' }, h('span', { class: 'mm-chiave mm-l3', 'aria-hidden': 'true' }), h('span', null, h('span', { class: 'fw-6' }, 'Diretti: '), nomi(diretti))),
      indiretti.length ? h('div', { class: 'mm-voce' }, h('span', { class: 'mm-chiave mm-l1 mm-ind', 'aria-hidden': 'true' }), h('span', null, h('span', { class: 'fw-6' }, 'Indiretti: '), nomi(indiretti))) : null),
    indicativo ? h('p', { class: 'foot mt-2' }, 'Mappa indicativa: per salti, sprint, frenate, equilibrio e lanci l\'app non conta le serie per muscolo.') : null);
}

const fmt = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

// Analisi della scheda: `muscoli` = {muscolo: serie frazionarie a settimana}. Null se non c'è nessuna serie da disegnare.
export function mappaVolume(muscoli = {}) {
  const livelli = livelliMuscoli(muscoli);
  const n = p('mappa.livelli');
  if (!Object.values(livelli).some((l) => l > 0)) return null;
  // i gradini della scheda si portano sui tre colori di app.css, qualunque sia il numero di livelli
  const classe = (l) => (l > 0 ? `mm-l${Math.max(1, Math.round((l / n) * 3))}` : '');
  const ordinati = Object.keys(MUSCOLI).filter((m) => livelli[m] > 0).sort((a, b) => muscoli[b] - muscoli[a]);
  const senza = Object.keys(MUSCOLI).filter((m) => !livelli[m]);
  const tabella = h('table', { class: 'chart-table' },
    h('caption', { class: 'sr' }, 'Serie a settimana per muscolo'),
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Muscolo'), h('th', { scope: 'col' }, 'Serie a settimana'))),
    h('tbody', null, ...ordinati.map((m) => h('tr', null, h('th', { scope: 'row' }, MUSCOLI[m]), h('td', null, fmt(muscoli[m]))))));
  return h('div', { class: 'mappa-blocco' },
    figura((m) => classe(livelli[m])),
    h('div', { class: 'mm-legenda mm-scala', 'aria-hidden': 'true' },
      h('span', { class: 'foot' }, 'Meno serie'), h('span', { class: 'mm-chiave mm-l1' }), h('span', { class: 'mm-chiave mm-l2' }), h('span', { class: 'mm-chiave mm-l3' }), h('span', { class: 'foot' }, 'Più serie')),
    h('p', { class: 'foot mt-2' }, `Più serie: ${nomi(ordinati.slice(0, 3))}.`, senza.length ? ` Senza serie: ${nomi(senza)}.` : ''),
    h('details', { class: 'chart-data' }, h('summary', null, 'Serie per muscolo'), h('div', { class: 'tw' }, tabella)),
    groupF('Ogni serie conta 1 per i muscoli che allena direttamente e metà per quelli che coinvolge. Il colore è in proporzione al muscolo con più serie: non dice se sono tante o poche. Salti, sprint, lanci e mobilità non sono contati; il riscaldamento nemmeno.'));
}
