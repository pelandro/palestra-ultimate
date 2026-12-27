// Il movimento del corpo e del bilanciere, letto da un video: le voci «che cosa si vede», quanto fidarsi di ogni misura, l'andamento nel tempo.
// Le regole stanno in ../movimento; qui si mettono in una pagina. La schermata del telefono usa le stesse voci (analisi.js).
import { esecuzione } from '../../../public/js/core/esecuzione.js';
import { formatShort } from '../../../public/js/core/dates.js';
import { tecnica, LIMITE } from '../movimento/tecnica.js';
import { affidabilita } from '../movimento/affidabilita.js';
import { nelTempo, rispettoAlSolito, fraseSolito, TEMPO } from '../movimento/confronto.js';
import * as G from './grafici.js';
import * as B from '../blocchi.js';

const ORDINE = ['guarda', 'regolare', 'info', 'no'];
const SOLO_BILANCIERE = 'Qui si vede solo il bilanciere: schiena, ginocchia e piedi no. Per quelli guarda i fotogrammi, o chiedi a chi ti segue.';

// Le osservazioni sul corpo e sul bilanciere insieme, prima ciò che c'è da guardare. Dove dicono la stessa cosa vale il bilanciere, che è
// misurato in centimetri: se la corsa è rimasta uguale, un angolo che sembra più corto è un errore di lettura.
export function voci(m, v, p, ex, misure) {
  const barra = m ? esecuzione(m, ex, misure)?.voci || [] : [];
  const corsa = barra.find((x) => x.id === 'corsa');
  const corpo = tecnica(v, p).filter((x) => !(corsa && x.stato === 'guarda' && ['profondita', 'chiusura', 'piegamento'].includes(x.id)));
  return [...corpo, ...barra]
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => ORDINE.indexOf(a.stato) - ORDINE.indexOf(b.stato) || a.i - b.i)
    .map(({ i, ...x }) => x);
}
export const limite = (v) => (v?.corpo ? LIMITE : SOLO_BILANCIERE);
export const solito = (v, movimenti, p) => (v ? fraseSolito(rispettoAlSolito(v, movimenti, p)) : null);

const SEGNO = { regolare: ['spunta', 'gym'], guarda: ['attenzione', 'attenzione'], info: ['info', null], no: ['info', null] };
export const sezioneVoci = (elenco, v, frase) =>
  elenco.length || frase
    ? B.sezione(
        'Come ti muovi',
        { info: limite(v) },
        elenco.length
          ? B.lista(
              elenco.map((x) => ({
                id: x.id,
                icona: SEGNO[x.stato][0],
                tinta: SEGNO[x.stato][1],
                titolo: x.titolo,
                sotto: [x.testo, x.fare].filter(Boolean).join(' '),
                valore: x.valore || null,
              })),
            )
          : null,
        B.testo(frase),
      )
    : null;

const FIDUCIA = { misurata: ['spunta', 'gym'], stimata: ['info', null], assente: ['chiudi', null] };
export function sezioneAffidabilita(m, v, p) {
  const g = affidabilita({ m, v, p });
  const conta = (s) => g.filter((x) => x.stato === s).length;
  return B.apribile(
    'Quanto fidarsi',
    {
      sotto: [
        [conta('misurata'), 'misurata', 'misurate'],
        [conta('stimata'), 'stimata', 'stimate'],
        [conta('assente'), 'non disponibile', 'non disponibili'],
      ]
        .filter(([n]) => n)
        .map(([n, una, tante]) => `${n} ${n === 1 ? una : tante}`)
        .join(' · '),
    },
    B.lista(
      g.map((x) => ({
        id: `fiducia-${x.id}`,
        icona: FIDUCIA[x.stato][0],
        tinta: FIDUCIA[x.stato][1],
        titolo: `${x.titolo}: ${x.dice.toLowerCase()}`,
        sotto: [x.perche, x.migliora].filter(Boolean).join(' '),
      })),
    ),
  );
}

// Nella pagina dell'esercizio: un angolo nei mesi, solo tra riprese fatte allo stesso modo.
export function sezioneNelTempo(ctx, movimenti, p) {
  const { stato: st } = ctx;
  const linee = p.angoli
    .filter((a) => TEMPO[a])
    .map((a) => ({ a, punti: nelTempo(movimenti, a) }))
    .filter((x) => x.punti.length >= 3);
  if (!linee.length) return null;
  const ora = linee.find((x) => x.a === st.angolo) || linee[0];
  return B.sezione(
    'Come ti muovi',
    {
      info: 'Una stima per giorno, dalle riprese di lato fatte allo stesso modo. Differenze sotto i 15 gradi possono dipendere da dove hai messo il telefono.',
    },
    linee.length > 1
      ? B.chips(
          linee.map((x) => [x.a, TEMPO[x.a].nome]),
          ora.a,
          (v) => {
            st.angolo = v;
            ctx.render();
          },
          'Angolo',
        )
      : null,
    B.scheda(
      B.testo(TEMPO[ora.a].dice, 'piede'),
      G.linea(
        ora.punti.map((x) => ({ data: x.date, etichetta: formatShort(x.date), y: Math.round(x.y) })),
        { unita: '°', dec: 0, nome: TEMPO[ora.a].nome },
      ),
    ),
  );
}
