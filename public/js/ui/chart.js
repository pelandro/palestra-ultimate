// Grafici SVG senza librerie, in stile Salute: barre arrotondate, linee morbide, tocco per leggere
// il valore. Si disegnano solo dati reali; con dati insufficienti il chiamante mostra un messaggio.
import { h } from './dom.js';
import { enoughForTrend } from '../core/calc.js';
import { formatDate } from '../core/dates.js';
import { anima, inEntrata } from './movimento.js';

const NS = 'http://www.w3.org/2000/svg';
let contaTinte = 0; // ogni grafico ha la sua sfumatura
const el = (name, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  for (const k of kids) n.append(k);
  return n;
};
const txt = (x, y, s, anchor = 'start') => { const t = el('text', { x, y, 'text-anchor': anchor }); t.textContent = s; return t; };
const nice = (v) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};
// Barra con l'estremità dei dati arrotondata e la base squadrata (0.44.0): poggia sulla linea dello zero e finisce morbida.
// Nelle barre impilate solo l'ultimo pezzo in alto è arrotondato.
const barra = (x, y0, w, hgt, r, attrs = {}) => {
  const rr = Math.max(0, Math.min(r, w / 2, hgt));
  const d = `M${x},${y0 + hgt}V${y0 + rr}Q${x},${y0} ${x + rr},${y0}H${x + w - rr}Q${x + w},${y0} ${x + w},${y0 + rr}V${y0 + hgt}Z`;
  return el('path', { d, ...attrs });
};
// Tacche dell'asse su numeri tondi (0.44.0): prima erano gli estremi dei dati più un margine («36,4 · 50 · 63,6»).
function tacche(lo, hi, quante = 2, interi = false) {
  let passo = nice((hi - lo) / quante);
  // con numeri scritti senza decimali una tacca a 52,5 diventerebbe «53»: il passo resta intero (2,5 → 5)
  if (interi && passo % 1) passo = passo < 1 ? 1 : passo === 2.5 ? 5 : Math.ceil(passo);
  const da = Math.floor(lo / passo) * passo;
  const a = Math.ceil(hi / passo) * passo;
  const out = [];
  for (let v = da; v <= a + passo / 2; v += passo) out.push(Math.round(v * 1000) / 1000);
  return out;
}
const fmtNum = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10).replace('.', ','));
// Larghezza approssimata di un testo dei grafici (12 px): serve a non tagliare le etichette dell'asse («2000» diventava «200(»)
// e a non sovrapporre le date sotto le barre.
const largo = (s) => String(s).length * 7 + 4;
// Quali etichette mostrare sotto le barre: tante quante ci stanno, contando dall'ultima (che resta sempre: è la più recente).
const ogniQuante = (etichette, passo, minimo = 1) => Math.max(minimo, Math.ceil(Math.max(...etichette.map(largo)) / passo));


// Valore mostrato sopra il grafico; toccando una barra o un punto mostra quel valore.
function callout(def) {
  const k = h('div', { class: 'k' });
  const v = h('div', { class: 'v' });
  const d = h('div', { class: 'd' });
  const box = h('div', { class: 'chart-callout', 'aria-live': 'polite' }, k, v, d);
  const set = (o) => { k.textContent = o.k || ''; v.replaceChildren(o.v ?? '', o.unit ? h('small', null, o.unit) : ''); d.textContent = o.d || ''; };
  set(def);
  return { box, set };
}

