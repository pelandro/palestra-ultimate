// Diario del recupero e numeri dell'orologio: descrizione, mai un punteggio né un consiglio.
import { foglioRecupero, schermataRecupero } from '../vista/recupero.js';
import { schedeProgressi } from './progressi.js';
import { aggiornaDaGarmin, collegato } from './garmin.js';
import { dateStr } from '../../../public/js/core/dates.js';
import * as G from './grafici.js';
import * as B from '../blocchi.js';

export const diario = (ctx, d) =>
  ctx.foglio(async (c) => {
    const st = c.stato;
    const x = await foglioRecupero(c.repo, d);
    if (!st.v) {
      st.v = Object.fromEntries(x.campi.map((k) => [k.id, k.valore]));
      st.nota = x.nota;
    }
    return {
      ...B.barra(x.titolo, {
        guardia: true,
        salva: async () => {
          const r = await c.repo.saveRecovery({ date: d, ...st.v, note: st.nota });
          ctx.avviso('Registrato');
          c.chiudi(r);
        },
      }),
      blocchi: [
        {
          ...B.testo('Rispondi solo a ciò che vuoi', 'secondario'),
          titolo: 'Come stai',
          info: ['Tutto facoltativo. Sono tue sensazioni, non misure: servono a leggere il tuo andamento accanto al carico, non sono una diagnosi.'],
        },
        x.campi.map((k) => ({
          tipo: 'scala',
          nome: k.nome,
          testo: `1 ${k.min} · 5 ${k.max}`,
          massimo: 5,
          numero: st.v[k.id],
          azione: (v) => {
            st.v[k.id] = v;
          },
        })),
        B.nota(
          st.nota,
          (v) => {
            st.nota = v;
          },
          { righe: 1, max: x.notaMax, nome: 'Nota' },
        ),
        x.orologio
          ? {
              ...B.testo(`Orologio: ${x.orologio}`),
              titolo: "Dall'orologio",
              info: ["Sono numeri misurati quel giorno. Le tue sensazioni sono un'altra cosa e possono non coincidere."],
            }
          : null,
        x.esiste
          ? B.bottone(
              'Togli questa registrazione',
              async () => {
                if (!(await c.chiedi({ titolo: 'Togliere questa registrazione?', testo: 'Potrai annullare subito dopo.', ok: 'Togli', pericolo: true })))
                  return;
                await c.repo.deleteRecovery(d);
                ctx.avviso('Registrazione tolta', { fn: () => ctx.repo.restoreRecovery(d) });
                c.chiudi(null);
              },
              { stile: 'pericolo' },
            )
          : null,
      ],
    };
  });

// Due misure per volta, scelte da chi guarda: ognuna con la propria scala e la propria frase. Mai una correlazione.
function insiemeDue(ctx, x) {
  const st = ctx.stato;
  const ids = x.righe.map((r) => r.id);
  const due = (st.due || ids.slice(0, 2)).filter((i) => ids.includes(i));
  const tocca = (id) => {
    st.due = due.includes(id) ? (due.length > 1 ? due.filter((i) => i !== id) : due) : [...due, id].slice(-2);
    ctx.render();
  };
  return [
    ids.length > 2
      ? B.chips(
          x.righe.map((r) => [r.id, r.nome]),
          due,
          tocca,
          'Che cosa guardare, al massimo due misure',
          { forma: 'riga' },
        )
      : null,
    B.scheda(
      G.insieme(
        x.giorni,
        x.righe.filter((r) => due.includes(r.id)),
        'Le misure scelte, giorno per giorno',
      ),
    ),
  ];
}

