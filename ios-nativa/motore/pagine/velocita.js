// I video analizzati: il telefono misura la ripresa (App/Video), qui si conservano i numeri e si leggono nella seduta e nella pagina
// dell'esercizio. Il consiglio sul peso sta in analisi.js e nella seduta: qui mai un cambio, mai un massimale dalla velocità.
import { grandezza, riassuntoVelocita, perCarico, confrontoVelocita } from '../../../public/js/core/velocita.js';
import { formatDate, formatShort } from '../../../public/js/core/dates.js';
import { kgFmt } from '../../../public/js/core/calc.js';
import { profiloDi, perIlTelefono } from '../movimento/profili.js';
import { salvaMovimenti, elencaMovimenti, eliminaMovimento } from '../movimento/record.js';
import { tecnica } from '../movimento/tecnica.js';
import { voci, solito, sezioneVoci, sezioneAffidabilita, sezioneNelTempo } from './movimento.js';
import * as G from './grafici.js';
import * as B from '../blocchi.js';

const due = (v) => v.toFixed(2).replace('.', ',');
const uno = (v) => v.toFixed(1).replace('.', ',');
const cento = (v) => `${Math.round(v * 100)}%`;
const rip = (n) => `${n} ${n === 1 ? 'ripetizione' : 'ripetizioni'}`;

// Si può analizzare un video di questo esercizio? Serve un profilo (movimento/profili.js); gli altri si filmano soltanto.
export const analizzabile = (ex) => !!profiloDi(ex);

// Le misure fatte sul telefono entrano nel diario (e quindi nel backup). Si può ripetere: niente doppioni.
export const raccogli = async (ctx, ex) => {
  const misure = await ctx.nativo('filmati-misure', { esercizio: ex.id });
  if (!Array.isArray(misure) || !misure.length) return 0;
  return (await ctx.repo.salvaVelocita(ex.id, misure)) + (await salvaMovimenti(ctx.repo, ex.id, misure));
};
// I propri filmati: si aprono in una schermata del telefono e restano lì. Con un profilo si analizzano.
// `serie`: la riga della seduta che si sta per filmare, così il consiglio sa di quale serie parla.
export const filma = async (ctx, ex, { kg = null, seduta = null, serie = null, subito = false } = {}) => {
  const analisi = perIlTelefono(profiloDi(ex));
  // la variante e la posizione dell'ultima volta: di solito sono le stesse
  const ultimo = analisi ? (await elencaMovimenti(ctx.repo, ex.id)).at(-1) : null;
  const come = analisi ? { ...analisi, variante: ultimo?.variante ?? null, vista: ultimo?.vista === 'fronte' ? 'fronte' : analisi.viste[0].id } : null;
  const quanti = await ctx.nativo('filmati', { esercizio: ex.id, nome: ex.name, analisi: come, kg, seduta, serie, subito });
  if (analisi) await raccogli(ctx, ex);
  return quanti;
};

// Le riprese analizzate di un esercizio: la velocità e il movimento della stessa ripresa stanno insieme. Dalla più vecchia.
export function riprese(misure, movimenti, ex) {
  const r = new Map();
  for (const m of misure) if (m.exerciseId === ex?.id) r.set(m.ripresa, { m, v: null });
  for (const v of movimenti) if (v.exerciseId === ex?.id) r.set(v.ripresa, { m: r.get(v.ripresa)?.m || null, v });
  return [...r]
    .sort(([a], [b]) => a - b)
    .map(([ripresa, x]) => ({ ripresa, date: (x.m || x.v).date, kg: (x.m || x.v).kg, workoutId: (x.m || x.v).workoutId, ...x }));
}

// «Velocità 0,62 m/s · calo 18%» sotto le serie dell'esercizio, dopo la misura di oggi.
export const ultimaRipresa = (misure, movimenti, ex, workoutId) =>
  riprese(misure, movimenti, ex)
    .filter((x) => x.workoutId === workoutId)
    .at(-1) || null;
