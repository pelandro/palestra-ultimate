// Una tenuta si propone solo quando la situazione la chiede (0.57, docs/kit/08): una per volta, con il motivo e quanto è
// sostenuta, e la applica sempre l'utente. Tre casi nati dai dati dell'app:
//  - gara entro 2–3 giorni: nella seduta di oggi metà delle serie di squat diventa spinta breve contro i fermi (solo per oggi);
//  - chi corre e salta: polpacci con contrazioni ripetute (nuova versione della scheda);
//  - nessun attrezzo e nessun lavoro di braccia o tirata: contrazioni senza carico (nuova versione).
// Il quarto caso (esercizio fermo nello stesso punto) si offre dentro lo stallo, e il punto lo sceglie l'utente: l'app non lo sa.
// Tutti gli altri casi: nessuna tenuta oltre al core. Dati puri.
import { newPrescription } from './programs.js';
import { applicaScopo } from './isometrie.js';
import { statoAttrezzatura } from './elenco.js';
import { durataSeduta } from './durata.js';
import { conSerie } from './serieDiverse.js';
import { livelloAtleta } from './prescrizione.js';
import { sportDiCampo, SPORT_DA_TESTO } from './obiettivi.js';
import { isActive, eventTitle } from './eventi.js';
import { isCounted } from './calc.js';
import { daysBetween } from './dates.js';
import { ruoloDi } from './catalog.js';
import { p } from './parametri.js';

const PIN = { back_squat: 'iso_pin_squat', front_squat: 'iso_pin_squat', barbell_bench_press: 'iso_pin_press', db_bench_press: 'iso_pin_press', deadlift: 'iso_pin_pull', sumo_deadlift: 'iso_pin_pull' };
// Le posizioni stanno in isometrie.js; qui le parole con cui si chiede dove ci si blocca.
export const DOVE = [['In basso (muscolo allungato)', 'In basso, alla partenza'], ['A metà', 'A metà'], ['Vicino alla fine', 'Vicino alla fine']];

const usabile = (ex, profilo) => !!ex && !(profilo?.eserciziEvitati || []).includes(ex.id) && ['completa', 'sconosciuta'].includes(statoAttrezzatura(ex, profilo?.attrezzatura));
const presente = (version, id) => (version?.sessions || []).some((s) => s.exercises.some((pe) => pe.exerciseId === id));

// La spinta contro i fermi per un esercizio fermo: null se non ce n'è una adatta, se c'è già o se l'esperienza è breve.
export function spintaPerStallo({ ex, version, exMap, profile = {} }) {
  const pin = exMap.get(PIN[ex?.id]);
  if (!usabile(pin, profile) || presente(version, pin.id) || livelloAtleta(profile) === 'principiante') return null;
  return pin;
}

// Gara vicina: che cosa diventa la seduta di oggi, o null. La scheda non si tocca.
export function tenutaGara({ session, exMap, events = [], today, profile = {} }) {
  const gara = events.find((e) => isActive(e) && ['torneo', 'partita'].includes(e.type) && !['saltato', 'annullato'].includes(e.status)
    && daysBetween(today, e.date) > 0 && daysBetween(today, e.date) <= p('tenute.giorniPrimaGara'));
  const pin = exMap.get('iso_pin_squat');
  if (!gara || !usabile(pin, profile) || livelloAtleta(profile) === 'principiante') return null;
  const i = (session?.exercises || []).findIndex((pe) => {
    const ex = exMap.get(pe.exerciseId);
    return ex && ex.pattern === 'squat' && ex.categoria === 'forza' && ex.measure === 'kg_reps' && (pe.ruolo || ruoloDi(ex)) === 'principale' && pe.sets > p('volume.serieMinPrincipale');
  });
  if (i < 0 || session.exercises.some((pe) => pe.exerciseId === pin.id)) return null;
  const squat = session.exercises[i];
  const spinta = applicaScopo(newPrescription(pin), 'settimana-gara', 'A metà');
  const fine = session.exercises[i + 1]?.abbinato ? i + 2 : i + 1;
  const exercises = session.exercises.with(i, conSerie(squat, Math.ceil(squat.sets / 2))).toSpliced(fine, 0, spinta);
  return {
    session: { ...session, exercises },
    testo: `«${eventTitle(gara)}» è vicina: ${Math.ceil(squat.sets / 2)} serie di ${exMap.get(squat.exerciseId).name} invece di ${squat.sets}, poi ${spinta.sets} spinte di ${spinta.durationMax} s contro i fermi a metà. In un piccolo studio su una seduta sola hanno lasciato meno fatica il giorno dopo.`,
  };
}

