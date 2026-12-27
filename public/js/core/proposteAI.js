// Proposte di schede da Claude (modalità MANUALE della v1): logica pura, senza rete né pagina.
//
// Flusso: riepilogo dati (buildSummary) → testo della richiesta (buildRequestText) → l'utente lo incolla
// in Claude → incolla la risposta → validazione rigorosa (validaRisposta) → controlli dell'app e confronto
// con la scheda attuale → approvazione dell'utente. Nulla entra nelle schede senza passare da qui e
// senza approvazione. Nessuna chiave API e nessuna chiamata di rete in questo modulo.
import { campiTenuta } from './isometrie.js';
import { PROFILE_FIELDS, giaFattoAltrove } from './profile.js';
import { planInRange, adherence } from './pianificazione.js';
import { isCounted, countedSets } from './calc.js';
import { describePlan, erroriMisura } from './programs.js';
import { eventDays, isActive } from './eventi.js';
import { weekStart, addDays, daysBetween } from './dates.js';
import { uid } from './ids.js';
import { BASE, BASE_IDS, testoBase } from './baseMetodologica.js';
import { RUOLI } from './catalogoNucleo.js';
import { volumeSvolto, volumePrevisto } from './volume.js';
import { controlliProgramma } from './qualitaProgramma.js';
import { durataSeduta } from './durata.js';
import { ritmoPersonale } from './ritmo.js';
import { riferimentoCarico } from './carichi.js';
import { faseDelGiorno } from './fase.js';
import { continuita, conAltroEsercizio } from './progressione.js';
import { normalizza } from './superset.js';
import { periodoScheda, resocontoPeriodo, resocontoPerAI } from './resoconto.js';
import { confrontoRecupero } from './garmin.js';
import { recoverySummary } from './recupero.js';
import { stimaSensata } from './stimabile.js';
import { erroreSerieDiverse } from './serieDiverse.js';

const RUOLI_VALIDI = Object.keys(RUOLI);

export const SCHEMA_RICHIESTA = 1;
export const SCHEMA_RISPOSTA = 1;

export const LIMITI = {
  sedute: 7,
  eserciziPerSeduta: 14,
  serie: [1, 10],
  ripetizioni: [1, 100],
  durataSec: [1, 600],
  rpe: [1, 10],
  recuperoSec: [0, 600],
  basis: 4,
  testoBreve: 300,
  testoLungo: 2000,
  domande: 8,
};

// Dati del profilo senza i quali non si può costruire una scheda personale: se mancano, la richiesta
// chiede a Claude di fare domande invece di inventare.
const CRITICI = ['esperienzaPalestra', 'giorniSettimana', 'minutiSeduta', 'attrezzatura', 'faseStagione', 'obiettivi'];
const ETICHETTA = Object.fromEntries(PROFILE_FIELDS.flatMap((g) => g.items.map((i) => [i.key, i.label])));

export const OPZIONI_PREDEFINITE = {
  profilo: true, // dati atleta (mai il nome)
  limitazioni: true, // limitazioni e infortuni che l'utente ha scritto (serve a escludere esercizi)
  testoLibero: false, // titoli di attività, motivi e testo dei protocolli
  note: false, // note libere: di norma non servono
  storico: true, // sedute recenti
  eventi: true, // tornei e attività
  test: true, // test atletici
  base: true, // base metodologica dalle ricerche dell'utente (testo fisso, nessun dato personale)
  generali: false, // anche gli esercizi generali (schiena, braccia, petto…): di default solo quelli per l'Ultimate
  resoconto: true, // com'è andata la scheda attuale nel periodo (sedute, volume, carichi, test, recupero)
  recupero: true, // sensazioni di recupero e dati dell'orologio (solo numeri, già confrontati con la media personale)
  periodoGiorni: 84,
  periodoScheda: false, // se vero il periodo analizzato parte da quando si segue la scheda attuale (al posto di periodoGiorni)
  richiestaUtente: '',
};

const vuoto = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
const tondo = (n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n);
const senzaVuoti = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => !vuoto(v)));

// ---------------------------------------------------------------- riepilogo dei dati
export function sedutaPerAI(s, exMap = new Map()) {
  return senzaVuoti({
    name: s.name,
    weekdays: s.weekdays,
    exercises: (s.exercises || []).map((pe) => senzaVuoti({
      exerciseId: pe.exerciseId, sets: pe.sets, repsMin: pe.repsMin, repsMax: pe.repsMax,
      durationMin: pe.durationMin, durationMax: pe.durationMax, rpe: pe.rpe, restSec: pe.restSec,
      intent: pe.intent, loadCriterion: pe.loadCriterion, progression: pe.progression,
      perSide: pe.perLato || undefined, role: pe.ruolo, pairedWithPrevious: pe.abbinato || undefined,
      lighterSets: pe.leggere ? { sets: pe.leggere.sets, repsMin: pe.leggere.repsMin, repsMax: pe.leggere.repsMax, percent: pe.leggere.pct } : undefined, lastSetOpen: pe.ultimaLibera || undefined, holdPosition: pe.tenuta?.posizione || undefined,
      // una prescrizione unilaterale scritta prima delle «serie per lato» conta le righe (Dx e Sx insieme): lo si dice, per non farla copiare come serie per lato
      setsMeaning: exMap.get(pe.exerciseId)?.laterality === 'unilaterale' && !pe.perLato ? 'total_rows_both_sides' : undefined,
    })),
  });
}

// Serie consecutive identiche → una voce con «n». Le serie con lato (Dx/Sx) restano separate: il lato è un dato.
export function raggruppaSerie(serie) {
  const out = [];
  for (const x of serie) {
    const ultimo = out[out.length - 1];
    if (ultimo && !x.side && JSON.stringify({ ...ultimo, n: undefined }) === JSON.stringify(x)) ultimo.n = (ultimo.n || 1) + 1;
    else out.push({ ...x });
  }
  return out;
}

// JSON leggibile ma corto: una riga per ogni campo e per ogni elemento degli elenchi (esercizi, sedute, eventi), senza rientri dentro le righe.
// Stesso contenuto di JSON.stringify(x, null, 2), circa un terzo in meno di caratteri: la richiesta resta intera e visibile.
export function jsonCompatto(x, livello = 0) {
  const pad = '  '.repeat(livello + 1);
  const chiudi = '  '.repeat(livello);
  if (Array.isArray(x)) {
    if (!x.length) return '[]';
    if (x.every((v) => v === null || typeof v !== 'object')) return JSON.stringify(x);
    return `[\n${x.map((v) => pad + JSON.stringify(v)).join(',\n')}\n${chiudi}]`;
  }
  if (x && typeof x === 'object') {
    const chiavi = Object.keys(x);
    if (!chiavi.length) return '{}';
    return `{\n${chiavi.map((k) => `${pad}${JSON.stringify(k)}: ${livello < 1 ? jsonCompatto(x[k], livello + 1) : JSON.stringify(x[k])}`).join(',\n')}\n${chiudi}}`;
  }
  return JSON.stringify(x);
}

