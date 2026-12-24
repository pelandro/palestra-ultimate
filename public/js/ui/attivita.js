// Attività sportive: creazione/modifica e dettaglio con registrazione del carico effettivo.
import { h, icon, page, list, cell, navButton, badge, openSheet, sheetBar, askConfirm, chooseAction, toast, tile, empty, groupH, groupF, switchEl } from './kit.js';
import { replace } from './dom.js';
import { TIPI_EVENTO, eventTitle, eventLoad, eventDays, eventDayRows, eventTotals, recordingMode, normalizeEvent, normalizzaGiornata, validateEvent } from '../core/eventi.js';
import { dateStr, formatDate, monthKey, capitalize, daysBetween, addDays } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { undoToast } from './comuni.js';
import { passoSecKm, passoTesto, kmTesto, misureOrologio } from '../core/garmin.js';

const PRIORITA = [['A', 'Principale'], ['B', 'Importante'], ['C', 'Secondaria']];

const field = (label, input, hint) => h('label', { class: 'field' }, h('span', null, label), input, hint ? h('small', null, hint) : null);

export async function form(ctx, params) {
  const { repo, go } = ctx;
  const editing = params.id ? await repo.getEvent(params.id) : null;
  if (params.id && !editing) return page({ title: 'Attività', back: { href: '#/calendario', label: 'Calendario' } }, empty('info', 'Attività non trovata', 'Forse è stata eliminata.'));
  const q = params.query || new URLSearchParams();
  const d = editing ? { ...editing } : { type: TIPI_EVENTO[q.get('tipo')] ? q.get('tipo') : 'ultimate', date: q.get('data') || dateStr(), endDate: '', time: '', title: '', plannedMin: null, gamesPlanned: null, location: '', priority: '', note: '', status: 'programmato' };
  // dall'orologio (suggerimento di Oggi): ora e minuti misurati da Garmin e gli id delle attività; la fatica si chiede subito dopo
  const daOrologio = !editing && /^\d+(,\d+)*$/.test(q.get('garmin') || '');
  let durataOrologio = null;
  let fonteDurata = 'manuale';
  if (daOrologio) {
    d.garminIds = q.get('garmin').split(',');
    const min = parseInt(q.get('min'), 10);
    if (Number.isFinite(min) && min > 0) { durataOrologio = d.plannedMin = min; fonteDurata = 'orologio'; }
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(q.get('ora') || '')) d.time = q.get('ora');
  }
  const errBox = h('div');
  const body = h('div');

  const numInput = (key, ph) => h('input', { type: 'text', inputmode: 'numeric', value: d[key] ?? '', placeholder: ph, onInput: (e) => {
    const v = parseInt(e.target.value, 10);
    d[key] = Number.isFinite(v) ? v : null;
    if (key === 'plannedMin') fonteDurata = 'manuale';
  } });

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

  // «Com'è andata» direttamente nel modulo: per un'attività di oggi o di un giorno passato (una sola giornata) si registra tutto in un passo.
  // Tutto facoltativo: la durata è quella del campo «Durata», lo sforzo e le partite si aggiungono qui; niente si stima.
  const a = { rpe: null, games: null, azioniIntense: undefined };
  let svolta = null; // null = ancora da decidere (si decide alla prima apertura in base alla data)
  let altriAperti = !!(editing && (editing.title || editing.location || editing.note)) || d.type === 'torneo';
  const unGiorno = () => !(TIPI_EVENTO[d.type].piuGiorni && d.endDate && d.endDate > d.date);
  const puoRegistrare = () => !editing && d.type !== 'test' && !!d.date && d.date <= dateStr() && unGiorno();
  function draw() {
    endInput = null;
    const t = TIPI_EVENTO[d.type];
    if (svolta === null) svolta = puoRegistrare() && d.type !== 'torneo';
    const types = h('div', { class: 'chips', role: 'group', 'aria-label': 'Tipo di attività' },
      Object.entries(TIPI_EVENTO).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(d.type === k), onClick: () => { d.type = k; if (k === 'torneo') altriAperti = true; svolta = null; draw(); } }, icon(v.icona), v.breve)));
    const registra = puoRegistrare();
    const stato = d.type === 'riposo' ? 'Riposo fatto' : 'Già svolta';
    const nome = field('Nome (facoltativo)', h('input', { type: 'text', value: d.title, placeholder: d.type === 'torneo' ? 'Per esempio: Campionato regionale' : t.label, onInput: (e) => { d.title = e.target.value; } }));
    const luogo = field('Luogo (facoltativo)', h('input', { type: 'text', value: d.location, onInput: (e) => { d.location = e.target.value; } }));
    const note = field('Note', h('textarea', { placeholder: 'Per esempio: obiettivi, avversari, sensazioni', onInput: (e) => { d.note = e.target.value; } }, d.note || ''));
    const importanza = ['torneo', 'partita'].includes(d.type) ? h('div', null, groupH('Importanza (facoltativa)'),
      h('div', { class: 'chips mb-2' }, PRIORITA.map(([k, l]) => h('button', { class: 'chip', 'aria-pressed': String(d.priority === k), onClick: () => { d.priority = d.priority === k ? '' : k; draw(); } }, l))),
      groupF('Serve a pianificare il carico in vista delle gare più importanti.')) : null;
    // nei tornei nome, luogo e importanza contano per la fase della stagione: restano in vista; per il resto si apre «Altri dettagli»
    const dettagli = d.type === 'torneo' ? [nome, luogo, importanza, note] : [
      h('button', { class: 'btn plain sm pl-0 mt-2', 'aria-expanded': String(altriAperti), onClick: () => { altriAperti = !altriAperti; draw(); } }, icon(altriAperti ? 'su' : 'giu'), 'Altri dettagli (nome, luogo, note)'),
      altriAperti ? h('div', null, nome, d.type !== 'riposo' ? luogo : null, importanza, note) : null];
    replace(body,
      groupH('Tipo'), types,
      groupH('Quando'),
      h('div', { class: 'grid2' },
        field(t.piuGiorni ? 'Dal' : 'Giorno', h('input', { type: 'date', value: d.date, onInput: (e) => { cambiaInizio(e.target.value); if (puoRegistrare() !== registra) draw(); } })),
        t.piuGiorni ? field('Al (facoltativo)', endInput = h('input', { type: 'date', value: d.endDate && d.endDate !== d.date ? d.endDate : '', min: d.date, onInput: (e) => { cambiaFine(e.target.value); if (puoRegistrare() !== registra) draw(); } })) : field('Ora (facoltativa)', h('input', { type: 'time', value: d.time, onInput: (e) => { d.time = e.target.value; } }))),
      d.type !== 'riposo' ? h('div', { class: 'grid2' },
        field('Durata (min)', numInput('plannedMin', d.type === 'torneo' ? 'totale' : 'es. 90'), durataOrologio ? 'Puoi scrivere i minuti effettivi.' : null),
        d.type === 'torneo' ? field('Partite previste', numInput('gamesPlanned', 'es. 6')) : null) : null,
      d.type !== 'riposo' ? usaDurataOrologio(durataOrologio, () => { d.plannedMin = durataOrologio; fonteDurata = 'orologio'; draw(); }) : null,
      registra ? h('div', { class: 'mt-3' },
        groupH('Com\'è andata'),
        list(h('div', { class: 'cell' }, h('span', { class: 't grow' }, stato), switchEl(svolta, (v) => { svolta = v; draw(); }, stato))),
        svolta && d.type !== 'riposo' ? h('div', null,
          h('div', { class: 'flabel mt-3' }, 'Sforzo percepito (RPE 1–10, facoltativo)'), rpeGrid(),
          ['torneo', 'partita', 'ultimate'].includes(d.type) ? intensitaCampo(a) : null,
          ['partita', 'torneo'].includes(d.type) ? field('Partite giocate (facoltativo)', h('input', { type: 'text', inputmode: 'numeric', value: a.games ?? '', onInput: (e) => { const v = parseInt(e.target.value, 10); a.games = Number.isFinite(v) ? v : null; } })) : null,
          groupF('Con durata e sforzo l\'app calcola il carico (RPE × minuti). Se non li sai, lasciali vuoti: non viene stimato nulla.')) : !svolta ? groupF('Potrai confermare dal dettaglio.') : null) : null,
      ...dettagli,
      d.garminIds?.length ? groupF(`Ora e durata vengono dall'orologio (${d.garminIds.length === 1 ? 'un\'attività' : `${d.garminIds.length} attività`} di Garmin). Dopo il salvataggio scrivi quanto è stato faticoso.`) : null);
  }
  const rpeGrid = () => {
    const row = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': 'Sforzo percepito da 1 a 10' });
    const drawR = () => row.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => h('button', { 'aria-pressed': String(a.rpe === v), onClick: () => { a.rpe = a.rpe === v ? null : v; drawR(); } }, String(v))));
    drawR();
    return row;
  };
  draw();

  async function save() {
    const subito = puoRegistrare() && svolta; // registrata nello stesso passo: stato «svolto» con i dati di «Com'è andata»
    const actual = subito && d.type !== 'riposo' ? { durationMin: d.plannedMin, ...(daOrologio ? { fonteDurata } : {}), rpe: a.rpe, games: a.games ?? (d.type === 'partita' ? 1 : d.gamesPlanned ?? null), note: '', azioniIntense: a.azioniIntense } : d.actual ?? null;
    const rec = normalizeEvent({ ...d, status: subito ? 'svolto' : (d.status || 'programmato'), actual });
    // dall'orologio: le misure delle attività di Garmin si copiano nell'attività (restano anche se i dati Garmin si cancellano)
    if (daOrologio && rec.garminIds?.length) {
      const att = (await repo.listGarminGiorni().catch(() => [])).flatMap((g) => g.attivita || []).filter((x) => rec.garminIds.includes(x.id));
      const m = att.length === rec.garminIds.length ? misureOrologio(att) : null;
      if (m) { rec.orologio = m; rec.origine = 'orologio'; }
    }
    const errs = validateEvent(rec);
    if (errs.length) { replace(errBox, h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, errs.join(' ')))); errBox.scrollIntoView({ block: 'center' }); return; }
    try {
      const saved = await repo.saveEvent(rec);
      toast(editing ? 'Attività aggiornata' : 'Attività aggiunta');
      // dall'orologio e già svolta: si apre subito «Com'è andata?» con i minuti misurati, manca solo la fatica
      go(`#/attivita/${saved.id}${daOrologio && !subito && saved.date <= dateStr() ? '?registra=1' : ''}`);
    } catch (e) { replace(errBox, h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, e.message))); }
  }
  const back = editing ? `#/attivita/${editing.id}` : `#/calendario/${monthKey(d.date || dateStr())}?g=${d.date || dateStr()}`;
  return page({ title: editing ? 'Modifica attività' : 'Nuova attività', large: false, back: { href: back, label: 'Annulla' }, actions: [navButton('Salva', { onClick: save, strong: true })] },
    h('div', { style: 'height:8px' }), errBox, body);
}

