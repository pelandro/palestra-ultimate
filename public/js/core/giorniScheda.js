// Cambiare i giorni della scheda senza toccare altro (0.67): stesse sedute, stessi esercizi, solo i giorni. Tra tutte le disposizioni
// possibili si sceglie con criteri in ordine, gli stessi del controllo della scheda: prima le partite, poi il campo e le gambe pesanti
// di fila, poi meno sedute spostate, poi più distanza tra una seduta e l'altra. È una proposta: decide l'utente. Dati puri.
import { controlliCalendario } from './qualitaProgramma.js';
import { GIORNI_NOMI } from './dates.js';

const SETTE = GIORNI_NOMI.length;
const minore = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
function* disposizioni(giorni, k, fatte = []) {
  if (!k) { yield fatte; return; }
  for (const g of giorni) if (!fatte.includes(g)) yield* disposizioni(giorni, k - 1, [...fatte, g]);
}
const distanza = (giorni) => { const xs = [...giorni].sort((a, b) => a - b); return xs.length > 1 ? Math.min(...xs.map((d, i) => ((xs[(i + 1) % xs.length] - d + SETTE - 1) % SETTE) + 1)) : SETTE; };

export const giorniUsati = (sessions) => [...new Set(sessions.flatMap((s) => s.weekdays || []))].sort((a, b) => a - b);
// Ogni seduta occupa tanti giorni quanti ne aveva; una seduta senza giorni ne chiede uno.
export const giorniServono = (sessions) => sessions.reduce((t, s) => t + Math.max(1, (s.weekdays || []).length), 0);

// `giorni`: quelli in cui si può (1–7). Restituisce { ok, sessions, spostate: [{ id, nome, da, a }], avvisi, uguale } oppure { ok: false, mancano }.
export function proponiGiorni({ sessions, exMap, profilo = {}, giorni }) {
  const scelti = [...new Set(giorni)].filter((g) => g >= 1 && g <= SETTE).sort((a, b) => a - b);
  const posti = sessions.flatMap((s) => (s.weekdays?.length ? s.weekdays : [null]).map((g) => ({ id: s.id, g })));
  if (scelti.length < posti.length) return { ok: false, mancano: posti.length - scelti.length };
  let migliore = null;
  for (const d of disposizioni(scelti, posti.length)) {
    const nuove = sessions.map((s) => ({ ...s, weekdays: d.filter((_, i) => posti[i].id === s.id).sort((a, b) => a - b) }));
    const avvisi = controlliCalendario({ sessions: nuove, exMap, profile: profilo });
    const conta = (l) => avvisi.filter((c) => c.livello === l).length;
    const mosse = nuove.reduce((t, s, i) => t + s.weekdays.filter((g) => !(sessions[i].weekdays || []).includes(g)).length, 0);
    const costo = [conta('avviso'), conta('suggerimento'), mosse, -distanza(d)];
    if (!migliore || minore(costo, migliore.costo)) migliore = { costo, sessions: nuove, avvisi };
  }
  const spostate = migliore.sessions.map((s, i) => ({ id: s.id, nome: s.name, da: [...(sessions[i].weekdays || [])].sort((a, b) => a - b), a: s.weekdays })).filter((x) => x.da.join() !== x.a.join());
  return { ok: true, sessions: migliore.sessions, spostate, avvisi: migliore.avvisi, uguale: !spostate.length };
}
