// Riscaldamento a rampa per un lavoro con carico: poche serie con carichi crescenti verso la serie di lavoro.
// Si propone e si aggiunge con un tocco (il riscaldamento si aggiunge sempre, non trasforma mai una serie di lavoro) e non conta mai come
// lavoro. Percentuali e ripetizioni sono scelte applicate (parametri.js, «riscaldamento.*»).
import { p } from './parametri.js';
import { arrotonda } from './carichi.js';
import { BARRA_PREDEFINITA } from './dischi.js';

// `caricoLavoro` in kg (serie di lavoro, totale), `passo` il salto minimo dei carichi, `barraKg` il bilanciere (primo carico possibile).
// Restituisce [{ load, reps }] dal più leggero al più pesante, mai uguali al carico di lavoro e mai sotto il bilanciere
// (le serie che scenderebbero sotto la barra si riducono a una sola «con il bilanciere vuoto»).
export function rampaRiscaldamento({ caricoLavoro, passo = p('carico.passoKg'), barraKg = BARRA_PREDEFINITA, conBarra = true } = {}) {
  const lavoro = Number(caricoLavoro);
  if (!(lavoro > p('riscaldamento.caricoMinimoKg'))) return [];
  const pct = [1, 2, 3].map((i) => p(`riscaldamento.percentuale${i}`));
  const reps = [1, 2, 3].map((i) => p(`riscaldamento.ripetizioni${i}`));
  const out = [];
  pct.forEach((x, i) => {
    let load = arrotonda((lavoro * x) / 100, passo);
    if (conBarra && load < barraKg) load = barraKg; // con un bilanciere non si scende sotto la barra vuota
    if (load >= lavoro) return;
    if (out.some((o) => o.load === load)) return; // due serie con lo stesso carico non servono
    out.push({ load, reps: reps[i] ?? reps[reps.length - 1] });
  });
  return out;
}