// points: [{label, sub, segments:[{v, color}], planned?}] — barre impilate, contorno tratteggiato per il previsto.
export function barChart(points, { unit = '', summary, avg = false, mediaNome = 'media', height = 170, fmt = fmtNum, describe, legenda = null } = {}) {
  const tot = (p) => p.segments.reduce((a, s) => a + (s.v || 0), 0);
  // con valori interi (sedute, serie) le tacche sono intere: «2,5 sedute» non ha senso
  const interi = points.every((p) => p.segments.every((s) => Number.isInteger(s.v || 0)));
  // (0.44.0) tacche su numeri tondi vicine al massimo (55 → 0, 25, 50, 75): prima la scala saliva a 100 e metà del grafico restava vuota
  const scala = tacche(0, Math.max(1, ...points.map((p) => Math.max(tot(p), p.planned || 0))), 3, interi);
  const max = scala[scala.length - 1];
  const W = 340, H = height, L = 6, R = Math.max(24, ...scala.map((v) => largo(fmt(v)) + 4)), B = 22;
  const conMedia = typeof avg === 'number' ? avg > 0 : avg === true && points.some((p) => tot(p) > 0);
  const T = conMedia ? 22 : 8; // lo spazio in più è per il nome della media
  const step = (W - L - R) / Math.max(points.length, 1);
  const bw = Math.max(4, Math.min(24, step * 0.62));
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const svg = el('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': describe || `${summary?.k || ''} ${summary?.v ?? ''} ${unit}` });
  for (const v of scala) svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), txt(W - R + 4, y(v) + 4, fmt(v)));
  const values = points.map(tot).filter((v) => v > 0);
  // la media è una linea di riferimento con il suo nome e il suo numero (prima era un tratteggio senza nome)
  let media = null;
  // `avg`: true = media dei periodi del grafico; un numero = la media già calcolata altrove (così grafico e testo dicono lo stesso)
  if (typeof avg === 'number' && avg > 0) media = avg;
  else if (avg === true && values.length) media = values.reduce((a, b) => a + b, 0) / points.length;
  const sel = el('rect', { x: 0, y: T, width: step, height: H - T - B, rx: 6, style: 'fill:var(--fill)', opacity: 0 });
  svg.append(sel);
  const barre = [];
  const passoEtichette = ogniQuante(points.map((p) => p.label), step, points.length > 8 ? Math.ceil(points.length / 6) : 1);
  points.forEach((p, i) => {
    const cx = L + step * i + step / 2;
    // il previsto è un contorno attorno alla barra svolta
    if (p.planned) svg.append(el('rect', { class: 'bar-planned', x: cx - bw / 2 - 2.5, y: y(p.planned) - 2.5, width: bw + 5, height: Math.max(1, H - B - y(p.planned) + 2.5), rx: Math.min(7, bw / 2 + 2) }));
    let acc = 0;
    const pieni = p.segments.filter((s) => s.v);
    pieni.forEach((s, k) => {
      const y0 = y(acc + s.v);
      const alto = Math.max(1.5, y(acc) - y0 - (acc ? 2 : 0));
      const bar = barra(cx - bw / 2, y0, bw, alto, k === pieni.length - 1 ? 6 : 0, { class: 'bar', style: `fill:${s.color}` });
      svg.append(bar);
      barre.push(bar);
      acc += s.v;
    });
    const lab = (points.length - 1 - i) % passoEtichette === 0;
    // le etichette ai bordi si allineano verso l'interno: centrate verrebbero tagliate («25» diventava «5»)
    if (lab) svg.append(txt(cx < 14 ? Math.max(1, cx - bw / 2) : cx, H - 6, p.label, cx < 14 ? 'start' : 'middle'));
  });
  if (media !== null) {
    const ym = y(media);
    svg.append(el('line', { class: 'ref-line', x1: L, x2: W - R, y1: ym, y2: ym }));
    // il nome sta sopra il grafico, a destra, con un tratto uguale a quello della linea: così non copre mai una barra
    const nome = `${mediaNome} ${fmt(Math.round(media * 10) / 10)}`;
    const t = txt(W - R, 11, nome, 'end');
    t.setAttribute('class', 'ref-nome');
    const fine = W - R - nome.length * 5.9 - 5; // larghezza del testo stimata: il tratto finisce poco prima
    svg.append(el('line', { class: 'ref-line', x1: fine - 14, x2: fine, y1: 7, y2: 7 }), t);
  }
  const co = callout(summary || {});
  let cur = -1;
  const pick = (i, keep) => {
    if (!keep && (i === cur || i < 0)) { cur = -1; sel.setAttribute('opacity', 0); co.set(summary || {}); return -1; }
    cur = i;
    sel.setAttribute('x', L + step * i);
    sel.setAttribute('opacity', 1);
    const p = points[i];
    co.set({ k: p.sub || p.label, v: fmt(tot(p)), unit, d: p.detail || '' });
    return i;
  };
  interact(svg, (vx) => Math.max(0, Math.min(points.length - 1, Math.floor((vx - L) / step))), pick, points.length);
  // entrata: le barre crescono dal basso, una dopo l'altra (solo arrivando sulla schermata)
  if (inEntrata()) barre.forEach((b, k) => { b.style.transformBox = 'fill-box'; b.style.transformOrigin = 'bottom'; anima(b, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 200, delay: Math.min(40, k * 2), fill: 'backwards' }); });
  const righe = points.map((p) => [p.sub || p.label, `${fmt(tot(p))}${unit ? ` ${unit}` : ''}`, p.detail || '']);
  if (media !== null) righe.push(['Media', `${fmt(Math.round(media * 10) / 10)}${unit ? ` ${unit}` : ''}`, '']);
  const tabella = dataTable(righe, ['Periodo', 'Valore', 'Dettaglio'], describe || summary?.k || 'Dati del grafico');
  return h('div', null, co.box, svg, piede(legenda, tabella));
}

