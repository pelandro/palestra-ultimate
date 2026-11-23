// «Oggi»: il riepilogo. Settimana in corso (anelli solo con obiettivi reali), programma del giorno,
// suggerimenti motivati, prossimi giorni, ultime sedute.
import { h, icon, badge, empty, page, section, list, cell, navButton, notice, tile } from './kit.js';
import { formatDate, dateStr, daysBetween, addDays, weekStart, capitalize, GIORNI_NOMI, isoWeekday } from '../core/dates.js';
import { nextSessionIndex, describePlan } from '../core/programs.js';
import { nextPlanned, adherence } from '../core/pianificazione.js';
import { eventTitle, TIPI_EVENTO, isActive } from '../core/eventi.js';
import { buildSuggestions } from '../core/suggerimenti.js';
import { isProfileEmpty } from '../core/profile.js';
import { workoutSummary, isCounted, kgFmt } from '../core/calc.js';
import { workoutLoad } from '../core/carico.js';
import { eventLoadInRange } from '../core/eventi.js';
import { startFromProgram, startFree } from '../data/sessione.js';
import { rings } from './chart.js';
import { loadData, planFor, dayAgenda, scheduleSet, openOccurrence, skipOccurrence, moveOccurrence, runSuggestionAction } from './azioni.js';
import { conControlloSeduta } from './comuni.js';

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
    const s = workoutSummary(w);
    return cell({ icon: 'schede', tint: 't-gym', title: w.name, sub: [showDate ? formatDate(w.date) : null, isCounted(w) ? `${s.sets} serie` : w.status === 'spostata' ? `spostata al ${formatDate(w.movedTo)}` : null, w.source ? 'fuori programma' : null].filter(Boolean).join(' · ') || 'Palestra', href: `#/seduta/${w.id}`, right: badge(w.status) });
  }
  const o = item.occ;
  const sub = [showDate ? formatDate(o.date) : null, o.programName, o.movedFrom ? `spostata dal ${formatDate(o.movedFrom)}` : null, o.doneOn ? `svolta il ${formatDate(o.doneOn)}` : null, o.status === 'spostata' ? `al ${formatDate(o.movedTo)}` : null, o.reason || null].filter(Boolean).join(' · ');
  return cell({ icon: 'schede', tint: 't-gym', title: o.sessionName, sub, onClick: () => occMenu(ctx, o), right: badge(o.status) });
}

