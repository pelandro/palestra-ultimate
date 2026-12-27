// La scheda segue i momenti dell'anno e l'esperienza (0.68). Prima una scheda nata in preparazione restava identica in stagione, e chi
// iniziava restava «principiante» anche dopo un anno di sedute: gli studi dicono altro.
//  - In stagione si mantiene: stessi carichi e stesse ripetizioni, meno serie, pochi salti (docs/ricerca: stag-mantenere, salti-dose).
//  - Finita la stagione le serie tolte tornano, e prima della stagione successiva la prevenzione torna in due sedute (prev-adduttori).
//  - In pausa si resta lontani dal limite.
//  - Dopo un anno di sedute registrate le dosi da chi inizia non bastano più (prog-stallo, principianti).
// Tutto diventa UN cambio solo di «Migliora questa scheda» (core/migliora.js), con il perché e «Annulla»: nulla si applica da solo.
// Dati puri.
import { contesto, volumeRiferimento, sportDiCampo } from './obiettivi.js';
import { gareVicine } from './fase.js';
import { ruoloDi } from './catalog.js';
import { muscoliDi, volumeFrazionario } from './muscoli.js';

import { contattiSettimana, contattiPrevisti } from './volume.js';
import { isCounted } from './calc.js';
import { weekStart, daysBetween } from './dates.js';
import { newPrescription } from './programs.js';
import { p } from './parametri.js';

// Tre modi di allenarsi durante l'anno. Fuori stagione e preparazione chiedono lo stesso lavoro alla palestra.
export const REGIMI = { off: 'costruisce', pre: 'costruisce', in: 'mantiene', pausa: 'pausa' };
export const regimeDi = (stagione) => REGIMI[stagione] || null;
export const stagioneOggi = (profilo, events, oggi) => contesto(profilo || {}, {}, { oggi, gare: gareVicine(events || [], oggi) }).stagione;

// La data in cui il contenuto della scheda è stato deciso dall'utente: la prima versione, o l'ultima cambiata a mano in esercizi o serie.
const contenuto = (v) => JSON.stringify((v.sessions || []).map((s) => (s.exercises || []).map((pe) => [pe.exerciseId, pe.sets])));
function versioneBase(program) {
  let base = null; let prima = null; const vista = new Map();
  for (const v of [...(program?.versions || [])].sort((a, b) => a.number - b.number)) {
    if (v.ripristina) base = vista.get(v.ripristina) || base;
    else if (!prima || (!v.changeLog?.length && contenuto(v) !== contenuto(prima))) base = v;
    vista.set(v.number, base); prima = v;
  }
  return base;
}

// Il profilo com'era in un certo giorno: si parte da quello di adesso e si tolgono le modifiche fatte dopo (archivio `profileHistory`).
export function profiloAl(profilo, modifiche = [], quando = '') {
  const f = { ...profilo };
  for (const m of [...modifiche].filter((x) => x.at > quando).sort((a, b) => b.at.localeCompare(a.at))) for (const c of m.changes || []) f[c.field] = c.from;
  return f;
}

// Per quale regime è tarata oggi la scheda: l'ultimo passaggio applicato, oppure la fase indicata quando è stata scritta. Senza una fase
// di allora la scheda vale come piena: la creazione toglie serie solo se sa che si è in stagione.
export function regimeScheda({ program, interventi = [], storico, events = [] }) {
  const base = versioneBase(program);
  if (!base) return null;
  const passaggio = interventi.filter((c) => c.stagione && c.at >= base.createdAt).pop();
  if (passaggio) return regimeDi(passaggio.stagione);
  const allora = profiloAl(storico.profilo, storico.modifiche, base.createdAt);
  return regimeDi(stagioneOggi(allora, events, base.createdAt.slice(0, 10))) || 'costruisce';
}

// Settimane diverse con almeno una seduta svolta, e giorni dalla prima: serve a dire che i primi mesi sono passati.
export function praticaRegistrata(workouts, oggi) {
  const date = workouts.filter((w) => isCounted(w) && w.date <= oggi).map((w) => w.date).sort();
  return { giorni: date.length ? daysBetween(date[0], oggi) : 0, settimane: new Set(date.map(weekStart)).size };
}
export const oltreInizio = (ctx, workouts, oggi) => {
  if (ctx.livello !== 'principiante') return false;
  const x = praticaRegistrata(workouts, oggi);
  return x.giorni >= p('esperienza.giorni') && x.settimane >= p('esperienza.settimane');
};

const aTempo = (ex) => ex.measure === 'time' || ex.measure === 'kg_time';
const voci = (sessions, exMap) => sessions.flatMap((s) => (s.exercises || []).map((pe) => ({ s, pe, ex: exMap.get(pe.exerciseId), ruolo: pe.ruolo || ruoloDi(exMap.get(pe.exerciseId)) }))).filter((x) => x.ex);
const forza = (x) => x.ex.categoria === 'forza' && ['principale', 'complementare'].includes(x.ruolo) && !aTempo(x.ex);
const volumi = (sessions, exMap) => volumeFrazionario({ sessions: sessions.map((s) => ({ ...s, weekdays: [] })) }, exMap).muscoli;

