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
import { loadData, planFor, dayAgenda, segniDi, menuAggiungi } from './azioni.js';
import { rigaSettimana, apriSettimana, schedaAttuale } from './settimana.js';
import { agendaCell, sezioneInArrivo } from './oggi.js';
import { sezioneSettimane } from './orizzonte.js';
import { rigaRecuperoDi } from './recupero.js';
import { anelloGiorno } from './anelli.js';

function legend() {
  const item = (cls, label) => h('span', { class: 'status', style: 'color:var(--label-2)' }, h('span', { class: `dots`, style: 'height:auto' }, h('i', { class: cls })), label);
  const forma = (shape, label) => h('span', { class: 'status', style: 'color:var(--label-2)' }, anelloGiorno([{ type: 'gym', shape }], { classe: 'anello-giorno piccolo' }), label);
  return h('div', null,
    h('div', { class: 'legend' }, item('t-gym', 'Palestra'), item('t-ultimate', 'Ultimate'), item('t-torneo', 'Partite e tornei'), item('t-riposo', 'Riposo'), item('t-test', 'Test')),
    h('div', { class: 'legend mt-2' }, forma('', 'Svolto'), forma('planned', 'In programma'), forma('partial', 'Parziale'), forma('skip', 'Saltato')));
}

// Un giorno: ciò che c'è in agenda, il carico registrato e, se è già arrivato, sensazioni e orologio. È lo stesso sotto il mese e nella
// schermata del giorno (prima il mese ne mostrava solo una parte).
export function dayBox(ctx, data, plan, date, { titolo = true } = {}) {
  const items = dayAgenda(data, plan, date);
  const carico = sommaCarico(data.workouts, data.events, date, date);
  return h('div', null,
    titolo ? h('div', { class: 'group-h ml-1' }, capitalize(formatDate(date, { weekday: true }))) : null,
    items.length ? list(...items.map((it) => agendaCell(ctx, it)))
      : h('div', { class: 'card row between' }, h('span', { class: 'muted' }, date > dateStr() ? 'Niente in programma.' : 'Nessuna attività registrata.'),
        h('button', { class: 'btn sm gray', onClick: () => menuAggiungi(ctx, date) }, icon('piu'), 'Aggiungi')),
    carico.totale ? h('p', { class: 'group-f' }, `Carico del giorno (sforzo × minuti): ${kgFmt(carico.totale)}${carico.stimato ? ', in parte stimato' : ''}`) : null,
    date <= dateStr() ? h('div', { class: 'mt-3' }, list(rigaRecuperoDi(ctx, date, data))) : null);
}

// Le tre viste guardano sempre lo stesso giorno: passando da una all'altra non si perde il posto. (0.59.0: da «Mese» la «Settimana» si apriva
// sulla prima del mese, non su quella del giorno scelto.)
const tabs = (cur, date) => segLinks([[`#/calendario/${monthKey(date)}?g=${date}`, 'Mese', cur === 'mese'], [`#/calendario/settimana/${date}`, 'Settimana', cur === 'settimana'], ['#/calendario/elenco', 'Elenco', cur === 'elenco']]);

// Che cosa c'è in un giorno, a parole (per i lettori di schermo: gli anelli sono solo un disegno).
const descrizioneGiorno = (items) => items.map((it) => (it.kind === 'event' ? `${eventTitle(it.e)} (${statoLabel(it.e.status)})` : it.kind === 'workout' ? `${it.w.name} (${statoLabel(it.w.status)})` : it.kind === 'campo' ? 'Allenamento di Ultimate (previsto)' : `${it.occ.sessionName} (${statoLabel(it.occ.status)})`)).join(', ');
const etichettaGiorno = (d, items) => { const testo = descrizioneGiorno(items); return `${formatDate(d, { weekday: true })}${testo ? `: ${testo}` : ''}`; };
// Il numero del giorno dentro il suo anello.
const numeroGiorno = (d, items, opzioni) => h('span', { class: 'gn' }, anelloGiorno(segniDi(items), opzioni), h('span', { class: 'n' }, String(parseDate(d).getDate())));

