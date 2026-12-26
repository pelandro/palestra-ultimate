// Resoconto di una scheda in un periodo: «com'è andata». Funzioni pure, senza rete né pagina.
//
// Descrive ciò che è stato REGISTRATO, senza voti e senza cause: sedute svolte e previste, volume, sforzo, come sono cambiati i carichi
// degli esercizi, test, carico complessivo, sensazioni di recupero e dati dell'orologio (rispetto ai giorni prima), variazioni applicate alla scheda.
// I dati mancanti si dichiarano e non si stimano. Serve a chi cambia scheda (resoconto della scheda che lascia) e alla richiesta a Claude.
import { addDays, daysBetween } from './dates.js';
import { isCounted, exerciseHistory, workoutSummary, countedSets, rpeSerie } from './calc.js';
import { planInRange, adherence } from './pianificazione.js';
import { volumeSvolto } from './volume.js';
import { seriesMetric } from './tendenze.js';
import { sommaCarico } from './carico.js';
import { confrontoTest } from './prestazione.js';
import { recoverySummary, CAMPI_RECUPERO } from './recupero.js';
import { METRICHE, confrontaValori } from './garmin.js';
import { MUSCOLI } from './muscoli.js';
import { p } from './parametri.js';
import { stimaSensata } from './stimabile.js';

const round1 = (n) => Math.round(n * 10) / 10;
const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

// Dal primo all'ultimo giorno in cui la scheda è stata seguita: i periodi in cui era quella attuale e le sedute fatte con essa.
// La scheda attuale arriva a oggi; una scheda lasciata, all'ultimo giorno in cui è stata in uso. Null se non è mai stata usata.
export function periodoScheda(program, workouts, oggi) {
  const mie = (workouts || []).filter((w) => w.source?.programId === program?.id && w.status !== 'annullata');
  const date = [...(program?.planPeriods || []).flatMap((x) => [x.start, x.end || (program.isCurrent ? oggi : null)]), ...mie.map((w) => w.date)].filter(Boolean).sort();
  if (!date.length) return null;
  const from = date[0];
  const to = program?.isCurrent ? oggi : date[date.length - 1];
  return { from, to: to < from ? from : to };
}

/**
 * @param {object} d
 * @param {object} d.program la scheda (con `versions`, `planPeriods`)  @param {object[]} d.programs tutte le schede (per le sedute previste)
 * @param {object[]} d.workouts @param {object[]} d.events @param {object[]} d.exercises @param {object[]} d.tests @param {object[]} d.testTypes
 * @param {object[]} [d.recovery] @param {object[]} [d.garmin] @param {string} d.from @param {string} d.to @param {string} d.today
 */