const TESTI = {
  mantiene: { titolo: 'Scheda da stagione', motivo: 'In stagione: stessi carichi, meno serie', perche: 'Durante le gare la palestra serve a mantenere: carichi e ripetizioni restano, si tolgono serie e salti così arrivi più fresco in campo.' },
  costruisce: { titolo: 'Torna a costruire', motivo: 'Fuori dalla stagione: tornano le serie', perche: 'Lontano dalle gare c\'è spazio per costruire: tornano le serie che la stagione aveva tolto e la prevenzione in due sedute, finché stanno nel tuo tempo.' },
  pausa: { titolo: 'Scheda da pausa', motivo: 'Pausa o recupero: lontano dal limite', perche: 'In pausa si tiene l\'abitudine: meno serie e sforzo più basso.' },
};
const DATI = 'Fase della stagione nel profilo o nel calendario, serie della scheda';

// I gruppi di variazioni da provare uno per uno (core/migliora.js tiene quelli che non creano problemi). null se non c'è nulla da cambiare.
export function cambioStagione({ program, sessions, interventi, exMap, profilo, storico, events = [], ctx, oggi }) {
  const a = regimeDi(ctx.stagione);
  if (!a || !storico) return null;
  const da = regimeScheda({ program, interventi, storico, events });
  if (!da || da === a) return null;
  const t = TESTI[a]; const base = (v) => ({ ...v, motivoId: 'fase', motivo: t.motivo, stagione: ctx.stagione });
  const xs = voci(sessions, exMap); const gruppi = [];
  const sforzo = (pe) => pe.rpe != null && (a === 'pausa' ? pe.rpe > p('stagione.rpeMaxPausa') : da === 'pausa' && pe.rpe < p('scopo.forzaRpe') && ctx.livello !== 'principiante');
  for (const x of xs.filter((y) => forza(y) && sforzo(y.pe))) gruppi.push([base({ tipo: 'sforzo', peId: x.pe.id, rpe: a === 'pausa' ? p('stagione.rpeMaxPausa') : p('scopo.forzaRpe') })]);
  if (a !== 'costruisce' && da === 'costruisce') {
    const cresce = (x) => a === 'mantiene' && muscoliDi(x.ex).diretti.some((m) => ctx.crescere.includes(m)); // scelti dall'utente: crescono anche in stagione
    for (const x of xs.filter((y) => forza(y) && y.pe.sets > p('volume.serieMinPrincipale') && !cresce(y))) gruppi.push([base({ tipo: 'serie', peId: x.pe.id, delta: -p('prescrizione.riduzioneSerieStagione') })]);
    // i salti cresciuti in preparazione tornano alla dose di mantenimento, un salto alla volta dal più lungo
    let contatti = contattiSettimana({ sessions }, exMap); const salti = xs.filter((x) => x.ex.categoria === 'pliometria' && x.pe.repsMax > 1).map((x) => ({ ...x, min: x.pe.repsMin || x.pe.repsMax, max: x.pe.repsMax }));
    const peso = (x) => contattiPrevisti({ ...x.pe, repsMin: x.min, repsMax: x.max }, x.ex);
    while (contatti > p('plio.contattiSettimanaMin')) {
      const x = [...salti].filter((y) => y.max > (newPrescription(y.ex).repsMin || 1)).sort((y, z) => z.max - y.max)[0];
      if (!x) break;
      const prima = peso(x); x.max -= 1; x.min = Math.max(1, x.min - 1); contatti -= prima - peso(x);
      if (contatti < p('plio.contattiSettimanaMin')) { x.max += 1; x.min += 1; break; }
    }
    for (const x of salti.filter((y) => y.max !== y.pe.repsMax)) gruppi.push([base({ tipo: 'ripetizioni', peId: x.pe.id, repsMin: x.min, repsMax: x.max })]);
  }
  if (a === 'costruisce') {
    const tolte = new Map(); // serie tolte dalla stagione e non ancora rimesse
    for (const c of interventi) if (c.tipo === 'serie' && c.stagione) tolte.set(c.peId, { exId: c.daId, n: (tolte.get(c.peId)?.n || 0) + Number(c.da) - Number(c.a) });
    const torna = (x) => { const c = tolte.get(x.pe.id); return c ? c.exId === x.pe.exerciseId && c.n > 0 : !tolte.size && x.ruolo === 'principale' && x.pe.sets < p('dose.forzaSerieEsposizione'); };
    for (const x of xs.filter((y) => forza(y) && torna(y)).sort((y, z) => (z.ruolo === 'principale') - (y.ruolo === 'principale'))) gruppi.push([base({ tipo: 'serie', peId: x.pe.id, delta: 1 })]);
    if (sportDiCampo(ctx.sport)) for (const m of ['adduttori', 'ischiocrurali']) {
      const fa = (s) => s.exercises.some((pe) => { const ex = exMap.get(pe.exerciseId); return ex && muscoliDi(ex).diretti.includes(m) && (ex.categoria === 'prevenzione' || ex.categoria === 'forza'); });
      const con = sessions.filter(fa); if (con.length !== 1 || sessions.length < p('motore.prevenzioneSedute')) continue;
      const suo = con[0].exercises.map((pe) => exMap.get(pe.exerciseId)).find((ex) => ex?.categoria === 'prevenzione' && muscoliDi(ex).diretti.includes(m));
      if (suo) for (const s of sessions.filter((y) => !fa(y))) gruppi.push([base({ tipo: 'aggiungi', aSessionId: s.id, aExerciseId: suo.id, sets: p('motore.prevenzioneSerieBreve') })]);
    }
  }
  return gruppi.length ? { id: `stagione:${a}`, titolo: t.titolo, perche: t.perche, dati: DATI, affidabilita: 'media', gruppi } : null;
}