// I sette giorni di una settimana con gli anelli di ciò che c'è: ogni giorno si tocca per aprirlo (Oggi e schermata del giorno).
export function strisciaSettimana(data, plan, ws, { scelto = null } = {}) {
  const today = dateStr();
  return h('div', { class: 'cal', role: 'list', 'aria-label': 'Giorni della settimana' },
    ['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((d, i) => h('div', { class: 'dow', 'aria-hidden': 'true', title: GIORNI_NOMI[i] }, d)),
    Array.from({ length: 7 }, (_, i) => {
      const d = addDays(ws, i);
      const items = dayAgenda(data, plan, d);
      return h('a', { class: `day${d === today ? ' today' : ''}${d === scelto ? ' scelto' : ''}`, role: 'listitem', 'aria-current': d === scelto ? 'date' : null, href: `#/calendario/giorno/${d}`, 'aria-label': etichettaGiorno(d, items) }, numeroGiorno(d, items, { vuoto: true }));
    }));
}

export async function view(ctx, params) {
  const today = dateStr();
  const month = /^\d{4}-\d{2}$/.test(params?.mese || '') ? params.mese : monthKey(today);
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const start = weekStart(first);
  const end = addDays(start, 41);
  const [data, esercizi] = await Promise.all([loadData(ctx.repo), ctx.repo.listExercises({ withArchived: true })]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const plan = planFor(data, start, end, today);
  let selected = params?.query?.get('g') || (month === monthKey(today) ? today : first);
  const prev = monthKey(addDays(first, -1));
  const next = monthKey(addDays(first, 32));

  const grid = h('div', { class: 'cal', role: 'grid', 'aria-label': `${nomeMese(m - 1)} ${y}` });
  const detail = h('div', { class: 'mt-2' });
  const viste = h('div');
  function draw() {
    const cells = ['Lu', 'Ma', 'Me', 'Gi', 'Ve', 'Sa', 'Do'].map((d, i) => h('div', { class: 'dow', 'aria-hidden': 'true', title: GIORNI_NOMI[i] }, d));
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      if (i >= 35 && monthKey(d) !== month) break;
      const items = dayAgenda(data, plan, d);
      const multi = items.filter((it) => it.kind === 'event' && (it.e.endDate || it.e.date) !== it.e.date);
      const inMonth = monthKey(d) === month;
      cells.push(h('button', { class: `day${inMonth ? '' : ' out'}${d === today ? ' today' : ''}`, 'aria-pressed': String(d === selected), 'aria-label': etichettaGiorno(d, items), onClick: () => { selected = d; draw(); } },
        numeroGiorno(d, items),
        multi.map((it) => h('span', { class: `band${it.e.date === d ? ' start' : ''}${it.e.endDate === d ? ' end' : ''}`, style: `background:var(--c-${TIPI_EVENTO[it.e.type].colore})` }))));
    }
    replace(grid, ...cells);
    replace(detail, dayBox(ctx, data, plan, selected));
    replace(viste, tabs('mese', selected));
  }
  draw();

  const monthAdh = adherence(plan.items, first, addDays(next + '-01', -1), today);
  const done = data.workouts.filter((w) => isCounted(w) && monthKey(w.date) === month).length;
  const evDone = data.events.filter((e) => e.status === 'svolto' && !e.deletedAt && monthKey(e.date) === month).length;
  // un solo «+» in alto, in tutto il calendario: aggiunge al giorno scelto (nel mese quello selezionato)
  return page({ title: 'Calendario', actions: [navButton('piu', { onClick: () => menuAggiungi(ctx, selected), label: 'Aggiungi al giorno scelto' })] },
    viste,
    h('div', { class: 'card', style: 'padding:var(--sp-3) var(--sp-2)' }, // ai lati poco margine: le caselle dei giorni restano larghe da toccare anche a 320 px
      h('div', { class: 'cal-head', style: 'padding:0 var(--sp-2)' },
        h('h2', null, `${capitalize(nomeMese(m - 1))} ${y}`),
        info('Come leggere i giorni', 'Il colore dell\'anello dice il tipo, la forma dice come è andata. Con più cose nello stesso giorno l\'anello si divide.', legend()),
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
    month === monthKey(today) ? [sezioneSettimane(ctx, data, exMap), sezioneInArrivo(ctx, data, today)] : null);
}

export async function settimana(ctx, { data: d0 }) {
  const today = dateStr();
  const chiesto = /^\d{4}-\d{2}-\d{2}$/.test(d0 || '') ? d0 : today;
  const ws = weekStart(chiesto);
  const we = addDays(ws, 6);
  const rif = chiesto === ws && ws === weekStart(today) ? today : chiesto; // il giorno a cui torna «Mese»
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
  const modificata = rigaSettimana(ctx, data, ws < weekStart(today) || ws > weekStart(today) ? we : today);
  const root = page({ title: 'Calendario', actions: [navButton('piu', { onClick: () => menuAggiungi(ctx, today >= ws && today <= we ? today : ws), label: 'Aggiungi' })] },
    tabs('settimana', rif),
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
    modificata ? h('div', { class: 'mb-3' }, list(modificata)) : null,
    h('div', { class: 'week' }, days),
    // meno giorni, meno tempo, una gara: si cambia da qui, guardando la settimana (prima stava nel menu «Aggiungi», che aggiunge attività)
    !modificata && schedaAttuale(data) && we >= today && ws <= addDays(weekStart(today), 7) ? h('div', { class: 'mt-3' }, list(cell({ icon: 'regola', tint: 't-gym', title: 'Questa settimana è diversa…', sub: 'Meno giorni, meno tempo o una gara: la scheda resta com\'è', onClick: () => apriSettimana(ctx) }))) : null);
  return root;
}

// Un giorno per volta, con la sua settimana sopra: si passa da un giorno all'altro con un tocco (prima solo avanti e indietro con le frecce).
export async function giorno(ctx, { data: d }) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : dateStr();
  const ws = weekStart(date);
  const data = await loadData(ctx.repo);
  const plan = planFor(data, addDays(date, -14), addDays(date, 14), dateStr());
  return page({ title: capitalize(formatDate(date, { weekday: true })), actions: [navButton('piu', { onClick: () => menuAggiungi(ctx, date), label: 'Aggiungi a questo giorno' })], back: { href: `#/calendario/${monthKey(date)}?g=${date}`, label: 'Calendario' } },
    h('div', { class: 'card', style: 'padding:var(--sp-3) var(--sp-2)' },
      h('div', { class: 'cal-head', style: 'padding:0 var(--sp-2)' }, h('h2', { class: 'fs-title3' }, formatRange(ws, addDays(ws, 6))),
        h('a', { class: 'iconbtn sm', href: `#/calendario/giorno/${addDays(date, -7)}`, 'aria-label': 'Settimana precedente' }, icon('indietro')),
        h('a', { class: 'iconbtn sm', href: `#/calendario/giorno/${addDays(date, 7)}`, 'aria-label': 'Settimana successiva' }, icon('avanti'))),
      strisciaSettimana(data, plan, ws, { scelto: date })),
    h('div', { class: 'mt-3' }, dayBox(ctx, data, plan, date, { titolo: false })));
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

