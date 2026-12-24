// Blocco di una scheda: da quante settimane la si segue, su quante è pensata e quando c'è una settimana più leggera.
// È un'indicazione dell'utente (nessun dato in più da inserire): l'app dice «settimana 3 di 6» e, a fine blocco, propone di rivedere
// com'è andata e di preparare la scheda successiva. Non cambia nulla da sola: la settimana di scarico è una proposta, mai un obbligo.
// Chiusura (0.52.0): se l'utente lo chiede, la scheda smette da sola di essere quella attuale dopo una data (fine delle settimane o data scelta).
import { p } from './parametri.js';
import { daysBetween, addDays } from './dates.js';

export const BLOCCHI_SETTIMANE = [4, 6, 8];

// Un blocco valido: settimane intere dentro i limiti dei parametri.
export function bloccoValido(b) {
  const n = Number(b?.settimane);
  return Number.isInteger(n) && n >= p('blocco.settimaneMin') && n <= p('blocco.settimaneMax');
}

const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && addDays(d, 0) === d;
const periodoAperto = (program) => [...(program?.planPeriods || [])].reverse().find((x) => !x.end) || null;
const inizioBlocco = (program) => program.blocco?.inizio || periodoAperto(program)?.start || null;

// Ultimo giorno di un blocco di `settimane` cominciato in `inizio` (compreso).
export const ultimoGiorno = (inizio, settimane) => addDays(inizio, settimane * 7 - 1);

// Chiusura valida: `{ tipo: 'blocco' }` (alla fine delle settimane) oppure `{ tipo: 'data', data }`.
export function chiusuraValida(c) {
  return c?.tipo === 'blocco' || (c?.tipo === 'data' && dataValida(c.data));
}

// Ultimo giorno della scheda (compreso), o null se non ha una chiusura o non si può ancora calcolare.
export function dataChiusura(program) {
  const c = program?.chiusura;
  if (!chiusuraValida(c)) return null;
  if (c.tipo === 'data') return c.data;
  const inizio = bloccoValido(program.blocco) ? inizioBlocco(program) : null;
  return inizio ? ultimoGiorno(inizio, program.blocco.settimane) : null;
}

// Periodi in cui la scheda è in calendario, con quello aperto fermato alla data di chiusura: vale anche se l'app non è ancora stata riaperta.
export function periodiEffettivi(program) {
  const periodi = program?.planPeriods || [];
  const fine = program?.isCurrent ? dataChiusura(program) : null;
  return fine ? periodi.map((x) => (x.end ? x : { ...x, end: fine })).filter((x) => x.start <= x.end) : periodi;
}

// Scheda attuale arrivata oltre la chiusura: non è più quella attuale e il periodo finisce quel giorno. Versioni e sedute non cambiano.
export function schedaConclusa(program, today) {
  const fine = program?.isCurrent && !program.archived ? dataChiusura(program) : null;
  if (!fine || fine >= today) return null;
  return { ...program, isCurrent: false, planPeriods: periodiEffettivi(program), conclusa: fine };
}

// Scheda che diventa (o torna) quella attuale: non è più conclusa e una chiusura già passata riparte da oggi (settimane) o si toglie (data).
// `settimane`: durata da mettere da sola se l'utente l'ha chiesto per le schede che diventano attuali e questa non ha ancora una durata.
export function schedaRipresa(program, today, settimane = null) {
  const { conclusa: _c, ...p1 } = program;
  let out = p1;
  if (!out.blocco && !out.chiusura && bloccoValido({ settimane })) out = { ...out, blocco: { settimane, scarico: false }, chiusura: { tipo: 'blocco' } };
  const fine = dataChiusura(out);
  if (!fine || fine >= today) return out;
  if (out.chiusura.tipo === 'blocco') { const { inizio: _i, ...blocco } = out.blocco; return { ...out, blocco }; }
  const { chiusura: _x, ...senza } = out;
  return senza;
}

// Dove si è nel blocco in una data. `inizio`: la data scelta dall'utente oppure l'inizio dell'ultimo periodo in cui la scheda è attuale.
// Restituisce null se la scheda non ha un blocco o se non è ancora cominciato.
export function statoBlocco({ program, today }) {
  const b = program?.blocco;
  if (!program || program.archived || !bloccoValido(b)) return null;
  const inizio = inizioBlocco(program);
  if (!inizio || today < inizio) return null;
  const numero = Math.floor(daysBetween(inizio, today) / 7) + 1; // 1, 2, 3… anche oltre la fine
  const finito = numero > b.settimane;
  const settimana = Math.min(numero, b.settimane);
  return {
    inizio, settimane: b.settimane, settimana, finito,
    fine: addDays(inizio, b.settimane * 7), // primo giorno dopo il blocco
    ultima: !finito && settimana === b.settimane,
    scarico: !!b.scarico && !finito && settimana === b.settimane,
    testo: finito ? `Blocco di ${b.settimane} settimane finito` : `Settimana ${settimana} di ${b.settimane}`,
  };
}
