// Calendario: vista mensile e settimanale, dettaglio del giorno. Distingue palestra, Ultimate,
// gare, riposo e test; per ogni seduta mostra se era prevista, svolta, parziale o saltata.
import { h, icon, page, section, list, navButton, segLinks, empty, badge, statoLabel, cardHead } from './kit.js';
import { replace } from './dom.js';
import { dateStr, parseDate, nomeMese, formatDate, weekStart, addDays, monthKey, capitalize, GIORNI_NOMI, isoWeekday } from '../core/dates.js';
import { TIPI_EVENTO, eventTitle, eventLoadInRange } from '../core/eventi.js';
import { adherence } from '../core/pianificazione.js';
import { isCounted, kgFmt } from '../core/calc.js';
import { workoutLoad, sommaCarico } from '../core/carico.js';
import { startFree } from '../data/sessione.js';
import { loadData, planFor, dayAgenda } from './azioni.js';
import { agendaCell } from './oggi.js';
import { conControlloSeduta } from './comuni.js';

const DONE = ['completata', 'parziale', 'in_corso', 'svolto'];

// Pallini del giorno: colore = tipo, forma = esito (pieno svolto, vuoto previsto, croce saltato, rombo parziale)
function dotsFor(items) {
  const dots = [];
  for (const it of items) {
    let type = 'gym', st;
    if (it.kind === 'event') { if ((it.e.endDate || it.e.date) !== it.e.date) continue; type = it.e.type; st = it.e.status; }
    else if (it.kind === 'workout') st = it.w.status;
    else st = it.occ.status;
    if (st === 'spostata' || st === 'annullata' || st === 'annullato') continue;
    const shape = st === 'parziale' ? 'partial' : ['saltata', 'saltato'].includes(st) ? 'skip' : DONE.includes(st) ? '' : 'planned';
    dots.push(h('i', { class: `t-${type} ${shape}` }));
  }
  return dots.slice(0, 4);
}

function legend() {
  const item = (cls, label) => h('span', { class: 'status', style: 'color:var(--label-2)' }, h('span', { class: `dots`, style: 'height:auto' }, h('i', { class: cls })), label);
  return h('div', null,
    h('div', { class: 'legend' }, item('t-gym', 'Palestra'), item('t-ultimate', 'Ultimate'), item('t-torneo', 'Partite e tornei'), item('t-riposo', 'Riposo'), item('t-test', 'Test')),
    h('div', { class: 'legend mt-2' }, item('', 'Svolto'), item('planned', 'In programma'), item('partial', 'Parziale'), item('skip', 'Saltato')));
}

function dayActions(ctx, date) {
  const today = dateStr();
  return h('div', { class: 'row mt-3' },
    h('a', { class: 'btn sm gray grow', href: `#/attivita/nuova?data=${date}` }, icon('piu'), 'Attività'),
    h('button', { class: 'btn sm gray grow', onClick: () => conControlloSeduta(ctx, async () => { const w = await startFree(ctx.repo, { date: date > today ? today : date }); ctx.go(`#/seduta/${w.id}`); }) }, icon('schede'), date > today ? 'Seduta libera oggi' : 'Seduta libera'));
}

export function dayBox(ctx, data, plan, date) {
  const items = dayAgenda(data, plan, date);
  return h('div', null,
    h('div', { class: 'group-h ml-1' }, capitalize(formatDate(date, { weekday: true }))),
    items.length ? list(...items.map((it) => agendaCell(ctx, it))) : h('div', { class: 'card muted' }, date > dateStr() ? 'Niente in programma.' : 'Nessuna attività registrata.'),
    dayActions(ctx, date));
}

const tabs = (cur, date) => segLinks([[`#/calendario/${monthKey(date)}`, 'Mese', cur === 'mese'], [`#/calendario/settimana/${weekStart(date)}`, 'Settimana', cur === 'settimana']]);