export function buildSummary(input, optIn = {}) {
  const o = { ...OPZIONI_PREDEFINITE, ...optIn };
  const { today, profile = {}, programs = [], workouts = [], events = [], tests = [], testTypes = [], exercises = [], recovery = [], garmin = [], nonProporre = [], versioneApp = '' } = input;
  // periodo analizzato: gli ultimi N giorni oppure, a scelta, da quando si segue la scheda attuale (almeno 4 settimane, al massimo un anno)
  const schedaAtt = programs.find((p) => p.isCurrent && !p.archived) || null;
  const perScheda = o.periodoScheda && schedaAtt ? periodoScheda(schedaAtt, workouts, today) : null;
  const giorniPeriodo = perScheda ? Math.min(365, Math.max(28, daysBetween(perScheda.from, today) + 1)) : o.periodoGiorni;
  const daGiorno = addDays(today, 1 - giorniPeriodo);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const tipiTest = new Map(testTypes.map((t) => [t.id, t]));
  const ritmo = ritmoPersonale(workouts, exMap).fattore; // le durate stimate seguono i tempi della persona

  // ---- atleta (mai il nome)
  const esclusi = new Set(['nome', ...(o.limitazioni ? [] : ['limitazioni', 'zoneDelicate']), ...(o.note ? [] : ['note'])]);
  let athlete = null;
  if (o.profilo) {
    athlete = {};
    for (const k of Object.keys(ETICHETTA)) if (!esclusi.has(k) && !vuoto(profile[k])) athlete[k] = profile[k];
  }

  // ---- scheda attuale e versioni
  const cur = programs.find((p) => p.isCurrent && !p.archived) || null;
  let currentProgram = null;
  if (cur) {
    const v = cur.versions.find((x) => x.id === cur.activeVersionId) || cur.versions[cur.versions.length - 1];
    currentProgram = {
      name: cur.name, goal: cur.goal || undefined, version: v?.number,
      versions: cur.versions.map((x) => ({ number: x.number, createdAt: x.createdAt?.slice(0, 10), origin: x.origin, sessions: x.sessions.length })),
      // durata stimata dall'app (tempi medi dichiarati in durata.js) e controlli di qualità non ignorati: solo il testo, mai i motivi scritti dall'utente
      sessions: (v?.sessions || []).map((x) => ({ ...sedutaPerAI(x, exMap), estimatedMin: x.exercises?.length ? durataSeduta(x, exMap, { ritmo }).minuti : undefined })),
      qualityChecks: v ? controlliProgramma({ version: v, exMap, profile: athlete || {}, ignorati: cur.controlliIgnorati || [], misure: { ritmo } }).filter((c) => !c.ignorato).slice(0, 12).map((c) => ({ level: c.livello, text: c.testo })) : undefined,
    };
    currentProgram = senzaVuoti(currentProgram);
  }

  // ---- costanza e sedute recenti
  const live = workouts.filter((w) => w.status !== 'annullata');
  let adh = null;
  let recentWorkouts = [];
  let seduteNelPeriodo = 0;
  if (o.storico) {
    const plan = planInRange(programs, live, daGiorno, today, today);
    const a = adherence(plan.items, daGiorno, today, today);
    adh = a.planned ? { days: giorniPeriodo, planned: a.planned, completed: a.completed, partial: a.partial, skipped: a.skipped, noOutcome: a.missing } : null;
    const nelPeriodo = live.filter((w) => w.date >= daGiorno && w.date <= today && ['completata', 'parziale', 'saltata'].includes(w.status));
    seduteNelPeriodo = nelPeriodo.length;
    recentWorkouts = nelPeriodo
      .sort((a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || '')))
      .slice(-30)
      .map((w) => senzaVuoti({
        date: w.date, outcome: w.status, session: w.name, sessionRpe: w.sessionRpe, durationMin: w.durationMin,
        skipReason: o.testoLibero && w.status === 'saltata' ? w.skipReason : undefined,
        exercises: isCounted(w) ? (w.entries || []).map((e) => ({ e, sets: countedSets(e) })).filter((x) => x.sets.length).map(({ e, sets }) => ({
          exerciseId: e.exerciseId,
          // serie consecutive uguali in una sola voce con «n» (3 serie da 80 kg × 5 diventano una riga): stessi dati, molto meno testo
          sets: raggruppaSerie(sets.map((s) => senzaVuoti({ kg: s.load > 0 ? tondo(s.load) : undefined, bodyweight: s.autoBodyweight ? true : undefined, reps: s.reps, sec: s.durationSec, rpe: s.rpe, rir: s.rir, side: s.side, light: s.leggera ? true : undefined }))),
        })) : undefined,
      }));
  }

  // ---- calendario sportivo
  let evs = [];
  if (o.eventi) {
    evs = events.filter((e) => isActive(e) && eventDays(e).some((d) => d >= addDays(today, -56) && d <= addDays(today, 150)))
      .map((e) => senzaVuoti({
        type: e.type, title: o.testoLibero ? e.title : undefined, date: e.date, endDate: e.endDate !== e.date ? e.endDate : undefined, status: e.status,
        gamesPlanned: e.gamesPlanned, priority: e.priority,
        actual: e.actual ? senzaVuoti({ durationMin: e.actual.durationMin, rpe: e.actual.rpe, games: e.actual.games }) : undefined,
        // corsa misurata dall'orologio: solo la distanza (numero, mai punteggi di Garmin)
        distanceKm: e.type === 'corsa' && e.orologio?.distanzaM ? Math.round(e.orologio.distanzaM / 100) / 10 : undefined,
        // tornei registrati giornata per giornata: solo i numeri (mai le note)
        days: e.dailyActual ? Object.entries(e.dailyActual).sort(([a], [b]) => a.localeCompare(b)).map(([date, r]) => senzaVuoti({ date, games: r.games, durationMin: r.durationMin, rpe: r.rpe })) : undefined,
      }));
  }

  // ---- test atletici (con protocollo e lato)
  let testi = [];
  if (o.test) {
    testi = tests.filter((t) => !t.deletedAt).sort((a, b) => a.date.localeCompare(b.date)).slice(-30).map((t) => {
      const tipo = tipiTest.get(t.typeId);
      return senzaVuoti({ test: tipo?.label || t.typeId, value: t.value, unit: tipo?.unit, date: t.date, side: t.side, exerciseId: t.exerciseId, reps: t.reps, instrument: t.instrument, protocol: o.testoLibero ? t.protocol : undefined });
    });
  }

  // ---- riferimenti di carico: dato MISURATO (prova), STIMATO (dalle sedute) e ultimo carico usato, con data e affidabilità
  let loadReferences = [];
  if (o.storico || o.test) {
    const ids = new Set();
    const vAtt = cur ? cur.versions.find((x) => x.id === cur.activeVersionId) || cur.versions[cur.versions.length - 1] : null;
    for (const se of vAtt?.sessions || []) for (const pe of se.exercises || []) ids.add(pe.exerciseId);
    for (const w of live.filter((x) => isCounted(x) && x.date >= daGiorno)) for (const e of w.entries || []) if (!e.skipped) ids.add(e.exerciseId);
    loadReferences = [...ids].filter((id) => exMap.get(id)?.measure === 'kg_reps').slice(0, 25).map((id) => {
      const r = riferimentoCarico({ workouts: o.storico ? live : [], tests: o.test ? tests : [], exerciseId: id, today, stima: stimaSensata(exMap.get(id)) });
      return senzaVuoti({
        exerciseId: id,
        tested: r.prova ? senzaVuoti({ kg: r.prova.kg, reps: r.prova.reps, date: r.prova.date, protocol: o.testoLibero ? r.prova.protocol : undefined, stale: r.prova.datata || undefined }) : undefined,
        estimated: r.stima ? senzaVuoti({ e1rmKg: r.stima.value, date: r.stima.date, sessions: r.stima.n, reliability: r.stima.affidabilita, stale: r.stima.datata || undefined }) : undefined,
        lastUsed: r.ultimo ? senzaVuoti({ kg: tondo(r.ultimo.load), reps: r.ultimo.reps, rpe: r.ultimo.rpe, date: r.ultimo.date }) : undefined,
      });
    }).filter((x) => Object.keys(x).length > 1);
  }

  // ---- volume settimanale (serie per muscolo; unilaterali per lato; riscaldamento escluso) e fase del calendario
  const compat = (v) => senzaVuoti({ setsByMuscle: v.muscoli, plyoContacts: v.contattiPlio || undefined });
  let weeklyVolume = [];
  let plannedWeeklyVolume = null;
  if (o.storico) {
    for (let week = weekStart(daGiorno); week <= today; week = addDays(week, 7)) {
      const from = week < daGiorno ? daGiorno : week;
      const fine = addDays(week, 6);
      const to = fine > today ? today : fine;
      const volume = volumeSvolto(live, exMap, from, to);
      if (volume.serie > 0) weeklyVolume.push({ week, from, to, ...compat(volume) });
    }
    const vAtt2 = cur ? cur.versions.find((x) => x.id === cur.activeVersionId) || cur.versions[cur.versions.length - 1] : null;
    if (vAtt2) plannedWeeklyVolume = compat(volumePrevisto(vAtt2, exMap));
  }
  let phase = null;
  if (o.eventi) {
    const f = faseDelGiorno({ today, events, workouts: o.storico ? live.filter((w) => w.date <= today) : [] });
    phase = senzaVuoti({
      phase: f.fase,
      daysToEvent: f.fase === 'dopo-torneo' ? undefined : f.giorni ?? undefined,
      daysSinceEvent: f.fase === 'dopo-torneo' ? f.giorni : undefined,
      canIncreaseLoads: o.storico || !f.consentiAumenti ? f.consentiAumenti : undefined,
    });
  }

  // ---- com'è andata la scheda attuale nel periodo, e recupero recente (numeri dell'orologio già confrontati con la media personale)
  let previousProgramReport = null;
  // il resoconto si ricava dalle sedute: senza «Sedute recenti» non c'è; senza «Test» o «Tornei» non li contiene
  if (o.resoconto && o.storico && cur) {
    const per = periodoScheda(cur, workouts, today);
    if (per) {
      const rr = resocontoPeriodo({ program: cur, programs, workouts: live, events: o.eventi ? events : [], exercises, tests: o.test ? tests : [], testTypes, recovery: o.recupero ? recovery : [], garmin: o.recupero ? garmin : [], from: per.from > daGiorno ? per.from : daGiorno, to: today, today });
      previousProgramReport = rr.vuoto ? null : resocontoPerAI(rr, { testoLibero: o.testoLibero });
    }
  }
  let recentRecovery = null;
  if (o.recupero) {
    const sens = recoverySummary(recovery, addDays(today, -13), today);
    const orologio = confrontoRecupero(garmin, today).filter((c) => c.stato !== 'pochi-dati').map((c) => senzaVuoti({
      metric: { riposo: 'resting_heart_rate_bpm', hrv: 'overnight_hrv_ms', sonno: 'sleep_hours', stress: 'avg_stress', bb: 'body_battery_charge' }[c.id],
      lastDaysAverage: tondo(c.mediaRecente), earlierAverage: c.stato === 'confronto' ? tondo(c.mediaBase) : undefined,
      result: c.stato === 'confronto' ? { 'in-linea': 'in_line', 'piu-alta': 'higher', 'piu-bassa': 'lower' }[c.esito] : undefined,
    }));
    const auto = sens.giorni ? senzaVuoti({ days: sens.giorni, sleepQuality: tondo(sens.sonno.media), fatigue: tondo(sens.stanchezza.media), soreness: tondo(sens.indolenzimento.media), recovery: tondo(sens.recupero.media) }) : null;
    recentRecovery = auto || orologio.length ? senzaVuoti({ selfRated1to5Last14Days: auto || undefined, watchLast7DaysVersusEarlier28: orologio.length ? orologio : undefined }) : null;
  }

  // ---- dati mancanti
  const missingData = [];
  const criticalMissing = [];
  for (const k of o.profilo ? CRITICI : []) {
    // l'obiettivo scritto a parole manca davvero solo se manca anche quello scelto (`obiettivoPrimario`, dalla 0.20.0)
    if (k === 'obiettivi' && !vuoto(profile.obiettivoPrimario)) continue;
    if (vuoto(profile[k])) {
      criticalMissing.push(ETICHETTA[k]);
      missingData.push(`Profilo: ${ETICHETTA[k]}`);
    }
  }
  if (o.storico && !live.some((w) => isCounted(w) && w.date <= today)) missingData.push('Nessuna seduta registrata: i carichi di partenza non sono noti');
  if (o.eventi && !evs.length) missingData.push('Nessun torneo o evento inserito nel calendario');
  if (o.test && !testi.length) missingData.push('Nessun test atletico registrato');
  if (!o.profilo) criticalMissing.push('Dati atleta (non inclusi per scelta dell\'utente)');

  // Di default alla richiesta vanno solo gli esercizi del nucleo per l'Ultimate (gli esercizi personali dell'utente sì): quelli
  // generali si includono solo se lo chiede (`generali`), così le schede restano specifiche per l'Ultimate.
  const inScheda = new Set((cur?.versions.find((v) => v.id === cur.activeVersionId)?.sessions || []).flatMap((x) => x.exercises.map((pe) => pe.exerciseId)));
  // gli esercizi che l'utente ha scelto di evitare (profilo) non si offrono a Claude
  // (né quelli che ha rifiutato più volte: core/memoria.js), salvo quelli che ha già nella scheda
  const evitati = new Set(o.profilo ? [...(profile.eserciziEvitati || []), ...nonProporre.filter((id) => !inScheda.has(id))] : []);
  // e quelli che l'atleta fa già altrove (sprint in campo, mobilità e riscaldamento per conto suo): non servono nella scheda
  const altrove = o.profilo && Array.isArray(profile.fattoAltrove) ? profile.fattoAltrove : [];
  // le tenute d'integrazione (0.57) non si offrono come novità: vanno alla richiesta solo se sono già nella scheda attuale
  const allowedExercises = exercises.filter((e) => !e.archived && (!e.soloSuProposta || inScheda.has(e.id)) && !evitati.has(e.id) && !giaFattoAltrove(e, altrove) && (o.generali || e.ambito !== 'generale')).map((e) => senzaVuoti({
    id: e.id, name: e.name, category: e.categoria, group: e.gruppo, pattern: e.pattern, measure: e.measure, laterality: e.laterality, level: e.level, equipment: e.equipment,
    role: e.ruolo, start: e.proposta ? `${describePlan(e.proposta, e.measure)}${e.laterality === 'unilaterale' ? ' (serie per lato)' : ''}` : undefined,
  }));

  return senzaVuoti({
    schemaVersion: SCHEMA_RICHIESTA,
    type: 'training_plan_request',
    generatedOn: today,
    app: `Palestra Ultimate ${versioneApp}`.trim(),
    userRequest: String(o.richiestaUtente || '').trim().slice(0, 500),
    athlete,
    currentProgram,
    adherence: adh,
    previousProgramReport,
    recentRecovery,
    recentWorkouts,
    workoutPeriod: o.storico ? { from: daGiorno, to: today, total: seduteNelPeriodo, included: recentWorkouts.length } : undefined,
    events: evs,
    tests: testi,
    loadReferences,
    weeklyVolume,
    plannedWeeklyVolume,
    phase,
    criticalMissing,
    missingData,
    allowedExercises,
  });
}

