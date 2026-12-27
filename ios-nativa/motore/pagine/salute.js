// Apple Salute: tiene allineata la seduta scritta in Salute. Spento finché l'utente non lo accende.
import { allenamentoDaScrivere } from '../../../public/js/core/salute.js';

export async function allineaSalute(ctx, id) {
  const [s, w] = await Promise.all([ctx.repo.getSettings(), ctx.repo.getWorkout(id)]);
  if (!s.saluteScrivi || !w || w.status === 'in_corso') return;
  const dati = allenamentoDaScrivere(w);
  if (!dati) {
    ctx.segnala('salute-elimina', { id });
    return;
  }
  // lo sforzo è quello scritto dall'utente a fine seduta, mai dedotto; in Salute c'è solo da iOS 18
  const r = await ctx.nativo('salute-scrivi', { ...dati, sforzo: s.saluteSforzo && w.sessionRpe ? w.sessionRpe : null });
  if (r?.doppione) ctx.avviso(`In Salute c'è già l'allenamento di ${r.doppione}: non l'ho scritto due volte`);
}
