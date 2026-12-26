// Forme comuni delle viste: righe, stati, miniature. Solo dati: come si disegnano lo decide SwiftUI.
import { muscoliPerMappa, livelliMuscoli } from '../../../public/js/core/muscoli.js';
import { p } from '../../../public/js/core/parametri.js';

const STATO = {
  completata: 'Completata', parziale: 'Parziale', saltata: 'Saltata', in_corso: 'In corso', annullata: 'Annullata', spostata: 'Spostata',
  programmata: 'In programma', non_registrata: 'Senza esito', programmato: 'In programma', svolto: 'Svolto', saltato: 'Saltato', annullato: 'Annullato',
};
export const nomeStato = (s) => STATO[s] || s;
export const stato = (s, testo = null) => (s ? { stato: s, testo: testo || nomeStato(s) } : null);
export const unisci = (...parti) => parti.flat().filter(Boolean).join(' · ');
export const vai = (href) => ({ tipo: 'vai', href });

// Il tondo di un esercizio: il muscolo principale acceso, oppure l'icona della categoria (salti, potenza, mobilità, condizionamento).
const CON_FIGURA = ['quadricipiti', 'adduttori', 'tibiali', 'polpacci', 'glutei', 'ischiocrurali', 'lombari', 'dorsali', 'trapezi', 'spalle', 'petto', 'core', 'bicipiti', 'tricipiti', 'avambracci'];
export function miniatura(ex) {
  if (ex && ['forza', 'core', 'prevenzione'].includes(ex.categoria)) {
    const { diretti, spalla } = muscoliPerMappa(ex);
    if (CON_FIGURA.includes(diretti[0])) return { categoria: ex.categoria, muscolo: diretti[0], accesi: diretti, dietro: diretti[0] === 'spalle' && spalla === 'dietro' };
  }
  return { categoria: ex?.categoria || 'forza' };
}

// La figura dei muscoli in gradini 1–3 (0 non si scrive): {muscolo: gradino}; null se non c'è niente da accendere.
export function gradini(muscoli = {}) {
  const livelli = livelliMuscoli(muscoli);
  const n = p('mappa.livelli');
  const out = {};
  for (const [m, l] of Object.entries(livelli)) if (l > 0) out[m] = Math.max(1, Math.round((l / n) * 3));
  return Object.keys(out).length ? out : null;
}
