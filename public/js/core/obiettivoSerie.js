// L'obiettivo di oggi per un esercizio a carico e ripetizioni: una riga sola sopra i campi della serie, con le regole che ci sono
// già (doppia progressione: prima le ripetizioni, poi il carico dopo almeno due sedute). L'app lo mostra, non lo applica mai da sola.
// La ripetizione in più quando lo sforzo è nell'obiettivo è una scelta applicata (docs/PROGRAMMAZIONE.md, «Obiettivo di oggi»).
//
// Restituisce { tipo, kg, reps, motivo } oppure null se non c'è un obiettivo onesto da proporre.
//   tipo: 'aumenta' | 'riduci' | 'stima' | 'una-in-piu' | 'conferma' | 'ripeti' | 'prima'
import { margineBasta } from './progressione.js';

export function obiettivoSerie({ plan, sedute = [], decisione = null, formula = null, consentiAumenti = true }) {
  if (!plan || !(plan.repsMin > 0 || plan.repsMax > 0)) return null;
  const min = plan.repsMin || plan.repsMax;
  const max = plan.repsMax || plan.repsMin;
  if (decisione?.azione === 'chiedi') return null;
  if (decisione?.azione === 'aumenta' && decisione.kg) return { tipo: 'aumenta', kg: decisione.kg, reps: min, motivo: decisione.motivo };
  // rientro dopo una pausa: carico più leggero (o, senza carico, le ripetizioni minime)
  if (decisione?.azione === 'rientro') return { tipo: 'riduci', rientro: true, kg: decisione.kg || null, reps: min, motivo: decisione.motivo };
  if (decisione?.azione === 'riduci' && decisione.kg) return { tipo: 'riduci', kg: decisione.kg, reps: null, motivo: decisione.motivo };
  const fatte = sedute.filter((s) => !s.saltato && s.righe > 0 && s.minimo > 0);
  const ultima = fatte[fatte.length - 1];
  if (!ultima) {
    if (formula?.kg) return { tipo: 'stima', kg: formula.kg, reps: min, motivo: formula.motivo };
    return { tipo: 'prima', kg: null, reps: min, motivo: `Prima volta: scegli un carico con cui fai ${min} ripetizioni${plan.rpe ? ` a RPE ${plan.rpe}` : ' con una tecnica pulita'}.` };
  }
  if (ultima.caricoMisto) return null; // carichi diversi serie per serie: restano quelli, non se ne propone uno solo
  const kg = ultima.caricoTop;
  const reps = ultima.minimo;
  const ripeti = (motivo) => ({ tipo: 'ripeti', kg, reps, motivo });
  if (ultima.disagio) return ripeti('La volta scorsa hai segnalato disagio: ripeti, senza aggiungere.');
  if (!ultima.tutteFatte) return ripeti('La volta scorsa non hai finito tutte le serie: completa prima quelle.');
  if (!consentiAumenti) return ripeti('Non è il momento di aggiungere (gara vicina, rientro o sforzo molto alto): ripeti bene.');
  if (plan.rpe > 0 && ultima.sforzoNoto && ultima.sforzoMedio > plan.rpe) return ripeti(`La volta scorsa lo sforzo era oltre RPE ${plan.rpe}: ripeti e cerca di farlo pesare meno.`);
  const senzaSforzo = plan.rpe > 0 && !ultima.sforzoNoto;
  if (decisione?.ripetizioniExtra && reps >= max && reps < decisione.ripetizioniExtra) return { tipo: 'una-in-piu', kg, reps: reps + 1, motivo: decisione.motivo };
  if (reps >= max) {
    return { tipo: 'conferma', kg, reps: max, motivo: senzaSforzo ? 'Sei in cima alla fascia: ripeti e segna la fatica dell\'ultima serie, serve per salire.' : 'Sei in cima alla fascia: un\'altra seduta così e si può salire di carico.' };
  }
  return { tipo: 'una-in-piu', kg, reps: reps + 1, motivo: senzaSforzo ? 'Una ripetizione più dell\'ultima volta, se le ultime serie erano comode (la fatica non era segnata).' : 'Una ripetizione più dell\'ultima volta, allo stesso carico.' };
}

// L'obiettivo da mostrare adesso: quello calcolato all'inizio della seduta, oppure l'aumento se l'utente ha risposto che gli
// avanzavano abbastanza ripetizioni (domanda sul margine). Le sedute iniziate con la versione precedente non hanno `obiettivo`.
export function obiettivoAttuale(c) {
  if (!c) return null;
  const dec = c.decisione;
  const margine = dec?.margine;
  if (margine && c.margineRisposta && margineBasta(c.margineRisposta.v, margine.rpe)) {
    return { tipo: 'aumenta', kg: margine.a, reps: margine.ripetizioni, da: margine.da, motivo: 'Con quel margine puoi salire.' };
  }
  const o = c.obiettivo
    || (dec && ['aumenta', 'riduci'].includes(dec.azione) && dec.kg ? { tipo: dec.azione, kg: dec.kg, reps: dec.ripetizioni, motivo: dec.motivo } : null);
  if (!o) return null;
  return { ...o, da: ['aumenta', 'riduci'].includes(o.tipo) ? dec?.da ?? null : o.tipo === 'stima' ? null : o.kg };
}

// Le serie di lavoro ancora da fare che l'obiettivo può aggiornare senza sovrascrivere ciò che l'utente ha scritto, e se sono già
// così. `inAttesa`: righe non ancora fatte.
export function applicaObiettivo(o, inAttesa) {
  // carichi diversi da quelli di partenza o dall'obiettivo: l'utente ha già scelto, l'obiettivo si legge soltanto
  const allineate = o.kg == null || inAttesa.every((s) => s.load == null || o.da == null || s.load === o.da || s.load === o.kg);
  const gia = inAttesa.length > 0 && inAttesa.every((s) => (o.kg == null || s.load === o.kg) && (o.reps == null || s.reps === o.reps));
  const modificabili = !allineate || gia ? [] : inAttesa.filter((s) => (o.kg == null || s.load === o.kg || (!s.caricoManuale && (!(s.load > 0) || s.autoLoad)
      && (o.tipo !== 'riduci' || s.load > o.kg) && (o.tipo !== 'aumenta' || s.load == null || s.load < o.kg)))
    && (o.reps == null || s.reps === o.reps || !s.doseManuale)
    && !((o.kg == null || s.load === o.kg) && (o.reps == null || s.reps === o.reps)));
  return { modificabili: modificabili.map((s) => s.id), gia };
}

// «Prova», «Scendi a», «Riparti da»: come si legge l'obiettivo in Oggi e in seduta.
export const prefissoObiettivo = (o) => (o?.tipo === 'aumenta' ? 'Prova ' : o?.rientro ? 'Riparti da ' : o?.tipo === 'riduci' ? 'Scendi a ' : '');
