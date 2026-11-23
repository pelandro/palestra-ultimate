// Dati e azioni condivise da Oggi, Calendario e suggerimenti: sedute previste e svolte, attività.
import { h, openSheet, sheetBar, chooseAction, toast } from './kit.js';
import { occurrences, resolvePlan, hasSchedule } from '../core/pianificazione.js';
import { eventsOn } from '../core/eventi.js';
import { dateStr, addDays, formatDate } from '../core/dates.js';
import { startFromProgram } from '../data/sessione.js';
import { conControlloSeduta, undoToast } from './comuni.js';

export async function loadData(repo) {
  const [workouts, events, programs, settings, recovery] = await Promise.all([repo.listWorkouts(), repo.listEvents(), repo.listProgramsFull(), repo.getSettings(), repo.listRecovery()]);
  return { workouts, events, programs, settings, recovery };
}

export function planFor(data, from, to, today = dateStr()) {
  return resolvePlan(occurrences(data.programs, from, to), data.workouts, today);
}

export function scheduleSet(data) {
  const cur = data.programs.find((p) => p.isCurrent && !p.archived);
  if (!cur) return true; // nessuna scheda: il suggerimento non serve
  const v = cur.versions.find((x) => x.id === cur.activeVersionId) || cur.versions[cur.versions.length - 1];
  return hasSchedule(v);
}

// Tutto ciò che riguarda un giorno: sedute previste (con esito), sedute libere o extra, attività.
export function dayAgenda(data, plan, date) {
  const items = [];
  const refs = new Set();
  for (const o of plan.items.filter((x) => x.date === date)) {
    items.push({ kind: 'plan', occ: o, sort: '1' });
    if (o.workoutId) refs.add(o.workoutId);
    if (o.recordId) refs.add(o.recordId);
  }
  for (const w of data.workouts) {
    if (w.date !== date || refs.has(w.id) || w.status === 'annullata') continue;
    // i record «spostata» sono rappresentati dalla seduta prevista (nel giorno d'origine e in quello nuovo)
    if (w.status === 'spostata') continue;
    items.push({ kind: 'workout', w, sort: '2' });
  }
  for (const e of eventsOn(data.events, date)) items.push({ kind: 'event', e, sort: `0${e.time || ''}` });
  return items.sort((a, b) => a.sort.localeCompare(b.sort));
}

// ---- Azioni su una seduta prevista
export async function openOccurrence(ctx, occ) {
  const { repo, go } = ctx;
  const today = dateStr();
  if (occ.workoutId) return go(`#/seduta/${occ.workoutId}`);
  if (occ.status === 'saltata') {
    const v = await chooseAction(`${occ.sessionName} · ${formatDate(occ.date)}`, [
      { label: 'Non era saltata: togli l\'esito', value: 'undo', icon: 'ripristina' },
      { label: 'Registra la seduta svolta', value: 'log', icon: 'matita' },
    ], occ.reason ? `Segnata come saltata. Motivo: ${occ.reason}` : 'Segnata come saltata.');
    if (v === 'undo') { await repo.cancelWorkout(occ.recordId); toast('Esito tolto'); ctx.render(); }
    if (v === 'log') { await repo.cancelWorkout(occ.recordId); return startAt(ctx, occ, occ.date); }
    return null;
  }
  if (occ.status === 'spostata') {
    const v = await chooseAction(`${occ.sessionName} · ${formatDate(occ.date)}`, [{ label: 'Annulla lo spostamento', value: 'undo', icon: 'ripristina' }], `Spostata al ${formatDate(occ.movedTo)}.`);
    if (v === 'undo') { await repo.cancelWorkout(occ.recordId); toast('Spostamento annullato'); ctx.render(); }
    return null;
  }
  if (occ.date > today) {
    const v = await chooseAction(`Seduta prevista ${formatDate(occ.date, { weekday: true })}`, [
      { label: 'Falla oggi (la sposto a oggi)', value: 'oggi', icon: 'play' },
      { label: 'Sposta a un altro giorno', value: 'sposta', icon: 'sposta' },
    ]);
    if (v === 'oggi') {
      // se oggi è già prevista la stessa seduta, si fa quella (niente spostamenti inutili)
      const data = await loadData(repo);
      const oggi = planFor(data, today, today, today).items.find((o) => o.programId === occ.programId && o.sessionId === occ.sessionId && ['programmata', 'non_registrata'].includes(o.status));
      if (oggi) return startAt(ctx, oggi, today);
      return conControlloSeduta(ctx, async () => {
        if (occ.moveRecordId) await repo.cancelWorkout(occ.moveRecordId);
        await repo.moveOccurrence(occ, today);
        const w = await startFromProgram(repo, occ.programId, occ.versionId, occ.sessionId, { date: today, plannedDate: occ.planned || occ.date });
        go(`#/seduta/${w.id}`);
      });
    }
    if (v === 'sposta') return moveOccurrence(ctx, occ);
    return null;
  }
  return startAt(ctx, occ, occ.date);
}

