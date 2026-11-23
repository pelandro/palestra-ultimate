// Interfaccia dei «fornitori» di proposte, indipendente da chi risponde.
// Oggi esiste solo l'adattatore MANUALE (l'utente copia la richiesta in Claude e incolla la risposta):
// nessuna rete, nessuna chiave, nessun costo. Un adattatore futuro che chiami un'API dovrà rispettare
// lo stesso contratto e passare da un server che custodisce la chiave (mai nel client o nel repository).
//
//   fornitore.preparaRichiesta(summary, opzioni) → { testo }   testo da dare al fornitore
//   fornitore.leggiRisposta(testo, ctx)  → risultato di validaRisposta (ok, tipo, proposta | domande | errors)
import { buildRequestText, validaRisposta } from './proposteAI.js';

export const FORNITORI = {
  manuale: {
    id: 'manuale',
    nome: 'Copia e incolla',
    nota: 'Nessuna chiave, nessun costo: copi la richiesta in Claude e incolli la risposta.',
    preparaRichiesta(summary, opzioni) { return { testo: buildRequestText(summary, opzioni) }; },
    leggiRisposta(testo, ctx) { return validaRisposta(testo, ctx); },
  },
};

export const fornitore = (id = 'manuale') => FORNITORI[id] || FORNITORI.manuale;
