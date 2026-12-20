// Dischi da mettere sul bilanciere: dal carico totale al disco per lato. Solo un aiuto visivo, non cambia nessun dato.
// Il peso del bilanciere e i dischi disponibili sono impostazioni dell'utente (Profilo → Impostazioni → «Bilanciere e dischi»).

export const BARRE = [20, 15, 10];
export const BARRA_PREDEFINITA = 20;
export const DISCHI_PREDEFINITI = [25, 20, 15, 10, 5, 2.5, 1.25];
export const ATTREZZI_CON_DISCHI = ['bilanciere', 'trap-bar'];

const EPS = 1e-6;

// Un esercizio mostra i dischi solo se si carica con un bilanciere (o la trap bar).
export const usaDischi = (exercise) => !!exercise && (exercise.equipment || []).some((x) => ATTREZZI_CON_DISCHI.includes(x));

// Dischi per lato, dal più grande: la ripartizione più semplice con i dischi che hai. `resto` è ciò che i dischi disponibili non
// riescono a comporre (per lato, in kg): con resto > 0 il carico indicato non è raggiungibile e si dice quanto manca.
// Restituisce null se il carico non supera il bilanciere (nulla da caricare).
export function dischiPerLato(totaleKg, { barraKg = BARRA_PREDEFINITA, dischi = DISCHI_PREDEFINITI } = {}) {
  const totale = Number(totaleKg);
  if (!Number.isFinite(totale) || !(barraKg > 0) || totale < barraKg - EPS) return null;
  let resta = (totale - barraKg) / 2;
  const scelti = [];
  for (const d of [...new Set(dischi)].filter((x) => x > 0).sort((a, b) => b - a)) {
    while (resta >= d - EPS) { scelti.push(d); resta -= d; }
  }
  const resto = Math.max(0, Math.round(resta * 1000) / 1000);
  return { barraKg, perLato: scelti, resto, esatto: resto < EPS, soloBarra: scelti.length === 0 && resto < EPS };
}

const num = (n) => String(n).replace('.', ',');

// «20 + 15 + 5 + 1,25 per lato», «solo il bilanciere (20 kg)», oppure con il resto non componibile.
export function testoDischi(r) {
  if (!r) return '';
  if (r.soloBarra) return `Solo il bilanciere (${num(r.barraKg)} kg)`;
  const base = `${r.perLato.map(num).join(' + ')} per lato`;
  return r.esatto ? base : `${base} · mancano ${num(r.resto * 2)} kg con i tuoi dischi`;
}

// Dischi dichiarati dall'utente: solo numeri positivi, senza doppioni, dal più grande.
export function normalizzaDischi(lista) {
  const out = [...new Set((Array.isArray(lista) ? lista : []).map(Number).filter((x) => Number.isFinite(x) && x > 0 && x <= 50))];
  return out.sort((a, b) => b - a).slice(0, 12);
}
