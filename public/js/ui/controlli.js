// Elenco dei controlli di qualità di una scheda (core/qualitaProgramma.js): livello con colore E forma (icona ed etichetta),
// perché, fonte, soluzione concreta e, se la scheda è salvata, «Ignora» con un motivo (si ripristina dall'elenco degli ignorati).
import { h, icon, openSheet, sheetBar, toast } from './kit.js';
import { LIVELLI_CONTROLLO, AREE, riassuntoControlli } from '../core/qualitaProgramma.js';
import { p } from '../core/parametri.js';

const STILE = {
  importante: { icona: 'attenzione', classe: 'danger' },
  avviso: { icona: 'attenzione', classe: 'warn' },
  suggerimento: { icona: 'info', classe: 'info' },
};

function riga(c, { onIgnora, onRipristina }) {
  const st = STILE[c.livello] || STILE.suggerimento;
  const dettagli = [
    c.perche ? h('p', { class: 'foot mt-1' }, c.perche) : null,
    c.soluzione ? h('p', { class: 'foot mt-1' }, h('b', null, 'Cosa fare: '), c.soluzione) : null,
    c.voluto ? h('p', { class: 'foot mt-1' }, c.voluto) : null,
    c.affidabilita ? h('p', { class: 'fs-cap mt-1 muted' }, `Da dove viene: ${c.affidabilita}`) : null,
    c.ignorato ? h('p', { class: 'foot mt-1' }, h('b', null, 'Ignorato: '), c.ignorato.motivo) : null,
  ];
  const azione = c.ignorato
    ? (onRipristina ? h('button', { class: 'btn sm gray mt-2', onClick: () => onRipristina(c) }, 'Ripristina') : null)
    : (onIgnora ? h('button', { class: 'btn sm plain mt-2 pl-0', onClick: () => onIgnora(c) }, 'Ignora…') : null);
  return h('div', { class: `notice ${c.ignorato ? '' : st.classe}`, role: 'group', 'aria-label': `${LIVELLI_CONTROLLO[c.livello] || ''}: ${c.testo}` },
    icon(c.ignorato ? 'spunta' : st.icona),
    h('div', { class: 'grow' },
      h('div', { class: 'fs-cap fw-6' }, `${LIVELLI_CONTROLLO[c.livello] || 'Nota'} · ${AREE[c.area] || 'Scheda'}`),
      h('div', { class: 'fw-6' }, c.testo),
      ...dettagli, azione));
}

// Pannello per scrivere il motivo: senza motivo non si ignora (così resta traccia del perché).
export function chiediMotivo(c) {
  return new Promise((resolve) => {
    openSheet((close) => {
      const minimo = p('variazione.motivoMinCaratteri');
      const err = h('p', { class: 'ferr', role: 'alert', hidden: true });
      const ta = h('textarea', { 'aria-label': 'Motivo', placeholder: 'Per esempio: voluto, scheda solo per la parte alta' });
      const ok = () => {
        const t = ta.value.trim();
        if (t.length < minimo) { err.textContent = `Scrivi il motivo (almeno ${minimo} caratteri).`; err.hidden = false; return; }
        close(); resolve(t);
      };
      return h('div', null, sheetBar('Ignora il controllo', { onDone: ok, doneLabel: 'Ignora', onCancel: () => { close(); resolve(null); } }),
        h('p', { class: 'foot' }, c.testo),
        h('label', { class: 'field mt-3' }, h('span', null, 'Perché lo ignori?'), ta), err,
        h('p', { class: 'foot mt-2' }, 'Il controllo resta nell\'elenco degli ignorati, con il motivo: puoi ripristinarlo quando vuoi.'));
    }, { label: 'Ignora il controllo', onClose: () => resolve(null) });
  });
}

// `controlli`: da controlliProgramma. `programId` + `repo`: se c'è, si può ignorare e ripristinare (e poi `aggiorna()`).
export function elencoControlli(controlli, { repo = null, programId = null, aggiorna = null } = {}) {
  const puo = !!(repo && programId);
  const onIgnora = puo ? async (c) => {
    const motivo = await chiediMotivo(c);
    if (!motivo) return;
    try { await repo.ignoraControllo(programId, c.id, motivo); toast('Controllo ignorato', { action: { label: 'Annulla', fn: async () => { await repo.ignoraControllo(programId, c.id, null); aggiorna?.(); } } }); aggiorna?.(); } catch { toast('Non riesco a salvare: riprova'); }
  } : null;
  const onRipristina = puo ? async (c) => { try { await repo.ignoraControllo(programId, c.id, null); toast('Controllo ripristinato'); aggiorna?.(); } catch { toast('Non riesco a salvare: riprova'); } } : null;
  const attivi = controlli.filter((c) => !c.ignorato);
  const ignorati = controlli.filter((c) => c.ignorato);
  const r = riassuntoControlli(controlli);
  const conteggio = Object.entries(r).filter(([, n]) => n).map(([l, n]) => `${n} ${LIVELLI_CONTROLLO[l].toLowerCase()}`).join(' · ');
  return h('div', null,
    attivi.length ? h('p', { class: 'foot mb-2' }, conteggio) : h('p', { class: 'foot' }, 'Nessuna incongruenza nei controlli disponibili.'),
    ...attivi.map((c) => riga(c, { onIgnora, onRipristina })),
    ignorati.length ? h('details', { class: 'chart-data' }, h('summary', null, `Controlli ignorati (${ignorati.length})`), ...ignorati.map((c) => riga(c, { onIgnora, onRipristina }))) : null);
}
