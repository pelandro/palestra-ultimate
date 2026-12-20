// Dati e azioni condivise da Oggi, Calendario e suggerimenti: sedute previste e svolte, attività.
import { h, openSheet, sheetBar, chooseAction, toast } from './kit.js';
import { planInRange, hasSchedule } from '../core/pianificazione.js';
import { eventsOn } from '../core/eventi.js';
import { dateStr, addDays, formatDate } from '../core/dates.js';
import { startFromProgram, startFree } from '../data/sessione.js';
import { conControlloSeduta, undoToast } from './comuni.js';

const DONE = ['completata', 'parziale', 'in_corso', 'svolto'];

// Pallini del giorno: colore = tipo, forma = esito (pieno svolto, vuoto previsto, croce saltato, rombo parziale)
export function dotsFor(items) {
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
  return dots.length > 4 ? [...dots.slice(0, 2), h('small', { class: 'cal-extra', 'aria-hidden': 'true' }, '+' + (dots.length - 2))] : dots;
}

export async function loadData(repo) {
  const [workouts, events, programs, settings, recovery, garmin] = await Promise.all([repo.listWorkouts(), repo.listEvents(), repo.listProgramsFull(), repo.getSettings(), repo.listRecovery(), repo.listGarminGiorni()]);
  return { workouts, events, programs, settings, recovery, garmin };
}

export function planFor(data, from, to, today = dateStr()) {
  return planInRange(data.programs, data.workouts, from, to, today);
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
    if (v === 'oggi') return faiOggi(ctx, occ);
    if (v === 'sposta') return moveOccurrence(ctx, occ);
    return null;
  }
  return startAt(ctx, occ, occ.date);
}

// Una seduta prevista in un giorno futuro si fa oggi: se oggi è già prevista la stessa seduta, si fa quella (niente spostamenti inutili).
export async function faiOggi(ctx, occ) {
  const { repo, go } = ctx;
  const today = dateStr();
  const data = await loadData(repo);
  const oggi = planFor(data, today, today, today).items.find((o) => o.programId === occ.programId && o.sessionId === occ.sessionId && ['programmata', 'non_registrata'].includes(o.status));
  if (oggi) return startAt(ctx, oggi, today);
  return conControlloSeduta(ctx, async () => {
    await repo.moveOccurrence(occ, today);
    const w = await startFromProgram(repo, occ.programId, occ.versionId, occ.sessionId, { date: today, plannedDate: occ.planned || occ.date });
    go(`#/seduta/${w.id}`);
  });
}

// ---- Un solo menu per una seduta prevista, con le voci adatte al giorno (Oggi, Calendario e suggerimenti lo usano tutti):
// passata → «Registra la seduta svolta»; oggi → «Inizia»; futura → «Falla oggi». Sempre: sposta e segna come saltata.
export async function menuOccorrenza(ctx, o) {
  if (o.workoutId || ['saltata', 'spostata'].includes(o.status)) return openOccurrence(ctx, o);
  const today = dateStr();
  const futura = o.date > today;
  const v = await chooseAction(`${o.sessionName} · ${formatDate(o.date, { weekday: true })}`, [
    { label: futura ? 'Falla oggi (la sposto a oggi)' : o.date < today ? 'Registra la seduta svolta' : 'Inizia la seduta', value: 'open', icon: 'play' },
    { label: 'Sposta a un altro giorno', value: 'move', icon: 'sposta' },
    { label: 'Segna come saltata', value: 'skip', icon: 'salta' },
  ]);
  if (v === 'open') return futura ? faiOggi(ctx, o) : openOccurrence(ctx, o);
  if (v === 'move') return moveOccurrence(ctx, o);
  if (v === 'skip') return skipOccurrence(ctx, o);
  return null;
}

