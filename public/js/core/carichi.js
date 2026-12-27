// Massimali e carichi: dalla prova di forza (misurata), dalle sedute normali (stimata) e dall'ultimo carico usato.
// Tre cose distinte, sempre con data, origine e affidabilità; nessuna scrive nello storico (tutto si ricalcola).
// Non si inventa mai un massimale: senza dati sufficienti il carico resta un criterio (RPE/RIR) e lo si dice.
import { isCounted, countedSets, isWrittenLoad, e1rmSerie, e1rm as epley, lastWorkingLoad, rpeSerie } from './calc.js';
import { serieSospette } from './normalizza.js';
import { daysBetween, formatDate } from './dates.js';
import { p } from './parametri.js';

const round1 = (n) => Math.round(n * 10) / 10;
const fmt = (n) => String(round1(n)).replace('.', ',');
const LIVELLI = ['bassa', 'media', 'alta'];
const livello = (n) => LIVELLI[Math.max(0, Math.min(2, n - 1))];
const punti = (a) => LIVELLI.indexOf(a) + 1;
const byDate = (a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || ''));
const mediana = (v) => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ---------------------------------------------------------------- passo dei carichi
// Salto minimo realistico tra due carichi: dalle impostazioni dell'utente se indicato, altrimenti dall'attrezzo.
export function passoPer(exercise, settings = {}) {
  // il «passo dei kg» scelto dall'utente nelle impostazioni, se diverso dal predefinito, vale per tutti gli attrezzi
  const imp = Number(settings.weightStep);
  if (imp > 0 && imp !== p('carico.passoKg')) return imp;
  const eq = exercise?.equipment || [];
  // 2 kg (manubri e kettlebell) solo se l'esercizio non si può fare anche con bilanciere, trap bar, cavi o macchine
  const aDischi = eq.some((q) => ['bilanciere', 'trap-bar', 'cavo', 'macchina', 'landmine', 'sled'].includes(q));
  const solo = () => eq.some((q) => ['manubri', 'kettlebell'].includes(q)) && !aDischi;
  return solo() ? p('carico.passoManubriKg') : p('carico.passoKg');
}

export { unitaCarico, cambiaManubri, MANUBRI_DA_DIRE } from './normalizza.js';

export function arrotonda(kg, passo) {
  if (!(kg > 0) || !(passo > 0)) return null;
  const v = Math.round(kg / passo) * passo;
  return v > 0 ? Math.round(v * 100) / 100 : passo;
}

// ---------------------------------------------------------------- stima dalle sedute normali
// Per ogni seduta svolta, la migliore stima delle sue serie di lavoro (riscaldamento escluso, solo carichi scritti).
// `side`: per i lavori unilaterali si può chiedere un solo lato; se quel lato non ha dati si usano entrambi.
export function stimePerSeduta(workouts, exerciseId, { side = null } = {}) {
  const sospette = serieSospette(workouts, exerciseId);
  const raccolte = [...workouts].filter(isCounted).sort(byDate).map((w) => ({
    w,
    tutte: (w.entries || []).filter((e) => e.exerciseId === exerciseId).flatMap(countedSets).filter((s) => isWrittenLoad(s) && !sospette.has(s.id)),
  }));
  const conLato = side ? raccolte.filter((r) => r.tutte.some((s) => s.side === side)) : [];
  const usa = side && conLato.length ? conLato.map((r) => ({ ...r, tutte: r.tutte.filter((s) => s.side === side) })) : raccolte;
  const out = [];
  for (const { w, tutte } of usa) {
    let best = null;
    for (const s of tutte) {
      const est = e1rmSerie(s);
      if (est && (!best || est.value > best.est.value)) best = { est, s };
    }
    if (best) out.push({ date: w.date, workoutId: w.id, e1rm: best.est.value, affidabilita: best.est.affidabilita, load: best.s.load, reps: best.s.reps, rir: best.est.rir, repsEff: best.est.repsEff, sforzoNoto: best.est.sforzoNoto });
  }
  return out;
}

