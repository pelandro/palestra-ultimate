// Velocità del bilanciere misurata dal video (solo app nativa: la misura la fa il telefono, `ios-nativa/Nucleo/.../Bilanciere`). Qui ci sono
// solo i numeri: quali esercizi si misurano, il record da conservare, il riassunto e il confronto con sé stessi. Che cosa farne lo decidono
// `consiglioVelocita.js` (il peso) ed `esecuzione.js` (come si muove il bilanciere). Mai un massimale ricavato dalla velocità.
import { addDays, dateStr } from './dates.js';
import { eBalistico } from './stimabile.js';
import { p } from './parametri.js';

export const TIPO_VELOCITA = 'velocita';

// Un disco che sale e scende. Nella landmine il bilanciere gira attorno a un punto fermo; nelle tenute non si muove.
export const misurabile = (ex) => ex?.measure === 'kg_reps' && !!ex.equipment?.some((a) => a === 'bilanciere' || a === 'trap-bar') && !ex.equipment.includes('landmine');

// Quale velocità si legge: la media di tutta la salita nei lavori di forza, la massima in quelli di potenza (come negli studi sulle girate).
export const grandezza = (ex) => (eBalistico(ex) ? 'picco' : 'media');

const numero = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 1000) / 1000 : null);

const facoltativi = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));
const DIFETTI = ['pochiFotogrammi', 'lontano', 'coperto', 'profondita', 'sbieco', 'storto', 'mosso'];

// Dal telefono al diario: solo valori possibili, altrimenti null. L'identificativo è il momento della ripresa: rimisurarla aggiorna lo stesso record.
export function misuraVelocita(x, exerciseId) {
  const ripresa = numero(x?.ripresa, 1e12, 1e13);
  if (!exerciseId || !ripresa || !['buona', 'discreta', 'scarsa'].includes(x.qualita) || !Array.isArray(x.ripetizioni)) return null;
  const ripetizioni = x.ripetizioni.map((r) => ({
    media: numero(r?.media, 0.01, 5), picco: numero(r?.picco, 0.01, 8), corsa: numero(r?.corsa, 0.03, 2.5), salita: numero(r?.salita, 0.05, 30),
    discesa: numero(r?.discesa, 0, 60), sosta: numero(r?.sosta, 0, 60), lato: numero(r?.lato, 0, 2), certa: r?.certa === true,
    // il punto più lento della salita (quota 0–1 e velocità) e quanto la strada si stacca da quella delle altre (metri), se misurati
    ...facoltativi({ quota: numero(r?.quota, 0, 1), lenta: numero(r?.lenta, 0, 5), diversa: numero(r?.diversa, 0, 2) }),
  })).filter((r) => r.media && r.corsa);
  return {
    id: `vel-${ripresa}`, tipo: TIPO_VELOCITA, exerciseId, ripresa, date: dateStr(new Date(ripresa)), misurata: numero(x.misurata, 1e12, 1e13) || ripresa,
    workoutId: typeof x.seduta === 'string' && x.seduta ? x.seduta : null, kg: numero(x.kg, 0.5, 999), disco: numero(x.disco, 0.1, 0.6), fps: numero(x.fps, 1, 1000),
    qualita: x.qualita, margine: numero(x.margine, 0, 2) || 0, ripetizioni,
    // la serie della seduta che si stava filmando, che cosa ha disturbato la ripresa e se la verticale era nota (altrimenti «dritto» non si può dire)
    ...(typeof x.serie === 'string' && x.serie ? { serie: x.serie } : {}),
    ...(Array.isArray(x.difetti) ? { difetti: x.difetti.filter((d) => DIFETTI.includes(d)) } : {}),
    ...(typeof x.verticale === 'boolean' ? { verticale: x.verticale } : {}),
    // la variante dell'esercizio, se ce n'è più d'una (trap bar con maniglie alte o basse): la corsa cambia, quindi tra loro non si confrontano
    ...(typeof x.variante === 'string' && /^[a-z]{2,20}$/.test(x.variante) ? { variante: x.variante } : {}),
  };
}

// Vale la misura più recente della stessa ripresa: una già salvata non si riscrive e una eliminata non torna da sola.
export const unisciVelocita = (prima, nuova, at) => (prima && !(nuova.misurata > prima.misurata) ? null : { ...nuova, createdAt: prima?.createdAt || at, updatedAt: at });

// La più veloce, l'ultima e quanto è calata: contano solo le ripetizioni viste per intero. `campo`: vedi `grandezza`.
export function riassuntoVelocita(m, campo = 'media') {
  const certe = (m?.ripetizioni || []).filter((r) => r.certa && r[campo]);
  if (!certe.length) return null;
  const migliore = Math.max(...certe.map((r) => r[campo]));
  const ultima = m.ripetizioni.at(-1);
  const calo = certe.length > 1 && ultima.certa ? (migliore - ultima[campo]) / migliore : null;
  return { migliore, ultima: ultima.certa ? ultima[campo] : null, calo, quante: m.ripetizioni.length };
}

