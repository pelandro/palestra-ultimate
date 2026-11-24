// Schermata della seduta: inserimento rapido delle serie, salvataggio a ogni tocco, timer di recupero.
import { h, icon, openSheet, askConfirm, toast, badge, sheetBar, chooseAction, empty, notice, cell, list, groupH, cardHead } from './kit.js';
import { replace } from './dom.js';
import { addSet, updateSet, removeSet, replaceEntry, finishWorkout, suggestStatus, visibleSets, autoBodyweightPatch, elapsedMs, minutesOf, propagateLoad, newSet } from '../core/workout.js';
import { workoutSummary, lastPerformance, kgFmt, righePreviste, countedSets, isWrittenLoad } from '../core/calc.js';
import { workoutRecords } from '../core/tendenze.js';
import { describePlan } from '../core/programs.js';
import { formatDate, dateStr } from '../core/dates.js';
import { entryFor } from '../data/sessione.js';
import { indicazioneRuolo, indicazioneFase, FASI } from '../core/fase.js';
import { ruoloDi } from '../core/catalog.js';
import { sequenzaSerie, compagno, recuperoDelGiro, normalizzaRighe } from '../core/superset.js';
import { tocco, conferma, compare, vibra, riduci } from './movimento.js';
import { restMini } from './restmini.js';
import { schermoAcceso } from './schermo.js';
import { spiegaProposta } from './programmazione.js';
import { setText, effortText, pickExercise, showExercise, undoToast, avvisoFase } from './comuni.js';

const nowIso = () => new Date().toISOString();
const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
};

// Suono di fine recupero: l'audio va «sbloccato» da un tocco (iPhone), lo fa «Fatta».
let audio = null;
function unlockAudio() {
  try {
    audio = audio || new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { audio = null; }
}
function beep() {
  if (!audio) return;
  try {
    const t = audio.currentTime;
    for (const [i, f] of [[0, 880], [0.22, 1175]]) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i);
      g.gain.exponentialRampToValueAtTime(0.25, t + i + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i + 0.18);
      o.connect(g).connect(audio.destination);
      o.start(t + i);
      o.stop(t + i + 0.2);
    }
  } catch { /* il suono è facoltativo */ }
}

// Scritture della seduta in coda, condivise tra un'apertura e l'altra della schermata: uscendo e rientrando subito, la seduta
// si rilegge solo dopo che le scritture già partite sono finite (altrimenti si leggerebbe uno stato vecchio e la scrittura
// successiva cancellerebbe quella ancora in corso).
let codaSalvataggi = Promise.resolve();