export async function schermata(ctx) {
  const { repo, stato: st } = ctx;
  st.g ??= 30;
  const d = await schermataRecupero(repo, { giorni: st.g });
  const link = await collegato(ctx);
  return {
    titolo: 'Progressi',
    tono: 'cuore',
    schede: schedeProgressi(3),
    blocchi: [
      B.periodo(
        [
          [7, '7 giorni'],
          [30, '30 giorni'],
          [90, '90 giorni'],
        ],
        st.g,
        (v) => {
          st.g = v;
          ctx.render();
        },
      ),
      B.sezione(
        'Le tue sensazioni',
        {
          info: d.sensazioni ? [d.sensazioni.legenda, `Media di ${d.sensazioni.quando}. La linea compare solo se il valore è cambiato.`] : null,
          azione: { etichetta: 'Oggi', nome: 'Scrivi come stai oggi', azione: () => diario(ctx, dateStr()) },
        },
        d.sensazioni
          ? B.lista(
              d.sensazioni.voci.map((v) => ({ id: v.id, titolo: v.nome, valore: v.media, unita: '/ 5', serie: new Set(v.valori).size > 1 ? v.valori : [] })),
            )
          : B.scheda(B.testo('Ancora nessuna sensazione in questo periodo. Si scrivono in Oggi, quando vuoi.', 'secondario')),
      ),
      B.sezione(
        "Dall'orologio",
        {
          info: d.orologio.length
            ? [
                `Media degli ultimi ${d.giorniRecenti} giorni confrontata con la tua media dei ${d.giorniBase} giorni prima. È un confronto con te stesso, non un giudizio né un'indicazione medica.`,
                d.aggiornato ? `Aggiornato il ${d.aggiornato}.` : null,
              ]
            : null,
          azione: link
            ? {
                etichetta: 'Aggiorna',
                azione: async () => {
                  ctx.avviso('Scarico…');
                  const r = await aggiornaDaGarmin(ctx);
                  ctx.avviso(r.ok ? 'Aggiornato' : r.errore);
                  ctx.render();
                },
              }
            : null,
        },
        d.orologio.length
          ? d.orologio.map((m) =>
              B.apribile(
                m.nome,
                {
                  icona: m.icona,
                  tinta: m.tinta,
                  sotto: m.sotto,
                  valore: m.valore,
                  aperto: st.a === m.id,
                  onCambio: (x) => {
                    st.a = x ? m.id : null;
                  },
                },
                m.punti.length >= 3 ? G.linea(m.punti, { unita: m.unita, tinta: m.tinta, riferimento: m.riferimento, nome: m.nome, dec: m.decimali }) : null,
                B.testo(m.nota),
              ),
            )
          : B.scheda(
              B.testo("Nessun dato dell'orologio.", 'secondario'),
              link ? null : B.bottone('Collega Garmin', () => ctx.vai('#/profilo/garmin'), { icona: 'polso' }),
            ),
      ),
      d.insieme
        ? B.sezione(
            'Tutto insieme',
            {
              info: "Carico e misure dell'orologio, giorno per giorno sulla stessa linea del tempo, due per volta. Ognuna ha la propria scala. Serve a guardare: l'app non calcola correlazioni e due linee che si muovono insieme non vogliono dire che una causa l'altra.",
            },
            insiemeDue(ctx, d.insieme),
          )
        : null,
      d.perGiorno.length
        ? B.sezione(
            'Giorno per giorno',
            {},
            B.lista(
              d.perGiorno
                .slice(0, st.tutti ? 14 : 5)
                .map((g) => ({
                  id: g.data,
                  titolo: g.titolo,
                  sotto: [g.sensazioni ? `Sensazioni: ${g.sensazioni}` : null, g.orologio ? `Orologio: ${g.orologio}` : null].filter(Boolean).join('\n'),
                  azione: () => diario(ctx, g.data),
                })),
              d.perGiorno.length > 5 && !st.tutti
                ? {
                    id: 'tutti',
                    titolo: `Tutti (${d.perGiorno.length})`,
                    comando: true,
                    freccia: false,
                    azione: () => {
                      st.tutti = true;
                      ctx.render();
                    },
                  }
                : null,
            ),
          )
        : null,
    ],
  };
}
