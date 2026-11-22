// Grafici SVG senza librerie, in stile Salute: barre arrotondate, linee morbide, tocco per leggere
// il valore. Si disegnano solo dati reali; con dati insufficienti il chiamante mostra un messaggio.
import { h } from './dom.js';
import { enoughForTrend } from '../core/calc.js';

const NS = 'http://www.w3.org/2000/svg';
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
const fmtNum = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10).replace('.', ','));

// Anelli concentrici (come Fitness). rings: [{value, max, color}] dall'esterno all'interno.
export function rings(list, { size = 112, stroke = 13, label = '' } = {}) {
  const svg = el('svg', { class: 'ring', viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': label });
  list.forEach((r, i) => {
    const rad = size / 2 - stroke / 2 - i * (stroke + 3);
    if (rad <= stroke / 2) return;
    const c = 2 * Math.PI * rad;
    const frac = r.max > 0 ? Math.min(r.value / r.max, 1) : 0;
    const common = { cx: size / 2, cy: size / 2, r: rad, fill: 'none', 'stroke-width': stroke, style: `stroke:${r.color}` };
    svg.append(el('circle', { ...common, class: 'track' }));
    const arc = el('circle', { ...common, class: 'arc', 'stroke-linecap': 'round', 'stroke-dasharray': c, 'stroke-dashoffset': c, transform: `rotate(-90 ${size / 2} ${size / 2})` });
    svg.append(arc);
    // piccola animazione d'ingresso, come gli anelli di Fitness
    requestAnimationFrame(() => requestAnimationFrame(() => arc.setAttribute('stroke-dashoffset', String(c * (1 - frac) + (frac > 0 && frac < 0.02 ? -2 : 0)))));
  });
  return svg;
}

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
export function barChart(points, { unit = '', summary, avg = false, height = 170, fmt = fmtNum, describe } = {}) {
  const W = 340, H = height, L = 6, R = 30, T = 8, B = 22;
  const tot = (p) => p.segments.reduce((a, s) => a + (s.v || 0), 0);
  const max = nice(Math.max(1, ...points.map((p) => Math.max(tot(p), p.planned || 0))));
  const step = (W - L - R) / Math.max(points.length, 1);
  const bw = Math.max(4, Math.min(26, step * 0.62));
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const svg = el('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': describe || `${summary?.k || ''} ${summary?.v ?? ''} ${unit}` });
  for (const v of [0, max / 2, max]) svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), txt(W - R + 4, y(v) + 4, fmt(v)));
  const values = points.map(tot).filter((v) => v > 0);
  if (avg && values.length) {
    const m = values.reduce((a, b) => a + b, 0) / points.length;
    svg.append(el('line', { class: 'avg', x1: L, x2: W - R, y1: y(m), y2: y(m) }));
  }
  const sel = el('rect', { x: 0, y: T, width: step, height: H - T - B, rx: 6, style: 'fill:var(--fill)', opacity: 0 });
  svg.append(sel);
  points.forEach((p, i) => {
    const cx = L + step * i + step / 2;
    // il previsto è un contorno attorno alla barra svolta
    if (p.planned) svg.append(el('rect', { class: 'bar-planned', x: cx - bw / 2 - 2.5, y: y(p.planned) - 2.5, width: bw + 5, height: Math.max(1, H - B - y(p.planned) + 2.5), rx: Math.min(7, bw / 2 + 2) }));
    let acc = 0;
    for (const s of p.segments) {
      if (!s.v) continue;
      const y0 = y(acc + s.v);
      svg.append(el('rect', { x: cx - bw / 2, y: y0, width: bw, height: Math.max(1.5, y(acc) - y0 - (acc ? 1.5 : 0)), rx: Math.min(5, bw / 2), style: `fill:${s.color}` }));
      acc += s.v;
    }
    const lab = points.length <= 8 || i % Math.ceil(points.length / 6) === 0 || i === points.length - 1;
    if (lab) svg.append(txt(cx, H - 6, p.label, 'middle'));
  });
  const co = callout(summary || {});
  let cur = -1;
  const pick = (i) => {
    if (i === cur || i < 0) { cur = -1; sel.setAttribute('opacity', 0); co.set(summary || {}); return; }
    cur = i;
    sel.setAttribute('x', L + step * i);
    sel.setAttribute('opacity', 1);
    const p = points[i];
    co.set({ k: p.sub || p.label, v: fmt(tot(p)), unit, d: p.detail || '' });
  };
  interact(svg, (vx) => Math.max(0, Math.min(points.length - 1, Math.floor((vx - L) / step))), pick);
  return h('div', null, co.box, svg);
}

