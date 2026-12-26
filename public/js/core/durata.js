// Durata stimata di una seduta: riscaldamento, lavoro (ripetizioni × tempo per ripetizione, oppure durata), preparazione di
// ogni serie, recuperi (in superset un solo recupero per giro, il più lungo) e cambi di esercizio. Nei lavori unilaterali
// una serie comprende i due lati: il lavoro raddoppia, il recupero no.
// È una STIMA con tempi medi dichiarati in parametri.js (scelte applicate, tranne il riscaldamento dal documento di
// partenza): serve a capire se una seduta sta nel tempo disponibile, non a cronometrare.
// Dati puri.
import { righePreviste } from './calc.js';
import { normalizza } from './superset.js';
import { p } from './parametri.js';
import { serieLeggere, ripetizioniLeggere } from './serieDiverse.js';
import { ruoloDi } from './catalog.js';
import { qualitaDi } from './qualitaAtletiche.js';

const media = (a, b) => (a != null && b != null ? (a + b) / 2 : a ?? b ?? null);

function blocco(pe, ex, recuperoPredefinito) {
  const aTempo = ex.measure === 'time' || ex.measure === 'kg_time';
  const righe = righePreviste(pe, ex.laterality);
  const serie = pe.perLato && ex.laterality === 'unilaterale' ? pe.sets || 0 : righe;
  const perRiga = aTempo ? media(pe.durationMin, pe.durationMax) ?? 0 : (media(pe.repsMin, pe.repsMax) ?? 0) * p('durata.secondiRipetizione');
  // serie differenziate: le leggere hanno le loro ripetizioni
  const quota = serieLeggere(pe) && pe.sets ? serieLeggere(pe) / pe.sets : 0;
  const rl = quota ? ripetizioniLeggere(pe) : null;
  const perRigaLeggera = rl ? (media(rl.repsMin, rl.repsMax) ?? 0) * p('durata.secondiRipetizione') : 0;
  return {
    serie,
    lavoro: righe * ((1 - quota) * perRiga + quota * perRigaLeggera) + serie * p('durata.secondiPreparazioneSerie'),
    recupero: pe.restSec ?? recuperoPredefinito,
  };
}

// `recuperoPredefinito`: secondi da usare se la
// prescrizione non dice il recupero (di solito quello delle impostazioni).
// `ritmo`: quanto ci mette davvero la persona rispetto a questa stima (core/ritmo.js; 1 = la stima così com'è).
export function durataSeduta(seduta, exMap, { recuperoPredefinito = p('durata.recuperoPredefinitoSec'), riscaldamento = true, ritmo = 1 } = {}) {
  const { exercises } = normalizza(seduta?.exercises || [], exMap);
  const voci = exercises.map((pe) => ({ pe, ex: exMap.get(pe.exerciseId) })).filter((x) => x.ex);
  const dati = voci.map(({ pe, ex }) => blocco(pe, ex, recuperoPredefinito));
  const perEsercizio = voci.map(({ pe }, i) => ({ id: pe.id, exerciseId: pe.exerciseId, secondi: dati[i].lavoro }));
  let secondi = dati.reduce((t, d) => t + d.lavoro, 0);
  const blocchi = [];
  for (let i = 0; i < dati.length; i++) {
    const a = dati[i];
    const b = voci[i + 1]?.pe.abbinato ? dati[i + 1] : null;
    if (!b) {
      const r = Math.max(0, a.serie - 1) * a.recupero;
      secondi += r; perEsercizio[i].secondi += r;
      blocchi.push({ nomi: [voci[i].ex.name], secondi: a.lavoro + r });
      continue;
    }
    const comuni = Math.min(a.serie, b.serie);
    const rimaste = Math.abs(a.serie - b.serie);
    const r = (rimaste ? comuni : Math.max(0, comuni - 1)) * Math.max(a.recupero, b.recupero) + Math.max(0, rimaste - 1) * (a.serie > b.serie ? a.recupero : b.recupero);
    secondi += r; perEsercizio[i].secondi += r / 2; perEsercizio[i + 1].secondi += r / 2;
    blocchi.push({ nomi: [voci[i].ex.name, voci[i + 1].ex.name], secondi: a.lavoro + b.lavoro + r });
    i++;
  }
  const cambi = Math.max(0, blocchi.length - 1) * p('durata.secondiCambioEsercizio');
  secondi += cambi;
  const risc = riscaldamento && voci.length ? p('durata.minutiRiscaldamento') * 60 : 0;
  secondi += risc;
  if (ritmo !== 1) for (const x of [...perEsercizio, ...blocchi]) x.secondi *= ritmo;
  return { secondi: Math.round(secondi * ritmo), minuti: Math.round((secondi * ritmo) / 60), perEsercizio, blocchi, riscaldamentoMin: Math.round((risc * ritmo) / 60), cambiMin: Math.round((cambi * ritmo) / 60) };
}