// ---- «+»: lo stesso menu in Oggi e in tutto il Calendario, con il giorno di cui si sta guardando (la data è già quella giusta nei moduli).
// La seduta libera si registra solo per oggi o per un giorno passato (una seduta futura non esiste ancora).
export async function menuAggiungi(ctx, date = dateStr()) {
  const today = dateStr();
  const v = await chooseAction(date === today ? 'Aggiungi' : `Aggiungi · ${formatDate(date, { weekday: true })}`, [
    date <= today ? { label: 'Seduta libera in palestra', value: 'seduta', icon: 'schede' } : null,
    { label: 'Allenamento di Ultimate', value: 'ultimate', icon: 'disco' },
    { label: 'Corsa', value: 'corsa', icon: 'corsa' },
    { label: 'Torneo o partita', value: 'torneo', icon: 'trofeo' },
    { label: 'Risultato di un test', value: 'test', icon: 'cronometro' },
    { label: 'Altra attività o riposo', value: 'altro', icon: 'calendario' },
  ].filter(Boolean));
  if (v === 'seduta') return conControlloSeduta(ctx, async () => { const w = await startFree(ctx.repo, date === today ? {} : { date }); ctx.go(`#/seduta/${w.id}`); });
  if (v === 'ultimate' || v === 'corsa' || v === 'torneo') return ctx.go(`#/attivita/nuova?data=${date}&tipo=${v}`);
  if (v === 'test') return ctx.go(`#/progressi/test?nuovo=1${date === today ? '' : `&data=${date}`}`);
  if (v === 'altro') return ctx.go(`#/attivita/nuova?data=${date}`);
  return null;
}

// Dal dettaglio di una scheda, l'utente può registrare una seduta diversa al
// posto di quella prevista. L'identità della seduta svolta rimane nello storico.
export async function avviaSedutaScheda(ctx, programId, versionId, sessionId) {
  const { repo, go } = ctx;
  const oggi = dateStr();
  const data = await loadData(repo);
  const candidates = planFor(data, oggi, oggi, oggi).items.filter((o) => o.programId === programId && o.status === 'programmata');
  const esatte = candidates.filter((o) => o.sessionId === sessionId);
  let scelta = esatte.length === 1 ? esatte[0] : null;
  if (!scelta && candidates.length) {
    const v = await chooseAction('Come vuoi registrare la seduta?', [
      ...candidates.map((o) => ({ label: 'Al posto di «' + o.sessionName + '»' + (o.movedFrom ? ' (spostata dal ' + formatDate(o.movedFrom) + ')' : ''), value: o.key, icon: 'scambia' })),
      { label: 'Come seduta extra', value: 'extra', icon: 'piu' },
    ]);
    if (!v) return;
    scelta = candidates.find((o) => o.key === v);
  }
  return conControlloSeduta(ctx, async () => {
    const w = await startFromProgram(repo, programId, versionId, sessionId, {
      date: oggi, plannedDate: scelta?.planned || scelta?.date, plannedSessionId: scelta?.sessionId || null, fuoriProgramma: !scelta,
    });
    go('#/seduta/' + w.id);
  });
}

export function startAt(ctx, occ, date, { alleggerita = false } = {}) {
  return conControlloSeduta(ctx, async () => {
    const w = await startFromProgram(ctx.repo, occ.programId, occ.versionId, occ.sessionId, { date, plannedDate: occ.planned || occ.date, alleggerita });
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
        h('p', { class: 'muted mb-3' }, `${occ.sessionName} · ${formatDate(occ.date, { weekday: true })}`),
        h('div', { class: 'flabel' }, 'Motivo (facoltativo)'), chips, note,
        h('p', { class: 'foot mt-3' }, 'Non verrà recuperata in automatico: l\'app propone semplicemente la prossima seduta. Se segnali dolore, l\'app non fa diagnosi: se persiste, rivolgiti a un professionista.'));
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
        // Conserva lo spostamento precedente: annullare questo riporta a quello.
        const rec = await ctx.repo.moveOccurrence(occ, input.value);
        close();
        undoToast(`Spostata a ${formatDate(input.value)}`, async () => { await ctx.repo.cancelWorkout(rec.id); ctx.render(); });
        resolve(rec);
        ctx.render();
      };
      return h('div', null, sheetBar('Sposta seduta', { onCancel: () => { close(); resolve(null); }, onDone: save, doneLabel: 'Sposta' }),
        h('p', { class: 'muted mb-3' }, `${occ.sessionName}, prevista ${formatDate(occ.date, { weekday: true })}`),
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
