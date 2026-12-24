// Volume di lavoro: serie previste e serie svolte, per gruppo muscolare, per capacità e per movimento.
// Regole (dichiarate, nessuna formula nascosta):
// - conta solo il lavoro svolto: serie fatte, non annullate, di sedute completate o parziali; il riscaldamento è a parte;
// - una serie è UNA serie: niente pesi frazionari. Nei lavori unilaterali ogni lato è allenato per conto suo, quindi le
//   righe Dx e Sx insieme sono una serie «per lato» (si divide per due);
// - «dirette» = serie del gruppo principale dell'esercizio; «indirette» = serie che coinvolgono anche altri gruppi
//   (per esempio le tirate per i bicipiti). Si mostrano separate e non si sommano mai tra loro (nessun peso inventato);
// - la pliometria si conta anche in contatti (ripetizioni su tutte le righe, entrambi i lati);
// - i riferimenti numerici stanno in parametri.js con la provenienza; quando i dati non bastano, lo si dice.
import { countedSets, warmupSets, isCounted, serieEquivalenti, isWrittenLoad, setVolume } from './calc.js';
import { occurrences, planInRange, sedutaPrevista } from './pianificazione.js';
import { addDays, weekStart } from './dates.js';
import { ruoloDi } from './catalog.js';
import { p } from './parametri.js';
import { normalizza } from './superset.js';

// Gruppi indirettamente coinvolti dai movimenti di spinta e tirata (semplificazione dichiarata: un elenco, non pesi).
export const SECONDARI = {
  push: ['braccia', 'spalle'],
  pull: ['braccia'],
};
const SECONDARI_PER_GRUPPO = { spalle: { push: ['braccia'] } };

const vuoto = () => ({ serie: 0, serieForza: 0, gruppi: {}, capacita: {}, pattern: {}, contattiPlio: 0, tonnellaggio: 0, riscaldamento: 0, sedute: 0 });

function gruppoDi(ex) { return ex?.gruppo || 'altro'; }

function aggiungi(acc, ex, serie, { contatti = 0, tonnellaggio = 0 } = {}) {
  if (!(serie > 0) || ex?.soloSuProposta) return; // le tenute d'integrazione non sono serie allenanti
  const g = gruppoDi(ex);
  const riga = (acc.gruppi[g] ||= { dirette: 0, indirette: 0 });
  riga.dirette += serie;
  const sec = SECONDARI_PER_GRUPPO[g]?.[ex?.pattern] || SECONDARI[ex?.pattern] || [];
  for (const s of sec) if (s !== g) (acc.gruppi[s] ||= { dirette: 0, indirette: 0 }).indirette += serie;
  const c = ex?.categoria || 'altro';
  acc.capacita[c] = (acc.capacita[c] || 0) + serie;
  const pt = ex?.pattern || 'altro';
  acc.pattern[pt] = (acc.pattern[pt] || 0) + serie;
  acc.serie += serie;
  if (c === 'forza') acc.serieForza += serie;
  acc.contattiPlio += contatti;
  acc.tonnellaggio += tonnellaggio;
}

const arrotonda1 = (n) => Math.round(n * 10) / 10;
function chiudi(acc) {
  const a = { ...acc, serie: arrotonda1(acc.serie), serieForza: arrotonda1(acc.serieForza), tonnellaggio: Math.round(acc.tonnellaggio) };
  a.gruppi = Object.fromEntries(Object.entries(acc.gruppi).map(([k, v]) => [k, { dirette: arrotonda1(v.dirette), indirette: arrotonda1(v.indirette) }]));
  a.capacita = Object.fromEntries(Object.entries(acc.capacita).map(([k, v]) => [k, arrotonda1(v)]));
  a.pattern = Object.fromEntries(Object.entries(acc.pattern).map(([k, v]) => [k, arrotonda1(v)]));
  return a;
}

// ---------------------------------------------------------------- volume svolto
// Una settimana (da `from`, un lunedì) di sedute svolte. `exMap`: id → esercizio (catalogo + personalizzati).
export function volumeSvolto(workouts, exMap, from, to = addDays(from, 6)) {
  const acc = vuoto();
  for (const w of workouts) {
    if (!isCounted(w) || w.date < from || w.date > to) continue;
    let conLavoro = false;
    for (const e of w.entries || []) {
      acc.riscaldamento += warmupSets(e).length;
      const righe = countedSets(e);
      if (!righe.length) continue;
      conLavoro = true;
      const ex = exMap.get(e.exerciseId) || { laterality: e.laterality, measure: e.measure };
      const contatti = ex.categoria === 'pliometria' ? righe.reduce((t, s) => t + (s.reps || 0), 0) : 0;
      const ton = righe.reduce((t, s) => t + (ex.categoria === 'forza' && isWrittenLoad(s) ? setVolume(s) : 0), 0);
      aggiungi(acc, ex, serieEquivalenti(righe.length, e.laterality || ex.laterality), { contatti, tonnellaggio: ton });
    }
    if (conLavoro) acc.sedute += 1;
  }
  return chiudi(acc);
}