export function resocontoPeriodo({ program, programs = [], workouts = [], events = [], exercises = [], tests = [], testTypes = [], recovery = [], garmin = [], from, to, today }) {
  const giorni = daysBetween(from, to) + 1;
  const settimane = Math.max(1, round1(giorni / 7));
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const vive = workouts.filter((w) => w.status !== 'annullata');
  const inPeriodo = (w) => w.date >= from && w.date <= to;
  const mie = vive.filter((w) => w.source?.programId === program?.id && inPeriodo(w));
  const svolte = mie.filter(isCounted);
  const out = { periodo: { from, to, giorni, settimane }, scheda: program ? { nome: program.name, obiettivo: program.goal || null } : null, note: [] };

  // ---- sedute e costanza
  const piano = planInRange(programs, vive, from, to, today);
  const aderenza = adherence(piano.items.filter((o) => !program || o.programId === program.id), from, to, today);
  const fuoriScheda = vive.filter((w) => inPeriodo(w) && isCounted(w) && w.source?.programId !== program?.id).length;
  out.sedute = {
    svolte: svolte.filter((w) => w.status === 'completata').length, parziali: svolte.filter((w) => w.status === 'parziale').length,
    saltate: mie.filter((w) => w.status === 'saltata').length,
    previste: aderenza.planned, previsteSvolte: aderenza.completed + aderenza.partial, costanzaPct: aderenza.pct, fuoriScheda,
    allaSettimana: svolte.length ? round1(svolte.length / settimane) : 0,
  };
  if (!aderenza.planned) out.note.push('Nel periodo la scheda non prevedeva sedute (nessun giorno scelto, oppure non era la scheda attuale): non si può dire quante erano previste.');
  if (!svolte.length) { out.vuoto = true; out.note.push('Nessuna seduta svolta con questa scheda nel periodo.'); }

  // ---- volume e sforzo (solo le sedute fatte con la scheda; riscaldamento escluso; unilaterali per lato)
  const vol = volumeSvolto(svolte, exMap, from, to);
  out.volume = {
    serie: vol.serie, serieASettimana: round1(vol.serie / settimane), tonnellaggioKg: Math.round(svolte.reduce((t, w) => t + workoutSummary(w).volume, 0)),
    muscoli: Object.entries(vol.muscoli).map(([k, n]) => ({ id: k, nome: MUSCOLI[k], serie: n, serieASettimana: round1(n / settimane) })).sort((a, b) => b.serie - a.serie),
  };
  const sforziSerie = svolte.flatMap((w) => (w.entries || []).flatMap((e) => countedSets(e).map(rpeSerie).filter((v) => v != null)));
  const rpeSedute = svolte.map((w) => w.sessionRpe).filter((v) => v > 0);
  const durate = svolte.map((w) => w.durationMin).filter((v) => v > 0);
  out.sforzo = { rpeMedioSerie: sforziSerie.length ? round1(media(sforziSerie)) : null, serieConRpe: sforziSerie.length, rpeMedioSeduta: rpeSedute.length ? round1(media(rpeSedute)) : null, durataMediaMin: durate.length ? Math.round(media(durate)) : null };

  // ---- esercizi: com'è cambiato il valore migliore di ogni seduta tra le prime e le ultime del periodo (sempre la stessa metrica).
  // (0.62) la media di tre sedute per parte: una prima o un'ultima seduta particolare da sola ribaltava il risultato
  const ids = new Set(); const saltati = new Map();
  for (const w of mie) for (const e of w.entries || []) { if (e.skipped) saltati.set(e.exerciseId, (saltati.get(e.exerciseId) || 0) + 1); else if (isCounted(w)) ids.add(e.exerciseId); }
  const esercizi = [];
  for (const id of ids) {
    const ex = exMap.get(id);
    const punti = exerciseHistory(svolte, id, { stima: stimaSensata(ex) });
    if (!ex || !punti.length) continue;
    const r = { exerciseId: id, nome: ex.name, sedute: punti.length, saltato: saltati.get(id) || 0 };
    const sm = punti.length >= 2 ? seriesMetric(punti, ex.measure) : null;
    if (sm && sm.values.length >= 2) {
      const v = sm.values.map((x) => x.v);
      const k = Math.min(p('resoconto.seduteConfronto'), Math.floor(v.length / 2));
      const primo = media(v.slice(0, k)); const ultimo = media(v.slice(v.length - k));
      Object.assign(r, { metrica: sm.label, unita: sm.unit, primo: round1(primo), ultimo: round1(ultimo), delta: round1(ultimo - primo), pct: primo ? round1(((ultimo - primo) / primo) * 100) : null, serie: sm.values.map((x) => x.v) });
    }
    esercizi.push(r);
  }
  out.esercizi = esercizi.sort((a, b) => b.sedute - a.sedute || a.nome.localeCompare(b.nome));
  out.eserciziSaltati = [...saltati.entries()].filter(([id]) => !ids.has(id)).map(([id, n]) => ({ exerciseId: id, nome: exMap.get(id)?.name || id, volte: n }));

  // ---- carico complessivo (palestra e Ultimate, registrato; stimato dichiarato)
  const c = sommaCarico(vive, events, from, to);
  const caricoScheda = sommaCarico(svolte, [], from, to);
  out.carico = { palestra: Math.round(c.gym), palestraScheda: Math.round(caricoScheda.gym), sport: Math.round(c.sport), stimato: Math.round(c.stimato), senzaDati: c.gymMancanti + c.sportMancanti };

  // ---- test atletici (stesso test, stesso protocollo; risultato ultimo del periodo contro il precedente)
  out.test = confrontoTest({ tests, types: testTypes, from, to, events }).filter((t) => t.stato !== 'nessun-dato-nel-periodo').map((t) => ({
    test: t.label, lato: t.side || null, stato: t.stato, unita: t.unit, da: t.base ? t.base.value : null, a: t.ultimo ? t.ultimo.value : null, pct: t.pct ?? null,
  }));

  // ---- recupero: sensazioni scritte e dati dell'orologio (media del periodo contro i giorni prima, in parole, senza giudizio)
  const sens = recoverySummary(recovery, from, to);
  out.recupero = { sensazioni: sens.giorni ? { giorni: sens.giorni, ...Object.fromEntries(CAMPI_RECUPERO.filter((k) => sens[k.key].giorni).map((k) => [k.key, round1(sens[k.key].media)])) } : null, orologio: [] };
  const prima = (g) => g.date >= addDays(from, -p('garmin.giorniBase')) && g.date < from;
  for (const m of METRICHE) {
    const nel = garmin.filter((g) => g.date >= from && g.date <= to).map((g) => m.leggi(g)).filter((v) => v !== null && v !== undefined);
    if (!nel.length) continue;
    const pre = garmin.filter(prima).map((g) => m.leggi(g)).filter((v) => v !== null && v !== undefined);
    out.recupero.orologio.push({ id: m.id, nome: m.nome, unita: m.unita, dec: m.dec, giorni: nel.length, media: round1(media(nel)), confronto: confrontaValori(nel, pre) });
  }
  if (!out.recupero.sensazioni && !out.recupero.orologio.length) out.note.push('Nessun dato di recupero (sensazioni o orologio) nel periodo.');

  // ---- variazioni applicate alla scheda nel periodo
  out.variazioni = (program?.versions || []).flatMap((v) => (v.changeLog || []).filter((c2) => c2.at && c2.at.slice(0, 10) >= from && c2.at.slice(0, 10) <= to).map((c2) => ({ versione: v.number, data: c2.at.slice(0, 10), tipo: c2.tipo, daId: c2.daId, da: c2.da, a: c2.a, motivo: c2.motivo })));
  out.versioni = (program?.versions || []).filter((v) => (v.createdAt || '').slice(0, 10) >= from && (v.createdAt || '').slice(0, 10) <= to).length;
  return out;
}

