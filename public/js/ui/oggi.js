// «Oggi»: il riepilogo. Settimana in corso (anelli solo con obiettivi reali), programma del giorno,
// suggerimenti motivati, prossimi giorni, ultime sedute.
import { h, icon, badge, empty, page, section, list, cell, navButton, notice, groupH, chooseAction, cardHead } from './kit.js';
import { formatDate, dateStr, daysBetween, addDays, weekStart, capitalize, GIORNI_NOMI, isoWeekday } from '../core/dates.js';
import { nextSessionIndex, describePlan } from '../core/programs.js';
import { nextPlanned, adherence } from '../core/pianificazione.js';
import { eventTitle, TIPI_EVENTO, isActive } from '../core/eventi.js';
import { buildSuggestions } from '../core/suggerimenti.js';
import { recentRecords } from '../core/tendenze.js';
import { isProfileEmpty } from '../core/profile.js';
import { isCounted, kgFmt } from '../core/calc.js';
import { conteggioSeduta } from '../core/lati.js';
import { workoutLoad } from '../core/carico.js';
import { eventLoadInRange } from '../core/eventi.js';
import { startFromProgram, startFree } from '../data/sessione.js';
import { rings } from './chart.js';
import { loadData, planFor, dayAgenda, scheduleSet, openOccurrence, skipOccurrence, moveOccurrence, runSuggestionAction } from './azioni.js';
import { conControlloSeduta } from './comuni.js';
import { recoveryToday } from './recupero.js';
import { tipiAttivita, tipiUltimate, ultimateDaOrologio } from '../core/garmin.js';
import { p } from '../core/parametri.js';

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export async function backupNotices(ctx, hasData) {
  const { app, repo } = ctx;
  const out = [];
  if (app.warn) out.push(notice('danger', app.warn));
  if (hasData) {
    const s = await repo.getSettings();
    const days = s.lastBackupAt ? daysBetween(s.lastBackupAt.slice(0, 10), dateStr()) : null;
    if (days === null || days >= s.backupReminderDays) {
      out.push(h('a', { class: 'notice warn', href: '#/profilo/backup' }, icon('archivio'),
        h('div', { class: 'grow' }, days === null ? 'Non hai ancora fatto un backup: i dati sono solo su questo telefono. ' : `Ultimo backup ${days} giorni fa. `, h('b', { style: 'color:var(--accent-text)' }, 'Esporta ora'))));
    }
    if (!isInstalled() && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
      out.push(notice('info', 'Su iPhone aggiungi l\'app alla schermata Home (Condividi → Aggiungi a Home): così Safari non cancella i dati.'));
    }
  }
  return out;
}

// Riga di agenda (seduta prevista, seduta libera o attività) riutilizzata anche dal calendario.
export function agendaCell(ctx, item, { showDate = false } = {}) {
  if (item.kind === 'event') {
    const e = item.e;
    const t = TIPI_EVENTO[e.type];
    const multi = e.endDate && e.endDate !== e.date;
    const sub = [showDate ? formatDate(e.date) : null, multi ? `fino al ${formatDate(e.endDate)}` : null, e.time || null, e.location || null, e.gamesPlanned ? `${e.gamesPlanned} partite previste` : null].filter(Boolean).join(' · ');
    return cell({ icon: t.icona, tint: `t-${e.type}`, title: eventTitle(e), sub: sub || (e.title ? t.label : null), href: `#/attivita/${e.id}`, right: badge(e.status === 'programmato' && e.date < dateStr() ? 'non_registrata' : e.status, e.status === 'programmato' && e.date < dateStr() ? 'Da registrare' : null) });
  }
  if (item.kind === 'workout') {
    const w = item.w;
    const s = { sets: conteggioSeduta(w).fatte }; // serie come in seduta: Dx + Sx sono una serie
    return cell({ icon: 'schede', tint: 't-gym', title: w.name, sub: [showDate ? formatDate(w.date) : null, isCounted(w) ? `${s.sets} serie` : w.status === 'spostata' ? `spostata al ${formatDate(w.movedTo)}` : null, w.source ? 'fuori programma' : null].filter(Boolean).join(' · ') || 'Palestra', href: `#/seduta/${w.id}`, right: badge(w.status) });
  }
  const o = item.occ;
  const sub = [showDate ? formatDate(o.date) : null, o.programName, o.movedFrom ? `spostata dal ${formatDate(o.movedFrom)}` : null, o.doneOn ? `svolta il ${formatDate(o.doneOn)}` : null, o.status === 'spostata' ? `al ${formatDate(o.movedTo)}` : null, o.reason || null].filter(Boolean).join(' · ');
  return cell({ icon: 'schede', tint: 't-gym', title: o.sessionName, sub, onClick: () => occMenu(ctx, o), right: badge(o.status) });
}

