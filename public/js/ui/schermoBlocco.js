// La seduta sulla schermata di blocco e nella Dynamic Island (Live Activity, solo app per iPhone): resta dall'inizio alla fine della seduta.
// Nel sito e nella PWA non esiste: qui non succede nulla.
import { nativa, mostraSedutaBloccata, chiudiSedutaBloccata } from './piattaforma.js';
import { statoBlocco } from '../core/schermoBlocco.js';
import { testoCoppia } from '../core/lati.js';
import { setText } from './comuni.js';

// I valori di una serie a parole («70 kg × 8»); null se manca qualcosa (il trattino non dice niente a chi guarda il telefono bloccato).
export function valoriSerie(e, u) {
  const t = u.coppia ? testoCoppia(u, (r) => setText({ ...r, side: null }, e.measure)) : setText(u.righe[0], e.measure);
  return t.includes('—') ? null : t;
}

let mostrato = ''; // ciò che è già sullo schermo: non si riscrive la stessa cosa a ogni salvataggio
let coda = Promise.resolve(); // un comando per volta, nell'ordine dei tocchi

// `forza`: al ritorno in primo piano si riscrive comunque (il sistema può averla tolta nel frattempo).
export function aggiornaSchermoBlocco(w, { settings, attiva = null, forza = false } = {}) {
  if (!nativa()) return;
  const stato = settings?.recuperoBloccoSchermo === false ? null : statoBlocco(w, { adesso: Date.now(), attiva, valori: valoriSerie });
  if (!stato) { chiudiSchermoBlocco(forza); return; }
  const chiave = JSON.stringify({ ...stato, inizio: 0 });
  if (chiave === mostrato && !forza) return;
  mostrato = chiave;
  coda = coda.then(() => mostraSedutaBloccata(stato)).catch(() => {});
}

export function chiudiSchermoBlocco(forza = true) {
  if (!nativa() || (!mostrato && !forza)) return;
  mostrato = '';
  coda = coda.then(() => chiudiSedutaBloccata()).catch(() => {});
}