// Che cosa contiene la richiesta, in parole semplici (mostrato prima della copia).
export function riassuntoContenuto(summary, testo, { base = false } = {}) {
  const righe = [];
  const n = (x) => (Array.isArray(x) ? x.length : 0);
  if (summary.athlete) righe.push(`Dati atleta: ${Object.keys(summary.athlete).length} campi (mai il nome)`);
  else righe.push('Dati atleta: non inclusi');
  righe.push(summary.currentProgram ? `Scheda attuale: «${summary.currentProgram.name}», ${n(summary.currentProgram.sessions)} sedute` : 'Scheda attuale: nessuna');
  const periodo = summary.workoutPeriod;
  if (periodo) righe.push('Sedute recenti · ' + periodo.included + ' di ' + periodo.total + ' dal ' + periodo.from + ' al ' + periodo.to);
  if (summary.athlete?.limitazioni || summary.athlete?.zoneDelicate) righe.push('Include limitazioni o zone delicate dal profilo');
  if (summary.loadReferences?.length) righe.push('I riferimenti di carico possono risalire a prima del periodo scelto');
  if (summary.previousProgramReport) righe.push(`Com'è andata la scheda attuale: dal ${summary.previousProgramReport.period.from} al ${summary.previousProgramReport.period.to} (sedute fatte e previste, volume, sforzo, come sono cambiati i carichi, test)`);
  if (summary.recentRecovery) righe.push(`Recupero: ${summary.recentRecovery.selfRated1to5Last14Days ? `sensazioni di ${summary.recentRecovery.selfRated1to5Last14Days.days} giorni` : 'nessuna sensazione scritta'}${summary.recentRecovery.watchLast7DaysVersusEarlier28 ? `, ${summary.recentRecovery.watchLast7DaysVersusEarlier28.length} dati dell'orologio (medie, confrontate con la tua)` : ''}`);
  righe.push(`Tornei e attività: ${n(summary.events)}`);
  righe.push(`Risultati dei test: ${n(summary.tests)}`);
  righe.push(`Riferimenti di carico: ${n(summary.loadReferences)} esercizi (massimali provati e stimati, con data e affidabilità)`);
  if (summary.weeklyVolume?.length || summary.plannedWeeklyVolume) righe.push(`Volume settimanale: ${n(summary.weeklyVolume)} settimane svolte${summary.plannedWeeklyVolume ? ' e quello previsto dalla scheda' : ''} (serie per muscolo, nessun nome)`);
  if (summary.phase) righe.push('Fase rispetto al calendario: sì (avvicinamento, gara, rientro)');
  righe.push(`Esercizi consentiti: ${n(summary.allowedExercises)} (solo nome e caratteristiche)`);
  righe.push(base ? `Base metodologica: ${BASE.length} punti dalle tue ricerche (testo fisso, nessun dato personale)` : 'Base metodologica: non inclusa');
  return { righe, caratteri: testo.length, tokenApprossimati: Math.ceil(testo.length / 3.5) };
}

// ---------------------------------------------------------------- testo della richiesta
const ESEMPIO_RISPOSTA = {
  type: 'plan',
  schemaVersion: SCHEMA_RISPOSTA,
  name: 'ESEMPIO DI FORMATO: nome della scheda',
  goal: 'Obiettivo in una frase',
  rationale: 'Perché questa impostazione, in 2-4 frasi, collegata ai dati ricevuti.',
  sessions: [{
    name: 'Seduta A',
    weekdays: [1, 4],
    exercises: [{
      exerciseId: 'ID_DALLA_LISTA_allowedExercises',
      sets: 3, repsMin: 5, repsMax: 6, rpe: 7, restSec: 150,
      intent: 'esecuzione controllata, risalita esplosiva',
      loadCriterion: 'carico con cui restano 2-3 ripetizioni in riserva',
      progression: 'quando tutte le serie arrivano a 6 ripetizioni con RPE 7, aumenta il carico di poco',
      rationale: 'Perché questo esercizio, con quale funzione.',
      alternatives: ['ALTRO_ID_DALLA_LISTA'],
      role: 'principale',
      basis: ['MB6'],
      pairedWithPrevious: false,
    }],
  }],
  assumptions: ['Ipotesi fatte, per esempio sulla disponibilità o sull\'attrezzatura'],
  uncertainties: [{ topic: 'volume nelle settimane di gara', level: 'alta', note: 'Dipende da come recuperi.' }],
  missingData: ['Dati che avrebbero migliorato la proposta'],
  warnings: ['Avvertenze utili per l\'utente'],
  changes: [{ what: 'Cosa cambia rispetto alla scheda attuale', why: 'Perché' }],
};

export function buildRequestText(summary, { base = true } = {}) {
  const ci = summary.criticalMissing || [];
  const json = jsonCompatto(summary);
  // l'esempio cita la base metodologica solo se è inclusa nella richiesta
  const esempio = base ? ESEMPIO_RISPOSTA : { ...ESEMPIO_RISPOSTA, sessions: ESEMPIO_RISPOSTA.sessions.map((x) => ({ ...x, exercises: x.exercises.map(({ basis, ...resto }) => resto) })) };
  return `Sei un preparatore atletico esperto di Ultimate Frisbee e di preparazione fisica per sport di squadra. Devi proporre una SCHEDA DI PALESTRA per un giocatore, usando solo i dati che trovi in fondo a questo messaggio (formato JSON, schemaVersion ${SCHEMA_RICHIESTA}). Non sei un medico né un fisioterapista.

REGOLE DI METODO
1. Non fare una scheda generica da bodybuilding. Considera come capacità complementari: forza, potenza, pliometria multidirezionale, lavoro unilaterale, decelerazione e frenata, core (anti-rotazione, anti-estensione, anti-flessione laterale), robustezza e prevenzione (ischiocrurali, adduttori, caviglie, ginocchia, spalle).
2. Non confondere le evidenze dirette sull'Ultimate con quelle derivate da calcio, pallamano o pallacanestro, e non attribuire alle fonti ciò che non dicono. Nessun esercizio è universalmente superiore a un altro (per esempio hip thrust contro squat). I derivati olimpici non sono indispensabili.
3. Lavoro rotazionale e lanci con palla medica possono essere complementari, ma NON promettere che migliorino il lancio del disco. La palestra non sostituisce allenamenti tecnici, frenate e cambi di direzione sul campo.
4. Evita il cedimento sistematico e un volume pliometrico eccessivo quando l'obiettivo è la qualità esplosiva. Cambia poche variabili per volta e spiega le progressioni.
5. Tieni conto di calendario, tornei, partite e allenamenti di Ultimate (campo "events"): carico prima delle gare, recupero dopo, ripresa graduale. Non dare regole rigide valide per tutti: proponi opzioni e spiega il motivo. Il carico effettivo conta solo se registrato (RPE × minuti).
6. Basa l'analisi sul lavoro REALMENTE svolto ("recentWorkouts", "adherence"), non su quello previsto (nelle serie, "n" indica quante serie consecutive sono identiche). Una seduta saltata non è una seduta fatta e non va recuperata in blocco. Non presumere il motivo di una seduta saltata. Per le serie a corpo libero ("bodyweight": true) il carico è il peso corporeo.
7. Se l'utente segnala dolore, infortuni o limitazioni, NON fare diagnosi e NON proporre riabilitazione: scegli alternative prudenti, avvisa e suggerisci di rivolgersi a un professionista sanitario.
8. Ogni scelta importante deve avere un razionale breve e un livello di incertezza onesto (bassa, media o alta).
9. Usa SOLO esercizi presenti in "allowedExercises", citandoli con il loro "id" esatto. Non inventare esercizi, ID o dati.
10. NON inventare i dati mancanti.
11. CONTINUITÀ. Gli esercizi con "role" principale, potenza o prevenzione restano gli stessi da una versione all'altra della scheda: cambiali solo per un motivo concreto (cambio di fase, nuova capacità da sviluppare, stallo documentato nei dati, tolleranza o tecnica, attrezzatura, esigenze dell'atleta) e, se li cambi, scrivilo in "changes" citando il nome dell'esercizio. Anche gli esercizi complementari della scheda attuale restano, salvo un motivo concreto (seduta oltre i minuti disponibili, zona delicata, attrezzatura, esercizio da evitare, priorità o obiettivo che lo richiede): non toglierli per fare spazio a novità né per accorciare la seduta, e se ne togli o ne sostituisci uno scrivilo in "changes". Non variare per il gusto della varietà.
12. CARICHI. Distingui sempre il dato MISURATO ("tested"), quello STIMATO ("estimated", con data e affidabilità) e l'ultimo carico usato ("lastUsed") in "loadReferences". Indica un carico in kg solo se questi dati bastano; altrimenti descrivi il criterio con RPE o ripetizioni in riserva in "loadCriterion". Non inventare massimali. Non aumentare i carichi a ogni seduta: scrivi in "progression" la condizione per salire (per esempio tutte le serie al massimo della fascia con RPE entro l'obiettivo, per almeno due sedute).
13. SERIE E VOLUME. Per gli esercizi unilaterali ("laterality": "unilaterale") "sets" sono serie PER LATO (3 serie = 3 per gamba); il riscaldamento non è incluso. Nella scheda attuale ("currentProgram") un esercizio unilaterale con "setsMeaning": "total_rows_both_sides" ha serie TOTALI (Dx e Sx insieme, quindi la metà per lato): quando lo riproponi, scrivi le serie per lato. Tieni conto del volume svolto e previsto ("weeklyVolume", "plannedWeeklyVolume": serie per muscolo, dove una serie vale 1 per i muscoli allenati direttamente e 0,5 per quelli che aiutano, e contatti pliometrici) e non aggiungerne se i dati mostrano sforzo alto o carico sportivo elevato. Per i lavori principali 2–3 serie per esercizio e per seduta possono bastare in alcuni contesti; non assumere che sia la dose ottimale per tutti; non esiste un volume settimanale ottimale dimostrato per atleti di Ultimate (dichiaralo in "uncertainties"). "start" negli esercizi consentiti è solo una proposta di partenza dell'app: adattala ai dati. Alcune prescrizioni hanno serie differenziate: "lighterSets" (le ultime serie, comprese in "sets", più leggere, al "percent"% del carico di quella pesante) e "lastSetOpen" (ultima serie con tutte le ripetizioni che riescono con buona tecnica). Se sono nella scheda attuale mantienile, salvo un motivo da scrivere in "changes"; non aggiungerle se l'utente non le chiede. Nelle serie svolte "light": true indica una serie leggera: non usarla per stimare il carico di lavoro.
14. CALENDARIO. Usa "phase" ed "events": con una gara vicina o un torneo in corso mantieni la qualità sui lavori principali e di potenza, riduci il complementare, non introdurre novità e non aumentare i carichi; evita forza pesante e salti intensi nelle 48 ore prima di una gara (la pratica più comune tra i tecnici, non una regola dimostrata per l'Ultimate); dopo un torneo prevedi un rientro graduale. Non fissare durate o percentuali valide per tutti.
15. SUPERSET. Servono solo a risparmiare tempo: a parità di volume danno adattamenti simili ma la seduta si sente più faticosa (MB55). Usali SOLO se la seduta senza superset supera i minuti disponibili, oppure se sono già nella scheda attuale: mai per accorciare una seduta che sta già nel tempo. Se servono, abbina ("pairedWithPrevious": true sul SECONDO esercizio della coppia, sempre l'esercizio subito dopo il primo) solo lavori leggeri o complementari su gruppi muscolari e movimenti diversi, per esempio spinta e tirata complementari (panca con manubri e rematore con petto appoggiato) o un lavoro principale con mobilità o prevenzione leggera. Mai in superset: salti, lanci e potenza (qualità massima, recupero completo), esercizi di condizionamento, due lavori impegnativi (principali o con recupero di 2 minuti o più, salvo spinta e tirata complementari), due esercizi dello stesso gruppo o movimento, due lavori che impegnano molto la presa, core pesante dopo squat o stacco. Solo coppie, mai tre esercizi di fila. Le regole di compatibilità sono scelte prudenti dell'app (la ricerca conferma solo che lo stesso muscolo di seguito toglie volume): l'app toglie le coppie non compatibili e le segnala.
16. ADATTAMENTO. Basa una progressione su più sedute confrontabili alla prescrizione attuale (serie previste, fascia, tecnica e sforzo). Una singola seduta difficile invita a verificare il contesto. Con fastidio, sospendi l'aumento e proponi una verifica della tolleranza. Se un esercizio è stato saltato spesso, chiedi il motivo. Se "phase.canIncreaseLoads" è false, mantieni o adatta al ribasso. Per proporre un aumento servono comunque riscontri positivi nello storico.${base ? `
17. Appoggia le scelte alla BASE METODOLOGICA riportata qui sotto, prima dei dati (ricerche fornite dall'utente), rispettandone i livelli di evidenza; per ogni esercizio, se ti appoggi a un punto, citalo in "basis" con il suo ID (per esempio "MB6").` : ''}
18. COM'È ANDATA E RECUPERO. "previousProgramReport" descrive com'è andata la scheda attuale nel periodo (sedute fatte e previste, volume, sforzo, come sono cambiati i carichi, test, recupero): usalo per capire cosa mantenere (esercizi principali che funzionano) e cosa cambiare, senza attribuire cause certe a ciò che è cambiato. "recentRecovery" e il recupero dentro il resoconto sono sensazioni dell'utente (1-5) e numeri dell'orologio (frequenza a riposo, HRV, sonno, stress, Body Battery) confrontati con la sua media: sono SOLO contesto, mai una diagnosi né un giudizio sulla salute; un valore più alto o più basso della sua media non è di per sé un problema e da solo non giustifica di cambiare la scheda. Se questi dati mancano o sono pochi, dillo tra le incertezze.
19. DISTRIBUZIONE. Usa i giorni e i minuti disponibili come vincoli. Confronta le sedute impegnative con gli allenamenti sul campo e le gare in calendario. Chiedi i giorni effettivi se ti servono per risolvere un conflitto. Stima il tempo includendo riscaldamento, lavoro, recuperi e cambi di attrezzo. I minuti disponibili sono un LIMITE, non un obiettivo da ridurre: se la scheda attuale sta già nei minuti, non accorciare le sedute e non togliere esercizi per risparmiare tempo (guarda "estimatedMin" e le durate registrate in "recentWorkouts"). Accorcia solo se la seduta supera i minuti: in quel caso conserva i lavori prioritari e indica quali complementari puoi ridurre. Per ogni esercizio verifica l'attrezzatura dichiarata e il livello tecnico.
20. TEST ATLETICI. Confronta solo prove con stesso test, protocollo, lato, esercizio e unità quando applicabili. Se mancano protocollo o errore di misura, descrivi soltanto ciò che è stato registrato. Usa cambiamenti ripetuti e rilevanti per scegliere una priorità, insieme a obiettivo, calendario e storico. Una misura isolata o una prova svolta con un altro protocollo richiede cautela in "uncertainties".
21. PRIORITÀ E VINCOLI DELL'ATLETA. In "athlete": "priorita" (al massimo 3, tra forza, potenza, velocita, frenata, resistenza, prevenzione, massa, mobilita) dice che cosa l'atleta vuole sviluppare di più: dagli più spazio senza togliere le altre capacità complementari; "giorniCampo" e "giorniPartita" sono i giorni della settimana (1=lunedì) con allenamento di Ultimate o partita: evita forza pesante e salti intensi lo stesso giorno e nelle 48 ore prima di una partita, se puoi; "mesiStagione" sono i mesi (1=gennaio) in cui gioca campionato e tornei: se "faseStagione" manca o non coincide, tienine conto insieme agli eventi in calendario e dillo nelle ipotesi; "eserciziEvitati" sono già esclusi da "allowedExercises": non riproporli. "muscoliCrescere" (al massimo 3) sono i muscoli che vuole far crescere: più serie lì, anche in stagione se tempo e partite lo permettono, togliendole dove basta mantenere e dicendo in "changes" chi cede; "muscoliMantenere" sono quelli a cui bastano poche serie. "eserciziObiettivo" (al massimo 2) sono gli esercizi in cui vuole migliorare di più: tienili, mettili presto nella seduta e, se i giorni lo permettono, in due sedute. "obiettivoPrimario" e "obiettiviSecondari" (al massimo 2) dicono che cosa conta di più: il primario guida la scheda, i secondari ricevono meno spazio; "sport" dice se pratica l'Ultimate, un altro sport con corsa e salti o nessuno (senza sport di campo non servono salti e decelerazioni specifiche); "giorniDisponibili" sono i giorni (1=lunedì) in cui può andare in palestra; "familiaritaRpe" dice se sa usare RPE e RIR (se "No", indica ripetizioni e carico prudente senza basarti sull'RPE); "zoneDelicate" (spalla, gomito, schiena, anca, ginocchio, caviglia) sono zone in cui ha dichiarato fastidio: è contesto, non una diagnosi; preferisci varianti che le carichino meno e dillo nelle avvertenze. In "currentProgram" ogni seduta ha "estimatedMin" (stima dell'app con tempi medi) e "qualityChecks" sono i controlli dell'app ancora aperti: tienine conto, ma sono segnalazioni, non verità. La tua proposta passerà dagli stessi controlli.
22. CAMBIA IL MENO POSSIBILE. La scheda attuale ("currentProgram") è il punto di partenza: mantieni la sua struttura (sedute, giorni, esercizi, serie e ripetizioni) e modificala solo dove i dati lo giustificano (stallo, tolleranza, nuova priorità o obiettivo, calendario, tempo oltre il limite). Non aggiungere esercizi, capacità o tipi di lavoro nuovi che l'utente non ha chiesto con le priorità o gli obiettivi, e non riempire la scheda di novità: ogni aggiunta e ogni rimozione deve avere un motivo scritto nei dati o in "changes".
23. LAVORI FATTI ALTROVE. In "athlete", "fattoAltrove" elenca ciò che l'atleta fa già fuori dalla scheda: "sprint" (sprint e sprint ripetuti li fa in campo) e "mobilita" (mobilità e riscaldamento li fa per conto suo). Non inserirli, non sostituirli con esercizi equivalenti e non contarli nel tempo della seduta: gli esercizi che li rappresentano non sono in "allowedExercises" (possono comparire ancora in "currentProgram": toglili senza segnalarli come perdita). Le priorità servite da questi lavori (velocità e resistenza con "sprint", mobilità con "mobilita") si considerano coperte fuori dalla palestra: dillo nelle ipotesi e non aggiungere altro per compensare.${ci.length ? `

DATI NECESSARI CHE MANCANO (campo "criticalMissing"): ${ci.join('; ')}.
Poiché mancano, NON proporre ancora la scheda: rispondi SOLO con il JSON di tipo "questions" qui sotto, con al massimo ${LIMITI.domande} domande brevi e mirate. L'utente risponderà nella stessa conversazione e poi potrai proporre la scheda.` : `

Se, leggendo i dati, ti manca un'informazione indispensabile (per esempio le settimane di gara o l'attrezzatura), NON inventarla: rispondi SOLO con il JSON di tipo "questions". Se hai abbastanza dati, anche con qualche lacuna, proponi la scheda e dichiara le lacune in "missingData" e le ipotesi in "assumptions".`}

COME RISPONDERE
Rispondi con UN SOLO oggetto JSON valido, senza testo prima o dopo (un blocco di codice è tollerato). Hai due possibilità.

A) Proposta di scheda ("type": "plan"). Limiti: da 1 a ${LIMITI.sedute} sedute; da 1 a ${LIMITI.eserciziPerSeduta} esercizi per seduta; "sets" da ${LIMITI.serie[0]} a ${LIMITI.serie[1]}; "repsMin"/"repsMax" da ${LIMITI.ripetizioni[0]} a ${LIMITI.ripetizioni[1]} (per esercizi a ripetizioni) oppure "durationMin"/"durationMax" da ${LIMITI.durataSec[0]} a ${LIMITI.durataSec[1]} secondi (per esercizi a tempo); "rpe" da ${LIMITI.rpe[0]} a ${LIMITI.rpe[1]}; "restSec" da ${LIMITI.recuperoSec[0]} a ${LIMITI.recuperoSec[1]}; "weekdays" 1=lunedì … 7=domenica (facoltativo; rispetta i giorni disponibili). Campi obbligatori: name, rationale, sessions (con name e exercises), per ogni esercizio exerciseId, sets, ripetizioni o durata e "rationale"; inoltre assumptions, uncertainties (almeno una, con topic e level), missingData e warnings (anche vuoti: []). Facoltativi: goal, intent, loadCriterion, progression, note, alternatives, changes, pairedWithPrevious (true o false, vedi regola 15), lighterSets ({sets, repsMin, repsMax, percent}, solo esercizi con carico) e lastSetOpen (true o false), vedi regola 13, role (principale, potenza, complementare, prevenzione o mobilita)${base ? `, basis (elenco di al massimo ${LIMITI.basis} ID della base metodologica, per esempio ["MB6"]: scegli i più importanti)` : ''}. Lunghezza dei testi: ogni testo breve (rationale dell'esercizio, intent, loadCriterion, progression, note, voci di assumptions, missingData, warnings, uncertainties e changes) al massimo ${LIMITI.testoBreve} caratteri; il "rationale" generale al massimo ${LIMITI.testoLungo}.

Esempio SOLO del formato (non è una raccomandazione e i valori vanno sostituiti):
${JSON.stringify(esempio, null, 2)}

B) Domande di chiarimento ("type": "questions"):
{ "type": "questions", "schemaVersion": ${SCHEMA_RISPOSTA}, "questions": ["Domanda 1", "Domanda 2"] }

${base ? `${testoBase()}\n` : ''}DATI (JSON)
${json}
`;
}

// ---------------------------------------------------------------- lettura della risposta
// Estrae l'oggetto JSON da una risposta incollata: JSON puro, blocco di codice, o testo con un oggetto dentro.
export function estraiJson(testo) {
  let t = String(testo || '').replace(/^﻿/, '').trim();
  if (!t) return { error: 'Non hai incollato nulla.' };
  const prova = (s) => { try { return { obj: JSON.parse(s) }; } catch { return null; } };
  let r = prova(t);
  if (r) return r;
  const fence = t.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (fence) { r = prova(fence[1].trim()); if (r) return r; }
  // primo oggetto bilanciato, consapevole delle stringhe
  const start = t.indexOf('{');
  if (start >= 0) {
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < t.length; i++) {
      const c = t[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) { r = prova(t.slice(start, i + 1)); if (r) return r; break; } }
    }
  }
  return { error: 'Non trovo un JSON valido nel testo. Controlla di aver copiato la risposta per intero, dall\'apertura «{» alla chiusura «}».' };
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const nonVuoto = (v) => typeof v === 'string' && v.trim().length > 0;
const intIn = (v, [a, b]) => Number.isInteger(v) && v >= a && v <= b;
const optInt = (v, lim) => v == null || intIn(v, lim);
const LIVELLI = ['bassa', 'media', 'alta'];

