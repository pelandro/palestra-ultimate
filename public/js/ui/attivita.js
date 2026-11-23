// Attività sportive: creazione/modifica e dettaglio con registrazione del carico effettivo.
import { h, icon, page, list, cell, navButton, badge, openSheet, sheetBar, askConfirm, toast, tile, empty, groupH, groupF } from './kit.js';
import { replace } from './dom.js';
import { TIPI_EVENTO, eventTitle, eventLoad, eventDays, normalizeEvent, validateEvent } from '../core/eventi.js';
import { dateStr, formatDate, monthKey, capitalize, daysBetween, addDays } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { undoToast } from './comuni.js';

const PRIORITA = [['A', 'Principale'], ['B', 'Importante'], ['C', 'Secondaria']];

export async function form(ctx, params) {
  const { repo, go } = ctx;
  const editing = params.id ? await repo.getEvent(params.id) : null;
  if (params.id && !editing) return page({ title: 'Attività', back: { href: '#/calendario', label: 'Calendario' } }, empty('info', 'Attività non trovata', 'Forse è stata eliminata.'));
  const q = params.query || new URLSearchParams();
  const d = editing ? { ...editing } : { type: TIPI_EVENTO[q.get('tipo')] ? q.get('tipo') : 'ultimate', date: q.get('data') || dateStr(), endDate: '', time: '', title: '', plannedMin: null, gamesPlanned: null, location: '', priority: '', note: '', status: 'programmato' };
  const errBox = h('div');
  const body = h('div');

  const field = (label, input, hint) => h('label', { class: 'field' }, h('span', null, label), input, hint ? h('small', null, hint) : null);
  const numInput = (key, ph) => h('input', { type: 'text', inputmode: 'numeric', value: d[key] ?? '', placeholder: ph, onInput: (e) => { const v = parseInt(e.target.value, 10); d[key] = Number.isFinite(v) ? v : null; } });

  // La data di fine non può precedere l'inizio: il selettore di iOS non sempre rispetta `min`, quindi si controlla qui.
  let endInput = null;
  const avvisoFine = () => replace(errBox, d.endDate && d.date && d.endDate < d.date ? h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, 'La fine non può precedere l\'inizio.')) : null);
  function cambiaInizio(v) {
    const prima = d.date;
    d.date = v;
    if (endInput) {
      endInput.min = v;
      // se c'era una fine, si sposta insieme all'inizio e la durata dell'evento resta la stessa
      if (d.endDate && prima && v) { d.endDate = addDays(v, Math.max(0, daysBetween(prima, d.endDate))); endInput.value = d.endDate !== v ? d.endDate : ''; }
    }
    avvisoFine();
  }
  function cambiaFine(v) { d.endDate = v; avvisoFine(); }

  function draw() {
    endInput = null;
    const t = TIPI_EVENTO[d.type];
    const types = h('div', { class: 'grid2', role: 'radiogroup', 'aria-label': 'Tipo di attività', style: 'grid-template-columns:repeat(3,minmax(0,1fr));gap:8px' },
      Object.entries(TIPI_EVENTO).map(([k, v]) => h('button', { class: 'card tap', role: 'radio', 'aria-checked': String(d.type === k), style: `padding:12px 8px;text-align:center;${d.type === k ? 'box-shadow:inset 0 0 0 2px var(--accent)' : ''}`, onClick: () => { d.type = k; draw(); } },
        tile(v.icona, `t-${k}`, true), h('div', { style: 'font-size:13px;font-weight:600;margin-top:6px' }, v.breve))));
    replace(body,
      groupH('Tipo'), types,
      groupH('Dettagli'),
      field('Nome (facoltativo)', h('input', { type: 'text', value: d.title, placeholder: d.type === 'torneo' ? 'Per esempio: Campionato regionale' : t.label, onInput: (e) => { d.title = e.target.value; } })),
      h('div', { class: 'grid2' },
        field(t.piuGiorni ? 'Dal' : 'Giorno', h('input', { type: 'date', value: d.date, onInput: (e) => cambiaInizio(e.target.value) })),
        t.piuGiorni ? field('Al (facoltativo)', endInput = h('input', { type: 'date', value: d.endDate && d.endDate !== d.date ? d.endDate : '', min: d.date, onInput: (e) => cambiaFine(e.target.value) })) : field('Ora (facoltativa)', h('input', { type: 'time', value: d.time, onInput: (e) => { d.time = e.target.value; } }))),
      d.type !== 'riposo' ? h('div', { class: 'grid2' },
        field('Durata (min)', numInput('plannedMin', d.type === 'torneo' ? 'totale' : 'es. 90')),
        d.type === 'torneo' ? field('Partite previste', numInput('gamesPlanned', 'es. 6')) : field('Luogo (facoltativo)', h('input', { type: 'text', value: d.location, onInput: (e) => { d.location = e.target.value; } }))) : null,
      d.type === 'torneo' ? field('Luogo (facoltativo)', h('input', { type: 'text', value: d.location, onInput: (e) => { d.location = e.target.value; } })) : null,
      ['torneo', 'partita'].includes(d.type) ? h('div', null, groupH('Importanza (facoltativa)'),
        h('div', { class: 'chips', style: 'margin-bottom:6px' }, PRIORITA.map(([k, l]) => h('button', { class: 'chip', 'aria-pressed': String(d.priority === k), onClick: () => { d.priority = d.priority === k ? '' : k; draw(); } }, l))),
        groupF('Serve a pianificare il carico in vista delle gare più importanti.')) : null,
      field('Note', h('textarea', { placeholder: 'Per esempio: obiettivi, avversari, sensazioni', onInput: (e) => { d.note = e.target.value; } }, d.note || '')));
  }
  draw();

  async function save() {
    const rec = normalizeEvent({ ...d, status: d.status || 'programmato' });
    const errs = validateEvent(rec);
    if (errs.length) { replace(errBox, h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, errs.join(' ')))); errBox.scrollIntoView({ block: 'center' }); return; }
    try {
      const saved = await repo.saveEvent(rec);
      toast(editing ? 'Attività aggiornata' : 'Attività aggiunta');
      go(`#/attivita/${saved.id}`);
    } catch (e) { replace(errBox, h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, e.message))); }
  }
  const back = editing ? `#/attivita/${editing.id}` : `#/calendario/${monthKey(d.date || dateStr())}?g=${d.date || dateStr()}`;
  return page({ title: editing ? 'Modifica attività' : 'Nuova attività', large: false, back: { href: back, label: 'Annulla' }, actions: [navButton('Salva', { onClick: save, strong: true })] },
    h('div', { style: 'height:8px' }), errBox, body,
    h('button', { class: 'btn primary block', style: 'margin-top:8px', onClick: save }, editing ? 'Salva modifiche' : 'Aggiungi attività'));
}