export async function view(ctx, { id }) {
  const { repo, app } = ctx;
  await codaSalvataggi;
  let w = await repo.getWorkout(id);
  if (!w) {
    return h('div', { class: 'page' }, h('div', { class: 'nav solid' }, h('div', { class: 'left' }, h('a', { class: 'back', href: '#/oggi' }, icon('indietro'), h('span', null, 'Oggi'))), h('div'), h('div')),
      h('div', { class: 'mt-4' }, empty('info', 'Seduta non trovata', 'Questa seduta non esiste più.')));
  }
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const others = (await repo.listWorkouts()).filter((x) => x.id !== w.id);
  const settings = await repo.getSettings();
  app.settings = settings;
  const bodyKg = Number((await repo.getProfile()).pesoKg) || null; // peso corporeo del profilo
  const rpeMode = settings.effort === 'rir' ? 'rir' : 'rpe';
  const step = Number(settings.weightStep) || 2.5;
  const live = () => w.status === 'in_corso';
  let active = live() ? firstUndone() : null;
  let tick = null;
  let restTick = null;
  let aggiornaTempo = null; // ricalcola il tempo di seduta dagli orari
  let aggiornaRecupero = null; // ricalcola il recupero dagli orari
  let recBtn = null; // pulsante «Avvia il recupero» nella barra
  const extraAperti = new Set(); // serie per cui l'utente ha aperto «Nota, disagio, riscaldamento»

  const root = h('div', { class: 'page' });
  const bar = h('div', { class: 'sessionbar' });
  const summaryBox = h('div');
  const listBox = h('div');
  const foot = h('div');
  const pill = h('div');
  const faseBox = h('div');
  if (live() && ['avvicinamento', 'settimana-gara', 'torneo', 'dopo-torneo'].includes(w.fase)) faseBox.append(avvisoFase(FASI[w.fase], indicazioneFase(w.fase), { breve: true }));
  root.append(bar, faseBox, summaryBox, listBox, foot);
  // il timer sta fuori dalla pagina: durante l'entrata animata la pagina si sposta, e un elemento fisso al suo interno si sposterebbe con lei
  document.querySelectorAll('body > .restwrap').forEach((n) => n.remove());
  pill.className = 'restwrap';
  document.body.append(pill);

  // ---- salvataggio automatico (in coda: l'ordine delle scritture è quello dei tocchi)
  // persist() restituisce una promessa che dice se la scrittura è riuscita: nessun «Salvato» se non lo è.
  let state = { text: 'Salvato', cls: 'ok' };
  const savedEl = h('button', { class: 'saved ok', style: 'background:none;border:0;min-height:40px;padding:0', 'aria-live': 'polite' });
  const showSaved = () => { savedEl.replaceChildren(state.cls === 'ok' ? icon('spunta') : '', state.text); savedEl.className = `saved ${state.cls}`; savedEl.querySelector('svg')?.setAttribute('style', 'width:14px;height:14px'); };
  function persist() {
    const snapshot = w;
    state = { text: 'Salvataggio…', cls: '' };
    showSaved();
    const esito = codaSalvataggi.then(() => repo.saveWorkout(snapshot)).then(
      (rec) => { w = { ...w, updatedAt: rec.updatedAt }; state = { text: 'Salvato', cls: 'ok' }; showSaved(); return true; },
      () => { state = { text: 'Non salvato · riprova', cls: 'err' }; showSaved(); return false; },
    );
    codaSalvataggi = esito;
    return esito;
  }
  savedEl.addEventListener('click', () => { if (state.cls === 'err') persist(); });

  // La prossima serie da fare, nell'ordine di esecuzione: esercizio per esercizio, oppure a giri tra i due esercizi di un superset.
  function firstUndone() {
    for (const it of sequenzaSerie(w.entries)) {
      const s = w.entries.find((x) => x.id === it.entryId)?.sets.find((x) => x.id === it.setId);
      if (s && !s.done) return s.id;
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

  // «Ora: esercizio · serie»: dice sempre che cosa fare adesso, anche scorrendo la lista; toccandola si va alla serie attiva.
  // (Mai la parola «termina» nel nome del pulsante: «Termina» è il pulsante della seduta.)
  function oraRiga() {
    if (!w.entries.length) return null;
    const vaiAllaSerie = () => root.querySelector('.panel')?.scrollIntoView({ block: 'center', behavior: riduci() ? 'auto' : 'smooth' });
    if (!active) return h('div', { class: 'nowline fine' }, icon('spunta'), h('span', null, 'Tutte le serie fatte'));
    const e = w.entries.find((x) => x.sets.some((z) => z.id === active));
    if (!e) return null;
    const vis = visibleSets(e);
    const lav = vis.filter((z) => !z.warmup);
    const s = vis.find((z) => z.id === active);
    const testo = s?.warmup ? `Ora: ${e.exerciseName} · riscaldamento` : `Ora: ${e.exerciseName} · serie ${lav.findIndex((z) => z.id === active) + 1} di ${lav.length}`;
    return h('button', { class: 'nowline', onClick: vaiAllaSerie }, h('i', { class: 'dot', 'aria-hidden': 'true' }), h('span', null, testo));
  }

  // ---- barra superiore: titolo, tempo, avanzamento, salvataggio
  function drawBar() {
    const sum = workoutSummary(w);
    const planned = Math.max(sum.planned, sum.sets);
    const pct = planned ? Math.min(100, Math.round((sum.sets / planned) * 100)) : 0;
    const elapsed = h('span', { class: 'num' });
    // tempo di allenamento: i tratti già svolti più quello in corso (le pause tra chiusura e riapertura non contano)
    const upd = () => { elapsed.textContent = live() ? clock(elapsedMs(w, Date.now())) : w.durationMin ? `${w.durationMin} min` : '—'; };
    upd();
    aggiornaTempo = upd;
    clearInterval(tick);
    if (live()) tick = setInterval(upd, 1000);
    // il recupero si avvia con un tocco dalla barra, senza cercarlo nel menu dell'esercizio; con il recupero in corso c'è già il timer
    recBtn = live() ? h('button', { class: 'iconbtn sm ghost', 'aria-label': 'Avvia il recupero', hidden: !!w.rest, onClick: () => { unlockAudio(); tocco(); startRest(settings.restDefaultSec || 90); } }, icon('cronometro')) : null;
    replace(bar,
      h('div', { class: 'row' },
        h('a', { class: 'back', href: '#/oggi', 'aria-label': 'Torna a Oggi' }, icon('indietro'), h('span', null, 'Oggi')),
        h('div', { class: 'grow' }),
        recBtn,
        live() ? h('button', { class: 'btn sm primary pill', onClick: finishSheet }, 'Termina') : badge(w.status)),
      h('div', { class: 'mt-1' }, h('div', { class: 'fs-title2 fw-7', style: 'letter-spacing:-0.02em;line-height:1.2' }, w.name),
        h('div', { class: 'meta' }, icon('orologio'), elapsed, h('span', null, '·'), h('span', { class: 'num' }, planned ? `${sum.sets}/${planned} serie` : `${sum.sets} serie`), savedEl)),
      live() ? h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Serie svolte', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { style: `width:${pct}%` })) : null,
      live() ? oraRiga() : null);
    bar.querySelector('.meta svg')?.setAttribute('style', 'width:15px;height:15px');
    showSaved();
  }

  // ---- timer di recupero: si salva la fine prevista, il tempo si calcola dagli orari (regge il background)
  function drawRest() {
    clearInterval(restTick);
    aggiornaRecupero = null;
    const r = w.rest;
    if (recBtn) recBtn.hidden = !!r; // il timer c'è già: il pulsante serve solo quando non corre
    document.body.classList.toggle('has-rest', !!r && live());
    // la pillola piccola tiene il tempo anche se si esce dalla seduta
    restMini.imposta(r && live() ? { workoutId: w.id, endsAt: r.endsAt, nome: w.name } : null);
    if (!r || !live()) { replace(pill); return; }
    const time = h('div', { class: 'time num' });
    const lab = h('div', { class: 'lab' });
    // dopo il recupero: quale esercizio e quale serie (così non serve scorrere per saperlo)
    const prossima = w.entries.find((x) => x.sets.some((z) => z.id === active));
    const dopo = prossima ? h('div', { class: 'next' }, `Poi: ${prossima.exerciseName}`) : null;
    const barra = h('i');
    const box = h('div', { class: 'restpill', role: 'timer', 'aria-label': 'Timer di recupero' },
      h('div', { class: 'restbar', 'aria-hidden': 'true' }, barra),
      h('div', { class: 'grow' }, lab, time, dopo),
      h('button', { class: 'iconbtn', 'aria-label': 'Togli 15 secondi', onClick: () => shiftRest(-15) }, '−15'),
      h('button', { class: 'iconbtn', 'aria-label': 'Aggiungi 15 secondi', onClick: () => shiftRest(15) }, '+15'),
      h('button', { class: 'iconbtn', 'aria-label': 'Chiudi il timer', onClick: stopRest }, icon('chiudi')));
    let beeped = false;
    const upd = () => {
      const left = Date.parse(r.endsAt) - Date.now();
      const tot = (r.durationSec || 0) * 1000;
      barra.style.transform = `scaleX(${tot ? Math.max(0, Math.min(1, 1 - left / tot)) : 1})`;
      if (left > 0) { lab.textContent = 'Recupero'; time.textContent = clock(left); box.classList.remove('done'); return; }
      lab.textContent = 'Recupero finito';
      time.textContent = `+${clock(-left)}`;
      box.classList.add('done');
      if (!beeped && left > -2000) { beeped = true; if (settings.restSound) beep(); vibra([120, 80, 120]); }
      if (left < -120000) stopRest();
    };
    upd();
    aggiornaRecupero = upd;
    restTick = setInterval(upd, 500);
    replace(pill, box);
  }
  function startRest(sec) {
    w = { ...w, rest: { endsAt: new Date(Date.now() + sec * 1000).toISOString(), durationSec: sec } };
    persist();
    drawRest();
  }
  function shiftRest(d) {
    if (!w.rest) return;
    w = { ...w, rest: { ...w.rest, endsAt: new Date(Date.parse(w.rest.endsAt) + d * 1000).toISOString() } };
    persist();
    drawRest();
  }
  function stopRest() {
    if (!w.rest) return;
    w = { ...w, rest: null };
    persist();
    drawRest();
  }

  // ---- una card per esercizio
  const cards = new Map();
  function drawEntry(e) {
    const ex = exMap.get(e.exerciseId);
    const last = lastPerformance(others, e.exerciseId);
    const sets = visibleSets(e);
    const card = h('section', { class: `card entry${e.skipped ? ' skipped' : ''}`, 'data-entry': e.id });
    card.append(h('div', { class: 'entry-head' },
      h('div', { class: 'grow' },
        h('h2', null, h('button', { class: 'namebtn', 'aria-label': `Informazioni su ${e.exerciseName}`, onClick: () => ex && showExercise(ex) }, e.exerciseName)),
        compagno(w.entries, e.id) ? h('div', { class: 'foot' }, h('span', { class: 'tag' }, 'Superset'), ` ${compagno(w.entries, e.id).primo ? 'poi' : 'dopo'} ${compagno(w.entries, e.id).altro.exerciseName}, un solo recupero`) : null,
        e.replacedFrom ? h('div', { class: 'foot' }, `al posto di ${exMap.get(e.replacedFrom)?.name || 'un altro esercizio'}`) : null,
        e.plan ? h('div', { class: 'plan num' }, describePlan({ ...e.plan, abbinato: false }, e.measure), e.plan.intent ? h('span', { style: 'font-family:var(--font)' }, ` · ${e.plan.intent}`) : '') : null),
      h('button', { class: 'iconbtn sm', 'aria-label': `Azioni per ${e.exerciseName}`, onClick: () => entryMenu(e) }, icon('menu'))));
    if (e.skipped) {
      card.append(h('p', { class: 'muted mt-3' }, e.skipReason === 'sostituito' ? 'Sostituito.' : 'Esercizio saltato.'),
        e.skipReason === 'sostituito' ? null : h('button', { class: 'btn sm gray mt-2', onClick: () => { mutateEntry(e.id, (x) => ({ ...x, skipped: false, skipReason: '' })); active = active || firstUndone(); redrawAll(); drawBar(); } }, 'Riprendi'));
      return card;
    }
    if (e.plan?.loadCriterion || e.plan?.note) card.append(h('p', { class: 'foot mt-2' }, [e.plan.loadCriterion, e.plan.note].filter(Boolean).join(' — ')));
    if (last) card.append(h('div', { class: 'last' }, 'Ultima volta · ', h('b', { class: 'num' }, lastText(last, e.measure)), ` · ${formatDate(last.date)}`));
    const cmp = confrontoUltima(e, last);
    if (cmp) card.append(h('div', { class: 'foot mt-1' }, cmp));
    if (e.caricoProposto) card.append(propostaBox(e));
    const rf = hintFase(e, ex);
    if (rf) card.append(h('p', { class: 'foot mt-2' }, rf));
    const box = h('div', { class: 'sets' });
    let lavoro = 0; // la numerazione conta solo le serie di lavoro: il riscaldamento si vede come «R»
    sets.forEach((s) => { const idx = s.warmup ? lavoro : lavoro++; box.append(s.id === active ? panel(e, s, idx, last) : row(e, s, idx)); });
    card.append(box, h('button', { class: 'btn sm plain mt-2 pl-0', onClick: () => addNewSet(e) }, icon('piu'), 'Aggiungi serie'));
    return card;
  }
  // Rispetto all'ultima volta: solo con almeno una serie di lavoro già fatta oggi; a parole, non solo con un colore.
  function confrontoUltima(e, last) {
    const oggi = countedSets(e);
    if (!oggi.length || !last) return null;
    const kgOggi = Math.max(0, ...oggi.filter(isWrittenLoad).map((x) => x.load));
    if (kgOggi > 0 && last.topLoad > 0) {
      const d = Math.round((kgOggi - last.topLoad) * 100) / 100;
      return d > 0 ? `Oggi ${kgFmt(d)} kg in più dell'ultima volta.` : d < 0 ? `Oggi ${kgFmt(-d)} kg in meno dell'ultima volta.` : 'Oggi lo stesso carico dell\'ultima volta.';
    }
    const repsOggi = Math.max(0, ...oggi.map((x) => x.reps || 0));
    if (repsOggi > 0 && last.maxSetReps > 0) {
      const d = repsOggi - last.maxSetReps;
      return d > 0 ? `Oggi ${d} ${d === 1 ? 'ripetizione' : 'ripetizioni'} in più nella serie migliore.` : d < 0 ? `Oggi ${-d} ${-d === 1 ? 'ripetizione' : 'ripetizioni'} in meno nella serie migliore.` : 'Oggi le stesse ripetizioni dell\'ultima volta nella serie migliore.';
    }
    return null;
  }

  // Indicazione della fase del calendario per il ruolo dell'esercizio (solo se serve: mai numeri, sempre «valuta»).
  function hintFase(e, ex) {
    const ind = indicazioneRuolo(w.fase, e.plan?.ruolo || ruoloDi(ex));
    return ind ? `${FASI[w.fase]}: ${ind}` : null;
  }

  // Proposta di carico: si applica con un tocco, mai da sola; «Perché?» mostra su che cosa si basa.
  function propostaBox(e) {
    const c = e.caricoProposto;
    const lav = visibleSets(e).filter((x) => !x.warmup);
    const dec = c.decisione;
    let proposto = null;
    let etichetta = '';
    let testo = '';
    if (dec && ['aumenta', 'riduci'].includes(dec.azione) && dec.kg) { proposto = dec.kg; etichetta = dec.azione === 'aumenta' ? 'Prova' : 'Scendi a'; testo = dec.azione === 'aumenta' ? 'Le ultime sedute dicono che puoi salire.' : 'Le ultime sedute dicono che conviene scendere.'; }
    else if (dec?.azione === 'mantieni') testo = 'Le ultime sedute dicono di restare a questo carico.';
    else if (dec?.azione === 'chiedi') testo = 'Lo hai saltato spesso: vuoi cambiarlo?';
    else if (c.formula && !c.ultimo) { proposto = c.formula.kg; etichetta = 'Suggerito'; testo = 'Dal tuo massimale, per questa prescrizione.'; }
    if (!proposto && !testo) return h('div', { class: 'row mt-2' }, h('button', { class: 'btn sm plain pl-0', onClick: () => spiegaProposta(e) }, icon('info'), 'Massimali e carichi'));
    const applicata = proposto != null && lav.some((x) => x.load === proposto);
    const applica = () => {
      mutateEntry(e.id, (x) => ({
        ...x,
        sets: x.sets.map((s) => (!s.done && !s.deletedAt && !s.warmup && (!(s.load > 0) || s.autoLoad) ? { ...s, load: proposto, autoLoad: true, autoBodyweight: false, updatedAt: nowIso() } : s)),
        caricoProposto: { ...x.caricoProposto, applicato: proposto, applicatoAt: nowIso() },
      }));
      redrawEntry(e.id); drawBar();
      toast(`Carico ${kgFmt(proposto)} kg sulle serie ancora da fare`);
    };
    return h('div', { class: 'row mt-2 gap-2', style: 'flex-wrap:wrap' },
      proposto && !applicata ? h('button', { class: 'chip', 'aria-label': `${etichetta} ${kgFmt(proposto)} chilogrammi sulle serie da fare`, onClick: applica }, `${etichetta} ${kgFmt(proposto)} kg`) : null,
      proposto && applicata ? h('span', { class: 'tag' }, `${kgFmt(proposto)} kg applicato`) : null,
      h('span', { class: 'foot grow', style: 'min-width:140px' }, testo),
      h('button', { class: 'btn sm plain', onClick: () => spiegaProposta(e) }, 'Perché?'));
  }
  const lastText = (p, measure) => p.sets.slice(0, 4).map((s) => setText(s, measure)).join(' · ') + (p.sets.length > 4 ? ' …' : '');
  function redrawEntry(eid) {
    const e = w.entries.find((x) => x.id === eid);
    if (!e) return;
    const old = cards.get(eid);
    const fresh = drawEntry(e);
    cards.set(eid, fresh);
    old?.replaceWith(fresh);
  }
  function redrawAll() {
    cards.clear();
    listBox.replaceChildren(...w.entries.map((e) => { const c = drawEntry(e); cards.set(e.id, c); return c; }));
    if (!w.entries.length) listBox.append(empty('schede', 'Seduta vuota', 'Aggiungi il primo esercizio per cominciare.'));
  }
  function setActive(sid, scroll = false) {
    const prev = active;
    active = sid;
    for (const e of w.entries) if (e.sets.some((s) => s.id === prev || s.id === sid)) redrawEntry(e.id);
    drawBar();
    if (scroll && sid) requestAnimationFrame(() => root.querySelector('.panel')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }

  function row(e, s, i) {
    const eff = effortText(s);
    // subito dopo «Fatta» un secondo tocco (doppio tocco) può cadere su questa riga: non deve riaprire la serie appena fatta
    return h('button', { class: `setrow${s.done ? ' done' : ''}${s.warmup ? ' warm' : ''}`, 'data-set': s.id, onClick: (ev) => { if (doppioTocco(ev)) return; setActive(s.id, true); }, 'aria-label': `${s.warmup ? 'Riscaldamento' : `Serie ${i + 1}`}, ${s.done ? 'svolta' : 'da fare'}: ${setText(s, e.measure)}` },
      h('span', { class: 'n' }, s.done ? icon('spunta') : s.warmup ? 'R' : String(i + 1)),
      h('span', { class: 'v' }, setText(s, e.measure), eff ? h('small', null, `  ${eff}`) : null, s.flag ? h('small', null, '  · disagio') : null),
      s.done ? null : h('small', { class: 'muted' }, 'da fare'));
  }

  function panel(e, s, i, last) {
    const unilateral = e.laterality === 'unilaterale';
    const kg = e.measure === 'kg_reps' || e.measure === 'kg_time';
    const reps = e.measure === 'kg_reps' || e.measure === 'reps';
    const time = e.measure === 'time' || e.measure === 'kg_time';
    const total = visibleSets(e).filter((x) => !x.warmup).length; // il riscaldamento non è una «serie» della scheda
    // `quiet`: i campi di testo salvano senza ridisegnare il pannello. Altrimenti, se scrivi un valore e
    // tocchi subito «Fatta», il campo perde il fuoco, il pannello viene ricostruito e il tocco va perso.
    const upd = (patch, { quiet = false } = {}) => {
      mutateEntry(e.id, (x) => updateSet(x, s.id, patch, nowIso()));
      if (!quiet) redrawEntry(e.id);
      drawBar();
    };
    const cur = () => w.entries.find((x) => x.id === e.id).sets.find((x) => x.id === s.id);
    const stepper = (label, unit, key, st, min, dec) => {
      const input = h('input', { type: 'text', inputmode: dec ? 'decimal' : 'numeric', value: cur()[key] ?? '', 'aria-label': `${label} (${unit})`, placeholder: key === 'load' && e.usesBodyweight && bodyKg ? String(bodyKg).replace('.', ',') : '—',
        onChange: (ev) => {
          const v = parseFloat(String(ev.target.value).replace(',', '.'));
          upd({ [key]: Number.isFinite(v) && v >= min ? v : null, ...(key === 'load' ? { autoBodyweight: false, autoLoad: false } : {}) }, { quiet: true });
        } });
      const bump = (d) => {
        const base = Number(cur()[key]) || 0;
        // dal peso corporeo automatico si parte per aggiungere o togliere zavorra
        upd({ [key]: Math.max(min, Math.round((base + d) * 100) / 100), ...(key === 'load' ? { autoBodyweight: false, autoLoad: false } : {}) });
      };
      return h('div', { class: 'stepper' },
        h('button', { 'aria-label': `Diminuisci ${label}`, onClick: () => bump(-st) }, '−'),
        h('div', { class: 'val' }, h('small', null, unit), input),
        h('button', { 'aria-label': `Aumenta ${label}`, onClick: () => bump(st) }, '+'));
    };
    // per le serie di lavoro la precedente è l'ultima serie di lavoro (mai il riscaldamento); per il riscaldamento, la serie prima
    const visibili = visibleSets(e);
    const prevSet = s.warmup ? visibili[visibili.findIndex((x) => x.id === s.id) - 1] : i > 0 ? visibili.filter((x) => !x.warmup)[i - 1] : last?.sets?.[0];
    const el = h('div', { class: 'panel' });
    el.append(h('div', { class: 'head' }, h('span', null, s.warmup ? 'Riscaldamento' : `Serie ${i + 1} di ${total}`),
      h('span', { class: 'row gap-2' },
        unilateral ? ['dx', 'sx'].map((sd) => h('button', { class: 'chip', 'aria-pressed': String(s.side === sd), onClick: () => upd({ side: s.side === sd ? null : sd }) }, sd === 'dx' ? 'Dx' : 'Sx')) : null,
        h('button', { class: 'iconbtn sm', 'aria-label': 'Togli questa serie', onClick: async () => {
          if (s.done && !(await askConfirm({ title: 'Togliere la serie?', text: 'Non conterà più nelle statistiche, ma resta nello storico delle correzioni.', ok: 'Togli la serie', danger: true }))) return;
          mutateEntry(e.id, (x) => removeSet(x, s.id, nowIso()));
          active = active === s.id ? firstUndone() : active;
          redrawEntry(e.id); drawBar();
          undoToast('Serie tolta', () => { mutateEntry(e.id, (x) => ({ ...x, sets: x.sets.map((z) => (z.id === s.id ? { ...z, deletedAt: null } : z)) })); redrawEntry(e.id); drawBar(); });
        } }, icon('cestino')))));
    if (kg) {
      el.append(stepper('carico', 'kg', 'load', step, 0, true));
      if (e.usesBodyweight) {
        const nota = !bodyKg ? 'Inserisci il peso corporeo nel Profilo (Dati atleta) per usarlo in automatico.'
          : s.autoBodyweight ? `Peso corporeo: ${kgFmt(s.load)} kg. Con una zavorra scrivi il carico totale.`
            : `Se lasci vuoto vale il tuo peso corporeo (${kgFmt(bodyKg)} kg).`;
        el.append(h('p', { class: 'foot', style: 'margin:calc(-1 * var(--sp-1)) var(--sp-1) var(--sp-3)' }, nota));
      }
    }
    if (reps) el.append(stepper('ripetizioni', 'ripetizioni', 'reps', 1, 0, false));
    if (time) el.append(stepper('durata', 'secondi', 'durationSec', 5, 0, false));
    const key = rpeMode;
    const opts = rpeMode === 'rpe' ? [6, 7, 8, 9, 10] : [0, 1, 2, 3, 4];
    el.append(h('div', { class: 'rpe', role: 'group', 'aria-label': rpeMode === 'rpe' ? 'Sforzo percepito (RPE)' : 'Ripetizioni in riserva (RIR)' },
      h('span', { class: 'lbl' }, rpeMode.toUpperCase()),
      opts.map((v) => h('button', { 'aria-pressed': String(s[key] === v && s[key] != null), onClick: () => upd({ [key]: s[key] === v ? null : v }) }, String(v)))));
    // Nota, disagio e riscaldamento servono di rado: stanno dietro un tocco, così il pannello resta leggibile durante la serie.
    // Si aprono da soli se la serie ne ha già uno.
    const extra = h('div', { class: 'extra' });
    const note = h('input', { type: 'text', placeholder: 'Nota (facoltativa)', value: s.note || '', 'aria-label': 'Nota sulla serie', onChange: (ev) => upd({ note: ev.target.value.trim() }, { quiet: true }) });
    extra.append(h('div', { class: 'row mb-3' }, h('div', { class: 'grow' }, note),
      h('button', { class: 'chip', 'aria-pressed': String(!!s.flag), onClick: () => upd({ flag: !s.flag }) }, 'Disagio')));
    extra.append(h('div', { class: 'row mb-3 gap-3' },
      h('button', { class: 'chip', 'aria-pressed': String(!!s.warmup), onClick: () => upd({ warmup: !s.warmup }) }, 'Riscaldamento'),
      s.warmup ? h('span', { class: 'foot' }, 'Non conta come serie di lavoro né nei massimali.') : null));
    const aperto = !!(s.note || s.flag || s.warmup || extraAperti.has(s.id));
    extra.hidden = !aperto;
    const altro = h('button', { class: 'btn plain sm altro', 'aria-expanded': String(aperto), onClick: (ev) => {
      extra.hidden = !extra.hidden;
      if (extra.hidden) extraAperti.delete(s.id); else { extraAperti.add(s.id); compare(extra); }
      ev.currentTarget.setAttribute('aria-expanded', String(!extra.hidden));
    } }, icon('regola'), h('span', null, 'Nota, disagio, riscaldamento'));
    el.append(altro, extra);
    // superset: dopo questa serie si passa subito all'altro esercizio, senza recupero
    if (!s.done && !s.warmup && compagno(w.entries, e.id)) {
      const seq = sequenzaSerie(w.entries);
      const k = seq.findIndex((x) => x.setId === s.id);
      const dopo = k >= 0 && !seq[k].fineGiro ? w.entries.find((x) => x.id === seq[k + 1]?.entryId) : null;
      el.append(h('p', { class: 'foot', style: 'margin:0 var(--sp-1) var(--sp-3)' }, dopo ? `Poi: ${dopo.exerciseName}, senza recupero.` : 'Fine del giro: poi il recupero.'));
    }
    const actions = h('div', { class: 'row' });
    if (prevSet && !s.done) {
      actions.append(h('button', { class: 'btn gray', 'aria-label': 'Copia precedente', title: i > 0 ? 'Copia i valori della serie precedente' : 'Copia i valori dell\'ultima volta', onClick: () => {
        upd({ load: prevSet.load ?? null, reps: prevSet.reps ?? null, durationSec: prevSet.durationSec ?? null });
        toast(i > 0 ? 'Valori della serie precedente' : 'Valori dell\'ultima volta');
      } }, icon('copia'), 'Copia'));
    }
    if (s.done) actions.append(h('button', { class: 'btn gray grow', onClick: () => upd({ done: false }) }, 'Segna non fatta'), h('button', { class: 'btn primary grow', onClick: () => setActive(firstUndone(), true) }, 'Ok'));
    else actions.append(h('button', { class: 'btn primary grow fs-title3 fatta', style: 'min-height:56px', onClick: (ev) => finishSet(e, s, ev) }, icon('spunta'), 'Fatta'));
    el.append(actions);
    return el;
  }

  // Un doppio tocco su «Fatta» non deve segnare anche la serie dopo: il secondo tocco cadrebbe sul pannello nuovo
  // (o sulla riga della serie appena fatta, riaprendola). Si ignora solo un secondo tocco ravvicinato (400 ms) nello stesso
  // punto (40 px) e senza nient'altro in mezzo: se l'utente ha già usato il pannello nuovo (carico, + o −, RPE) o tocca un
  // altro esercizio (superset), il suo «Fatta» è voluto.
  let ultimaFatta = { t: -1e9, x: 0, y: 0 };
  const adesso = () => globalThis.performance?.now?.() ?? Date.now();
  const doppioTocco = (ev) => adesso() - ultimaFatta.t < 400 && Math.hypot((ev?.clientX ?? 0) - ultimaFatta.x, (ev?.clientY ?? 0) - ultimaFatta.y) < 40;
  root.addEventListener('click', (ev) => { if (!ev.target.closest?.('.fatta, .setrow')) ultimaFatta = { t: -1e9, x: 0, y: 0 }; }, true);
  root.addEventListener('input', () => { ultimaFatta = { t: -1e9, x: 0, y: 0 }; }, true);
  function finishSet(e, s, ev) {
    if (doppioTocco(ev)) return;
    ultimaFatta = { t: adesso(), x: ev?.clientX ?? 0, y: ev?.clientY ?? 0 };
    unlockAudio();
    tocco();
    const restPrima = w.rest;
    const numero = visibleSets(e).filter((x) => !x.warmup).findIndex((x) => x.id === s.id) + 1;
    const sdNext = e.laterality === 'unilaterale' && s.side ? (s.side === 'dx' ? 'sx' : 'dx') : null;
    // senza carico indicato, per gli esercizi a peso corporeo vale il peso corporeo del profilo
    mutateEntry(e.id, (x) => propagateLoad(updateSet(x, s.id, { done: true, ...autoBodyweightPatch(x, x.sets.find((z) => z.id === s.id), bodyKg) }, nowIso()), s.id));
    // la serie successiva propone l'altro lato: sui lavori unilaterali basta un tocco
    if (sdNext) {
      const en = w.entries.find((x) => x.id === e.id);
      const nxt = visibleSets(en).find((x) => !x.done);
      if (nxt && !nxt.side) mutateEntry(e.id, (x) => updateSet(x, nxt.id, { side: sdNext }, nowIso()));
    }
    active = firstUndone();
    redrawEntry(e.id);
    conferma(root.querySelector(`.setrow[data-set="${s.id}"] .n`));
    const nxtEntry = w.entries.find((x) => x.sets.some((z) => z.id === active));
    if (nxtEntry && nxtEntry.id !== e.id) redrawEntry(nxtEntry.id);
    drawBar();
    // il recupero parte solo a fine giro: in un superset, dopo la serie del secondo esercizio (e dura quanto il più lungo dei due)
    const fineGiro = sequenzaSerie(w.entries).find((x) => x.setId === s.id)?.fineGiro !== false;
    if (settings.restAuto && active && !s.warmup && fineGiro) startRest(recuperoDelGiro(w.entries, e.id, s.id, settings.restDefaultSec || 90));
    if (active) requestAnimationFrame(() => root.querySelector('.panel')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    else stopRest();
    // un tocco sbagliato su «Fatta» si annulla subito: la serie torna da fare e il recupero appena partito si ferma
    const restNuovo = w.rest && w.rest !== restPrima ? w.rest : null;
    const annulla = () => {
      if (!live()) return;
      ultimaFatta = { t: -1e9, x: 0, y: 0 }; // dopo «Annulla» il prossimo «Fatta» è voluto, anche se subito e nello stesso punto
      mutateEntry(e.id, (x) => updateSet(x, s.id, { done: false }, nowIso()));
      if (restNuovo && w.rest === restNuovo) stopRest();
      active = s.id;
      redrawAll(); drawBar();
      requestAnimationFrame(() => root.querySelector('.panel')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    };
    const testo = !active ? 'Tutte le serie fatte: puoi terminare la seduta' : s.warmup ? 'Riscaldamento fatto' : `Serie ${numero} fatta`;
    toast(testo, { action: { label: 'Annulla', fn: annulla }, soloQui: true });
  }

  function addNewSet(e) {
    const vis = visibleSets(e);
    const ref = vis[vis.length - 1];
    const lato = e.laterality === 'unilaterale' && ref?.side ? (ref.side === 'dx' ? 'sx' : 'dx') : null; // sui lavori unilaterali la serie nuova è sull'altro lato
    mutateEntry(e.id, (x) => addSet(x, ref ? { load: ref.load, reps: ref.reps, durationSec: ref.durationSec, side: lato } : {}, nowIso()));
    const en = w.entries.find((x) => x.id === e.id);
    active = visibleSets(en)[visibleSets(en).length - 1].id;
    redrawAll(); drawBar();
  }

  async function entryMenu(e) {
    const ex = exMap.get(e.exerciseId);
    const hasDone = e.sets.some((s) => s.done && !s.deletedAt);
    const v = await chooseAction(e.exerciseName, [
      ex ? { label: 'Come si esegue (video e istruzioni)', value: 'info', icon: 'video' } : null,
      { label: 'Sostituisci esercizio', value: 'swap', icon: 'scambia' },
      e.measure === 'kg_reps' && !e.skipped ? { label: 'Aggiungi riscaldamento', value: 'warm', icon: 'fiamma' } : null,
      { label: 'Avvia recupero', value: 'rest', icon: 'cronometro' },
      e.skipped ? null : { label: 'Salta esercizio', value: 'skip', icon: 'salta' },
      !hasDone && !e.plan ? { label: 'Rimuovi dalla seduta', value: 'remove', icon: 'cestino', danger: true } : null,
    ].filter(Boolean));
    if (v === 'info') showExercise(ex);
    if (v === 'swap') substitute(e);
    if (v === 'warm') {
      // una serie di riscaldamento in testa all'esercizio: non conta nel volume, nei record né nelle stime
      const nuova = newSet({ warmup: true }, nowIso());
      mutateEntry(e.id, (x) => ({ ...x, sets: [nuova, ...x.sets] }));
      active = nuova.id; redrawAll(); drawBar();
    }
    if (v === 'rest') { unlockAudio(); startRest(e.plan?.restSec || settings.restDefaultSec || 90); }
    if (v === 'skip') { mutateEntry(e.id, (x) => ({ ...x, skipped: true, skipReason: 'saltato' })); active = firstUndone(); redrawAll(); drawBar(); }
    if (v === 'remove') { w = { ...w, entries: w.entries.filter((x) => x.id !== e.id) }; persist(); active = firstUndone(); redrawAll(); drawBar(); }
  }

  async function substitute(e) {
    const done = visibleSets(e).filter((x) => x.done).length;
    const total = righePreviste(e.plan, e.laterality) || visibleSets(e).length;
    if (done && done >= total) {
      toast('Tutte le serie di questo esercizio sono già svolte: se vuoi continuare, aggiungi un altro esercizio.', { duration: 5200 });
      return;
    }
    const ex = exMap.get(e.exerciseId);
    const prefer = [...(ex?.equivalents || []), ...(e.plan?.alternatives || [])];
    const pick = await pickExercise(repo, { title: 'Sostituisci con…', prefer, exclude: [e.exerciseId] });
    if (!pick) return;
    exMap.set(pick.id, pick);
    const { keep, fresh, remaining, bloccata } = replaceEntry(e, pick, nowIso());
    if (bloccata) return;
    // le serie del nuovo esercizio sono solo quelle rimaste (con i valori iniziali dell'ultima volta)
    const fresh0 = await entryFor(repo, pick, fresh.plan, nowIso(), remaining);
    const i = entryIndex(e.id);
    const next = [...w.entries];
    // se l'originale resta in seduta (serie già svolte) il superset resta con lui; il nuovo esercizio va da solo
    const nuova = { ...fresh, sets: fresh0.sets };
    if (!keep.skipped && nuova.plan?.abbinato) nuova.plan = (({ abbinato, ...r }) => r)(nuova.plan);
    next.splice(i, 1, keep, nuova);
    // il nuovo esercizio (o quello che lo segue) potrebbe non essere più compatibile: in quel caso si fa un esercizio alla volta
    const norm = normalizzaRighe(next, exMap);
    w = { ...w, entries: norm.entries };
    const notaSuperset = norm.rimossi.length ? ' Il superset non è più possibile: un esercizio alla volta.' : '';
    persist();
    active = firstUndone();
    redrawAll(); drawBar();
    toast((done ? `Sostituito con ${pick.name}: ${remaining === 1 ? 'resta 1 serie' : `restano ${remaining} serie`}.` : `Sostituito con ${pick.name}.`) + notaSuperset, { duration: notaSuperset ? 5200 : undefined });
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

  // ---- chiusura e stato della seduta
  function finishSheet() {
    const suggested = live() ? suggestStatus(w) : ['completata', 'parziale', 'saltata'].includes(w.status) ? w.status : 'completata';
    let status = suggested;
    let srpe = w.sessionRpe;
    openSheet((close, cancel) => {
      const opts = [['completata', 'Ho fatto tutto quello che era previsto.'], ['parziale', 'Ho fatto una parte: restano registrate le serie svolte.'], ['saltata', 'Non ho svolto la seduta.']];
      const wrap = h('div', { class: 'list' });
      const noteIn = h('textarea', { placeholder: 'Come è andata, motivo se non l\'hai fatta, sensazioni…', 'aria-label': 'Note sulla seduta' }, w.note || '');
      // da chiudere: il tempo realmente trascorso con la seduta aperta; già chiusa: la durata registrata
      const auto = live() ? minutesOf(elapsedMs(w, Date.now())) : w.durationMin ?? '';
      const durIn = h('input', { type: 'text', inputmode: 'numeric', value: auto, 'aria-label': 'Durata in minuti' });
      const durNote = live() && auto >= 180 ? h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'Il cronometro è rimasto acceso a lungo: controlla che la durata sia quella dell\'allenamento e correggila se serve.') : null;
      const drawOpts = () => wrap.replaceChildren(...opts.map(([k, d]) => h('button', { class: 'cell', 'aria-pressed': String(status === k), onClick: () => { status = k; drawOpts(); } },
        h('div', { class: 'grow' }, badge(k), h('div', { class: 's' }, d), k === suggested && live() ? h('div', { class: 's', style: 'color:var(--accent-text)' }, 'Suggerito in base alle serie svolte') : null),
        status === k ? icon('spunta', 'chev') : null)));
      drawOpts();
      const rpeRow = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': 'Sforzo della seduta da 1 a 10' });
      const drawR = () => rpeRow.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => h('button', { 'aria-pressed': String(srpe === v), onClick: () => { srpe = srpe === v ? null : v; drawR(); } }, String(v))));
      drawR();
      const save = async () => {
        const dm = parseInt(String(durIn.value).replace(/[^\d]/g, ''), 10);
        const manual = Number.isFinite(dm) && dm > 0 && dm !== auto ? dm : null; // corretta a mano
        let nw = live() ? finishWorkout(w, status, nowIso(), { durationMin: manual }) : { ...w, status, updatedAt: nowIso(), ...(manual ? { durationMin: manual, activeMs: manual * 60000 } : {}) };
        nw = { ...nw, sessionRpe: srpe, note: noteIn.value.trim(), rest: null };
        w = nw;
        close();
        const ok = await persist();
        document.body.classList.remove('has-rest');
        // se la scrittura non è riuscita non si dice «salvata»: la schermata si ricarica dall'archivio e mostra lo stato vero
        toast(!ok ? 'Non sono riuscito a salvare: riprova' : status === 'saltata' ? 'Seduta segnata come saltata' : 'Seduta salvata');
        ctx.render();
      };
      return h('div', null, sheetBar(live() ? 'Termina seduta' : 'Esito della seduta', { onCancel: cancel, onDone: save, doneLabel: 'Salva' }),
        wrap,
        h('div', { class: 'group-h' }, 'Quanto è stata dura? (RPE della seduta, facoltativo)'), rpeRow,
        h('div', { class: 'group-h' }, 'Durata (minuti)'), durIn, durNote,
        h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'Con sforzo e durata l\'app calcola il carico della seduta (RPE × minuti), solo se li inserisci.'),
        h('div', { class: 'group-h' }, 'Note'), noteIn);
    }, { label: 'Termina seduta', guard: true });
  }

  // A seduta chiusa: previsto e svolto esercizio per esercizio, con la forma dello stato (non solo il colore).
  function confronto() {
    if (!['completata', 'parziale'].includes(w.status)) return null;
    const righe = w.entries.filter((e) => e.plan || visibleSets(e).some((x) => x.done)).map((e) => {
      // nei lavori «per lato» si contano le righe (Dx e Sx a parte): una serie a metà non sparisce nell'arrotondamento
      const perLato = e.laterality === 'unilaterale' && e.plan?.perLato;
      const fatte = visibleSets(e).filter((x) => x.done && !x.warmup).length;
      const previste = e.plan?.sets ? e.plan.sets * (perLato ? 2 : 1) : null;
      const stato = e.skipped || !fatte ? 'saltata' : previste && fatte < previste ? 'parziale' : 'completata';
      const sub = e.skipped ? (e.skipReason === 'sostituito' ? 'sostituito' : 'saltato') : `${fatte}${previste ? ` di ${previste}` : ''} serie${perLato ? ', Dx e Sx contate a parte' : ''}`;
      return cell({ title: e.exerciseName, sub, right: badge(stato, stato === 'completata' ? 'Fatto' : stato === 'parziale' ? 'In parte' : 'Non fatto') });
    });
    return righe.length ? h('div', { class: 'mb-3' }, groupH('Previsto e svolto'), list(...righe)) : null;
  }

  function drawSummary() {
    if (live()) { replace(summaryBox); return; }
    const sum = workoutSummary(w);
    const recs = ['completata', 'parziale'].includes(w.status) ? workoutRecords(others.concat([w]), w) : [];
    replace(summaryBox,
      h('div', { class: 'grid2 mb-3' },
        h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Serie svolte'), h('div', { class: 'mid' }, String(sum.sets), sum.planned ? h('small', { class: 'muted fs-sub' }, ` / ${sum.planned}`) : null)),
        h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Volume'), h('div', { class: 'mid' }, sum.volume ? kgFmt(Math.round(sum.volume)) : '—', sum.volume ? h('small', { class: 'muted fs-sub' }, ' kg') : null)),
        h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Durata'), h('div', { class: 'mid' }, w.durationMin ? String(w.durationMin) : '—', w.durationMin ? h('small', { class: 'muted fs-sub' }, ' min') : null)),
        h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Sforzo della seduta'), h('div', { class: 'mid' }, w.sessionRpe ? `${w.sessionRpe}/10` : '—'))),
      recs.length ? h('div', { class: 'card mb-3' }, cardHead('medaglia', 'Nuovi record misurati', { tint: 't-torneo' }),
        recs.map((r) => h('div', { class: 'row between', style: 'padding:var(--sp-1) 0' }, h('span', null, r.name), h('b', { class: 'num' }, `${kgFmt(r.load)} kg`, h('span', { class: 'muted fw-5' }, ` (prima ${kgFmt(r.prev)})`))))) : null,
      confronto(),
      w.note ? h('div', { class: 'card mb-3' }, h('div', { class: 'foot mb-1' }, 'Note'), h('p', null, w.note)) : null,
      w.skipReason ? h('div', { class: 'card mb-3' }, h('div', { class: 'foot mb-1' }, 'Motivo'), h('p', null, w.skipReason)) : null,
      w.movedTo ? h('div', { class: 'card mb-3' }, h('p', null, `Seduta spostata al ${formatDate(w.movedTo, { weekday: true })}.`)) : null);
  }

  function drawFoot() {
    const items = [];
    items.push(h('button', { class: 'btn gray block', onClick: addExercise }, icon('piu'), 'Aggiungi esercizio'));
    if (live()) items.push(h('button', { class: 'btn primary block', style: 'min-height:56px', onClick: finishSheet }, 'Termina seduta'));
    else if (w.status === 'annullata') {
      items.push(h('button', { class: 'btn primary block', onClick: async () => { await repo.restoreWorkout(w.id); toast('Seduta ripristinata'); ctx.render(); } }, icon('ripristina'), 'Ripristina la seduta'));
    } else {
      items.push(h('div', { class: 'list' },
        ['completata', 'parziale', 'saltata'].includes(w.status) ? h('button', { class: 'cell accent', onClick: finishSheet }, h('span', { class: 't grow' }, 'Cambia esito, sforzo o note')) : null,
        h('button', { class: 'cell accent', onClick: changeDate }, h('span', { class: 't grow' }, 'Cambia data'), h('span', { class: 'v' }, formatDate(w.date))),
        ['completata', 'parziale', 'saltata'].includes(w.status) ? h('button', { class: 'cell accent', onClick: reopen }, h('span', { class: 't grow' }, 'Riapri per continuare')) : null));
    }
    if (w.status !== 'annullata') {
      items.push(h('button', { class: 'btn danger block', onClick: async () => {
        if (!(await askConfirm({ title: 'Annullare la seduta?', text: 'Non viene cancellata: resta nello storico come «annullata», non conta come lavoro svolto e puoi ripristinarla.', ok: 'Annulla la seduta', cancel: 'Indietro', danger: true }))) return;
        await persist();
        await repo.cancelWorkout(w.id);
        document.body.classList.remove('has-rest');
        undoToast('Seduta annullata', async () => { await repo.restoreWorkout(w.id); ctx.render(); });
        ctx.render();
      } }, 'Annulla questa seduta'));
    }
    replace(foot, h('div', { class: 'stack mt-2' }, items));
  }

  function changeDate() {
    openSheet((close) => {
      const input = h('input', { type: 'date', value: w.date, max: dateStr(), 'aria-label': 'Data della seduta' });
      const legata = w.source?.sessionId ? (w.plannedDate || w.date) : null;
      return h('div', null, sheetBar('Data della seduta', { onCancel: () => close(), onDone: async () => {
        if (!input.value) return;
        await persist();
        await repo.setWorkoutDate(w.id, input.value);
        close(); toast('Data aggiornata'); ctx.render();
      } }), input,
      legata ? h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, `Resta collegata alla seduta prevista del ${formatDate(legata)}: cambiare il giorno non la trasforma in un allenamento in più.`) : null);
    }, { label: 'Data della seduta' });
  }

  async function reopen() {
    try {
      await persist();
      await repo.reopenWorkout(w.id);
      toast('Seduta riaperta');
      ctx.render();
    } catch (e) {
      toast(e.message || 'Non posso riaprirla');
    }
  }

  // ---- app sospesa e ripresa (iPhone: schermo bloccato, cambio di app). I tempi si calcolano dagli orari salvati, mai dal numero di tick:
  // al ritorno si ricalcola subito, senza aspettare il prossimo giro del timer. Uscendo, un valore scritto e non confermato si salva.
  const inSospeso = () => {
    const a = document.activeElement;
    if (live() && a?.matches?.('.panel input, .panel textarea')) a.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const alRitorno = () => { if (document.visibilityState === 'hidden') return; aggiornaTempo?.(); aggiornaRecupero?.(); };
  const alCambio = () => { if (document.visibilityState === 'hidden') inSospeso(); else alRitorno(); };
  document.addEventListener('visibilitychange', alCambio);
  window.addEventListener('pageshow', alRitorno);
  window.addEventListener('pagehide', inSospeso);

  // ---- tastiera aperta su un campo della serie: una barra appoggiata sopra la tastiera con «Chiudi» e «Fatta», come le barre
  // sopra la tastiera delle app di iOS. Il tastierino numerico di iPhone non ha il tasto «Fine» e con la tastiera aperta
  // «Fatta» resterebbe sotto di lei: così, scritto il carico, si conclude la serie con un tocco, su qualunque schermo.
  // Si posiziona con --kb, la stessa misura della tastiera usata dai pannelli (vista.js).
  const campoSerie = () => { const a = document.activeElement; return a?.matches?.('.panel .stepper input') ? a : null; };
  const confermaCampo = (a) => { if (a) { a.dispatchEvent(new Event('change', { bubbles: true })); a.blur(); } };
  // il campo si ricorda al primo contatto del dito: toccando la barra il fuoco può lasciarlo prima del click
  // (niente preventDefault sul pointerdown: con il tocco annullerebbe anche il click, su iPhone come in WebKit)
  let campoAlTocco = null;
  const ricorda = () => { campoAlTocco = campoSerie() || campoAlTocco; };
  const campo = () => { const c = campoSerie() || campoAlTocco; campoAlTocco = null; return c; };
  const barraTastiera = h('div', { class: 'barra-tastiera', hidden: true, role: 'toolbar', 'aria-label': 'Serie in corso' },
    h('button', { class: 'btn gray', onPointerdown: ricorda, onClick: () => confermaCampo(campo()) }, 'Chiudi'),
    h('button', { class: 'btn primary grow', onPointerdown: ricorda, onClick: (ev) => {
      confermaCampo(campo());
      const e = w.entries.find((x) => x.sets.some((z) => z.id === active));
      const s = e?.sets.find((z) => z.id === active);
      if (e && s && live()) finishSet(e, s, ev);
    } }, icon('spunta'), 'Fatta'));
  document.querySelectorAll('body > .barra-tastiera').forEach((n) => n.remove());
  document.body.append(barraTastiera);
  const aggiornaBarraTastiera = () => { barraTastiera.hidden = !(live() && campoSerie() && document.documentElement.classList.contains('kb-aperta')); };
  const allaTastiera = () => { aggiornaBarraTastiera(); setTimeout(aggiornaBarraTastiera, 120); };
  root.addEventListener('focusin', allaTastiera);
  root.addEventListener('focusout', () => setTimeout(aggiornaBarraTastiera, 250)); // non sparire sotto il dito mentre si tocca la barra
  window.visualViewport?.addEventListener('resize', allaTastiera);
  // ---- schermo acceso mentre la seduta è aperta (se l'impostazione lo chiede e il telefono lo consente)
  schermoAcceso(live() && settings.schermoAcceso !== false);

  redrawAll();
  drawBar();
  drawSummary();
  drawFoot();
  drawRest();
  return { node: root, destroy: () => {
    clearInterval(tick); clearInterval(restTick); pill.remove(); document.body.classList.remove('has-rest');
    document.removeEventListener('visibilitychange', alCambio);
    window.removeEventListener('pageshow', alRitorno);
    window.removeEventListener('pagehide', inSospeso);
    window.visualViewport?.removeEventListener('resize', allaTastiera);
    barraTastiera.remove();
    schermoAcceso(false);
  } };
}
