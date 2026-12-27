// «Obiettivo di oggi» sopra i campi della serie in corso: una riga, si applica con un tocco (core/obiettivoSerie.js).
import { h } from './dom.js';
import { icon } from './kit.js';
import { kgFmt } from '../core/calc.js';
import { obiettivoAttuale, applicaObiettivo, prefissoObiettivo, suffissoObiettivo } from '../core/obiettivoSerie.js';

export const testoSerie = (kg, reps) => [reps ? `${reps} rip` : null, kg ? `${kgFmt(kg)} kg` : null].filter(Boolean).join(' · ');

// `righe`: le righe di lavoro non ancora fatte dell'esercizio. `correzione`: ciò che dice la prima serie di oggi (core/correzioneSerie.js),
// prende il posto dell'obiettivo. Restituisce null se non c'è niente da dire.
export function rigaObiettivo({ entry, righe, applica, rispondi, spiega, correzione = null, spiegaCorrezione = null }) {
  const c = entry.caricoProposto;
  if (entry.correzione) return h('div', { class: 'obiettivo row gap-2' }, h('span', { class: 'k' }, 'Solo per oggi'), h('span', { class: 'v num' }, `${kgFmt(entry.correzione.a)} kg`));
  const modifica = correzione ? applicaObiettivo(correzione, righe).modificabili : [];
  if (modifica.length) {
    const testo = testoSerie(correzione.kg, correzione.reps);
    return h('div', { class: 'obiettivo row gap-2' }, h('span', { class: 'k' }, 'Prossime serie'),
      h('button', { class: 'chip proposta-obiettivo', 'aria-label': `Prossime serie di oggi: ${testo}. Applica alle serie da fare`, onClick: () => applica(correzione, modifica) }, testo),
      h('div', { class: 'grow' }), h('button', { class: 'btn sm plain pr-0 perche', onClick: () => spiegaCorrezione(correzione) }, 'Perché?'));
  }
  if (!c) return null;
  const perche = h('button', { class: 'btn sm plain pr-0 perche', onClick: () => spiega(entry) }, 'Perché?');
  const margine = c.decisione?.margine;
  if (margine && !c.margineRisposta) {
    return h('div', { class: 'obiettivo' },
      h('div', { class: 'row between gap-2' }, h('span', { class: 'foot' }, `A ${kgFmt(margine.da)} kg: quante ripetizioni avevi ancora?`), perche),
      h('div', { class: 'chips wrap margine', role: 'group', 'aria-label': 'Ripetizioni che avanzavano' },
        [[0, '0'], [1, '1'], [2, '2'], [3, '3 o più']].map(([v, l]) => h('button', { class: 'chip', onClick: () => rispondi(v) }, l))));
  }
  const o = obiettivoAttuale(c);
  if (!o) return null;
  // «Prima volta» serve finché non c'è un carico: poi la frase non dice più nulla
  if (o.tipo === 'prima') return h('div', { class: 'obiettivo prima', hidden: righe.some((r) => r.load > 0) }, h('p', { class: 'foot' }, o.motivo));
  const serie = testoSerie(o.kg, o.reps);
  if (!serie) return null;
  const testo = serie + suffissoObiettivo(o);
  const { modificabili, gia } = applicaObiettivo(o, righe);
  const prefisso = prefissoObiettivo(o);
  const applicato = c.applicatoAt && c.applicato === o.kg && gia;
  return h('div', { class: 'obiettivo row gap-2' },
    h('span', { class: 'k' }, 'Obiettivo'),
    modificabili.length
      ? h('button', { class: 'chip proposta-obiettivo', 'aria-label': `Obiettivo di oggi: ${prefisso}${testo}. Applica alle serie da fare`, onClick: () => applica(o, modificabili) }, prefisso + testo)
      : applicato ? h('span', { class: 'tag' }, `${kgFmt(o.kg)} kg applicato`)
        : h('span', { class: 'v num' }, testo, gia ? h('span', { class: 'gia', 'aria-label': ' (già impostato)' }, icon('spunta')) : null),
    h('div', { class: 'grow' }),
    perche);
}
