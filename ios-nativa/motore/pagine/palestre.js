// «Oggi sono in un'altra palestra»: si dice che attrezzi ci sono, si vede che cosa cambia e si inizia. La scheda resta com'è (core/palestre.js).
import { adattaPalestra, LIBERO } from '../../../public/js/core/palestre.js';
import { ATTREZZI } from '../../../public/js/core/catalog.js';
import { nonProporre } from '../../../public/js/core/memoria.js';
import { sedutaPrevista } from '../../../public/js/core/pianificazione.js';
import { loadData } from '../../../public/js/ui/azioni.js';
import { dateStr } from '../../../public/js/core/dates.js';
import { uid } from '../../../public/js/core/ids.js';
import { miniatura } from '../vista/base.js';
import { scegliAlPosto } from './esercizi.js';
import { inizia } from './azioni.js';
import * as B from '../blocchi.js';

const VOCI = Object.entries(ATTREZZI).filter(([k]) => k !== LIBERO);
const NOME_MAX = 40;

export async function altraPalestra(ctx, occ, { attrezzi = null, senza = null } = {}) {
  const { repo } = ctx;
  const [data, esercizi] = await Promise.all([loadData(repo), repo.listExercises({ withArchived: true })]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const seduta = sedutaPrevista(data.programs, occ);
  if (!seduta?.exercises.length) return ctx.avviso('Questa seduta non ha esercizi.');
  const { profile: profilo, settings } = data;
  const salvate = settings.palestre || [];
  const miei = (profilo.attrezzatura || []).length ? profilo.attrezzatura.filter((k) => k !== LIBERO) : VOCI.map(([k]) => k);
  const esito = await ctx.foglio((c) => {
    const st = c.stato;
    st.a ??= attrezzi ? attrezzi.filter((k) => k !== LIBERO) : miei.filter((k) => !(senza || []).includes(k));
    st.scelte ??= {};
    const r = adattaPalestra({
      seduta,
      exMap,
      esercizi,
      attrezzi: st.a,
      evita: [...(profilo.eserciziEvitati || []), ...nonProporre(settings)],
      preferiti: settings.preferiti || [],
      scelte: st.scelte,
    });
    const metti = (x) => {
      Object.assign(st, x, { scelte: {} });
      c.render();
    };
    const via = async () => {
      if (!r.session.exercises.length) return c.avviso('Con questi attrezzi non resta nessun esercizio.');
      const nome = (st.nome || '').trim().slice(0, NOME_MAX);
      if (st.ricorda && nome)
        await repo.saveSettings({
          palestre: [...salvate.filter((x) => x.nome.toLowerCase() !== nome.toLowerCase()), { id: uid('pal'), nome, attrezzatura: st.a }],
        });
      return c.chiudi(r.session);
    };
    return {
      ...B.barra('Altra palestra', { etichetta: 'Inizia', salva: via }),
      blocchi: [
        salvate.length
          ? B.sezione(
              'Le tue palestre',
              {},
              B.chips(
                salvate.map((x) => [x.id, x.nome]),
                st.quale || null,
                (id) => {
                  const x = salvate.find((k) => k.id === id);
                  metti({ quale: id, a: [...x.attrezzatura], ricorda: false });
                },
                'Le tue palestre',
              ),
            )
          : null,
        B.sezione(
          "Che cosa c'è",
          { info: "Il corpo libero c'è sempre. Cambiano solo gli esercizi che con questi attrezzi non si possono fare." },
          B.chips(VOCI, st.a, (k) => metti({ quale: null, a: st.a.includes(k) ? st.a.filter((x) => x !== k) : [...st.a, k] }), 'Attrezzi che ci sono'),
        ),
        r.cambi.length
          ? B.sezione(
              'Che cosa cambia oggi',
              {},
              B.lista(
                r.cambi.map((x) => ({
                  id: x.peId,
                  mini: miniatura(x.a || x.da),
                  titolo: x.a ? x.a.name : x.da.name,
                  sotto: x.a ? `Al posto di ${x.da.name}. ${x.confronto}` : "Qui non si può fare e non c'è un sostituto: oggi si salta",
                  nome: x.a ? `${x.a.name}, al posto di ${x.da.name}. Tocca per scegliere un altro` : null,
                  azione: x.a
                    ? async () => {
                        const e = await scegliAlPosto(ctx, {
                          ex: x.da,
                          proposte: [x.a, ...x.altre],
                          escludi: r.session.exercises.map((pe) => pe.exerciseId).filter((id) => id !== x.a.id),
                        });
                        if (e) {
                          st.scelte[x.peId] = e.id;
                          c.render();
                        }
                      }
                    : null,
                })),
              ),
            )
          : B.avviso('spunta', "Con questi attrezzi la seduta si fa tutta com'è."),
        B.testo(
          r.cambi.length
            ? `${r.session.exercises.length - r.cambi.filter((x) => x.a).length} esercizi restano uguali. La scheda non cambia: vale solo per questa seduta.`
            : 'La scheda non cambia.',
        ),
        st.quale
          ? null
          : B.lista(
              B.interruttore('Ricorda questa palestra', !!st.ricorda, (v) => {
                st.ricorda = v;
                c.render();
              }),
              st.ricorda
                ? B.campo(
                    'Nome',
                    st.nome,
                    (v) => {
                      st.nome = v;
                    },
                    { segnaposto: "Per esempio: palestra dell'ufficio" },
                  )
                : null,
            ),
      ],
    };
  });
  return esito ? inizia(ctx, occ, occ.date > dateStr() ? dateStr() : occ.date, { alleggerita: () => esito, adattamento: 'palestra' }) : null;
}

export const righePalestre = (ctx, settings) =>
  (settings.palestre || []).map((x) => ({
    id: x.id,
    titolo: x.nome,
    sotto:
      x.attrezzatura
        .map((k) => ATTREZZI[k])
        .filter(Boolean)
        .join(', ') || 'Solo corpo libero',
    comando2: {
      etichetta: 'Togli',
      nome: `Togli ${x.nome}`,
      azione: async () => {
        await ctx.repo.saveSettings({ palestre: settings.palestre.filter((k) => k.id !== x.id) });
        ctx.avviso('Palestra tolta', { fn: () => ctx.repo.saveSettings({ palestre: settings.palestre }) });
        ctx.render();
      },
    },
  }));
