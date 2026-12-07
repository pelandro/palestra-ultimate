// Grafici SVG senza librerie, in stile Salute: barre arrotondate, linee morbide, tocco per leggere
// il valore. Si disegnano solo dati reali; con dati insufficienti il chiamante mostra un messaggio.
import { h } from './dom.js';
import { enoughForTrend } from '../core/calc.js';
import { formatDate } from '../core/dates.js';
import { anima, inEntrata } from './movimento.js';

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
    const finale = String(c * (1 - frac) + (frac > 0 && frac < 0.02 ? -2 : 0));
    const entra = inEntrata();
    const arc = el('circle', { ...common, class: 'arc', 'stroke-linecap': 'round', 'stroke-dasharray': c, 'stroke-dashoffset': entra ? c : finale, transform: `rotate(-90 ${size / 2} ${size / 2})` });
    svg.append(arc);
    // piccola animazione d'ingresso, come gli anelli di Fitness: solo arrivando sulla schermata, non a ogni aggiornamento
    if (entra) requestAnimationFrame(() => requestAnimationFrame(() => arc.setAttribute('stroke-dashoffset', finale)));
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
  // con valori interi (sedute, serie) la riga di mezzo è un intero: «2,5 sedute» non ha senso
  const interi = points.every((p) => p.segments.every((s) => Number.isInteger(s.v || 0)));
  const mezzo = interi ? Math.round(max / 2) : max / 2;
  for (const v of [...new Set([0, mezzo, max])]) svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), txt(W - R + 4, y(v) + 4, fmt(v)));
  const values = points.map(tot).filter((v) => v > 0);
  if (avg && values.length) {
    const m = values.reduce((a, b) => a + b, 0) / points.length;
    svg.append(el('line', { class: 'avg', x1: L, x2: W - R, y1: y(m), y2: y(m) }));
  }
  const sel = el('rect', { x: 0, y: T, width: step, height: H - T - B, rx: 6, style: 'fill:var(--fill)', opacity: 0 });
  svg.append(sel);
  const barre = [];
  points.forEach((p, i) => {
    const cx = L + step * i + step / 2;
    // il previsto è un contorno attorno alla barra svolta
    if (p.planned) svg.append(el('rect', { class: 'bar-planned', x: cx - bw / 2 - 2.5, y: y(p.planned) - 2.5, width: bw + 5, height: Math.max(1, H - B - y(p.planned) + 2.5), rx: Math.min(7, bw / 2 + 2) }));
    let acc = 0;
    for (const s of p.segments) {
      if (!s.v) continue;
      const y0 = y(acc + s.v);
      const bar = el('rect', { x: cx - bw / 2, y: y0, width: bw, height: Math.max(1.5, y(acc) - y0 - (acc ? 1.5 : 0)), rx: Math.min(5, bw / 2), style: `fill:${s.color}` });
      svg.append(bar);
      barre.push(bar);
      acc += s.v;
    }
    const lab = points.length <= 8 || i % Math.ceil(points.length / 6) === 0 || i === points.length - 1;
    // le etichette ai bordi si allineano verso l'interno: centrate verrebbero tagliate («25» diventava «5»)
    if (lab) svg.append(txt(cx < 14 ? Math.max(1, cx - bw / 2) : cx, H - 6, p.label, cx < 14 ? 'start' : 'middle'));
  });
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
  if (inEntrata()) barre.forEach((b, k) => { b.style.transformBox = 'fill-box'; b.style.transformOrigin = 'bottom'; anima(b, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 360, delay: Math.min(240, k * 14), fill: 'backwards' }); });
  const tabella = dataTable(points.map((p) => [p.sub || p.label, `${fmt(tot(p))}${unit ? ` ${unit}` : ''}`, p.detail || '']), ['Periodo', 'Valore', 'Dettaglio'], describe || summary?.k || 'Dati del grafico');
  return h('div', null, co.box, svg, tabella);
}