function registerSheet(ctx, e) {
  const a = { durationMin: e.actual?.durationMin ?? e.plannedMin ?? null, rpe: e.actual?.rpe ?? null, games: e.actual?.games ?? (e.type === 'partita' ? 1 : e.gamesPlanned ?? null), note: e.actual?.note || '' };
  openSheet((close) => {
    const rpeRow = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': 'Sforzo percepito da 1 a 10' });
    const drawR = () => rpeRow.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => h('button', { 'aria-pressed': String(a.rpe === v), onClick: () => { a.rpe = a.rpe === v ? null : v; drawR(); } }, String(v))));
    drawR();
    const num = (key) => h('input', { type: 'text', inputmode: 'numeric', value: a[key] ?? '', onInput: (ev) => { const v = parseInt(ev.target.value, 10); a[key] = Number.isFinite(v) ? v : null; } });
    const err = h('p', { class: 'foot', style: 'color:var(--danger);min-height:18px' });
    const save = async () => {
      try {
        await ctx.repo.saveEvent({ id: e.id, status: 'svolto', actual: a });
        close(); toast('Registrata'); ctx.render();
      } catch (x) { err.textContent = x.message; }
    };
    return h('div', null, sheetBar('Com\'è andata?', { onCancel: () => close(), onDone: save, doneLabel: 'Salva' }),
      h('label', { class: 'field' }, h('span', null, e.type === 'torneo' ? 'Minuti giocati in totale' : 'Durata (minuti)'), num('durationMin')),
      ['torneo', 'partita'].includes(e.type) ? h('label', { class: 'field' }, h('span', null, 'Partite giocate'), num('games')) : null,
      h('div', { class: 'flabel' }, e.type === 'torneo' ? 'Sforzo medio percepito (RPE 1–10)' : 'Sforzo percepito (RPE 1–10)'), rpeRow,
      h('label', { class: 'field' }, h('span', null, 'Note'), h('textarea', { onInput: (ev) => { a.note = ev.target.value; } }, a.note)),
      h('p', { class: 'foot' }, 'Con durata e sforzo l\'app calcola il carico (RPE × minuti) e lo usa nel riepilogo settimanale. Se non li sai, lasciali vuoti: non viene stimato nulla.'), err);
  }, { label: 'Registra attività' });
}