function testo(v, max, campo, errors, { obbligatorio = false, min = 1 } = {}) {
  if (v == null || v === '') { if (obbligatorio) errors.push(`${campo}: manca.`); return ''; }
  if (typeof v !== 'string') { errors.push(`${campo}: deve essere un testo.`); return ''; }
  const t = v.trim();
  if (obbligatorio && t.length < min) errors.push(`${campo}: troppo breve.`);
  if (t.length > max) errors.push(`${campo}: troppo lungo (massimo ${max} caratteri).`);
  return t;
}

function elencoTesti(v, campo, errors, max = LIMITI.testoBreve, maxN = 12) {
  if (!Array.isArray(v)) { errors.push(`${campo}: deve essere un elenco (anche vuoto: []).`); return []; }
  if (v.length > maxN) errors.push(`${campo}: troppe voci (massimo ${maxN}).`);
  return v.slice(0, maxN).map((x, i) => testo(x, max, `${campo}[${i + 1}]`, errors, { obbligatorio: true }));
}

// La posizione di una tenuta (core/isometrie.js) non si chiede a Claude: se l'esercizio resta, resta anche la sua.
const tenutaAttuale = (ctx, id) => campiTenuta((ctx.attuale?.sessions || []).flatMap((s) => s.exercises || []).find((e) => e.exerciseId === id));