async function occMenu(ctx, o) {
  if (o.workoutId || ['saltata', 'spostata'].includes(o.status)) return openOccurrence(ctx, o);
  const v = await chooseAction(`${o.sessionName} · ${formatDate(o.date, { weekday: true })}`, [
    { label: o.date > dateStr() ? 'Inizia (la sposto a oggi)' : o.date < dateStr() ? 'Registra la seduta svolta' : 'Inizia la seduta', value: 'open', icon: 'play' },
    { label: 'Sposta a un altro giorno', value: 'move', icon: 'sposta' },
    { label: 'Segna come saltata', value: 'skip', icon: 'salta' },
  ]);
  if (v === 'open') return openOccurrence(ctx, o);
  if (v === 'move') return moveOccurrence(ctx, o);
  if (v === 'skip') return skipOccurrence(ctx, o);
  return null;
}

function hintCard(ctx, s) {
  const why = h('p', { class: 'why', hidden: true }, s.why, h('br'), `Incertezza: ${s.uncertainty}.`);
  return h('div', { class: 'card hint', role: 'note' },
    h('div', { class: `card-h ${s.level === 'attenzione' ? 't-torneo' : 't-ultimate'}` }, icon(s.level === 'attenzione' ? 'attenzione' : 'lampadina'), h('span', null, s.level === 'attenzione' ? 'Da valutare' : 'Suggerimento')),
    h('button', { class: 'iconbtn sm x', 'aria-label': 'Chiudi il suggerimento', onClick: async () => { await ctx.repo.dismissHint(s.id); ctx.render(); } }, icon('chiudi')),
    h('h3', null, s.title), h('p', null, s.text), why,
    h('div', { class: 'acts' },
      h('button', { class: 'btn sm gray', 'aria-expanded': 'false', onClick: (ev) => { why.hidden = !why.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!why.hidden)); } }, 'Perché?'),
      s.actions.map((a) => h('button', { class: 'btn sm gray', onClick: () => runSuggestionAction(ctx, a) }, a.label))));
}

// Una sola porta per registrare altro (seduta libera, Ultimate, torneo, test, riposo): la stessa del «+» in alto.
const bottoneAggiungi = (ctx, today) => h('button', { class: 'btn sm gray mt-3', onClick: () => aggiungi(ctx, today) }, icon('piu'), 'Registra altro');

