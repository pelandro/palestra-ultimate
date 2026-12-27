// Durata e chiusura di una scheda, «Nuovo blocco». Nulla cambia da solo se non l'ha chiesto l'utente.
import { BLOCCHI_SETTIMANE, statoBlocco, bloccoValido, dataChiusura, ultimoGiorno } from '../../../public/js/core/blocco.js';
import { interventiDi } from '../../../public/js/core/contestoDecisione.js';
import { preparaNuovoBlocco } from '../../../public/js/core/nuovoBlocco.js';
import { applicaVariazioni } from '../../../public/js/core/progressione.js';
import { p } from '../../../public/js/core/parametri.js';
import { dateStr, formatDate, addDays } from '../../../public/js/core/dates.js';
import { ricorda } from './memoria.js';
import { unisci } from '../vista/base.js';
import * as B from '../blocchi.js';

export const durataScheda = (ctx, prog) =>
  ctx
    .foglio(async (c) => {
      const st = c.stato;
      const oggi = dateStr();
      const att = prog.blocco || null;
      const inizio0 = [...(prog.planPeriods || [])].reverse().find((x) => !x.end)?.start || oggi;
      if (!st.modo)
        Object.assign(st, {
          modo: prog.chiusura?.tipo === 'data' ? 'data' : att || !prog.chiusura ? 'settimane' : 'nessuna',
          settimane: bloccoValido(att) ? att.settimane : p('blocco.settimanePredefinite'),
          scarico: !!att?.scarico,
          riparti: false,
          chiudi: att ? prog.chiusura?.tipo === 'blocco' : true,
          data: prog.chiusura?.tipo === 'data' ? prog.chiusura.data : '',
          sempre: !!(await c.repo.getSettings()).chiusuraAutomatica,
        });
      const fineDa = (i) => ultimoGiorno(i, st.settimane);
      // una fine già passata non può chiudere: si conta da oggi
      const daOggi = st.riparti || (st.chiudi && fineDa(att?.inizio || inizio0) < oggi);
      const fine = formatDate(fineDa(daOggi ? oggi : att?.inizio || inizio0), { weekday: true });
      const dopo = 'Dal giorno dopo le sue sedute non compaiono più in Oggi e nel calendario. Sedute svolte e dati restano, e puoi riprenderla quando vuoi.';
      const sw = (t, k, o) =>
        B.interruttore(
          t,
          st[k],
          (v) => {
            st[k] = v;
            c.render();
          },
          o,
        );
      const parti = {
        settimane: [
          B.segmenti(
            BLOCCHI_SETTIMANE.map((n) => [n, `${n} sett.`]),
            st.settimane,
            (v) => {
              st.settimane = v;
              c.render();
            },
            'Durata in settimane',
          ),
          B.testo(
            st.chiudi ? `Si chiude ${fine}${daOggi ? ', contando da oggi' : ''}.` : `Finisce ${fine}: te lo ricordo in Oggi, ma la scheda resta attuale.`,
          ),
          B.lista(
            sw('Chiudi da sola alla fine', 'chiudi', { spiega: dopo }),
            st.chiudi
              ? sw('Così anche per le prossime schede', 'sempre', {
                  spiega: 'Ogni scheda che diventa attuale avrà da sola questa durata e la data di chiusura.',
                })
              : null,
            sw('Conta da oggi', 'riparti'),
            sw('Ultima settimana più leggera', 'scarico', { spiega: 'Ti propongo di ridurre le serie: la scelta resta tua, seduta per seduta.' }),
          ),
        ],
        data: [
          B.lista(
            B.data(
              'Ultimo giorno',
              st.data,
              (v) => {
                st.data = v;
              },
              { min: oggi },
            ),
          ),
          B.testo(dopo),
        ],
        nessuna: [B.testo('La scheda resta quella attuale finché non la cambi tu.')],
      };
      return {
        ...B.barra('Durata e chiusura', {
          guardia: true,
          salva: async () => {
            const sett = st.modo === 'settimane';
            if (st.modo === 'data' && (!st.data || st.data < oggi)) {
              st.err = st.data ? 'Scegli oggi o un giorno futuro.' : "Scegli l'ultimo giorno.";
              return c.render();
            }
            await c.repo.impostaBlocco(prog.id, sett ? { settimane: st.settimane, scarico: st.scarico, inizio: daOggi ? oggi : att?.inizio || null } : null, {
              chiusura: st.modo === 'data' ? { tipo: 'data', data: st.data } : sett && st.chiudi ? { tipo: 'blocco' } : null,
            });
            if (sett) await c.repo.saveSettings({ chiusuraAutomatica: st.sempre && st.chiudi ? st.settimane : null });
            const f = dataChiusura(await c.repo.getProgram(prog.id));
            ctx.avviso(f ? `Si chiude il ${formatDate(f)}` : sett ? 'Durata impostata' : 'Nessuna chiusura');
            return c.chiudi(true);
          },
        }),
        blocchi: [
          B.segmenti(
            [
              ['settimane', 'Settimane'],
              ['data', 'Data'],
              ['nessuna', 'Nessuna'],
            ],
            st.modo,
            (v) => {
              st.modo = v;
              st.err = null;
              c.render();
            },
            'Come finisce la scheda',
          ),
          ...parti[st.modo],
          B.errore(st.err),
        ],
      };
    })
    .then((r) => {
      if (r) ctx.render();
      return r;
    });

