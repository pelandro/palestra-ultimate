// Le prossime settimane viste insieme (core/orizzonte.js): la proposta di una settimana con una gara e lo scambio dopo una seduta saltata.
// Stesse regole e stessi testi della PWA (public/js/ui/orizzonte.js). Niente si applica senza un tocco e tutto si annulla.
import { orizzonte, argomenti, percheSettimana, conseguenzeSalto } from '../../../public/js/core/orizzonte.js';
import { TIPI_EVENTO } from '../../../public/js/core/eventi.js';
import { dateStr, formatDate, isoWeekday, GIORNI_NOMI, capitalize } from '../../../public/js/core/dates.js';
import { loadData } from '../../../public/js/ui/azioni.js';
import { unisci } from '../vista/base.js';
import { settimanaDiversa } from './azioni.js';
import * as B from '../blocchi.js';

const carica = async (repo) => {
  const [data, es] = await Promise.all([loadData(repo), repo.listExercises({ withArchived: true })]);
  return argomenti(data, new Map(es.map((e) => [e.id, e])), dateStr());
};
const giorno = (d) => capitalize(GIORNI_NOMI[isoWeekday(d) - 1]);
const riga = (ctx, s) => ({
  id: `settimana-${s.inizio}`,
  icona: s.gara ? TIPI_EVENTO[s.gara.tipo].icona : 'calendario',
  tinta: s.gara ? s.gara.tipo : 'gym',
  titolo: s.titolo,
  sotto: s.testo,
  azione: () => (s.piano ? apriPiano(ctx, s) : ctx.vai(`#/calendario/settimana/${s.inizio}`)),
});

// Nel Calendario: tre righe, solo se nelle prossime settimane c'è qualcosa di diverso dal solito.
export const sezioneSettimane = (ctx, xs) =>
  xs.some((s) => s.gara || s.modificata)
    ? B.sezione(
        'Le prossime settimane',
        { info: 'Gare, campo e palestra visti insieme. Dove cambiare qualcosa ha senso, un tocco mostra la proposta: si applica solo se vuoi.' },
        B.lista(xs.map((s) => riga(ctx, s))),
      )
    : null;

// Nella pagina di un torneo o di una partita: che cosa cambierebbe in palestra.
export async function sezioneGara(ctx, evento) {
  const xs = orizzonte(await carica(ctx.repo)).filter((s) => s.piano && s.gara?.id === evento.id);
  return xs.length ? B.sezione('In palestra', {}, B.lista(xs.map((s) => riga(ctx, s)))) : null;
}

export const apriPiano = (ctx, s) =>
  ctx
    .foglio((c) => {
      const { piano } = s;
      const perche = percheSettimana(s);
      return {
        ...B.barra(s.titolo, {
          etichetta: piano.tipo === 'sposta' ? 'Sposta' : 'Applica',
          salva: async () => {
            let annulla;
            if (piano.tipo === 'sposta') {
              const rec = await c.repo.moveOccurrence(piano.occ, piano.date);
              annulla = () => ctx.repo.cancelWorkout(rec.id);
            } else ({ annulla } = await c.repo.applicaFoglio(piano.foglio));
            c.chiudi(true);
            ctx.avviso(piano.tipo === 'sposta' ? `Spostata a ${formatDate(piano.date)}` : "Settimana modificata. La scheda resta com'è.", { fn: annulla });
          },
        }),
        blocchi: [
          B.testo(`«${s.gara.nome}», ${formatDate(s.gara.date, { weekday: true })}`, 'secondario'),
          piano.passi
            ? B.sezione(
                'I giorni',
                {},
                B.lista(
                  piano.passi.map((x) => ({
                    titolo: `${giorno(x.data)} · ${x.riposo ? 'Riposo' : x.nome}`,
                    sotto: x.riposo ? null : unisci(x.gambe ? 'gambe' : null, x.extra ? 'non è tra i tuoi giorni' : null) || null,
                    valore: x.riposo ? null : `${x.minuti} min`,
                  })),
                ),
              )
            : B.scheda(B.testo(piano.testo, 'corpo')),
          piano.cambi ? B.sezione('Che cosa cambia', {}, B.scheda(B.punti(piano.cambi))) : null,
          B.sezione('Perché', {}, B.scheda(B.testo(perche.testo, 'secondario'), B.testo(`Affidabilità: ${perche.affidabilita}.`))),
          B.lista({ icona: 'regola', titolo: 'Scelgo io i giorni', azione: () => c.chiudi((x) => settimanaDiversa(x)) }),
          B.testo('Vale solo per questa settimana: la scheda non cambia.'),
        ],
      };
    })
    .then((f) => (typeof f === 'function' ? f(ctx) : f));

// Dopo «Segna come saltata»: che cosa resta scoperto e, se c'è uno scambio sensato, la domanda. Altrimenti basta una riga.
export async function dopoSalto(ctx, occ, rec, motivo) {
  const annullaSalto = { fn: () => ctx.repo.cancelWorkout(rec.id) };
  const r = conseguenzeSalto({ ...(await carica(ctx.repo)), occ, motivo });
  if (!r.scambi.length) return ctx.avviso(`Seduta saltata. ${r.testo}`.trim(), annullaSalto);
  return ctx
    .foglio((c) => ({
      ...B.barra('Seduta saltata', {
        annulla: 'Va bene così',
        etichetta: 'Scambia',
        salva: async () => {
          const { annulla } = await c.repo.applicaFoglio(r.foglio);
          c.chiudi(true);
          ctx.avviso('Scambio fatto, solo per questa settimana', { fn: annulla });
        },
      }),
      blocchi: [
        B.testo(`${r.testo} Vuoi rimediare con uno scambio?`, 'corpo'),
        B.lista(
          r.scambi.map((x) => ({
            icona: 'scambia',
            tinta: 'gym',
            titolo: `${x.entra} ${x.sets}×`,
            sotto: `${giorno(x.date)}, «${x.seduta}»: al posto di ${x.esce}`,
          })),
        ),
        B.testo(
          `Le serie non aumentano e la scheda non cambia.${r.restano.length ? ' Il resto torna con la prossima seduta.' : ''} Va bene anche non fare nulla: una settimana diversa non ti fa perdere quello che hai costruito.`,
        ),
      ],
    }))
    .then((fatto) => {
      if (!fatto) ctx.avviso('Va bene così: nessun recupero', annullaSalto);
    });
}