function usaDurataOrologio(minuti, usa) {
  return minuti > 0 ? h('button', { type: 'button', class: 'btn gray mb-2', onClick: usa }, `Usa ${minuti} min di Garmin`) : null;
}

function registerSheet(ctx, e) {
  const misurati = e.orologio?.durataMin;
  const a = { azioniIntense: e.actual?.azioniIntense, durationMin: e.actual?.durationMin ?? e.plannedMin ?? null, fonteDurata: e.actual?.fonteDurata, rpe: e.actual?.rpe ?? null, games: e.actual?.games ?? (e.type === 'partita' ? 1 : e.gamesPlanned ?? null), note: e.actual?.note || '' };
  openSheet((close, cancel) => {
    const rpeRow = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': 'Sforzo percepito da 1 a 10' });
    const drawR = () => rpeRow.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => h('button', { 'aria-pressed': String(a.rpe === v), onClick: () => { a.rpe = a.rpe === v ? null : v; drawR(); } }, String(v))));
    drawR();
    const num = (key) => h('input', { type: 'text', inputmode: 'numeric', value: a[key] ?? '', onInput: (ev) => { const v = parseInt(ev.target.value, 10); a[key] = Number.isFinite(v) ? v : null; } });
    const durata = num('durationMin');
    durata.addEventListener('input', () => { if (misurati) a.fonteDurata = 'manuale'; });
    const err = h('p', { class: 'foot', style: 'color:var(--danger);min-height:18px' });
    const save = async () => {
      try {
        await ctx.repo.saveEvent({ id: e.id, status: 'svolto', actual: a });
        close(); toast('Registrata'); ctx.render();
      } catch (x) { err.textContent = x.message; }
    };
    return h('div', null, sheetBar('Com\'è andata?', { onCancel: cancel, onDone: save, doneLabel: 'Salva' }),
      field(e.type === 'torneo' ? 'Minuti giocati in totale' : 'Durata (minuti)', durata, misurati ? 'Puoi scrivere i minuti effettivi.' : null),
      usaDurataOrologio(misurati, () => { durata.value = misurati; durata.dispatchEvent(new Event('input', { bubbles: true })); a.fonteDurata = 'orologio'; }),
      ['torneo', 'partita'].includes(e.type) ? h('label', { class: 'field' }, h('span', null, 'Partite giocate'), num('games')) : null,
      h('div', { class: 'flabel' }, e.type === 'torneo' ? 'Sforzo medio percepito (RPE 1–10)' : 'Sforzo percepito (RPE 1–10)'), rpeRow,
      ['torneo', 'partita', 'ultimate'].includes(e.type) ? intensitaCampo(a) : null,
      h('label', { class: 'field' }, h('span', null, 'Note'), h('textarea', { onInput: (ev) => { a.note = ev.target.value; } }, a.note)),
      h('p', { class: 'foot' }, 'Con durata e sforzo l\'app calcola il carico (RPE × minuti) e lo usa nel riepilogo settimanale. Se non li sai, lasciali vuoti: non viene stimato nulla.'), err);
  }, { label: 'Registra attività', guard: true });
}