// Cosa fare oggi, in una riga e un gesto: la seduta prevista (con «Inizia»), ciò che è già stato fatto, oppure il giorno libero.
function heroOggi(ctx, { today, plan, data, exMap }) {
  const todays = plan.items.filter((o) => o.date === today && o.status !== 'spostata');
  const pending = todays.find((o) => ['programmata', 'non_registrata'].includes(o.status));
  const done = todays.filter((o) => ['completata', 'parziale'].includes(o.status));
  const exercisesOf = (o) => data.programs.find((p) => p.id === o.programId)?.versions.find((v) => v.id === o.versionId)?.sessions.find((x) => x.id === o.sessionId)?.exercises || [];
  const shown = [];
  if (pending) {
    shown.push(pending.key);
    const exs = exercisesOf(pending);
    return { shown, node: h('div', { class: 'card hero' },
      cardHead('schede', 'Seduta di oggi', { tint: 't-gym', when: pending.programName || '' }),
      h('h3', null, pending.sessionName),
      exs.length ? h('p', { class: 'muted mt-1' }, `${exs.length} ${exs.length === 1 ? 'esercizio' : 'esercizi'}: ${exs.slice(0, 3).map((pe) => exMap.get(pe.exerciseId)?.name || pe.exerciseId).join(', ')}${exs.length > 3 ? '…' : ''}`) : null,
      h('div', { class: 'row mt-4' },
        h('button', { class: 'btn primary grow', style: 'min-height:54px', onClick: () => openOccurrence(ctx, pending) }, icon('play'), 'Inizia la seduta'),
        h('button', { class: 'btn gray', style: 'min-height:54px', 'aria-label': 'Altre opzioni: sposta o segna come saltata', onClick: () => occMenu(ctx, pending) }, icon('menu')))) };
  }
  const next = nextPlanned(plan.items, addDays(today, 1));
  const nextTxt = next ? `Prossima seduta: ${next.sessionName}, ${GIORNI_NOMI[isoWeekday(next.date) - 1]} ${formatDate(next.date)}.` : null;
  if (done.length) {
    shown.push(...done.map((o) => o.key));
    const sets = done.reduce((t, o) => { const w = data.workouts.find((x) => x.id === o.workoutId); return t + (w ? conteggioSeduta(w).fatte : 0); }, 0);
    return { shown, node: h('div', { class: 'card hero done' },
      cardHead('spunta', 'Fatto per oggi', { tint: 't-gym' }),
      h('h3', null, done.map((o) => o.sessionName).join(' · ')),
      h('p', { class: 'muted mt-1' }, `${done.some((o) => o.status === 'parziale') ? 'Seduta parziale' : 'Seduta completata'}${sets ? ` · ${sets} serie` : ''}.`),
      nextTxt ? h('p', { class: 'foot mt-2' }, nextTxt) : null,
      bottoneAggiungi(ctx, today)) };
  }
  if (todays.some((o) => o.status === 'saltata')) {
    shown.push(...todays.map((o) => o.key));
    return { shown, node: h('div', { class: 'card hero' }, cardHead('salta', 'Seduta saltata', { tint: 't-gym' }), h('h3', null, todays[0].sessionName), nextTxt ? h('p', { class: 'foot mt-2' }, nextTxt) : null, bottoneAggiungi(ctx, today)) };
  }
  if (data.programs.some((p) => p.isCurrent && !p.archived)) {
    return { shown, node: h('div', { class: 'card hero' },
      cardHead('luna', 'Oggi nessuna seduta prevista', { tint: 't-gym' }),
      nextTxt ? h('p', null, nextTxt) : h('p', { class: 'muted' }, 'Puoi comunque registrare una seduta libera o un\'attività.'),
      bottoneAggiungi(ctx, today)) };
  }
  return { shown, node: null };
}

// Gare e prove dei prossimi 45 giorni: il prossimo impegno sportivo si vede subito, con i giorni che mancano.
function inArrivo(data, today) {
  return data.events.filter((e) => isActive(e) && e.status === 'programmato' && ['torneo', 'partita', 'test'].includes(e.type) && e.date > today && e.date <= addDays(today, 45))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
}

// «+» in alto: un menu con le cose che si registrano più spesso, invece di portare sempre al modulo generico.
async function aggiungi(ctx, today) {
  const v = await chooseAction('Aggiungi', [
    { label: 'Seduta libera in palestra', value: 'seduta', icon: 'schede' },
    { label: 'Allenamento di Ultimate', value: 'ultimate', icon: 'disco' },
    { label: 'Torneo o partita', value: 'torneo', icon: 'trofeo' },
    { label: 'Risultato di un test', value: 'test', icon: 'cronometro' },
    { label: 'Altra attività o riposo', value: 'altro', icon: 'calendario' },
  ]);
  if (v === 'seduta') return conControlloSeduta(ctx, async () => { const w = await startFree(ctx.repo); ctx.go(`#/seduta/${w.id}`); });
  if (v === 'ultimate' || v === 'torneo') return ctx.go(`#/attivita/nuova?data=${today}&tipo=${v}`);
  if (v === 'test') return ctx.go('#/progressi/test?nuovo=1');
  if (v === 'altro') return ctx.go(`#/attivita/nuova?data=${today}`);
  return null;
}

