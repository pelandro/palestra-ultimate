// Una seduta con circa metà delle serie (vigilia di una gara, ultima settimana del blocco, settimana leggera). Prevenzione e mobilità
// restano intere; le serie pesanti si tengono e si tolgono prima le leggere. Dati puri.
import { conSerie } from './serieDiverse.js';

// Settimana di gara o torneo (0.57): solo i salti, circa dimezzati; il resto resta com'è e l'intensità non cambia.
export function sedutaPochiSalti(sessione, exMap) {
  return { ...sessione, exercises: sessione.exercises.map((pe) => {
    const ex = exMap.get(pe.exerciseId);
    if (ex?.categoria !== 'pliometria' || (ex.laterality === 'unilaterale' && !pe.perLato)) return pe;
    return conSerie(pe, Math.max(1, Math.ceil(pe.sets / 2)));
  }) };
}

export function sedutaAlleggerita(sessione, exMap) {
  return { ...sessione, exercises: sessione.exercises.map((pe) => {
    const ex = exMap.get(pe.exerciseId);
    if (!ex || ['mobilita', 'prevenzione'].includes(pe.ruolo || ex.ruolo)) return pe;
    if (ex.laterality === 'unilaterale' && !pe.perLato) return pe; // prescrizioni storiche a righe
    // restano le serie pesanti e si tolgono prima le leggere; in una giornata leggera niente serie «libera»
    const { ultimaLibera, ...ridotta } = conSerie(pe, Math.max(1, Math.ceil(pe.sets / 2)));
    return ridotta;
  }) };
}