// Versione compatta per la richiesta a Claude: solo numeri e nomi (mai note né il nome dell'atleta), senza giudizi.
const senzaVuoti = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length) && !(v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)));
export function resocontoPerAI(r, { testoLibero = true } = {}) {
  if (!r) return null;
  return senzaVuoti({
    program: r.scheda?.nome, goal: r.scheda?.obiettivo || undefined,
    period: { from: r.periodo.from, to: r.periodo.to, weeks: r.periodo.settimane },
    sessions: senzaVuoti({ completed: r.sedute.svolte, partial: r.sedute.parziali, skipped: r.sedute.saltate, planned: r.sedute.previste || undefined, plannedDone: r.sedute.previste ? r.sedute.previsteSvolte : undefined, adherencePct: r.sedute.costanzaPct ?? undefined, outsideProgram: r.sedute.fuoriScheda || undefined, perWeek: r.sedute.allaSettimana || undefined }),
    volume: senzaVuoti({ workingSets: r.volume.serie, setsPerWeek: r.volume.serieASettimana, setsPerWeekByMuscle: Object.fromEntries(r.volume.muscoli.map((g) => [g.id, g.serieASettimana])) }),
    effort: senzaVuoti({ avgSetRpe: r.sforzo.rpeMedioSerie, setsWithRpe: r.sforzo.serieConRpe || undefined, avgSessionRpe: r.sforzo.rpeMedioSeduta, avgSessionMin: r.sforzo.durataMediaMin }),
    exercises: r.esercizi.slice(0, 20).map((e) => senzaVuoti({ exerciseId: e.exerciseId, sessions: e.sedute, skipped: e.saltato || undefined, metric: e.metrica, unit: e.unita, first: e.primo, last: e.ultimo, changePct: e.pct ?? undefined })),
    skippedExercises: r.eserciziSaltati.map((e) => ({ exerciseId: e.exerciseId, times: e.volte })),
    load: senzaVuoti({ gymRpeMin: r.carico.palestra || undefined, sportRpeMin: r.carico.sport || undefined, estimatedPart: r.carico.stimato || undefined, missingRecords: r.carico.senzaDati || undefined }),
    tests: r.test.map((t) => senzaVuoti({ test: t.test, side: t.lato, state: t.stato, from: t.da, to: t.a, changePct: t.pct ?? undefined, unit: t.unita })),
    recovery: senzaVuoti({
      selfRated1to5: r.recupero.sensazioni ? senzaVuoti({ days: r.recupero.sensazioni.giorni, sleepQuality: r.recupero.sensazioni.sonno, fatigue: r.recupero.sensazioni.stanchezza, soreness: r.recupero.sensazioni.indolenzimento, recovery: r.recupero.sensazioni.recupero }) : undefined,
      watch: r.recupero.orologio.length ? r.recupero.orologio.map((o) => senzaVuoti({ metric: { riposo: 'resting_heart_rate_bpm', hrv: 'overnight_hrv_ms', sonno: 'sleep_hours', stress: 'avg_stress', bb: 'body_battery_charge' }[o.id], days: o.giorni, average: o.media, versusEarlierAverage: o.confronto.stato === 'confronto' ? { earlierAverage: round1(o.confronto.mediaBase), result: { 'in-linea': 'in_line', 'piu-alta': 'higher', 'piu-bassa': 'lower' }[o.confronto.esito] } : undefined })) : undefined,
    }),
    appliedChanges: r.variazioni.slice(0, 20).map((v) => senzaVuoti({ version: v.versione, date: v.data, from: v.da, to: v.a, reason: testoLibero ? v.motivo : undefined })),
    notes: r.note,
  });
}