// ctx: { knownIds:Set, profile?, esercizi?: Map(id → esercizio) }
export function validaRisposta(testoIncollato, ctx = {}) {
  const lett = estraiJson(testoIncollato);
  if (lett.error) return { ok: false, tipo: null, errors: [lett.error] };
  const r = lett.obj;
  const errors = [];
  if (!isObj(r)) return { ok: false, tipo: null, errors: ['Il testo non contiene un oggetto JSON.'] };
  if (r.schemaVersion != null && r.schemaVersion !== SCHEMA_RISPOSTA) errors.push(`schemaVersion ${r.schemaVersion} non supportato (atteso ${SCHEMA_RISPOSTA}).`);

  // ---- domande di chiarimento
  if (r.type === 'questions') {
    if (!Array.isArray(r.questions) || !r.questions.length) return { ok: false, tipo: 'questions', errors: ['«questions» deve contenere almeno una domanda.'] };
    const domande = elencoTesti(r.questions, 'questions', errors, LIMITI.testoBreve, LIMITI.domande);
    return errors.length ? { ok: false, tipo: 'questions', errors: errors.slice(0, 8) } : { ok: true, tipo: 'questions', domande, errors: [] };
  }
  if (r.type !== 'plan') return { ok: false, tipo: null, errors: [`«type» deve essere "plan" o "questions" (trovato: ${JSON.stringify(r.type ?? null)}).`] };

  // ---- proposta di scheda
  const known = ctx.knownIds || new Set();
  const name = testo(r.name, 80, 'name', errors, { obbligatorio: true });
  const goal = testo(r.goal, LIMITI.testoBreve, 'goal', errors);
  const rationale = testo(r.rationale, LIMITI.testoLungo, 'rationale', errors, { obbligatorio: true, min: 20 });
  const assumptions = elencoTesti(r.assumptions, 'assumptions', errors);
  const missingData = elencoTesti(r.missingData, 'missingData', errors);
  const warnings = elencoTesti(r.warnings, 'warnings', errors);
  const uncertainties = [];
  if (!Array.isArray(r.uncertainties) || !r.uncertainties.length) errors.push('uncertainties: serve almeno una voce con topic e level.');
  else r.uncertainties.slice(0, 12).forEach((u, i) => {
    const w = `uncertainties[${i + 1}]`;
    if (!isObj(u)) { errors.push(`${w}: deve essere un oggetto {topic, level, note}.`); return; }
    const topic = testo(u.topic, LIMITI.testoBreve, `${w}.topic`, errors, { obbligatorio: true });
    if (!LIVELLI.includes(u.level)) errors.push(`${w}.level: deve essere bassa, media o alta.`);
    uncertainties.push({ topic, level: u.level, note: testo(u.note, LIMITI.testoBreve, `${w}.note`, errors) });
  });
  const changes = [];
  if (r.changes != null) {
    if (!Array.isArray(r.changes)) errors.push('changes: deve essere un elenco.');
    else r.changes.slice(0, 20).forEach((c, i) => {
      if (!isObj(c)) { errors.push(`changes[${i + 1}]: deve essere {what, why}.`); return; }
      changes.push({ what: testo(c.what, LIMITI.testoBreve, `changes[${i + 1}].what`, errors, { obbligatorio: true }), why: testo(c.why, LIMITI.testoBreve, `changes[${i + 1}].why`, errors, { obbligatorio: true }) });
    });
  }

  const sedute = [];
  const supersetScartati = [];
  if (!Array.isArray(r.sessions) || !r.sessions.length) errors.push('sessions: serve almeno una seduta.');
  else {
    if (r.sessions.length > LIMITI.sedute) errors.push(`sessions: troppe sedute (massimo ${LIMITI.sedute}).`);
    r.sessions.slice(0, LIMITI.sedute).forEach((s, i) => {
      const ws = `Seduta ${i + 1}`;
      if (!isObj(s)) { errors.push(`${ws}: deve essere un oggetto.`); return; }
      const sname = testo(s.name, 60, `${ws}: name`, errors, { obbligatorio: true });
      let weekdays = [];
      if (s.weekdays != null) {
        if (!Array.isArray(s.weekdays) || s.weekdays.some((d) => !intIn(d, [1, 7])) || new Set(s.weekdays).size !== s.weekdays.length) errors.push(`${ws}: «weekdays» deve contenere numeri diversi da 1 (lunedì) a 7 (domenica).`);
        else weekdays = [...s.weekdays].sort((a, b) => a - b);
      }
      const esercizi = [];
      if (!Array.isArray(s.exercises) || !s.exercises.length) errors.push(`${ws}: serve almeno un esercizio.`);
      else {
        if (s.exercises.length > LIMITI.eserciziPerSeduta) errors.push(`${ws}: troppi esercizi (massimo ${LIMITI.eserciziPerSeduta}).`);
        s.exercises.slice(0, LIMITI.eserciziPerSeduta).forEach((e, j) => {
          const w = `${ws}, esercizio ${j + 1}`;
          if (!isObj(e)) { errors.push(`${w}: deve essere un oggetto.`); return; }
          if (typeof e.exerciseId !== 'string' || !known.has(e.exerciseId)) { errors.push(`${w}: esercizio sconosciuto «${e.exerciseId}» (si possono usare solo gli ID di allowedExercises).`); return; }
          if (!intIn(e.sets, LIMITI.serie)) errors.push(`${w}: «sets» deve essere un intero da ${LIMITI.serie[0]} a ${LIMITI.serie[1]}.`);
          const hasReps = e.repsMin != null || e.repsMax != null;
          const hasDur = e.durationMin != null || e.durationMax != null;
          if (!hasReps && !hasDur) errors.push(`${w}: indica ripetizioni (repsMin/repsMax) o durata (durationMin/durationMax).`);
          if (!optInt(e.repsMin, LIMITI.ripetizioni) || !optInt(e.repsMax, LIMITI.ripetizioni)) errors.push(`${w}: ripetizioni da ${LIMITI.ripetizioni[0]} a ${LIMITI.ripetizioni[1]}.`);
          if (e.repsMin != null && e.repsMax != null && e.repsMin > e.repsMax) errors.push(`${w}: repsMin supera repsMax.`);
          if (!optInt(e.durationMin, LIMITI.durataSec) || !optInt(e.durationMax, LIMITI.durataSec)) errors.push(`${w}: durata da ${LIMITI.durataSec[0]} a ${LIMITI.durataSec[1]} secondi.`);
          if (e.durationMin != null && e.durationMax != null && e.durationMin > e.durationMax) errors.push(`${w}: durationMin supera durationMax.`);
          if (e.rpe != null && !(typeof e.rpe === 'number' && e.rpe >= LIMITI.rpe[0] && e.rpe <= LIMITI.rpe[1])) errors.push(`${w}: rpe da ${LIMITI.rpe[0]} a ${LIMITI.rpe[1]}.`);
          if (!optInt(e.restSec, LIMITI.recuperoSec)) errors.push(`${w}: restSec da ${LIMITI.recuperoSec[0]} a ${LIMITI.recuperoSec[1]}.`);
          const erat = testo(e.rationale, LIMITI.testoBreve, `${w}: rationale`, errors, { obbligatorio: true, min: 5 });
          const alternatives = [];
          if (e.alternatives != null) {
            if (!Array.isArray(e.alternatives)) errors.push(`${w}: «alternatives» deve essere un elenco di ID.`);
            else for (const a of e.alternatives.slice(0, 6)) { if (!known.has(a)) errors.push(`${w}: alternativa sconosciuta «${a}».`); else alternatives.push(a); }
          }
          const basis = [];
          if (e.basis != null) {
            if (!Array.isArray(e.basis) || e.basis.length > LIMITI.basis) errors.push(`${w}: «basis» deve essere un elenco di al massimo ${LIMITI.basis} ID della base metodologica.`);
            else for (const b of e.basis) { if (!BASE_IDS.has(b)) errors.push(`${w}: punto della base sconosciuto «${b}» (ID validi: MB1…MB${BASE.length}).`); else if (!basis.includes(b)) basis.push(b); }
          }
          const exInfo = ctx.esercizi?.get?.(e.exerciseId);
          const misura = erroriMisura(e, exInfo?.measure);
          if (misura) errors.push(`${w}: ${misura}`);
          let ruolo = null;
          if (e.role != null) { if (RUOLI_VALIDI.includes(e.role)) ruolo = e.role; else errors.push(`${w}: «role» deve essere uno tra ${RUOLI_VALIDI.join(', ')}.`); }
          if (e.pairedWithPrevious != null && typeof e.pairedWithPrevious !== 'boolean') errors.push(`${w}: «pairedWithPrevious» deve essere true o false.`);
          // serie differenziate: stessi controlli della scheda scritta a mano
          if (e.lighterSets != null && !isObj(e.lighterSets)) errors.push(`${w}: «lighterSets» deve essere un oggetto con sets, repsMin, repsMax e percent.`);
          if (e.lastSetOpen != null && typeof e.lastSetOpen !== 'boolean') errors.push(`${w}: «lastSetOpen» deve essere true o false.`);
          const l = isObj(e.lighterSets) ? e.lighterSets : null;
          const diverse = { ...(l ? { leggere: { sets: l.sets, repsMin: l.repsMin ?? null, repsMax: l.repsMax ?? l.repsMin ?? null, pct: l.percent } } : {}), ...(e.lastSetOpen === true ? { ultimaLibera: true } : {}) };
          const erroreDiverse = erroreSerieDiverse({ sets: e.sets, ...diverse }, exInfo?.measure);
          if (erroreDiverse) errors.push(`${w}: ${erroreDiverse}`);
          esercizi.push({
            id: uid('pe'), exerciseId: e.exerciseId, sets: e.sets, basis, ...diverse, ...tenutaAttuale(ctx, e.exerciseId),
            ...(e.pairedWithPrevious === true ? { abbinato: true } : {}), perLato: exInfo?.laterality === 'unilaterale', ...(ruolo ? { ruolo } : {}),
            repsMin: e.repsMin ?? null, repsMax: e.repsMax ?? e.repsMin ?? null, durationMin: e.durationMin ?? null, durationMax: e.durationMax ?? e.durationMin ?? null,
            rpe: e.rpe ?? null, restSec: e.restSec ?? null,
            intent: testo(e.intent, LIMITI.testoBreve, `${w}: intent`, errors), loadCriterion: testo(e.loadCriterion, LIMITI.testoBreve, `${w}: loadCriterion`, errors),
            progression: testo(e.progression, LIMITI.testoBreve, `${w}: progression`, errors), note: testo(e.note, LIMITI.testoBreve, `${w}: note`, errors),
            rationale: erat, alternatives,
          });
        });
      }
      // superset: si tengono solo le coppie sensate; il resto si fa comunque, un esercizio alla volta, e se ne avvisa (mai un blocco)
      let finali = esercizi;
      if (ctx.esercizi?.get) {
        const n = normalizza(esercizi, ctx.esercizi);
        finali = n.exercises;
        for (const x of n.rimossi) supersetScartati.push({ seduta: sname, esercizio: ctx.esercizi.get(x.exerciseId)?.name || x.exerciseId, motivo: x.motivo });
      } else finali = esercizi.map(({ abbinato, ...r }) => r);
      sedute.push({ id: uid('ses'), name: sname, order: i, weekdays, exercises: finali });
    });
  }
  if (errors.length) return { ok: false, tipo: 'plan', errors: errors.slice(0, 10), erroriTotali: errors.length };
  const proposta = { schemaVersion: SCHEMA_RISPOSTA, type: 'plan', name, goal, rationale, sessions: sedute, assumptions, uncertainties, missingData, warnings, changes, supersetScartati };
  return { ok: true, tipo: 'plan', proposta, controlli: controlliApp(proposta, ctx), errors: [] };
}

