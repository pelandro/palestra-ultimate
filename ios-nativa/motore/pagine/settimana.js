// «La tua settimana» (0.73): che cosa hai fatto, che cosa è cambiato, l'unica proposta per la prossima. Si apre da Oggi (domenica sera o
// lunedì) e dalla settimana nel Calendario. La proposta è quella che Oggi mostrerebbe comunque: qui non ne nasce una seconda.
import { riepilogoSettimana, fraseCambi, idRiepilogo, settimanaDaRiassumere } from '../../../public/js/core/riepilogoSettimana.js';
import { dateStr, addDays, weekStart, formatRange, formatDate, isoWeekday, GIORNI_NOMI, capitalize } from '../../../public/js/core/dates.js';
import { TIPI_EVENTO } from '../../../public/js/core/eventi.js';
import { loadData, planFor } from '../../../public/js/ui/azioni.js';
import { oggi as datiOggi } from '../vista/oggi.js';
import { miniatura } from '../vista/base.js';
import { azione } from './oggi.js';
import { ricorda } from './memoria.js';
import * as B from '../blocchi.js';

const quanti = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
const eProposta = (s) => /^(scheda:|piano:|momento)/.test(s.id);

export async function settimana(ctx, { data: d0 }) {
  const { repo, stato: st } = ctx;
  const oggi = dateStr();
  const lunedi = weekStart(d0 || oggi);
  const al = addDays(lunedi, 6);
  const [data, esercizi] = await Promise.all([loadData(repo), repo.listExercises({ withArchived: true })]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const r = riepilogoSettimana({
    lunedi,
    oggi,
    previste: planFor(data, lunedi, al, oggi).items,
    workouts: data.workouts,
    events: data.events,
    programs: data.programs,
    exMap,
  });
  const testa = { titolo: 'La tua settimana', sotto: formatRange(lunedi, al), tono: 'gym' };
  if (r.vuota)
    return {
      ...testa,
      blocchi: [
        B.vuoto(
          'calendario',
          'Niente di registrato',
          'In questa settimana non ci sono sedute né attività svolte. Una settimana così non cancella il lavoro fatto prima.',
        ),
      ],
    };
  const s = r.sedute;
  const mostra = st.tutti ? r.esercizi : r.esercizi.slice(0, 5);
  const blocchi = [
    B.misure(
      B.misura('Palestra', `${s.svolte}${s.previste ? `/${s.previste}` : ''}`, null, 'gym'),
      s.serie ? B.misura('Serie', String(s.serie), null, 'volume') : null,
      s.minuti ? B.misura('Tempo', String(s.minuti), 'min', 'tempo') : null,
    ),
    r.attivita.length
      ? B.lista(
          r.attivita.map((a) => ({
            id: a.tipo,
            icona: TIPI_EVENTO[a.tipo]?.icona || 'stella',
            tinta: TIPI_EVENTO[a.tipo]?.colore || 'altro',
            titolo: TIPI_EVENTO[a.tipo]?.label || 'Attività',
            valore: String(a.n),
          })),
        )
      : null,
    s.saltate
      ? B.testo(
          `${quanti(s.saltate, 'seduta saltata', 'sedute saltate')}: non serve recuperarl${s.saltate === 1 ? 'a' : 'e'}, si riparte dalla prossima.`,
          'secondario',
        )
      : null,
    B.sezione(
      'Che cosa è cambiato',
      {
        info: [
          "Per ogni esercizio l'ultima volta di questa settimana è messa accanto all'ultima di prima, con la stessa misura.",
          "Una settimana sola dice poco: una differenza piccola può essere solo la giornata. L'andamento vero è in Progressi.",
        ],
      },
      r.esercizi.length
        ? [
            B.testo(fraseCambi(r.conti), 'corpo'),
            B.lista(
              mostra.map((x) => ({
                id: x.id,
                mini: miniatura(exMap.get(x.id)),
                titolo: x.nome,
                sotto: x.testo,
                delta: { testo: x.delta, verso: x.verso > 0 ? 'su' : x.verso < 0 ? 'giu' : 'pari' },
                azione: () => ctx.vai(`#/progressi/esercizio/${x.id}`),
              })),
              r.esercizi.length > mostra.length
                ? {
                    id: 'tutti',
                    titolo: 'Tutti gli esercizi',
                    valore: String(r.esercizi.length),
                    azione: () => {
                      st.tutti = true;
                      ctx.render();
                    },
                  }
                : null,
            ),
          ]
        : B.testo('Nessun esercizio da confrontare: serve almeno una seduta prima di questa settimana.', 'secondario'),
      r.scheda.length ? B.scheda(B.testo('Nella scheda', 'forte'), B.punti(r.scheda.map((x) => x.testo))) : null,
    ),
  ];
  // la prossima settimana si guarda solo se è davvero la prossima, non riaprendo una settimana di mesi fa
  const questa = lunedi === weekStart(oggi);
  const appenaFinita = lunedi === addDays(weekStart(oggi), -7) && isoWeekday(oggi) === 1;
  if (questa || appenaFinita) {
    const dal = addDays(lunedi, 7);
    const prossime = planFor(data, dal, addDays(dal, 6), oggi).items.filter((o) => o.status !== 'spostata');
    const p = (await datiOggi(repo, {})).suggerimenti.find(eProposta);
    const no = async () => {
      await repo.dismissHint(p.id);
      if (p.rifiuto) {
        const { nota, annulla } = await ricorda(ctx, { rifiutate: [p.rifiuto] });
        if (nota) ctx.avviso(nota, { fn: annulla });
      }
      ctx.render();
    };
    blocchi.push(
      B.sezione(
        appenaFinita ? 'Questa settimana' : 'La prossima settimana',
        {},
        p
          ? {
              tipo: 'suggerimento',
              id: p.id,
              attenzione: p.attenzione,
              titolo: p.titolo,
              testo: p.testo,
              info: [p.perche, p.incertezza ? `Incertezza: ${p.incertezza}.` : null].filter(Boolean),
              bottoni: p.azioni.map((a) => ({ etichetta: a.etichetta, azione: azione(ctx, a.azione) })),
              chiudi: no,
            }
          : B.testo(
              data.programs.some((x) => x.isCurrent && !x.archived)
                ? "Niente da cambiare: la scheda va avanti com'è."
                : 'Non hai una scheda attuale: puoi prepararne una da Schede.',
              'corpo',
            ),
        prossime.length
          ? B.lista(
              prossime.map((o) => ({
                id: o.key,
                icona: 'schede',
                tinta: 'gym',
                titolo: o.sessionName,
                sotto: `${capitalize(GIORNI_NOMI[isoWeekday(o.date) - 1])} ${formatDate(o.date)}`,
              })),
            )
          : null,
      ),
    );
  }
  return { ...testa, blocchi };
}

// La riga in Oggi: solo la domenica a cose fatte o il lunedì, solo se c'è qualcosa da raccontare, e un tocco la toglie.
export async function rigaRiepilogo(ctx, settings, daFareOggi) {
  if (settings.riepilogoSettimana === false) return null;
  const lunedi = settimanaDaRiassumere({ oggi: dateStr(), daFareOggi });
  const id = lunedi && idRiepilogo(lunedi);
  if (!id || (settings.dismissedHints || []).includes(id)) return null;
  const al = addDays(lunedi, 6);
  const [ws, evs] = await Promise.all([ctx.repo.listWorkouts(), ctx.repo.listEvents()]);
  const r = riepilogoSettimana({ lunedi, oggi: dateStr(), workouts: ws, events: evs, exMap: new Map() });
  if (r.vuota) return null;
  return {
    id,
    icona: 'calendario',
    tinta: 'gym',
    titolo: 'La tua settimana',
    sotto: `Com'è andata dal ${formatRange(lunedi, al)}`,
    azione: async () => {
      await ctx.repo.dismissHint(id);
      ctx.vai(`#/calendario/riepilogo/${lunedi}`);
    },
    comando2: {
      icona: 'chiudi',
      nome: 'Non mi interessa',
      azione: async () => {
        await ctx.repo.dismissHint(id);
        ctx.render();
      },
    },
  };
}
