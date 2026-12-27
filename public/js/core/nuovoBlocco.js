// Nuovo blocco della stessa scheda (0.56): si tiene ciò che funziona e si cambia poco, con un motivo per ogni cambio. Esercizi, carichi
// e preferenze si ereditano da soli (la storia segue l'esercizio); qui si guardano gli esercizi fermi e le serie previste ma mai
// finite. Al massimo `blocco.sostituzioniMax` complementari sostituiti per blocco; un principale cambia solo se anche serie e fascia
// sono già state provate (stallo.js). Sono proposte da accendere o spegnere: nulla si applica da solo. Dati puri.
import { seduteEsercizio, storicoPerSeduta } from './progressione.js';
import { contestoScheda } from './contestoDecisione.js';
import { alternativePerMotivo } from './sostituzione.js';
import { ruoloDi } from './catalog.js';
import { p } from './parametri.js';
import { ritornoAllaForza } from './stallo.js';
import { preferenzeAttive, nonProporre, chiaveCambio, rispostaEsercizi, cheRispondono } from './memoria.js';
import { mediana } from './sostenuto.js';

export function preparaNuovoBlocco({ version, programId, exMap, workouts, interventi = [], today, attrezzi = [], evita = [], preferiti = [], events = [], settings = {}, profilo = null, ritmo = 1, velocita = [] }) {
  // le stesse decisioni di Oggi e Progressione: con una gara vicina non si propongono novità agli esercizi fermi
  const contesto = contestoScheda({ program: { id: programId, versions: [{ id: version.id, changeLog: interventi }] }, version, exMap, workouts, events, settings, oggi: today, profilo, ritmo, velocita });
  const decisioni = new Map(contesto.decisioni.map((d) => [d.peId, d]));
  const esercizi = [...exMap.values()];
  const proposte = [];
  const no = preferenzeAttive(settings);
  const rispondono = cheRispondono(rispostaEsercizi({ workouts, exMap, oggi: today }), 'bene');
  const restano = [];
  let sostituiti = 0;
  // più serie insieme: ognuna da sola ci starebbe nel tempo e nel volume, tutte forse no
  let conAggiunte = version.sessions;
  const entra = (pe) => {
    if (contesto.postoPer(pe, conAggiunte)) return false;
    conAggiunte = conAggiunte.map((s) => ({ ...s, exercises: s.exercises.map((x) => (x.id === pe.id ? { ...x, sets: x.sets + 1 } : x)) }));
    return true;
  };
  // un esercizio già lasciato non si ripropone: si andrebbe avanti e indietro
  const lasciati = interventi.filter((c) => c.tipo === 'sostituisci').map((c) => c.daId);
  for (const s of version.sessions) for (const pe of s.exercises) {
    const ex = exMap.get(pe.exerciseId);
    if (!ex) continue;
    const d = decisioni.get(pe.id);
    const ruolo = pe.ruolo || ruoloDi(ex);
    const dato = (titolo, perche, variazione, motivoId = 'stallo') => proposte.push({ rifiuto: d?.calo ? null : chiaveCambio(variazione, pe.exerciseId), id: `${pe.id}-${variazione.tipo}`, peId: pe.id, seduta: s.name, titolo, perche, variazione: { ...variazione, peId: pe.id, motivoId, motivo: perche } });
    const sostituisci = (motivo, perche, preferito = null) => {
      if (no.has(`cambia:${pe.exerciseId}`)) return false;
      const elenco = alternativePerMotivo({ ex, esercizi, motivo, attrezzi, evita: [...evita, ...nonProporre(settings), ...lasciati], preferiti, rispondono, presenti: version.sessions.flatMap((x) => x.exercises.map((y) => y.exerciseId)) });
      const nuovo = elenco.find((x) => x.ex.id === preferito) || elenco[0];
      if (!nuovo || sostituiti >= p('blocco.sostituzioniMax')) return false;
      sostituiti++;
      dato(`${ex.name} → ${nuovo.ex.name}`, `${perche} ${nuovo.confronto}.`, { tipo: 'sostituisci', aExerciseId: nuovo.ex.id }, motivo === 'fermo' ? 'stallo' : 'esigenze');
      return true;
    };
    // serie previste e di solito non finite: si parte da quelle che si fanno davvero
    const altre = version.sessions.some((x) => x.id !== s.id && x.exercises.some((y) => y.exerciseId === pe.exerciseId));
    const fatte = seduteEsercizio(storicoPerSeduta(workouts, { programId, sessionId: s.id, separa: altre }), pe.exerciseId, pe).filter((x) => !x.saltato && x.righe > 0 && (x.piano.sets || 0) >= pe.sets).slice(-p('stallo.sedute')); // solo dopo l'ultimo aumento: prima le serie previste erano meno
    const perSerie = ex.laterality === 'unilaterale' && pe.perLato ? 2 : 1;
    const solite = fatte.length >= p('blocco.sedutePerSerie') ? Math.floor(mediana(fatte.map((x) => x.righe / perSerie))) : pe.sets;
    let cambiato = false;
    const torna = contesto.fase.consentiAumenti === false || no.has(`fascia:${pe.exerciseId}`) ? null : ritornoAllaForza({ pe, interventi, oggi: today });
    if (torna && d?.azione !== 'cala') {
      cambiato = true;
      dato(`${ex.name}: di nuovo ${torna.repsMin}–${torna.repsMax} ripetizioni`, `Da ${torna.settimane} settimane lavora a ripetizioni più alte per cambiare stimolo. La forza cresce soprattutto con carichi alti: si torna alla fascia di prima.`, { tipo: 'ripetizioni', repsMin: torna.repsMin, repsMax: torna.repsMax });
    } else if (d?.causa === 'stimolo-esaurito') {
      if (ruolo === 'complementare') cambiato = sostituisci('fermo', 'È fermo da settimane: tra un blocco e l\'altro una variante complementare si può cambiare.');
      if (!cambiato && d.proposta.tipo === 'serie' && entra(pe)) { cambiato = true; dato(`${ex.name}: da ${pe.sets} a ${pe.sets + d.proposta.delta} serie`, 'È fermo da settimane, con continuità e sforzo a posto.', { tipo: 'serie', delta: d.proposta.delta }); }
      if (!cambiato && d.proposta.tipo === 'ripetizioni') { cambiato = true; dato(`${ex.name}: ${d.proposta.repsMin}–${d.proposta.repsMax} ripetizioni`, 'È fermo anche con più serie: stesso esercizio, altra fascia.', { tipo: 'ripetizioni', repsMin: d.proposta.repsMin, repsMax: d.proposta.repsMax }); }
      if (!cambiato && d.proposta.tipo === 'sostituisci') cambiato = sostituisci('fermo', 'Serie e ripetizioni sono già state cambiate ed è ancora fermo.');
    } else if (d?.azione === 'cala' && d.proposta?.tipo === 'indietro') {
      cambiato = true;
      dato(`${ex.name}: com'era prima`, `È in calo da dopo l'ultima modifica. ${d.proposta.testo}`, d.proposta.variazione);
    } else if (d?.azione === 'cala' && d.proposta?.tipo === 'serie') {
      cambiato = true;
      dato(`${ex.name}: da ${pe.sets} a ${pe.sets + d.proposta.delta} serie`, 'È in calo da settimane: si riparte con meno lavoro.', { tipo: 'serie', delta: d.proposta.delta });
    } else if (solite >= 1 && solite < pe.sets && ruolo !== 'prevenzione' && !no.has(`serie-meno:${pe.exerciseId}`)) {
      cambiato = true;
      dato(`${ex.name}: da ${pe.sets} a ${solite} serie`, `Di solito ne fai ${solite} su ${pe.sets}: si riparte da ciò che riesci a fare.`, { tipo: 'serie', delta: solite - pe.sets }, 'esigenze');
    } else if (d?.azione === 'chiedi' && ruolo === 'complementare') {
      cambiato = sostituisci('non-piace', d.domanda?.tipo === 'sostituito' ? 'Di solito ne fai un altro.' : 'Lo hai saltato spesso.', d.domanda?.con);
    }
    if (!cambiato && !restano.includes(ex.name)) restano.push(ex.name);
  }
  const rimandati = contesto.fase.consentiAumenti === false && contesto.decisioni.some((d) => d.stallo || d.calo);
  return { proposte, restano, nota: rimandati ? 'Ci sono esercizi fermi o in calo, ma non è il momento di cambiarli: riguardali dopo la gara o quando lo sforzo scende.' : null };
}