// Stima del momento, robusta a una seduta anomala: mediana delle migliori delle ultime sedute (con 2 sedute vale la più bassa,
// con 1 sola è solo indicativa). Un massimale vecchio non è mai «immutabile»: dopo 12 settimane è datato e perde affidabilità.
export function stimaCorrente(workouts, exerciseId, { today = null, side = null } = {}) {
  return stimaDa(stimePerSeduta(workouts, exerciseId, { side }), today);
}

function stimaDa(sedute, today) {
  if (!sedute.length) return null;
  const dataUltima = sedute.at(-1).date;
  const ultime = sedute.filter((s) => daysBetween(s.date, dataUltima) <= p('stima.giorniDatata')).slice(-p('stima.sedute'));
  const n = ultime.length;
  const valori = ultime.map((x) => x.e1rm);
  const value = n >= p('stima.sedute') ? mediana(valori) : n >= p('stima.minSedute') ? Math.min(...valori) : valori[0];
  const media = Math.round(mediana(ultime.map((x) => punti(x.affidabilita))));
  let liv = Math.min(media, n >= p('stima.sedute') ? 3 : n >= p('stima.minSedute') ? 2 : 1); // 3 = alta, 2 = media, 1 = bassa
  const date = ultime[ultime.length - 1].date;
  const datata = !!today && daysBetween(date, today) > p('stima.giorniDatata');
  if (datata) liv = Math.max(1, liv - 1);
  return { value: round1(value), ...margineStima(value, ultime), date, n, affidabilita: livello(liv), datata, sedute: ultime.map((x) => ({ date: x.date, e1rm: x.e1rm })) };
}

// Quanto può sbagliare la stima, in chili tondi: il numero da solo sembra più preciso di quanto sia. Cresce con le ripetizioni
// (più si è lontani da una ripetizione sola, più le persone differiscono), senza sforzo registrato e con una seduta sola.
function margineStima(value, sedute) {
  const eff = mediana(sedute.map((x) => x.repsEff));
  const senzaSforzo = sedute.filter((x) => !x.sforzoNoto).length > sedute.length / 2;
  const pct = p('stima.margineBasePct') + p('stima.marginePerRipPct') * Math.max(0, eff - 1) + (senzaSforzo ? p('stima.margineSforzoIgnotoPct') : 0) + (sedute.length > 1 ? 0 : p('stima.margineSingolaPct'));
  return { min: Math.round(value * (1 - pct / 100)), max: Math.round(value * (1 + pct / 100)) };
}

// Storia delle stime: com'era la stima dopo ogni seduta (si ricalcola dallo storico, che non cambia mai).
export function storiaStime(workouts, exerciseId, opts = {}) {
  const sedute = stimePerSeduta(workouts, exerciseId, opts);
  const out = [];
  for (let i = 0; i < sedute.length; i++) {
    const s = stimaDa(sedute.slice(0, i + 1), null);
    out.push({ date: sedute[i].date, value: s.value, n: s.n, affidabilita: s.affidabilita });
  }
  return out;
}

// ---------------------------------------------------------------- prova di forza (massimale misurato)
// L'ultima prova «forza» dell'esercizio. Il carico misurato resta quello; per calcolare i carichi di allenamento lo si
// converte in massimale equivalente solo fino a 10 ripetizioni (oltre, resta un dato misurato ma non si usa per i carichi).
export function provaForza(tests, exerciseId, { today = null } = {}) {
  const v = (tests || []).filter((t) => !t.deletedAt && t.typeId === 'forza' && t.exerciseId === exerciseId && t.value > 0 && t.reps >= 1)
    .sort((a, b) => (a.date + (a.createdAt || '')).localeCompare(b.date + (b.createdAt || '')));
  if (!v.length) return null;
  const t = v[v.length - 1];
  const equivalente = t.reps === 1 ? t.value : epley(t.value, t.reps);
  const datata = !!today && daysBetween(t.date, today) > p('prova.giorniValida');
  return { kg: t.value, reps: t.reps, e1rm: equivalente, date: t.date, datata, protocol: t.protocol || '', side: t.side || null, id: t.id };
}