// ---------------------------------------------------------------- controlli dell'app (non dell'AI)
// Segnalazioni di coerenza con i dati dell'utente: non bloccano, servono a decidere.
export function controlliApp(proposta, ctx = {}) {
  const out = [];
  const { profile = {}, esercizi = new Map() } = ctx;
  // lo stesso controllo di qualità delle schede scritte a mano: le proposte di Claude non hanno sconti
  for (const c of controlliProgramma({ version: proposta, exMap: esercizi, profile, settimane: ctx.settimane || [], misure: { ritmo: ctx.ritmo || 1 } })) out.push({ livello: c.livello, area: c.area, testo: `${c.testo} ${c.perche}`, soluzione: c.soluzione, affidabilita: c.affidabilita });
  for (const x of proposta.supersetScartati || []) out.push({ livello: 'avviso', testo: `«${x.seduta}»: il superset proposto per ${x.esercizio} non è stato applicato (si farà un esercizio alla volta). ${x.motivo}` });
  // continuità: un esercizio principale, di potenza o di prevenzione tolto o sostituito deve essere spiegato nei cambiamenti
  if (ctx.attuale?.sessions?.length) {
    const spiega = (c) => (proposta.changes || []).some((ch) => norm(ch.what).includes(norm(c.nome)) || norm(ch.what).includes(norm(c.exerciseId)));
    const sceltiDaTe = new Set((ctx.sostituzioni || []).map((x) => x.da)); // cambi fatti dall'utente: la spiegazione è la sua scelta
    for (const c of continuita(ctx.attuale, proposta, esercizi)) {
      if (sceltiDaTe.has(c.exerciseId)) continue;
      const cosa = c.tipo === 'sostituito' ? `sostituito${c.con ? ` con «${c.con}»` : ''}` : 'tolto';
      out.push(spiega(c)
        ? { livello: 'suggerimento', testo: `«${c.nome}» (${RUOLI[c.ruolo].toLowerCase()}) è stato ${cosa}: la proposta ne spiega il motivo, valuta se ti convince.` }
        : { livello: 'avviso', testo: `«${c.nome}» (${RUOLI[c.ruolo].toLowerCase()}) è stato ${cosa} senza una spiegazione nei cambiamenti. Gli esercizi principali si cambiano solo per un motivo concreto (cambio di fase, stallo, tolleranza, attrezzatura): chiedi a Claude il perché.` });
    }
  }
  if (!out.length) out.push({ livello: 'ok', testo: 'Nessuna incongruenza evidente con i dati del tuo profilo.' });
  return out;
}

