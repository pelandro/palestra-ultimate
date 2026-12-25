// Chiusura della seduta: il foglio dell'esito e il riepilogo a seduta chiusa (prima stavano in seduta.js).
import { h, openSheet, askConfirm, toast, segmented, sheetBar, cardHead, misure, icon } from './kit.js';
import { finishWorkout, suggestStatus, visibleSets, elapsedMs, minutesOf } from '../core/workout.js';
import { workoutSummary, kgFmt, isCounted, countedSets, numeroIt } from '../core/calc.js';
import { workoutRecords } from '../core/tendenze.js';
import { confrontoEsercizio } from '../core/fineSeduta.js';
import { serieRaggruppate } from './comuni.js';
import { conteggioSerie, conteggioSeduta } from '../core/lati.js';
import { formatDate } from '../core/dates.js';
import { p as par } from '../core/parametri.js';

const nowIso = () => new Date().toISOString();

// `persist(nuova)` salva la seduta chiusa e dice se ci è riuscito; `onSalvata` ridisegna la schermata.
export function apriEsito({ w, live, persist, onSalvata }) {
  const suggested = live() ? suggestStatus(w) : ['completata', 'parziale', 'saltata'].includes(w.status) ? w.status : 'completata';
  let status = suggested;
  let srpe = w.sessionRpe;
  openSheet((close, cancel) => {
    const opts = [['completata', 'Ho fatto tutto quello che era previsto.'], ['parziale', 'Ho fatto una parte: restano registrate le serie svolte.'], ['saltata', 'Non ho svolto la seduta.']];
    const noteIn = h('textarea', { placeholder: 'Come è andata, motivo se non l\'hai fatta, sensazioni…', 'aria-label': 'Note sulla seduta' }, w.note || '');
    // da chiudere: il tempo realmente trascorso con la seduta aperta; già chiusa: la durata registrata
    const auto = live() ? minutesOf(elapsedMs(w, Date.now())) : w.durationMin ?? '';
    // seduta lasciata aperta: se dall'ultima serie è passato del tempo, si propone la durata fino a lì (correggibile)
    const fineSerie = Math.max(0, ...w.entries.flatMap((e) => e.sets).map((x) => Date.parse(x.doneAt || '') || 0));
    const fermata = live() && fineSerie > 0 && Date.now() - fineSerie > par('durata.pausaFinaleMin') * 60000;
    const proposta = fermata ? minutesOf(elapsedMs(w, fineSerie)) : auto;
    const durIn = h('input', { type: 'text', inputmode: 'numeric', value: proposta, 'aria-label': 'Durata in minuti' });
    const durNote = fermata ? h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, `Ultima serie alle ${new Date(fineSerie).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}: propongo ${proposta} minuti (il cronometro ne segna ${auto}).`)
      : live() && auto >= 180 ? h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'Il cronometro è rimasto acceso a lungo: controlla che la durata sia quella dell\'allenamento e correggila se serve.') : null;
    // l'esito è un controllo a tre voci con la spiegazione di quella scelta sotto; con «Saltata» sforzo e durata non servono
    const spiega = h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0', 'aria-live': 'polite' });
    const dettagli = h('div');
    const aggiorna = () => {
      const d = opts.find(([k]) => k === status)[1];
      spiega.textContent = d + (status === suggested && live() ? ' Suggerito in base alle serie svolte.' : '');
      // una seduta saltata non conta mai come lavoro svolto: con serie già fatte lo si dice subito, prima di salvare
      const fatte = conteggioSeduta(w).fatte;
      if (status === 'saltata' && fatte > 0) spiega.textContent += ` Hai già fatto ${fatte} serie: con «Saltata» non contano in volume, record e carico. Per tenerle scegli «Parziale».`;
      dettagli.hidden = status === 'saltata';
    };
    const seg = segmented([['completata', 'Completata'], ['parziale', 'Parziale'], ['saltata', 'Saltata']], status, (v) => { status = v; aggiorna(); }, 'Esito della seduta', { piccolo: true });
    aggiorna();
    const rpeRow = h('div', { class: 'rpe grid5', role: 'group', 'aria-label': 'Sforzo della seduta da 1 a 10' });
    const drawR = () => rpeRow.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => h('button', { 'aria-pressed': String(srpe === v), onClick: () => { srpe = srpe === v ? null : v; drawR(); } }, String(v))));
    drawR();
    const save = async () => {
      const fatte = conteggioSeduta(w).fatte;
      if (status === 'saltata' && fatte > 0 && !(await askConfirm({ title: 'Segnare la seduta come saltata?', text: `Hai ${fatte} ${fatte === 1 ? 'serie fatta' : 'serie fatte'}: una seduta saltata non conta come lavoro svolto, quindi non entrano in volume, record e carico. Per tenerle scegli «Parziale».`, ok: 'Segna come saltata', danger: true }))) return;
      const dm = parseInt(String(durIn.value).replace(/[^\d]/g, ''), 10);
      const manual = Number.isFinite(dm) && dm > 0 && dm !== auto ? dm : null; // corretta a mano
      const nw = live() ? finishWorkout(w, status, nowIso(), { durationMin: manual }) : { ...w, status, updatedAt: nowIso(), ...(manual ? { durationMin: manual, activeMs: manual * 60000 } : {}) };
      close();
      const ok = await persist({ ...nw, sessionRpe: status === 'saltata' ? null : srpe, note: noteIn.value.trim(), rest: null });
      // se la scrittura non è riuscita non si dice «salvata»: la schermata si ricarica dall'archivio e mostra lo stato vero
      toast(!ok ? 'Non sono riuscito a salvare: riprova' : status === 'saltata' ? 'Seduta segnata come saltata' : 'Seduta salvata');
      await onSalvata();
    };
    // (append di DOM scrive «null» per un valore assente: gli elementi facoltativi si filtrano)
    dettagli.append(...[
      h('div', { class: 'group-h' }, 'Quanto è stata dura? (RPE 1–10, facoltativo)'), rpeRow,
      h('div', { class: 'group-h' }, 'Durata (minuti)'), durIn, durNote,
      h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'Con sforzo e durata l\'app calcola il carico della seduta (RPE × minuti), solo se li inserisci.')].filter(Boolean));
    return h('div', null, sheetBar(live() ? 'Esito' : 'Esito della seduta', { onCancel: cancel, onDone: save, doneLabel: 'Salva' }),
      seg, spiega, dettagli,
      h('div', { class: 'group-h' }, 'Note'), noteIn);
  }, { label: 'Termina seduta', guard: true });
}

