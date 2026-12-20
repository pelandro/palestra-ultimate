// Blocco di una scheda: da quante settimane la si segue, su quante è pensata e quando c'è una settimana più leggera.
// È un'indicazione dell'utente (nessun dato in più da inserire): l'app dice «settimana 3 di 6» e, a fine blocco, propone di rivedere
// com'è andata e di preparare la scheda successiva. Non cambia nulla da sola: la settimana di scarico è una proposta, mai un obbligo.
import { p } from './parametri.js';
import { daysBetween, addDays } from './dates.js';

export const BLOCCHI_SETTIMANE = [4, 6, 8];

// Un blocco valido: settimane intere dentro i limiti dei parametri.
export function bloccoValido(b) {
  const n = Number(b?.settimane);
  return Number.isInteger(n) && n >= p('blocco.settimaneMin') && n <= p('blocco.settimaneMax');
}

// Dove si è nel blocco in una data. `inizio`: la data scelta dall'utente oppure l'inizio dell'ultimo periodo in cui la scheda è attuale.
// Restituisce null se la scheda non ha un blocco o se non è ancora cominciato.
export function statoBlocco({ program, today }) {
  const b = program?.blocco;
  if (!program || program.archived || !bloccoValido(b)) return null;
  const inizio = b.inizio || [...(program.planPeriods || [])].reverse().find((x) => !x.end)?.start || null;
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
