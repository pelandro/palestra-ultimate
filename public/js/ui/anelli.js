// Anelli (0.60.0), come quelli di Fitness e del Timer di iPhone: avanzamento di qualcosa (serie, settimana), tempo che resta di un
// recupero e i giorni del calendario. Solo disegno: il significato è sempre scritto anche a parole (qui tutto è `aria-hidden`).
const NS = 'http://www.w3.org/2000/svg';
const el = (nome, attributi) => {
  const n = document.createElementNS(NS, nome);
  for (const [k, v] of Object.entries(attributi)) n.setAttribute(k, v);
  return n;
};
const tela = (lato, classe) => el('svg', { viewBox: `0 0 ${lato} ${lato}`, class: classe, 'aria-hidden': 'true', focusable: 'false' });

// Anello che si riempie: `imposta(da 0 a 1)`. Il colore è quello del testo (`currentColor`), la traccia è la stessa tinta più tenue.
export function anello(valore = 0, { classe = '', spesso = 11 } = {}) {
  const svg = tela(100, `anello ${classe}`.trim());
  const base = { cx: 50, cy: 50, r: 50 - spesso / 2, fill: 'none', 'stroke-width': spesso };
  const pieno = el('circle', { ...base, class: 'anello-pieno', pathLength: '1', 'stroke-dasharray': '1 1', transform: 'rotate(-90 50 50)' });
  svg.append(el('circle', { ...base, class: 'anello-traccia' }), pieno);
  svg.imposta = (v) => {
    const f = Math.max(0, Math.min(1, Number(v) || 0));
    pieno.setAttribute('stroke-dashoffset', String(1 - f));
    pieno.setAttribute('visibility', f > 0.002 ? 'visible' : 'hidden'); // a zero resterebbe il puntino dell'estremità arrotondata
  };
  svg.imposta(valore);
  return svg;
}

const punto = (gradi, r) => { const a = ((gradi - 90) * Math.PI) / 180; return `${(20 + r * Math.cos(a)).toFixed(2)},${(20 + r * Math.sin(a)).toFixed(2)}`; };
const arco = (da, a, r) => (a - da >= 359.9 ? `M${punto(da, r)} A${r},${r} 0 1 1 ${punto(da + 180, r)} A${r},${r} 0 1 1 ${punto(da, r)}` : `M${punto(da, r)} A${r},${r} 0 ${a - da > 180 ? 1 : 0} 1 ${punto(a, r)}`);

// L'anello di un giorno: un arco per ogni cosa in agenda. Il colore dice il tipo, la forma dice com'è andata (non serve distinguere i
// colori): intero = svolto, a puntini = in programma, riempito a metà = parziale, filo sottile = saltato.
// `segni`: [{ type, shape }] da `segniDi` (azioni.js); `vuoto`: la traccia grigia anche nei giorni senza nulla.
export function anelloGiorno(segni, { vuoto = false, classe = 'anello-giorno' } = {}) {
  const svg = tela(40, classe);
  const visti = segni.slice(0, 4);
  if (!visti.length) { if (vuoto) svg.append(el('circle', { cx: 20, cy: 20, r: 17.8, class: 'ag-vuoto' })); return svg; }
  const passo = 360 / visti.length;
  const gioco = visti.length > 1 ? 13 : 0; // spazio tra due archi: le estremità sono arrotondate
  visti.forEach(({ type, shape }, i) => {
    const da = i * passo + gioco / 2;
    const a = (i + 1) * passo - gioco / 2;
    const traccia = (x, y, cls) => svg.append(el('path', { d: arco(x, y, 17.8), class: `${cls} t-${type}` }));
    if (shape === 'partial') { traccia(da, a, 'ag-tenue'); traccia(da, da + (a - da) / 2, 'ag-pieno'); } else traccia(da, a, shape === 'planned' ? 'ag-previsto' : shape === 'skip' ? 'ag-saltato' : 'ag-pieno');
  });
  return svg;
}
