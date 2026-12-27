// Velocità del bilanciere misurata dal video (solo app nativa: la misura la fa il telefono, `ios-nativa/Nucleo/.../Bilanciere`). Qui ci sono
// solo i numeri: quali esercizi si misurano, il record da conservare, il riassunto e il confronto a parità di carico. È una descrizione:
// nessun giudizio sull'esecuzione, nessun massimale ricavato dalla velocità, nessuna modifica alla scheda.
import { dateStr } from './dates.js';
import { p } from './parametri.js';

export const TIPO_VELOCITA = 'velocita';

// Un disco che sale e scende. Nella landmine il bilanciere gira attorno a un punto fermo; nelle tenute non si muove.
export const misurabile = (ex) => ex?.measure === 'kg_reps' && !!ex.equipment?.some((a) => a === 'bilanciere' || a === 'trap-bar') && !ex.equipment.includes('landmine');

const numero = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 1000) / 1000 : null);

// Dal telefono al diario: solo valori possibili, altrimenti null. L'identificativo è il momento della ripresa: rimisurarla aggiorna lo stesso record.
export function misuraVelocita(x, exerciseId) {
  const ripresa = numero(x?.ripresa, 1e12, 1e13);
  if (!exerciseId || !ripresa || !['buona', 'discreta', 'scarsa'].includes(x.qualita) || !Array.isArray(x.ripetizioni)) return null;
  const ripetizioni = x.ripetizioni.map((r) => ({
    media: numero(r?.media, 0.01, 5), picco: numero(r?.picco, 0.01, 8), corsa: numero(r?.corsa, 0.03, 2.5), salita: numero(r?.salita, 0.05, 30),
    discesa: numero(r?.discesa, 0, 60), sosta: numero(r?.sosta, 0, 60), lato: numero(r?.lato, 0, 2), certa: r?.certa === true,
  })).filter((r) => r.media && r.corsa);
  return {
    id: `vel-${ripresa}`, tipo: TIPO_VELOCITA, exerciseId, ripresa, date: dateStr(new Date(ripresa)), misurata: numero(x.misurata, 1e12, 1e13) || ripresa,
    workoutId: typeof x.seduta === 'string' && x.seduta ? x.seduta : null, kg: numero(x.kg, 0.5, 999), disco: numero(x.disco, 0.1, 0.6), fps: numero(x.fps, 1, 1000),
    qualita: x.qualita, margine: numero(x.margine, 0, 2) || 0, ripetizioni,
  };
}

// Vale la misura più recente della stessa ripresa: una già salvata non si riscrive e una eliminata non torna da sola.
export const unisciVelocita = (prima, nuova, at) => (prima && !(nuova.misurata > prima.misurata) ? null : { ...nuova, createdAt: prima?.createdAt || at, updatedAt: at });

// La più veloce, l'ultima e quanto è calata: contano solo le ripetizioni viste per intero.
export function riassuntoVelocita(m) {
  const certe = (m?.ripetizioni || []).filter((r) => r.certa);
  if (!certe.length) return null;
  const migliore = Math.max(...certe.map((r) => r.media));
  const ultima = m.ripetizioni.at(-1);
  const calo = certe.length > 1 && ultima.certa ? (migliore - ultima.media) / migliore : null;
  return { migliore, ultima: ultima.certa ? ultima.media : null, calo, quante: m.ripetizioni.length };
}

// Le misure che si possono mettere a confronto: carico scritto e qualità non scarsa. Per ogni giorno la ripetizione più veloce.
const utili = (misure) => misure.filter((m) => !m.deletedAt && m.kg && m.qualita !== 'scarsa' && riassuntoVelocita(m));
export function perCarico(misure) {
  const c = new Map();
  for (const m of utili(misure)) {
    const { migliore } = riassuntoVelocita(m);
    if (!c.has(m.kg)) c.set(m.kg, new Map());
    const g = c.get(m.kg);
    if (!g.has(m.date) || g.get(m.date).y < migliore) g.set(m.date, { date: m.date, y: migliore, margine: m.margine });
  }
  return [...c].map(([kg, g]) => ({ kg, punti: [...g.values()].sort((a, b) => a.date.localeCompare(b.date)) }))
    .sort((a, b) => b.punti.length - a.punti.length || b.punti.at(-1).date.localeCompare(a.punti.at(-1).date) || b.kg - a.kg);
}

// Rispetto all'ultimo altro giorno con lo stesso carico. Una differenza più piccola di quella che si può distinguere si dice «come».
export function confrontoVelocita(m, misure) {
  const ora = utili([m])[0] && riassuntoVelocita(m);
  if (!ora) return null;
  const prima = perCarico(misure).find((c) => c.kg === m.kg)?.punti.filter((x) => x.date < m.date).at(-1);
  if (!prima) return null;
  const differenza = ora.migliore - prima.y;
  const soglia = Math.max(p('velocita.differenza'), Math.hypot(m.margine, prima.margine));
  return { prima, differenza, verso: Math.abs(differenza) < soglia ? 'pari' : differenza > 0 ? 'su' : 'giu' };
}
