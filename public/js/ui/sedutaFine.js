// Chiusura della seduta: il foglio dell'esito e il riepilogo a seduta chiusa (prima stavano in seduta.js).
import { h, openSheet, askConfirm, toast, segmented, sheetBar, badge, cardHead } from './kit.js';
import { finishWorkout, suggestStatus, visibleSets, elapsedMs, minutesOf } from '../core/workout.js';
import { workoutSummary, kgFmt, isCounted } from '../core/calc.js';
import { workoutRecords } from '../core/tendenze.js';
import { confrontoFineSeduta } from '../core/fineSeduta.js';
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

// A seduta chiusa: previsto e svolto di un esercizio, con la forma dello stato (non solo il colore). Sta nella testa della sua
// card (prima era anche un elenco a parte sopra le card: gli stessi numeri due volte nella stessa schermata).
export function esitoEsercizio({ w, live, e }) {
  if (live() || !['completata', 'parziale'].includes(w.status)) return null;
  if (!e.plan && !visibleSets(e).some((x) => x.done)) return null;
  // nei lavori unilaterali una serie comprende Dx e Sx (core/lati.js); le sedute con i lati scritti a mano contano le righe
  const c = conteggioSerie(e);
  const righeFatte = visibleSets(e).filter((x) => x.done && !x.warmup).length; // anche un solo lato di una serie conta come «in parte»
  const previste = c.previste || null;
  const stato = e.skipped || !righeFatte ? 'saltata' : previste && c.fatte < previste ? 'parziale' : 'completata';
  const sub = e.skipped ? (e.skipReason === 'sostituito' ? 'sostituito' : 'saltato') : `${c.fatte}${previste ? ` di ${previste}` : ''} serie`;
  return h('div', { class: 'row gap-2 mt-1 fs-foot' }, badge(stato, stato === 'completata' ? 'Fatto' : stato === 'parziale' ? 'In parte' : 'Non fatto'), h('span', { class: 'muted num' }, sub));
}

export function riepilogoSeduta({ w, others, exMap }) {
  const sum = workoutSummary(w);
  const recs = ['completata', 'parziale'].includes(w.status) ? workoutRecords(others.concat([w]), w) : [];
  const cs = conteggioSeduta(w);
  const confronti = ['completata', 'parziale'].includes(w.status) ? confrontoFineSeduta(w, others.filter(isCounted), exMap) : [];
  return [
    h('div', { class: 'grid2 mb-3' },
      h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Serie svolte'), h('div', { class: 'mid' }, String(cs.fatte), cs.previste ? h('small', { class: 'muted fs-sub' }, ` / ${cs.previste}`) : null)),
      h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Volume'), h('div', { class: 'mid' }, sum.volume ? kgFmt(Math.round(sum.volume)) : '—', sum.volume ? h('small', { class: 'muted fs-sub' }, ' kg') : null)),
      h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Durata'), h('div', { class: 'mid' }, w.durationMin ? String(w.durationMin) : '—', w.durationMin ? h('small', { class: 'muted fs-sub' }, ' min') : null)),
      h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Sforzo della seduta'), h('div', { class: 'mid' }, w.sessionRpe ? `${w.sessionRpe}/10` : '—'))),
    recs.length ? h('div', { class: 'card mb-3' }, cardHead('medaglia', 'Nuovi record misurati', { tint: 't-torneo' }),
      recs.map((r) => h('div', { class: 'row between', style: 'padding:var(--sp-1) 0' }, h('span', null, r.name), h('b', { class: 'num' }, `${kgFmt(r.load)} kg`, h('span', { class: 'muted fw-5' }, ` (prima ${kgFmt(r.prev)})`))))) : null,
    confronti.length ? confrontoCard(confronti) : null,
    w.note ? h('div', { class: 'card mb-3' }, h('div', { class: 'foot mb-1' }, 'Note'), h('p', null, w.note)) : null,
    w.skipReason ? h('div', { class: 'card mb-3' }, h('div', { class: 'foot mb-1' }, 'Motivo'), h('p', null, w.skipReason)) : null,
    w.movedTo ? h('div', { class: 'card mb-3' }, h('p', null, `Seduta spostata al ${formatDate(w.movedTo, { weekday: true })}.`)) : null].filter(Boolean);
}

// Solo ciò che è cambiato: gli esercizi uguali all'ultima volta si contano in una riga, senza ripetere i numeri.
function confrontoCard(confronti) {
  const diversi = confronti.filter((c) => c.verso !== 0);
  const uguali = confronti.length - diversi.length;
  const resto = [diversi.length > 6 ? `altri ${diversi.length - 6} con differenze` : null,
    uguali && diversi.length ? `${uguali} come l'ultima volta` : null].filter(Boolean);
  return h('div', { class: 'card mb-3' }, cardHead('tendenza', 'Rispetto all\'ultima volta', { tint: 't-gym' }),
    diversi.slice(0, 6).map((c) => h('div', { class: 'row between', style: 'padding:var(--sp-1) 0' }, h('span', null, c.nome), h('b', { class: 'num' }, c.testo))),
    diversi.length ? null : h('p', null, `Stessi numeri dell'ultima volta (${uguali} ${uguali === 1 ? 'esercizio' : 'esercizi'}).`),
    resto.length ? h('p', { class: 'foot mt-1' }, resto.join(' · ')) : null);
}
