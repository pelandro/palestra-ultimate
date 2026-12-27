// Che cosa resta di un video nel diario: solo numeri, mai immagini. Un record per ripresa in `kv` (`mov-<momento della ripresa>`), accanto a
// quello della velocità (`vel-<…>`, public/js/core/velocita.js), che resta la fonte del consiglio sul peso. Qui ci sono il corpo, le misure
// del bilanciere aggiunte con la 0.76 e com'era fatta la ripresa, così due misure prese in modo diverso non si mescolano.
import { dateStr } from '../../../public/js/core/dates.js';

export const TIPO = 'movimento';
const VISTE = ['lato', 'fronte', 'sbieco', 'ignota'];
const ANGOLI = ['ginocchio', 'anca', 'tronco', 'coscia', 'gamba', 'gomito'];
const DIFETTI = ['nonDiLato', 'nonDiFronte', 'sbieco', 'coperto', 'disco', 'altri', 'pochiFotogrammi', 'storto', 'piccolo', 'mosso'];

const numero = (v, min, max, cifre = 1) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) return null;
  const k = 10 ** cifre;
  return Math.round(v * k) / k;
};
const pieni = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));
const nome = (v) => (typeof v === 'string' && /^[a-z0-9_-]{1,40}$/i.test(v) ? v : null);

const arco = (a) =>
  pieni({
    ...Object.fromEntries(['partenza', 'arrivo', 'minimo', 'massimo', 'primo'].map((k) => [k, numero(a?.[k], -180, 180)])),
    meta: numero(a?.meta, -5, 5, 2),
    ricavato: a?.ricavato === true ? true : null,
  });
const ripetizione = (r) => ({
  ...pieni({ dal: numero(r?.dal, 0, 3600, 2), inizio: numero(r?.inizio, 0, 3600, 2), fine: numero(r?.fine, 0, 3600, 2) }),
  ...pieni({ salita: numero(r?.salita, 0.05, 60, 2), discesa: numero(r?.discesa, 0, 60, 2), sosta: numero(r?.sosta, 0, 60, 2) }),
  angoli: Object.fromEntries(
    ANGOLI.filter((a) => r?.angoli?.[a])
      .map((a) => [a, arco(r.angoli[a])])
      .filter(([, a]) => Object.keys(a).length),
  ),
  ...pieni({
    bacino: numero(r?.bacinoLato, -3, 3, 2),
    dentro: numero(r?.ginocchiaDentro, -3, 3, 2),
    mani: numero(r?.mani, -90, 90),
  }),
});
// Il bilanciere, oltre a ciò che sta già nel record della velocità.
const barra = (r) =>
  pieni({
    giuMedia: numero(r?.giuMedia, 0, 8, 3),
    giuPicco: numero(r?.giuPicco, 0, 10, 3),
    lungo: numero(r?.lungo, 0, 8, 3),
    deriva: numero(r?.deriva, -2, 2, 3),
    accelerazione: numero(r?.accelerazione, 0, 100, 2),
    zona: numero(r?.zona, 0, 1, 2),
  });

// Dal telefono al diario: solo valori possibili. Null se la ripresa non ha dato niente.
export function movimento(x, exerciseId) {
  const ripresa = numero(x?.ripresa, 1e12, 1e13, 0);
  if (!exerciseId || !ripresa) return null;
  const c = x.corpo && VISTE.includes(x.corpo.vista) && Array.isArray(x.corpo.ripetizioni) ? x.corpo : null;
  const b = Array.isArray(x.ripetizioni) ? x.ripetizioni.map(barra) : [];
  if (!c && !b.some((r) => Object.keys(r).length)) return null;
  return {
    id: `mov-${ripresa}`,
    tipo: TIPO,
    exerciseId,
    ripresa,
    date: dateStr(new Date(ripresa)),
    misurata: numero(x.misurata, 1e12, 1e13, 0) || ripresa,
    ...pieni({ workoutId: nome(x.seduta), serie: nome(x.serie), kg: numero(x.kg, 0.5, 999, 2), variante: nome(x.variante) }),
    corpo: !!c,
    vista: c?.vista ?? null,
    ...(c
      ? pieni({
          metodo: numero(c.metodo, 1, 1000, 0),
          stimatore: nome(c.stimatore),
          fps: numero(c.fps, 0, 1000),
          copertura: numero(c.copertura, 0, 1, 2),
          difetti: Array.isArray(c.difetti) ? c.difetti.filter((d) => DIFETTI.includes(d)) : [],
        })
      : { difetti: [] }),
    ripetizioni: c ? c.ripetizioni.slice(0, 100).map(ripetizione) : [],
    ...(b.some((r) => Object.keys(r).length) ? { barra: b } : {}),
  };
}

// ---- archivio: le stesse regole della velocità (vale la misura più recente, una eliminata non torna da sola)
const tutti = async (repo) => (await repo.backend.getAll('kv')).filter((x) => x.tipo === TIPO);
export async function salvaMovimenti(repo, exerciseId, misure) {
  const nuovi = (misure || []).map((x) => movimento(x, exerciseId)).filter(Boolean);
  if (!nuovi.length) return 0;
  const prima = new Map((await tutti(repo)).map((x) => [x.id, x]));
  const at = new Date().toISOString();
  const scrivi = nuovi
    .filter((x) => !(prima.get(x.id)?.misurata >= x.misurata))
    .map((x) => ({ ...x, createdAt: prima.get(x.id)?.createdAt || at, updatedAt: at }));
  if (scrivi.length) await repo.backend.batch(scrivi.map((put) => ({ store: 'kv', put })));
  return scrivi.length;
}
export const elencaMovimenti = async (repo, exerciseId = null) =>
  (await tutti(repo)).filter((x) => !x.deletedAt && (!exerciseId || x.exerciseId === exerciseId)).sort((a, b) => a.ripresa - b.ripresa);
export async function eliminaMovimento(repo, id, eliminato = true) {
  const x = await repo.backend.get('kv', id);
  if (x?.tipo !== TIPO) return null;
  const at = new Date().toISOString();
  await repo.backend.put('kv', { ...x, deletedAt: eliminato ? at : null, updatedAt: at });
  return x;
}
