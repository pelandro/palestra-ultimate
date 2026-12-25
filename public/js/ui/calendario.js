// Calendario: vista mensile e settimanale, dettaglio del giorno. Distingue palestra, Ultimate,
// gare, riposo e test; per ogni seduta mostra se era prevista, svolta, parziale o saltata.
import { h, icon, page, section, list, cell, navButton, segLinks, statoLabel, info, empty, badge } from './kit.js';
import { replace } from './dom.js';
import { dateStr, parseDate, nomeMese, formatDate, formatRange, weekStart, addDays, monthKey, capitalize, GIORNI_NOMI, isoWeekday } from '../core/dates.js';
import { TIPI_EVENTO, eventTitle, eventLoad } from '../core/eventi.js';
import { adherence } from '../core/pianificazione.js';
import { isCounted, kgFmt, workoutSummary } from '../core/calc.js';
import { conteggioSeduta } from '../core/lati.js';
import { sommaCarico } from '../core/carico.js';
import { loadData, planFor, dayAgenda, dotsFor, menuAggiungi } from './azioni.js';
import { rigaSettimana } from './settimana.js';
import { agendaCell, sezioneInArrivo } from './oggi.js';
import { rigaRecuperoDi } from './recupero.js';

function legend() {
  const item = (cls, label) => h('span', { class: 'status', style: 'color:var(--label-2)' }, h('span', { class: `dots`, style: 'height:auto' }, h('i', { class: cls })), label);
  return h('div', null,
    h('div', { class: 'legend' }, item('t-gym', 'Palestra'), item('t-ultimate', 'Ultimate'), item('t-torneo', 'Partite e tornei'), item('t-riposo', 'Riposo'), item('t-test', 'Test')),
    h('div', { class: 'legend mt-2' }, item('', 'Svolto'), item('planned', 'In programma'), item('partial', 'Parziale'), item('skip', 'Saltato')));
}

export function dayBox(ctx, data, plan, date, { titolo = true } = {}) {
  const items = dayAgenda(data, plan, date);
  return h('div', null,
    titolo ? h('div', { class: 'group-h ml-1' }, capitalize(formatDate(date, { weekday: true }))) : null,
    items.length ? list(...items.map((it) => agendaCell(ctx, it)))
      : h('div', { class: 'card row between' }, h('span', { class: 'muted' }, date > dateStr() ? 'Niente in programma.' : 'Nessuna attività registrata.'),
        h('button', { class: 'btn sm gray', onClick: () => menuAggiungi(ctx, date) }, icon('piu'), 'Aggiungi')));
}

