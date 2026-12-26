// Calcoli ripetibili e senza effetti collaterali: nessun accesso alla pagina né ai dati.
// Contano solo le serie davvero svolte (done) e non annullate (deletedAt), delle sedute
// completate o parziali: una seduta saltata o in corso non è mai lavoro svolto.
import { weekStart } from './dates.js';
import { p } from './parametri.js';
import { STATI_CONTATI, isCounted, countedSets, isBodyweightSet, isWrittenLoad, serieSospette, pesiPerSerie } from './normalizza.js';

// quali serie e sedute contano lo decide un modulo solo (core/normalizza.js); da qui si riesportano per chi calcola
export { STATI_CONTATI, isCounted, countedSets, isBodyweightSet, isWrittenLoad };
// Il tetto vale SOLO per la stima del massimale (oltre le 10 ripetizioni è troppo incerta): le ripetizioni
// registrate non hanno limiti.
export const MAX_REP_E1RM = p('stima.maxRep');
// Una serie è utile per la stima solo se non è lontanissima dal cedimento (oltre 3 ripetizioni in riserva la stima
// diventa una congettura) e se «ripetizioni + riserva» resta dentro il campo in cui la formula è ragionevole.
export const MAX_RIR_STIMA = p('stima.maxRiserva');
export const MAX_REP_EFFETTIVE = p('stima.maxRepEffettive');

const round1 = (n) => Math.round(n * 10) / 10;

// Stima del massimale (formula di Epley). È una STIMA, mai un massimale misurato.
export function e1rm(load, reps) {
  if (!(load > 0) || !Number.isInteger(reps) || reps < 1 || reps > MAX_REP_E1RM) return null;
  return reps === 1 ? load : round1(load * (1 + reps / 30));
}

// Riserva (ripetizioni ancora possibili) di una serie: dichiarata (RIR) oppure ricavata dall'RPE (10 − RPE).
// Senza sforzo registrato la serie è trattata come vicina al cedimento (RIR 0): la stima può risultare per difetto, mai per eccesso.
export function rpeSerie(s) {
  if (Number.isFinite(s.rir) && s.rir >= 0 && s.rir <= 10) return round1(10 - s.rir);
  if (Number.isFinite(s.rpe) && s.rpe > 0 && s.rpe <= 10) return s.rpe;
  return null;
}

export function riserva(s) {
  const rpe = rpeSerie(s);
  return { rir: rpe == null ? 0 : round1(10 - rpe), noto: rpe != null };
}

// Stima del massimale da UNA serie, tenendo conto della riserva: Epley su «ripetizioni + riserva». Solo carichi scritti,
// fino a 10 ripetizioni, mai da serie lontane dal cedimento. L'affidabilità dice quanto la serie dice sul massimale:
// alta = sforzo noto e poche ripetizioni effettive; media = sforzo noto con più ripetizioni, o ignoto ma serie corta;
// bassa = sforzo ignoto e serie lunga. È una STIMA, mai un massimale misurato.
export function e1rmSerie(s) {
  if (!s || !isWrittenLoad(s) || !Number.isInteger(s.reps) || s.reps < 1 || s.reps > MAX_REP_E1RM) return null;
  const { rir, noto } = riserva(s);
  if (rir > MAX_RIR_STIMA) return null;
  const eff = s.reps + rir;
  if (eff > MAX_REP_EFFETTIVE) return null;
  const value = eff <= 1 ? s.load : round1(s.load * (1 + eff / 30));
  const affidabilita = !noto ? (s.reps <= 5 ? 'media' : 'bassa') : eff <= 6 ? 'alta' : 'media';
  return { value, repsEff: eff, rir, sforzoNoto: noto, affidabilita };
}

// `pesi`: quanti pesi uguali solleva la serie (2 con un manubrio per mano, core/normalizza.js).
export function setVolume(s, pesi = 1) {
  return s.load > 0 && s.reps > 0 ? s.load * s.reps * pesi : 0;
}

// Serie di lavoro svolte. Il riscaldamento (`warmup`) è lavoro vero ma non è lo stimolo: non entra mai in volume,
// record, massimali stimati, carichi riproposti né conteggi di serie fatte.
// Righe (serie) attese di una prescrizione. Nei lavori unilaterali una riga è UNA serie su UN lato: se la prescrizione è
// «per lato» (`perLato`, le nuove) le righe sono il doppio; le prescrizioni precedenti contano le righe e restano così.
export const righePreviste = (plan, laterality) => (plan?.sets > 0 ? plan.sets * (plan.perLato && laterality === 'unilaterale' ? 2 : 1) : 0);

