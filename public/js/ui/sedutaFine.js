// Chiusura della seduta: il foglio dell'esito e il riepilogo a seduta chiusa (prima stavano in seduta.js).
import { h, openSheet, askConfirm, toast, segmented, sheetBar, cardHead, numeri, icon, list, rigaNumero, scalaSforzo } from './kit.js';
import { finishWorkout, suggestStatus, visibleSets, elapsedMs, minutesOf } from '../core/workout.js';
import { workoutSummary, kgFmt, isCounted, countedSets, numeroIt } from '../core/calc.js';
import { workoutRecords } from '../core/tendenze.js';
import { confrontoEsercizio } from '../core/fineSeduta.js';
import { serieRaggruppate } from './comuni.js';
import { conteggioSerie, conteggioSeduta } from '../core/lati.js';
import { formatDate } from '../core/dates.js';
import { p as par } from '../core/parametri.js';
import { muscoliSvolti } from '../core/muscoli.js';
import { miniMappa } from './mappaMuscoli.js';

const nowIso = () => new Date().toISOString();

// `persist(nuova)` salva la seduta chiusa e dice se ci è riuscito; `onSalvata` ridisegna la schermata.
export function apriEsito({ w, live, persist, onSalvata }) {
  const suggested = live() ? suggestStatus(w) : ['completata', 'parziale', 'saltata'].includes(w.status) ? w.status : 'completata';
  let status = suggested;
  let srpe = w.sessionRpe;
  openSheet((close, cancel) => {
    const noteIn = h('textarea', { rows: 1, class: 'campo-nota', placeholder: 'Nota', 'aria-label': 'Note sulla seduta' }, w.note || '');
    // da chiudere: il tempo realmente trascorso con la seduta aperta; già chiusa: la durata registrata
    const auto = live() ? minutesOf(elapsedMs(w, Date.now())) : w.durationMin ?? '';
    // seduta lasciata aperta: se dall'ultima serie è passato del tempo, si propone la durata fino a lì (correggibile)
    const fineSerie = Math.max(0, ...w.entries.flatMap((e) => e.sets).map((x) => Date.parse(x.doneAt || '') || 0));
    const fermata = live() && fineSerie > 0 && Date.now() - fineSerie > par('durata.pausaFinaleMin') * 60000;
    const proposta = fermata ? minutesOf(elapsedMs(w, fineSerie)) : auto;
    let durata = Number(proposta) || null;
    const rigaDurata = rigaNumero('Durata (min)', { valore: durata, passo: 5, min: 5, max: 600, nome: 'Durata in minuti', onChange: (v) => { durata = v; } });
    const durNote = fermata ? h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, `Ultima serie alle ${new Date(fineSerie).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}: propongo ${proposta} minuti (il cronometro ne segna ${auto}).`)
      : live() && auto >= 180 ? h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'Il cronometro è rimasto acceso a lungo: controlla che la durata sia quella dell\'allenamento e correggila se serve.') : null;
    // (0.59.0) prima lo sforzo, l'unica cosa che l'app non sa già: durata ed esito sono proposti. Con «Saltata» sforzo e durata non
    // servono: si spengono sul posto, senza spostare il comando appena toccato.
    const { fatte, previste } = conteggioSeduta(w);
    const spiega = h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0', 'aria-live': 'polite' });
    const dettagli = h('div', { class: 'fine-dettagli' });
    const aggiorna = () => {
      spiega.textContent = [previste ? `${fatte} serie su ${previste}.` : fatte ? `${fatte} serie.` : null,
        // una seduta saltata non conta mai come lavoro svolto: con serie già fatte lo si dice subito, prima di salvare
        status === 'saltata' && fatte > 0 ? 'Con «Saltata» non contano in volume, record e carico: per tenerle scegli «Parziale».' : null].filter(Boolean).join(' ');
      dettagli.inert = status === 'saltata';
    };
    const seg = segmented([['completata', 'Completata'], ['parziale', 'Parziale'], ['saltata', 'Saltata']], status, (v) => { status = v; aggiorna(); }, 'Esito della seduta');
    aggiorna();
    const save = async () => {
      if (status === 'saltata' && fatte > 0 && !(await askConfirm({ title: 'Segnare la seduta come saltata?', text: `Hai ${fatte} ${fatte === 1 ? 'serie fatta' : 'serie fatte'}: una seduta saltata non conta come lavoro svolto, quindi non entrano in volume, record e carico. Per tenerle scegli «Parziale».`, ok: 'Segna come saltata', danger: true }))) return;
      const manual = Number.isFinite(durata) && durata > 0 && Math.round(durata) !== auto ? Math.round(durata) : null; // corretta a mano
      const nw = live() ? finishWorkout(w, status, nowIso(), { durationMin: manual }) : { ...w, status, updatedAt: nowIso(), ...(manual ? { durationMin: manual, activeMs: manual * 60000 } : {}) };
      close();
      const ok = await persist({ ...nw, sessionRpe: status === 'saltata' ? null : srpe, note: noteIn.value.trim(), rest: null });
      // se la scrittura non è riuscita non si dice «salvata»: la schermata si ricarica dall'archivio e mostra lo stato vero
      toast(!ok ? 'Non sono riuscito a salvare: riprova' : status === 'saltata' ? 'Seduta segnata come saltata' : 'Seduta salvata');
      await onSalvata();
    };
    // (append di DOM scrive «null» per un valore assente: gli elementi facoltativi si filtrano)
    dettagli.append(...[
      scalaSforzo({ valore: srpe, nome: 'Sforzo della seduta da 1 a 10', onChange: (v) => { srpe = v; } }),
      list(rigaDurata), durNote].filter(Boolean));
    return h('div', null, sheetBar(live() ? 'Com\'è andata?' : 'Esito della seduta', { onCancel: cancel, onDone: save, doneLabel: 'Salva' }),
      dettagli,
      h('div', { class: 'mt-4' }, seg), spiega,
      h('div', { class: 'mt-4' }, noteIn));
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
export function riepilogoSeduta({ w, others, exMap = new Map() }) {
  const sum = workoutSummary(w);
  const svolta = ['completata', 'parziale'].includes(w.status);
  const recs = svolta ? workoutRecords(others.concat([w]), w) : [];
  const cs = conteggioSeduta(w);
  return [
    // (0.60.0) i numeri hanno ognuno il suo colore, come nel riepilogo di un allenamento in Fitness, con la figura di ciò che si è allenato
    svolta ? h('div', { class: 'card evidenza riepilogo-numeri' }, numeri(['Serie svolte', String(cs.fatte), cs.previste ? `/ ${cs.previste}` : null, 't-gym'], ['Durata', w.durationMin ? String(w.durationMin) : null, 'min', 't-tempo'],
      ['Volume', sum.volume ? kgFmt(Math.round(sum.volume)) : null, 'kg', 't-volume'], ['Sforzo', w.sessionRpe ? String(w.sessionRpe) : null, '/ 10', 't-sforzo']), miniMappa(muscoliSvolti([w], exMap, w.date, w.date).muscoli)) : null,
    recs.length ? h('div', { class: 'card' }, cardHead('medaglia', recs.length === 1 ? 'Nuovo record' : 'Nuovi record', { tint: 't-torneo' }),
      recs.map((r) => h('div', { class: 'row between', style: 'padding:var(--sp-1) 0' }, h('span', null, r.name), h('b', { class: 'num' }, `${kgFmt(r.load)} kg`, h('span', { class: 'muted fw-5' }, ` (prima ${kgFmt(r.prev)})`))))) : null,
    w.note ? h('div', { class: 'card' }, h('div', { class: 'foot mb-1' }, 'Note'), h('p', null, w.note)) : null,
    w.skipReason ? h('div', { class: 'card' }, h('div', { class: 'foot mb-1' }, 'Motivo'), h('p', null, w.skipReason)) : null,
    w.movedTo ? h('div', { class: 'card' }, h('p', null, `Seduta spostata al ${formatDate(w.movedTo, { weekday: true })}.`)) : null,
    w.entries.length ? h('div', { class: 'group-h row between' }, h('span', null, 'Esercizi'), svolta ? h('span', { class: 'fw-5' }, 'dall\'ultima volta') : null) : null].filter(Boolean);
}
