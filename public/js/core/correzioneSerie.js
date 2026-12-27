// Correzione dopo la prima serie (0.63): se la prima serie dice che il carico di oggi è chiaramente sbagliato, si propone di spostare
// di UN passo le serie rimaste. Vale solo per oggi, si applica solo con un tocco e non cambia né la scheda né il carico della volta
// dopo: le righe corrette ricordano il carico di partenza (`corretta: { da }`) e la progressione guarda le altre.
// È l'eccezione approvata dall'utente alla regola delle due sedute. Quanto correggere non è studiato: un passo solo è una scelta
// applicata (docs/PROGRAMMAZIONE.md, «Correzione dopo la prima serie»). Dati puri.
import { visibleSets } from './workout.js';
import { isWrittenLoad } from './normalizza.js';
import { rpeSerie } from './calc.js';
import { andamentoSignificativo } from './stimabile.js';
import { p } from './parametri.js';

const fmt = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
// ripetizioni previste a un altro carico, fermandosi allo sforzo dell'obiettivo (inverso di Epley, la stessa formula delle stime)
export const previste = (possibili, da, a, riserva) => Math.floor(30 * ((da * (1 + possibili / 30)) / a - 1) - riserva + 1e-9);

// Restituisce un obiettivo per le serie rimaste, nella stessa forma di obiettivoSerie.js ({tipo, kg, da, reps, motivo, correzione: true}),
// oppure null. `passo`: salto dell'attrezzo. Si guarda solo la PRIMA serie pesante: fatta la seconda, l'utente ha già deciso.
export function correzioneOggi(entry, ex, passo) {
  const pe = entry?.plan;
  if (!pe || entry.stopped || entry.skipped || entry.correzione || entry.measure !== 'kg_reps' || !andamentoSignificativo(ex)) return null;
  const min = pe.repsMin || pe.repsMax; const max = pe.repsMax || pe.repsMin;
  if (!(min > 0) || !(passo > 0)) return null;
  const pesanti = visibleSets(entry).filter((s) => !s.warmup && !s.leggera);
  const fatte = pesanti.filter((s) => s.done);
  // una serie: una riga, oppure Dx e Sx insieme (con lo stesso carico: con carichi diversi ogni lato ha già la sua regola)
  const prima = fatte.filter((s) => s === fatte[0] || (fatte[0].coppia && s.coppia === fatte[0].coppia));
  const resto = pesanti.filter((s) => !s.done);
  if (!prima.length || fatte.length > prima.length || !resto.length || prima.some((s) => s.flag || !isWrittenLoad(s) || !(s.reps > 0))) return null;
  const da = prima[0].load;
  // chi ha già scelto carichi diversi per le serie dopo (piramide, o corretti a mano) sa che cosa vuole fare
  if (prima.some((s) => s.load !== da) || resto.some((s) => s.load !== da)) return null;
  const reps = Math.min(...prima.map((s) => s.reps));
  const sforzi = prima.map(rpeSerie).filter((x) => x != null);
  const rpe = sforzi.length ? Math.max(...sforzi) : null;
  const obiettivo = pe.rpe > 0 ? pe.rpe : null;
  const fascia = min === max ? `${min}` : `${min}–${max}`;
  const riserva = obiettivo != null ? 10 - obiettivo : 0;
  const dati = [`Prima serie: ${fmt(da)} kg × ${reps}${rpe != null ? `, RPE ${fmt(rpe)}` : ', fatica non segnata'}`, `Obiettivo: ${fascia} ripetizioni${obiettivo != null ? ` a RPE ${fmt(obiettivo)}` : ''}`];
  const esito = (tipo, a, perche) => {
    const possibili = reps + (rpe != null ? 10 - rpe : tipo === 'riduci' ? 0 : riserva);
    return { tipo, correzione: true, kg: a, da, reps: Math.min(max, Math.max(min, previste(possibili, da, a, riserva))), motivo: `${perche} Vale solo per le serie rimaste di oggi: la scheda e il carico della prossima volta non cambiano.`, dati };
  };

  // troppo pesante: ripetizioni sotto la fascia, oppure le prossime ci finirebbero restando allo sforzo previsto
  const facileComunque = rpe != null && obiettivo != null && rpe <= obiettivo - p('taratura.rpeMeno'); // si è fermato prima, non era pesante
  const attese = rpe != null && obiettivo != null ? reps + (10 - rpe) - riserva : null;
  const giu = Math.round((da - passo) * 100) / 100;
  if (giu > 0 && !facileComunque && (reps < min || (attese != null && attese <= min - p('correzione.scartoReps')))) {
    return esito('riduci', giu, reps < min ? `La prima serie si è fermata a ${reps} ripetizioni, sotto la fascia (${fascia}).` : `La prima serie era più dura del previsto (RPE ${fmt(rpe)} invece di ${fmt(obiettivo)}): allo stesso carico le prossime andrebbero sotto la fascia.`);
  }
  // troppo leggero: cima della fascia con sforzo ben sotto l'obiettivo. Mai vicino a una gara, in rientro o con un salto grande
  const su = Math.round((da + passo) * 100) / 100;
  if (rpe != null && obiettivo != null && reps >= max && facileComunque && passo <= da * p('progressione.passoGrandePct') / 100 && !entry.caricoProposto?.fermaAumenti) {
    return esito('aumenta', su, `La prima serie era molto facile: ${reps} ripetizioni a RPE ${fmt(rpe)}, l'obiettivo è ${fmt(obiettivo)}.`);
  }
  return null;
}

// Quanto è sicura la proposta, detto a parole nel «Perché?».
export const NOTA_CORREZIONE = 'Affidabilità bassa: è una serie sola, e una giornata può essere diversa dalle altre. Per questo si sposta di un passo soltanto e puoi lasciare tutto com\'è.';

// Dopo un aumento di oggi che si è rivelato troppo: le serie rimaste tornano al peso di partenza. Resta scritto che oggi si è già provato.
export function tornaAlCarico(entry, now) {
  const { da, a } = entry.correzione;
  return {
    ...entry, correzione: { ...entry.correzione, a: da, tornato: a, at: now },
    sets: entry.sets.map((s) => {
      if (s.done || s.deletedAt || s.warmup || s.load !== a || s.corretta?.da !== da) return s;
      const { corretta, ...resto } = s;
      return { ...resto, load: da, autoLoad: false, updatedAt: now };
    }),
  };
}

// Torna indietro: le serie non ancora fatte riprendono i valori di prima (`prima`: righe com'erano). Le serie già fatte non si toccano.
export function annullaCorrezione(entry, prima, now) {
  const vecchie = new Map(prima.map((s) => [s.id, s]));
  const { correzione, ...resto } = entry;
  return { ...resto, sets: entry.sets.map((s) => { const v = vecchie.get(s.id); return v && !s.done && !s.deletedAt ? { ...v, updatedAt: now } : s; }) };
}