// Serie «per lato» di un lavoro svolto: nei lavori unilaterali ogni lato è allenato per conto suo, quindi due righe
// (Dx e Sx) sono UNA serie per ciascun lato, non due serie; nei bilaterali una riga è una serie.
export const serieEquivalenti = (righe, laterality) => (laterality === 'unilaterale' ? righe / 2 : righe);

export function warmupSets(entry) {
  if (!entry || entry.skipped) return [];
  return (entry.sets || []).filter((s) => s.done && !s.deletedAt && s.warmup);
}

const byDate = (a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || ''));

export function workoutSummary(workout) {
  let sets = 0;
  let volume = 0;
  let exercises = 0;
  for (const e of workout.entries || []) {
    const cs = countedSets(e);
    if (cs.length) exercises += 1;
    sets += cs.length;
    volume += cs.reduce((t, s) => t + setVolume(s, pesiPerSerie(e)), 0);
  }
  const planned = (workout.entries || []).reduce((t, e) => t + (e.skipped && e.skipReason === 'sostituito' ? 0 : righePreviste(e.plan, e.laterality)), 0);
  return { sets, volume, exercises, planned };
}

// Un punto per ogni seduta in cui l'esercizio è stato svolto.
// `stima: false` (lavori balistici, vedi stimabile.js): il punto non porta alcun massimale stimato.
export function exerciseHistory(workouts, exerciseId, { stima = true } = {}) {
  const out = [];
  const sospette = serieSospette(workouts, exerciseId);
  for (const w of [...workouts].filter(isCounted).sort(byDate)) {
    for (const e of w.entries || []) {
      if (e.exerciseId !== exerciseId) continue;
      const pesi = pesiPerSerie(e);
      const sets = countedSets(e).filter((s) => !sospette.has(s.id));
      if (!sets.length) continue;
      let top = null;
      let bestE1 = null;
      let bestAff = null;
      for (const s of sets) {
        if (!isWrittenLoad(s)) continue; // il peso corporeo automatico non è un carico scritto
        if (!top || s.load > top.load || (s.load === top.load && s.reps > top.reps)) top = s;
        const est = stima ? e1rmSerie(s) : null;
        if (est && (!bestE1 || est.value > bestE1)) { bestE1 = est.value; bestAff = est.affidabilita; }
      }
      const rpes = sets.map(rpeSerie).filter((v) => v != null);
      // ripetizioni nella serie migliore, e (a corpo libero: carico 0 o assente) la serie migliore senza carico
      const maxSetReps = Math.max(0, ...sets.map((s) => s.reps || 0)) || null;
      const bwMaxReps = Math.max(0, ...sets.filter(isBodyweightSet).map((s) => s.reps || 0)) || null;
      out.push({
        date: w.date,
        workoutId: w.id,
        sets,
        topLoad: top ? top.load : null,
        topReps: top ? top.reps : null,
        totalReps: sets.reduce((t, s) => t + (s.reps || 0), 0),
        maxSetReps,
        bwMaxReps,
        maxDuration: Math.max(0, ...sets.map((s) => s.durationSec || 0)) || null,
        volume: sets.reduce((t, s) => t + setVolume(s, pesi), 0), // carico totale × ripetizioni (peso corporeo automatico incluso)
        volumeScritto: sets.reduce((t, s) => t + (isWrittenLoad(s) ? setVolume(s, pesi) : 0), 0), // solo carichi scritti
        usesBodyweight: !!e.usesBodyweight || sets.some((s) => s.autoBodyweight), // il carico scritto è un totale
        autoBodyweightSets: sets.filter((s) => s.autoBodyweight).length,
        e1rm: bestE1,
        e1rmAff: bestAff,
        rpeAvg: rpes.length ? round1(rpes.reduce((a, b) => a + b, 0) / rpes.length) : null,
      });
    }
  }
  return out;
}

export function lastPerformance(workouts, exerciseId, excludeWorkoutId = null) {
  const hist = exerciseHistory(
    workouts.filter((w) => w.id !== excludeWorkoutId),
    exerciseId,
  );
  return hist.length ? hist[hist.length - 1] : null;
}

