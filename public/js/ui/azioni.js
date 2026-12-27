// Dati e azioni condivise da Oggi, Calendario e suggerimenti: sedute previste e svolte, attività.
import { apriSettimana } from './settimana.js';
import { apriPiano, dopoSalto } from './orizzonte.js';
import { giorniPerSpostare, MOTIVI_SALTO as MOTIVI, argomenti } from '../core/orizzonte.js';
import { p } from '../core/parametri.js';
import { apriSedutaPrevista } from './sedutaPrevista.js';
import { h, openSheet, sheetBar, chooseAction, toast, list, rigaNumero, scalaSforzo } from './kit.js';
import { planInRange, hasSchedule } from '../core/pianificazione.js';
import { eventsOn } from '../core/eventi.js';
import { campoPrevisti, ultimiMinutiCampo } from '../core/campo.js';
import { dateStr, addDays, formatDate } from '../core/dates.js';
import { startFromProgram, startFree } from '../data/sessione.js';
import { conControlloSeduta, undoToast } from './comuni.js';

const DONE = ['completata', 'parziale', 'in_corso', 'svolto'];

// Pallini del giorno: colore = tipo, forma = esito (pieno svolto, vuoto previsto, croce saltato, rombo parziale)
// Che cosa c'è in un giorno, come segni da disegnare: [{ type, shape }] (forma vuota = svolto).
export function segniDi(items) {
  const segni = [];
  for (const it of items) {
    let type = 'gym', st;
    if (it.kind === 'event') { if ((it.e.endDate || it.e.date) !== it.e.date) continue; type = it.e.type; st = it.e.status; }
    else if (it.kind === 'workout') st = it.w.status;
    else if (it.kind === 'campo') { type = 'ultimate'; st = 'programmata'; }
    else st = it.occ.status;
    if (st === 'spostata' || st === 'annullata' || st === 'annullato') continue;
    const shape = ['parziale', 'in_corso'].includes(st) ? 'partial' : ['saltata', 'saltato'].includes(st) ? 'skip' : DONE.includes(st) ? '' : 'planned';
    segni.push({ type, shape });
  }
  return segni;
}

export async function loadData(repo) {
  const [workouts, events, programs, settings, recovery, garmin, profile, tempi] = await Promise.all([repo.listWorkouts(), repo.listEvents(), repo.listProgramsFull(), repo.getSettings(), repo.listRecovery(), repo.listGarminGiorni(), repo.getProfile(), repo.tempi()]);
  return { workouts, events, programs, settings, recovery, garmin, profile, tempi };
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
  if (campoDelGiorno(data, date)) items.push({ kind: 'campo', date, sort: '0' });
  return items.sort((a, b) => a.sort.localeCompare(b.sort));
}

// L'allenamento di campo previsto (dai giorni del profilo) in un giorno, se l'impostazione è accesa e non c'è già nulla.
export function campoDelGiorno(data, date) {
  if (!data.settings?.campoInCalendario) return false;
  return campoPrevisti({ giorni: data.profile?.giorniCampo, dal: data.settings.campoDal, pause: [...(data.settings.campoPause || []), ...(data.settings.ferme || [])], events: data.events, from: date, to: date }).length > 0;
}

// Un solo menu per l'allenamento previsto: fatto, saltato, o una pausa (vacanza, infortunio, fuori stagione).
export async function menuCampo(ctx, date) {
  const oggi = dateStr();
  const v = await chooseAction(`Allenamento di Ultimate · ${formatDate(date, { weekday: true })}`, [
    date <= oggi ? { label: 'Fatto', value: 'fatto', icon: 'spunta' } : null,
    { label: 'Saltato o non c\'è', value: 'salta', icon: 'salta' },
    { label: 'Metti in pausa un periodo', value: 'pausa', icon: 'calendario' },
  ].filter(Boolean), 'Viene dai giorni di campo del profilo: finché non lo confermi non conta.');
  if (v === 'fatto') return campoFatto(ctx, date);
  if (v === 'salta') {
    const e = await ctx.repo.saveEvent({ type: 'ultimate', date, status: 'saltato' });
    undoToast('Segnato come saltato', async () => { await ctx.repo.deleteEvent(e.id); ctx.render(); });
    return ctx.render();
  }
  if (v === 'pausa') return campoPausa(ctx, date);
  return null;
}