// ---------------------------------------------------------------- cambiare un esercizio prima di approvare
// L'utente sostituisce un esercizio della proposta (rec = record dell'archivio, ancora da approvare). Restano posizione, serie e, se il
// lavoro è dello stesso tipo, la dose scritta da Claude; tornare all'esercizio di partenza rimette la prescrizione originale. I controlli
// si rifanno sulla scheda cambiata. Restituisce i campi da salvare o { errore }; non scrive nulla e non tocca `rec`.
export function sostituisciInProposta(rec, peId, nuovo, ctx = {}) {
  const exMap = ctx.esercizi || new Map();
  const originale = rec.originale || rec.proposal.sessions;
  const prima = originale.flatMap((s) => s.exercises).find((pe) => pe.id === peId);
  const s = rec.proposal.sessions.find((x) => x.exercises.some((pe) => pe.id === peId));
  if (!s || !prima || !nuovo) return { errore: 'Esercizio non trovato nella proposta.' };
  if (s.exercises.some((pe) => pe.exerciseId === nuovo.id && pe.id !== peId)) return { errore: `«${nuovo.name}» c'è già in «${s.name}».` };
  const pe = nuovo.id === prima.exerciseId ? prima : conAltroEsercizio(prima, exMap.get(prima.exerciseId), nuovo);
  // il nuovo esercizio può non essere compatibile con il compagno di superset: la coppia si scioglie, mai un blocco
  const n = normalizza(s.exercises.map((x) => (x.id === peId ? { ...pe } : x)), exMap);
  const proposal = { ...rec.proposal, sessions: rec.proposal.sessions.map((x) => (x === s ? { ...s, exercises: n.exercises } : x)) };
  const altre = (rec.sostituzioni || []).filter((x) => x.peId !== peId);
  const sostituzioni = nuovo.id === prima.exerciseId ? altre : [...altre, { peId, da: prima.exerciseId, a: nuovo.id }];
  return { proposal, originale, sostituzioni, controlli: controlliApp(proposal, { ...ctx, sostituzioni }), sciolti: n.rimossi };
}