export async function view(ctx) {
  const { repo, go } = ctx;
  const today = dateStr();
  const data = await loadData(repo);
  const [programs, exercises, profile] = await Promise.all([repo.listPrograms(), repo.listExercises({ withArchived: true }), repo.getProfile()]);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const ws = weekStart(today);
  const we = addDays(ws, 6);
  const plan = planFor(data, addDays(today, -21), addDays(today, 14), today);
  const running = data.workouts.find((w) => w.status === 'in_corso') || null;
  const hasData = data.workouts.length + programs.length + data.events.length > 0;

  const root = page({ title: 'Oggi', eyebrow: capitalize(formatDate(today, { weekday: true })), actions: [navButton('piu', { onClick: () => aggiungi(ctx, today), label: 'Aggiungi: seduta o attività' })] });
  // Gli avvisi (backup, installazione) non devono spingere in basso la seduta prevista: vanno dopo la settimana.
  // Fa eccezione l'errore di archivio non disponibile, che resta in cima perché dice che i dati non si conservano.
  const avvisi = await backupNotices(ctx, hasData);
  const avvisiInCima = avvisi.filter((n) => n.classList.contains('danger'));
  const avvisiPoi = avvisi.filter((n) => !n.classList.contains('danger'));
  avvisiInCima.forEach((n) => root.append(n));

  if (!hasData) {
    root.append(empty('anelli', 'Benvenuto', 'Comincia creando la tua scheda di palestra, oppure registra subito una seduta libera. Le attività di Ultimate e i tornei si aggiungono dal calendario.',
      h('a', { class: 'btn primary block', href: '#/schede/nuova' }, icon('piu'), 'Crea una scheda'),
      h('a', { class: 'btn gray block', href: '#/schede/importa' }, icon('carica'), 'Importa una scheda'),
      h('button', { class: 'btn plain block', onClick: async () => { const w = await startFree(repo); go(`#/seduta/${w.id}`); } }, 'Seduta libera')));
    return root;
  }

  if (running) {
    const sum = conteggioSeduta(running);
    root.append(h('a', { class: 'card tap mb-3', href: `#/seduta/${running.id}`, style: 'box-shadow:inset 0 0 0 2px var(--accent)' },
      h('div', { class: 'card-h t-gym' }, icon('schede'), h('span', null, 'Seduta in corso'), h('span', { class: 'when' }, formatDate(running.date))),
      h('h3', null, running.name),
      h('p', { class: 'muted mt-1' }, `${sum.fatte} serie svolte${sum.previste ? ` su ${sum.previste}` : ''}`),
      h('div', { class: 'btn primary block mt-4' }, icon('play'), 'Riprendi')));
  }

  // ---- cosa fare oggi
  const heroInfo = running ? { shown: [], node: null } : heroOggi(ctx, { today, plan, data, exMap });
  if (heroInfo.node) root.append(heroInfo.node);

  // ---- oggi
  // la seduta in corso ha già la sua card in cima: non si ripete nell'agenda
  const giaInCima = (it) => (it.kind === 'plan' && (heroInfo.shown.includes(it.occ.key) || (running && it.occ.workoutId === running.id))) || (it.kind === 'workout' && running && it.w.id === running.id);
  const agenda = dayAgenda(data, plan, today).filter((it) => !giaInCima(it));
  const todayBox = section(heroInfo.node || running ? 'Anche oggi' : 'In programma oggi');
  if (agenda.length) todayBox.append(list(...agenda.map((it) => agendaCell(ctx, it))));
  else if (!heroInfo.node && !running) {
    const next = nextPlanned(plan.items, addDays(today, 1));
    todayBox.append(h('div', { class: 'card' }, h('p', null, 'Niente in programma oggi.'),
      next ? h('p', { class: 'foot mt-1' }, `Prossima seduta: ${next.sessionName}, ${GIORNI_NOMI[isoWeekday(next.date) - 1]} ${formatDate(next.date)}.`) : null,
      bottoneAggiungi(ctx, today)));
  }
  // senza giorni previsti: la prossima seduta segue la rotazione della scheda attuale
  const current = programs.find((p) => p.isCurrent) || null;
  if (current && !running && !plan.items.some((o) => o.programId === current.id)) {
    const prog = await repo.getProgram(current.id);
    const v = prog.active;
    const idx = nextSessionIndex(v, data.workouts, prog.id);
    const nx = v.sessions[idx];
    if (nx) {
      todayBox.append(h('div', { class: 'card mt-3' },
        cardHead('schede', 'Prossima della scheda', { tint: 't-gym', when: prog.name }),
        h('h3', null, nx.name),
        h('div', { class: 'stack mt-3' }, nx.exercises.slice(0, 5).map((pe) => h('div', { class: 'row between' }, h('span', { class: 'grow' }, exMap.get(pe.exerciseId)?.name || pe.exerciseId), h('span', { class: 'muted small num' }, describePlan(pe, exMap.get(pe.exerciseId)?.measure))))),
        nx.exercises.length > 5 ? h('p', { class: 'foot mt-2' }, `e altri ${nx.exercises.length - 5}`) : null,
        h('button', { class: 'btn primary block mt-4', onClick: () => conControlloSeduta(ctx, async () => { const w = await startFromProgram(repo, prog.id, v.id, nx.id); go(`#/seduta/${w.id}`); }) }, icon('play'), 'Inizia')));
    }
  }
  if (agenda.length || todayBox.children.length > 1) root.append(todayBox);

  // ---- settimana: anelli solo quando c'è un obiettivo reale (giorni scelti o attività inserite)
  const adh = adherence(plan.items, ws, we, today);
  const plannedWeek = plan.items.filter((o) => o.date >= ws && o.date <= we && o.status !== 'spostata').length;
  const doneWeek = plan.items.filter((o) => o.date >= ws && o.date <= we && ['completata', 'parziale'].includes(o.status)).length + plan.extra.filter((w) => isCounted(w) && w.date >= ws && w.date <= we).length;
  const freeWeek = data.workouts.filter((w) => w.date >= ws && w.date <= we && isCounted(w) && !w.source).length;
  const gymDone = doneWeek + freeWeek;
  const evWeek = data.events.filter((e) => isActive(e) && e.type !== 'riposo' && e.date >= ws && e.date <= we);
  const evLoadWeek = data.events.filter((e) => isActive(e) && e.type !== 'riposo').map((e) => eventLoadInRange(e, ws, we)); // anche i tornei che iniziano prima della settimana
  const evDone = evWeek.filter((e) => e.status === 'svolto').length;
  const loadWeek = data.workouts.filter((w) => w.date >= ws && w.date <= we).map(workoutLoad).filter(Boolean).reduce((a, b) => a + b, 0)
    + evLoadWeek.reduce((a, x) => a + x.load, 0);
  const ringsList = [];
  if (plannedWeek) ringsList.push({ value: gymDone, max: plannedWeek, color: 'var(--c-gym)' });
  if (evWeek.length) ringsList.push({ value: evDone, max: evWeek.length, color: 'var(--c-ultimate)' });
  const legend = h('div', { class: 'ring-legend' },
    h('div', null, h('div', { class: 'k t-gym' }, 'Palestra'), h('div', { class: 'v' }, String(gymDone), plannedWeek ? h('small', null, ` / ${plannedWeek} previste`) : h('small', null, gymDone === 1 ? ' seduta' : ' sedute'))),
    evWeek.length ? h('div', null, h('div', { class: 'k t-ultimate' }, 'Ultimate e gare'), h('div', { class: 'v' }, String(evDone), h('small', null, ` / ${evWeek.length}`))) : null,
    loadWeek ? h('div', null, h('div', { class: 'k muted' }, 'Carico registrato'), h('div', { class: 'v' }, kgFmt(loadWeek), h('small', null, ' RPE×min'))) : null);
  root.append(section('Questa settimana', { action: h('a', { href: `#/calendario/settimana/${ws}` }, 'Dettagli') },
    h('a', { class: 'card tap', href: `#/calendario/settimana/${ws}` },
      h('div', { class: 'ring-wrap' }, ringsList.length ? rings(ringsList, { label: `Palestra ${gymDone} su ${plannedWeek || gymDone}` }) : null, legend),
      !plannedWeek ? h('p', { class: 'foot mt-3' }, 'Scegli i giorni nella scheda per vedere quante sedute hai fatto rispetto a quelle previste.') : adh.planned ? h('p', { class: 'foot mt-3' }, `Costanza della settimana: ${adh.pct}% (${adh.completed + adh.partial} su ${adh.planned} fino a oggi).`) : null)));

  avvisiPoi.forEach((n) => root.append(n));

  // ---- diario del recupero (facoltativo)
  const rec = hasData ? recoveryToday(ctx, data) : null;
  if (rec) root.append(section(null, {}, rec.classList?.contains('cell') ? list(rec) : rec)); // dentro una sezione: stesso respiro delle altre

  // ---- suggerimenti: il primo si legge subito, l'altro sta dietro un tocco (la pagina non si allunga)
  // allenamenti di Ultimate registrati dall'orologio (Garmin, se collegato): minuti misurati, la fatica la scrive l'utente
  const garminGiorni = await repo.listGarminGiorni().catch(() => []);
  const ultimateOrologio = garminGiorni.length ? ultimateDaOrologio(garminGiorni, tipiUltimate(data.settings.garminTipiUltimate, tipiAttivita(garminGiorni)), addDays(today, -p('garmin.giorniAttivita')), today) : [];
  const hints = buildSuggestions({ today, plan: plan.items, events: data.events, workouts: data.workouts, exercises, profileEmpty: isProfileEmpty(profile), scheduleSet: scheduleSet(data), dismissed: data.settings.dismissedHints, giorniCampo: profile.giorniCampo || [], ultimateOrologio });
  if (hints.length) {
    const altri = hints.slice(1, 2);
    const altriBox = h('div', { class: 'stack mt-3', hidden: true }, altri.map((s) => hintCard(ctx, s)));
    root.append(section('Suggerimenti', {}, h('div', { class: 'stack' }, hintCard(ctx, hints[0])), altriBox,
      altri.length ? h('button', { class: 'btn sm plain mt-2 pl-1', 'aria-expanded': 'false', onClick: (ev) => { altriBox.hidden = !altriBox.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!altriBox.hidden)); ev.currentTarget.textContent = altriBox.hidden ? 'Mostra un altro suggerimento' : 'Nascondi'; } }, 'Mostra un altro suggerimento') : null));
  }

  // ---- attività recenti: l'ultima seduta sempre in vista; il resto (altre sedute, nuovi record) a richiesta
  const recent = data.workouts.filter((w) => isCounted(w)).slice(0, 3);
  const recs = recentRecords(data.workouts, addDays(today, -14), today);
  if (recent.length || recs.length) {
    const rigaSeduta = (w) => {
      const n = conteggioSeduta(w).fatte;
      return cell({ icon: 'schede', tint: 't-gym', title: w.name, sub: `${formatDate(w.date)} · ${n} serie`, href: `#/seduta/${w.id}`, right: badge(w.status) });
    };
    const resto = h('div', { hidden: true },
      recent.length > 1 ? h('div', { class: 'mt-3' }, list(...recent.slice(1).map(rigaSeduta))) : null,
      recs.length ? h('div', { class: 'mt-3' }, groupH('Nuovi record di carico (misurati, non stimati)'), list(...recs.slice(0, 3).map((r) => cell({ icon: 'medaglia', tint: 't-torneo', title: r.name, sub: `${formatDate(r.date)} · prima ${kgFmt(r.prev)} kg`, value: `${kgFmt(r.load)} kg`, href: `#/progressi/esercizio/${r.exerciseId}` })))) : null);
    const altri = Math.max(0, recent.length - 1) + Math.min(3, recs.length);
    const apri = altri ? h('button', { class: 'btn sm plain pl-1 mt-2', 'aria-expanded': 'false', onClick: (ev) => { resto.hidden = !resto.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!resto.hidden)); ev.currentTarget.textContent = resto.hidden ? `Mostra altro (${altri})` : 'Mostra meno'; } }, `Mostra altro (${altri})`) : null;
    root.append(section('Attività recenti', { action: h('a', { href: '#/progressi/storico' }, 'Storico') }, recent.length ? list(rigaSeduta(recent[0])) : null, resto, apri));
  }

  // ---- appuntamenti futuri: gare e prove dei prossimi 45 giorni, poi tutto ciò che c'è nei prossimi 7 giorni (senza ripetere)
  const arrivo = inArrivo(data, today);
  const arrivoIds = new Set(arrivo.map((e) => e.id));
  const futuri = arrivo.map((e) => { const n = daysBetween(today, e.date); return cell({ icon: TIPI_EVENTO[e.type].icona, tint: `t-${e.type}`, title: eventTitle(e), sub: `${formatDate(e.date, { weekday: true })}${e.endDate && e.endDate !== e.date ? ` – ${formatDate(e.endDate)}` : ''}`, value: n === 1 ? 'domani' : `tra ${n} giorni`, href: `#/attivita/${e.id}` }); });
  for (let i = 1; i <= 7; i++) {
    const d = addDays(today, i);
    for (const it of dayAgenda(data, plan, d)) if (!(it.kind === 'plan' && it.occ.status === 'spostata') && !(it.kind === 'event' && arrivoIds.has(it.e.id))) futuri.push(agendaCell(ctx, it, { showDate: true }));
  }
  if (futuri.length) {
    const mostrati = futuri.slice(0, 4);
    const altri = futuri.slice(4, 8);
    const altriBox = h('div', { class: 'mt-3', hidden: true }, list(...altri));
    root.append(section('Prossimi appuntamenti', { action: h('a', { href: '#/calendario' }, 'Calendario') }, list(...mostrati), altriBox,
      altri.length ? h('button', { class: 'btn sm plain pl-1 mt-2', 'aria-expanded': 'false', onClick: (ev) => { altriBox.hidden = !altriBox.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!altriBox.hidden)); ev.currentTarget.textContent = altriBox.hidden ? `Mostra altri ${altri.length}` : 'Mostra meno'; } }, `Mostra altri ${altri.length}`) : null));
  }
  return root;
}
