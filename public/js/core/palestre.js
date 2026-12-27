// «Oggi sono in un'altra palestra» (0.73): con altri attrezzi cambiano solo gli esercizi che lì non si possono fare, solo per quella seduta. Ogni
// sostituto fa lo stesso lavoro con un altro attrezzo (le regole di core/sostituzione.js) e tiene serie e ripetizioni; se nel catalogo non c'è, l'esercizio si
// salta e lo si dice. La scheda non cambia. Le palestre salvate stanno nelle impostazioni: `palestre: [{ id, nome, attrezzatura }]`, facoltativo.
import { attrezzaturaPerScheda } from './elenco.js';
import { alternativePerMotivo, confrontoEsercizi } from './sostituzione.js';
import { conAltroEsercizio } from './progressione.js';

export const LIBERO = 'corpo-libero';
export const siPuoFare = (ex, attrezzi) => attrezzaturaPerScheda(ex, [...new Set([LIBERO, ...attrezzi])]) !== 'manca';

function alternative(ex, { esercizi, attrezzi, evita, preferiti, presenti }) {
  const qui = esercizi.filter((e) => siPuoFare(e, attrezzi));
  for (const motivo of ['occupato', 'non-piace']) {
    const xs = alternativePerMotivo({ ex, esercizi: qui, motivo, attrezzi: [LIBERO, ...attrezzi], evita, presenti, preferiti });
    if (xs.length) return xs.map((x) => x.ex);
  }
  return [];
}

// `scelte`: { [id della prescrizione]: id dell'esercizio scelto a mano }. Restituisce { session, cambi: [{ peId, da, a, confronto, altre }] }; `a` null = si salta.
export function adattaPalestra({ seduta, exMap, esercizi = [...exMap.values()], attrezzi, evita = [], preferiti = [], scelte = {} }) {
  const presenti = seduta.exercises.map((pe) => pe.exerciseId).filter((id) => siPuoFare(exMap.get(id), attrezzi));
  const cambi = []; const exercises = [];
  for (const pe of seduta.exercises) {
    const ex = exMap.get(pe.exerciseId);
    if (!ex || siPuoFare(ex, attrezzi)) { exercises.push(pe); continue; }
    const altre = alternative(ex, { esercizi, attrezzi, evita, preferiti, presenti });
    const a = exMap.get(scelte[pe.id]) || altre[0] || null;
    cambi.push({ peId: pe.id, da: ex, a, confronto: a ? confrontoEsercizi(ex, a) : null, altre: altre.filter((e) => e !== a) });
    if (!a) continue;
    presenti.push(a.id); exercises.push(conAltroEsercizio(pe, ex, a));
  }
  // chi seguiva in superset un esercizio che oggi si salta si fa da solo
  const saltati = new Set(cambi.filter((c) => !c.a).map((c) => c.peId));
  const primo = new Set(seduta.exercises.filter((pe, i) => pe.abbinato && saltati.has(seduta.exercises[i - 1]?.id)).map((pe) => pe.id));
  return { session: { ...seduta, exercises: exercises.map((pe) => (primo.has(pe.id) ? { ...pe, abbinato: false } : pe)) }, cambi };
}