export async function view(ctx, params) {
  const today = dateStr();
  const month = /^\d{4}-\d{2}$/.test(params?.mese || '') ? params.mese : monthKey(today);
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const start = weekStart(first);
  const end = addDays(start, 41);
  const data = await loadData(ctx.repo);
  const plan = planFor(data, start, end, today);
  let selected = params?.query?.get('g') || (month === monthKey(today) ? today : first);
  const prev = monthKey(addDays(first, -1));
  const next = monthKey(addDays(first, 32));

  const grid = h('div', { class: 'cal', role: 'grid', 'aria-label': `${nomeMese(m - 1)} ${y}` });
  const detail = h('div', { class: 'mt-2' });
  function draw() {
    const cells = ['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((d, i) => h('div', { class: 'dow', 'aria-hidden': 'true', title: GIORNI_NOMI[i] }, d));
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      if (i >= 35 && monthKey(d) !== month) break;
      const items = dayAgenda(data, plan, d);
      const multi = items.filter((it) => it.kind === 'event' && (it.e.endDate || it.e.date) !== it.e.date);
      const inMonth = monthKey(d) === month;
      const desc = items.map((it) => (it.kind === 'event' ? `${eventTitle(it.e)} (${statoLabel(it.e.status)})` : it.kind === 'workout' ? `${it.w.name} (${statoLabel(it.w.status)})` : `${it.occ.sessionName} (${statoLabel(it.occ.status)})`)).join(', ');
      cells.push(h('button', { class: `day${inMonth ? '' : ' out'}${d === today ? ' today' : ''}`, 'aria-pressed': String(d === selected), 'aria-label': `${formatDate(d, { weekday: true })}${desc ? `: ${desc}` : ''}`, onClick: () => { selected = d; draw(); } },
        h('span', { class: 'n' }, String(parseDate(d).getDate())),
        h('span', { class: 'dots' }, dotsFor(items)),
        multi.map((it) => h('span', { class: `band${it.e.date === d ? ' start' : ''}${it.e.endDate === d ? ' end' : ''}`, style: `background:var(--c-${TIPI_EVENTO[it.e.type].colore})` }))));
    }
    replace(grid, ...cells);
    replace(detail, dayBox(ctx, data, plan, selected));
  }
  draw();

  const monthAdh = adherence(plan.items, first, addDays(next + '-01', -1), today);
  const done = data.workouts.filter((w) => isCounted(w) && monthKey(w.date) === month).length;
  const evDone = data.events.filter((e) => e.status === 'svolto' && !e.deletedAt && monthKey(e.date) === month).length;
  // nel mese non c'è il «+» in alto: sotto la griglia ci sono già «Attività» e «Seduta libera» per il giorno scelto (un solo posto)
  return page({ title: 'Calendario' },
    tabs('mese', first),
    h('div', { class: 'card', style: 'padding:var(--sp-3) var(--sp-2)' }, // ai lati poco margine: le caselle dei giorni restano larghe da toccare anche a 320 px
      h('div', { class: 'cal-head', style: 'padding:0 var(--sp-2)' },
        h('h2', null, `${capitalize(nomeMese(m - 1))} ${y}`),
        month !== monthKey(today) ? h('a', { class: 'btn sm plain', href: `#/calendario/${monthKey(today)}` }, 'Oggi') : null,
        h('a', { class: 'iconbtn sm', href: `#/calendario/${prev}`, 'aria-label': 'Mese precedente' }, icon('indietro')),
        h('a', { class: 'iconbtn sm', href: `#/calendario/${next}`, 'aria-label': 'Mese successivo' }, icon('avanti'))),
      grid,
      h('div', { class: 'row gap-4', style: 'margin:var(--sp-3) var(--sp-2) var(--sp-1);flex-wrap:wrap' },
        h('span', { class: 'foot' }, h('b', { class: 'num', style: 'color:var(--label)' }, String(done)), done === 1 ? ' seduta svolta' : ' sedute svolte'),
        evDone ? h('span', { class: 'foot' }, h('b', { class: 'num', style: 'color:var(--label)' }, String(evDone)), evDone === 1 ? ' attività svolta' : ' attività svolte') : null,
        monthAdh.planned ? h('span', { class: 'foot' }, 'Costanza ', h('b', { class: 'num', style: 'color:var(--label)' }, `${monthAdh.pct}%`)) : null)),
    detail,
    section(null, {}, legend()));
}