const tabs = (cur, date) => segLinks([[`#/calendario/${monthKey(date)}`, 'Mese', cur === 'mese'], [`#/calendario/settimana/${weekStart(date)}`, 'Settimana', cur === 'settimana'], ['#/calendario/elenco', 'Elenco', cur === 'elenco']]);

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
    const cells = ['Lu', 'Ma', 'Me', 'Gi', 'Ve', 'Sa', 'Do'].map((d, i) => h('div', { class: 'dow', 'aria-hidden': 'true', title: GIORNI_NOMI[i] }, d));
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      if (i >= 35 && monthKey(d) !== month) break;
      const items = dayAgenda(data, plan, d);
      const multi = items.filter((it) => it.kind === 'event' && (it.e.endDate || it.e.date) !== it.e.date);
      const inMonth = monthKey(d) === month;
      const desc = items.map((it) => (it.kind === 'event' ? `${eventTitle(it.e)} (${statoLabel(it.e.status)})` : it.kind === 'workout' ? `${it.w.name} (${statoLabel(it.w.status)})` : it.kind === 'campo' ? 'Allenamento di Ultimate (previsto)' : `${it.occ.sessionName} (${statoLabel(it.occ.status)})`)).join(', ');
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
  // un solo «+» in alto, in tutto il calendario: aggiunge al giorno scelto (nel mese quello selezionato)
  return page({ title: 'Calendario', actions: [navButton('piu', { onClick: () => menuAggiungi(ctx, selected), label: 'Aggiungi al giorno scelto' })] },
    tabs('mese', first),
    h('div', { class: 'card', style: 'padding:var(--sp-3) var(--sp-2)' }, // ai lati poco margine: le caselle dei giorni restano larghe da toccare anche a 320 px
      h('div', { class: 'cal-head', style: 'padding:0 var(--sp-2)' },
        h('h2', null, `${capitalize(nomeMese(m - 1))} ${y}`),
        info('Come leggere i giorni', 'Il colore del pallino dice il tipo, la forma dice come è andata.', legend()),
        month !== monthKey(today) ? h('a', { class: 'btn sm plain', href: `#/calendario/${monthKey(today)}` }, 'Oggi') : null,
        h('a', { class: 'iconbtn sm', href: `#/calendario/${prev}`, 'aria-label': 'Mese precedente' }, icon('indietro')),
        h('a', { class: 'iconbtn sm', href: `#/calendario/${next}`, 'aria-label': 'Mese successivo' }, icon('avanti'))),
      grid,
      h('div', { class: 'row gap-4', style: 'margin:var(--sp-3) var(--sp-2) var(--sp-1);flex-wrap:wrap' },
        h('span', { class: 'foot' }, h('b', { class: 'num', style: 'color:var(--label)' }, String(done)), done === 1 ? ' seduta svolta' : ' sedute svolte'),
        evDone ? h('span', { class: 'foot' }, h('b', { class: 'num', style: 'color:var(--label)' }, String(evDone)), evDone === 1 ? ' attività svolta' : ' attività svolte') : null,
        monthAdh.planned ? h('span', { class: 'foot' }, 'Costanza ', h('b', { class: 'num', style: 'color:var(--label)' }, `${monthAdh.pct}%`)) : null)),
    detail,
    // «In arrivo» (prossimi 14 giorni e gare vicine) sta sotto il giorno scelto, così il dettaglio resta subito sotto il mese
    month === monthKey(today) ? sezioneInArrivo(ctx, data, today) : null);
}

