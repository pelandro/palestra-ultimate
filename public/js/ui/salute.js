// Apple Salute nell'app nativa: tiene allineata la seduta scritta in Salute. Tutto spento finché l'utente non lo accende in Profilo.
import { nativa, scriviAllenamentoSalute, eliminaAllenamentoSalute, pesoDaSalute, attivitaDaSalute } from './piattaforma.js';
import { allenamentoDaScrivere, pesoDaProporre, attivitaDaProporre, eventoDaSalute } from '../core/salute.js';
import { addDays, daysBetween, formatDate, parseDate } from '../core/dates.js';
import { kmTesto } from '../core/garmin.js';
import { p } from '../core/parametri.js';
import { numeroIt } from '../core/calc.js';
import { toast } from './kit.js';

// Dopo che una seduta è stata chiusa, corretta, annullata o ripristinata: in Salute resta una sola copia, quella di adesso.
export async function allineaSalute(repo, id) {
  if (!nativa()) return;
  const [s, w] = await Promise.all([repo.getSettings(), repo.getWorkout(id)]);
  if (!s.saluteScrivi || !w || w.status === 'in_corso') return;
  const dati = allenamentoDaScrivere(w);
  if (!dati) { await eliminaAllenamentoSalute(id); return; }
  const r = await scriviAllenamentoSalute(dati);
  if (r?.doppione) toast(`In Salute c'è già l'allenamento di ${r.doppione}: non l'ho scritto due volte`, { duration: 5200 });
}

// Le proposte di Salute per Oggi, nella stessa forma dei suggerimenti (chiudibili con la ✕). Nulla si scrive senza un tocco.
export async function suggerimentiSalute(ctx, { settings, events, profile, today, garminAttivo }) {
  if (!nativa()) return [];
  const { repo } = ctx;
  const out = [];
  const chiusi = settings.dismissedHints || [];
  if (settings.salutePeso) {
    const storico = await repo.profileHistory();
    const aggiornatoIl = storico.find((v) => v.changes?.some((c) => c.field === 'pesoKg'))?.at || '';
    const proposta = pesoDaProporre({ salute: await pesoDaSalute(), pesoProfilo: profile.pesoKg, aggiornatoIl, today });
    const id = proposta && `salute-peso:${proposta.data}:${proposta.kg}`;
    if (proposta && !chiusi.includes(id)) out.push({
      id, level: 'info', uncertainty: 'bassa',
      title: `Peso in Salute: ${numeroIt(proposta.kg)} kg del ${formatDate(proposta.data)}`,
      text: profile.pesoKg ? `Nel profilo ci sono ${numeroIt(Number(profile.pesoKg))} kg. Vuoi aggiornarlo?` : 'Il profilo non ha il peso. Vuoi usarlo?',
      why: 'Il peso serve ai lavori a corpo libero con carico (per esempio le trazioni). Cambia solo se lo confermi; le serie già registrate non cambiano.',
      actions: [{ label: 'Aggiorna', kind: 'esegui', esegui: async () => { await repo.saveProfile({ pesoKg: proposta.kg }); toast('Peso aggiornato nel profilo'); ctx.render(); } }],
    });
  }
  if (settings.saluteAttivita) {
    const dal = parseDate(addDays(today, -(p('salute.giorniAttivita') - 1))).getTime();
    const voci = attivitaDaProporre({ attivita: await attivitaDaSalute(dal), events, ignorate: chiusi, today, garminAttivo });
    for (const a of voci) {
      const nome = a.tipo === 'corsa' ? 'Corsa' : 'Ultimate';
      const giorni = daysBetween(a.date, today);
      const quando = giorni === 0 ? 'oggi' : giorni === 1 ? 'ieri' : formatDate(a.date);
      const km = kmTesto(a.distanzaM);
      out.push({
        id: `salute:${a.id}`, level: 'info', uncertainty: 'bassa',
        title: `${nome} di ${quando}: ${a.minuti} minuti da Apple Salute${km ? `, ${km}` : ''}`,
        text: `Registrata da ${a.fonte || 'un\'altra app'}. Aggiungila al calendario: poi scrivi quanto è stata faticosa.`,
        why: 'Il carico è fatica × minuti: i minuti li prende da Salute, la fatica la scrivi tu. Se l\'hai già registrata, chiudi il suggerimento.',
        actions: [{ label: 'Aggiungi', kind: 'esegui', esegui: async () => {
          await repo.saveEvent(eventoDaSalute(a));
          toast(`${nome} aggiunta al calendario`);
          ctx.render();
        } }],
      });
    }
  }
  return out;
}