// points: [{date, label, y, detail}] in ordine. Restituisce null con meno di `minPoints` misure.
// `riferimento`: { media, da, a, etichetta } = una riga (la tua media) e una fascia (± deviazione standard) disegnate dietro la linea.
export function lineChart(points, { unit = '', color = 'var(--accent-text)', summary, minPoints = 3, fmt = fmtNum, describe, riferimento = null } = {}) {
  if (!enoughForTrend(points, minPoints)) return null;
  const W = 340, H = 170, L = 6, R = 34, T = 12, B = 22;
  const ys = points.map((p) => p.y);
  let lo = Math.min(...ys, ...(riferimento ? [riferimento.da, riferimento.a] : [])), hi = Math.max(...ys, ...(riferimento ? [riferimento.da, riferimento.a] : []));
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
  if (riferimento) {
    svg.append(el('rect', { class: 'ref-band', x: L, width: W - L - R, y: y(riferimento.a), height: Math.max(1, y(riferimento.da) - y(riferimento.a)) }),
      el('line', { class: 'ref-line', x1: L, x2: W - R, y1: y(riferimento.media), y2: y(riferimento.media) }));
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  svg.append(el('path', { class: 'area', d: `${d} L${x(points.length - 1)},${H - B} L${x(0)},${H - B} Z`, style: `fill:${color}` }));
  const linea = el('path', { class: 'line', d, style: `stroke:${color}`, pathLength: '1' });
  svg.append(linea);
  // entrata: la linea si disegna da sinistra a destra
  if (inEntrata()) { linea.style.strokeDasharray = '1'; anima(linea, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 520, easing: 'ease-out', fill: 'backwards' })?.finished.then(() => { linea.style.strokeDasharray = ''; }).catch(() => {}); }
  const dots = points.map((p, i) => { const c = el('circle', { class: 'dot', cx: x(i), cy: y(p.y), r: points.length > 24 ? 2.5 : 4, style: `fill:${color}` }); svg.append(c); return c; });
  svg.append(txt(L, H - 6, points[0].label), txt(W - R, H - 6, points[points.length - 1].label, 'end'));
  if (points.length >= 5) svg.append(txt(x(Math.floor((points.length - 1) / 2)), H - 6, points[Math.floor((points.length - 1) / 2)].label, 'middle'));
  const guide = el('line', { class: 'sel', x1: 0, x2: 0, y1: T, y2: H - B, opacity: 0 });
  svg.insertBefore(guide, svg.firstChild);
  const co = callout(summary || {});
  let cur = -1;
  const pick = (i, keep) => {
    dots.forEach((c) => c.setAttribute('r', points.length > 24 ? 2.5 : 4));
    if (!keep && (i === cur || i < 0)) { cur = -1; guide.setAttribute('opacity', 0); co.set(summary || {}); return -1; }
    cur = i;
    guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i)); guide.setAttribute('opacity', 1);
    dots[i].setAttribute('r', 6);
    co.set({ k: points[i].label, v: fmt(points[i].y), unit, d: points[i].detail || '' });
    return i;
  };
  interact(svg, (vx) => Math.max(0, Math.min(points.length - 1, Math.round(((vx - L) / (W - L - R)) * (points.length - 1)))), pick, points.length);
  const tabella = dataTable(points.map((p) => [dayText(p), `${fmt(p.y)}${unit ? ` ${unit}` : ''}`, p.detail || '']), ['Data', 'Valore', 'Dettaglio'], describe || summary?.k || 'Dati del grafico');
  return h('div', null, co.box, svg, tabella);
}

// Alternativa testuale: gli stessi dati in una tabella, chiusa di default (per lettori di schermo e per chi preferisce i numeri).
function dataTable(rows, headers, caption) {
  const tbl = h('table', { class: 'chart-table' },
    h('caption', { class: 'sr' }, caption),
    h('thead', null, h('tr', null, headers.map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', null, rows.map((r) => h('tr', null, r.map((c, i) => (i === 0 ? h('th', { scope: 'row' }, c) : h('td', null, c)))))));
  return h('details', { class: 'chart-data' }, h('summary', null, 'Mostra i dati in tabella'), h('div', { class: 'tw' }, tbl));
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

// Più grafici piccoli uno sotto l'altro con lo STESSO asse dei giorni (mai due scale sullo stesso grafico): toccando un giorno in
// uno qualsiasi lo si seleziona in tutti e il riquadro in alto mostra i valori di quel giorno. Un giorno senza dato resta vuoto
// (la linea si interrompe, nessuna interpolazione). `righe`: [{id, nome, unita, dec, tipo: 'barre'|'linea', valori}] allineate a
// `giorni` (core/insieme.js). Nelle barre del carico: palestra e campo impilati, la parte stimata dei tornei più chiara.
export function graficiInsieme(giorni, righe, { fmt = (v, dec = 0) => fmtNum(dec ? Math.round(v * 10) / 10 : Math.round(v)), describe = 'Dati allineati per giorno' } = {}) {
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
      const parti = [v.gym ? `palestra ${fmt(v.gym)}` : null, v.sport ? `campo ${fmt(v.sport)}${v.stimato ? ' (stimato)' : ''}` : null].filter(Boolean);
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
        for (const [val, colore, chiaro] of [[v.gym, 'var(--c-gym)', false], [v.sport - v.stimato, 'var(--c-torneo)', false], [v.stimato, 'var(--c-torneo)', true]]) {
          if (!val) continue;
          const y0 = y(acc + val);
          svg.append(el('rect', { x: cx(i) - bw / 2, y: y0, width: bw, height: Math.max(1.5, y(acc) - y0 - (acc ? 1.5 : 0)), rx: Math.min(3, bw / 2), style: `fill:${colore}`, 'fill-opacity': chiaro ? 0.45 : null }));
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
      svg.append(el('path', { class: 'line', d: d.trim(), style: 'stroke:var(--accent-text)' }));
      r.valori.forEach((v, i) => { if (v !== null) svg.append(el('circle', { class: 'dot', cx: cx(i), cy: y(v), r: n > 45 ? 2 : 3, style: 'fill:var(--accent-text)' })); });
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
  return h('div', null, titolo, elenco, fuori, tabella);
}