// Striscia dei giorni (0.44.0): per periodi brevi (7 o 30 giorni) ogni giorno è una colonna con un pallino per attività,
// impilati dal basso (palestra, poi fuori palestra) e un cerchio vuoto per ogni seduta prevista non svolta. Le sedute sono eventi
// da contare (0, 1, 2 al giorno): le barre tutte alte uguali sembravano un codice a barre e l'asse dei numeri non serviva.
// points: [{ label, sub, gym, fuori, previste, detail }]
export function strisciaGiorni(points, { summary, describe, legenda = null } = {}) {
  const W = 340, L = 6, R = 6, T = 6, B = 22;
  const n = Math.max(points.length, 1);
  const step = (W - L - R) / n;
  const raggio = Math.max(4, Math.min(7, step * 0.44));
  const passoY = raggio * 2 + 3;
  const righe = Math.max(2, ...points.map((p) => Math.max(p.gym + p.fuori, p.gym + p.fuori + Math.max(0, p.previste - p.gym))));
  const H = T + righe * passoY + B;
  const svg = el('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': describe || `${summary?.k || ''} ${summary?.v ?? ''}` });
  svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: H - B + 1, y2: H - B + 1 }));
  const sel = el('rect', { x: 0, y: T - 2, width: step, height: H - T - B + 2, rx: 6, style: 'fill:var(--fill)', opacity: 0 });
  svg.append(sel);
  const passoEtichette = ogniQuante(points.map((p) => p.label), step, points.length > 8 ? Math.ceil(points.length / 6) : 1);
  const pallini = [];
  points.forEach((p, i) => {
    const cx = L + step * i + step / 2;
    const cy = (k) => H - B - raggio - 2 - k * passoY;
    let k = 0;
    for (let j = 0; j < p.gym; j++) pallini.push(svg.appendChild(el('circle', { class: 'dot', cx, cy: cy(k++), r: raggio, style: 'fill:var(--g-palestra)' })));
    for (let j = 0; j < p.fuori; j++) pallini.push(svg.appendChild(el('circle', { class: 'dot', cx, cy: cy(k++), r: raggio, style: 'fill:var(--g-fuori)' })));
    for (let j = 0; j < Math.max(0, p.previste - p.gym); j++) svg.append(el('circle', { class: 'previsto', cx, cy: cy(k++), r: raggio - 0.75 }));
    if ((points.length - 1 - i) % passoEtichette === 0) svg.append(txt(cx < 14 ? Math.max(1, cx - raggio) : cx, H - 6, p.label, cx < 14 ? 'start' : 'middle'));
  });
  const co = callout(summary || {});
  let cur = -1;
  const pick = (i, keep) => {
    if (!keep && (i === cur || i < 0)) { cur = -1; sel.setAttribute('opacity', 0); co.set(summary || {}); return -1; }
    cur = i;
    sel.setAttribute('x', L + step * i);
    sel.setAttribute('opacity', 1);
    const p = points[i];
    co.set({ k: p.sub || p.label, v: String(p.gym + p.fuori), unit: 'attività', d: p.detail || '' });
    return i;
  };
  interact(svg, (vx) => Math.max(0, Math.min(points.length - 1, Math.floor((vx - L) / step))), pick, points.length);
  if (inEntrata()) pallini.forEach((c) => { c.style.transformBox = 'fill-box'; c.style.transformOrigin = 'center'; anima(c, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 200, fill: 'backwards' }); });
  const tabella = dataTable(points.map((p) => [p.sub || p.label, String(p.gym + p.fuori), p.detail || '']), ['Giorno', 'Attività', 'Dettaglio'], describe || summary?.k || 'Dati del grafico');
  return h('div', null, co.box, svg, piede(legenda, tabella));
}

