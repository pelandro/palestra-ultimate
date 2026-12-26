// Mappa dei muscoli (0.41.0): una sagoma vista davanti e dietro, disegnata in SVG senza immagini esterne. I colori vengono solo
// dalle classi di app.css (token --mm-corpo, --mm-riposo e --c-muscolo); la forma (pieno, tenue e tratteggiato) distingue i muscoli diretti
// dagli indiretti anche senza colori. La sagoma è un aiuto: i nomi dei muscoli restano sempre scritti accanto (la mappa non ha
// testo dentro ed è nascosta ai lettori di schermo).
//
// Due usi:
//  - mappaEsercizio(ex): muscoli diretti e indiretti di un esercizio (core/muscoli.js, `muscoliPerMappa`);
//  - mappaVolume(muscoli): serie frazionarie per muscolo di una settimana tipo (`volumeFrazionario`) o delle sedute svolte in un
//    periodo (`muscoliSvolti`, in Progressi), in gradini di colore (`livelliMuscoli`), con i numeri in tabella.
import { h } from './dom.js';
import { groupF, tile } from './kit.js';
import { MUSCOLI, muscoliPerMappa, livelliMuscoli } from '../core/muscoli.js';
import { p } from '../core/parametri.js';
import { CAT_ICON } from './comuni.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  for (const k of kids) n.append(k);
  return n;
};

// Geometria (viewBox 0 0 100 232, 0.42.0: sagoma anatomica con i muscoli divisi nei loro capi). Le forme sono disegnate per
// il lato sinistro dell'immagine e ripetute a specchio; quelle con `centro` stanno sull'asse e non si ripetono. Un muscolo può
// avere più forme (stesso `m`): si colorano insieme.
const CORPO = [
  { e: 'ellipse', a: { cx: 50, cy: 12.5, rx: 7.6, ry: 9.6 }, centro: true },
  { d: 'M45.5,18 L54.5,18 L55.2,26 C53,27.8 47,27.8 44.8,26 Z', centro: true },
  // busto e gamba
  { d: 'M50,23 L45.5,23 C45.5,27 44.8,29.2 42.5,30.5 C37.5,31.5 31.5,32 27.5,34.5 C24.2,36.5 23.5,41 24.8,46 C26.5,52 28.2,58 29,64 C30,74 31.2,84 32,92 C32.4,98 31.4,104 30.8,110 C29.8,120 29.8,130 30.8,140 C31.8,150 33.4,159 34.4,166 C34.8,170 34.4,173 34.8,177 C35.5,185 36.6,193 37.6,201 C38.1,206 38.3,210 38.6,213.5 C36.8,216 34.8,219 35.4,221 C38,222.6 44.2,222.6 46.2,221 C46.9,218.8 46.5,216 46.1,213.5 C46.1,208 46.4,203 46.7,198 C47.2,190 47.3,182 47.1,175 C47.1,171 47.4,168 47.7,164 C48.4,152 49.1,140 49.5,128 C49.7,124 49.9,122.5 50,122 Z' },
  // braccio, staccato dal busto
  { d: 'M24,37 C20.5,38.5 19,43 18.8,48 C18.4,56 17.6,64 16.8,72 C16.4,77 15.6,82 14.9,87 C14,95 12.8,103 12.2,110 L11.8,114 C10.8,118 10.6,123 12,126.5 C13.5,129 16.6,129 17.6,126.5 C18.6,123 18.3,118 17.8,114 L18.2,110 C19.4,102 21,94 22.4,87 C23.2,82 23.8,77 24.4,72 C25.4,64 26.3,56 27,49 C27.5,44 26.6,38.5 24,37 Z' },
];

const AVAMBRACCIO = [
  { m: 'avambracci', d: 'M22.4,84 C19.8,87.5 17.6,93.5 16.2,100 C15.3,104.4 14.8,107.8 14.8,110.4 C16.1,110.2 17.2,109 17.7,107.4 C19.4,101 21,94 22.4,84 Z' },
  { m: 'avambracci', d: 'M18.6,80 C17,84 15.7,89 14.9,95 C14.5,98 14.6,100.2 15.1,100.4 C16.5,95.4 18,88.8 19.7,82.2 Z' },
];