function intensitaCampo(a) {
  return field('Sprint o cambi di direzione intensi (facoltativo)', h('select', {
    onChange: (e) => { a.azioniIntense = e.target.value === '' ? undefined : e.target.value === 'si'; },
  }, h('option', { value: '' }, 'Non indicato'),
    h('option', { value: 'si', selected: a.azioniIntense === true }, 'Sì'),
    h('option', { value: 'no', selected: a.azioniIntense === false }, 'No')));
}

// ---- Registrazione per giornata (tornei e attività di più giorni): tutto facoltativo, nessun valore stimato.
function daySheet(ctx, e, row, minutiOrologio) {
  const cur = e.dailyActual?.[row.date] || {};
  const a = { ...cur, games: cur.games ?? null, durationMin: cur.durationMin ?? null, rpe: cur.rpe ?? null, note: cur.note || '' };
  openSheet((close, cancel) => {
    const rpeRow = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': 'Sforzo medio percepito della giornata da 1 a 10' });
    const drawR = () => rpeRow.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => h('button', { 'aria-pressed': String(a.rpe === v), onClick: () => { a.rpe = a.rpe === v ? null : v; drawR(); } }, String(v))));
    drawR();
    const num = (key, label) => h('input', { type: 'text', inputmode: 'numeric', value: a[key] ?? '', 'aria-label': label, onInput: (ev) => { const v = parseInt(ev.target.value, 10); a[key] = Number.isFinite(v) ? v : null; } });
    const durata = num('durationMin', 'Durata complessiva del gioco in minuti');
    durata.addEventListener('input', () => { if (minutiOrologio) a.fonteDurata = 'manuale'; });
    const err = h('p', { class: 'foot', role: 'alert', style: 'color:var(--danger);min-height:18px' });
    const write = async (daily, toast_) => {
      const status = Object.keys(daily).length || e.actual ? 'svolto' : 'programmato';
      try {
        await ctx.repo.saveEvent({ id: e.id, dailyActual: daily, status: e.status === 'annullato' ? 'annullato' : status });
        close(); toast(toast_); ctx.render();
      } catch (x) { err.textContent = x.message; }
    };
    const save = () => {
      const n = normalizzaGiornata(a);
      const daily = { ...(e.dailyActual || {}) };
      if (n.games == null && n.durationMin == null && n.rpe == null && !n.note && n.azioniIntense == null) delete daily[row.date]; else daily[row.date] = n;
      return write(daily, 'Giornata registrata');
    };
    const remove = async () => {
      if (!(await askConfirm({ title: 'Togliere i dati di questa giornata?', text: 'La giornata torna «da registrare»: non conta più nel carico del torneo.', ok: 'Togli', danger: true }))) return;
      const daily = { ...(e.dailyActual || {}) };
      delete daily[row.date];
      await write(daily, 'Dati della giornata tolti');
    };
    return h('div', null, sheetBar(capitalize(formatDate(row.date, { weekday: true })), { onCancel: cancel, onDone: save, doneLabel: 'Salva' }),
      h('label', { class: 'field' }, h('span', null, 'Partite giocate'), num('games', 'Partite giocate')),
      field('Durata complessiva del gioco (minuti)', durata),
      usaDurataOrologio(minutiOrologio, () => { durata.value = minutiOrologio; durata.dispatchEvent(new Event('input', { bubbles: true })); a.fonteDurata = 'orologio'; }),
      h('div', { class: 'flabel' }, 'Sforzo medio percepito (RPE 1–10)'), rpeRow,
      e.type === 'torneo' ? intensitaCampo(a) : null,
      h('label', { class: 'field' }, h('span', null, 'Note'), h('textarea', { 'aria-label': 'Note della giornata', onInput: (ev) => { a.note = ev.target.value; } }, a.note)),
      h('p', { class: 'foot' }, 'Compila solo quello che sai. Il carico della giornata (RPE × minuti) c\'è solo se inserisci sia lo sforzo sia la durata: nulla viene stimato.'),
      err, row.registrata ? h('button', { class: 'btn danger block mt-3', onClick: remove }, 'Togli i dati di questa giornata') : null);
  }, { label: 'Registra la giornata', guard: true });
}

