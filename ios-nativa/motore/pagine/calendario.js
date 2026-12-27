// Calendario: si apre sulla settimana, con ciò che arriva dopo; il mese, il giorno e l'elenco sono a un tocco.
import * as V from '../vista/calendario.js';
import { dateStr, monthKey } from '../../../public/js/core/dates.js';
import { menuAggiungi, settimanaDiversa } from './azioni.js';
import { riga } from './oggi.js';
import { sezioneSettimane } from './orizzonte.js';
import * as B from '../blocchi.js';

const viste = (ctx, attiva, g) => ({
  attiva,
  voci: [
    ['settimana', 'Settimana', !g || g === dateStr() ? '#/calendario' : `#/calendario/settimana/${g}`],
    ['mese', 'Mese', '#/calendario/mese'],
    ['elenco', 'Elenco', '#/calendario/elenco'],
  ].map(([id, etichetta, href]) => ({ id, etichetta, href })),
});
const piu = (ctx, g) => ({ icona: 'piu', nome: 'Aggiungi: seduta o attività', azione: () => menuAggiungi(ctx, g) });
const giorno = (ctx, d) => [
  d.righe.length || d.recupero
    ? B.lista(
        d.righe.map((r) => riga(ctx, r)),
        riga(ctx, d.recupero),
      )
    : null,
  d.righe.length ? null : B.testo(d.vuoto, 'secondario'),
  B.testo(d.carico),
];

