// Ciò che la schermata «Velocità» del telefono (App/Servizi/Velocita.swift) mostra dopo aver misurato una serie: il consiglio sul peso, dove
// cade la velocità, come si è mosso il bilanciere. Una domanda sola con la risposta già pronta: le regole stanno in public/js/core, qui si
// salva la misura, si trova la serie e si fanno i comandi (fatica, «Fatta», peso delle serie rimaste) con le stesse mosse della seduta.
import { consiglioVelocita, NOTA_VELOCITA, SCOPI } from '../../../public/js/core/consiglioVelocita.js';
import { esecuzione, LIMITE_ESECUZIONE } from '../../../public/js/core/esecuzione.js';
import { misuraVelocita, grandezza } from '../../../public/js/core/velocita.js';
import { applicaObiettivo, scriviObiettivo } from '../../../public/js/core/obiettivoSerie.js';
import { annullaCorrezione, tornaAlCarico } from '../../../public/js/core/correzioneSerie.js';
import { visibleSets, updateSet } from '../../../public/js/core/workout.js';
import { unitaDi, unitaFatta } from '../../../public/js/core/lati.js';
import { caricoLeggero } from '../../../public/js/core/serieDiverse.js';
import { passoPer } from '../../../public/js/core/carichi.js';
import { kgFmt } from '../../../public/js/core/calc.js';
import { p } from '../../../public/js/core/parametri.js';
import { adesso, carica, viva, muta, segnaFatta, spostaRecupero, fuoriDallApp } from './sedutaMosse.js';

export const SFORZI = { rpe: [6, 7, 8, 9, 10], rir: [0, 1, 2, 3, 4] };
const leggeroDa = (S, e, kg) => (kg && e.plan?.leggere ? caricoLeggero(kg, e.plan.leggere.pct, passoPer(S.exMap.get(e.exerciseId), S.settings)) : null);

// Il consiglio diventa il peso delle serie rimaste. Restituisce com'erano le righe, per «Annulla»; null se non c'è niente da scrivere.
export function applicaConsiglio(S, eid, c) {
  const e = S.w.entries.find((x) => x.id === eid);
  if (!c?.applica || !e) return null;
  if (c.applica.torna) {
    muta(S, eid, (x) => tornaAlCarico(x, adesso()));
    return { eid, sets: e.sets, correzione: e.correzione };
  }
  const righe = visibleSets(e).filter((x) => !x.warmup && !x.done && !x.leggera);
  const { modificabili } = applicaObiettivo(c.applica, righe);
  if (!modificabili.length) return null;
  muta(S, eid, (x) => scriviObiettivo(x, c.applica, modificabili, { now: adesso(), leggero: leggeroDa(S, e, c.applica.kg) }));
  return { eid, sets: e.sets, correzione: e.correzione };
}
export const annullaConsiglio = (S, prima) =>
  muta(S, prima.eid, (x) => ({ ...annullaCorrezione(x, prima.sets, adesso()), ...(prima.correzione ? { correzione: prima.correzione } : {}) }));

// Com'erano le serie prima dell'ultimo consiglio applicato, per misura: finché l'app resta aperta si può tornare indietro.
const prima = new Map();

// `misura`: una voce di «filmati-misure»; `azione`: 'sforzo' (con `valore`), 'segna', 'applica', 'annulla', 'recupero' oppure null.
export async function esitoVelocita(repo, manda, { esercizio, misura, azione = null, valore = null }) {
  const ex = await repo.getExercise(esercizio);
  const letta = ex && misuraVelocita(misura, ex.id);
  if (!letta) return null;
  await repo.salvaVelocita(ex.id, [misura]);
  const S = letta.workoutId ? await carica(repo, letta.workoutId) : null;
  const misure = S?.velocita || (await repo.listVelocita({ exerciseId: ex.id }));
  const m = misure.find((x) => x.id === letta.id) || letta;
  const voce = () => S?.w.entries.find((x) => x.exerciseId === ex.id && !x.skipped && visibleSets(x).some((s) => s.id === m.serie)) || null;
  const serie = () => (voce() ? unitaDi(voce(), m.serie) : null);
  const consiglia = () => consiglioVelocita({ m, misure, ex, entry: voce(), passo: S ? passoPer(ex, S.settings) : 0 });
  const attiva = !!S && viva(S) && !!voce();

  if (azione && attiva) {
    const e = voce();
    const u = serie();
    if (azione === 'sforzo' && SFORZI[S.scala].includes(valore))
      muta(S, e.id, (x) => u.righe.reduce((a, r) => updateSet(a, r.id, { [S.scala]: valore }, adesso()), x));
    if (azione === 'segna' && segnabile(u, m)) {
      const r = u.righe[0];
      const peso = r.load > 0 || !m.kg ? {} : { load: m.kg, autoLoad: false, autoBodyweight: false };
      muta(S, e.id, (x) => updateSet(x, r.id, { reps: m.ripetizioni.length, doseManuale: true, ...peso }, adesso()));
      segnaFatta(S, e.id, u.id);
    }
    if (azione === 'recupero') spostaRecupero(S, p('velocita.recuperoExtraSec'));
    if (azione === 'applica') {
      const com = applicaConsiglio(S, e.id, consiglia());
      if (com) prima.set(m.id, com);
    }
    if (azione === 'annulla' && prima.has(m.id)) {
      annullaConsiglio(S, prima.get(m.id));
      prima.delete(m.id);
    }
    await S.coda;
    manda({ tipo: 'nativo', nome: 'seduta', dati: fuoriDallApp(S) });
  }

  const c = consiglia();
  const u = attiva ? serie() : null;
  const come = esecuzione(m, ex, misure);
  const una = u && !u.warmup ? u.righe[0] : null;
  return {
    consiglio: {
      tipo: c.aspetta ? 'aspetta' : c.tipo,
      titolo: c.titolo,
      testo: c.motivo,
      applica: attiva && c.applica ? `Usa ${kgFmt(c.applica.kg)} kg${c.applica.reps ? ` × ${c.applica.reps}` : ''}` : null,
      annulla: attiva && prima.has(m.id),
      recupero: attiva && c.aspetta && S.w.rest && azione !== 'recupero' ? `+${p('velocita.recuperoExtraSec')} s di recupero` : null,
      altro: c.consigli,
      dati: [...c.dati, NOTA_VELOCITA],
    },
    fascia: c.fascia
      ? { da: c.fascia.da, a: c.fascia.a, posto: c.fascia.posto, scopo: SCOPI[c.scopo], valore: c.valore, solito: c.confronto?.attesa ?? null }
      : null,
    picco: grandezza(ex) === 'picco',
    sforzo: una
      ? {
          titolo: S.scala === 'rir' ? 'Quante ripetizioni ti restavano?' : 'Quanto è stata dura? (RPE)',
          valori: SFORZI[S.scala],
          scelto: una[S.scala] ?? null,
          serve: c.serve === 'sforzo',
        }
      : null,
    segna: segnabile(u, m) && m.kg ? `Segna la serie: ${kgFmt(una?.load > 0 ? una.load : m.kg)} kg × ${m.ripetizioni.length}` : null,
    esecuzione: come ? { voci: come.voci, limite: LIMITE_ESECUZIONE } : null,
  };
}
// Il video conta le ripetizioni di una serie intera: con Dx e Sx insieme non si sa di quale lato siano.
const segnabile = (u, m) => !!u && !unitaFatta(u) && u.righe.length === 1 && !u.righe[0].side && m.ripetizioni.length > 0;
