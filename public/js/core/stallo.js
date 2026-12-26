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
const seriePiu = (x) => x.tipo === 'serie' && !(Number(x.a) < Number(x.da));
export function diagnosiStallo({ pe, finestra, interventi = [], faticaDiffusa = false, andamento = null }) {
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
    return { causa: 'troppa-fatica', diffusa: true, sicurezza: 'media', perche: 'Molti esercizi della scheda sono fermi insieme e con sforzo pieno: è più probabile una stanchezza generale che un problema di questo esercizio.',
      proposta: { tipo: 'leggera', testo: 'Non cambiare esercizi: valuta una settimana più leggera, con circa metà delle serie.' } };
  }
  if (obiettivo != null && sforzo >= obiettivo + p('stallo.sforzoAlto')) {
    const togli = pe.sets > p('volume.serieMinPrincipale');
    return { causa: 'troppa-fatica', sicurezza: 'bassa', perche: `Lo sforzo medio è RPE ${num(sforzo)}, sopra l'obiettivo di ${num(obiettivo)}: può darsi che la fatica copra i progressi.`,
      proposta: togli ? { tipo: 'serie', delta: -1, testo: `Togli una serie (da ${pe.sets} a ${pe.sets - 1}) per una o due settimane, poi rimettila.` } : { tipo: 'leggera', testo: 'Valuta una settimana più leggera.' } };
  }
  // la stima punta in giù, anche se non abbastanza per parlare di calo: aggiungere lavoro adesso sarebbe un azzardo
  if (andamento && andamento.pct <= -p('stallo.caloDubbioPct')) {
    return { causa: 'forse-calo', sicurezza: 'bassa', perche: 'Continuità e sforzo sono a posto, ma i numeri tendono leggermente in giù: non si capisce ancora se è fermo o se sta calando.',
      proposta: { tipo: 'nessuna', testo: 'Tieni tutto com\'è, senza aggiungere serie, e riguardiamo tra due settimane.' } };
  }
  const fatti = new Set(interventi.filter((x) => x.tipo !== 'serie' || seriePiu(x)).map((x) => x.tipo));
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

// Perché un esercizio cala (0.62). Mai «aggiungi una serie»: a chi peggiora il lavoro in più può solo togliere recupero. Le cause si
// guardano dalla più generale; se nessuna torna, si dice che dai dati non si capisce e si propone la riduzione più piccola.
export function diagnosiCalo({ pe, finestra, faticaDiffusa = false, fase = null }) {
  const togli = pe.sets > p('volume.serieMinPrincipale');
  const meno = togli
    ? { tipo: 'serie', delta: -1, testo: `Prova una serie in meno (da ${pe.sets} a ${pe.sets - 1}) e riguardiamo tra due settimane.` }
    : { tipo: 'leggera', testo: 'Valuta una settimana più leggera, poi riguardiamo.' };
  const giorni = daysBetween(finestra[0].date, finestra[finestra.length - 1].date);
  const intervallo = giorni / Math.max(1, finestra.length - 1);
  if (faticaDiffusa) {
    return { causa: 'troppa-fatica', diffusa: true, sicurezza: 'media', perche: 'Anche altri esercizi della scheda sono fermi o in calo: è più probabile una stanchezza generale che un problema di questo esercizio.',
      proposta: { tipo: 'leggera', testo: 'Non cambiare esercizi: valuta una settimana più leggera, con circa metà delle serie.' } };
  }
  if (intervallo > p('stallo.giorniTraSedute')) {
    return { causa: 'poca-continuita', sicurezza: 'media', perche: `In questo periodo lo hai fatto in media ogni ${Math.round(intervallo)} giorni.`,
      proposta: { tipo: 'nessuna', testo: 'Non cambiare la scheda: prima prova a farlo ogni settimana per un mese.' } };
  }
  const c = fase?.carico;
  if (c && !c.sportMancanti && c.sportMediaPrecedenti && c.sportUltimaSettimana > c.sportMediaPrecedenti * p('fase.saltoCarico')) {
    return { causa: 'piu-sport', sicurezza: 'bassa', perche: 'Nell\'ultima settimana hai fatto più attività fuori palestra del solito: può essere una coincidenza, ma è la prima cosa da guardare.', proposta: meno };
  }
  return { causa: 'non-chiara', sicurezza: 'bassa', perche: 'Dai dati registrati non si capisce il motivo: guarda sonno, impegni e attività fuori palestra.', proposta: meno };
}

// Molti esercizi fermi o in calo insieme: un consiglio solo in cima, invece di ripeterlo esercizio per esercizio.
export const AVVISO_DIFFUSO = 'Più esercizi sono fermi o in calo insieme, con sforzo pieno: è più probabile una stanchezza generale che un problema dei singoli esercizi. Prima di cambiarli valuta una settimana più leggera, con circa metà delle serie.';

// Come si chiama ogni decisione nel dettaglio (seduta e «Progressione»): gli stessi titoli nella PWA e nell'app nativa.
export const TITOLI_DECISIONE = { aumenta: 'Pronto per salire', riduci: 'Meglio scendere', mantieni: 'Resta a questo carico', varia: 'Fermo da qualche settimana', cala: 'In calo da qualche settimana', rientro: 'Riparti con calma', chiedi: 'Lo salti o lo cambi spesso' };
// Motivo già scritto quando si applica la proposta contro un fermo o un calo.
export const motivoProposta = (d) => `${d.calo ? 'In calo' : 'Fermo'}${d.andamento?.giorni ? ` da ${Math.round(d.andamento.giorni / 7)} settimane` : ''}${d.causa ? `: ${CAUSE[d.causa].toLowerCase()}` : ''}`;

export const CAUSE = { 'piu-sport': 'Più attività fuori palestra', 'non-chiara': 'Non chiara dai dati', 'forse-calo': 'Forse in leggero calo', 'poca-continuita': 'Poca continuità', 'sforzo-ignoto': 'Fatica non registrata', 'sforzo-basso': 'Sforzo basso', 'troppa-fatica': 'Troppa fatica', 'stimolo-esaurito': 'Stimolo esaurito' };