// Ultimo peso su una serie di lavoro confermata.
export function lastWorkingLoad(workouts, exerciseId, excludeWorkoutId = null, side = null) {
  const recenti = [...workouts].filter((w) => w.id !== excludeWorkoutId && isCounted(w)).sort((a, b) => byDate(b, a));
  const sospette = serieSospette(workouts, exerciseId);
  for (const w of recenti) {
    const pesi = (w.entries || []).filter((e) => e.exerciseId === exerciseId)
      .flatMap(countedSets).filter((s) => isWrittenLoad(s) && !s.leggera && !sospette.has(s.id) && (!side || s.side === side));
    if (pesi.length) { const u = pesi[pesi.length - 1]; return u.corretta?.da || u.load; } // corretta solo per quel giorno: si riparte dal carico di prima
  }
  return null;
}

// Record misurati (carico realmente sollevato) separati dalla stima del massimale.
const isolatoPct = p('record.isolatoPct');
export function personalRecords(workouts, exerciseId, { stima = true } = {}) {
  const hist = exerciseHistory(workouts, exerciseId, { stima });
  const rec = { maxLoad: null, byReps: {}, bestE1rm: null, maxReps: null, maxDuration: null };
  for (const p of hist) {
    for (const s of p.sets) {
      if (isWrittenLoad(s) && s.reps > 0) {
        if (!rec.maxLoad || s.load > rec.maxLoad.load) rec.maxLoad = { load: s.load, reps: s.reps, date: p.date, totale: p.usesBodyweight };
        const cur = rec.byReps[s.reps];
        if (!cur || s.load > cur.load) rec.byReps[s.reps] = { load: s.load, date: p.date };
        const est = stima ? e1rmSerie(s)?.value : null;
        if (est && (!rec.bestE1rm || est > rec.bestE1rm.value)) {
          rec.bestE1rm = { value: est, date: p.date, load: s.load, reps: s.reps, totale: p.usesBodyweight };
        }
      }
      if (isBodyweightSet(s) && s.reps > 0 && (!rec.maxReps || s.reps > rec.maxReps.reps)) rec.maxReps = { reps: s.reps, date: p.date };
      if (s.durationSec > 0 && (!rec.maxDuration || s.durationSec > rec.maxDuration.sec)) rec.maxDuration = { sec: s.durationSec, date: p.date };
    }
  }
  // una stima molto sopra tutte le altre sedute, mai avvicinata nelle successive, può essere una giornata particolare o uno sforzo
  // segnato male: lo si dice. Se è appena successa non si giudica: potrebbe essere un progresso
  if (rec.bestE1rm) {
    const conStima = hist.filter((x) => x.date !== rec.bestE1rm.date && x.e1rm > 0);
    const altre = conStima.map((x) => x.e1rm);
    rec.bestE1rm.isolata = conStima.filter((x) => x.date > rec.bestE1rm.date).length >= p('valori.minSedute') && rec.bestE1rm.value > Math.max(...altre) * (1 + isolatoPct / 100);
  }
  return rec;
}

// Riepilogo per settimana (lunedì). Le sedute saltate sono contate a parte, mai come svolte.
export function weeklySummary(workouts) {
  const map = new Map();
  for (const w of workouts) {
    if (!['completata', 'parziale', 'saltata'].includes(w.status)) continue;
    const key = weekStart(w.date);
    const row = map.get(key) || { week: key, completed: 0, partial: 0, skipped: 0, sets: 0, volume: 0 };
    if (w.status === 'completata') row.completed += 1;
    if (w.status === 'parziale') row.partial += 1;
    if (w.status === 'saltata') row.skipped += 1;
    if (isCounted(w)) {
      const s = workoutSummary(w);
      row.sets += s.sets;
      row.volume += s.volume;
    }
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => a.week.localeCompare(b.week));
}

// Con pochi dati non si disegna nessun andamento.
export function enoughForTrend(points, min = 3) {
  const dates = new Set(points.map((p) => p.date));
  return points.length >= min && dates.size >= min;
}

// Numero per un campo di testo: con la virgola e senza arrotondare (un carico di 71,25 resta 71,25).
export const numeroIt = (v) => (v === null || v === undefined || v === '' ? '' : String(v).replace('.', ','));
// (0.58.0) Una sola forma per tutti i numeri mostrati: virgola per i decimali e punto per le migliaia (86.690): i totali grandi
// (volume, carico) senza punto si leggono male.
export const kgFmt = (n) => { const [i, d] = (Number.isInteger(n) ? String(n) : String(round1(n))).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (d ? `,${d}` : ''); };
export const migliaia = kgFmt;