// Da chi inizia a chi ha pratica: sforzo più vicino all'obiettivo, una fascia al posto delle ripetizioni fisse e una serie in più dove il
// volume è sotto il riferimento nuovo. Il profilo passa a «1–3 anni» solo se l'utente applica il cambio.
export const PROFILO_PRATICA = { esperienzaPalestra: '1–3 anni' };
export function cambioLivello({ sessions, exMap, profilo, workouts, ctx, oggi, misure = {} }) {
  if (!oltreInizio(ctx, workouts, oggi)) return null;
  const base = (v) => ({ ...v, motivoId: 'nuova-capacita', motivo: 'Un anno di pratica: dosi da chi ha esperienza' });
  const nuovo = contesto({ ...profilo, ...PROFILO_PRATICA }, {}, { ...misure, oggi }); const rif = volumeRiferimento(nuovo); const gruppi = [];
  const xs = voci(sessions, exMap).filter(forza);
  for (const x of xs) {
    const g = [];
    if (x.pe.rpe != null && x.pe.rpe < p('scopo.forzaRpe') && nuovo.stagione !== 'pausa') g.push(base({ tipo: 'sforzo', peId: x.pe.id, rpe: p('scopo.forzaRpe') }));
    if (x.pe.repsMax > 0 && x.pe.repsMin === x.pe.repsMax) {
      const k = x.pe.repsMax <= p('metodo.repsLineareForza') ? 'forza' : 'ipertrofia';
      g.push(base({ tipo: 'ripetizioni', peId: x.pe.id, repsMin: p(`scopo.${k}RepsMin`), repsMax: p(`scopo.${k}RepsMax`) }));
    }
    if (g.length) gruppi.push(g);
  }
  const ora = volumi(sessions, exMap); const usati = new Set();
  if (!['in', 'pausa'].includes(nuovo.stagione)) for (const m of Object.keys(rif).filter((k) => (ora[k] || 0) < rif[k].min).sort((a, b) => (ora[a] || 0) / rif[a].min - (ora[b] || 0) / rif[b].min)) {
    const x = xs.filter((y) => muscoliDi(y.ex).diretti.includes(m) && !usati.has(y.pe.id) && y.pe.sets < p('dose.serieMaxComplementare')).sort((a, b) => a.pe.sets - b.pe.sets)[0];
    if (x) { usati.add(x.pe.id); gruppi.push([base({ tipo: 'serie', peId: x.pe.id, delta: 1 })]); }
  }
  if (!gruppi.length) return null;
  const { settimane } = praticaRegistrata(workouts, oggi);
  return { id: 'livello', titolo: 'Non sei più all\'inizio', perche: `Hai ${settimane} settimane di sedute registrate in più di un anno: le dosi pensate per chi inizia rendono sempre meno. Un po' più vicino al limite, una fascia di ripetizioni e qualche serie in più.`, dati: 'Sedute svolte ed esperienza nel profilo', affidabilita: 'media', gruppi, profilo: PROFILO_PRATICA };
}

// Per Oggi: c'è un passaggio da fare? Solo il titolo e il perché; che cosa cambia lo mostra «Migliora questa scheda».
export function momentoScheda({ program, version, interventi = [], exMap, profilo, storico, events = [], workouts = [], oggi, misure = {} }) {
  if (!version) return null;
  const ctx = contesto(profilo, {}, { oggi, gare: gareVicine(events, oggi), ...misure });
  const s = cambioStagione({ program, sessions: version.sessions, interventi, exMap, profilo, storico, events, ctx, oggi });
  if (s) return { ...s, chiave: `${s.id.replace(':', '-')}-${oggi.slice(0, 4)}`, testo: { mantiene: 'La scheda è ancora quella della preparazione: puoi tenere i carichi e togliere qualche serie.', costruisce: 'La scheda è ancora quella della stagione: puoi rimettere le serie tolte.', pausa: 'La scheda è ancora piena: puoi alleggerirla.' }[s.id.split(':')[1]] };
  const l = cambioLivello({ sessions: version.sessions, exMap, profilo, workouts, ctx, oggi, misure });
  return l ? { ...l, chiave: 'livello', testo: 'Ti alleni da più di un anno e la scheda è ancora da chi inizia: puoi aggiornarla.' } : null;
}