// ---------------------------------------------------------------- confronto con la scheda attuale
const norm = (s) => String(s || '').trim().toLowerCase();
const descr = (pe, exMap) => describePlan(pe, exMap.get(pe.exerciseId)?.measure) + (pe.intent ? ` · ${pe.intent}` : '');
const uguali = (a, b) => ['sets', 'repsMin', 'repsMax', 'durationMin', 'durationMax', 'rpe', 'restSec'].every((k) => (a[k] ?? null) === (b[k] ?? null)) && !!a.perLato === !!b.perLato && !!a.abbinato === !!b.abbinato
  && ['sets', 'repsMin', 'repsMax', 'pct'].every((k) => (a.leggere?.[k] ?? null) === (b.leggere?.[k] ?? null)) && !!a.ultimaLibera === !!b.ultimaLibera;

export function confrontaConAttuale(attuali, proposte, exMap = new Map()) {
  const nome = (id) => exMap.get(id)?.name || id;
  const out = [];
  const usate = new Set();
  const coppie = [];
  for (const p of proposte) {
    const i = attuali.findIndex((a, k) => !usate.has(k) && norm(a.name) === norm(p.name));
    if (i >= 0) { usate.add(i); coppie.push([attuali[i], p]); } else coppie.push([null, p]);
  }
  // sedute senza lo stesso nome: abbinate per posizione se avanzano
  const libere = attuali.map((a, k) => [a, k]).filter(([, k]) => !usate.has(k));
  for (const c of coppie) if (!c[0] && libere.length) { const [a, k] = libere.shift(); usate.add(k); c[0] = a; c.rinominata = true; }
  for (const [a, p] of coppie) {
    if (!a) { out.push({ stato: 'nuova', nome: p.name, giorni: { a: p.weekdays }, esercizi: p.exercises.map((e) => ({ stato: 'aggiunto', nome: nome(e.exerciseId), a: descr(e, exMap) })) }); continue; }
    const esercizi = [];
    const vecchi = new Map();
    for (const e of a.exercises) if (!vecchi.has(e.exerciseId)) vecchi.set(e.exerciseId, e);
    const visti = new Set();
    for (const e of p.exercises) {
      visti.add(e.exerciseId);
      const v = vecchi.get(e.exerciseId);
      if (!v) esercizi.push({ stato: 'aggiunto', nome: nome(e.exerciseId), a: descr(e, exMap) });
      else if (uguali(v, e)) esercizi.push({ stato: 'uguale', nome: nome(e.exerciseId), a: descr(e, exMap) });
      else esercizi.push({ stato: 'modificato', nome: nome(e.exerciseId), da: descr(v, exMap), a: descr(e, exMap) });
    }
    for (const [id, v] of vecchi) if (!visti.has(id)) esercizi.push({ stato: 'tolto', nome: nome(id), da: descr(v, exMap) });
    const gDa = [...(a.weekdays || [])].sort().join(',');
    const gA = [...(p.weekdays || [])].sort().join(',');
    const cambiata = esercizi.some((x) => x.stato !== 'uguale') || (gA && gDa !== gA) || norm(a.name) !== norm(p.name);
    out.push({ stato: cambiata ? 'modificata' : 'uguale', nome: p.name, da: a.name !== p.name ? a.name : undefined, giorni: { da: a.weekdays || [], a: p.weekdays || [] }, esercizi });
  }
  attuali.forEach((a, k) => { if (!usate.has(k)) out.push({ stato: 'rimossa', nome: a.name, esercizi: a.exercises.map((e) => ({ stato: 'tolto', nome: nome(e.exerciseId), da: descr(e, exMap) })) }); });
  const conta = (st) => out.reduce((t, s) => t + s.esercizi.filter((e) => e.stato === st).length, 0);
  return { sedute: out, riepilogo: { aggiunti: conta('aggiunto'), tolti: conta('tolto'), modificati: conta('modificato'), seduteNuove: out.filter((s) => s.stato === 'nuova').length, seduteRimosse: out.filter((s) => s.stato === 'rimossa').length } };
}

// Quando la proposta diventa una nuova versione, le sedute con lo stesso nome riprendono l'identità
// (e i giorni, se la proposta non li indica) di quelle della versione attuale: il calendario e la
// rotazione delle sedute non si azzerano.
export function sedutePerNuovaVersione(attuali, proposte) {
  return proposte.map((p) => {
    const a = attuali.find((x) => norm(x.name) === norm(p.name));
    if (!a) return p;
    return { ...p, id: a.id, weekdays: p.weekdays.length ? p.weekdays : a.weekdays || [] };
  });
}

