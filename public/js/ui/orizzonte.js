// Le prossime settimane viste insieme (core/orizzonte.js): la proposta di una settimana con una gara e lo scambio dopo una seduta saltata.
// Niente si applica senza un tocco e tutto si annulla.
import { h } from './dom.js';
import { section, list, cell, openSheet, sheetBar, toast } from './kit.js';
import { loadData } from './azioni.js';
import { apriSettimana } from './settimana.js';
import { orizzonte, argomenti, percheSettimana, conseguenzeSalto } from '../core/orizzonte.js';
import { TIPI_EVENTO } from '../core/eventi.js';
import { dateStr, formatDate, isoWeekday, GIORNI_NOMI, capitalize } from '../core/dates.js';

const mappa = async (repo) => new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
export const settimaneDavanti = (data, exMap, oggi = dateStr()) => orizzonte(argomenti(data, exMap, oggi));
const giorno = (d) => capitalize(GIORNI_NOMI[isoWeekday(d) - 1]);

const riga = (ctx, s) => cell({ icon: s.gara ? TIPI_EVENTO[s.gara.tipo].icona : 'calendario', tint: s.gara ? `t-${s.gara.tipo}` : 't-gym', title: s.titolo, sub: s.testo,
  ...(s.piano ? { onClick: () => apriPiano(ctx, s) } : { href: `#/calendario/settimana/${s.inizio}` }) });

// Nel Calendario: tre righe, solo se nelle prossime settimane c'è qualcosa di diverso dal solito.
export function sezioneSettimane(ctx, data, exMap) {
  const xs = settimaneDavanti(data, exMap);
  return xs.some((s) => s.gara || s.modificata) ? section('Le prossime settimane', { info: 'Gare, campo e palestra visti insieme. Dove cambiare qualcosa ha senso, un tocco mostra la proposta: si applica solo se vuoi.' }, list(...xs.map((s) => riga(ctx, s)))) : null;
}

// Nella pagina di un torneo o di una partita: che cosa cambierebbe in palestra.
export function sezioneGara(ctx, data, exMap, evento) {
  const xs = settimaneDavanti(data, exMap).filter((s) => s.piano && s.gara?.id === evento.id);
  return xs.length ? section('In palestra', {}, list(...xs.map((s) => riga(ctx, s)))) : null;
}

export function apriPiano(ctx, s) {
  const { piano } = s;
  const perche = percheSettimana(s);
  openSheet((close) => {
    const applica = async () => {
      let annulla;
      if (piano.tipo === 'sposta') { const rec = await ctx.repo.moveOccurrence(piano.occ, piano.date); annulla = () => ctx.repo.cancelWorkout(rec.id); } else ({ annulla } = await ctx.repo.applicaFoglio(piano.foglio));
      close();
      toast(piano.tipo === 'sposta' ? `Spostata a ${formatDate(piano.date)}` : 'Settimana modificata. La scheda resta com\'è.', { action: { label: 'Annulla', fn: async () => { await annulla(); ctx.render(); } } });
      ctx.render();
    };
    return h('div', null, sheetBar(s.titolo, { onCancel: close, onDone: applica, doneLabel: piano.tipo === 'sposta' ? 'Sposta' : 'Applica' }),
      h('p', { class: 'muted mb-3' }, `«${s.gara.nome}», ${formatDate(s.gara.date, { weekday: true })}`),
      piano.passi ? section('I giorni', {}, list(...piano.passi.map((x) => cell({ title: `${giorno(x.data)} · ${x.riposo ? 'Riposo' : x.nome}`, sub: x.riposo ? null : [x.gambe ? 'gambe' : null, x.extra ? 'non è tra i tuoi giorni' : null].filter(Boolean).join(' · ') || null, value: x.riposo ? null : `${x.minuti} min`, chevron: false }))))
        : h('div', { class: 'card' }, h('p', null, piano.testo)),
      piano.cambi ? section('Che cosa cambia', {}, h('div', { class: 'card' }, h('ul', { class: 'pl-4 elenco-cambi' }, piano.cambi.map((c) => h('li', null, c))))) : null,
      section('Perché', {}, h('div', { class: 'card' }, h('p', { class: 'muted' }, perche.testo), h('p', { class: 'foot mt-2' }, `Affidabilità: ${perche.affidabilita}.`))),
      section(null, {}, list(cell({ icon: 'regola', tint: 't-gray', title: 'Scelgo io i giorni', onClick: () => { close(); apriSettimana(ctx); } }))),
      h('p', { class: 'foot mt-3' }, 'Vale solo per questa settimana: la scheda non cambia.'));
  }, { label: s.titolo });
}

// Dopo «Segna come saltata»: che cosa resta scoperto e, se c'è uno scambio sensato, la domanda. Altrimenti basta una riga.
export async function dopoSalto(ctx, occ, rec, motivo) {
  const annullaSalto = { label: 'Annulla', fn: async () => { await ctx.repo.cancelWorkout(rec.id); ctx.render(); } };
  const [data, exMap] = await Promise.all([loadData(ctx.repo), mappa(ctx.repo)]);
  const r = conseguenzeSalto({ ...argomenti(data, exMap, dateStr()), occ, motivo });
  if (!r.scambi.length) { toast(`Seduta saltata. ${r.testo}`.trim(), { action: annullaSalto, duration: 7000 }); return; }
  openSheet((close) => {
    const scambia = async () => {
      const { annulla } = await ctx.repo.applicaFoglio(r.foglio);
      close();
      toast('Scambio fatto, solo per questa settimana', { action: { label: 'Annulla', fn: async () => { await annulla(); ctx.render(); } } });
      ctx.render();
    };
    const basta = () => { close(); toast('Va bene così: nessun recupero', { action: annullaSalto }); };
    return h('div', null, sheetBar('Seduta saltata', { onCancel: basta, onDone: scambia, cancelLabel: 'Va bene così', doneLabel: 'Scambia' }),
      h('p', { class: 'mb-3' }, `${r.testo} Vuoi rimediare con uno scambio?`),
      section(null, {}, list(...r.scambi.map((x) => cell({ icon: 'scambia', tint: 't-gym', title: `${x.entra} ${x.sets}×`, sub: `${giorno(x.date)}, «${x.seduta}»: al posto di ${x.esce}`, chevron: false })))),
      h('p', { class: 'foot mt-3' }, `Le serie non aumentano e la scheda non cambia.${r.restano.length ? ' Il resto torna con la prossima seduta.' : ''} Va bene anche non fare nulla: una settimana diversa non ti fa perdere quello che hai costruito.`));
  }, { label: 'Seduta saltata' });
}