export function rigaDurata(ctx, prog, giorni) {
  const st = statoBlocco({ program: prog, today: dateStr() });
  const fine = dataChiusura(prog);
  const dal = (prog.planPeriods || []).find((x) => !x.end)?.start;
  return {
    icona: 'spunta',
    tinta: 'gym',
    titolo: 'Scheda attuale',
    sotto: unisci(
      !giorni ? 'Scegli i giorni delle sedute (Modifica) per vederle nel calendario' : st ? st.testo : dal ? `Dal ${formatDate(dal)}` : null,
      st?.finito && !fine
        ? 'è il momento di rivederla'
        : fine
          ? `si chiude da sola il ${formatDate(fine)}`
          : st
            ? `fino al ${formatDate(addDays(st.fine, -1))}`
            : 'senza una durata',
      st?.scarico ? 'settimana più leggera: riduci le serie se vuoi' : null,
    ),
    azione: () => durataScheda(ctx, prog),
  };
}

export async function nuovoBlocco(ctx, id) {
  const { repo } = ctx;
  const [prog, workouts, esercizi, profilo, settings, events, tempi, velocita] = await Promise.all([
    repo.getProgram(id),
    repo.listWorkouts(),
    repo.listExercises({ withArchived: true }),
    repo.getProfile(),
    repo.getSettings(),
    repo.listEvents(),
    repo.tempi(),
    repo.listVelocita(),
  ]);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const today = dateStr();
  const { proposte, restano, nota } = preparaNuovoBlocco({
    version: prog.active,
    programId: prog.id,
    exMap,
    workouts,
    today,
    interventi: interventiDi(prog),
    attrezzi: profilo.attrezzatura || [],
    evita: [...(profilo.eserciziEvitati || []), ...esercizi.filter((e) => e.archived).map((e) => e.id)],
    preferiti: settings.preferiti || [],
    events,
    settings,
    profilo,
    ritmo: tempi.ritmo,
    velocita,
  });
  const fatto = await ctx.foglio((c) => {
    const st = c.stato;
    st.on ??= proposte.map((x) => x.id);
    st.n ??= bloccoValido(prog.blocco) ? prog.blocco.settimane : p('blocco.settimanePredefinite');
    return {
      ...B.barra('Nuovo blocco', {
        etichetta: 'Inizia',
        salva: async () => {
          const scelte = proposte.filter((x) => st.on.includes(x.id));
          let t = 'Nuovo blocco iniziato: la scheda resta la stessa.';
          if (scelte.length) {
            const res = applicaVariazioni(
              prog.active,
              scelte.map((x) => x.variazione),
              exMap,
              new Date().toISOString(),
            );
            if (!res.ok) return ctx.avviso(res.errors[0]);
            const v = await repo.saveProgramVersion(prog.id, {
              sessions: res.sessions,
              note: 'Nuovo blocco',
              origin: 'progressione',
              changeLog: res.changeLog,
            });
            t = `Nuovo blocco iniziato con la versione ${v.number}. La precedente resta.`;
          }
          await repo.impostaBlocco(
            prog.id,
            { settimane: st.n, scarico: !!prog.blocco?.scarico, inizio: today },
            prog.chiusura?.tipo === 'blocco' ? { chiusura: { tipo: 'blocco' } } : {},
          );
          const { nota: imparata } = await ricorda(ctx, {
            version: prog.active,
            variazioni: scelte.map((x) => x.variazione),
            rifiutate: proposte.filter((x) => !st.on.includes(x.id)).map((x) => x.rifiuto),
          });
          ctx.avviso(imparata ? `${t} ${imparata}` : t);
          return c.chiudi(true);
        },
      }),
      blocchi: [
        B.sezione(
          'Quanto dura?',
          {},
          B.segmenti(
            BLOCCHI_SETTIMANE.map((n) => [n, `${n} sett.`]),
            st.n,
            (v) => {
              st.n = v;
              c.render();
            },
            'Durata del blocco',
          ),
        ),
        B.sezione(
          'Che cosa cambia',
          { info: 'Si cambia poco e con un motivo: un esercizio che progredisce resta, anche per mesi. Spegni ciò che non ti convince.' },
          proposte.length
            ? B.lista(
                proposte.map((x) => ({
                  id: x.id,
                  ...B.interruttore(
                    x.titolo,
                    st.on.includes(x.id),
                    (v) => {
                      st.on = v ? [...st.on, x.id] : st.on.filter((y) => y !== x.id);
                    },
                    { spiega: `${x.seduta} · ${x.perche}` },
                  ),
                })),
              )
            : B.testo(nota || 'Niente: non ci sono esercizi fermi da cambiare. Riparte la stessa scheda.', 'secondario'),
        ),
        restano.length
          ? B.sezione('Che cosa resta', {}, B.scheda(B.testo(restano.join(', '), 'corpo'), B.testo('Carichi, note e storia continuano da dove sei.')))
          : null,
      ],
    };
  });
  if (fatto) ctx.render();
}
