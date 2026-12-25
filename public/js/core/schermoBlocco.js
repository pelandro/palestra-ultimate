// Che cosa si vede sulla schermata di blocco durante la seduta (Live Activity, solo app per iPhone): la serie da fare adesso, quante ne
// sono state fatte e, durante il recupero, il conto alla rovescia. Solo ciò che è già nella seduta: niente consigli, niente dati nuovi.
import { sequenzaSerie, compagno } from './superset.js';
import { unitaSerie, unitaDi, conteggioSeduta } from './lati.js';
import { elapsedMs } from './workout.js';

// iOS chiude da solo un'attività dal vivo dopo 8 ore: una seduta rimasta aperta da più tempo è stata dimenticata, non è in corso
export const ORE_ATTIVITA = 8;

// La prossima serie da fare: il suo id, o null. L'ordine è quello di esecuzione (esercizio per esercizio, oppure a giri in un superset),
// ma lo decide chi si allena: se ha cominciato un altro esercizio (l'attrezzo era occupato) si resta lì finché non è finito, e solo
// dopo si riprende dal primo rimasto indietro. Fino alla 0.58.0 ogni «Fatta» riportava al primo esercizio non finito della seduta.
export function serieDaFare(w) {
  const righe = new Map(w.entries.flatMap((e) => e.sets.map((s) => [s.id, s])));
  const aperte = sequenzaSerie(w.entries).filter((it) => righe.get(it.setId) && !righe.get(it.setId).done);
  if (!aperte.length) return null;
  let ultima = null;
  for (const e of w.entries) for (const s of e.sets) if (s.done && !s.deletedAt && s.doneAt && (!ultima || s.doneAt >= ultima.at)) ultima = { id: e.id, at: s.doneAt };
  const insieme = ultima ? [ultima.id, compagno(w.entries, ultima.id)?.altro.id] : [];
  return (aperte.find((it) => insieme.includes(it.entryId)) || aperte[0]).setId;
}

// L'esercizio e la serie di una riga, con il posto tra le serie di lavoro: { e, u, serie: 'serie 2 di 4' }.
export function postoSerie(w, setId) {
  const e = w.entries.find((x) => x.sets.some((z) => z.id === setId));
  const u = e && unitaDi(e, setId);
  if (!u) return null;
  const lavoro = unitaSerie(e).filter((x) => !x.warmup);
  return { e, u, serie: u.warmup ? 'riscaldamento' : `serie ${lavoro.findIndex((x) => x.id === u.id) + 1} di ${lavoro.length}` };
}

const maiuscola = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// `attiva`: la serie che l'utente ha davanti (se manca o è già fatta vale la prossima); `valori(e, u)`: «70 kg × 8» oppure null.
// Restituisce null se non c'è niente da mostrare. Gli orari sono in millisecondi: il conto lo fa il telefono, anche con l'app ferma.
export function statoBlocco(w, { adesso, attiva = null, valori = () => null } = {}) {
  if (!w || w.status !== 'in_corso') return null;
  const iniziata = adesso - elapsedMs(w, adesso);
  const ripresa = Date.parse(w.resumedAt || w.startedAt);
  if (Number.isFinite(ripresa) && adesso - ripresa > ORE_ATTIVITA * 3600000) return null;
  const nonFatta = attiva && w.entries.some((e) => e.sets.some((s) => s.id === attiva && !s.done && !s.deletedAt));
  const posto = postoSerie(w, nonFatta ? attiva : serieDaFare(w));
  const { fatte, previste } = conteggioSeduta(w);
  const fine = w.rest ? Date.parse(w.rest.endsAt) : NaN;
  const recupero = Number.isFinite(fine) && fine > adesso;
  const v = posto ? valori(posto.e, posto.u) : null;
  return {
    seduta: w.name || 'Seduta',
    iniziata,
    esercizio: posto ? posto.e.exerciseName : w.entries.length ? 'Serie finite' : 'Seduta in corso',
    dettaglio: posto ? [maiuscola(posto.serie), v].filter(Boolean).join(' · ') : w.entries.length ? 'Chiudi la seduta nell\'app' : 'Aggiungi il primo esercizio',
    fatte,
    previste: Math.max(previste || 0, fatte),
    inizio: recupero ? Math.min(adesso, fine - (w.rest.durationSec || 0) * 1000) : 0,
    fine: recupero ? fine : 0,
  };
}
