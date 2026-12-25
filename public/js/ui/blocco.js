// Durata e chiusura di una scheda (facoltative): settimane, ultima settimana più leggera, data in cui la scheda si chiude da sola.
// La chiusura avviene solo se l'utente l'ha chiesta, e si può sempre spostare, togliere o annullare riprendendo la scheda.
import { apriNuovoBlocco } from './nuovoBlocco.js';
import { h, openSheet, sheetBar, segmented, switchEl, toast, cardHead, cell } from './kit.js';
import { BLOCCHI_SETTIMANE, statoBlocco, bloccoValido, dataChiusura, ultimoGiorno } from '../core/blocco.js';
import { p } from '../core/parametri.js';
import { dateStr, formatDate, addDays, daysBetween } from '../core/dates.js';

// Foglio unico per durata e chiusura: a settimane, a una data, oppure nessuna. La data di fine si vede prima di salvare.
export async function apriBlocco(ctx, prog) {
  const { chiusuraAutomatica } = await ctx.repo.getSettings();
  const att = prog.blocco || null;
  const oggi = dateStr();
  const inizioPeriodo = [...(prog.planPeriods || [])].reverse().find((x) => !x.end)?.start || oggi;
  const st = {
    modo: prog.chiusura?.tipo === 'data' ? 'data' : att || !prog.chiusura ? 'settimane' : 'nessuna',
    settimane: bloccoValido(att) ? att.settimane : p('blocco.settimanePredefinite'), scarico: !!att?.scarico, riparti: false,
    chiudi: att ? prog.chiusura?.tipo === 'blocco' : true,
    data: prog.chiusura?.tipo === 'data' ? prog.chiusura.data : '',
    sempre: !!chiusuraAutomatica,
  };
  return new Promise((resolve) => {
    openSheet((close, cancel) => {
      const corpo = h('div', { class: 'mt-3' });
      const err = h('p', { class: 'foot', role: 'alert', style: 'color:var(--danger);min-height:18px' });
      const fineDa = (inizio) => ultimoGiorno(inizio, st.settimane);
      // una fine già passata (scheda seguita da più tempo della durata scelta) non può chiudere: si conta da oggi
      const daOggi = () => st.riparti || (st.chiudi && fineDa(att?.inizio || inizioPeriodo) < oggi);
      const riga = (testo, valore, cambia) => h('div', { class: 'row between mt-3' }, h('span', null, testo), switchEl(valore, cambia, testo));
      const dopo = 'Dal giorno dopo le sue sedute non compaiono più in Oggi e nel calendario. Sedute svolte e dati restano, e puoi riprenderla quando vuoi.';
      // le parti si costruiscono una volta sola: cambiando un valore si aggiorna solo il testo (il comando toccato non perde il fuoco)
      const testoFine = h('p', { class: 'foot mt-1', 'data-fine': '', 'aria-live': 'polite' });
      const anche = h('div', null, riga('Così anche per le prossime schede', st.sempre, (v) => { st.sempre = v; }),
        h('p', { class: 'foot mt-1' }, 'Ogni scheda che diventa attuale avrà da sola questa durata e la data di chiusura.'));
      const aggiorna = () => {
        const fine = formatDate(fineDa(daOggi() ? oggi : att?.inizio || inizioPeriodo), { weekday: true });
        testoFine.textContent = st.chiudi ? `Si chiude ${fine}${daOggi() ? ', contando da oggi' : ''}. ${dopo}` : `Finisce ${fine}: te lo ricordo in Oggi, ma la scheda resta attuale.`;
        anche.hidden = !st.chiudi;
      };
      const parti = {
        settimane: h('div', null,
          segmented(BLOCCHI_SETTIMANE.map((n) => [n, `${n} sett.`]), st.settimane, (v) => { st.settimane = v; aggiorna(); }, 'Durata in settimane'),
          riga('Chiudi da sola alla fine', st.chiudi, (v) => { st.chiudi = v; aggiorna(); }),
          testoFine,
          riga('Conta da oggi', false, (v) => { st.riparti = v; aggiorna(); }),
          riga('Ultima settimana più leggera', st.scarico, (v) => { st.scarico = v; }),
          h('p', { class: 'foot mt-1' }, 'Ti propongo di ridurre le serie: la scelta resta tua, seduta per seduta.'),
          anche),
        data: h('div', null,
          h('label', { class: 'field' }, h('span', null, 'Ultimo giorno'), h('input', { type: 'date', value: st.data, min: oggi, onInput: (e) => { st.data = e.target.value; err.textContent = ''; } })),
          h('p', { class: 'foot' }, dopo)),
        nessuna: h('p', { class: 'foot' }, 'La scheda resta quella attuale finché non la cambi tu.'),
      };
      const draw = () => { err.textContent = ''; aggiorna(); corpo.replaceChildren(parti[st.modo]); };
      const salva = async () => {
        const settimane = st.modo === 'settimane';
        if (st.modo === 'data' && (!st.data || st.data < oggi)) { err.textContent = st.data ? 'Scegli oggi o un giorno futuro.' : 'Scegli l\'ultimo giorno.'; return; }
        const blocco = settimane ? { settimane: st.settimane, scarico: st.scarico, inizio: daOggi() ? oggi : att?.inizio || null } : null;
        const chiusura = st.modo === 'data' ? { tipo: 'data', data: st.data } : settimane && st.chiudi ? { tipo: 'blocco' } : null;
        try {
          await ctx.repo.impostaBlocco(prog.id, blocco, { chiusura });
          // la scelta per le prossime schede si vede solo con le settimane: negli altri casi non si tocca
          if (settimane) ctx.app.settings = await ctx.repo.saveSettings({ chiusuraAutomatica: st.sempre && st.chiudi ? st.settimane : null });
        } catch (e) { console.error(e); err.textContent = 'Non riesco a salvare: riprova.'; return; }
        const nuova = await ctx.repo.getProgram(prog.id);
        const fine = dataChiusura(nuova);
        close(); toast(fine ? `Si chiude il ${formatDate(fine)}` : settimane ? 'Durata impostata' : 'Nessuna chiusura'); ctx.render(); resolve(true);
      };
      draw();
      return h('div', null,
        sheetBar('Durata e chiusura', { onCancel: () => { cancel(); }, onDone: salva, doneLabel: 'Salva' }),
        segmented([['settimane', 'Settimane'], ['data', 'Data'], ['nessuna', 'Nessuna']], st.modo, (v) => { st.modo = v; draw(); }, 'Come finisce la scheda'),
        corpo, err);
    }, { label: 'Durata e chiusura', guard: true, onClose: () => resolve(false) });
  });
}

