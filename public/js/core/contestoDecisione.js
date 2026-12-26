// Un solo punto da cui passano tutte le decisioni sulla scheda (0.62). Prima Oggi, Progressione, seduta, adattamento e nuovo blocco
// chiamavano gli stessi calcoli con dati diversi (chi senza la fase, chi senza le modifiche già fatte, chi con quattro settimane
// soltanto) e potevano dare consigli opposti sullo stesso esercizio. Qui si preparano una volta i dati che servono:
//   sedute fino a oggi, fase del calendario, modifiche già fatte alla scheda e com'è andata dopo, cambi che l'utente non vuole
//   (core/memoria.js), salto dell'attrezzo, fatica che riguarda più esercizi.
// Dati puri.
import { tenutiCosi } from './restaIndietro.js';
import { faseDelGiorno } from './fase.js';
import { passoPer } from './carichi.js';
import { revisioneConContesto, valutaEsercizio, storicoPerSeduta } from './progressione.js';
import { esitiModifiche, giaProvate, preferenzeAttive } from './memoria.js';

export const versioneAttiva = (program) => program?.versions?.find((v) => v.id === program.activeVersionId) || program?.active || program?.versions?.[program.versions.length - 1] || null;
// Le modifiche motivate che valgono ancora: se l'utente è tornato a una versione vecchia, quelle fatte dopo non ci sono più.
export function interventiDi(program) {
  let voci = [];
  for (const v of program?.versions || []) {
    if (v.ripristina) voci = voci.filter((x) => x.numero <= v.ripristina);
    voci.push(...(v.changeLog || []).map((c) => ({ numero: v.number, c })));
  }
  return voci.map((x) => x.c);
}

const DOSE = ['exerciseId', 'sets', 'repsMin', 'repsMax', 'rpe', 'perLato', 'ruolo'];
const stessaDose = (a, b) => !!a && !!b && DOSE.every((k) => (a[k] ?? null) === (b[k] ?? null)) && (a.leggere?.sets || 0) === (b.leggere?.sets || 0);

// `fase` si può passare se è già stata calcolata per lo stesso giorno.
// Restituisce {decisioni, fase, interventi, esiti, faticaDiffusa, decidi(pe, sessionId, ex)}: `decidi` serve alla seduta, dove la prescrizione
// può essere diversa da quella della scheda (settimana modificata, meno serie): se è uguale, la risposta è la stessa delle altre schermate.
export function contestoScheda({ program, version = versioneAttiva(program), workouts = [], exMap, events = [], settings = {}, oggi, fase = null }) {
  const fino = workouts.filter((w) => w.date <= oggi);
  const f = fase || faseDelGiorno({ today: oggi, events, workouts: fino });
  const interventi = interventiDi(program);
  const passo = (ex) => passoPer(ex, settings);
  const programId = program?.id || version?.programId;
  const tenuti = tenutiCosi(settings.dismissedHints, oggi); // «Tienilo così»: per un po' non si richiede
  const esiti = version ? esitiModifiche({ interventi, version, programId, workouts: fino, exMap, oggi }) : [];
  // i passi contro uno stallo da saltare: quelli che l'utente non vuole e quelli già provati senza risultati
  const no = preferenzeAttive(settings); const provate = giaProvate(esiti, oggi);
  const daSaltare = (exId) => {
    const m = new Map([...(provate.get(exId) || [])].map((tipo) => [tipo, 'provato']));
    for (const [tipo, k] of [['serie', `serie-piu:${exId}`], ['ripetizioni', `fascia:${exId}`], ['sostituisci', `cambia:${exId}`]]) if (no.has(k)) m.set(tipo, 'scelta');
    return m;
  };
  const { decisioni, faticaDiffusa } = version ? revisioneConContesto({ daSaltare, tenuti, version, programId, exMap, workouts: fino, fase: f, oggi, interventi, passo }) : { decisioni: [], faticaDiffusa: false };
  const decidi = (pe, sessionId, ex = exMap.get(pe.exerciseId)) => {
    const originale = version?.sessions.find((s) => s.id === sessionId)?.exercises.find((x) => x.id === pe.id);
    if (stessaDose(originale, pe)) return decisioni.find((d) => d.peId === pe.id && d.sessionId === sessionId) || null;
    const separa = !!version?.sessions.some((altra) => altra.id !== sessionId && altra.exercises?.some((x) => x.exerciseId === pe.exerciseId));
    return valutaEsercizio({ pe, ex, workouts: storicoPerSeduta(fino, { programId, sessionId, separa }), tutti: fino, oggi, interventi, faticaDiffusa, fase: f, tieni: tenuti.has(pe.id), passo: passo(ex), exMap, salta: daSaltare(pe.exerciseId) });
  };
  return { version, decisioni, fase: f, interventi, esiti, faticaDiffusa, decidi };
}