// Richiamo di un grafico a linee quando l'ultimo valore è già scritto sopra nella stessa schermata (0.44.0): la variazione
// dalla prima all'ultima misura del grafico, che è ciò che il grafico mostra. Solo descrizione: niente «meglio» o «peggio».
export function sommarioVariazione(pts, { unit = '', fmt = fmtNum } = {}) {
  if (pts.length < 2) return null;
  const a = pts[0].y, b = pts[pts.length - 1].y;
  const diff = Math.round((b - a) * 100) / 100;
  return { k: 'Dalla prima misura', v: diff === 0 ? '0' : `${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))}`, unit, d: `da ${fmt(a)} a ${fmt(b)}${unit ? ` ${unit}` : ''}` };
}

// points: [{date, label, y, detail}] in ordine. Restituisce null con meno di `minPoints` misure.
// `riferimento`: { media, da, a, etichetta } = una riga (la tua media) e una fascia (± deviazione standard) disegnate dietro la linea.
export function lineChart(points, { unit = '', color = 'var(--g-palestra)', summary, minPoints = 3, fmt = fmtNum, describe, riferimento = null } = {}) {
  if (!enoughForTrend(points, minPoints)) return null;
  const ys = points.map((p) => p.y);
  let lo = Math.min(...ys, ...(riferimento ? [riferimento.da, riferimento.a] : [])), hi = Math.max(...ys, ...(riferimento ? [riferimento.da, riferimento.a] : []));
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.12;
  const scala = tacche(Math.max(0, lo - pad), hi + pad, 2, fmt(2.5) === fmt(3) || fmt(2.5) === fmt(2));
  lo = scala[0]; hi = scala[scala.length - 1];
  const W = 340, H = 170, L = 6, R = Math.max(28, ...scala.map((v) => largo(fmt(v)) + 4)), T = riferimento ? 22 : 12, B = 22;
  const x = (i) => L + (i * (W - L - R)) / (points.length - 1);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const svg = el('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': describe || `${summary?.k || ''}: da ${fmt(ys[0])} a ${fmt(ys[ys.length - 1])} ${unit} in ${points.length} misure` });
  for (const v of scala) svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), txt(W - R + 4, y(v) + 4, fmt(v)));
  if (riferimento) {
    svg.append(el('rect', { class: 'ref-band', x: L, width: W - L - R, y: y(riferimento.a), height: Math.max(1, y(riferimento.da) - y(riferimento.a)) }),
      el('line', { class: 'ref-line', x1: L, x2: W - R, y1: y(riferimento.media), y2: y(riferimento.media) }));
    const nome = riferimento.etichetta || `la tua media ${fmt(riferimento.media)}`;
    const t = txt(W - R, 11, nome, 'end');
    t.setAttribute('class', 'ref-nome');
    const fine = W - R - nome.length * 5.9 - 5;
    svg.append(el('line', { class: 'ref-line', x1: fine - 14, x2: fine, y1: 7, y2: 7 }), t);
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  // sotto la linea la stessa tinta che sfuma verso il basso, come nei grafici di Salute
  const idTinta = `tinta-${contaTinte += 1}`;
  const tinta = el('linearGradient', { id: idTinta, x1: 0, y1: 0, x2: 0, y2: 1 });
  tinta.append(el('stop', { offset: 0, style: `stop-color:${color};stop-opacity:0.34` }), el('stop', { offset: 1, style: `stop-color:${color};stop-opacity:0` }));
  svg.append(tinta, el('path', { class: 'area', d: `${d} L${x(points.length - 1)},${H - B} L${x(0)},${H - B} Z`, fill: `url(#${idTinta})` }));
  const linea = el('path', { class: 'line', d, style: `stroke:${color}`, pathLength: '1' });
  svg.append(linea);
  // entrata: la linea si disegna da sinistra a destra
  if (inEntrata()) { linea.style.strokeDasharray = '1'; anima(linea, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 240, easing: 'ease-out', fill: 'backwards' })?.finished.then(() => { linea.style.strokeDasharray = ''; }).catch(() => {}); }
  // un punto per misura finché si leggono (≤ 16), poi solo l'ultimo: tanti punti fitti sono rumore, il tocco li ritrova tutti
  const pochi = points.length <= 16;
  const raggio = (i) => (pochi || i === points.length - 1 ? 4 : 0);
  const dots = points.map((p, i) => { const c = el('circle', { class: 'dot', cx: x(i), cy: y(p.y), r: raggio(i), style: `fill:${color}` }); svg.append(c); return c; });
  svg.append(txt(L, H - 6, points[0].label), txt(W - R, H - 6, points[points.length - 1].label, 'end'));
  if (points.length >= 5) svg.append(txt(x(Math.floor((points.length - 1) / 2)), H - 6, points[Math.floor((points.length - 1) / 2)].label, 'middle'));
  const guide = el('line', { class: 'sel', x1: 0, x2: 0, y1: T, y2: H - B, opacity: 0 });
  svg.insertBefore(guide, svg.firstChild);
  const co = callout(summary || {});
  let cur = -1;
  const pick = (i, keep) => {
    dots.forEach((c, k) => c.setAttribute('r', raggio(k)));
    if (!keep && (i === cur || i < 0)) { cur = -1; guide.setAttribute('opacity', 0); co.set(summary || {}); return -1; }
    cur = i;
    guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i)); guide.setAttribute('opacity', 1);
    dots[i].setAttribute('r', 6);
    co.set({ k: points[i].label, v: fmt(points[i].y), unit, d: points[i].detail || '' });
    return i;
  };
  interact(svg, (vx) => Math.max(0, Math.min(points.length - 1, Math.round(((vx - L) / (W - L - R)) * (points.length - 1)))), pick, points.length);
  const tabella = dataTable(points.map((p) => [dayText(p), `${fmt(p.y)}${unit ? ` ${unit}` : ''}`, p.detail || '']), ['Data', 'Valore', 'Dettaglio'], describe || summary?.k || 'Dati del grafico');
  return h('div', null, co.box, svg, piede(null, tabella));
}