// ---------------------------------------------------------------- riferimento di carico: prova, stima e ultimo usato
// Vale l'evidenza più recente e affidabile:
// - prova recente e nessuna stima più nuova (o stima con una sola seduta) → la PROVA;
// - stima con almeno 2 sedute, più nuova della prova o prova datata → la STIMA;
// - solo una prova datata → la prova, ma con bassa affidabilità;
// - solo una stima con 1 seduta → solo indicativa (non basta per proporre un carico).
// Prova e stima si mostrano sempre entrambe: se divergono, lo si dice.
// `stima: false` (lavori balistici): nessuna stima dalle sedute, restano la prova misurata e l'ultimo carico usato.
export function riferimentoCarico({ workouts, tests = [], exerciseId, today, side = null, stima: conStima = true }) {
  const precedenti = today ? workouts.filter((w) => w.date <= today) : workouts;
  const stima = conStima ? stimaCorrente(precedenti, exerciseId, { today, side }) : null;
  const prove = today ? tests.filter((t) => t.date <= today) : tests;
  const prova = provaForza(side ? prove.filter((t) => t.side === side) : prove, exerciseId, { today });
  const provaUsabile = prova && prova.e1rm != null;
  const ultimo = ultimoUsato(precedenti, exerciseId, side);
  const out = { exerciseId, fonte: null, e1rm: null, date: null, affidabilita: null, datato: false, n: 0, prova, stima, ultimo, scartoPct: null, note: [] };
  if (prova && !provaUsabile) out.note.push(`La prova del ${formatDate(prova.date)} è a ${prova.reps} ripetizioni: resta un dato misurato ma non basta per calcolare i carichi.`);
  if (provaUsabile && stima && stima.n >= p('stima.minSedute')) out.scartoPct = Math.round(((stima.value - prova.e1rm) / prova.e1rm) * 1000) / 10;
  // una stima conta come «solida» solo con almeno 2 sedute E un'affidabilità non bassa: due sedute senza RPE non scalzano una prova recente
  const stimaSolida = !!stima && !stima.datata && stima.n >= p('stima.minSedute') && stima.affidabilita !== 'bassa';
  if (provaUsabile && !prova.datata && !(stimaSolida && stima.date > prova.date)) {
    Object.assign(out, { fonte: 'prova', e1rm: prova.e1rm, date: prova.date, affidabilita: 'alta', datato: false });
  } else if (stimaSolida && (!provaUsabile || prova.datata || stima.date > prova.date)) {
    Object.assign(out, { fonte: 'stima', e1rm: stima.value, date: stima.date, affidabilita: stima.affidabilita, datato: stima.datata, n: stima.n });
  } else if (provaUsabile) {
    Object.assign(out, { fonte: 'prova', e1rm: prova.e1rm, date: prova.date, affidabilita: 'bassa', datato: true });
    out.note.push('La prova è datata: ripetila per avere un riferimento aggiornato.');
  } else if (stima) {
    Object.assign(out, { fonte: 'stima', e1rm: stima.value, date: stima.date, affidabilita: 'bassa', datato: stima.datata, n: stima.n });
    out.note.push(stima.datata ? 'La stima è datata: servono sedute recenti per proporre un carico.' : stima.n < p('stima.minSedute')
      ? 'Stima basata su una sola seduta: serve almeno una seconda seduta recente per proporre un carico.'
      : 'Stima poco affidabile: registra RPE o RIR nelle prossime sedute di lavoro.');
  }
  if (out.scartoPct != null && Math.abs(out.scartoPct) >= p('riferimento.divergenzaPct')) {
    out.note.push(`La stima dalle sedute (${fmt(stima.value)} kg) differisce di ${out.scartoPct > 0 ? '+' : ''}${fmt(out.scartoPct)}% dalla prova (${fmt(prova.e1rm)} kg equivalenti): conta la più recente.`);
  }
  return out;
}