// A seduta chiusa: quante serie sono state fatte di un esercizio, solo se ne manca qualcuna (altrimenti basta il risultato).
function statoEsercizio(e) {
  // nei lavori unilaterali una serie comprende Dx e Sx (core/lati.js); le sedute con i lati scritti a mano contano le righe
  const c = conteggioSerie(e);
  const righeFatte = visibleSets(e).filter((x) => x.done && !x.warmup).length; // anche un solo lato di una serie conta come «in parte»
  const previste = c.previste || null;
  const stato = e.skipped || !righeFatte ? 'saltata' : previste && c.fatte < previste ? 'parziale' : 'completata';
  return { stato, testo: stato === 'saltata' ? (e.skipReason === 'sostituito' ? 'Sostituito' : e.skipReason === 'tempo' ? 'Lasciato per mancanza di tempo' : 'Non fatto') : stato === 'parziale' ? `${c.fatte} di ${previste} serie` : null };
}
// «RPE 8» o «RPE 7–8»: lo sforzo segnato nelle serie di lavoro.
function sforzoEsercizio(serie) {
  for (const k of ['rpe', 'rir']) {
    const v = serie.map((x) => x[k]).filter((x) => x != null);
    if (!v.length) continue;
    const [a, b] = [Math.min(...v), Math.max(...v)];
    return `${k.toUpperCase()} ${a === b ? numeroIt(a) : `${numeroIt(a)}–${numeroIt(b)}`}`;
  }
  return null;
}

