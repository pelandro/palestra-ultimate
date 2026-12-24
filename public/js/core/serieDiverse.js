// Serie differenziate: in una stessa prescrizione le ultime serie possono essere più leggere (una percentuale del carico della
// serie pesante) e l'ultima può essere «libera» (quante ripetizioni riescono con buona tecnica).
// Nei dati: `sets` resta il TOTALE delle serie, così volume, durata, superset e schede già salvate non cambiano; i campi
// facoltativi sono `leggere: { sets, repsMin, repsMax, pct }` e `ultimaLibera`. In seduta le righe portano `leggera` o
// `libera`. La progressione e l'ultimo carico guardano solo le serie pesanti. Dati puri.
import { p } from './parametri.js';

const intero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const facoltativo = (v, min, max) => v == null || intero(v, min, max);

export const ammetteLeggere = (misura) => misura === 'kg_reps';
export const ammetteLibera = (misura) => misura === 'kg_reps' || misura === 'reps';

// Quante delle serie totali sono leggere (0 se non valide: una serie pesante deve restare).
export const serieLeggere = (pe) => (pe?.leggere && intero(pe.leggere.sets, 1, 19) && pe.leggere.sets < pe.sets ? pe.leggere.sets : 0);
export const seriePesanti = (pe) => (pe?.sets || 0) - serieLeggere(pe);
export const ripetizioniLeggere = (pe) => ({ repsMin: pe.leggere?.repsMin ?? pe.repsMin ?? null, repsMax: pe.leggere?.repsMax ?? pe.repsMax ?? null });

// La serie numero `indice` (da 0) della prescrizione.
export function tipoSerie(pe, indice) {
  const n = serieLeggere(pe);
  return { leggera: n > 0 && indice >= pe.sets - n, libera: !!pe?.ultimaLibera && indice === pe.sets - 1 };
}

// Perché i campi non valgono (testo per l'utente), oppure null. `misura` facoltativa: senza, non si controlla l'esercizio.
export function erroreSerieDiverse(pe, misura = null) {
  const l = pe?.leggere;
  if (l != null) {
    if (typeof l !== 'object' || Array.isArray(l)) return 'Le serie leggere non sono scritte nel modo previsto.';
    if (misura && !ammetteLeggere(misura)) return 'Le serie leggere valgono solo per gli esercizi con carico e ripetizioni.';
    if (!intero(l.sets, 1, 19) || !(l.sets < pe.sets)) return 'Le serie leggere devono essere almeno 1 e meno delle serie totali.';
    if (!intero(l.pct, p('serie.leggeraPctMin'), p('serie.leggeraPctMax'))) return `Il carico delle serie leggere va dal ${p('serie.leggeraPctMin')}% al ${p('serie.leggeraPctMax')}%.`;
    if (!facoltativo(l.repsMin, 1, 100) || !facoltativo(l.repsMax, 1, 100) || (l.repsMin != null && l.repsMax != null && l.repsMin > l.repsMax)) return 'Controlla le ripetizioni delle serie leggere.';
  }
  if (pe?.ultimaLibera != null && typeof pe.ultimaLibera !== 'boolean') return 'L\'ultima serie libera si indica con sì o no.';
  if (pe?.ultimaLibera && misura && !ammetteLibera(misura)) return 'L\'ultima serie libera vale solo per gli esercizi a ripetizioni.';
  return null;
}

// I due campi da ricopiare quando una prescrizione si ricostruisce campo per campo (importazione, risposta di Claude).
export function campiSerieDiverse(pe) {
  const l = pe?.leggere;
  return {
    ...(l ? { leggere: { sets: l.sets, repsMin: l.repsMin ?? null, repsMax: l.repsMax ?? l.repsMin ?? null, pct: l.pct } } : {}),
    ...(pe?.ultimaLibera === true ? { ultimaLibera: true } : {}),
  };
}

// La prescrizione senza ciò che non vale più (cambiate le serie o l'esercizio): mai una serie leggera senza una pesante.
export function sistemaSerieDiverse(pe, misura = null) {
  const { leggere, ultimaLibera, ...resto } = pe;
  const n = leggere && (!misura || ammetteLeggere(misura)) ? Math.min(leggere.sets, (pe.sets || 0) - 1) : 0;
  if (n > 0) resto.leggere = { ...leggere, sets: n };
  if (ultimaLibera && (!misura || ammetteLibera(misura))) resto.ultimaLibera = true;
  return resto;
}

// Nuovo numero totale di serie: le pesanti restano, si tolgono o si aggiungono le leggere.
export function conSerie(pe, totale) {
  const pesanti = Math.min(seriePesanti(pe), totale);
  const { leggere, ...resto } = pe;
  resto.sets = totale;
  if (serieLeggere(pe) && totale > pesanti) resto.leggere = { ...leggere, sets: totale - pesanti };
  return resto;
}

// La parte rimasta di una prescrizione quando `fatte` serie sono già svolte sull'esercizio di prima (sostituzione in seduta).
export function restanti(pe, fatte, misura = null) {
  const rimaste = (pe.sets || 0) - fatte;
  const pesanti = Math.max(0, seriePesanti(pe) - fatte);
  if (serieLeggere(pe) && pesanti === 0) { // restano solo serie leggere: senza una pesante sono serie normali, con le loro ripetizioni
    const { leggere, ...resto } = pe;
    return sistemaSerieDiverse({ ...resto, ...ripetizioniLeggere(pe), sets: rimaste }, misura);
  }
  return sistemaSerieDiverse(conSerie(pe, rimaste), misura);
}

// Carico di una serie leggera, arrotondato al salto dell'attrezzo.
export function caricoLeggero(kgPesante, pct, passo) {
  if (!(kgPesante > 0) || !(pct > 0)) return null;
  const grezzo = (kgPesante * pct) / 100;
  if (!(passo > 0)) return Math.round(grezzo * 100) / 100;
  return Math.round(Math.max(passo, Math.round(grezzo / passo) * passo) * 100) / 100;
}
