// Velocità del bilanciere: il telefono misura la ripresa (App/Servizi/Velocita.swift), qui si conservano i numeri e si leggono nella seduta e
// nella pagina dell'esercizio. Solo descrizione: mai un cambio alla scheda, mai un massimale ricavato dalla velocità.
import { misurabile, riassuntoVelocita, perCarico, confrontoVelocita } from '../../../public/js/core/velocita.js';
import { formatDate, formatShort } from '../../../public/js/core/dates.js';
import { kgFmt } from '../../../public/js/core/calc.js';
import * as G from './grafici.js';
import * as B from '../blocchi.js';

export { misurabile };
const due = (v) => v.toFixed(2).replace('.', ',');
const cento = (v) => `${Math.round(v * 100)}%`;
const rip = (n) => `${n} ${n === 1 ? 'ripetizione' : 'ripetizioni'}`;

// Le misure fatte sul telefono entrano nel diario (e quindi nel backup). Si può ripetere: niente doppioni.
export const raccogli = async (ctx, ex) => {
  const misure = await ctx.nativo('filmati-misure', { esercizio: ex.id });
  return Array.isArray(misure) && misure.length ? ctx.repo.salvaVelocita(ex.id, misure) : 0;
};
// I propri filmati: si aprono in una schermata del telefono e restano lì. Con il bilanciere si può misurare la velocità; nessun giudizio.
export const filma = async (ctx, ex, { kg = null, seduta = null, subito = false } = {}) => {
  const m = misurabile(ex);
  const quanti = await ctx.nativo('filmati', { esercizio: ex.id, nome: ex.name, misurabile: m, kg, seduta, subito });
  if (m) await raccogli(ctx, ex);
  return quanti;
};

// «Velocità 0,62 m/s · calo 18%» sotto le serie dell'esercizio, dopo la misura di oggi.
export function rigaVelocita(misure, exerciseId, workoutId) {
  const m = misure.filter((x) => x.exerciseId === exerciseId && x.workoutId === workoutId).at(-1);
  const r = riassuntoVelocita(m);
  if (!r) return null;
  if (m.qualita === 'scarsa') return 'Velocità misurata, ma la ripresa non basta per i confronti';
  return [`La più veloce ${due(r.migliore)} m/s`, r.calo != null ? `calo ${cento(r.calo)}` : null, rispettoA(confrontoVelocita(m, misure))]
    .filter(Boolean)
    .join(' · ');
}
function rispettoA(c) {
  if (!c) return null;
  const quando = formatShort(c.prima.date);
  return c.verso === 'pari' ? `come il ${quando}` : `${due(Math.abs(c.differenza))} più ${c.verso === 'su' ? 'veloce' : 'lenta'} del ${quando}`;
}

const NOTA =
  'La velocità media della ripetizione più veloce di ogni giorno, a parità di carico. Le riprese di qualità scarsa e quelle senza carico scritto restano fuori. Conta solo se spingi sempre con la massima intenzione; piccole differenze sono normali, e da qui non si ricava un massimale.';