// Lo stato della scheda attuale in una riga sola: da quando si usa, a che punto è, quando finisce. Si tocca per cambiare la durata.
export function rigaBlocco(ctx, prog, { giorni = true } = {}) {
  const st = statoBlocco({ program: prog, today: dateStr() });
  const fine = dataChiusura(prog);
  const dal = (prog.planPeriods || []).find((x) => !x.end)?.start;
  const quando = st?.finito && !fine ? 'è il momento di rivederla'
    : fine ? `si chiude da sola il ${formatDate(fine)}` : st ? `fino al ${formatDate(addDays(st.fine, -1))}` : 'senza una durata';
  return cell({ icon: 'spunta', tint: 't-gym', title: 'Scheda attuale',
    sub: [!giorni ? 'Scegli i giorni delle sedute (Modifica) per vederle nel calendario' : st ? st.testo : dal ? `Dal ${formatDate(dal)}` : null, quando, st?.scarico ? 'settimana più leggera: riduci le serie se vuoi' : null].filter(Boolean).join(' · '),
    onClick: () => apriBlocco(ctx, prog) });
}

// La chiusura è vicina: una riga in Oggi negli ultimi giorni, da cui si può spostare.
export function avvisoChiusura(ctx, prog, today) {
  const fine = dataChiusura(prog);
  const giorni = fine ? daysBetween(today, fine) : null;
  if (giorni == null || giorni < 0 || giorni >= p('chiusura.avvisoGiorni')) return null;
  return cell({ icon: 'calendario', tint: 't-gray', title: giorni === 0 ? 'La scheda si chiude oggi' : giorni === 1 ? 'La scheda si chiude domani' : `La scheda si chiude ${formatDate(fine, { weekday: true })}`,
    sub: 'Tocca per spostare la data', onClick: () => apriBlocco(ctx, prog) });
}

// Scheda chiusa alla data scelta e nessun'altra attuale: com'è andata, la prossima oppure riprendere questa.
export function cardSchedaConclusa(ctx, prog) {
  const id = `chiusa-${prog.id}-${prog.conclusa}`;
  return { id, node: h('div', { class: 'card hero' },
    cardHead('schede', 'Scheda conclusa', { tint: 't-gym', when: formatDate(prog.conclusa) }),
    h('h3', null, prog.name),
    h('p', { class: 'muted mt-1' }, 'Si è chiusa alla data che avevi scelto. Sedute e dati sono tutti qui.'),
    h('div', { class: 'row wrap gap-2 mt-3' },
      h('a', { class: 'btn primary', href: '#/schede/guidata' }, 'Prepara la prossima'),
      h('a', { class: 'btn gray', href: `#/schede/${prog.id}/resoconto` }, 'Com\'è andata'),
      h('button', { class: 'btn gray', onClick: async () => {
        await ctx.repo.setCurrentProgram(prog.id);
        const fine = dataChiusura(await ctx.repo.getProgram(prog.id));
        toast(fine ? `Ripresa: si chiude il ${formatDate(fine)}` : 'Ripresa, senza data di chiusura'); ctx.render();
      } }, 'Riprendi questa')),
    h('button', { class: 'btn plain sm mt-2 pl-0', onClick: async () => { await ctx.repo.dismissHint(id); ctx.render(); } }, 'Non ora')) };
}

// Fine del blocco, in Oggi: com'è andata e come preparare la scheda successiva. Si chiude e non ricompare per lo stesso blocco.
export function cardFineBlocco(ctx, prog, st) {
  const id = `blocco-${prog.id}-${st.inizio}`;
  return { id, node: h('div', { class: 'card hero' },
    cardHead('tendenza', 'Fine del blocco', { tint: 't-gym', when: prog.name }),
    h('h3', null, `Sono passate ${st.settimane} settimane`),
    h('p', { class: 'muted mt-1' }, 'Guarda com\'è andata e decidi se ripartire con questa scheda, cambiando poco, o prepararne un\'altra. Nulla cambia da solo.'),
    h('div', { class: 'row wrap gap-2 mt-3' },
      h('button', { class: 'btn primary', onClick: () => apriNuovoBlocco(ctx, prog.id) }, 'Nuovo blocco'),
      h('a', { class: 'btn gray', href: `#/schede/${prog.id}/resoconto` }, 'Com\'è andata'),
      h('a', { class: 'btn gray', href: '#/schede/guidata' }, 'Nuova scheda guidata'),
      h('a', { class: 'btn gray', href: '#/schede/claude' }, 'Chiedi a Claude')),
    h('button', { class: 'btn plain sm mt-2 pl-0', onClick: async () => { await ctx.repo.dismissHint(id); ctx.render(); } }, 'Continuo con questa scheda')) };
}
