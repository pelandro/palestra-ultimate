// Velocità del bilanciere: il telefono misura la ripresa (App/Servizi/Velocita.swift), qui si conservano i numeri e si leggono nella seduta e
// nella pagina dell'esercizio. Il consiglio sul peso sta in velocitaEsito.js e nella seduta: qui mai un cambio, mai un massimale dalla velocità.
import { misurabile, grandezza, riassuntoVelocita, perCarico, confrontoVelocita } from '../../../public/js/core/velocita.js';
import { esecuzione, LIMITE_ESECUZIONE } from '../../../public/js/core/esecuzione.js';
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
// I propri filmati: si aprono in una schermata del telefono e restano lì. Con il bilanciere si può misurare la velocità.
// `serie`: la riga della seduta che si sta per filmare, così il consiglio sa di quale serie parla.
export const filma = async (ctx, ex, { kg = null, seduta = null, serie = null, subito = false } = {}) => {
  const m = misurabile(ex);
  const quanti = await ctx.nativo('filmati', { esercizio: ex.id, nome: ex.name, misurabile: m, kg, seduta, serie, subito });
  if (m) await raccogli(ctx, ex);
  return quanti;
};

// «Velocità 0,62 m/s · calo 18%» sotto le serie dell'esercizio, dopo la misura di oggi.
export const ultimaMisura = (misure, ex, workoutId) => misure.filter((x) => x.exerciseId === ex?.id && x.workoutId === workoutId).at(-1);
export function rigaVelocita(misure, ex, workoutId) {
  const m = ultimaMisura(misure, ex, workoutId);
  const campo = grandezza(ex);
  const r = riassuntoVelocita(m, campo);
  if (!r) return null;
  if (m.qualita === 'scarsa') return 'Velocità misurata, ma la ripresa non basta per i confronti';
  return [`La più veloce ${due(r.migliore)} m/s`, r.calo != null ? `calo ${cento(r.calo)}` : null, rispettoA(confrontoVelocita(m, misure, campo))]
    .filter(Boolean)
    .join(' · ');
}
function rispettoA(c) {
  if (!c) return null;
  const rispetto = c.via === 'retta' ? 'previsto' : c.giorni > 1 ? 'solito' : null;
  if (c.verso === 'pari') return rispetto === 'solito' ? 'come al solito' : rispetto ? 'come previsto' : `come il ${formatShort(c.dal)}`;
  return `${due(Math.abs(c.differenza))} più ${c.verso === 'su' ? 'veloce' : 'lenta'} del ${rispetto || formatShort(c.dal)}`;
}
function fraseConfronto(m, c) {
  const con = c.via === 'retta' ? `Dalle tue misure con altri carichi, a ${kgFmt(m.kg)} kg` : `Con ${kgFmt(m.kg)} kg`;
  const base =
    c.via === 'retta' ? 'ciò che ci si aspetta' : c.giorni > 1 ? `il tuo solito degli ultimi ${c.giorni} giorni misurati` : `il ${formatDate(c.dal)}`;
  if (c.verso === 'pari') return `${con} è in linea con ${base} (${due(c.attesa)} m/s).`;
  return `${con} la più veloce è stata di ${due(Math.abs(c.differenza))} m/s ${c.verso === 'su' ? 'più veloce' : 'più lenta'} rispetto a ${base} (${due(c.attesa)}).`.replace(
    'rispetto a il ',
    'rispetto al ',
  );
}

const NOTA =
  'La velocità della ripetizione più veloce di ogni giorno, a parità di carico. Le riprese di qualità scarsa e quelle senza carico scritto restano fuori. Conta solo se spingi sempre con la massima intenzione; piccole differenze sono normali, e da qui non si ricava un massimale.';

// Come si è mosso il bilanciere (core/esecuzione.js): «regolare» o «da guardare», con che cosa provare. Mai un voto.
const SEGNO = { regolare: ['spunta', 'gym'], guarda: ['attenzione', 'attenzione'], info: ['info', null], no: ['info', null] };
export const sezioneEsecuzione = (come) =>
  come
    ? B.sezione(
        'Come si muove il bilanciere',
        { info: LIMITE_ESECUZIONE },
        B.lista(
          come.voci.map((v) => ({
            id: v.id,
            icona: SEGNO[v.stato][0],
            tinta: SEGNO[v.stato][1],
            titolo: v.titolo,
            sotto: [v.testo, v.fare].filter(Boolean).join(' '),
            valore: v.valore,
          })),
        ),
      )
    : null;

// Una misura per intero: dalla pagina dell'esercizio e dalla seduta.
export const pannello = (ctx, m, misure, ex) =>
  ctx.foglio(
    (c) => {
      const campo = grandezza(ex);
      const r = riassuntoVelocita(m, campo);
      const conf = confrontoVelocita(m, misure, campo);
      return {
        ...B.barra(formatDate(m.date)),
        blocchi: [
          B.scheda(
            B.misure(
              B.misura('Più veloce', r ? due(r.migliore) : '–', 'm/s'),
              B.misura('Ultima', r?.ultima ? due(r.ultima) : '–', 'm/s'),
              B.misura('Calo', r?.calo != null ? String(Math.round(r.calo * 100)) : '–', '%'),
            ),
            campo === 'picco' ? B.testo('In questo esercizio conta la velocità massima di ogni ripetizione.') : null,
          ),
          conf ? B.testo(fraseConfronto(m, conf)) : null,
          sezioneEsecuzione(esecuzione(m, ex, misure)),
          B.sezione(
            'Ripetizioni',
            {},
            B.lista(
              m.ripetizioni.map((x, i) => ({
                titolo: `Ripetizione ${i + 1}`,
                sotto: x.certa
                  ? [
                      `salita ${Math.round(x.corsa * 100)} cm`,
                      x.discesa ? `discesa ${String(Math.round(x.discesa * 10) / 10).replace('.', ',')} s` : null,
                      campo === 'picco' ? `media ${due(x.media)}` : x.picco ? `massima ${due(x.picco)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Il disco era coperto',
                valore: x.certa && x[campo] ? `${due(x[campo])} m/s` : '–',
              })),
            ),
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
  const campo = grandezza(ex);
  const carichi = perCarico(misure, campo);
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
        const r = riassuntoVelocita(m, campo);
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
          azione: () => pannello(ctx, m, misure, ex),
        };
      }),
      'Tutte',
    ),
  );
}