// «Fatto»: minuti (proposti quelli dell'ultima volta, se ce ne sono) e fatica, entrambi facoltativi. Nessun valore inventato.
function campoFatto(ctx, date) {
  return new Promise((resolve) => {
    ctx.repo.listEvents().then((events) => {
      let rpe = null;
      openSheet((close) => {
        let minuti = ultimiMinutiCampo(events) ?? null;
        const salva = async () => {
          const m = Number(minuti);
          try {
            const e = await ctx.repo.saveEvent({ type: 'ultimate', date, status: 'svolto', actual: { durationMin: m > 0 ? m : null, rpe } });
            close(); undoToast('Allenamento registrato', async () => { await ctx.repo.deleteEvent(e.id); ctx.render(); }); resolve(e); ctx.render();
          } catch (err) { toast(err.message || 'Non riesco a salvare'); }
        };
        return h('div', null, sheetBar('Allenamento fatto', { onCancel: () => { close(); resolve(null); }, onDone: salva, doneLabel: 'Salva' }),
          h('p', { class: 'muted mb-3' }, formatDate(date, { weekday: true })),
          scalaSforzo({ onChange: (v) => { rpe = v; } }),
          list(rigaNumero('Durata (min)', { valore: minuti, passo: 5, min: 5, max: 600, nome: 'Minuti di allenamento', onChange: (v) => { minuti = v; } })));
      }, { onClose: () => resolve(null), label: 'Allenamento fatto' });
    });
  });
}

function campoPausa(ctx, date) {
  return new Promise((resolve) => {
    openSheet((close) => {
      const dal = h('input', { type: 'date', value: date, 'aria-label': 'Inizio della pausa' });
      const al = h('input', { type: 'date', value: '', 'aria-label': 'Fine della pausa' });
      const err = h('p', { class: 'foot', style: 'color:var(--danger);min-height:18px' });
      const salva = async () => {
        if (!dal.value) { err.textContent = 'Serve l\'inizio.'; return; }
        if (al.value && al.value < dal.value) { err.textContent = 'La fine non può precedere l\'inizio.'; return; }
        const s = await ctx.repo.getSettings();
        const prima = s.campoPause || [];
        ctx.app.settings = await ctx.repo.saveSettings({ campoPause: [...prima, { dal: dal.value, al: al.value || '' }] });
        close();
        undoToast('Pausa salvata', async () => { ctx.app.settings = await ctx.repo.saveSettings({ campoPause: prima }); ctx.render(); });
        resolve(true); ctx.render();
      };
      return h('div', null, sheetBar('Pausa dagli allenamenti', { onCancel: () => { close(); resolve(null); }, onDone: salva, doneLabel: 'Salva' }),
        h('p', { class: 'muted mb-3' }, 'In questo periodo il calendario non mostra allenamenti previsti. Senza fine, resta in pausa finché non la togli in Profilo → Impostazioni.'),
        h('label', { class: 'field' }, h('span', null, 'Dal'), dal), h('label', { class: 'field' }, h('span', null, 'Al (facoltativo)'), al), err);
    }, { onClose: () => resolve(null), label: 'Pausa dagli allenamenti' });
  });
}

// Accende gli allenamenti di campo nel calendario, da oggi (il passato non si riempie).
export async function attivaCampo(ctx) {
  ctx.app.settings = await ctx.repo.saveSettings({ campoInCalendario: true, campoDal: dateStr() });
  toast('Allenamenti di campo aggiunti al calendario');
  ctx.render();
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
    const w = await startFromProgram(repo, occ.programId, occ.versionId, occ.sessionId, { date: today, plannedDate: occ.planned || occ.date, settimana: occ.settimana });
    go(`#/seduta/${w.id}`);
  });
}

// ---- Un solo pannello per una seduta prevista (ui/sedutaPrevista.js): esercizi e azioni adatte al giorno. Con un esito già scritto restano le
// azioni sull'esito.
export async function menuOccorrenza(ctx, o) {
  if (o.workoutId || ['saltata', 'spostata'].includes(o.status)) return openOccurrence(ctx, o);
  return apriSedutaPrevista(ctx, o);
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
      date: oggi, plannedDate: scelta?.planned || scelta?.date, plannedSessionId: scelta?.sessionId || null, fuoriProgramma: !scelta, settimana: scelta?.sessionId === sessionId ? scelta.settimana : null,
    });
    go('#/seduta/' + w.id);
  });
}

export function startAt(ctx, occ, date, { alleggerita = false } = {}) {
  return conControlloSeduta(ctx, async () => {
    const w = await startFromProgram(ctx.repo, occ.programId, occ.versionId, occ.sessionId, { date, plannedDate: occ.planned || occ.date, alleggerita, settimana: occ.settimana });
    ctx.go(`#/seduta/${w.id}`);
  });
}

