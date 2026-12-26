// «Preferenze imparate» (0.66): che cosa l'app non propone più, perché, e come tornare indietro; sotto, gli esercizi che con te salgono.
import { h } from './dom.js';
import { openSheet, sheetBar, section, list, cell, toast } from './kit.js';
import { elencoPreferenze, preferenzeAttive, rispostaEsercizi, AVVISO_PREFERENZA } from '../core/memoria.js';
import { formatDate, dateStr } from '../core/dates.js';

export const rigaPreferenze = (ctx, settings) => {
  const n = preferenzeAttive(settings).size;
  return cell({ icon: 'lampadina', tint: 't-gray', title: 'Preferenze imparate', sub: n ? null : 'Nessuna, per ora', value: n ? String(n) : null, onClick: () => apriPreferenze(ctx) });
};

export async function apriPreferenze(ctx) {
  const { repo } = ctx;
  const [settings, esercizi, workouts] = await Promise.all([repo.getSettings(), repo.listExercises({ withArchived: true }), repo.listWorkouts()]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const voci = elencoPreferenze(settings, exMap);
  const salgono = [...rispostaEsercizi({ workouts, exMap, oggi: dateStr() })].filter(([, r]) => r.esito === 'bene');
  openSheet((close) => h('div', null, sheetBar('Preferenze imparate', { onClose: close }),
    section('Non te lo propongo', { info: ['Lo stesso cambio rifiutato tre volte, in giorni diversi, non torna. Se scrivi che un esercizio non ti piace vale subito.', 'Valgono solo per le proposte: tu puoi sempre scegliere quello che vuoi. Gli avvisi su un calo, un fastidio, la stanchezza o una gara restano.'] },
      voci.length ? list(...voci.map((x) => cell({ title: x.titolo, sub: `${x.sotto} · dal ${formatDate(x.dal)}`, chevron: false,
        right: h('button', { class: 'btn sm plain', 'aria-label': `Togli «${x.titolo}»`, onClick: async () => { await repo.dimenticaPreferenze([x.k]); close(); toast('Tolta: può tornare tra le proposte'); ctx.render(); } }, 'Togli') })))
        : h('div', { class: 'card muted' }, 'Nessuna, per ora. Nascono da ciò che rifiuti più volte.')),
    salgono.length ? section('Con te sono già saliti', { info: 'Nell\'ultimo anno sono migliorati in almeno due periodi separati. Quando prepari una scheda, a parità di scopo, vengono prima. Non è una garanzia: la risposta a un esercizio si ripete solo in parte.' },
      list(...salgono.map(([id, r]) => cell({ title: exMap.get(id).name, sub: `${r.saliti} periodi su ${r.periodi}`, chevron: false })))) : null), { label: 'Preferenze imparate' });
}

// Registra ciò che l'utente ha accettato e rifiutato; se nasce una preferenza lo dice, con «Annulla». Restituisce come tornare indietro.
export async function ricorda(ctx, scelte, { avvisa = true } = {}) {
  const { nuove, annulla } = await ctx.repo.registraScelte(scelte);
  if (nuove.length && avvisa) toast(AVVISO_PREFERENZA, { duration: 5200, action: { label: 'Annulla', fn: async () => { await annulla(); ctx.render(); } } });
  return { nuove, annulla };
}
