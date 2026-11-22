// Calendario: sedute reali per giorno. Tornei, partite e altri eventi arrivano nel passo successivo.
import { h, icon, badge, topBar, toast } from './kit.js';
import { replace } from './dom.js';
import { dateStr, parseDate, nomeMese, formatDate, weekStart, addDays, monthKey } from '../core/dates.js';
import { startFree } from '../data/sessione.js';
import { workoutSummary, isCounted } from '../core/calc.js';
import { conControlloSeduta } from './comuni.js';

export async function view(ctx, params) {
  const { repo, go } = ctx;
  const today = dateStr();
  const month = /^\d{4}-\d{2}$/.test(params?.mese || '') ? params.mese : monthKey(today);
  const [y, m] = month.split('-').map(Number);
  const workouts = (await repo.listWorkouts()).filter((w) => w.status !== 'annullata');
  const byDay = new Map();
  for (const w of workouts) byDay.set(w.date, [...(byDay.get(w.date) || []), w]);
  let selected = byDay.has(today) || month === monthKey(today) ? today : `${month}-01`;
  const first = `${month}-01`;
  const start = weekStart(first);
  const prev = monthKey(addDays(first, -1));
  const next = monthKey(addDays(first, 32));

  const grid = h('div', { class: 'cal', role: 'grid', 'aria-label': `${nomeMese(m - 1)} ${y}` });
  const detail = h('div');
  function draw() {
    const cells = ['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((d) => h('div', { class: 'dow', 'aria-hidden': 'true' }, d));
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      if (i >= 35 && monthKey(d) !== month) break;
      const ws = byDay.get(d) || [];
      const inMonth = monthKey(d) === month;
      cells.push(h('button', { class: `day${inMonth ? '' : ' out'}${d === today ? ' today' : ''}`, 'aria-pressed': String(d === selected), 'aria-label': `${formatDate(d, { weekday: true })}${ws.length ? `: ${ws.map((w) => w.status).join(', ')}` : ''}`, onClick: () => { selected = d; draw(); } },
        h('span', null, String(parseDate(d).getDate())),
        h('span', { class: 'dots' }, ws.slice(0, 3).map((w) => h('i', { class: w.status === 'parziale' ? 'parziale' : w.status === 'saltata' ? 'saltata' : '' })))));
    }
    replace(grid, ...cells);
    const ws = byDay.get(selected) || [];
    replace(detail,
      h('div', { class: 'eyebrow' }, formatDate(selected, { weekday: true })),
      ws.length ? h('div', { class: 'list' }, ws.map((w) => { const s = workoutSummary(w); return h('a', { class: 'item', href: `#/seduta/${w.id}` }, h('div', { class: 'grow' }, h('div', { class: 't' }, w.name), h('div', { class: 'muted small' }, isCounted(w) ? `${s.sets} serie svolte` : 'Nessun lavoro registrato')), badge(w.status)); }))
        : h('div', { class: 'card muted' }, selected > today ? 'Niente in programma per questo giorno.' : 'Nessuna seduta registrata.'),
      h('button', { class: 'btn block', style: 'margin-top:10px', onClick: () => conControlloSeduta(ctx, async () => { const w = await startFree(repo, { date: selected }); go(`#/seduta/${w.id}`); }) }, icon('piu'), selected > today ? 'Prepara una seduta' : 'Registra una seduta'));
  }
  draw();
  return h('div', null,
    topBar(`${nomeMese(m - 1)[0].toUpperCase()}${nomeMese(m - 1).slice(1)} ${y}`, { actions: [
      h('a', { class: 'iconbtn', href: `#/calendario/${prev}`, 'aria-label': 'Mese precedente' }, icon('indietro')),
      h('a', { class: 'iconbtn', href: `#/calendario/${next}`, 'aria-label': 'Mese successivo' }, icon('avanti'))] }),
    grid,
    h('div', { class: 'legend' }, h('span', { class: 'badge completata' }, 'Completata'), h('span', { class: 'badge parziale' }, 'Parziale'), h('span', { class: 'badge saltata' }, 'Saltata')),
    detail,
    h('p', { class: 'muted small', style: 'margin-top:18px' }, 'Tornei, partite, allenamenti di Ultimate, riposi e test arriveranno nel prossimo aggiornamento.'));
}