// points: [{date, label, y, detail}] in ordine. Restituisce null con meno di `minPoints` misure.
export function lineChart(points, { unit = '', color = 'var(--accent-text)', summary, minPoints = 3, fmt = fmtNum, describe } = {}) {
  if (!enoughForTrend(points, minPoints)) return null;
  const W = 340, H = 170, L = 6, R = 34, T = 12, B = 22;
  const ys = points.map((p) => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.18;
  lo = Math.max(0, lo - pad); hi += pad;
  const x = (i) => L + (i * (W - L - R)) / (points.length - 1);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const svg = el('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': describe || `${summary?.k || ''}: da ${fmt(ys[0])} a ${fmt(ys[ys.length - 1])} ${unit} in ${points.length} misure` });
  for (let i = 0; i <= 2; i++) {
    const v = lo + ((hi - lo) * i) / 2;
    svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), txt(W - R + 4, y(v) + 4, fmt(Math.round(v * 10) / 10)));
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  svg.append(el('path', { class: 'area', d: `${d} L${x(points.length - 1)},${H - B} L${x(0)},${H - B} Z`, style: `fill:${color}` }));
  svg.append(el('path', { class: 'line', d, style: `stroke:${color}` }));
  const dots = points.map((p, i) => { const c = el('circle', { class: 'dot', cx: x(i), cy: y(p.y), r: points.length > 24 ? 2.5 : 4, style: `fill:${color}` }); svg.append(c); return c; });
  svg.append(txt(L, H - 6, points[0].label), txt(W - R, H - 6, points[points.length - 1].label, 'end'));
  const guide = el('line', { class: 'sel', x1: 0, x2: 0, y1: T, y2: H - B, opacity: 0 });
  svg.insertBefore(guide, svg.firstChild);
  const co = callout(summary || {});
  let cur = -1;
  const pick = (i) => {
    dots.forEach((c) => c.setAttribute('r', points.length > 24 ? 2.5 : 4));
    if (i === cur || i < 0) { cur = -1; guide.setAttribute('opacity', 0); co.set(summary || {}); return; }
    cur = i;
    guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i)); guide.setAttribute('opacity', 1);
    dots[i].setAttribute('r', 6);
    co.set({ k: points[i].label, v: fmt(points[i].y), unit, d: points[i].detail || '' });
  };
  interact(svg, (vx) => Math.max(0, Math.min(points.length - 1, Math.round(((vx - L) / (W - L - R)) * (points.length - 1)))), pick);
  return h('div', null, co.box, svg);
}

function interact(svg, toIndex, pick) {
  const vx = (e) => {
    const r = svg.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * svg.viewBox.baseVal.width;
  };
  svg.addEventListener('click', (e) => pick(toIndex(vx(e))));
  svg.style.cursor = 'pointer';
}

export function sparkline(values, color = 'var(--accent-text)') {
  const W = 64, H = 28;
  const svg = el('svg', { class: 'spark', viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
  if (values.length < 2) return svg;
  let lo = Math.min(...values), hi = Math.max(...values);
  if (lo === hi) { lo -= 1; hi += 1; }
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i * (W - 4)) / (values.length - 1) + 2).toFixed(1)},${(2 + (1 - (v - lo) / (hi - lo)) * (H - 4)).toFixed(1)}`).join(' ');
  svg.append(el('path', { d, style: `stroke:${color}` }));
  return svg;
}