const DAVANTI = [
  { m: 'trapezi', d: 'M45.6,24.5 C45,28 43.4,30 40.2,31.3 C43.2,31.6 46.4,30.6 48.4,29.2 C47.4,27.8 46.4,26.2 45.6,24.5 Z' },
  { m: 'spalle', spalla: 'davanti', d: 'M27.5,34.8 C24,36.3 22.3,40 22.2,44.5 C22.2,48 23.2,51 24.6,53 C26,49.5 28.2,45 30.6,41.5 C32.2,39.2 33.5,37.4 34.2,36 C32,34.8 29.8,34.4 27.5,34.8 Z' },
  { m: 'petto', d: 'M49.2,35.5 C44.5,34.8 38.5,35.4 34.6,37 C31.6,40.5 30.4,45 31,49.5 C31.8,53.5 35.5,56.2 40.5,56.6 C44.5,56.9 47.8,55.8 49.2,54.2 Z' },
  { m: 'bicipiti', d: 'M25.8,50 C23,52 21.4,57 21,63 C20.8,68 21.4,72.5 22.6,75.5 C24.2,72.8 25.4,67.5 26,61.5 C26.4,57 26.4,53 25.8,50 Z' },
  ...AVAMBRACCIO,
  // addome: retto in quattro segmenti e obliqui
  { m: 'core', e: 'rect', a: { x: 44.4, y: 59, width: 4.8, height: 7.4, rx: 1.6 } },
  { m: 'core', e: 'rect', a: { x: 44.4, y: 67.8, width: 4.8, height: 7.6, rx: 1.6 } },
  { m: 'core', e: 'rect', a: { x: 44.6, y: 76.8, width: 4.6, height: 8, rx: 1.6 } },
  { m: 'core', d: 'M44.8,86.4 L49.2,86.4 L49.2,101.5 C47.6,101 46,99.6 45.2,97.6 C44.8,94 44.7,90 44.8,86.4 Z' },
  { m: 'core', d: 'M43,58.6 C39.6,58.2 35.6,59 33,60.6 C33.6,70 34.6,80 35.6,88 C37.6,94 40.4,98.4 43.4,100.6 C42.8,92 42.4,76 43,58.6 Z' },
  // cosce: tre capi del quadricipite, adduttori, polpaccio interno e tibiale
  { m: 'quadricipiti', d: 'M32.2,116 C31,126 31.4,138 32.8,148 C33.6,154 35,159 36.6,162 C37.4,156 37.6,146 37.4,136 C37.1,128 36,121 34.4,116 Z' },
  { m: 'quadricipiti', d: 'M37.6,113 C36.4,122 37.6,134 39,144 C39.8,150 40.6,154 41.2,156 C42.2,150 43,140 42.6,129 C42.4,122 41,116 39.4,113 Z' },
  { m: 'quadricipiti', d: 'M43.4,142 C42.4,149 42.4,156 43.2,161 C44.6,162.5 46.6,161.5 47.2,159 C47.4,154 46.4,148 43.4,142 Z' },
  { m: 'adduttori', d: 'M44.2,118 C43.4,124 43.6,132 44.4,138 C46,141 47.8,141 48.8,139 C49.2,132 49.3,126 49.4,121 C47.6,119.6 45.8,118.6 44.2,118 Z' },
  { m: 'tibiali', d: 'M37.4,175 C36.8,183 37.4,192 38.6,200 C39.4,201.8 40.4,201.6 40.8,199.6 C41,191 40.6,183 39.8,175.4 C39,174.4 38,174.4 37.4,175 Z' },
  { m: 'polpacci', d: 'M45.2,172 C46.6,178 46.8,186 46,192 C45,193 44.2,192 44,190.5 C43.8,184 44,178 45.2,172 Z' },
];

