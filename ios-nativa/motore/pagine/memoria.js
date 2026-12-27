// «Preferenze imparate» (0.66): che cosa l'app non propone più, perché, e come tornare indietro; sotto, gli esercizi che con te salgono.
import { elencoPreferenze, preferenzeAttive, rispostaEsercizi, chiaviAccettate, AVVISO_PREFERENZA } from '../../../public/js/core/memoria.js';
import { formatDate, dateStr } from '../../../public/js/core/dates.js';
import { unisci, miniatura } from '../vista/base.js';
import * as B from '../blocchi.js';

export function rigaPreferenze(ctx, settings) {
  const n = preferenzeAttive(settings).size;
  return {
    id: 'preferenze',
    icona: 'lampadina',
    titolo: 'Preferenze imparate',
    sotto: n ? null : 'Nessuna, per ora',
    valore: n ? String(n) : null,
    azione: () => apriPreferenze(ctx).then(ctx.render),
  };
}

export const apriPreferenze = (ctx) =>
  ctx.foglio(async (c) => {
    const { repo } = ctx;
    const [settings, esercizi, workouts] = await Promise.all([repo.getSettings(), repo.listExercises({ withArchived: true }), repo.listWorkouts()]);
    const exMap = new Map(esercizi.map((e) => [e.id, e]));
    const voci = elencoPreferenze(settings, exMap);
    const salgono = [...rispostaEsercizi({ workouts, exMap, oggi: dateStr() })].filter(([, r]) => r.esito === 'bene');
    const togli = (x) => async () => {
      await repo.dimenticaPreferenze([x.k]);
      ctx.avviso('Tolta: può tornare tra le proposte');
      return c.render();
    };
    return {
      ...B.barra('Preferenze imparate'),
      blocchi: [
        B.sezione(
          'Non te lo propongo',
          {
            info: [
              'Lo stesso cambio rifiutato tre volte, in giorni diversi, non torna. Se scrivi che un esercizio non ti piace vale subito.',
              'Valgono solo per le proposte: tu puoi sempre scegliere quello che vuoi. Gli avvisi su un calo, un fastidio, la stanchezza o una gara restano.',
            ],
          },
          voci.length
            ? B.lista(
                voci.map((x) => ({
                  id: x.k,
                  titolo: x.titolo,
                  sotto: unisci(x.sotto, `dal ${formatDate(x.dal)}`),
                  comando2: { etichetta: 'Togli', nome: `Togli «${x.titolo}»`, azione: togli(x) },
                })),
              )
            : B.testo('Nessuna, per ora. Nascono da ciò che rifiuti più volte.', 'secondario'),
        ),
        salgono.length
          ? B.sezione(
              'Con te sono già saliti',
              {
                info: "Nell'ultimo anno sono migliorati in almeno due periodi separati. Quando prepari una scheda, a parità di scopo, vengono prima. Non è una garanzia: la risposta a un esercizio si ripete solo in parte.",
              },
              B.lista(
                salgono.map(([id, r]) => ({ id, mini: miniatura(exMap.get(id)), titolo: exMap.get(id).name, sotto: `${r.saliti} periodi su ${r.periodi}` })),
              ),
            )
          : null,
      ],
    };
  });

// Registra ciò che l'utente ha accettato (le `variazioni` applicate a `version`) e rifiutato. Restituisce { nota, annulla }: la frase da aggiungere
// all'avviso se è nata una preferenza, e come tornare a prima.
export async function ricorda(ctx, { version = null, variazioni = [], rifiutate = [], nonPiace = null }) {
  const diChi = (peId) => version?.sessions.flatMap((s) => s.exercises).find((x) => x.id === peId)?.exerciseId;
  const { nuove, annulla } = await ctx.repo.registraScelte({
    accettate: chiaviAccettate(variazioni, diChi),
    rifiutate,
    nonPiace: nonPiace ? `nuovo:${nonPiace}` : null,
  });
  return { nota: nuove.length ? AVVISO_PREFERENZA : '', annulla };
}