// La proposta che cambia la scheda (al massimo una), o null. `interventi`: le voci di changeLog della scheda: un esercizio
// già aggiunto o tolto non si ripropone. `novita`: falso vicino a una gara o dopo un torneo.
export function tenutaScheda({ version, programId, exMap, profile = {}, workouts = [], interventi = [], novita = true, ritmo = 1, rifiutati = [] }) {
  if (!novita || !version?.sessions?.length) return null;
  const svolte = workouts.filter((w) => isCounted(w) && w.source?.programId === programId).length;
  if (svolte < p('progressione.sedute')) return null; // prima si prova la scheda com'è
  const tutti = version.sessions.flatMap((s) => s.exercises.map((pe) => ({ s, pe, ex: exMap.get(pe.exerciseId) }))).filter((x) => x.ex);
  const nuovo = (id) => {
    const ex = exMap.get(id);
    return usabile(ex, profile) && !rifiutati.includes(id) && !presente(version, id) && !interventi.some((c) => c.aId === id || c.daId === id) ? ex : null;
  };
  const minuti = Number(profile.minutiSeduta) || 0;
  const durata = (exercises) => durataSeduta({ exercises }, exMap, { ritmo }).secondi / 60;
  const entra = (s, exercises) => !minuti || durata(exercises) <= Math.max(minuti, durata(s.exercises));
  // la seduta con più tempo libero tra quelle indicate, se l'esercizio ci sta
  const dove = (ex, sedute) => [...sedute].sort((a, b) => durata(a.exercises) - durata(b.exercises)).find((s) => entra(s, [...s.exercises, newPrescription(ex)]));

  const polpaccio = nuovo('iso_calf_hold');
  const salta = tutti.filter((x) => x.ex.categoria === 'pliometria');
  if (polpaccio && (salta.length || sportDiCampo(SPORT_DA_TESTO[profile.sport]))) {
    const base = {
      situazione: 'polpacci', titolo: 'Polpacci e tendine d\'Achille', exerciseId: polpaccio.id,
      sostegno: 'Sul tendine le contrazioni di 3 secondi ripetute hanno funzionato bene, ma con 4 sedute a settimana: con 1–2 non si sa.',
    };
    const alzate = tutti.find((x) => x.ex.pattern === 'calf' && x.pe.exerciseId !== polpaccio.id && entra(x.s, x.s.exercises.map((pe) => (pe === x.pe ? newPrescription(polpaccio) : pe))));
    if (alzate) return { ...base, sessione: alzate.s.name, testo: `In «${alzate.s.name}», ${polpaccio.name} al posto di ${alzate.ex.name}: 5 serie da 4 spinte di 3 s, caviglia neutra.`, variazione: { tipo: 'sostituisci', peId: alzate.pe.id, aExerciseId: polpaccio.id } };
    const s = dove(polpaccio, version.sessions.filter((x) => (salta.length ? salta.some((y) => y.s === x) : true)));
    if (s) return { ...base, sessione: s.name, testo: `Aggiungi ${polpaccio.name} in fondo a «${s.name}»: 5 serie da 4 spinte di 3 s, caviglia neutra.`, variazione: { tipo: 'aggiungi', aSessionId: s.id, aExerciseId: polpaccio.id } };
  }

  const attrezzi = profile.attrezzatura || [];
  const braccia = nuovo('iso_cocontraction_arm');
  if (braccia && attrezzi.length && attrezzi.every((k) => k === 'corpo-libero' || k === 'box') && !tutti.some((x) => ['pull', 'curl'].includes(x.ex.pattern))) {
    const s = dove(braccia, version.sessions);
    if (s) return {
      situazione: 'senza-attrezzi', titolo: 'Braccia senza attrezzi', exerciseId: braccia.id, sessione: s.name,
      sostegno: 'Uno studio piccolo, solo sulle braccia: utile quando non ci sono attrezzi, non sostituisce i pesi.',
      testo: `Aggiungi in «${s.name}» le contrazioni senza carico: 3 serie da 10 contrazioni di 4 s.`, variazione: { tipo: 'aggiungi', aSessionId: s.id, aExerciseId: braccia.id },
    };
  }
  return null;
}
