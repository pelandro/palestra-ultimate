// I campi del profilo come controlli nativi: gli stessi nel Profilo e nella creazione guidata.
import { PRIORITA, PRIORITA_MAX } from '../../../public/js/core/profile.js';
import { ATTREZZI } from '../../../public/js/core/catalog.js';
import { GIORNI_BREVI, GIORNI_NOMI, nomeMese } from '../../../public/js/core/dates.js';
import { scegliEsercizio } from './esercizi.js';
import * as B from '../blocchi.js';

const alterna = (l, v) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
const ordinati = (l) => [...l].sort((a, b) => a - b);

// Scelta multipla con un massimo: oltre il massimo non si aggiunge, e lo si dice.
const multipla = (ctx, titolo, voci, scelti, max, metti) =>
  B.sezione(
    titolo,
    {},
    B.chips(
      Object.entries(voci),
      scelti,
      (v) => (max && !scelti.includes(v) && scelti.length >= max ? ctx.avviso(`Al massimo ${max}: togline prima una.`) : metti(alterna(scelti, v))),
      titolo,
    ),
  );

export const multi = multipla;
export const settimana = (titolo, scelti, metti, note = {}) =>
  B.sezione(
    titolo,
    {},
    B.giorni(
      GIORNI_BREVI.map((g, i) => [i + 1, g, null, `${GIORNI_NOMI[i]}${note[i + 1] ? ` (${note[i + 1]})` : ''}`]),
      scelti,
      (v) => metti(ordinati(alterna(scelti, v))),
      titolo,
    ),
    Object.keys(note).length
      ? B.testo(
          Object.entries(raggruppa(note))
            .map(([n, l]) => `${n}: ${l.map(([d]) => GIORNI_NOMI[d - 1].slice(0, 3)).join(', ')}`)
            .join(' · '),
        )
      : null,
  );
const raggruppa = (note) =>
  Object.entries(note).reduce((o, x) => {
    (o[x[1]] ||= []).push(x);
    return o;
  }, {});
export const mesi = (titolo, scelti, metti) =>
  B.sezione(
    titolo,
    {},
    B.chips(
      Array.from({ length: 12 }, (_, i) => [i + 1, nomeMese(i).slice(0, 3)]),
      scelti,
      (v) => metti(ordinati(alterna(scelti, v))),
      titolo,
    ),
  );
export const eserciziScelti = (ctx, titolo, { ids, max = 40, scelta = 'Esercizio da evitare', nomi }, metti) =>
  B.sezione(
    titolo,
    {},
    B.lista(
      ids.map((id) => ({
        id,
        titolo: nomi.get(id)?.name || id,
        comando2: { icona: 'chiudi', nome: `Togli ${nomi.get(id)?.name || id}`, azione: () => metti(ids.filter((x) => x !== id)) },
      })),
      ids.length >= max
        ? null
        : {
            id: 'piu',
            icona: 'piu',
            titolo: 'Aggiungi esercizio',
            freccia: false,
            azione: async () => {
              const e = await scegliEsercizio(ctx, { titolo: scelta, escludi: ids });
              if (e) {
                nomi.set(e.id, e);
                metti([...ids, e.id]);
              }
            },
          },
    ),
  );

// Un gruppo di PROFILE_FIELDS: i campi brevi di seguito stanno nella stessa lista.
export function gruppo(ctx, campi, { valori, metti, errori = {}, nomi }) {
  const out = [];
  let righe = [];
  const chiudi = () => {
    if (righe.length) {
      out.push(B.lista(righe));
      righe = [];
    }
  };
  for (const f of campi) {
    const v = valori[f.key];
    const dai = (x) => metti(f.key, x, true);
    const err = errori[f.key] || null;
    if (f.type === 'select')
      righe.push({
        ...B.scelta(
          f.label,
          f.options.map((o) => [o, o || 'Non indicato']),
          v || '',
          dai,
        ),
        id: f.key,
        errore: err,
      });
    else if (f.type === 'number')
      righe.push({
        ...B.campo(f.label, v === '' || v == null ? '' : String(v).replace('.', ','), (x) => metti(f.key, x), {
          segnaposto: '—',
          genere: f.int ? 'intero' : 'decimale',
        }),
        id: f.key,
        unita: f.unit,
        errore: err,
      });
    else if (f.type === 'text') righe.push({ ...B.campo(f.label, v, (x) => metti(f.key, x), { segnaposto: 'Facoltativo' }), id: f.key, errore: err });
    else {
      chiudi();
      if (f.type === 'textarea')
        out.push(
          B.sezione(
            f.label,
            {},
            B.nota(v, (x) => metti(f.key, x), { segnaposto: f.hint || 'Facoltativo', righe: 3, nome: f.label }),
          ),
        );
      if (f.type === 'priorities') out.push(multipla(ctx, f.label, PRIORITA, v || [], PRIORITA_MAX, dai));
      if (f.type === 'multi') out.push(multipla(ctx, f.label, f.options, v || [], f.max, dai));
      if (f.type === 'equipment') out.push(multipla(ctx, f.label, ATTREZZI, v || [], 0, dai));
      if (f.type === 'weekdays') out.push(settimana(f.label, v || [], dai));
      if (f.type === 'months') out.push(mesi(f.label, v || [], dai));
      if (f.type === 'exercises') out.push(eserciziScelti(ctx, f.label, { ids: v || [], max: f.max, scelta: f.titoloScelta, nomi }, dai));
      if (err) out.push(B.errore(err));
      if (f.hint && f.type !== 'textarea') out.push(B.testo(f.hint));
    }
    if (f.hint && ['select', 'number', 'text'].includes(f.type)) {
      chiudi();
      out.push(B.testo(f.hint));
    }
  }
  chiudi();
  return out;
}