const pannello = (ctx, m, misure) =>
  ctx.foglio(
    (c) => {
      const r = riassuntoVelocita(m);
      const conf = confrontoVelocita(m, misure);
      return {
        ...B.barra(formatDate(m.date)),
        blocchi: [
          B.scheda(
            B.misure(
              B.misura('Più veloce', r ? due(r.migliore) : '–', 'm/s'),
              B.misura('Ultima', r?.ultima ? due(r.ultima) : '–', 'm/s'),
              B.misura('Calo', r?.calo != null ? String(Math.round(r.calo * 100)) : '–', '%'),
            ),
          ),
          conf
            ? B.testo(
                conf.verso === 'pari'
                  ? `Con ${kgFmt(m.kg)} kg è in linea con il ${formatDate(conf.prima.date)} (${due(conf.prima.y)} m/s).`
                  : `Con ${kgFmt(m.kg)} kg la più veloce è stata di ${due(Math.abs(conf.differenza))} m/s ${conf.verso === 'su' ? 'più veloce' : 'più lenta'} rispetto al ${formatDate(conf.prima.date)}.`,
              )
            : null,
          B.lista(
            m.ripetizioni.map((x, i) => ({
              titolo: `Ripetizione ${i + 1}`,
              sotto: x.certa
                ? [
                    `salita ${Math.round(x.corsa * 100)} cm`,
                    x.discesa ? `discesa ${String(Math.round(x.discesa * 10) / 10).replace('.', ',')} s` : null,
                    x.picco ? `massima ${due(x.picco)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : 'Il disco era coperto',
              valore: x.certa ? `${due(x.media)} m/s` : '–',
            })),
          ),
          B.testo(
            [
              m.kg ? `${kgFmt(m.kg)} kg` : 'Carico non scritto',
              `qualità ${m.qualita}`,
              m.fps ? `${Math.round(m.fps)} fotogrammi al secondo` : null,
              m.qualita !== 'scarsa' ? `può sbagliare di circa ${due(Math.max(0.01, m.margine))} m/s` : null,
            ]
              .filter(Boolean)
              .join(' · '),
          ),
          B.bottone(
            'Elimina la misura',
            async () => {
              await ctx.repo.eliminaVelocita(m.id);
              c.chiudi();
              ctx.avviso('Misura eliminata', { fn: () => ctx.repo.eliminaVelocita(m.id, false).then(ctx.render) });
              ctx.render();
            },
            { stile: 'testo', icona: 'cestino' },
          ),
        ],
      };
    },
    {},
    { misura: 'media' },
  );

// Nella pagina dell'esercizio, «I tuoi dati».
export async function sezioneVelocita(ctx, ex, conResto) {
  const { stato: st } = ctx;
  // una volta per schermata: ciò che è stato misurato e non ancora raccolto (app chiusa in mezzo)
  if (misurabile(ex) && !st.raccolte) {
    st.raccolte = true;
    await raccogli(ctx, ex);
  }
  const misure = await ctx.repo.listVelocita({ exerciseId: ex.id });
  if (!misure.length) return null;
  const carichi = perCarico(misure);
  if (!carichi.some((c) => c.kg === st.vel)) st.vel = carichi[0]?.kg ?? null;
  const ora = carichi.find((c) => c.kg === st.vel);
  const punti = (ora?.punti || []).map((x) => ({ data: x.date, etichetta: formatShort(x.date), y: x.y }));
  const linea = G.linea(punti, { unita: 'm/s', dec: 2, nome: 'Velocità della ripetizione più veloce' });
  return B.sezione(
    'Velocità del bilanciere',
    { info: NOTA },
    carichi.length > 1
      ? B.chips(
          carichi.slice(0, 6).map((c) => [c.kg, `${kgFmt(c.kg)} kg`]),
          st.vel,
          (v) => {
            st.vel = v;
            ctx.render();
          },
          'Carico',
        )
      : null,
    linea ? B.scheda(B.testo(`La più veloce con ${kgFmt(ora.kg)} kg`, 'titoletto'), linea) : null,
    conResto(
      ctx,
      'vel',
      [...misure].reverse().map((m) => {
        const r = riassuntoVelocita(m);
        return {
          id: m.id,
          titolo: formatDate(m.date),
          sotto: [
            m.kg ? `${kgFmt(m.kg)} kg` : null,
            rip(m.ripetizioni.length),
            r?.calo != null ? `calo ${cento(r.calo)}` : null,
            m.qualita === 'scarsa' ? 'qualità scarsa' : null,
          ]
            .filter(Boolean)
            .join(' · '),
          valore: r ? `${due(r.migliore)} m/s` : '–',
          azione: () => pannello(ctx, m, misure),
        };
      }),
      'Tutte',
    ),
  );
}