const DIETRO = [
  { m: 'trapezi', centro: true, d: 'M50,21 C48.5,25 46,28 42,30.5 C38.5,32 35,33.5 32.5,35.5 C37,37.5 41.5,41 44.5,46 C46.6,50 48.2,56 50,64 C51.8,56 53.4,50 55.5,46 C58.5,41 63,37.5 67.5,35.5 C65,33.5 61.5,32 58,30.5 C54,28 51.5,25 50,21 Z' },
  { m: 'spalle', spalla: 'dietro', d: 'M27.5,34.8 C24,36.3 22.3,40 22.2,44.5 C22.2,48 23.2,51 24.6,53 C26.4,50 28.6,46.5 31,43.5 C32.4,41.6 32.8,39.5 32.6,37.5 C31,36 29.4,35 27.5,34.8 Z' },
  // cuffia dei rotatori (sotto la scapola): nella mappa conta come spalla, parte dietro
  { m: 'spalle', spalla: 'dietro', d: 'M33.6,39.5 C31.2,42.5 30.6,46.5 31.6,50 C34.5,50.5 38,49.5 40.6,47.6 C39,44 36.6,41.2 33.6,39.5 Z' },
  { m: 'dorsali', d: 'M31.8,52 C32.6,58 33.6,66 35.2,74 C37.6,80 41.6,85 46.4,88 C47.4,80 47.6,70 46.8,62 C45.8,56 44.2,51.5 42,49.5 C38.5,51.5 35,52.4 31.8,52 Z' },
  { m: 'lombari', d: 'M46.8,90 C46,95 45.6,100 45.8,105 C46.8,106.5 48.4,107 49.4,106.4 L49.4,90.5 C48.6,89.6 47.6,89.6 46.8,90 Z' },
  { m: 'tricipiti', d: 'M25.8,50 C23.4,51.5 21.6,55 20.6,60 C19.8,65 19.8,70 20.6,74 C21.8,75.5 23,75.4 23.8,74 C25,69 25.8,62 26.2,56 C26.3,53.5 26.2,51.6 25.8,50 Z' },
  ...AVAMBRACCIO,
  // glutei: medio e grande
  { m: 'glutei', d: 'M31.6,104 C30.8,108 31,112 32.2,115 C34.4,112.6 37.6,110.8 41.6,110 C40,106.6 36.4,104.4 31.6,104 Z' },
  { m: 'glutei', d: 'M33,115.5 C32.4,121 33.6,126.6 37,129.8 C40.6,132.6 45.6,132.6 49.4,130.6 L49.4,112 C46,110.6 41.6,110.4 38,111.8 C35.6,112.8 33.9,114 33,115.5 Z' },
  // ischiocrurali: capo esterno e interno
  { m: 'ischiocrurali', d: 'M33,133.5 C32.8,142 34,151 36.4,159 C37.2,161 38.6,161.4 39.4,160 C40,151 40.2,142 39.6,134 C37.6,132.6 35,132.6 33,133.5 Z' },
  { m: 'ischiocrurali', d: 'M41,134 C40.8,142 41.2,151 42.6,159 C43.6,161.2 45.4,161.4 46.4,159.6 C47.4,151 47.8,142 47.6,134.5 C45.4,133 43,133 41,134 Z' },
  // polpacci: gemelli e soleo
  { m: 'polpacci', d: 'M36.4,170 C35.4,176 35.8,183 37.6,189 C38.6,190.6 40,190.4 40.6,188.6 C41,182 40.8,175.6 40,170.6 C38.8,169.4 37.4,169.4 36.4,170 Z' },
  { m: 'polpacci', d: 'M41.6,169.6 C41,176 41.4,183.4 43,190.4 C44,192 45.6,191.8 46.2,190 C47,183.4 46.8,176.4 45.6,170.4 C44.4,169 42.8,168.8 41.6,169.6 Z' },
  { m: 'polpacci', d: 'M38.4,192.6 C38.6,197 39.6,201.6 41.4,204.4 C42.6,205 44,204.6 44.6,203.2 C45.4,199.4 45.6,196 45.4,193 C43.4,194.4 40.6,194.2 38.4,192.6 Z' },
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

// Miniatura di un esercizio (0.60.0): il tondo della riga mostra il pezzo di corpo che lavora, con il muscolo principale acceso. Prima quasi
// tutte le righe avevano lo stesso bilanciere. Salti, potenza, mobilità e condizionamento tengono la loro icona (dicono un altro lavoro).
const RITAGLI = { // [vista, x, y, lato] della sagoma
  quadricipiti: ['davanti', 20, 102, 60], adduttori: ['davanti', 22, 100, 56], tibiali: ['davanti', 22, 160, 56], polpacci: ['dietro', 23, 156, 54],
  glutei: ['dietro', 20, 88, 60], ischiocrurali: ['dietro', 21, 116, 58], lombari: ['dietro', 22, 66, 56], dorsali: ['dietro', 17, 34, 66], trapezi: ['dietro', 18, 14, 64],
  spalle: ['davanti', 14, 18, 72], petto: ['davanti', 18, 20, 64], core: ['davanti', 21, 50, 58], bicipiti: ['davanti', 1, 42, 44], tricipiti: ['dietro', 1, 40, 44], avambracci: ['davanti', -6, 72, 44],
};
export function miniatura(ex, { lg = false } = {}) {
  const icona = () => tile(CAT_ICON[ex?.categoria] || 'schede', 't-gym', lg);
  if (!ex || !['forza', 'core', 'prevenzione'].includes(ex.categoria)) return icona();
  const { diretti, spalla } = muscoliPerMappa(ex);
  const m = diretti[0];
  if (!RITAGLI[m]) return icona();
  return tondoMuscolo(m, { lg, accesi: new Set(diretti), dietro: m === 'spalle' && spalla === 'dietro' });
}
// Il tondo di un muscolo (anche per i gruppi del catalogo).
export function tondoMuscolo(m, { lg = false, accesi = new Set([m]), dietro = false } = {}) {
  const [vista, x, y, lato] = RITAGLI[m];
  const svg = sagoma(dietro || vista === 'dietro' ? DIETRO : DAVANTI, (k) => (accesi.has(k) ? 'mm-l3' : ''));
  svg.setAttribute('viewBox', `${x} ${y} ${lato} ${lato}`);
  svg.setAttribute('class', 'mm-tondo');
  return h('span', { class: `tile t-gym miniatura${lg ? ' lg' : ''}`, 'aria-hidden': 'true' }, svg);
}

// Figura piccola, solo disegno (0.60.0): accanto al nome della seduta mostra a colpo d'occhio che cosa si allena. I muscoli sono sempre
// scritti lì vicino. `muscoli` = {muscolo: serie frazionarie}, con gli stessi gradini delle altre mappe.
export function miniMappa(muscoli = {}) {
  const livelli = livelliMuscoli(muscoli);
  if (!Object.values(livelli).some((l) => l > 0)) return null;
  const n = p('mappa.livelli');
  const stato = (m) => (livelli[m] > 0 ? `mm-l${Math.max(1, Math.round((livelli[m] / n) * 3))}` : '');
  return h('div', { class: 'mini-mappa', 'aria-hidden': 'true' }, sagoma(DAVANTI, stato), sagoma(DIETRO, stato));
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

// `muscoli` = {muscolo: serie frazionarie}. Due usi: l'Analisi della scheda (serie a settimana della settimana tipo) e Progressi
// (serie svolte nel periodo: `unita` e `nota` lo dicono). Null se non c'è nessuna serie da disegnare.
export const NOTA_SCHEDA = 'Ogni serie conta 1 per i muscoli che allena direttamente e metà per quelli che coinvolge. Il colore è in proporzione al muscolo con più serie: non dice se sono tante o poche. Salti, sprint, lanci e mobilità non sono contati; il riscaldamento nemmeno.';
export function mappaVolume(muscoli = {}, { unita = 'Serie a settimana', nota = NOTA_SCHEDA, tabella: conTabella = true } = {}) {
  const livelli = livelliMuscoli(muscoli);
  const n = p('mappa.livelli');
  if (!Object.values(livelli).some((l) => l > 0)) return null;
  // i gradini si portano sui tre colori di app.css, qualunque sia il numero di livelli
  const classe = (l) => (l > 0 ? `mm-l${Math.max(1, Math.round((l / n) * 3))}` : '');
  const ordinati = Object.keys(MUSCOLI).filter((m) => livelli[m] > 0).sort((a, b) => muscoli[b] - muscoli[a]);
  const senza = Object.keys(MUSCOLI).filter((m) => !livelli[m]);
  const tabella = h('table', { class: 'chart-table' },
    h('caption', { class: 'sr' }, `${unita} per muscolo`),
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Muscolo'), h('th', { scope: 'col' }, unita))),
    h('tbody', null, ...ordinati.map((m) => h('tr', null, h('th', { scope: 'row' }, MUSCOLI[m]), h('td', null, fmt(muscoli[m]))))));
  return h('div', { class: 'mappa-blocco' },
    figura((m) => classe(livelli[m])),
    h('div', { class: 'mm-legenda mm-scala', 'aria-hidden': 'true' },
      h('span', { class: 'foot' }, 'Meno serie'), h('span', { class: 'mm-chiave mm-l1' }), h('span', { class: 'mm-chiave mm-l2' }), h('span', { class: 'mm-chiave mm-l3' }), h('span', { class: 'foot' }, 'Più serie')),
    h('p', { class: 'foot mt-2' }, `Più serie: ${nomi(ordinati.slice(0, 3))}.`, senza.length ? ` Senza serie: ${nomi(senza)}.` : ''),
    conTabella ? h('details', { class: 'chart-data' }, h('summary', null, 'Serie per muscolo'), h('div', { class: 'tw' }, tabella)) : null,
    nota ? groupF(nota) : null);
}
