// «Sono fermo»: malattia, viaggio, infortunio (core/fermo.js). In quei giorni non c'è niente di previsto e niente risulta saltato; quando si
// riprende, dopo una pausa lunga si apre la settimana di rientro che c'è già.
import { MOTIVI_FERMO, erroreFermo, fermoIl, riprendi } from '../../../public/js/core/fermo.js';
import { dateStr, addDays, formatDate } from '../../../public/js/core/dates.js';
import { isCounted } from '../../../public/js/core/calc.js';
import { statoRientro } from '../../../public/js/core/settimana.js';
import { uid } from '../../../public/js/core/ids.js';
import { settimanaDiversa } from './azioni.js';
import * as B from '../blocchi.js';

export const periodo = (x) => (x.al ? `dal ${formatDate(x.dal)} al ${formatDate(x.al)}` : `dal ${formatDate(x.dal)}`);

export async function sonoFermo(ctx, { motivo = null, al = '' } = {}) {
  const oggi = dateStr();
  const prima = (await ctx.repo.getSettings()).ferme || [];
  // se oggi ci si è già allenati la pausa comincia domani: quella seduta era prevista e resta svolta
  const dal = (await ctx.repo.listWorkouts()).some((w) => w.date === oggi && isCounted(w)) ? addDays(oggi, 1) : oggi;
  return ctx.foglio(
    (c) => {
      const st = c.stato;
      st.dal ??= dal;
      st.al ??= al;
      if (st.m === undefined) st.m = motivo;
      return {
        ...B.barra('Sono fermo', {
          salva: async () => {
            const x = { id: uid('fermo'), dal: st.dal, al: st.al || '', motivo: st.m || 'altro' };
            st.err = erroreFermo(x, prima);
            if (st.err) return c.render();
            await c.repo.saveSettings({ ferme: [...prima, x] });
            c.chiudi(x);
            return ctx.avviso('Pausa salvata', { fn: () => ctx.repo.saveSettings({ ferme: prima }) });
          },
        }),
        blocchi: [
          B.testo(
            "In questi giorni l'app non prevede sedute né allenamenti di campo. Non risultano saltati e non si recuperano; la scheda resta com'è.",
            'secondario',
          ),
          B.sezione(
            'Perché',
            {},
            B.chips(
              Object.entries(MOTIVI_FERMO),
              st.m,
              (v) => {
                st.m = st.m === v ? null : v;
                c.render();
              },
              'Motivo della pausa',
            ),
          ),
          B.lista(
            B.data('Dal', st.dal, (v) => {
              st.dal = v;
            }),
            B.data(
              'Al (se lo sai)',
              st.al,
              (v) => {
                st.al = v;
              },
              { facoltativa: true },
            ),
          ),
          B.testo('Senza una data di fine riprendi con un tocco da Oggi.'),
          ['infortunio', 'malattia'].includes(st.m)
            ? B.testo("L'app non sa che cosa hai e non può dirti quando riprendere: per quello chiedi a un medico o a chi ti segue.")
            : null,
          B.errore(st.err),
        ],
      };
    },
    {},
    { misura: 'media' },
  );
}

export async function riprendo(ctx) {
  const oggi = dateStr();
  const prima = (await ctx.repo.getSettings()).ferme || [];
  const x = fermoIl(prima, oggi);
  if (!x) return ctx.render();
  await ctx.repo.saveSettings({ ferme: riprendi(prima, x.id, oggi) });
  ctx.avviso('Pausa finita', { fn: () => ctx.repo.saveSettings({ ferme: prima }) });
  // dopo una pausa lunga: due settimane più leggere, da confermare (core/settimana.js)
  return statoRientro(await ctx.repo.listWorkouts(), oggi).rientro ? settimanaDiversa(ctx) : ctx.render();
}

export const menuFermo = (ctx, x) =>
  ctx.scegli(
    `${MOTIVI_FERMO[x.motivo] || 'Pausa'} ${periodo(x)}`,
    [
      fermoIl([x], dateStr()) ? { etichetta: 'Riprendo oggi', icona: 'play', fn: () => riprendo(ctx) } : null,
      { etichetta: 'Togli questa pausa', icona: 'cestino', fn: () => togliFermo(ctx, x) },
    ].filter(Boolean),
    'In questi giorni non è previsto niente e niente risulta saltato.',
  );

export async function togliFermo(ctx, x) {
  const prima = (await ctx.repo.getSettings()).ferme || [];
  await ctx.repo.saveSettings({ ferme: prima.filter((k) => k.id !== x.id) });
  ctx.avviso('Pausa tolta', { fn: () => ctx.repo.saveSettings({ ferme: prima }) });
  return ctx.render();
}