// ---------------------------------------------------------------- volume previsto
// Serie «per lato» di una prescrizione: le nuove (`perLato`) lo dicono, le vecchie contano le righe (si dividono per due).
export const serieDiPrescrizione = (pe, laterality) => (laterality === 'unilaterale' && !pe.perLato ? pe.sets / 2 : pe.sets);

// Contatti pliometrici previsti: serie × ripetizioni massime, su entrambi i lati se per lato.
export function contattiPrevisti(pe, ex) {
  if (ex?.categoria !== 'pliometria') return 0;
  const righe = ex.laterality === 'unilaterale' ? (pe.perLato ? pe.sets * 2 : pe.sets) : pe.sets;
  return righe * (pe.repsMax || pe.repsMin || 0);
}

// Contatti di salto in una settimana tipo: ogni seduta conta quante volte si fa (almeno una).
export const contattiSettimana = (version, exMap) => (version?.sessions || []).reduce((t, s) => t + (s.exercises || []).reduce((a, pe) => a + contattiPrevisti(pe, exMap.get(pe.exerciseId)), 0) * Math.max(1, s.weekdays?.length || 0), 0);

// Volume previsto di una seduta della scheda, o (se `volte` > 1) ripetuto.
export function volumeSeduta(session, exMap, volte = 1) {
  const acc = vuoto();
  for (const pe of session.exercises || []) {
    const ex = exMap.get(pe.exerciseId);
    if (!ex) continue;
    aggiungi(acc, ex, serieDiPrescrizione(pe, ex.laterality) * volte, { contatti: contattiPrevisti(pe, ex) * volte });
  }
  return chiudi(acc);
}

// Volume previsto in una settimana tipo della versione: ogni seduta conta tante volte quanti sono i suoi giorni (almeno una).
export function volumePrevisto(version, exMap) {
  const acc = vuoto();
  const perSeduta = [];
  for (const s of version?.sessions || []) {
    const volte = s.weekdays?.length || 1;
    const v = volumeSeduta(s, exMap);
    perSeduta.push({ id: s.id, name: s.name, volte, ...v });
    for (const pe of s.exercises || []) {
      const ex = exMap.get(pe.exerciseId);
      if (ex) aggiungi(acc, ex, serieDiPrescrizione(pe, ex.laterality) * volte, { contatti: contattiPrevisti(pe, ex) * volte });
    }
    acc.sedute += volte;
  }
  return { ...chiudi(acc), perSeduta };
}

// Volume previsto in una settimana di calendario, dalle sedute previste (giorni e periodi della scheda attuale).
export function volumePrevistoSettimana(programs, exMap, from, workouts = null) {
  const to = addDays(from, 6);
  const acc = vuoto();
  const piano = workouts ? planInRange(programs, workouts, from, to, to).items.filter((o) => o.status !== 'spostata') : occurrences(programs, from, to);
  for (const o of piano) {
    const s = sedutaPrevista(programs, o);
    if (!s) continue;
    for (const pe of s.exercises || []) {
      const ex = exMap.get(pe.exerciseId);
      if (ex) aggiungi(acc, ex, serieDiPrescrizione(pe, ex.laterality), { contatti: contattiPrevisti(pe, ex) });
    }
    acc.sedute += 1;
  }
  return chiudi(acc);
}

// Previste e svolte a confronto, gruppo per gruppo (solo serie dirette, che sono quelle confrontabili).
export function previsteVsSvolte(previsto, svolto) {
  const chiavi = new Set([...Object.keys(previsto.gruppi), ...Object.keys(svolto.gruppi)]);
  return [...chiavi].map((g) => {
    const pr = previsto.gruppi[g]?.dirette || 0;
    const sv = svolto.gruppi[g]?.dirette || 0;
    return { gruppo: g, previste: pr, svolte: sv, diff: arrotonda1(sv - pr), indirette: svolto.gruppi[g]?.indirette || 0 };
  }).sort((a, b) => b.previste + b.svolte - (a.previste + a.svolte));
}