async function occMenu(ctx, o) {
  if (o.workoutId || ['saltata', 'spostata'].includes(o.status)) return openOccurrence(ctx, o);
  const { chooseAction } = await import('./kit.js');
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

  const root = page({ title: 'Oggi', eyebrow: capitalize(formatDate(today, { weekday: true })), actions: [navButton('piu', { href: `#/attivita/nuova?data=${today}`, label: 'Aggiungi un\'attività' })] });
  (await backupNotices(ctx, hasData)).forEach((n) => root.append(n));

  if (!hasData) {
    root.append(empty('anelli', 'Benvenuto', 'Comincia creando la tua scheda di palestra, oppure registra subito una seduta libera. Le attività di Ultimate e i tornei si aggiungono dal calendario.',
      h('a', { class: 'btn primary block', href: '#/schede/nuova' }, icon('piu'), 'Crea una scheda'),
      h('a', { class: 'btn gray block', href: '#/schede/importa' }, icon('carica'), 'Importa una scheda'),
      h('button', { class: 'btn plain block', onClick: async () => { const w = await startFree(repo); go(`#/seduta/${w.id}`); } }, 'Seduta libera')));
    return root;
  }

  if (running) {
    const sum = workoutSummary(running);
    root.append(h('a', { class: 'card tap', href: `#/seduta/${running.id}`, style: 'box-shadow:inset 0 0 0 2px var(--accent);margin-bottom:10px' },
      h('div', { class: 'card-h t-gym' }, icon('schede'), h('span', null, 'Seduta in corso'), h('span', { class: 'when' }, formatDate(running.date))),
      h('h3', null, running.name),
      h('p', { class: 'muted', style: 'margin-top:4px' }, `${sum.sets} serie svolte${sum.planned ? ` su ${sum.planned}` : ''}`),
      h('div', { class: 'btn primary block', style: 'margin-top:14px' }, icon('play'), 'Riprendi')));
  }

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
      !plannedWeek ? h('p', { class: 'foot', style: 'margin-top:12px' }, 'Scegli i giorni nella scheda per vedere quante sedute hai fatto rispetto a quelle previste.') : adh.planned ? h('p', { class: 'foot', style: 'margin-top:12px' }, `Costanza della settimana: ${adh.pct}% (${adh.completed + adh.partial} su ${adh.planned} fino a oggi).`) : null)));

  // ---- oggi
  const agenda = dayAgenda(data, plan, today);
  const todayBox = section('In programma oggi');
  if (agenda.length) todayBox.append(list(...agenda.map((it) => agendaCell(ctx, it))));
  else {
    const next = nextPlanned(plan.items, addDays(today, 1));
    todayBox.append(h('div', { class: 'card' }, h('p', null, 'Niente in programma oggi.'),
      next ? h('p', { class: 'foot', style: 'margin-top:4px' }, `Prossima seduta: ${next.sessionName}, ${GIORNI_NOMI[isoWeekday(next.date) - 1]} ${formatDate(next.date)}.`) : null));
  }
  // senza giorni previsti: la prossima seduta segue la rotazione della scheda attuale
  const current = programs.find((p) => p.isCurrent) || null;
  if (current && !running && !plan.items.some((o) => o.programId === current.id)) {
    const prog = await repo.getProgram(current.id);
    const v = prog.active;
    const idx = nextSessionIndex(v, data.workouts, prog.id);
    const nx = v.sessions[idx];
    if (nx) {
      todayBox.append(h('div', { class: 'card', style: 'margin-top:10px' },
        h('div', { class: 'card-h t-gym' }, icon('schede'), h('span', null, 'Prossima della scheda'), h('span', { class: 'when' }, prog.name)),
        h('h3', null, nx.name),
        h('div', { class: 'stack', style: 'margin-top:10px' }, nx.exercises.slice(0, 5).map((pe) => h('div', { class: 'row between' }, h('span', { class: 'grow' }, exMap.get(pe.exerciseId)?.name || pe.exerciseId), h('span', { class: 'muted small num' }, describePlan(pe, exMap.get(pe.exerciseId)?.measure))))),
        nx.exercises.length > 5 ? h('p', { class: 'foot', style: 'margin-top:6px' }, `e altri ${nx.exercises.length - 5}`) : null,
        h('button', { class: 'btn primary block', style: 'margin-top:14px', onClick: () => conControlloSeduta(ctx, async () => { const w = await startFromProgram(repo, prog.id, v.id, nx.id); go(`#/seduta/${w.id}`); }) }, icon('play'), 'Inizia')));
    }
  }
  root.append(todayBox);

  // ---- suggerimenti
  const hints = buildSuggestions({ today, plan: plan.items, events: data.events, workouts: data.workouts, exercises, profileEmpty: isProfileEmpty(profile), scheduleSet: scheduleSet(data), dismissed: data.settings.dismissedHints });
  if (hints.length) root.append(section('Suggerimenti', {}, h('div', { class: 'stack' }, hints.slice(0, 4).map((s) => hintCard(ctx, s))),
    h('p', { class: 'foot', style: 'margin:8px 4px 0' }, 'Sono proposte: l\'app non cambia mai la scheda da sola.')));

  // ---- azioni rapide
  root.append(section('Registra', {}, h('div', { class: 'grid2' },
    h('button', { class: 'card tap', onClick: () => conControlloSeduta(ctx, async () => { const w = await startFree(repo); go(`#/seduta/${w.id}`); }) }, tile('schede', 't-gym', true), h('div', { style: 'font-weight:600;margin-top:10px' }, 'Seduta libera'), h('div', { class: 'foot' }, 'Palestra senza scheda')),
    h('a', { class: 'card tap', href: `#/attivita/nuova?data=${today}&tipo=ultimate` }, tile('disco', 't-ultimate', true), h('div', { style: 'font-weight:600;margin-top:10px' }, 'Ultimate'), h('div', { class: 'foot' }, 'Allenamento o partita')),
    h('a', { class: 'card tap', href: `#/attivita/nuova?data=${today}&tipo=torneo` }, tile('trofeo', 't-torneo', true), h('div', { style: 'font-weight:600;margin-top:10px' }, 'Torneo'), h('div', { class: 'foot' }, 'Anche di più giorni')),
    h('a', { class: 'card tap', href: '#/progressi/test?nuovo=1' }, tile('cronometro', 't-test', true), h('div', { style: 'font-weight:600;margin-top:10px' }, 'Test atletici'), h('div', { class: 'foot' }, 'Salti, sprint, forza')))));

  // ---- prossimi giorni
  const prossimi = [];
  for (let i = 1; i <= 7; i++) {
    const d = addDays(today, i);
    for (const it of dayAgenda(data, plan, d)) if (!(it.kind === 'plan' && it.occ.status === 'spostata')) prossimi.push(it);
  }
  if (prossimi.length) root.append(section('Prossimi 7 giorni', { action: h('a', { href: '#/calendario' }, 'Calendario') }, list(...prossimi.slice(0, 6).map((it) => agendaCell(ctx, it, { showDate: true })))));

  // ---- ultime sedute
  const recent = data.workouts.filter((w) => isCounted(w)).slice(0, 3);
  if (recent.length) {
    root.append(section('Ultime sedute', { action: h('a', { href: '#/progressi/storico' }, 'Storico') }, list(...recent.map((w) => {
      const s = workoutSummary(w);
      return cell({ icon: 'schede', tint: 't-gym', title: w.name, sub: `${formatDate(w.date)} · ${s.sets} serie${s.volume ? ` · ${kgFmt(Math.round(s.volume))} kg` : ''}`, href: `#/seduta/${w.id}`, right: badge(w.status) });
    }))));
  }
  return root;
}