function startAt(ctx, occ, date) {
  return conControlloSeduta(ctx, async () => {
    const w = await startFromProgram(ctx.repo, occ.programId, occ.versionId, occ.sessionId, { date, plannedDate: occ.planned || occ.date });
    ctx.go(`#/seduta/${w.id}`);
  });
}

const MOTIVI = ['Impegni', 'Stanchezza', 'Dolore o disagio', 'Partita o torneo', 'Altro'];

export function skipOccurrence(ctx, occ) {
  return new Promise((resolve) => {
    let motivo = '';
    openSheet((close) => {
      const chips = h('div', { class: 'chips', style: 'flex-wrap:wrap;overflow:visible' });
      const note = h('input', { type: 'text', placeholder: 'Nota (facoltativa)', 'aria-label': 'Nota sul motivo' });
      const draw = () => chips.replaceChildren(...MOTIVI.map((m) => h('button', { class: 'chip', 'aria-pressed': String(motivo === m), onClick: () => { motivo = motivo === m ? '' : m; draw(); } }, m)));
      draw();
      const save = async () => {
        const reason = [motivo, note.value.trim()].filter(Boolean).join(' — ');
        const rec = await ctx.repo.skipOccurrence(occ, reason);
        close();
        undoToast('Seduta segnata come saltata', async () => { await ctx.repo.cancelWorkout(rec.id); ctx.render(); });
        resolve(rec);
        ctx.render();
      };
      return h('div', null, sheetBar('Segna come saltata', { onCancel: () => { close(); resolve(null); }, onDone: save, doneLabel: 'Salva' }),
        h('p', { class: 'muted', style: 'margin-bottom:12px' }, `${occ.sessionName} · ${formatDate(occ.date, { weekday: true })}`),
        h('div', { class: 'flabel' }, 'Motivo (facoltativo)'), chips, note,
        h('p', { class: 'foot', style: 'margin-top:12px' }, 'Non verrà recuperata in automatico: l\'app propone semplicemente la prossima seduta. Se segnali dolore, l\'app non fa diagnosi: se persiste, rivolgiti a un professionista.'));
    }, { onClose: () => resolve(null), label: 'Segna come saltata' });
  });
}

export function moveOccurrence(ctx, occ) {
  return new Promise((resolve) => {
    openSheet((close) => {
      const today = dateStr();
      const input = h('input', { type: 'date', value: addDays(occ.date < today ? today : occ.date, 1), min: today, 'aria-label': 'Nuova data' });
      const err = h('p', { class: 'foot', style: 'color:var(--danger);min-height:18px' });
      const save = async () => {
        if (!input.value || input.value === occ.date) { err.textContent = 'Scegli un giorno diverso.'; return; }
        // una seduta già spostata si sposta di nuovo partendo dal giorno originale
        if (occ.moveRecordId) await ctx.repo.cancelWorkout(occ.moveRecordId);
        const rec = await ctx.repo.moveOccurrence(occ, input.value);
        close();
        undoToast(`Spostata a ${formatDate(input.value)}`, async () => { await ctx.repo.cancelWorkout(rec.id); ctx.render(); });
        resolve(rec);
        ctx.render();
      };
      return h('div', null, sheetBar('Sposta seduta', { onCancel: () => { close(); resolve(null); }, onDone: save, doneLabel: 'Sposta' }),
        h('p', { class: 'muted', style: 'margin-bottom:12px' }, `${occ.sessionName}, prevista ${formatDate(occ.date, { weekday: true })}`),
        h('label', { class: 'field' }, h('span', null, 'Nuovo giorno'), input), err);
    }, { onClose: () => resolve(null), label: 'Sposta seduta' });
  });
}

export async function runSuggestionAction(ctx, a) {
  if (a.kind === 'nav') return ctx.go(a.href);
  if (a.kind === 'occ-open') return openOccurrence(ctx, a.occ);
  if (a.kind === 'occ-move') return moveOccurrence(ctx, a.occ);
  if (a.kind === 'occ-skip') return skipOccurrence(ctx, a.occ);
  return null;
}