export async function settimana(ctx, { data: d0 }) {
  const today = dateStr();
  const ws = weekStart(/^\d{4}-\d{2}-\d{2}$/.test(d0 || '') ? d0 : today);
  const we = addDays(ws, 6);
  const data = await loadData(ctx.repo);
  const plan = planFor(data, ws, we, today);
  const gym = data.workouts.filter((w) => isCounted(w) && w.date >= ws && w.date <= we);
  const ev = data.events.filter((e) => !e.deletedAt && e.status !== 'annullato' && e.date <= we && (e.endDate || e.date) >= ws);
  const caricoSett = sommaCarico(data.workouts, data.events, ws, we < today ? we : today);
  const load = caricoSett.totale;
  const previste = plan.items.filter((o) => o.date >= ws && o.date <= we && o.status !== 'spostata').length;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const items = dayAgenda(data, plan, d);
    // (0.58.0) un elenco solo, come un'agenda: il giorno a sinistra, ciò che c'è a destra; un giorno vuoto si tocca per aggiungere qualcosa
    days.push(h('div', { class: `wday${d === today ? ' today' : ''}` },
      h('a', { class: 'gg', href: `#/calendario/giorno/${d}`, 'aria-label': `Apri ${formatDate(d, { weekday: true })}${d === today ? ', oggi' : ''}` },
        h('span', { class: 'dow' }, GIORNI_NOMI[isoWeekday(d) - 1].slice(0, 3)), h('span', { class: 'n' }, String(parseDate(d).getDate()))),
      h('div', { class: 'cose' }, items.length ? items.map((it) => agendaCell(ctx, it))
        : cell({ title: d >= today ? 'Libero' : 'Nessuna registrazione', cls: 'vuoto', chevron: false, right: icon('piu', 'chev'), label: `Aggiungi · ${formatDate(d, { weekday: true })}`, onClick: () => menuAggiungi(ctx, d) }))));
  }
  const fmtRange = formatRange(ws, we);
  const root = page({ title: 'Calendario', actions: [navButton('piu', { onClick: () => menuAggiungi(ctx, today >= ws && today <= we ? today : ws), label: 'Aggiungi' })] },
    tabs('settimana', ws),
    h('div', { class: 'cal-head' },
      h('h2', { class: 'fs-title3' }, fmtRange),
      ws !== weekStart(today) ? h('a', { class: 'btn sm plain', href: `#/calendario/settimana/${weekStart(today)}` }, 'Oggi') : null,
      h('a', { class: 'iconbtn sm', href: `#/calendario/settimana/${addDays(ws, -7)}`, 'aria-label': 'Settimana precedente' }, icon('indietro')),
      h('a', { class: 'iconbtn sm', href: `#/calendario/settimana/${addDays(ws, 7)}`, 'aria-label': 'Settimana successiva' }, icon('avanti'))),
    // tre numeri in una sola scheda; come si calcola il carico sta dietro «ⓘ»
    h('div', { class: 'card mb-3' },
      h('div', { class: 'grid3' },
        h('div', null, h('div', { class: 'k t-gym' }, 'Palestra'), h('div', { class: 'mid' }, String(gym.length), previste ? h('small', { class: 'muted fs-sub' }, ` / ${previste}`) : null)),
        h('div', null, h('div', { class: 'k t-ultimate' }, 'Attività'), h('div', { class: 'mid' }, String(ev.filter((e) => e.status === 'svolto').length), ev.length ? h('small', { class: 'muted fs-sub' }, ` / ${ev.length}`) : null)),
        h('div', null, h('div', { class: 'k t-torneo' }, caricoSett.gymMancanti || caricoSett.sportMancanti ? 'Carico parziale' : 'Carico'), h('div', { class: 'mid' }, load ? kgFmt(load) : '—'))),
      h('div', { class: 'row between mt-2' },
        h('p', { class: 'foot' }, load && caricoSett.gym && caricoSett.sport ? `Palestra ${kgFmt(caricoSett.gym)} · fuori palestra ${kgFmt(caricoSett.sport)}${caricoSett.stimato ? ` (di cui stimato ${kgFmt(caricoSett.stimato)})` : ''}` : 'Carico = sforzo × minuti registrati'),
        info('Carico registrato', 'Somma di sforzo (RPE) × minuti delle sedute e delle attività di cui hai inserito sforzo e durata. È un dato descrittivo, senza soglie. Il «stimato» è un torneo di più giorni ripartito in parti uguali.'))),
    (() => { const m = rigaSettimana(ctx, data, ws < weekStart(today) || ws > weekStart(today) ? we : today); return m ? h('div', { class: 'mb-3' }, list(m)) : null; })(),
    h('div', { class: 'week' }, days));
  return root;
}

export async function giorno(ctx, { data: d }) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : dateStr();
  const data = await loadData(ctx.repo);
  const plan = planFor(data, addDays(date, -14), addDays(date, 14), dateStr());
  // (0.58.0) si passa da un giorno all'altro con le frecce, come nel mese e nella settimana; sotto l'agenda ci sono le sensazioni e
  // l'orologio di quel giorno, se è già arrivato
  const carico = sommaCarico(data.workouts, data.events, date, date);
  return page({ title: capitalize(GIORNI_NOMI[isoWeekday(date) - 1]), actions: [navButton('piu', { onClick: () => menuAggiungi(ctx, date), label: 'Aggiungi a questo giorno' })], back: { href: `#/calendario/${monthKey(date)}?g=${date}`, label: 'Calendario' } },
    h('div', { class: 'cal-head' }, h('h2', { class: 'fs-title3' }, formatDate(date)),
      h('a', { class: 'iconbtn sm', href: `#/calendario/giorno/${addDays(date, -1)}`, 'aria-label': 'Giorno precedente' }, icon('indietro')),
      h('a', { class: 'iconbtn sm', href: `#/calendario/giorno/${addDays(date, 1)}`, 'aria-label': 'Giorno successivo' }, icon('avanti'))),
    dayBox(ctx, data, plan, date, { titolo: false }),
    carico.totale ? h('p', { class: 'group-f' }, `Carico del giorno (sforzo × minuti): ${kgFmt(carico.totale)}${carico.stimato ? ', in parte stimato' : ''}`) : null,
    date <= dateStr() ? section('Recupero', {}, list(rigaRecuperoDi(ctx, date, data))) : null);
}