function giornateSection(ctx, e, giorniGarmin) {
  const today = dateStr();
  const rows = eventDayRows(e);
  const tot = eventTotals(e);
  const items = rows.map((r) => {
    const misurati = giorniGarmin.get(r.date);
    const parts = r.registrata ? [r.games != null ? `${r.games} ${r.games === 1 ? 'partita' : 'partite'}` : null, r.durationMin ? `${r.durationMin} min` : null, r.rpe ? `RPE ${r.rpe}` : null, r.azioniIntense === true ? 'sprint o cambi intensi' : null, r.load ? `carico ${kgFmt(r.load)}` : 'carico non calcolabile (servono durata e RPE)'] : [];
    const futura = r.date > today;
    return cell({
      icon: r.registrata ? 'spunta' : 'orologio', tint: r.registrata ? 't-gym' : 't-gray',
      title: capitalize(formatDate(r.date, { weekday: true })),
      sub: r.registrata ? parts.filter(Boolean).join(' · ') : futura ? 'In programma' : misurati ? `${misurati} min da Garmin da confermare` : 'Da registrare',
      right: futura && !r.registrata ? null : badge(r.registrata ? 'svolto' : 'non_registrata', r.registrata ? null : 'Da registrare'),
      onClick: futura && !r.registrata ? null : () => daySheet(ctx, e, r, misurati),
    });
  });
  const legacy = tot.mode === 'complessiva';
  return h('div', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('h2', null, 'Giornate')),
    list(...items),
    tot.mode === 'giornaliera'
      ? h('div', { class: 'card mt-3' }, h('div', { class: 'foot' }, 'Carico del torneo (somma delle giornate)'),
        h('div', { class: 'mid' }, tot.load != null ? kgFmt(tot.load) : '—', tot.load != null ? h('small', { class: 'muted fs-sub' }, ' RPE × min') : null),
        h('p', { class: 'foot mt-2' }, [`${tot.registrate} ${tot.registrate === 1 ? 'giornata registrata' : 'giornate registrate'} su ${tot.giorni}`, tot.games != null ? `${tot.games} partite` : null, tot.durationMin ? `${tot.durationMin} min di gioco` : null, tot.conCarico + ' su ' + tot.giorni + ' con durata e sforzo'].filter(Boolean).join(' · '),
          tot.load != null && tot.conCarico < tot.giorni ? ' Il totale conta solo le giornate con durata e sforzo.' : ''))
      : null,
    legacy ? h('div', { class: 'notice warn mt-3' }, icon('info'), h('div', { class: 'grow' }, h('b', null, 'Registrazione complessiva. '),
      `${e.actual?.durationMin ? `${e.actual.durationMin} min` : 'durata non indicata'}${e.actual?.rpe ? `, RPE ${e.actual.rpe}` : ''}${e.actual?.games != null ? `, ${e.actual.games} partite` : ''}. Il carico è ripartito in parti uguali tra i giorni: è una stima, non un dato per giornata. Registra le giornate una per una per avere il carico reale.`,
      h('div', { class: 'mt-2' }, h('button', { class: 'btn sm gray', onClick: () => registerSheet(ctx, e) }, 'Modifica il blocco complessivo')))) : null);
}