export async function mese(ctx, { mese: m, q = {} }) {
  const st = ctx.stato;
  st.m ??= m || (q.g ? monthKey(q.g) : null);
  const d = await V.mese(ctx.repo, { mese: st.m });
  if (!st.g || monthKey(st.g) !== d.mese) st.g = q.g && monthKey(q.g) === d.mese ? q.g : d.attuale ? dateStr() : `${d.mese}-01`;
  const g = d.giorni.find((x) => x.data === st.g).dettaglio;
  const vai = (x) => () => {
    st.m = x;
    st.g = null;
    ctx.render();
  };
  return {
    titolo: 'Calendario',
    tono: 'ultimate',
    schede: viste(ctx, 'mese', st.g),
    azioni: [piu(ctx, st.g)],
    blocchi: [
      {
        tipo: 'mese',
        titolo: d.titolo,
        prima: vai(d.precedente),
        dopo: vai(d.successivo),
        oggi:
          d.attuale && st.g === dateStr()
            ? null
            : () => {
                st.m = null;
                st.g = dateStr();
                ctx.render();
              },
        giorni: d.giorni.map(({ dettaglio, ...x }) => ({
          ...x,
          scelto: x.data === st.g,
          azione: () => {
            st.g = x.data;
            if (!x.nelMese) st.m = monthKey(x.data);
            ctx.render();
          },
        })),
      },
      B.sezione(g.titolo, {}, ...giorno(ctx, g)),
      sezioneSettimane(ctx, d.settimane),
      d.inArrivo.length ? B.sezione('In arrivo', {}, B.lista(d.inArrivo.map((r) => riga(ctx, r)))) : null,
      B.misure(
        B.misura('Sedute', d.sedute),
        B.misura('Attività', d.attivita, null, 'ultimate'),
        d.costanza == null ? null : B.misura('Presenza', d.costanza, '%', 'gym'),
      ),
      B.lista({
        icona: 'info',
        titolo: 'Che cosa vogliono dire i segni',
        freccia: false,
        azione: () => ctx.foglio(() => ({ ...B.barra('I segni del calendario'), blocchi: [{ tipo: 'legenda', genere: 'segni' }] }), {}, { misura: 'media' }),
      }),
    ],
  };
}
export async function settimana(ctx, { data }) {
  const st = ctx.stato;
  st.d ??= data;
  const d = await V.settimana(ctx.repo, { data: st.d });
  const vai = (x) => () => {
    st.d = x;
    ctx.render();
  };
  return {
    titolo: 'Calendario',
    tono: 'ultimate',
    schede: viste(ctx, 'settimana', st.d),
    azioni: [piu(ctx, d.questa ? dateStr() : d.inizio)],
    blocchi: [
      { tipo: 'passo', titolo: d.titolo, prima: vai(d.precedente), dopo: vai(d.successiva), oggi: d.questa ? null : vai(dateStr()) },
      // un elenco solo: il giorno sta a sinistra e, toccato, si apre
      B.lista(
        d.giorni.flatMap((g) => {
          const apri = () => ctx.vai(`#/calendario/giorno/${g.data}`);
          const giorno = { nome: `Apri ${g.breve} ${g.numero}`, breve: g.breve, numero: g.numero, oggi: g.oggi || null, azione: apri };
          return g.righe.length
            ? g.righe.map((r, i) => ({ ...riga(ctx, r), id: `${g.data}-${r.id}`, giorno: i ? { segue: true } : giorno }))
            : [{ id: g.data, titolo: g.vuoto, tenue: true, giorno, freccia: false, azione: apri }];
        }),
      ),
      d.inArrivo.length ? B.sezione('In arrivo', {}, B.lista(d.inArrivo.map((r) => riga(ctx, r)))) : null,
      d.modificata
        ? B.lista(riga(ctx, d.modificata.riga))
        : d.modificabile
          ? B.lista({
              icona: 'calendario',
              titolo: 'Questa settimana è diversa…',
              sotto: 'Meno giorni, meno tempo o una gara',
              azione: () => settimanaDiversa(ctx),
            })
          : null,
      sezioneSettimane(ctx, d.settimane),
      {
        ...B.misure(
          B.misura('Palestra', `${d.palestra.fatte}${d.palestra.previste ? `/${d.palestra.previste}` : ''}`, null, 'gym'),
          B.misura('Attività', `${d.attivita.fatte}${d.attivita.previste ? `/${d.attivita.previste}` : ''}`, null, 'ultimate'),
          B.misura('Carico', d.carico, null, 'sforzo'),
        ),
      },
      d.palestra.fatte || d.attivita.fatte
        ? B.lista({ icona: 'tendenza', titolo: "Com'è andata questa settimana", azione: () => ctx.vai(`#/calendario/riepilogo/${d.inizio}`) })
        : null,
      B.testo(d.caricoNota + (d.caricoParziale ? '. Alcune attività non hanno sforzo o durata: non sono contate.' : '')),
    ],
  };
}
export async function vistaGiorno(ctx, { data }) {
  const st = ctx.stato;
  st.d ??= data;
  const d = await V.giorno(ctx.repo, { data: st.d });
  const vai = (x) => () => {
    st.d = x;
    ctx.render();
  };
  return {
    titolo: d.titolo,
    tono: 'ultimate',
    azioni: [piu(ctx, st.d)],
    blocchi: [
      { tipo: 'passo', titolo: d.settimana, prima: vai(d.precedente), dopo: vai(d.successiva) },
      { tipo: 'settimana', giorni: d.giorni.map((g) => ({ ...g, scelto: g.data === st.d, azione: vai(g.data) })) },
      ...giorno(ctx, d),
    ],
  };
}
const FILTRI = [
  [null, 'Tutto'],
  ['gym', 'Palestra'],
  ['ultimate', 'Ultimate'],
  ['gare', 'Tornei e partite'],
  ['altro', 'Altro'],
];
export async function elenco(ctx) {
  const st = ctx.stato;
  st.n ??= 3;
  st.f ??= null;
  const d = await V.elenco(ctx.repo);
  const mesi = d.mesi.map((m) => ({ ...m, voci: m.voci.filter((v) => !st.f || v.filtro === st.f) })).filter((m) => m.voci.length);
  return {
    titolo: 'Calendario',
    tono: 'ultimate',
    schede: viste(ctx, 'elenco'),
    azioni: [piu(ctx, dateStr())],
    blocchi: [
      d.mesi.length
        ? B.chips(
            FILTRI,
            st.f,
            (v) => {
              st.f = v;
              ctx.render();
            },
            'Filtra',
            { forma: 'riga' },
          )
        : null,
      mesi.length
        ? mesi.slice(0, st.n).map((m) => B.sezione(m.titolo, {}, B.lista(m.voci.map((v) => riga(ctx, v.riga)))))
        : B.vuoto('calendario', d.mesi.length ? 'Niente con questo filtro' : 'Ancora niente', 'Sedute e attività registrate compaiono qui.'),
      mesi.length > st.n
        ? B.bottone('Mostra altri mesi', () => {
            st.n += 6;
            ctx.render();
          })
        : null,
    ],
  };
}
