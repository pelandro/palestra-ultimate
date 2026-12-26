// Gli esercizi che restano sempre indietro (0.63): saltati, sostituiti o mai finiti. L'app non decide al posto della persona: chiede
// se ha ancora senso tenerli e prepara le risposte, ognuna è una variazione della scheda da applicare con un motivo (oppure «Tienilo
// così», che per un po' toglie la domanda). Quando chiedere: parametri `saltato.*`, scelte applicate. Dati puri.
import { ruoloDi } from './catalog.js';
import { RUOLI_CONTINUI } from './catalogoNucleo.js';
import { mediana } from './sostenuto.js';
import { daysBetween } from './dates.js';
import { p } from './parametri.js';

// Le ultime sedute in cui l'esercizio è stato fatto, ma mai tutto: {solite: serie fatte di solito, volte} oppure null.
// `fatte`: righe di seduteEsercizio, confrontate con le serie previste QUEL giorno (alzare le serie oggi non le rende incomplete).
export function maiFinito(fatte, pe, perSerie = 1) {
  const n = p('saltato.nonFinite');
  const ultime = fatte.slice(-n);
  if (ultime.length < n || !ultime.every((s) => s.righe < s.previste)) return null;
  const solite = Math.max(1, Math.floor(mediana(ultime.map((s) => s.righe / perSerie))));
  return solite < pe.sets ? { solite, volte: ultime.length } : null;
}

// «Tienilo così»: la domanda non torna per `saltato.tieniGiorni` giorni. Si segna come i suggerimenti chiusi: `tieni:<prescrizione>@data`.
export const segnoTieni = (peId) => `tieni:${peId}`;
export function tenutiCosi(dismissed = [], oggi) {
  return new Set(dismissed.filter((x) => x.startsWith('tieni:')).map((x) => x.slice('tieni:'.length).split('@'))
    .filter(([, data]) => data && daysBetween(data, oggi) < p('saltato.tieniGiorni')).map(([id]) => id));
}

// La domanda in poche parole, per Oggi e per la seduta.
export const DOMANDE = {
  saltato: 'Lo hai saltato spesso: ha ancora senso tenerlo?',
  sostituito: 'Di solito ne fai un altro: vuoi metterlo nella scheda?',
  'non-finito': 'Di solito non finisci tutte le serie: ne togliamo?',
};

// Dove metterlo per farlo prima: subito dopo l'ultimo lavoro principale o di potenza che lo precede, mai in mezzo a un superset.
function postoPrima(exercises, i, exMap) {
  let j = 0;
  exercises.slice(0, i).forEach((x, k) => { if (['principale', 'potenza'].includes(x.ruolo || ruoloDi(exMap.get(x.exerciseId)))) j = k + 1; });
  while (j < i && exercises[j].abbinato) j++;
  return j;
}

// Le risposte pronte: [{id, titolo, sub, variazione, motivo: {suggerito, preselezionato}}], la più adatta per prima.
export function risposteDomanda(d, { pe, sessione, exMap }) {
  const q = d?.domanda;
  if (!q || !pe || !sessione) return [];
  const i = sessione.exercises.findIndex((x) => x.id === pe.id);
  const out = [];
  const agg = (id, titolo, sub, variazione, suggerito) => out.push({ id, titolo, sub, variazione: { ...variazione, peId: pe.id }, motivo: { suggerito, preselezionato: 'esigenze' } });
  const con = q.con ? exMap.get(q.con) : null;
  if (q.tipo === 'sostituito' && con && !sessione.exercises.some((x) => x.exerciseId === con.id)) {
    agg('scambia', `Metti ${con.name} nella scheda`, `Al posto di ${d.nome}: progredisce l'esercizio che fai davvero`, { tipo: 'sostituisci', aExerciseId: con.id }, `Di solito faccio ${con.name}`);
  }
  if (q.tipo === 'non-finito') agg('meno', `Porta a ${q.solite} ${q.solite === 1 ? 'serie' : 'serie'}`, `Quelle che fai di solito, invece di ${pe.sets}`, { tipo: 'serie', delta: q.solite - pe.sets }, `Di solito ne finisco ${q.solite}`);
  const j = i > 0 && !pe.abbinato ? postoPrima(sessione.exercises, i, exMap) : i;
  if (q.tipo !== 'sostituito' && j < i) agg('prima', 'Fallo prima nella seduta', j ? `Dopo ${exMap.get(sessione.exercises[j - 1].exerciseId)?.name || 'il lavoro principale'}, quando hai ancora tempo` : 'Per primo, quando hai ancora tempo', { tipo: 'ordine', delta: j - i }, 'In fondo alla seduta non ci arrivo');
  if (sessione.exercises.length > 1) {
    const continuo = RUOLI_CONTINUI.includes(d.ruolo);
    agg('togli', 'Toglilo dalla scheda', continuo ? 'È un esercizio da mantenere: toglilo solo se sai perché' : 'I dati restano: puoi rimetterlo quando vuoi', { tipo: 'togli' }, q.tipo === 'saltato' ? 'Lo salto quasi sempre' : 'Non mi serve più');
  }
  return out;
}