// «Elenco»: ciò che è successo, dal più recente, con gli stessi filtri e una ricerca per nome (il tempo sta nel Calendario).
export async function elenco(ctx, params) {
  const { repo } = ctx;
  const [workouts, events] = await Promise.all([repo.listWorkouts(), repo.listEvents()]);
  const root = page({ title: 'Calendario', actions: [navButton('piu', { onClick: () => menuAggiungi(ctx, dateStr()), label: 'Aggiungi' })] }, tabs('elenco', dateStr()));
  const items = [
    // storico = ciò che è successo: niente registrazioni future e niente salti/spostamenti annullati (senza contenuto)
    ...workouts.filter((w) => (w.date <= dateStr() || isCounted(w)) && !(w.status === 'annullata' && !(w.entries || []).length)).map((w) => ({ date: w.date, sort: w.date + (w.startedAt || ''), kind: 'gym', w })),
    ...events.filter((e) => e.date <= dateStr() || e.status !== 'programmato').map((e) => ({ date: e.date, sort: e.date + (e.time || ''), kind: e.type, e })),
  ].sort((a, b) => b.sort.localeCompare(a.sort));
  if (!items.length) { root.append(empty('lista', 'Ancora niente', 'Le sedute e le attività che registri compariranno qui.')); return root; }
  let filter = params?.query?.get('f') || 'tutto';
  const chips = h('div', { class: 'chips' });
  const box = h('div');
  const FILTRI = [['tutto', 'Tutto'], ['gym', 'Palestra'], ['ultimate', 'Ultimate'], ['gare', 'Partite e tornei'], ['altro', 'Altro']];
  let cerca = '';
  const nome = (it) => (it.w ? it.w.name : eventTitle(it.e)).toLowerCase();
  const pass = (it) => (!cerca || nome(it).includes(cerca)) && (filter === 'tutto' || (filter === 'gym' && it.kind === 'gym') || (filter === 'ultimate' && it.kind === 'ultimate') || (filter === 'gare' && ['partita', 'torneo'].includes(it.kind)) || (filter === 'altro' && ['riposo', 'test', 'altro'].includes(it.kind)));
  function draw() {
    replace(chips, ...FILTRI.map(([k, l]) => h('button', { class: 'chip', 'aria-pressed': String(filter === k), onClick: () => { filter = k; draw(); } }, l)));
    const groups = new Map();
    for (const it of items.filter(pass)) {
      const m = monthKey(it.date);
      groups.set(m, [...(groups.get(m) || []), it]);
    }
    replace(box, ...(groups.size ? [...groups].map(([m, its]) => {
      const d = parseDate(`${m}-01`);
      return section(`${capitalize(nomeMese(d.getMonth()))} ${d.getFullYear()}`, {}, list(...its.map((it) => {
        if (it.w) {
          const s = { ...workoutSummary(it.w), sets: conteggioSeduta(it.w).fatte }; // serie come in seduta (Dx + Sx = una)
          // (0.42.0) senza i kg totali: nell'elenco servono data e quantità
          return cell({ icon: 'schede', tint: 't-gym', title: it.w.name, sub: `${formatDate(it.date)}${isCounted(it.w) ? ` · ${s.sets} serie` : ''}`, href: `#/seduta/${it.w.id}`, right: badge(it.w.status) });
        }
        const t = TIPI_EVENTO[it.e.type];
        const l = eventLoad(it.e);
        return cell({ icon: t.icona, tint: `t-${it.e.type}`, title: eventTitle(it.e), sub: [formatDate(it.date), l ? `carico ${kgFmt(l)}` : null].filter(Boolean).join(' · '), href: `#/attivita/${it.e.id}`, right: badge(it.e.status === 'programmato' ? 'non_registrata' : it.e.status, it.e.status === 'programmato' ? 'Da registrare' : null) });
      })));
    }) : [h('div', { class: 'card muted mt-3' }, 'Niente per questo filtro.')]));
  }
  draw();
  // (0.42.0) il campo si spiega da solo (segnaposto e lente): niente etichetta in maiuscolo sopra
  root.append(h('div', { class: 'field' }, h('input', { type: 'search', placeholder: 'Per esempio: squat, torneo', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Cerca per nome', onInput: (e) => { cerca = e.target.value.trim().toLowerCase(); draw(); } })), chips, box);
  return root;
}