// Misure dell'orologio copiate nell'attività: distanza, passo (calcolato: durata ÷ distanza, solo per la corsa) e battito.
function sezioneOrologio(e) {
  const o = e.orologio;
  const passo = e.type === 'corsa' ? passoSecKm(o.distanzaM, o.durataMin) : null;
  const box = (titolo, valore, unita) => h('div', { class: 'card' }, h('div', { class: 'foot' }, titolo), h('div', { class: 'mid' }, valore, unita ? h('small', { class: 'muted fs-sub' }, ` ${unita}`) : null));
  const caselle = [
    o.distanzaM ? box('Distanza', kmTesto(o.distanzaM).replace(' km', ''), 'km') : null,
    passo ? box('Passo medio', passoTesto(passo).replace(' /km', ''), '/km') : null,
    o.fcMedia ? box('Battito medio', String(o.fcMedia), 'bpm') : null,
    o.fcMax ? box('Battito massimo', String(o.fcMax), 'bpm') : null,
    e.status !== 'svolto' || e.actual?.durationMin !== o.durataMin ? box('Durata misurata', String(o.durataMin), 'min') : null,
  ].filter(Boolean);
  const n = e.garminIds?.length || o.n || 1;
  const daSalute = e.origine === 'salute' && !e.garminIds?.length;
  return h('div', { class: 'sec' }, h('div', { class: 'sec-head' }, h('h2', null, daSalute ? 'Da Apple Salute' : 'Dall\'orologio')),
    caselle.length ? h('div', { class: 'grid2' }, caselle) : null,
    h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, daSalute ? `Misure di Apple Salute${passo ? '; il passo è calcolato da durata e distanza' : ''}.` : `${n === 1 ? 'Un\'attività' : `${n} attività`} di Garmin: misure dell'orologio${passo ? '; il passo è calcolato da durata e distanza' : ''}${n > 1 && o.fcMedia ? '; il battito medio è pesato sui minuti' : ''}.`));
}