// Un esercizio nella seduta chiusa: nome, che cosa si è fatto, differenza dall'ultima volta. Si tocca per vedere e correggere le serie.
export function rigaEsercizioChiuso({ w, others, ex, e, apri }) {
  const svolta = ['completata', 'parziale'].includes(w.status);
  const serie = countedSets(e);
  const s = statoEsercizio(e);
  const c = svolta && !e.skipped ? confrontoEsercizio({ ...e, workoutId: w.id }, others.filter((x) => isCounted(x) && x.date <= w.date), ex) : null;
  const fatto = serie.length ? [serieRaggruppate(serie, e.measure), sforzoEsercizio(serie)].filter(Boolean).join(' · ') : null;
  return h('section', { class: `card entry compatta chiusa ${s.stato}`, 'data-entry': e.id },
    h('button', { class: 'compatta-main', 'aria-label': `Apri le serie di ${e.exerciseName}`, onClick: apri },
      h('span', { class: `compatta-stato ${s.stato === 'completata' ? 'ok' : s.stato}`, 'aria-hidden': 'true' }, icon(s.stato === 'completata' ? 'spunta' : s.stato === 'parziale' ? 'meno' : 'chiudi')),
      h('span', { class: 'grow', style: 'min-width:0' },
        h('span', { class: 'compatta-nome' }, e.exerciseName),
        fatto ? h('span', { class: 'compatta-sub num' }, fatto) : null,
        s.testo ? h('span', { class: 'compatta-sub' }, s.testo) : null),
      c ? h('span', { class: `delta num${c.verso > 0 ? ' su' : ''}`, 'aria-label': c.verso ? `${c.delta} rispetto all'ultima volta` : 'come l\'ultima volta' }, c.delta) : null));
}

// In testa alla seduta chiusa: i quattro numeri in una card sola, i record e le note. Il confronto con l'ultima volta sta accanto a ogni
// esercizio (`rigaEsercizioChiuso`): prima era un elenco a parte con gli stessi nomi.
export function riepilogoSeduta({ w, others }) {
  const sum = workoutSummary(w);
  const svolta = ['completata', 'parziale'].includes(w.status);
  const recs = svolta ? workoutRecords(others.concat([w]), w) : [];
  const cs = conteggioSeduta(w);
  return [
    svolta ? misure(['Serie svolte', String(cs.fatte), cs.previste ? `/ ${cs.previste}` : null], ['Volume', sum.volume ? kgFmt(Math.round(sum.volume)) : null, 'kg'],
      ['Durata', w.durationMin ? String(w.durationMin) : null, 'min'], ['Sforzo', w.sessionRpe ? String(w.sessionRpe) : null, '/ 10']) : null,
    recs.length ? h('div', { class: 'card' }, cardHead('medaglia', recs.length === 1 ? 'Nuovo record' : 'Nuovi record', { tint: 't-torneo' }),
      recs.map((r) => h('div', { class: 'row between', style: 'padding:var(--sp-1) 0' }, h('span', null, r.name), h('b', { class: 'num' }, `${kgFmt(r.load)} kg`, h('span', { class: 'muted fw-5' }, ` (prima ${kgFmt(r.prev)})`))))) : null,
    w.note ? h('div', { class: 'card' }, h('div', { class: 'foot mb-1' }, 'Note'), h('p', null, w.note)) : null,
    w.skipReason ? h('div', { class: 'card' }, h('div', { class: 'foot mb-1' }, 'Motivo'), h('p', null, w.skipReason)) : null,
    w.movedTo ? h('div', { class: 'card' }, h('p', null, `Seduta spostata al ${formatDate(w.movedTo, { weekday: true })}.`)) : null,
    w.entries.length ? h('div', { class: 'group-h row between' }, h('span', null, 'Esercizi'), svolta ? h('span', { class: 'fw-5' }, 'dall\'ultima volta') : null) : null].filter(Boolean);
}
