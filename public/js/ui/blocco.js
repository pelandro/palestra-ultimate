// Blocco di una scheda: durata in settimane e settimana più leggera (facoltativi). Solo indicazioni dell'utente: nulla cambia da solo.
import { h, icon, openSheet, sheetBar, segmented, switchEl, toast, cardHead } from './kit.js';
import { BLOCCHI_SETTIMANE, statoBlocco, bloccoValido } from '../core/blocco.js';
import { p } from '../core/parametri.js';
import { dateStr, formatDate } from '../core/dates.js';

// Foglio per scegliere (o togliere) il blocco di una scheda.
export function apriBlocco(ctx, prog) {
  const att = prog.blocco || null;
  const st = { settimane: bloccoValido(att) ? att.settimane : p('blocco.settimanePredefinite'), scarico: !!att?.scarico, riparti: false };
  return new Promise((resolve) => {
    openSheet((close, cancel) => {
      const sett = h('div');
      const draw = () => sett.replaceChildren(segmented(BLOCCHI_SETTIMANE.map((n) => [n, `${n} sett.`]), st.settimane, (v) => { st.settimane = v; }, 'Durata del blocco in settimane'));
      draw();
      const salva = async () => {
        await ctx.repo.impostaBlocco(prog.id, { settimane: st.settimane, scarico: st.scarico, inizio: st.riparti ? dateStr() : att?.inizio || null });
        close(); toast('Blocco impostato'); ctx.render(); resolve(true);
      };
      return h('div', null,
        sheetBar('Blocco della scheda', { onCancel: () => { cancel(); }, onDone: salva, doneLabel: 'Salva' }),
        h('p', { class: 'foot mb-3' }, 'Per quante settimane vuoi seguire questa scheda prima di rivederla. È solo un promemoria tuo: l\'app non cambia nulla da sola.'),
        sett,
        h('div', { class: 'row between mt-3' }, h('span', null, 'Ultima settimana più leggera'), switchEl(st.scarico, (v) => { st.scarico = v; }, 'Ultima settimana più leggera')),
        h('p', { class: 'foot mt-1' }, 'Nell\'ultima settimana ti propongo di ridurre le serie: la scelta resta tua, seduta per seduta.'),
        h('div', { class: 'row between mt-3' }, h('span', null, 'Conta da oggi'), switchEl(false, (v) => { st.riparti = v; }, 'Conta da oggi')),
        att ? h('button', { class: 'btn danger block mt-4', onClick: async () => { await ctx.repo.impostaBlocco(prog.id, null); close(); toast('Blocco tolto'); ctx.render(); resolve(true); } }, 'Togli il blocco') : null);
    }, { label: 'Blocco della scheda', guard: true, onClose: () => resolve(false) });
  });
}

// Riga di stato per il dettaglio della scheda: «Settimana 3 di 6» oppure l'invito a impostare un blocco.
export function cardBlocco(ctx, prog) {
  const st = statoBlocco({ program: prog, today: dateStr() });
  return h('div', { class: 'row between mt-3' },
    h('div', { class: 'grow' }, h('div', { class: 'fw-6' }, st ? st.testo : 'Blocco'),
      h('div', { class: 'foot' }, st ? (st.finito ? 'È il momento di rivederla.' : st.scarico ? 'Settimana più leggera: riduci le serie se vuoi.' : `Fino al ${formatDate(st.fine)}`) : 'Scegli per quante settimane seguirla (facoltativo).')),
    h('button', { class: 'btn sm gray', onClick: () => apriBlocco(ctx, prog) }, st || prog.blocco ? 'Modifica' : 'Imposta'));
}

// Fine del blocco, in Oggi: com'è andata e come preparare la scheda successiva. Si chiude e non ricompare per lo stesso blocco.
export function cardFineBlocco(ctx, prog, st) {
  const id = `blocco-${prog.id}-${st.inizio}`;
  return { id, node: h('div', { class: 'card hero' },
    cardHead('tendenza', 'Fine del blocco', { tint: 't-gym', when: prog.name }),
    h('h3', null, `Sono passate ${st.settimane} settimane`),
    h('p', { class: 'muted mt-1' }, 'Guarda com\'è andata e decidi se continuare con la stessa scheda o prepararne un\'altra. Nulla cambia da solo.'),
    h('div', { class: 'row wrap gap-2 mt-3' },
      h('a', { class: 'btn primary', href: `#/schede/${prog.id}/resoconto` }, 'Com\'è andata'),
      h('a', { class: 'btn gray', href: '#/schede/guidata' }, 'Nuova scheda guidata'),
      h('a', { class: 'btn gray', href: '#/schede/claude' }, 'Chiedi a Claude')),
    h('button', { class: 'btn plain sm mt-2 pl-0', onClick: async () => { await ctx.repo.dismissHint(id); ctx.render(); } }, 'Continuo con questa scheda')) };
}