export function rigaRipresa(r, misure, ex) {
  if (!r) return null;
  if (r.m) return rigaVelocita(r.m, misure, ex);
  const guarda = tecnica(r.v, profiloDi(ex)).filter((x) => x.stato === 'guarda').length;
  return [r.v.ripetizioni.length ? rip(r.v.ripetizioni.length) : 'Video analizzato', guarda ? `${guarda} ${guarda === 1 ? 'cosa' : 'cose'} da guardare` : null]
    .filter(Boolean)
    .join(' · ');
}
function rigaVelocita(m, misure, ex) {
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

// I numeri del bilanciere in una ripetizione, in una riga.
const rigaRipetizione = (x, b, campo) =>
  [
    `salita ${Math.round(x.corsa * 100)} cm`,
    x.discesa ? `discesa ${uno(x.discesa)} s` : null,
    b?.giuMedia ? `a ${due(b.giuMedia)} m/s` : null,
    campo === 'picco' ? `media ${due(x.media)}` : x.picco ? `massima ${due(x.picco)}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
    .replace(' s · a ', ' s a ');

// Una ripresa per intero: dalla pagina dell'esercizio e dalla seduta.
export const pannello = (ctx, ripresa, misure, movimenti, ex) =>
  ripresa.m ? pannelloVelocita(ctx, ripresa, misure, movimenti, ex) : pannelloCorpo(ctx, ripresa, movimenti, ex);
const togli = (ctx, c, { m, v }) =>
  B.bottone(
    'Elimina la misura',
    async () => {
      const tutte = async (si) => {
        if (m) await ctx.repo.eliminaVelocita(m.id, si);
        if (v) await eliminaMovimento(ctx.repo, v.id, si);
      };
      await tutte(true);
      c.chiudi();
      ctx.avviso('Misura eliminata', { fn: () => tutte(false).then(ctx.render) });
      ctx.render();
    },
    { stile: 'testo', icona: 'cestino' },
  );
const pannelloCorpo = (ctx, { m, v }, movimenti, ex) =>
  ctx.foglio(
    (c) => {
      const p = profiloDi(ex);
      return {
        ...B.barra(formatDate(v.date)),
        blocchi: [
          B.scheda(
            B.misure(
              B.misura('Ripetizioni', String(v.ripetizioni.length)),
              B.misura('Salita', tempo(v, 'salita'), 's'),
              B.misura('Discesa', tempo(v, 'discesa'), 's'),
            ),
          ),
          sezioneVoci(voci(null, v, p, ex, []), v, solito(v, movimenti, p)),
          sezioneAffidabilita(null, v, p),
          B.testo(
            [v.kg ? `${kgFmt(v.kg)} kg` : 'Carico non scritto', nomeVariante(p, v), v.vista === 'fronte' ? 'da davanti' : v.vista === 'lato' ? 'di lato' : null]
              .filter(Boolean)
              .join(' · '),
          ),
          togli(ctx, c, { m, v }),
        ],
      };
    },
    {},
    { misura: 'media' },
  );
const tempo = (v, k) => {
  const t = v.ripetizioni
    .map((r) => r[k])
    .filter((x) => x != null)
    .sort((a, b) => a - b);
  return t.length ? uno(t[Math.floor(t.length / 2)]) : null;
};
const nomeVariante = (p, x) => p?.varianti?.find(([id]) => id === x?.variante)?.[1].toLowerCase() || null;
const pannelloVelocita = (ctx, { m, v }, misure, movimenti, ex) =>
  ctx.foglio(
    (c) => {
      const campo = grandezza(ex);
      const r = riassuntoVelocita(m, campo);
      const conf = confrontoVelocita(m, misure, campo);
      const p = profiloDi(ex);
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
          sezioneVoci(voci(m, v, p, ex, misure), v, solito(v, movimenti, p)),
          B.sezione(
            'Ripetizioni',
            {},
            B.lista(
              m.ripetizioni.map((x, i) => ({
                titolo: `Ripetizione ${i + 1}`,
                sotto: x.certa ? rigaRipetizione(x, v?.barra?.[i], campo) : 'Il disco era coperto',
                valore: x.certa && x[campo] ? `${due(x[campo])} m/s` : '–',
              })),
            ),
          ),
          sezioneAffidabilita(m, v, p),
          B.testo(
            [
              m.kg ? `${kgFmt(m.kg)} kg` : 'Carico non scritto',
              nomeVariante(p, m),
              `qualità ${m.qualita}`,
              m.fps ? `${Math.round(m.fps)} fotogrammi al secondo` : null,
              m.qualita !== 'scarsa' ? `può sbagliare di circa ${due(Math.max(0.01, m.margine))} m/s` : null,
            ]
              .filter(Boolean)
              .join(' · '),
          ),
          togli(ctx, c, { m, v }),
        ],
      };
    },
    {},
    { misura: 'media' },
  );

// Nella pagina dell'esercizio, «I tuoi dati»: la velocità a parità di carico, come ci si muove nel tempo, tutte le riprese analizzate.
export async function sezioniVideo(ctx, ex, conResto) {
  const { stato: st } = ctx;
  const p = profiloDi(ex);
  if (!p) return [];
  // una volta per schermata: ciò che è stato misurato e non ancora raccolto (app chiusa in mezzo)
  if (!st.raccolte) {
    st.raccolte = true;
    await raccogli(ctx, ex);
  }
  const misure = await ctx.repo.listVelocita({ exerciseId: ex.id });
  const movimenti = await elencaMovimenti(ctx.repo, ex.id);
  const tutte = riprese(misure, movimenti, ex).reverse();
  if (!tutte.length) return [];
  const campo = grandezza(ex);
  return [
    velocitaNelTempo(ctx, misure, campo),
    sezioneNelTempo(ctx, movimenti, p),
    B.sezione(
      'Riprese analizzate',
      {},
      conResto(
        ctx,
        'vel',
        tutte.map((x) => {
          const r = x.m && riassuntoVelocita(x.m, campo);
          const n = (x.m || x.v).ripetizioni.length;
          return {
            id: (x.m || x.v).id,
            titolo: formatDate(x.date),
            sotto: [
              x.kg ? `${kgFmt(x.kg)} kg` : null,
              n ? rip(n) : null,
              nomeVariante(p, x.v || x.m),
              r?.calo != null ? `calo ${cento(r.calo)}` : null,
              x.m?.qualita === 'scarsa' ? 'qualità scarsa' : null,
            ]
              .filter(Boolean)
              .join(' · '),
            valore: x.m ? (r ? `${due(r.migliore)} m/s` : '–') : null,
            azione: () => pannello(ctx, x, misure, movimenti, ex),
          };
        }),
        'Tutte',
      ),
    ),
  ].filter(Boolean);
}
function velocitaNelTempo(ctx, misure, campo) {
  const { stato: st } = ctx;
  const carichi = perCarico(misure, campo);
  if (!carichi.length) return null;
  if (!carichi.some((c) => c.kg === st.vel)) st.vel = carichi[0].kg;
  const ora = carichi.find((c) => c.kg === st.vel);
  const linea = G.linea(
    ora.punti.map((x) => ({ data: x.date, etichetta: formatShort(x.date), y: x.y })),
    { unita: 'm/s', dec: 2, nome: 'Velocità della ripetizione più veloce' },
  );
  if (!linea && carichi.length < 2) return null;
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
    linea
      ? B.scheda(B.testo(`La più veloce con ${kgFmt(ora.kg)} kg`, 'titoletto'), linea)
      : B.testo(`Con ${kgFmt(ora.kg)} kg la più veloce è stata di ${due(ora.punti.at(-1).y)} m/s. L'andamento compare dopo tre giorni misurati.`),
  );
}