// Sotto il grafico, su una riga sola: a sinistra la legenda (se c'è), a destra «Dati in tabella».
const piede = (legenda, tabella) => h('div', { class: 'chart-piede' }, legenda, tabella);

// Alternativa testuale: gli stessi dati in una tabella, chiusa di default (per lettori di schermo e per chi preferisce i numeri).
function dataTable(rows, headers, caption) {
  const tbl = h('table', { class: 'chart-table' },
    h('caption', { class: 'sr' }, caption),
    h('thead', null, h('tr', null, headers.map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', null, rows.map((r) => h('tr', null, r.map((c, i) => (i === 0 ? h('th', { scope: 'row' }, c) : h('td', null, c)))))));
  // (0.42.0) un comando piccolo e discreto: la tabella serve, ma non deve pesare quanto il grafico
  return h('details', { class: 'chart-data' }, h('summary', { 'aria-label': 'Mostra i dati in tabella' }, 'Dati in tabella'), h('div', { class: 'tw' }, tbl));
}
const dayText = (p) => (p.date ? formatDate(p.date) : p.sub || p.label);

// Tocco o clic: legge il valore del punto. Tastiera e lettori di schermo: il grafico si può raggiungere con Tab e
// scorrere con le frecce (Home/Fine per i capi, Esc per tornare al riepilogo).
function interact(svg, toIndex, pick, count, labelOf) {
  const vx = (e) => {
    const r = svg.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * svg.viewBox.baseVal.width;
  };
  let current = -1;
  const go = (i, keep) => { current = pick(i, keep) ?? -1; };
  svg.addEventListener('click', (e) => go(toIndex(vx(e))));
  svg.style.cursor = 'pointer';
  svg.setAttribute('tabindex', '0');
  svg.setAttribute('aria-roledescription', 'grafico interattivo');
  svg.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight Home End Escape');
  svg.addEventListener('keydown', (e) => {
    const k = e.key;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(k)) return;
    e.preventDefault();
    if (k === 'Escape') { go(-1); return; }
    const next = k === 'Home' ? 0 : k === 'End' ? count - 1 : k === 'ArrowLeft' ? (current < 0 ? count - 1 : Math.max(0, current - 1)) : (current < 0 ? 0 : Math.min(count - 1, current + 1));
    go(next, true);
  });
  void labelOf;
}

// Linea neutra (0.42.0): il verso lo dice il numero accanto, colorato; il lime resta ai suoi tre usi. Con meno di 3 valori una
// linea non dice nulla (due punti fanno sempre una retta): non si disegna.
export function sparkline(values, color = 'var(--label-2)') {
  const W = 64, H = 28;
  if (!values || values.length < 3) return null;
  const svg = el('svg', { class: 'spark', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  let lo = Math.min(...values), hi = Math.max(...values);
  if (lo === hi) { lo -= 1; hi += 1; }
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i * (W - 4)) / (values.length - 1) + 2).toFixed(1)},${(2 + (1 - (v - lo) / (hi - lo)) * (H - 4)).toFixed(1)}`).join(' ');
  svg.append(el('path', { d, style: `stroke:${color}`, 'vector-effect': 'non-scaling-stroke' }));
  return svg;
}

// Più grafici piccoli uno sotto l'altro con lo STESSO asse dei giorni (mai due scale sullo stesso grafico): toccando un giorno in
// uno qualsiasi lo si seleziona in tutti e il riquadro in alto mostra i valori di quel giorno. Un giorno senza dato resta vuoto
// (la linea si interrompe, nessuna interpolazione). `righe`: [{id, nome, unita, dec, tipo: 'barre'|'linea', valori}] allineate a
// `giorni` (core/insieme.js). Nelle barre del carico: palestra e campo impilati, la parte stimata dei tornei più chiara.
export function graficiInsieme(giorni, righe, { fmt = (v, dec = 0) => fmtNum(dec ? Math.round(v * 10) / 10 : Math.round(v)), describe = 'Dati allineati per giorno', legenda = null } = {}) {
  const n = giorni.length;
  const W = 340, L = 6, R = 40, T = 6;
  const step = (W - L - R) / Math.max(n, 1);
  const cx = (i) => L + step * i + step / 2;
  const fuori = h('div', { class: 'insieme' });
  const titolo = h('div', { class: 'fs-foot fw-6 muted mb-2', 'aria-live': 'polite' }, 'Tocca un giorno per vedere tutti i suoi valori');
  const elenco = h('div', { class: 'insieme-valori fs-foot' });
  const testoValore = (r, v) => {
    if (r.tipo === 'barre') {
      if (!v) return '—';
      if (!v.totale) return 'senza sforzo o durata';
      const parti = [v.gym ? `palestra ${fmt(v.gym)}` : null, v.sport ? `fuori palestra ${fmt(v.sport)}${v.stimato ? ' (stimato)' : ''}` : null].filter(Boolean);
      return `${fmt(v.totale)} ${r.unita} · ${parti.join(' · ')}`;
    }
    return v === null ? '—' : `${fmt(v, r.dec)}${r.unita ? ` ${r.unita}` : ''}`;
  };
  const guide = [];
  const svgs = [];
  let cur = -1;
  const scegli = (i, keep) => {
    if (!keep && (i === cur || i < 0)) i = -1;
    cur = i;
    for (const g of guide) { g.setAttribute('opacity', i < 0 ? 0 : 1); if (i >= 0) { g.setAttribute('x1', cx(i)); g.setAttribute('x2', cx(i)); } }
    if (i < 0) { titolo.textContent = 'Tocca un giorno per vedere tutti i suoi valori'; elenco.replaceChildren(); return -1; }
    const t = formatDate(giorni[i], { weekday: true });
    titolo.textContent = t.charAt(0).toUpperCase() + t.slice(1);
    elenco.replaceChildren(...righe.map((r) => h('div', { class: 'row between' }, h('span', { class: 'muted' }, r.nome), h('span', { class: 'num' }, testoValore(r, r.valori[i])))));
    return i;
  };
  righe.forEach((r, k) => {
    const ultimo = k === righe.length - 1;
    const H = ultimo ? 84 : 64;
    const B = ultimo ? 20 : 4;
    const svg = el('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${r.nome}: ${r.valori.filter((v) => (r.tipo === 'barre' ? v?.totale : v !== null)).length} giorni con dato su ${n}` });
    if (r.tipo === 'barre') {
      const max = nice(Math.max(1, ...r.valori.map((v) => v?.totale || 0)));
      const y = (v) => T + (1 - v / max) * (H - T - B);
      svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(0), y2: y(0) }), el('line', { class: 'grid', x1: L, x2: W - R, y1: y(max), y2: y(max) }), txt(W - R + 4, y(max) + 4, fmt(max)), txt(W - R + 4, y(0), '0'));
      const bw = Math.max(2, Math.min(14, step * 0.66));
      r.valori.forEach((v, i) => {
        if (!v?.totale) return;
        let acc = 0;
        for (const [val, colore, chiaro] of [[v.gym, 'var(--g-palestra)', false], [v.sport - v.stimato, 'var(--g-fuori)', false], [v.stimato, 'var(--g-fuori)', true]]) {
          if (!val) continue;
          const y0 = y(acc + val);
          svg.append(barra(cx(i) - bw / 2, y0, bw, Math.max(1.5, y(acc) - y0 - (acc ? 2 : 0)), acc + val >= v.totale ? 3 : 0, { style: `fill:${colore}`, 'fill-opacity': chiaro ? 0.45 : null }));
          acc += val;
        }
      });
    } else {
      const ys = r.valori.filter((v) => v !== null);
      let lo = Math.min(...ys), hi = Math.max(...ys);
      if (lo === hi) { lo -= 1; hi += 1; }
      const pad = (hi - lo) * 0.15;
      lo -= pad; hi += pad;
      const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
      svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(hi - pad), y2: y(hi - pad) }), el('line', { class: 'grid', x1: L, x2: W - R, y1: y(lo + pad), y2: y(lo + pad) }),
        txt(W - R + 4, y(hi - pad) + 4, fmt(hi - pad, r.dec)), txt(W - R + 4, y(lo + pad) + 4, fmt(lo + pad, r.dec)));
      // tratti tra giorni consecutivi con il dato: un giorno vuoto interrompe la linea
      let d = '';
      r.valori.forEach((v, i) => { if (v === null) return; d += `${i && r.valori[i - 1] !== null ? 'L' : 'M'}${cx(i).toFixed(1)},${y(v).toFixed(1)} `; });
      // i numeri dell'orologio hanno il colore dei grafici dell'orologio (lo stesso della schermata Recupero), non quello della palestra
      svg.append(el('path', { class: 'line', d: d.trim(), style: 'stroke:var(--c-ultimate)' }));
      // i punti si leggono finché sono pochi (≤ 16 giorni); oltre, solo i giorni isolati (senza il punto non si vedrebbero) e l'ultimo
      const isolato = (i) => (i === 0 || r.valori[i - 1] === null) && (i === n - 1 || r.valori[i + 1] === null);
      const ultimoDato = r.valori.reduce((u, v, i) => (v !== null ? i : u), -1);
      r.valori.forEach((v, i) => { if (v !== null && (n <= 16 || isolato(i) || i === ultimoDato)) svg.append(el('circle', { class: 'dot', cx: cx(i), cy: y(v), r: 4, style: 'fill:var(--c-ultimate)' })); });
    }
    if (ultimo) {
      svg.append(txt(L, H - 5, formatDate(giorni[0])), txt(W - R, H - 5, formatDate(giorni[n - 1]), 'end'));
    }
    const g = el('line', { class: 'sel', x1: 0, x2: 0, y1: T, y2: H - B, opacity: 0 });
    svg.insertBefore(g, svg.firstChild);
    guide.push(g);
    svgs.push(svg);
    fuori.append(h('div', { class: 'insieme-riga' }, h('div', { class: 'fs-foot fw-6 muted' }, r.nome, r.unita ? ` (${r.unita})` : ''), svg));
    interact(svg, (vx) => Math.max(0, Math.min(n - 1, Math.floor((vx - L) / step))), scegli, n);
  });
  const conDato = giorni.map((d, i) => i).filter((i) => righe.some((r) => (r.tipo === 'barre' ? r.valori[i]?.totale : r.valori[i] !== null)));
  const tabella = dataTable(conDato.map((i) => [formatDate(giorni[i]), ...righe.map((r) => testoValore(r, r.valori[i]))]), ['Giorno', ...righe.map((r) => r.nome)], describe);
  return h('div', null, titolo, elenco, fuori, piede(legenda, tabella));
}