// Le misure che si possono mettere a confronto: carico scritto e qualità non scarsa. Per ogni giorno la ripetizione più veloce.
const utili = (misure, campo) => misure.filter((m) => !m.deletedAt && m.kg && m.qualita !== 'scarsa' && riassuntoVelocita(m, campo));
export function perCarico(misure, campo = 'media') {
  const c = new Map();
  for (const m of utili(misure, campo)) {
    const { migliore } = riassuntoVelocita(m, campo);
    if (!c.has(m.kg)) c.set(m.kg, new Map());
    const g = c.get(m.kg);
    if (!g.has(m.date) || g.get(m.date).y < migliore) g.set(m.date, { date: m.date, y: migliore, margine: m.margine });
  }
  return [...c].map(([kg, g]) => ({ kg, punti: [...g.values()].sort((a, b) => a.date.localeCompare(b.date)) }))
    .sort((a, b) => b.punti.length - a.punti.length || b.punti.at(-1).date.localeCompare(a.punti.at(-1).date) || b.kg - a.kg);
}

const mediana = (v) => { const o = [...v].sort((a, b) => a - b); const i = (o.length - 1) / 2; return (o[Math.floor(i)] + o[Math.ceil(i)]) / 2; };
const piccola = (campo) => p(campo === 'picco' ? 'velocita.differenzaPicco' : 'velocita.differenza');

// Stesso esercizio fatto nello stesso modo. Due varianti note e diverse non si confrontano; se di una non si sa niente (misure più vecchie, o
// esercizi con un modo solo) valgono come prima.
export const stessoModo = (a, b) => a.exerciseId === b.exerciseId && (!a.variante || !b.variante || a.variante === b.variante);

// Rispetto al proprio solito: la mediana degli ultimi giorni con lo stesso carico oppure, se quel carico è nuovo, la propria retta tra
// carico e velocità (mai oltre i carichi già misurati). `sicuro`: basta da solo, senza altri indizi. Una differenza più piccola di quella che si
// può distinguere è «pari». Restituisce {attesa, differenza, verso, soglia, giorni, dal, via, sicuro, altreOggi, stanco}, oppure null.
export function confrontoVelocita(m, misure, campo = 'media') {
  const ora = utili([m], campo)[0] && riassuntoVelocita(m, campo);
  if (!ora) return null;
  const altre = perCarico(misure.filter((x) => stessoModo(x, m) && x.date < m.date), campo);
  const stesso = altre.find((c) => c.kg === m.kg)?.punti.slice(-p('velocita.giorniSolito'));
  const base = stesso
    ? { attesa: mediana(stesso.map((x) => x.y)), margine: Math.max(...stesso.map((x) => x.margine)), giorni: stesso.length, dal: stesso.at(-1).date, via: 'stesso', sicuro: stesso.length >= p('velocita.giorniMin') }
    : retta(altre, m, campo);
  if (!base) return null;
  const { margine, ...resto } = base;
  const differenza = ora.migliore - base.attesa;
  const soglia = Math.max(piccola(campo), Math.hypot(m.margine, margine));
  // le altre serie di oggi con lo stesso peso: se la migliore era normale, questa è più lenta per la stanchezza, non perché oggi pesa di più
  const oggi = utili(misure.filter((x) => stessoModo(x, m) && x.id !== m.id && x.date === m.date && x.kg === m.kg && x.ripresa < m.ripresa), campo).map((x) => riassuntoVelocita(x, campo).migliore);
  const stanco = differenza <= -soglia && oggi.some((v) => v - base.attesa > -soglia);
  return { ...resto, differenza, soglia, altreOggi: oggi.length, stanco, verso: stanco || Math.abs(differenza) < soglia ? 'pari' : differenza > 0 ? 'su' : 'giu' };
}
// L'ultima seduta di un esercizio, per decidere la volta dopo: solo se lo stesso peso è stato misurato in almeno un altro paio di giorni.
export function velocitaDelGiorno(misure, ex, data, kg) {
  const campo = grandezza(ex);
  const sue = misure.filter((x) => x.exerciseId === ex?.id);
  const oggi = utili(sue.filter((x) => x.date === data && x.kg === kg), campo).sort((a, b) => riassuntoVelocita(b, campo).migliore - riassuntoVelocita(a, campo).migliore)[0];
  const c = oggi && confrontoVelocita(oggi, sue, campo);
  return c?.sicuro ? c : null;
}
// Più peso, meno velocità: per la stessa persona è quasi una linea. Serve più di un carico, abbastanza lontani, e misure che stiano sulla linea.
function retta(altre, m, campo) {
  const dal = addDays(m.date, -p('velocita.rettaGiorni'));
  const punti = altre.flatMap((c) => c.punti.filter((x) => x.date >= dal).map((x) => ({ ...x, kg: c.kg })));
  const kg = punti.map((x) => x.kg);
  const [min, max] = [Math.min(...kg), Math.max(...kg)];
  if (punti.length < p('velocita.rettaPunti') || min > max * (1 - p('velocita.rettaDistanzaPct') / 100) || m.kg < min || m.kg > max) return null;
  const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  const [mx, my] = [media(kg), media(punti.map((x) => x.y))];
  const pendenza = punti.reduce((a, x) => a + (x.kg - mx) * (x.y - my), 0) / punti.reduce((a, x) => a + (x.kg - mx) ** 2, 0);
  const a = (x) => my + pendenza * (x - mx);
  if (pendenza >= 0 || punti.some((x) => Math.abs(x.y - a(x.kg)) > piccola(campo))) return null;
  const date = [...new Set(punti.map((x) => x.date))].sort();
  return { attesa: a(m.kg), margine: Math.max(...punti.map((x) => x.margine)), giorni: date.length, dal: date.at(-1), via: 'retta', sicuro: date.length >= p('velocita.giorniMin') };
}