// Testo breve che dice come si è stimata la durata (per la schermata e per la richiesta a Claude).
export const NOTA_DURATA = `Stima: riscaldamento ${p('durata.minutiRiscaldamento')} minuti, circa ${p('durata.secondiRipetizione')} secondi a ripetizione, ${p('durata.secondiPreparazioneSerie')} secondi per preparare ogni serie, i recuperi scritti (${p('durata.recuperoPredefinitoSec')} secondi se mancano) e ${p('durata.secondiCambioEsercizio')} secondi per cambiare esercizio. Tempi medi scelti dall'app: la durata reale dipende da te e dalla palestra.`;

// Se la seduta supera i minuti disponibili, che cosa togliere per prima: esercizi complementari che non allenano una
// priorità (dagli ultimi), poi una serie dai complementari, poi una serie dai principali sopra il minimo. Mai la
// prevenzione e mai la potenza prima del resto. Proposte, non modifiche: le applica l'utente.
export function proposteRiduzione(seduta, exMap, { minuti, priorita = [], recuperoPredefinito, ritmo = 1 } = {}) {
  const stima = (exercises) => durataSeduta({ ...seduta, exercises }, exMap, { recuperoPredefinito, ritmo }).secondi;
  let { exercises } = normalizza(seduta.exercises || [], exMap);
  let secondi = stima(exercises);
  const eccesso = secondi - minuti * 60;
  if (!(minuti > 0) || eccesso <= 0) return { eccessoMin: 0, proposte: [] };
  const voci = exercises.map((pe) => ({ pe, ex: exMap.get(pe.exerciseId) })).filter((x) => x.ex);
  const prioritario = (ex) => priorita.some((k) => qualitaDi(ex).has(k));
  const proposte = [];
  const aggiungi = (pe, testo, togli = false) => {
    if (secondi <= minuti * 60) return;
    const indice = exercises.findIndex((e) => e === pe || (pe.id != null && e.id === pe.id));
    if (indice < 0) return;
    const copia = [...exercises];
    if (togli) {
      copia.splice(indice, 1);
      if (copia[indice]?.abbinato) copia[indice] = { ...copia[indice], abbinato: false };
    } else copia[indice] = { ...pe, sets: pe.sets - 1 };
    const dopo = stima(copia);
    if (dopo >= secondi) return;
    proposte.push({ testo, risparmioSec: secondi - dopo });
    exercises = copia;
    secondi = dopo;
  };
  const complementari = voci.filter(({ pe, ex }) => ['complementare', 'mobilita'].includes(pe.ruolo || ruoloDi(ex)) && !prioritario(ex)).reverse();
  for (const { pe, ex } of complementari) aggiungi(pe, `Togli ${ex.name} (complementare, non tra le tue priorità) o spostalo in un'altra seduta.`, true);
  for (const { pe, ex } of voci.filter(({ pe: x, ex: e }) => (x.ruolo || ruoloDi(e)) === 'complementare' && prioritario(e) && x.sets > 1)) {
    aggiungi(pe, `${ex.name}: una serie in meno.`);
  }
  for (const { pe, ex } of voci.filter(({ pe: x, ex: e }) => (x.ruolo || ruoloDi(e)) === 'principale' && x.sets > p('volume.serieMinPrincipale'))) {
    aggiungi(pe, `${ex.name}: una serie in meno (almeno ${p('volume.serieMinPrincipale')} per la forza).`);
  }
  if (secondi > minuti * 60) proposte.push({ testo: 'Anche così la seduta resta lunga: valuta di dividerla in due sedute o di accorciare i recuperi degli esercizi complementari.', risparmioSec: 0 });
  return { eccessoMin: Math.round(eccesso / 60), proposte };
}