// Barre orizzontali (0.44.0): confronto tra parti con nome (gruppi muscolari, capacità…). Ogni riga ha nome, numero e una barra
// sottile di un solo colore, tutte dalla stessa base: le lunghezze si confrontano a colpo d'occhio e i numeri restano scritti
// (nessun valore affidato solo al colore). `righe`: [{ nome, valore, testo, sub?, previsto? }] già in ordine; `testo` è il numero
// da scrivere. Con `previsto` la traccia grigia è lunga quanto il previsto e la barra piena quanto lo svolto: svolto e previsto
// sulla stessa scala, senza un secondo colore.
export function barreOrizzontali(righe, { describe = 'Confronto', colore = 'var(--g-palestra)' } = {}) {
  const max = Math.max(...righe.flatMap((r) => [r.valore, r.previsto || 0]), 0) || 1;
  const pct = (v) => `${Math.min(100, Math.round((v / max) * 1000) / 10)}%`;
  return h('ul', { class: 'barre-o', 'aria-label': describe },
    righe.map((r) => h('li', { class: 'bo-riga' },
      h('span', { class: 'bo-nome' }, r.nome, r.sub ? h('span', { class: 'bo-sub' }, r.sub) : null),
      h('span', { class: 'bo-val num' }, r.testo),
      h('span', { class: `bo-traccia${r.previsto != null ? ' con-previsto' : ''}`, 'aria-hidden': 'true' },
        r.previsto != null ? h('i', { class: 'bo-prev', style: `width:${pct(r.previsto)}` }) : null,
        r.valore > 0 ? h('i', { class: 'bo-pieno', style: `width:${pct(r.valore)};background:${colore}` }) : null))));
}
