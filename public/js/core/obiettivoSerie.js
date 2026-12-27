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
  // saltato o sostituito spesso: prima la domanda. Mai finito: l'obiettivo resta, è proprio finire le serie
  if (decisione?.azione === 'chiedi' && decisione.domanda?.tipo !== 'non-finito') return null;
  // a quali serie si riferisce il carico: solo le più pesanti, solo un lato, o tutte
  const dove = { ...(decisione?.soloTop ? { soloTop: true } : {}), ...(decisione?.lato ? { lato: decisione.lato } : {}), ...(decisione?.lati ? { lati: decisione.lati } : {}) };
  if (decisione?.azione === 'aumenta' && decisione.kg) return { tipo: 'aumenta', kg: decisione.kg, reps: min, motivo: decisione.motivo, ...dove };
  // rientro dopo una pausa: carico più leggero (o, senza carico, le ripetizioni minime)
  if (decisione?.azione === 'rientro') return { tipo: 'riduci', rientro: true, kg: decisione.kg || null, reps: min, motivo: decisione.motivo, ...dove };
  if (decisione?.azione === 'riduci' && decisione.kg) return { tipo: 'riduci', kg: decisione.kg, reps: null, motivo: decisione.motivo, ...dove };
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
    return { tipo: 'aumenta', kg: margine.a, reps: margine.ripetizioni, da: margine.da, motivo: 'Con quel margine puoi salire.', ...(dec.soloTop ? { soloTop: true } : {}), ...(dec.lato ? { lato: dec.lato } : {}) };
  }
  const o = c.obiettivo
    || (dec && ['aumenta', 'riduci'].includes(dec.azione) && dec.kg ? { tipo: dec.azione, kg: dec.kg, reps: dec.ripetizioni, motivo: dec.motivo } : null);
  if (!o) return null;
  return { ...o, da: ['aumenta', 'riduci'].includes(o.tipo) ? dec?.da ?? null : o.tipo === 'stima' ? null : o.kg };
}

// Il carico che l'obiettivo chiede a una riga: {kg, da}, oppure null se l'obiettivo non la riguarda (altro lato, serie più leggere).
function bersaglio(o, s) {
  if (o.lati) { const x = o.lati[s.side]; return x ? { kg: x.a, da: x.da } : null; }
  if (o.lato && s.side !== o.lato) return null;
  if (o.soloTop && s.load !== o.da && s.load !== o.kg) return null;
  return { kg: o.kg, da: o.da };
}

// Le serie di lavoro ancora da fare che l'obiettivo può aggiornare senza sovrascrivere ciò che l'utente ha scritto, e se sono già
// così. `inAttesa`: righe non ancora fatte.
export function applicaObiettivo(o, inAttesa) {
  const righe = inAttesa.map((s) => ({ s, b: bersaglio(o, s) })).filter((x) => x.b);
  const uguale = ({ s, b }) => (b.kg == null || s.load === b.kg) && (o.reps == null || s.reps === o.reps);
  // carichi diversi da quelli di partenza o dall'obiettivo: l'utente ha già scelto, l'obiettivo si legge soltanto
  const allineate = righe.every(({ s, b }) => b.kg == null || s.load == null || b.da == null || s.load === b.da || s.load === b.kg);
  const gia = righe.length > 0 && righe.every(uguale);
  // la correzione di oggi vale anche per i pesi messi con un tocco dall'obiettivo di inizio seduta; un peso scritto a mano resta
  const modificabili = !allineate || gia ? [] : o.correzione ? righe.filter((x) => !uguale(x) && !x.s.caricoManuale) : righe.filter(({ s, b }) => (b.kg == null || s.load === b.kg || (!s.caricoManuale && (!(s.load > 0) || s.autoLoad)
      && (o.tipo !== 'riduci' || s.load == null || s.load > b.kg) && (o.tipo !== 'aumenta' || s.load == null || s.load < b.kg)))
    && (o.reps == null || s.reps === o.reps || !s.doseManuale)
    && !uguale({ s, b }));
  return { modificabili: modificabili.map(({ s }) => s.id), gia };
}

// Scrive l'obiettivo nelle righe scelte (`ids`, da applicaObiettivo) e adegua le serie leggere non toccate dall'utente (`leggero`: carico
// delle leggere, se la prescrizione le prevede). Restituisce la riga di seduta nuova.
export function scriviObiettivo(entry, o, ids, { now, leggero = null }) {
  return {
    ...entry,
    sets: entry.sets.map((s) => {
      if (ids.includes(s.id)) {
        const kg = bersaglio(o, s)?.kg;
        return { ...s, ...(kg ? { load: kg, autoLoad: false, autoBodyweight: false } : {}), ...(o.reps ? { reps: o.reps } : {}), ...(o.correzione ? { corretta: { da: o.da } } : {}), updatedAt: now };
      }
      return leggero && s.leggera && !s.done && !s.deletedAt && !s.caricoManuale ? { ...s, load: leggero, autoLoad: true, autoBodyweight: false, updatedAt: now } : s;
    }),
    // la correzione di oggi resta scritta nella seduta, separata da ciò che era stato proposto all'inizio
    ...(o.correzione ? { correzione: { da: o.da, a: o.kg, motivo: o.motivo, at: now } } : { caricoProposto: { ...entry.caricoProposto, applicato: o.kg, applicatoAt: now } }),
  };
}

// «Prova», «Scendi a», «Riparti da»: come si legge l'obiettivo in Oggi e in seduta. `suffissoObiettivo` dice a quali serie si riferisce.
export const prefissoObiettivo = (o) => (o?.correzione ? '' : o?.tipo === 'aumenta' ? 'Prova ' : o?.rientro ? 'Riparti da ' : o?.tipo === 'riduci' ? 'Scendi a ' : '');
export const suffissoObiettivo = (o) => (o?.soloTop ? ', serie più pesante' : o?.lato ? `, ${o.lato === 'dx' ? 'destra' : 'sinistra'}` : '');
