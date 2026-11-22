// Schermata della seduta: inserimento rapido delle serie con salvataggio a ogni tocco.
import { h, icon, openSheet, askConfirm, toast, badge } from './kit.js';
import { replace } from './dom.js';
import { addSet, updateSet, removeSet, replaceEntry, finishWorkout, suggestStatus, visibleSets } from '../core/workout.js';
import { workoutSummary, lastPerformance, kgFmt } from '../core/calc.js';
import { describePlan } from '../core/programs.js';
import { formatDate } from '../core/dates.js';
import { entryFor } from '../data/sessione.js';
import { setText, effortText, pickExercise, showExercise, statTile } from './comuni.js';

const nowIso = () => new Date().toISOString();

export async function view(ctx, { id }) {
  const { repo, app } = ctx;
  let w = await repo.getWorkout(id);
  if (!w) return h('div', null, topBar('Seduta non trovata', { back: '#/oggi' }), h('div', { class: 'card empty' }, h('p', null, 'Questa seduta non esiste più.')));
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const others = (await repo.listWorkouts()).filter((x) => x.id !== w.id);
  const settings = app.settings;
  const rpeMode = settings.effort === 'rir' ? 'rir' : 'rpe';
  const step = Number(settings.weightStep) || 2.5;
  // nelle sedute già chiuse nessuna serie è aperta: si apre solo toccandola
  let active = w.status === 'in_corso' ? firstUndone() : null;
  let tick = null;

  const root = h('div');
  const bar = h('div', { class: 'sessionbar' });
  const list = h('div');
  const foot = h('div');
  root.append(bar, list, foot);

  // ---- salvataggio automatico (in coda, così l'ordine delle scritture è sempre quello dei tocchi)
  let chain = Promise.resolve();
  let state = { text: '', err: false };
  const savedEl = h('span', { class: 'saved', 'aria-live': 'polite' });
  function showSaved() {
    savedEl.textContent = state.text;
    savedEl.className = `saved${state.err ? ' err' : ''}`;
  }
  function persist() {
    const snapshot = w;
    state = { text: 'Salvataggio…', err: false };
    showSaved();
    chain = chain.then(() => repo.saveWorkout(snapshot)).then(
      (rec) => { w = { ...w, updatedAt: rec.updatedAt }; state = { text: 'Salvato', err: false }; showSaved(); },
      () => { state = { text: 'Non salvato — tocca per riprovare', err: true }; showSaved(); },
    );
    return chain;
  }
  savedEl.addEventListener('click', () => { if (state.err) persist(); });

  function firstUndone() {
    for (const e of w.entries) {
      if (e.skipped) continue;
      const s = visibleSets(e).find((x) => !x.done);
      if (s) return s.id;
    }
    return null;
  }
  const entryIndex = (eid) => w.entries.findIndex((e) => e.id === eid);
  function mutateEntry(eid, fn) {
    const i = entryIndex(eid);
    const res = fn(w.entries[i]);
    w = { ...w, entries: w.entries.map((e, k) => (k === i ? res : e)) };
    persist();
  }

  // ---- barra superiore
  function drawBar() {
    const sum = workoutSummary(w);
    const planned = Math.max(sum.planned, sum.sets);
    const pct = planned ? Math.min(100, Math.round((sum.sets / planned) * 100)) : 0;
    const last = lastDoneAt();
    const rest = h('span', { class: 'rest num', 'aria-label': 'Tempo dall\'ultima serie' });
    const upd = () => { rest.textContent = last && w.status === 'in_corso' ? `Recupero ${fmtClock(Date.now() - last)}` : ''; };
    upd();
    clearInterval(tick);
    if (last && w.status === 'in_corso') tick = setInterval(upd, 1000);
    replace(bar,
      h('div', { class: 'row' },
        h('button', { class: 'back', 'aria-label': 'Torna a Oggi', onClick: () => { location.hash = '#/oggi'; } }, icon('indietro')),
        h('div', { class: 'grow' }, h('div', { style: 'font-weight:800;font-size:18px;line-height:1.2' }, w.name), h('div', { class: 'muted small' }, formatDate(w.date, { weekday: true }))),
        badge(w.status)),
      h('div', { class: 'row', style: 'margin-top:6px;justify-content:space-between' },
        h('span', { class: 'small num' }, planned ? `${sum.sets}/${planned} serie` : `${sum.sets} serie`), rest, savedEl),
      h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { style: `width:${pct}%` })));
    showSaved();
  }
  function lastDoneAt() {
    let t = 0;
    for (const e of w.entries) for (const s of e.sets) if (s.done && !s.deletedAt && s.doneAt) t = Math.max(t, Date.parse(s.doneAt));
    return t || null;
  }
  const fmtClock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

  // ---- una scheda per esercizio
  const cards = new Map();
  function drawEntry(e) {
    const ex = exMap.get(e.exerciseId);
    const last = lastPerformance(others, e.exerciseId);
    const sets = visibleSets(e);
    const card = h('section', { class: `card entry${e.skipped ? ' skipped' : ''}`, 'data-entry': e.id });
    card.append(h('div', { class: 'entry-head' },
      h('div', { class: 'grow' },
        h('h2', null, h('button', { class: 'namebtn', 'aria-label': `Informazioni su ${e.exerciseName}`, onClick: () => ex && showExercise(ex) }, e.exerciseName)),
        e.replacedFrom ? h('div', { class: 'muted small' }, `al posto di ${exMap.get(e.replacedFrom)?.name || 'un altro esercizio'}`) : null,
        e.plan ? h('div', { class: 'plan' }, describePlan(e.plan, e.measure), e.plan.intent ? ` · ${e.plan.intent}` : '') : null),
      h('button', { class: 'iconbtn', 'aria-label': `Azioni per ${e.exerciseName}`, onClick: () => entryMenu(e) }, icon('menu'))));
    if (e.skipped) {
      card.append(h('p', { class: 'muted', style: 'margin-top:10px' }, e.skipReason === 'sostituito' ? 'Sostituito.' : 'Esercizio saltato.'),
        e.skipReason === 'sostituito' ? null : h('button', { class: 'btn small', style: 'margin-top:8px', onClick: () => { mutateEntry(e.id, (x) => ({ ...x, skipped: false, skipReason: '' })); redrawEntry(e.id); drawBar(); } }, 'Riprendi'));
      return card;
    }
    if (e.plan?.loadCriterion || e.plan?.note) card.append(h('p', { class: 'muted small', style: 'margin-top:6px' }, [e.plan.loadCriterion, e.plan.note].filter(Boolean).join(' — ')));
    if (last) card.append(h('div', { class: 'last' }, 'Ultima volta: ', h('b', null, lastText(last, e.measure)), ` (${formatDate(last.date)})`));
    const box = h('div', { class: 'sets' });
    sets.forEach((s, i) => box.append(s.id === active ? panel(e, s, i, last) : row(e, s, i)));
    card.append(box, h('button', { class: 'btn ghost small', style: 'margin-top:10px', onClick: () => addNewSet(e) }, icon('piu'), 'Aggiungi serie'));
    return card;
  }
  function lastText(p, measure) {
    return p.sets.slice(0, 5).map((s) => setText(s, measure)).join('  ·  ') + (p.sets.length > 5 ? ' …' : '');
  }
  function redrawEntry(eid) {
    const e = w.entries.find((x) => x.id === eid);
    const old = cards.get(eid);
    const fresh = drawEntry(e);
    cards.set(eid, fresh);
    old?.replaceWith(fresh);
  }
  function redrawAll() {
    cards.clear();
    list.replaceChildren(...w.entries.map((e) => { const c = drawEntry(e); cards.set(e.id, c); return c; }));
    if (!w.entries.length) list.append(h('div', { class: 'card empty' }, icon('schede', 'icon'), h('h2', null, 'Seduta vuota'), h('p', null, 'Aggiungi il primo esercizio per cominciare.')));
  }
  function setActive(sid, scroll = false) {
    const prev = active;
    active = sid;
    for (const e of w.entries) if (e.sets.some((s) => s.id === prev || s.id === sid)) redrawEntry(e.id);
    if (scroll && sid) requestAnimationFrame(() => root.querySelector('.panel')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }

  function row(e, s, i) {
    const eff = effortText(s);
    return h('button', { class: `setrow${s.done ? ' done' : ''}`, onClick: () => setActive(s.id, true), 'aria-label': `Serie ${i + 1}, ${s.done ? 'fatta' : 'da fare'}: ${setText(s, e.measure)}` },
      h('span', { class: 'n' }, s.done ? icon('spunta') : String(i + 1)),
      h('span', { class: 'v num' }, setText(s, e.measure), eff ? h('small', null, `  ${eff}`) : null, s.flag ? h('small', null, '  · disagio') : null),
      s.done ? null : h('small', { class: 'muted' }, 'da fare'));
  }

  function panel(e, s, i, last) {
    const unilateral = e.laterality === 'unilaterale';
    const kg = e.measure === 'kg_reps' || e.measure === 'kg_time';
    const reps = e.measure === 'kg_reps' || e.measure === 'reps';
    const time = e.measure === 'time' || e.measure === 'kg_time';
    const total = visibleSets(e).length;
    // `quiet`: i campi di testo salvano senza ridisegnare il pannello. Altrimenti, se scrivi un valore e
    // tocchi subito «Fatta», il campo perde il fuoco, il pannello viene ricostruito e il tocco va perso.
    const upd = (patch, { quiet = false } = {}) => {
      mutateEntry(e.id, (x) => updateSet(x, s.id, patch, nowIso()));
      if (!quiet) redrawEntry(e.id);
      drawBar();
    };
    const cur = () => w.entries.find((x) => x.id === e.id).sets.find((x) => x.id === s.id);
    const stepper = (label, unit, key, st, min, dec) => {
      const input = h('input', { type: 'text', inputmode: dec ? 'decimal' : 'numeric', value: cur()[key] ?? '', 'aria-label': `${label} (${unit})`, placeholder: '—',
        onChange: (ev) => {
          const v = parseFloat(String(ev.target.value).replace(',', '.'));
          upd({ [key]: Number.isFinite(v) && v >= min ? v : null }, { quiet: true });
        } });
      const bump = (d) => {
        const base = Number(cur()[key]) || 0;
        const v = Math.max(min, Math.round((base + d) * 100) / 100);
        upd({ [key]: v });
      };
      return h('div', { class: 'stepper' },
        h('button', { 'aria-label': `Diminuisci ${label}`, onClick: () => bump(-st) }, '−'),
        h('div', { class: 'val' }, h('small', null, unit), input),
        h('button', { 'aria-label': `Aumenta ${label}`, onClick: () => bump(st) }, '+'));
    };
    const prevSet = i > 0 ? visibleSets(e)[i - 1] : last?.sets?.[0];
    const el = h('div', { class: 'panel' });
    el.append(h('div', { class: 'head' }, h('span', null, `Serie ${i + 1} di ${total}`),
      h('span', { class: 'row' },
        unilateral ? ['dx', 'sx'].map((sd) => h('button', { class: 'chip', style: 'padding:0 14px', 'aria-pressed': String(s.side === sd), onClick: () => upd({ side: s.side === sd ? null : sd }) }, sd === 'dx' ? 'Dx' : 'Sx')) : null,
        h('button', { class: 'iconbtn', 'aria-label': 'Togli questa serie', onClick: async () => {
          if (s.done && !(await askConfirm({ title: 'Togliere la serie?', text: 'La serie svolta verrà tolta dai conteggi, ma resta nello storico delle correzioni.', ok: 'Togli', danger: true }))) return;
          mutateEntry(e.id, (x) => removeSet(x, s.id, nowIso()));
          active = active === s.id ? firstUndone() : active;
          redrawEntry(e.id); drawBar();
        } }, icon('cestino')))));
    if (kg) el.append(stepper('carico', 'kg', 'load', step, 0, true));
    if (reps) el.append(stepper('ripetizioni', 'ripetizioni', 'reps', 1, 0, false));
    if (time) el.append(stepper('durata', 'secondi', 'durationSec', 5, 0, false));
    const key = rpeMode;
    const opts = rpeMode === 'rpe' ? [6, 7, 8, 9, 10] : [0, 1, 2, 3, 4];
    el.append(h('div', { class: 'rpe', role: 'group', 'aria-label': rpeMode === 'rpe' ? 'Sforzo percepito (RPE)' : 'Ripetizioni in riserva (RIR)' },
      h('span', { class: 'lbl' }, rpeMode.toUpperCase()),
      opts.map((v) => h('button', { 'aria-pressed': String(s[key] === v && s[key] != null), onClick: () => upd({ [key]: s[key] === v ? null : v }) }, String(v)))));
    const note = h('input', { type: 'text', placeholder: 'Nota (facoltativa)', value: s.note || '', 'aria-label': 'Nota sulla serie', onChange: (ev) => upd({ note: ev.target.value.trim() }, { quiet: true }) });
    el.append(h('div', { class: 'row', style: 'margin-bottom:12px' }, h('div', { class: 'grow' }, note),
      h('button', { class: 'chip', 'aria-pressed': String(!!s.flag), onClick: () => upd({ flag: !s.flag }) }, 'Disagio')));
    const actions = h('div', { class: 'row' });
    if (prevSet && !s.done) {
      actions.append(h('button', { class: 'btn ghost', onClick: () => {
        const patch = { load: prevSet.load ?? null, reps: prevSet.reps ?? null, durationSec: prevSet.durationSec ?? null };
        upd(patch);
        toast(i > 0 ? 'Valori della serie precedente' : 'Valori dell\'ultima volta');
      } }, icon('copia'), 'Copia precedente'));
    }
    if (s.done) {
      actions.append(h('button', { class: 'btn ghost grow', onClick: () => upd({ done: false }) }, 'Segna non fatta'), h('button', { class: 'btn primary grow', onClick: () => setActive(firstUndone(), true) }, 'Ok'));
    } else {
      actions.append(h('button', { class: 'btn primary big grow', onClick: () => finishSet(e, s) }, icon('spunta'), 'Fatta'));
    }
    el.append(actions);
    return el;
  }

  function finishSet(e, s) {
    const sdNext = e.laterality === 'unilaterale' && s.side ? (s.side === 'dx' ? 'sx' : 'dx') : null;
    mutateEntry(e.id, (x) => updateSet(x, s.id, { done: true }, nowIso()));
    // la serie successiva ricorda l'altro lato, così sui lavori unilaterali basta un tocco
    if (sdNext) {
      const en = w.entries.find((x) => x.id === e.id);
      const nxt = visibleSets(en).find((x) => !x.done);
      if (nxt && !nxt.side) mutateEntry(e.id, (x) => updateSet(x, nxt.id, { side: sdNext }, nowIso()));
    }
    navigator.vibrate?.(12);
    active = firstUndone();
    redrawEntry(e.id);
    const nxtEntry = w.entries.find((x) => x.sets.some((z) => z.id === active));
    if (nxtEntry && nxtEntry.id !== e.id) redrawEntry(nxtEntry.id);
    drawBar();
    if (active) requestAnimationFrame(() => root.querySelector('.panel')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    else toast('Tutte le serie fatte');
  }

  function addNewSet(e) {
    const vis = visibleSets(e);
    const ref = vis[vis.length - 1];
    const vals = ref ? { load: ref.load, reps: ref.reps, durationSec: ref.durationSec } : {};
    mutateEntry(e.id, (x) => addSet(x, vals, nowIso()));
    const en = w.entries.find((x) => x.id === e.id);
    active = visibleSets(en)[visibleSets(en).length - 1].id;
    redrawAll(); drawBar();
  }

  function entryMenu(e) {
    const ex = exMap.get(e.exerciseId);
    openSheet((close) => {
      const item = (ico, label, fn, danger) => h('button', { class: 'item', onClick: () => { close(); fn(); } }, icon(ico), h('span', { class: 'grow t', style: danger ? 'color:var(--danger)' : '' }, label));
      const hasDone = e.sets.some((s) => s.done && !s.deletedAt);
      return h('div', null, h('h2', null, e.exerciseName), h('div', { class: 'list' },
        ex ? item('video', 'Come si esegue (video e istruzioni)', () => showExercise(ex)) : null,
        item('scambia', 'Sostituisci esercizio', () => substitute(e)),
        e.skipped ? null : item('salta', 'Salta esercizio', () => { mutateEntry(e.id, (x) => ({ ...x, skipped: true, skipReason: 'saltato' })); active = firstUndone(); redrawAll(); drawBar(); }),
        !hasDone && !e.plan ? item('cestino', 'Rimuovi dalla seduta', () => { w = { ...w, entries: w.entries.filter((x) => x.id !== e.id) }; persist(); active = firstUndone(); redrawAll(); drawBar(); }, true) : null),
      h('button', { class: 'btn ghost block', style: 'margin-top:12px', onClick: () => close() }, 'Chiudi'));
    });
  }

  async function substitute(e) {
    const ex = exMap.get(e.exerciseId);
    const prefer = [...(ex?.equivalents || []), ...(e.plan?.alternatives || [])];
    const pick = await pickExercise(repo, { title: 'Sostituisci con…', prefer, exclude: [e.exerciseId] });
    if (!pick) return;
    exMap.set(pick.id, pick);
    const fresh0 = await entryFor(repo, pick, e.plan);
    const { keep, fresh } = replaceEntry(e, pick, nowIso());
    const i = entryIndex(e.id);
    const next = [...w.entries];
    next.splice(i, 1, keep, { ...fresh, sets: fresh0.sets });
    w = { ...w, entries: next };
    persist();
    active = firstUndone();
    redrawAll(); drawBar();
    toast(`Sostituito con ${pick.name}`);
  }

  async function addExercise() {
    const pick = await pickExercise(repo, { title: 'Aggiungi esercizio' });
    if (!pick) return;
    exMap.set(pick.id, pick);
    const entry = await entryFor(repo, pick, null);
    w = { ...w, entries: [...w.entries, entry] };
    persist();
    active = visibleSets(entry)[0]?.id || active;
    redrawAll(); drawBar();
    requestAnimationFrame(() => root.querySelector('.panel')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }

  // ---- chiusura della seduta e stato
  function finishSheet() {
    const suggested = w.status === 'in_corso' ? suggestStatus(w) : w.status;
    let status = suggested;
    let srpe = w.sessionRpe;
    openSheet((close) => {
      const opts = [['completata', 'Completata', 'Ho fatto tutto quello che era previsto.'], ['parziale', 'Parziale', 'Ho fatto solo una parte: restano registrate le serie svolte.'], ['saltata', 'Saltata', 'Non ho svolto la seduta.']];
      const wrap = h('div', { class: 'stack' });
      const noteIn = h('textarea', { placeholder: 'Come è andata, motivo se non l\'hai fatta, sensazioni…', 'aria-label': 'Note sulla seduta' }, w.note || '');
      const drawOpts = () => wrap.replaceChildren(...opts.map(([k, t, d]) => h('button', { class: `card`, style: `text-align:left;width:100%;cursor:pointer;margin:0;${status === k ? 'border:2px solid var(--accent)' : ''}`, 'aria-pressed': String(status === k), onClick: () => { status = k; drawOpts(); } }, h('div', { class: 'row' }, badge(k), status === k && k === suggested && w.status === 'in_corso' ? h('span', { class: 'muted small' }, 'suggerito') : null), h('div', { class: 'muted small', style: 'margin-top:4px' }, d))));
      drawOpts();
      const rpeRow = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': 'Sforzo della seduta' });
      const drawR = () => rpeRow.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => h('button', { 'aria-pressed': String(srpe === v), onClick: () => { srpe = srpe === v ? null : v; drawR(); } }, String(v))));
      drawR();
      return h('div', null, h('h2', null, w.status === 'in_corso' ? 'Termina seduta' : 'Stato della seduta'), wrap,
        h('div', { class: 'eyebrow' }, 'Quanto è stata dura? (facoltativo)'), rpeRow,
        h('div', { class: 'eyebrow' }, 'Note'), noteIn,
        h('div', { class: 'row', style: 'margin-top:16px' },
          h('button', { class: 'btn ghost grow', onClick: () => close() }, 'Annulla'),
          h('button', { class: 'btn primary grow', onClick: async () => {
            let nw = w.status === 'in_corso' ? finishWorkout(w, status, nowIso()) : { ...w, status, updatedAt: nowIso() };
            nw = { ...nw, sessionRpe: srpe, note: noteIn.value.trim() };
            w = nw;
            close();
            await persist();
            toast(status === 'saltata' ? 'Seduta segnata come saltata' : 'Seduta salvata');
            ctx.render();
          } }, 'Salva')));
    });
  }

  function drawFoot() {
    const sum = workoutSummary(w);
    replace(foot,
      h('button', { class: 'btn ghost block', style: 'margin-bottom:12px', onClick: addExercise }, icon('piu'), 'Aggiungi esercizio'),
      w.status === 'in_corso'
        ? h('button', { class: 'btn primary big block', onClick: finishSheet }, 'Termina seduta')
        : h('div', null,
          h('div', { class: 'stats' }, statTile(String(sum.sets), 'serie svolte'), statTile(sum.volume ? `${Math.round(sum.volume)}` : '—', 'volume (kg)'), statTile(w.durationMin ? `${w.durationMin}′` : '—', 'durata')),
          w.sessionRpe ? h('p', { class: 'muted', style: 'margin-top:10px' }, `Sforzo della seduta: ${w.sessionRpe}/10`) : null,
          w.note ? h('div', { class: 'card', style: 'margin-top:10px' }, h('div', { class: 'eyebrow', style: 'margin:0 0 4px' }, 'Note'), h('p', null, w.note)) : null,
          h('button', { class: 'btn block', style: 'margin-top:12px', onClick: finishSheet }, 'Cambia stato o note')),
      w.status !== 'annullata' ? h('button', { class: 'btn danger block', style: 'margin-top:12px', onClick: async () => {
        if (!(await askConfirm({ title: 'Annullare la seduta?', text: 'Non viene cancellata: resta nello storico con lo stato «annullata» e non conta come lavoro svolto.', ok: 'Annulla la seduta', cancel: 'Indietro', danger: true }))) return;
        w = { ...finishWorkout(w, 'annullata', nowIso()) };
        await persist(); toast('Seduta annullata'); ctx.render();
      } }, 'Annulla questa seduta') : null);
  }

  redrawAll();
  drawBar();
  drawFoot();
  return { node: root, destroy: () => clearInterval(tick) };
}