export function skipOccurrence(ctx, occ) {
  return new Promise((resolve) => {
    let motivo = '';
    openSheet((close) => {
      const chips = h('div', { class: 'chips wrap' });
      const note = h('input', { type: 'text', placeholder: 'Nota (facoltativa)', 'aria-label': 'Nota sul motivo' });
      const draw = () => chips.replaceChildren(...MOTIVI.map((m) => h('button', { class: 'chip', 'aria-pressed': String(motivo === m), onClick: () => { motivo = motivo === m ? '' : m; draw(); } }, m)));
      draw();
      const save = async () => {
        const reason = [motivo, note.value.trim()].filter(Boolean).join(' — ');
        const rec = await ctx.repo.skipOccurrence(occ, reason);
        close();
        resolve(rec);
        ctx.render();
        await dopoSalto(ctx, occ, rec, motivo);
      };
      return h('div', null, sheetBar('Segna come saltata', { onCancel: () => { close(); resolve(null); }, onDone: save, doneLabel: 'Salva' }),
        h('p', { class: 'muted mb-3' }, `${occ.sessionName} · ${formatDate(occ.date, { weekday: true })}`),
        h('div', { class: 'flabel' }, 'Motivo (facoltativo)'), chips, note,
        h('p', { class: 'foot mt-3' }, 'Non si recupera lavoro in più. Se nella settimana resta scoperto qualcosa di importante, l\'app può proporti uno scambio. Se segnali dolore, l\'app non fa diagnosi: se persiste, rivolgiti a un professionista.'));
    }, { onClose: () => resolve(null), label: 'Segna come saltata' });
  });
}

// I giorni migliori sono già scelti (core/orizzonte.js), con ciò che c'è intorno; qualunque altra data resta possibile.
export async function moveOccurrence(ctx, occ) {
  const today = dateStr();
  const [data, esercizi] = await Promise.all([loadData(ctx.repo), ctx.repo.listExercises({ withArchived: true })]);
  const giorni = giorniPerSpostare({ ...argomenti(data, new Map(esercizi.map((e) => [e.id, e])), today), occ });
  const proposti = giorni.slice(0, p('orizzonte.giorniProposti'));
  return new Promise((resolve) => {
    openSheet((close) => {
      let scelto = proposti[0]?.date || addDays(occ.date < today ? today : occ.date, 1);
      const chips = h('div', { class: 'chips wrap' });
      const nota = h('p', { class: 'foot mt-2', 'aria-live': 'polite' });
      const input = h('input', { type: 'date', min: today, 'aria-label': 'Nuova data', onChange: () => { scelto = input.value; draw(); } });
      const err = h('p', { class: 'foot', style: 'color:var(--danger);min-height:18px' });
      const draw = () => {
        chips.replaceChildren(...proposti.map((g) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(g.date === scelto), onClick: () => { scelto = g.date; draw(); } }, formatDate(g.date, { weekday: true }))));
        input.value = scelto;
        const g = giorni.find((x) => x.date === scelto);
        nota.textContent = !g ? '' : g.nota ? `${g.nota}.` : 'Niente intorno che dia fastidio.';
      };
      draw();
      const save = async () => {
        if (!scelto || scelto === occ.date) { err.textContent = 'Scegli un giorno diverso.'; return; }
        // Conserva lo spostamento precedente: annullare questo riporta a quello.
        const rec = await ctx.repo.moveOccurrence(occ, scelto);
        close();
        undoToast(`Spostata a ${formatDate(scelto)}`, async () => { await ctx.repo.cancelWorkout(rec.id); ctx.render(); });
        resolve(rec);
        ctx.render();
      };
      return h('div', null, sheetBar('Sposta seduta', { onCancel: () => { close(); resolve(null); }, onDone: save, doneLabel: 'Sposta' }),
        h('p', { class: 'muted mb-3' }, `${occ.sessionName}, prevista ${formatDate(occ.date, { weekday: true })}`),
        proposti.length ? [h('div', { class: 'flabel' }, 'Giorni consigliati'), chips, nota] : null,
        h('label', { class: 'field mt-3' }, h('span', null, 'Oppure un altro giorno'), input), err);
    }, { onClose: () => resolve(null), label: 'Sposta seduta' });
  });
}

export async function runSuggestionAction(ctx, a) {
  if (a.kind === 'nav') return ctx.go(a.href);
  if (a.kind === 'occ-open') return openOccurrence(ctx, a.occ);
  if (a.kind === 'occ-move') return moveOccurrence(ctx, a.occ);
  if (a.kind === 'occ-skip') return skipOccurrence(ctx, a.occ);
  if (a.kind === 'campo') return menuCampo(ctx, a.date);
  if (a.kind === 'piano') return apriPiano(ctx, a.piano);
  if (a.kind === 'settimana') return apriSettimana(ctx, { leggera: !!a.leggera });
  if (a.kind === 'attiva-campo') return attivaCampo(ctx);
  if (a.kind === 'esegui') return a.esegui();
  return null;
}