// Serie svolte per settimana (le ultime `n`, dalla più vecchia), per i confronti e i grafici.
export function volumeSettimane(workouts, exMap, today, n = 8) {
  const out = [];
  const corrente = weekStart(today);
  for (let i = n - 1; i >= 0; i--) {
    const from = addDays(corrente, -7 * i);
    out.push({ week: from, ...volumeSvolto(workouts, exMap, from) });
  }
  return out;
}

// ---------------------------------------------------------------- controlli (segnalazioni, non divieti)
// Ogni voce: {id, livello: 'info'|'attenzione', testo, perche}. Mai una regola rigida: si invita a valutare.
// `version`: la scheda da guardare; `settimane`: volumeSettimane (per il confronto con lo storico, se ci sono dati).
export function controlliVolume({ version, exMap, settimane = [] }) {
  const out = [];
  if (!version?.sessions?.length) return out;
  const nome = (id) => exMap.get(id)?.name || id;
  for (const s of version.sessions) {
    const esercizi = (s.exercises || []).map((pe) => ({ pe, ex: exMap.get(pe.exerciseId) })).filter((x) => x.ex);
    // 1) troppi esercizi dello stesso movimento nella stessa seduta
    const perPattern = new Map();
    for (const { ex } of esercizi) if (!['mobility', 'conditioning'].includes(ex.pattern)) perPattern.set(ex.pattern, (perPattern.get(ex.pattern) || 0) + 1);
    for (const [pt, n] of perPattern) {
      if (n >= p('volume.similiSeduta')) out.push({ id: `simili:${s.id}:${pt}`, livello: 'info', testo: `«${s.name}»: ${n} esercizi dello stesso movimento (${pt}).`, perche: 'Esercizi molto simili nella stessa seduta aggiungono fatica più che stimoli diversi: valuta se ne basta uno o due.' });
    }
    // 2) contatti pliometrici
    const contatti = esercizi.reduce((t, { pe, ex }) => t + contattiPrevisti(pe, ex), 0);
    if (contatti > p('volume.contattiPlioSeduta')) out.push({ id: `plio:${s.id}`, livello: 'attenzione', testo: `«${s.name}»: circa ${contatti} contatti pliometrici.`, perche: 'Il documento di partenza suggerisce poche ripetizioni, con qualità e intenzione più importanti del volume (MB8), e più salti non danno effetti maggiori (MB21): valuta di ridurre o di salire più gradualmente.' });
    // 3) ordine: salti e potenza prima della forza pesante
    const idxForza = esercizi.findIndex(({ pe, ex }) => ex.categoria === 'forza' && (pe.ruolo || ruoloDi(ex)) === 'principale');
    const dopo = esercizi.filter(({ ex }, i) => idxForza >= 0 && i > idxForza && (ex.categoria === 'pliometria' || (ex.categoria === 'potenza' && ex.pattern === 'jump')));
    if (dopo.length) out.push({ id: `ordine:${s.id}`, livello: 'info', testo: `«${s.name}»: ${dopo.map(({ ex }) => ex.name).join(', ')} dopo la forza principale.`, perche: 'Il documento indica di eseguire i salti dopo il riscaldamento e prima del lavoro pesante, quando si è freschi (MB8).' });
    // 4) serie degli esercizi principali fuori fascia
    for (const { pe, ex } of esercizi) {
      if ((pe.ruolo || ruoloDi(ex)) !== 'principale' || ex.measure !== 'kg_reps') continue;
      const serie = serieDiPrescrizione(pe, ex.laterality);
      if (serie < p('volume.serieMinPrincipale')) out.push({ id: `poche:${s.id}:${pe.exerciseId}`, livello: 'info', testo: `«${s.name}»: ${nome(pe.exerciseId)} ha ${serie} ${serie === 1 ? 'serie' : 'serie'}.`, perche: 'Nelle ricerche su uomini allenati 2–3 serie per esercizio bastano per la forza (MB20): con meno di 2 serie lo stimolo può essere scarso, ma dipende dall\'obiettivo e dal periodo.' });
      if (serie > p('volume.serieMaxPrincipale')) out.push({ id: `molte:${s.id}:${pe.exerciseId}`, livello: 'attenzione', testo: `«${s.name}»: ${nome(pe.exerciseId)} ha ${serie} serie.`, perche: 'La scheda supera il riferimento orientativo per i lavori principali (MB6). MB20 riporta risultati simili in alcuni confronti tra volumi per la forza: valuta lo scopo e il recupero prima di ridurre.' });
    }
    // 4b) superset che non reggono (scheda scritta a mano o importata): si fanno comunque un esercizio alla volta
    for (const r of normalizza(s.exercises || [], exMap).rimossi) {
      if (!exMap.get(r.exerciseId)) continue;
      out.push({ id: `superset:${s.id}:${r.exerciseId}`, livello: 'attenzione', testo: `«${s.name}»: il superset di ${nome(r.exerciseId)} non è valido.`, perche: `${r.motivo} Si farà un esercizio alla volta.` });
    }
  }
  // 4c) salti in tutta la settimana: il tetto, e una salita brusca rispetto a ciò che è stato registrato
  const salti = contattiSettimana(version, exMap);
  const fatti = settimane.map((w) => w.contattiPlio).filter((n) => n > 0);
  if (salti > p('plio.contattiTettoSettimana')) out.push({ id: 'plio-settimana', livello: 'attenzione', testo: `Circa ${salti} contatti di salto a settimana.`, perche: 'Negli studi le dosi più alte non hanno dato vantaggi chiari: oltre questa soglia conta di più la qualità (docs/kit/08). I salti fatti giocando si aggiungono a questi.' });
  else if (fatti.length > 1 && salti > p('plio.contattiSettimanaMax') && salti > Math.max(...fatti) * (1 + p('plio.passoMassimoPct') / 100)) out.push({ id: 'plio-salita', livello: 'info', testo: `La scheda prevede ${salti} contatti di salto a settimana; nelle ultime ne hai registrati al massimo ${Math.max(...fatti)}.`, perche: 'I salti si aumentano poco per volta, circa il 10% a settimana (docs/kit/08).' });
  // 5) capacità senza nessun lavoro diretto nella scheda (solo informativo)
  const mancano = [];
  const ha = (f) => version.sessions.some((s) => (s.exercises || []).some((pe) => { const ex = exMap.get(pe.exerciseId); return ex && f(ex); }));
  if (!ha((ex) => ex.categoria === 'forza' && ['squat', 'hinge'].includes(ex.pattern) && ex.laterality !== 'unilaterale')) mancano.push('forza di gambe e anche con carichi alti (squat o stacchi)');
  if (!ha((ex) => ex.categoria === 'forza' && ex.laterality === 'unilaterale' && ['lunge', 'hinge', 'squat'].includes(ex.pattern))) mancano.push('forza su una gamba');
  if (!ha((ex) => ex.categoria === 'pliometria' || (ex.categoria === 'potenza' && ex.pattern === 'jump'))) mancano.push('salti e potenza');
  if (!ha((ex) => ex.categoria === 'core')) mancano.push('core');
  if (!ha((ex) => ex.categoria === 'prevenzione')) mancano.push('prevenzione (ischiocrurali, adduttori, spalla)');
  if (mancano.length) out.push({ id: 'copertura', livello: 'info', testo: `Nella scheda non c'è lavoro diretto su: ${mancano.join('; ')}.`, perche: 'Il documento di partenza descrive queste capacità come complementari (MB4, MB11): se la scheda è per un altro scopo può essere voluto.' });
  // 6) salto del volume rispetto alle settimane precedenti (solo con dati reali)
  const con = settimane.filter((w) => w.serie > 0);
  if (con.length >= p('volume.settimanePrecedenti') + 1) {
    const ultima = settimane[settimane.length - 1];
    const prec = settimane.slice(0, -1).slice(-p('volume.settimanePrecedenti')).filter((w) => w.serie > 0);
    if (ultima.serie > 0 && prec.length >= p('volume.settimanePrecedenti')) {
      for (const [g, v] of Object.entries(ultima.gruppi)) {
        const media = prec.reduce((t, w) => t + (w.gruppi[g]?.dirette || 0), 0) / prec.length;
        if (media >= p('volume.mediaMinimaSalto') && v.dirette > media * p('volume.saltoSettimana')) {
          out.push({ id: `salto:${g}:${ultima.week}`, livello: 'info', testo: `Questa settimana le serie dirette di «${g}» sono ${v.dirette}, contro una media di ${arrotonda1(media)} nelle 3 precedenti.`, perche: 'Un aumento brusco del volume aumenta la fatica: se è voluto va bene, altrimenti valuta di riportarlo. Soglia scelta dall\'app, non dal documento.' });
        }
      }
    }
  }
  return out;
}