export async function detail(ctx, { id }) {
  const { repo, go } = ctx;
  const e = await repo.getEvent(id);
  if (!e) return page({ title: 'Attività', back: { href: '#/calendario', label: 'Calendario' } }, empty('info', 'Attività non trovata', 'Forse è stata eliminata.'));
  const t = TIPI_EVENTO[e.type];
  const today = dateStr();
  const days = eventDays(e);
  const load = eventLoad(e);
  const dd = daysBetween(today, e.date);
  const quando = e.status === 'programmato' && dd > 0 ? ` · ${dd === 1 ? 'domani' : `tra ${dd} giorni`}` : e.status === 'programmato' && dd === 0 ? ' · oggi' : '';
  const when = (days.length > 1 ? `${formatDate(e.date)} – ${formatDate(e.endDate)} · ${days.length} giorni` : capitalize(formatDate(e.date, { weekday: true }))) + quando;
  const root = page({ title: eventTitle(e), sub: when, back: { href: `#/calendario/${monthKey(e.date)}?g=${e.date}`, label: 'Calendario' }, actions: [navButton('Modifica', { href: `#/attivita/${e.id}/modifica` })] });
  if (e.deletedAt) root.append(h('div', { class: 'notice warn' }, icon('attenzione'), h('div', { class: 'grow' }, 'Questa attività è stata eliminata.'), h('button', { class: 'btn sm gray', onClick: async () => { await repo.restoreEvent(e.id); ctx.render(); } }, 'Ripristina')));

  root.append(h('div', { class: 'card' },
    h('div', { class: 'row' }, tile(t.icona, `t-${e.type}`, true), h('div', { class: 'grow' }, h('div', { style: 'font-weight:600' }, t.label), h('div', { style: 'margin-top:2px' }, badge(e.status === 'programmato' && e.date < today ? 'non_registrata' : e.status, e.status === 'programmato' && e.date < today ? 'Da registrare' : null)))),
    list(
      e.time ? cell({ icon: 'orologio', title: 'Ora', value: e.time }) : null,
      e.plannedMin ? cell({ icon: 'cronometro', title: 'Durata prevista', value: `${e.plannedMin} min` }) : null,
      e.gamesPlanned != null ? cell({ icon: 'partita', title: 'Partite previste', value: String(e.gamesPlanned) }) : null,
      e.location ? cell({ icon: 'luogo', title: 'Luogo', value: e.location }) : null,
      e.priority ? cell({ icon: 'stella', title: 'Importanza', value: PRIORITA.find(([k]) => k === e.priority)?.[1] }) : null)));
  if (e.note) root.append(h('div', { class: 'card', style: 'margin-top:10px' }, h('div', { class: 'foot', style: 'margin-bottom:4px' }, 'Note'), h('p', null, e.note)));

  if (e.type !== 'riposo') {
    if (e.status === 'svolto') {
      root.append(h('div', { class: 'sec' }, h('div', { class: 'sec-head' }, h('h2', null, 'Carico registrato'), h('button', { onClick: () => registerSheet(ctx, e) }, 'Modifica')),
        h('div', { class: 'grid2' },
          h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Durata'), h('div', { class: 'mid' }, e.actual?.durationMin ? `${e.actual.durationMin}` : '—', e.actual?.durationMin ? h('small', { class: 'muted', style: 'font-size:15px' }, ' min') : null)),
          h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Sforzo (RPE)'), h('div', { class: 'mid' }, e.actual?.rpe ? `${e.actual.rpe}/10` : '—')),
          e.actual?.games != null ? h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Partite giocate'), h('div', { class: 'mid' }, String(e.actual.games))) : null,
          h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Carico (RPE × min)'), h('div', { class: 'mid' }, load ? kgFmt(load) : '—'))),
        !load ? h('p', { class: 'foot', style: 'margin:8px 4px 0' }, 'Senza durata e sforzo il carico non si calcola (e non viene stimato).') : null,
        e.actual?.note ? h('div', { class: 'card', style: 'margin-top:10px' }, h('p', null, e.actual.note)) : null));
    } else if (e.status === 'programmato' && e.date <= today) {
      root.append(h('div', { class: 'sec' }, h('div', { class: 'card' }, h('h3', null, 'Com\'è andata?'),
        h('p', { class: 'muted', style: 'margin-top:4px' }, 'Registra durata, sforzo e partite giocate: serviranno per valutare il carico complessivo con la palestra.'),
        h('div', { class: 'row', style: 'margin-top:14px' },
          h('button', { class: 'btn primary grow', onClick: () => registerSheet(ctx, e) }, icon('spunta'), 'Svolta'),
          h('button', { class: 'btn gray grow', onClick: async () => { await repo.saveEvent({ id: e.id, status: 'saltato' }); toast('Segnata come saltata'); ctx.render(); } }, 'Non svolta')))));
    }
  }
  if (e.type === 'test') root.append(h('a', { class: 'btn gray block', style: 'margin-top:12px', href: `#/progressi/test?nuovo=1&data=${e.date}` }, icon('cronometro'), 'Registra i risultati dei test'));

  const acts = [];
  if (['saltato', 'svolto'].includes(e.status)) acts.push(cell({ title: 'Riporta a «in programma»', cls: 'accent', chevron: false, onClick: async () => { await repo.saveEvent({ id: e.id, status: 'programmato', actual: null }); toast('Esito tolto'); ctx.render(); } }));
  if (e.status !== 'annullato') acts.push(cell({ title: 'Annulla l\'attività', cls: 'accent', chevron: false, onClick: async () => { await repo.saveEvent({ id: e.id, status: 'annullato' }); undoToast('Attività annullata', async () => { await repo.saveEvent({ id: e.id, status: 'programmato' }); ctx.render(); }); ctx.render(); } }));
  else acts.push(cell({ title: 'Ripristina (in programma)', cls: 'accent', chevron: false, onClick: async () => { await repo.saveEvent({ id: e.id, status: 'programmato' }); ctx.render(); } }));
  if (!e.deletedAt) acts.push(cell({ title: 'Elimina', cls: 'danger', chevron: false, onClick: async () => {
    if (!(await askConfirm({ title: 'Eliminare l\'attività?', text: 'Sparirà dal calendario e dal carico. Potrai annullare subito dopo.', ok: 'Elimina', danger: true }))) return;
    await repo.deleteEvent(e.id);
    go(`#/calendario/${monthKey(e.date)}?g=${e.date}`);
    undoToast('Attività eliminata', async () => { await repo.restoreEvent(e.id); go(`#/attivita/${e.id}`); });
  } }));
  root.append(h('div', { class: 'sec' }, list(...acts)));
  return root;
}
