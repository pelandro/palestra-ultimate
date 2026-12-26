// Per quali esercizi ha senso stimare un massimale (e1RM) dalle ripetizioni.
// La formula delle ripetizioni vale per lavori di forza eseguiti con una cadenza controllata e portati vicino al limite. Nei lavori
// balistici (kettlebell swing, girate, lanci, salti con carico) si lavora alla massima velocità e ci si ferma quando cala la qualità:
// il «massimale» che ne verrebbe fuori non esprime nulla. Per questi esercizi l'app segue il carico usato e la qualità, mai una stima.
import { ruoloDi } from './catalog.js';

const CATEGORIE_BALISTICHE = new Set(['potenza', 'pliometria']);

export const eBalistico = (ex) => !!ex && (ruoloDi(ex) === 'potenza' || CATEGORIE_BALISTICHE.has(ex.categoria));
// Macchine in cui il numero sulla pila non dice la forza: cambia da macchina a macchina (inclinazione, carrello, leve) e le
// ripetizioni al limite sono molte più di quelle che la formula prevede. Si segue il carico usato, senza stimare un massimale.
const MACCHINE_SENZA_STIMA = new Set(['leg_press']);
// Se l'esercizio non è noto (non è più in catalogo) si resta al comportamento di sempre.
export const stimaSensata = (ex) => !eBalistico(ex) && !MACCHINE_SENZA_STIMA.has(ex?.id);

// Un andamento «stabile» dice qualcosa solo per i lavori di forza (principali e complementari): in core, prevenzione, equilibrio,
// mobilità e lavori balistici un valore che resta uguale è normale (si mantiene, si cura la qualità) e non va segnalato come stallo.
export const andamentoSignificativo = (ex) => !!ex && ex.categoria === 'forza' && ['principale', 'complementare'].includes(ruoloDi(ex)) && !eBalistico(ex);
