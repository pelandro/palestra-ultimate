// Grafici SVG semplici, senza librerie. Con dati insufficienti non si disegna nessun andamento.
import { formatShort } from '../core/dates.js';
import { enoughForTrend } from '../core/calc.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const k of kids) n.append(k);
  return n;
};
const text = (x, y, s, anchor = 'start') => { const t = el('text', { x, y, 'text-anchor': anchor }); t.textContent = s; return t; };

// points: [{date, y}] già in ordine di data.
export function lineChart(points, { unit = '', label = '', minPoints = 3 } = {}) {
  if (!enoughForTrend(points, minPoints)) return null;
  const W = 340, H = 180, L = 40, R = 12, T = 12, B = 26;
  const ys = points.map((p) => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.12;
  lo = Math.max(0, lo - pad); hi += pad;
  const x = (i) => L + (points.length === 1 ? 0 : (i * (W - L - R)) / (points.length - 1));
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const svg = el('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label}: da ${ys[0]} a ${ys[ys.length - 1]} ${unit} in ${points.length} sedute` });
  for (let i = 0; i <= 3; i++) {
    const v = lo + ((hi - lo) * i) / 3;
    svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), text(L - 6, y(v) + 4, Math.round(v * 10) / 10, 'end'));
  }
  svg.append(el('path', { class: 'line', d: points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.y)}`).join(' ') }));
  points.forEach((p, i) => svg.append(el('circle', { class: 'dot', cx: x(i), cy: y(p.y), r: 4.5 })));
  svg.append(text(L, H - 6, formatShort(points[0].date)), text(W - R, H - 6, formatShort(points[points.length - 1].date), 'end'));
  return svg;
}

// weeks: [{week, completed, partial, skipped}]
export function weekBars(weeks) {
  if (!weeks.length) return null;
  const W = 340, H = 150, L = 24, R = 8, T = 10, B = 24;
  const max = Math.max(3, ...weeks.map((w) => w.completed + w.partial + w.skipped));
  const bw = Math.min(28, (W - L - R) / weeks.length - 6);
  const svg = el('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Sedute per settimana: ${weeks.map((w) => `${formatShort(w.week)}: ${w.completed} complete, ${w.partial} parziali, ${w.skipped} saltate`).join('; ')}` });
  for (let v = 0; v <= max; v++) {
    const yy = T + (1 - v / max) * (H - T - B);
    svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: yy, y2: yy }), text(L - 6, yy + 4, v, 'end'));
  }
  const step = (W - L - R) / weeks.length;
  weeks.forEach((w, i) => {
    const cx = L + step * i + step / 2;
    let acc = 0;
    for (const [k, cls] of [['completed', 'bar-ok'], ['partial', 'bar-partial'], ['skipped', 'bar-skip']]) {
      if (!w[k]) continue;
      const h0 = ((H - T - B) * w[k]) / max;
      const yy = T + (H - T - B) - ((H - T - B) * acc) / max - h0;
      svg.append(el('rect', { class: cls, x: cx - bw / 2, y: yy, width: bw, height: Math.max(h0 - 1, 1), rx: 3 }));
      acc += w[k];
    }
    if (i === 0 || i === weeks.length - 1 || weeks.length <= 6) svg.append(text(cx, H - 6, formatShort(w.week), 'middle'));
  });
  return svg;
}