export async function settimana(ctx, { data: d0 }) {
  const today = dateStr();
  const ws = weekStart(/^\d{4}-\d{2}-\d{2}$/.test(d0 || '') ? d0 : today);
  const we = addDays(ws, 6);
  const data = await loadData(ctx.repo);
  const plan = planFor(data, ws, we, today);
  const adh = adherence(plan.items, ws, we, today);
  const gym = data.workouts.filter((w) => isCounted(w) && w.date >= ws && w.date <= we);
  const ev = data.events.filter((e) => !e.deletedAt && e.status !== 'annullato' && e.date <= we && (e.endDate || e.date) >= ws);
  const load = gym.map(workoutLoad).filter(Boolean).reduce((a, b) => a + b, 0) + ev.map((e) => eventLoadInRange(e, ws, we).load).reduce((a, b) => a + b, 0);
  const caricoSett = sommaCarico(data.workouts, data.events, ws, we); // stessa somma, scomposta per fonte
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const items = dayAgenda(data, plan, d);
    days.push(h('div', { class: `wday${d === today ? ' today' : ''}` },
      h('div', { class: 'wd' }, h('b', null, GIORNI_NOMI[isoWeekday(d) - 1]), h('span', null, formatDate(d)),
        h('span', { style: 'margin-left:auto' }, h('a', { class: 'btn sm plain', style: 'min-height:40px;margin:calc(-1 * var(--sp-2)) calc(-1 * var(--sp-2)) calc(-1 * var(--sp-2)) 0', href: `#/calendario/giorno/${d}`, 'aria-label': `Apri ${formatDate(d, { weekday: true })}` }, 'Apri'))),
      items.length ? items.map((it) => agendaCell(ctx, it)) : h('p', { class: 'foot' }, d > today ? 'Niente in programma' : 'Riposo o nessuna registrazione')));
  }
  const fmtRange = `${formatDate(ws).replace(/ \d{4}$/, '')} – ${formatDate(we)}`;
  const root = page({ title: 'Calendario', actions: [navButton('piu', { href: `#/attivita/nuova?data=${today}`, label: 'Aggiungi un\'attività' })] },
    tabs('settimana', ws),
    h('div', { class: 'cal-head' },
      h('h2', { class: 'fs-title3' }, fmtRange),
      ws !== weekStart(today) ? h('a', { class: 'btn sm plain', href: `#/calendario/settimana/${weekStart(today)}` }, 'Oggi') : null,
      h('a', { class: 'iconbtn sm', href: `#/calendario/settimana/${addDays(ws, -7)}`, 'aria-label': 'Settimana precedente' }, icon('indietro')),
      h('a', { class: 'iconbtn sm', href: `#/calendario/settimana/${addDays(ws, 7)}`, 'aria-label': 'Settimana successiva' }, icon('avanti'))),
    h('div', { class: 'grid2 mb-3' },
      h('div', { class: 'card' }, cardHead('schede', 'Palestra', { tint: 't-gym' }), h('div', { class: 'mid' }, String(gym.length), adh.planned || plan.items.some((o) => o.date >= ws && o.date <= we) ? h('small', { class: 'muted fs-sub' }, ` / ${plan.items.filter((o) => o.date >= ws && o.date <= we && o.status !== 'spostata').length} previste`) : null)),
      h('div', { class: 'card' }, cardHead('disco', 'Attività', { tint: 't-ultimate' }), h('div', { class: 'mid' }, String(ev.filter((e) => e.status === 'svolto').length), h('small', { class: 'muted fs-sub' }, ` / ${ev.length}`))),
      h('div', { class: 'card', style: 'grid-column:1 / -1' }, cardHead('fiamma', 'Carico registrato (RPE × minuti)', { tint: 't-torneo' }),
        h('div', { class: 'mid' }, load ? kgFmt(load) : '—'),
        load && caricoSett.gym && caricoSett.sport ? h('p', { class: 'foot mt-1' }, `Palestra ${kgFmt(caricoSett.gym)} · Ultimate e gare ${kgFmt(caricoSett.sport)}${caricoSett.stimato ? ` (di cui stimato ${kgFmt(caricoSett.stimato)})` : ''}`) : null,
        h('p', { class: 'foot mt-1' }, 'Somma delle sedute e attività di cui hai inserito sforzo e durata. È un dato descrittivo, senza soglie.'))),
    h('div', { class: 'week' }, days));
  return root;
}

export async function giorno(ctx, { data: d }) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : dateStr();
  const data = await loadData(ctx.repo);
  const plan = planFor(data, addDays(date, -14), addDays(date, 14), dateStr());
  return page({ title: capitalize(GIORNI_NOMI[isoWeekday(date) - 1]), sub: formatDate(date), back: { href: `#/calendario/${monthKey(date)}?g=${date}`, label: 'Calendario' } },
    dayBox(ctx, data, plan, date));
}
