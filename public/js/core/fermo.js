// «Sono fermo» (0.70): un periodo senza allenamenti per malattia, viaggio, infortunio o altro. Le sedute previste e gli allenamenti di campo di
// quei giorni non esistono: non sono saltate, non abbassano la presenza e non si recuperano. La scheda non cambia. Al ritorno vale il
// rientro in due settimane che c'è già (core/settimana.js). L'app non fa diagnosi e non dice quando riprendere: lo decide l'utente.
// Nei dati: `ferme` nelle impostazioni, [{ id, dal, al: 'AAAA-MM-GG' | '', motivo }], facoltativo. Dati puri.
import { addDays } from './dates.js';

export const MOTIVI_FERMO = { malattia: 'Malattia', viaggio: 'Viaggio', infortunio: 'Infortunio', altro: 'Altro' };
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export const fermoIl = (ferme, d) => (ferme || []).find((x) => x && x.dal <= d && (!x.al || d <= x.al)) || null;

export function erroreFermo({ dal, al, motivo }, ferme = []) {
  if (!DATA.test(dal || '')) return 'Serve il giorno di inizio.';
  if (al && !DATA.test(al)) return 'La data di fine non è valida.';
  if (al && al < dal) return 'La fine non può precedere l\'inizio.';
  if (motivo && !MOTIVI_FERMO[motivo]) return 'Motivo non previsto.';
  if ((ferme || []).some((x) => x.dal <= (al || '9999-12-31') && (!x.al || x.al >= dal))) return 'Hai già un periodo di pausa in quei giorni.';
  return null;
}

// Si riprende `oggi`: il periodo finisce ieri; se era cominciato oggi (o doveva ancora cominciare) non resta niente.
export function riprendi(ferme, id, oggi) {
  return (ferme || []).flatMap((x) => (x.id !== id ? [x] : x.dal >= oggi ? [] : [{ ...x, al: addDays(oggi, -1) }]));
}
