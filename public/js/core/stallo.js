// Perché un esercizio è fermo (0.54): quattro cause possibili, controllate dalla più semplice da risolvere, una proposta sola per
// volta e quanto l'app è sicura. È un ragionamento sui dati registrati, non una misura della causa: una coincidenza (per esempio
// fatica alta e carico fermo) non dimostra che l'una dipenda dall'altra, e i testi lo dicono con «probabile» o «può darsi».
//  1. poca continuità: le sedute sono troppo lontane tra loro → nessun cambio di scheda, prima si torna regolari;
//  2. sforzo basso (o non registrato) → si lavora più vicino all'obiettivo, non si cambia esercizio;
//  3. troppa fatica: sforzo sopra l'obiettivo, o molti esercizi fermi insieme → meno serie per un po';
//  4. stimolo esaurito, solo se le altre non tornano → prima una serie in più, poi un'altra fascia di ripetizioni, la variante per ultima.
// L'ordine e le soglie sono scelte applicate. Dati puri.
import { daysBetween } from './dates.js';
import { p } from './parametri.js';

const media = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

// La fascia vicina a quella attuale: si cambia di un gradino, mai da un estremo all'altro.
export function altraFascia(pe) {
  const fasce = ['forza', 'moderata', 'ipertrofia'].map((k) => [p(`scopo.${k}RepsMin`), p(`scopo.${k}RepsMax`)]);
  const centro = ((pe.repsMin || pe.repsMax) + (pe.repsMax || pe.repsMin)) / 2;
  const dist = fasce.map(([a, b]) => Math.abs((a + b) / 2 - centro));
  const i = dist.indexOf(Math.min(...dist));
  const [repsMin, repsMax] = fasce[i === 1 ? 2 : 1];
  return { repsMin, repsMax };
}

// `finestra`: le sedute ferme (seduteEsercizio), `interventi`: voci di changeLog già applicate per questo esercizio contro lo
// stallo, `faticaDiffusa`: molti esercizi della scheda sono fermi con sforzo pieno (revisioneScheda).
// Restituisce {causa, sicurezza, perche, proposta: {tipo, testo, ...}}. tipo: 'nessuna' | 'serie' | 'ripetizioni' | 'sostituisci' | 'leggera'
export function diagnosiStallo({ pe, finestra, interventi = [], faticaDiffusa = false }) {
  const giorni = daysBetween(finestra[0].date, finestra[finestra.length - 1].date);
  const intervallo = giorni / Math.max(1, finestra.length - 1);
  const obiettivo = pe.rpe > 0 ? pe.rpe : null;
  const noti = finestra.filter((s) => s.sforzoNoto);
  const sforzo = noti.length ? media(noti.map((s) => s.sforzoMedio)) : null;
  const num = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  if (intervallo > p('stallo.giorniTraSedute')) {
    return { causa: 'poca-continuita', sicurezza: 'media', perche: `Lo hai fatto ${finestra.length} volte in ${giorni} giorni, in media ogni ${Math.round(intervallo)}: con sedute così lontane fermarsi è normale.`,
      proposta: { tipo: 'nessuna', testo: 'Non cambiare la scheda: prima prova a farlo ogni settimana per un mese.' } };
  }
  if (obiettivo != null && noti.length <= finestra.length / 2) {
    return { causa: 'sforzo-ignoto', sicurezza: 'bassa', perche: 'Nella maggior parte di queste sedute la fatica non è registrata, quindi non si capisce se il lavoro era troppo leggero o troppo duro.',
      proposta: { tipo: 'nessuna', testo: 'Segna la fatica dell\'ultima serie per due sedute: poi si decide.' } };
  }
  if (obiettivo != null && sforzo <= obiettivo - p('stallo.sforzoBasso')) {
    return { causa: 'sforzo-basso', sicurezza: 'media', perche: `Lo sforzo medio è RPE ${num(sforzo)}, sotto l'obiettivo di ${num(obiettivo)}: probabilmente ti fermi prima del necessario.`,
      proposta: { tipo: 'nessuna', testo: 'Tieni il carico e fai una ripetizione in più per serie, finché lo sforzo arriva all\'obiettivo.' } };
  }
  if (faticaDiffusa) {
    return { causa: 'troppa-fatica', sicurezza: 'media', perche: 'Molti esercizi della scheda sono fermi insieme e con sforzo pieno: è più probabile una stanchezza generale che un problema di questo esercizio.',
      proposta: { tipo: 'leggera', testo: 'Non cambiare esercizi: valuta una settimana più leggera, con circa metà delle serie.' } };
  }
  if (obiettivo != null && sforzo >= obiettivo + p('stallo.sforzoAlto')) {
    const togli = pe.sets > p('volume.serieMinPrincipale');
    return { causa: 'troppa-fatica', sicurezza: 'bassa', perche: `Lo sforzo medio è RPE ${num(sforzo)}, sopra l'obiettivo di ${num(obiettivo)}: può darsi che la fatica copra i progressi.`,
      proposta: togli ? { tipo: 'serie', delta: -1, testo: `Togli una serie (da ${pe.sets} a ${pe.sets - 1}) per una o due settimane, poi rimettila.` } : { tipo: 'leggera', testo: 'Valuta una settimana più leggera.' } };
  }
  const fatti = new Set(interventi.map((x) => x.tipo));
  const perche = 'Continuità e sforzo sono a posto: può darsi che questo stimolo non basti più.';
  if (!fatti.has('serie') && !fatti.has('ripetizioni') && pe.sets < p('dose.serieMaxComplementare')) {
    return { causa: 'stimolo-esaurito', sicurezza: 'bassa', perche, proposta: { tipo: 'serie', delta: 1, testo: `Aggiungi una serie (da ${pe.sets} a ${pe.sets + 1}), tenendo l'esercizio.` } };
  }
  if (!fatti.has('ripetizioni') && (pe.repsMin > 0 || pe.repsMax > 0)) {
    const f = altraFascia(pe);
    return { causa: 'stimolo-esaurito', sicurezza: 'bassa', perche, proposta: { tipo: 'ripetizioni', ...f, testo: `Tieni l'esercizio e cambia fascia: ${f.repsMin}–${f.repsMax} ripetizioni.` } };
  }
  return { causa: 'stimolo-esaurito', sicurezza: 'bassa', perche: 'Serie e ripetizioni sono già state cambiate e l\'esercizio è ancora fermo.', proposta: { tipo: 'sostituisci', testo: 'Prova una variante con lo stesso scopo.' } };
}

export const CAUSE = { 'poca-continuita': 'Poca continuità', 'sforzo-ignoto': 'Fatica non registrata', 'sforzo-basso': 'Sforzo basso', 'troppa-fatica': 'Troppa fatica', 'stimolo-esaurito': 'Stimolo esaurito' };
