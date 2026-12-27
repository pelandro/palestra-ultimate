// Una ripresa contro le altre dello stesso esercizio. Si confrontano solo se sono state fatte allo stesso modo: stessa vista, stessa variante,
// stesso modo di misurare. Altrimenti la differenza direbbe com'era messo il telefono, non come ti muovi.
import { s } from './soglie.js';
import { tipico, tondo } from './tecnica.js';

export const simili = (a, b) =>
  a.exerciseId === b.exerciseId &&
  a.corpo &&
  b.corpo &&
  a.vista === b.vista &&
  (a.variante ?? null) === (b.variante ?? null) &&
  a.metodo === b.metodo &&
  a.stimatore === b.stimatore;
// Difetti che spostano gli angoli: una ripresa così si guarda, ma non fa storia.
const STORTA = ['sbieco', 'nonDiLato', 'nonDiFronte', 'storto', 'piccolo'];
const buona = (v) => v.vista === 'lato' && !v.difetti.some((d) => STORTA.includes(d));

// Quale numero riassume un angolo in una serie, per vederlo nel tempo.
export const TEMPO = {
  coscia: { campo: 'minimo', nome: 'Profondità', dice: "Coscia rispetto all'orizzontale nel punto più basso: 0° è parallela, sotto zero è più giù." },
  tronco: { campo: 'massimo', nome: 'Busto', dice: 'Quanto si inclina il busto, dalla verticale, nel punto più piegato.' },
  ginocchio: { campo: 'massimo', nome: 'Ginocchio', dice: 'Quanto si piega il ginocchio, nel punto più piegato.' },
  anca: { campo: 'massimo', nome: 'Anca', dice: "Quanto si piega l'anca, nel punto più piegato." },
  gomito: { campo: 'massimo', nome: 'Gomito', dice: 'Quanto si piega il gomito, nel punto più piegato.' },
};

const mediana = (v) => {
  const o = [...v].sort((a, b) => a - b);
  return (o[Math.floor((o.length - 1) / 2)] + o[Math.ceil((o.length - 1) / 2)]) / 2;
};
// Un valore per giorno (la mediana delle serie), solo tra riprese simili all'ultima buona.
export function nelTempo(movimenti, angolo, rispetto = null) {
  const buone = movimenti.filter((v) => !v.deletedAt && v.corpo && buona(v));
  const modello = rispetto || buone.at(-1);
  if (!modello || !TEMPO[angolo]) return [];
  const giorni = new Map();
  for (const v of buone.filter((x) => simili(x, modello))) {
    const y = tipico(v, angolo, TEMPO[angolo].campo);
    if (y != null) giorni.set(v.date, [...(giorni.get(v.date) || []), y]);
  }
  return [...giorni].sort(([a], [b]) => a.localeCompare(b)).map(([date, y]) => ({ date, y: mediana(y) }));
}

// Che cosa è diverso dal proprio solito: solo differenze più grandi di quelle che fa la posizione del telefono.
export function rispettoAlSolito(v, movimenti, p) {
  if (!v?.corpo || !buona(v)) return [];
  return p.angoli
    .filter((a) => TEMPO[a])
    .map((angolo) => {
      const prima = nelTempo(
        movimenti.filter((x) => x.date < v.date),
        angolo,
        v,
      ).slice(-s('serie.giorniSolito'));
      const ora = tipico(v, angolo, TEMPO[angolo].campo);
      if (prima.length < s('serie.giorniMin') || ora == null) return null;
      const solito = mediana(prima.map((x) => x.y));
      return {
        angolo,
        nome: TEMPO[angolo].nome,
        ora,
        solito,
        di: ora - solito,
        diverso: Math.abs(ora - solito) >= s('angolo.cambioSedute'),
        giorni: prima.length,
      };
    })
    .filter(Boolean);
}
const COME = {
  coscia: (d) => (d > 0 ? 'scendi meno' : 'scendi di più'),
  tronco: (d) => (d > 0 ? 'il busto si piega di più' : 'il busto resta più dritto'),
  ginocchio: (d) => (d > 0 ? 'il ginocchio si piega di più' : 'il ginocchio si piega meno'),
  anca: (d) => (d > 0 ? "l'anca si piega di più" : "l'anca si piega meno"),
  gomito: (d) => (d > 0 ? 'il gomito si piega di più' : 'il gomito si piega meno'),
};
const PRIMA = ['coscia', 'tronco', 'gomito', 'anca', 'ginocchio'];
export function fraseSolito(diversi) {
  if (!diversi.length) return null;
  // se cambia la profondità cambiano per forza anche anca e ginocchio: si dice una volta sola
  const tutti = PRIMA.map((a) => diversi.find((x) => x.angolo === a && x.diverso)).filter(Boolean);
  const d = tutti.some((x) => x.angolo === 'coscia') ? tutti.filter((x) => !['anca', 'ginocchio'].includes(x.angolo)) : tutti;
  if (!d.length) return `Come nelle altre riprese (${diversi[0].giorni} giorni).`;
  return `Rispetto al tuo solito ${d.map((x) => `${COME[x.angolo](x.di)} (circa ${Math.abs(tondo(x.di))}°)`).join(', ')}.`;
}