// Ultimo carico di lavoro realmente usato, con ripetizioni e sforzo di quella seduta.
export function ultimoUsato(workouts, exerciseId, side = null) {
  const kg = lastWorkingLoad(workouts, exerciseId, null, side);
  if (kg == null) return null;
  for (const w of [...workouts].filter(isCounted).sort((a, b) => byDate(b, a))) {
    for (const e of w.entries || []) {
      if (e.exerciseId !== exerciseId) continue;
      const s = countedSets(e).filter((x) => isWrittenLoad(x) && !x.leggera && x.load === kg && (!side || x.side === side));
      if (!s.length) continue;
      const rpe = s.map(rpeSerie).filter((v) => v != null);
      return { load: kg, date: w.date, reps: s[s.length - 1].reps ?? null, sets: s.length, rpe: rpe.length ? round1(rpe.reduce((a, b) => a + b, 0) / rpe.length) : null };
    }
  }
  return { load: kg, date: null, reps: null, sets: 0, rpe: null };
}

// ---------------------------------------------------------------- carico suggerito
// Dal riferimento: carico con cui, all'RPE obiettivo, si fanno le ripetizioni minime della prescrizione
// (inverso di Epley su «ripetizioni + riserva»), arrotondato al salto reale dell'attrezzo.
// Con le ripetizioni minime il carico è quello di PARTENZA di una doppia progressione: si sale di ripetizioni dentro
// la fascia e solo poi di carico (lo decide `progressione.js`, con le sedute reali).
// Restituisce sempre {kg, ragione}: kg è null se non ci sono dati sufficienti, e la ragione dice perché.
export function caricoSuggerito(rif, plan, { passo = p('carico.passoKg') } = {}) {
  const niente = (ragione) => ({ kg: null, ragione });
  if (!plan) return niente('Nessuna prescrizione.');
  const reps = plan.repsMin ?? plan.repsMax;
  if (!(reps >= 1)) return niente('La prescrizione non indica le ripetizioni.');
  if (!(plan.rpe > 0)) return niente('La prescrizione non indica un RPE obiettivo: il carico si sceglie a sensazione.');
  if (!rif || rif.e1rm == null) return niente('Nessun massimale di riferimento: scegli il carico con il criterio di sforzo.');
  if (rif.datato || rif.affidabilita === 'bassa') return niente(rif.fonte === 'prova' ? 'Prova datata: ripetila prima di fidarti del calcolo.' : 'Stima ancora poco affidabile: servono più sedute con RPE o RIR registrati.');
  const rir = Math.max(0, Math.round((10 - plan.rpe) * 10) / 10);
  const eff = reps + rir;
  if (eff > p('stima.maxRepEffettive')) return niente('Troppe ripetizioni per un calcolo affidabile: scegli il carico con il criterio di sforzo.');
  const grezzo = eff <= 1 ? rif.e1rm : rif.e1rm / (1 + eff / 30);
  const kg = arrotonda(grezzo, passo);
  const origine = rif.fonte === 'prova' ? `prova di forza del ${formatDate(rif.date)}` : `stima dalle ultime ${rif.n} sedute (${formatDate(rif.date)})`;
  return {
    kg,
    ragione: `${reps} ripetizioni a RPE ${plan.rpe} (circa ${fmt(rir)} in riserva) da un massimale di ${fmt(rif.e1rm)} kg, ${origine}.`,
    grezzo: round1(grezzo),
    origine: rif.fonte,
  };
}

// Le tre cose distinte (prova, stima, ultimo usato) più quella che guida i calcoli, in una forma semplice da mostrare e da salvare
// nella seduta (così resta traccia dei dati su cui si è basata una proposta).
export function istantanea(rif) {
  return {
    ultimo: rif.ultimo ? { kg: rif.ultimo.load, reps: rif.ultimo.reps, rpe: rif.ultimo.rpe, data: rif.ultimo.date } : null,
    prova: rif.prova ? { kg: rif.prova.kg, reps: rif.prova.reps, data: rif.prova.date, datata: rif.prova.datata, e1rm: rif.prova.e1rm } : null,
    stima: rif.stima ? { e1rm: rif.stima.value, data: rif.stima.date, sedute: rif.stima.n, affidabilita: rif.stima.affidabilita, datata: rif.stima.datata, min: rif.stima.min, max: rif.stima.max } : null,
    riferimento: rif.e1rm != null ? { fonte: rif.fonte, e1rm: rif.e1rm, data: rif.date, affidabilita: rif.affidabilita, datato: rif.datato, note: rif.note } : null,
    note: rif.note || [],
  };
}