export async function detail(ctx, params) {
  const { id } = params;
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
  const root = page({ title: eventTitle(e), sub: when, back: { href: `#/calendario/${monthKey(e.date)}?g=${e.date}`, label: 'Calendario' }, actions: [navButton('Modifica', { href: `#/attivita/${e.id}/modifica` }), navButton('menu', { onClick: () => menuAttivita(), label: 'Altre azioni' })] });
  if (e.deletedAt) root.append(h('div', { class: 'notice warn' }, icon('attenzione'), h('div', { class: 'grow' }, 'Questa attività è stata eliminata.'), h('button', { class: 'btn sm gray', onClick: async () => { await repo.restoreEvent(e.id); ctx.render(); } }, 'Ripristina')));

  root.append(h('div', { class: 'card' },
    h('div', { class: 'row' }, tile(t.icona, `t-${e.type}`, true), h('div', { class: 'grow' }, h('div', { class: 'fw-6' }, t.label), h('div', { class: 'mt-1' }, badge(e.status === 'programmato' && e.date < today ? 'non_registrata' : e.status, e.status === 'programmato' && e.date < today ? 'Da registrare' : null)))),
    list(
      e.time ? cell({ icon: 'orologio', title: 'Ora', value: e.time }) : null,
      e.plannedMin && !(e.garminIds?.length && e.status === 'svolto') ? cell({ icon: 'cronometro', title: e.garminIds?.length ? 'Durata misurata' : 'Durata prevista', value: `${e.plannedMin} min` }) : null,
      e.garminIds?.length && !e.orologio ? cell({ icon: 'polso', title: 'Dall\'orologio', value: e.garminIds.length === 1 ? '1 attività Garmin' : `${e.garminIds.length} attività Garmin`, chevron: false }) : null,
      e.gamesPlanned != null ? cell({ icon: 'partita', title: 'Partite previste', value: String(e.gamesPlanned) }) : null,
      e.location ? cell({ icon: 'luogo', title: 'Luogo', value: e.location }) : null,
      e.priority ? cell({ icon: 'stella', title: 'Importanza', value: PRIORITA.find(([k]) => k === e.priority)?.[1] }) : null)));
  if (e.note) root.append(h('div', { class: 'card mt-3' }, h('div', { class: 'foot mb-1' }, 'Note'), h('p', null, e.note)));

  if (e.type === 'riposo' && !e.deletedAt && e.status === 'programmato' && e.date <= today) {
    root.append(h('button', { class: 'btn primary block mt-3', onClick: async () => {
      await repo.saveEvent({ id: e.id, status: 'svolto' });
      toast('Riposo registrato');
      ctx.render();
    } }, 'Conferma il riposo'));
  }
  if (e.type !== 'riposo' && days.length > 1) {
    const minutiPerGiorno = new Map();
    if (e.garminIds?.length) {
      for (const giorno of await repo.listGarminGiorni().catch(() => [])) {
        const misure = misureOrologio((giorno.attivita || []).filter((a) => e.garminIds.includes(a.id)));
        if (misure) minutiPerGiorno.set(giorno.date, misure.durataMin);
      }
    }
    root.append(giornateSection(ctx, e, minutiPerGiorno));
    if (e.status === 'programmato' && e.date <= today && !recordingMode(e)) root.append(h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'Tocca una giornata per registrare partite, durata e sforzo: puoi compilare solo ciò che sai.'));
  } else if (e.type !== 'riposo') {
    if (e.status === 'svolto') {
      root.append(h('div', { class: 'sec' }, h('div', { class: 'sec-head' }, h('h2', null, 'Carico registrato'), h('button', { onClick: () => registerSheet(ctx, e) }, 'Modifica')),
        h('div', { class: 'grid2' },
          h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Durata'), h('div', { class: 'mid' }, e.actual?.durationMin ? `${e.actual.durationMin}` : '—', e.actual?.durationMin ? h('small', { class: 'muted fs-sub' }, ' min') : null)),
          h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Sforzo (RPE)'), h('div', { class: 'mid' }, e.actual?.rpe ? `${e.actual.rpe}/10` : '—')),
          e.actual?.games != null ? h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Partite giocate'), h('div', { class: 'mid' }, String(e.actual.games))) : null,
          h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Carico (RPE × min)'), h('div', { class: 'mid' }, load ? kgFmt(load) : '—'))),
        !load && e.actual?.durationMin && !e.actual?.rpe ? h('button', { class: 'btn primary block mt-3', onClick: () => registerSheet(ctx, e) }, 'Scrivi quanto è stata faticosa') : null,
        !load ? h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, e.actual?.durationMin && !e.actual?.rpe ? 'Aggiungi lo sforzo percepito per calcolare il carico sui minuti registrati.' : 'Per calcolare il carico servono durata e sforzo.') : null,
        e.actual?.note ? h('div', { class: 'card mt-3' }, h('p', null, e.actual.note)) : null));
    } else if (e.status === 'programmato' && e.date <= today) {
      root.append(h('div', { class: 'sec' }, h('div', { class: 'card' }, h('h3', null, 'Com\'è andata?'),
        h('p', { class: 'muted mt-1' }, 'Registra durata, sforzo e partite giocate: serviranno per valutare il carico complessivo con la palestra.'),
        h('div', { class: 'row mt-4' },
          h('button', { class: 'btn primary grow', onClick: () => registerSheet(ctx, e) }, icon('spunta'), 'Svolta'),
          h('button', { class: 'btn gray grow', onClick: async () => { await repo.saveEvent({ id: e.id, status: 'saltato' }); toast('Segnata come saltata'); ctx.render(); } }, 'Non svolta')))));
    }
  }
  if (e.orologio) root.append(sezioneOrologio(e));
  if (e.type === 'test') root.append(h('a', { class: 'btn gray block mt-3', href: `#/progressi/test?nuovo=1&data=${e.date}` }, icon('cronometro'), 'Registra i risultati dei test'));

  // le azioni rare stanno nel menu «⋯» in alto: la pagina mostra solo l'attività (elimina in rosso, per ultimo)
  async function menuAttivita() {
    const v = await chooseAction(eventTitle(e), [
      ['saltato', 'svolto'].includes(e.status) ? { label: 'Segna come non registrata', value: 'riporta', icon: 'ripristina' } : null,
      e.status !== 'annullato' ? { label: 'Annulla l\'attività', value: 'annulla', icon: 'salta' } : { label: 'Ripristina (in programma)', value: 'ripristina', icon: 'ripristina' },
      !e.deletedAt ? { label: 'Elimina', value: 'elimina', icon: 'cestino', danger: true } : null,
    ].filter(Boolean));
    if (v === 'riporta') { await repo.saveEvent({ id: e.id, status: 'programmato', actual: null }); toast('Esito tolto'); ctx.render(); }
    if (v === 'annulla') { await repo.saveEvent({ id: e.id, status: 'annullato' }); undoToast('Attività annullata', async () => { await repo.saveEvent({ id: e.id, status: 'programmato' }); ctx.render(); }); ctx.render(); }
    if (v === 'ripristina') { await repo.saveEvent({ id: e.id, status: 'programmato' }); ctx.render(); }
    if (v === 'elimina') {
      if (!(await askConfirm({ title: 'Eliminare l\'attività?', text: 'Sparirà dal calendario e dal carico. Potrai annullare subito dopo.', ok: 'Elimina', danger: true }))) return;
      await repo.deleteEvent(e.id);
      go(`#/calendario/${monthKey(e.date)}?g=${e.date}`);
      undoToast('Attività eliminata', async () => { await repo.restoreEvent(e.id); go(`#/attivita/${e.id}`); });
    }
  }
  // arrivando dal modulo precompilato dall'orologio o dal suggerimento «scrivi la fatica»: «Com'è andata?» si apre da solo una volta
  // (la richiesta si toglie dall'indirizzo)
  if (params.query?.get('registra') === '1') {
    history.replaceState(history.state, '', `#/attivita/${e.id}`);
    const daCompletare = e.status === 'programmato' || (e.status === 'svolto' && !e.actual?.rpe);
    if (daCompletare && e.type !== 'riposo' && days.length === 1 && !e.deletedAt && e.date <= today) setTimeout(() => registerSheet(ctx, e), 0);
  }
  return root;
}
