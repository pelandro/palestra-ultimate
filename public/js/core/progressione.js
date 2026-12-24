// Progressione: che cosa fare, esercizio per esercizio, dopo le sedute realmente svolte.
// Principi:
// - si guarda il lavoro SVOLTO (serie di lavoro fatte, con carico, ripetizioni e sforzo registrati), mai quello previsto;
// - un aumento richiede almeno 2 sedute coerenti allo stesso carico, tutte le serie fatte al massimo della fascia e uno sforzo
//   noto non oltre l'obiettivo: mai un aumento automatico a ogni seduta, mai sulla base di una sola seduta;
// - se è troppo difficile (sforzo oltre l'obiettivo, ripetizioni sotto la fascia) o è stato segnalato disagio, non si aumenta
//   e si propone di ridurre;
// - la CONTINUITÀ degli esercizi principali è la regola: un principale (o di potenza o di prevenzione) cambia solo con un motivo
//   documentato; gli esercizi complementari possono variare di più, sempre con un motivo;
// - ogni variazione applicata nasce come NUOVA versione della scheda con il registro del perché; le sedute già svolte e le versioni
//   precedenti non si toccano.
// Nessuna funzione di questo file scrive nei dati: restituiscono decisioni da mostrare e, se l'utente conferma, variazioni da applicare.
import { isCounted, countedSets, isWrittenLoad, righePreviste, rpeSerie } from './calc.js';
import { RUOLI_CONTINUI } from './catalogoNucleo.js';
import { ruoloDi } from './catalog.js';
import { uid } from './ids.js';
import { p } from './parametri.js';
import { normalizza } from './superset.js';
import { andamentoSignificativo } from './stimabile.js';
import { serieLeggere, conSerie, sistemaSerieDiverse } from './serieDiverse.js';

const round1 = (n) => Math.round(n * 10) / 10;
const fmt = (n) => String(round1(n)).replace('.', ',');
const byDate = (a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || ''));

export const MOTIVI_VARIAZIONE = [
  { id: 'fase', label: 'Cambio di fase (per esempio avvicinamento a una gara)' },
  { id: 'nuova-capacita', label: 'Nuova capacità da sviluppare' },
  { id: 'stallo', label: 'Stallo documentato (nessun miglioramento per diverse sedute)' },
  { id: 'tolleranza', label: 'Tolleranza o tecnica (disagio, tecnica che peggiora)' },
  { id: 'attrezzatura', label: 'Attrezzatura non disponibile' },
  { id: 'esigenze', label: 'Esigenze dell\'atleta' },
];
export const MOTIVI_IDS = MOTIVI_VARIAZIONE.map((m) => m.id);

// ---------------------------------------------------------------- lettura delle sedute di un esercizio
// Una riga per seduta chiusa in cui l'esercizio era presente (anche saltato), con ciò che serve a decidere.
export function seduteEsercizio(workouts, exerciseId, pe) {
  const out = [];
  for (const w of [...workouts].filter(isCounted).sort(byDate)) {
    const pertinenti = (w.entries || []).filter((e) => e.exerciseId === exerciseId && !(e.skipped && (e.skipReason === 'sostituito' || e.replacedFrom)));
    // Se lo stesso esercizio ha prescrizioni diverse nella stessa seduta, non attribuirle a questa voce.
    for (const e of pertinenti.length === 1 ? pertinenti : []) {
      const saltato = !!e.skipped && e.skipReason !== 'sostituito' && !e.replacedFrom;
      if (e.skipped && !saltato) continue; // sostituito: non è né fatto né saltato
      const piano = e.plan || pe || {};
      const contate = countedSets(e);
      const righe = contate.filter((s) => !s.leggera); // serie differenziate: si valuta solo la parte pesante
      const tempo = e.measure === 'time' || e.measure === 'kg_time';
      const kg = righe.filter(isWrittenLoad).map((s) => s.load);
      const caricoTop = kg.length ? Math.max(...kg) : null;
      const alTop = (s, obiettivo) => tempo
        ? (s.durationSec || 0) >= (obiettivo.durationMax || obiettivo.durationMin || Infinity)
        : (s.reps || 0) >= (obiettivo.repsMax || obiettivo.repsMin || Infinity);
      const sottoFascia = (s) => !tempo && piano.repsMin > 0 && (s.reps || 0) < piano.repsMin;
      // l'ultima serie «libera» si fa fino al limite della tecnica: il suo sforzo non dice se il carico è giusto
      const conSforzo = righe.some((s) => !s.libera) ? righe.filter((s) => !s.libera) : righe;
      const sforzi = conSforzo.map(rpeSerie).filter((v) => v != null);
      const pesanti = (x) => (x ? righePreviste({ ...x, sets: x.sets - serieLeggere(x) }, e.laterality) : 0);
      const previste = Math.max(pesanti(piano), pesanti(pe));
      const perSerie = righe.length ? righe.reduce((a, r) => a + (tempo ? r.durationSec || 0 : r.reps || 0), 0) / righe.length : 0;
      // la serie «più corta»: è da lì che parte l'obiettivo della volta dopo (una ripetizione in più)
      const minimo = righe.length ? Math.min(...righe.map((r) => (tempo ? r.durationSec || 0 : r.reps || 0))) : 0;
      out.push({
        workoutId: w.id, date: w.date, saltato, righe: righe.length, perSerie, minimo,
        tutteFatte: !e.stopped && righe.length > 0 && (previste ? righe.length >= previste : true),
        caricoTop,
        caricoMisto: kg.length > 0 && (kg.length !== righe.length || kg.some((v) => v !== kg[0])),
        repsOkTop: righe.length > 0 && righe.every((s) => alTop(s, piano) && alTop(s, pe || piano)), sottoFascia: righe.some(sottoFascia),
        sforzoNoto: righe.length > 0 && sforzi.length >= conSforzo.length / 2,
        sforzoMedio: sforzi.length ? round1(sforzi.reduce((a, b) => a + b, 0) / sforzi.length) : null,
        disagio: righe.some((s) => s.flag),
        qualita: righe.some((s) => s.quality === 'in-calo') ? 'in-calo' : righe.length && righe.every((s) => s.quality === 'mantenuta') ? 'mantenuta' : null,
        piano,
      });
    }
  }
  return out;
}

// Con la stessa alzata in più sedute della scheda, ogni seduta progredisce
// per conto suo. I dati senza contesto restano consultabili nei record generali.
export function storicoPerSeduta(workouts, { programId, sessionId, separa } = {}) {
  if (!programId || !sessionId || !separa) return workouts;
  return workouts.filter((w) => w.source?.programId === programId && w.source?.sessionId === sessionId);
}

// Le sedute della finestra sono ferme: stesso carico e nessuna dopo la prima con più ripetizioni per serie o con uno sforzo più
// basso di almeno `stallo.rpeMeno` punti (stesso lavoro con meno fatica è un progresso).
function fermo(finestra) {
  const [prima, ...dopo] = finestra;
  if (dopo.some((s) => s.caricoTop !== prima.caricoTop)) return false;
  return dopo.every((s) => s.perSerie <= prima.perSerie + 1e-9
    && !(prima.sforzoNoto && s.sforzoNoto && s.sforzoMedio <= prima.sforzoMedio - p('stallo.rpeMeno')));
}

// Dopo la domanda «quante ripetizioni avevi ancora?»: bastano per salire? Con un RPE obiettivo servono le stesse ripetizioni di
// riserva (RPE 8 → 2); senza obiettivo almeno `progressione.margineMinimo`.
export function margineBasta(margine, rpeObiettivo = null) {
  const servono = rpeObiettivo > 0 ? Math.max(1, Math.round(10 - rpeObiettivo)) : p('progressione.margineMinimo');
  return Number.isFinite(margine) && margine >= servono;
}

// ---------------------------------------------------------------- decisione per un esercizio
// `pe`: la prescrizione attuale della scheda; `ex`: l'esercizio del catalogo; `fase`: da fase.js (facoltativa).
// Restituisce {azione, motivo, dettagli, carico:{da,a}|null, alternative, sedute, stallo, ruolo}.
//   azione: 'aumenta' | 'mantieni' | 'riduci' | 'varia' | 'chiedi' | 'dati'
export function valutaEsercizio({ pe, ex, workouts, fase = null, passo = p('carico.passoKg') }) {
  const ruolo = pe.ruolo || ruoloDi(ex);
  const tutte = seduteEsercizio(workouts, pe.exerciseId, pe);
  const fatte = tutte.filter((s) => !s.saltato && s.righe > 0);
  const N = p('progressione.sedute');
  const base = { exerciseId: pe.exerciseId, peId: pe.id, nome: ex?.name || pe.exerciseId, ruolo, carico: null, alternative: [], dettagli: [], sedute: fatte.length, stallo: false };
  const alternative = [...new Set([...(pe.alternatives || []), ...(ex?.progress || []), ...(ex?.equivalents || [])])].filter((id) => id !== pe.exerciseId).slice(0, 4);
  const fin = (azione, motivo, extra = {}) => ({ ...base, azione, motivo, ...extra });

  // 1) saltato spesso: si chiede perché, non si decide al posto dell'utente
  const ultime3 = tutte.slice(-p('saltato.finestra'));
  if (ultime3.filter((s) => s.saltato).length >= p('saltato.sedute')) {
    return fin('chiedi', `Lo hai saltato in ${ultime3.filter((s) => s.saltato).length} delle ultime ${ultime3.length} sedute in cui era previsto: perché? (tecnica, attrezzatura, dolore, tempo). Se serve, puoi sostituirlo con un\'alternativa.`, { alternative });
  }
  if (fatte.length < N) return fin('dati', fatte.length ? `Serve almeno una seconda seduta per valutare: finora ${fatte.length}.` : 'Nessuna seduta svolta: parti dalla proposta della scheda.');

  // 2) sedute consecutive allo stesso carico (la corsa finale)
  const corsa = [];
  for (let i = fatte.length - 1; i >= 0; i--) {
    if (corsa.length && fatte[i].caricoTop !== corsa[0].caricoTop) break;
    corsa.unshift(fatte[i]);
  }
  const ultime = corsa.slice(-N);
  const rpeObiettivo = pe.rpe > 0 ? pe.rpe : null;
  const carico = corsa[0]?.caricoTop;
  const conCarico = carico != null && ex?.measure !== 'reps' && ex?.measure !== 'time';
  const dett = (s) => `${s.date}: ${s.righe} serie${s.caricoTop != null ? ` a ${fmt(s.caricoTop)} kg` : ''}${s.sforzoMedio != null ? `, RPE medio ${fmt(s.sforzoMedio)}` : ', sforzo non registrato'}`;
  const dettagli = ultime.map(dett);

  // 3) disagio segnalato nell'ultima seduta: non si aumenta
  const ultima = fatte[fatte.length - 1];
  if (ultima.disagio) return fin('mantieni', 'Nell\'ultima seduta hai segnalato disagio: non aumentare. Se si ripete, valuta una variante più semplice o chiedi a chi ti segue.', { dettagli });

  // 3b) salti, lanci senza carico e mobilità: non si progrediscono aggiungendo ripetizioni né chiedendo un RPE che il catalogo
  // non prevede. Si valutano dalla qualità (altezza, atterraggio, velocità, ampiezza comoda): si mantiene il dosaggio e, dopo
  // diverse sedute complete, si propone una variante più impegnativa (da semplice a complesso), che decide l'utente.
  const qualitativo = ex?.categoria === 'mobilita' || ex?.categoria === 'pliometria' || (ex?.categoria === 'potenza' && ex?.measure === 'reps');
  if (qualitativo) {
    const dettQ = fatte.slice(-N).map((s) => `${s.date}: ${s.righe} serie${s.tutteFatte ? ', tutte fatte' : ''}`);
    if (ex.categoria === 'mobilita') return fin('mantieni', 'La mobilità non si progredisce come la forza: si cerca un movimento comodo e controllato. Mantieni il dosaggio; amplia il movimento solo se resta senza dolore.', { dettagli: dettQ });
    const k = p('progressione.seduteQualita');
    const recenti = fatte.slice(-k);
    if (recenti.some((s) => s.qualita === 'in-calo')) return fin('mantieni', 'Hai segnalato un calo di qualità. Mantieni o riduci il lavoro e fermati quando il movimento perde precisione.', { dettagli: dettQ });
    const complete = recenti.filter((s) => s.tutteFatte && !s.disagio && s.qualita === 'mantenuta');
    if (fatte.length >= k && complete.length >= k) {
      return fin('mantieni', `Salti e lanci si valutano dalla qualità, non dal numero di ripetizioni. In ${k} sedute hai completato tutte le serie: se l'esecuzione è stata sempre pulita (atterraggi stabili e silenziosi, altezza o distanza costanti), puoi passare a una variante più impegnativa.`, { dettagli: dettQ, alternative: (ex?.progress || []).slice(0, 3) });
    }
    return fin('mantieni', 'Salti e lanci si valutano dalla qualità (altezza, atterraggio, velocità), non dal numero di ripetizioni: mantieni il dosaggio e fermati quando la qualità cala.', { dettagli: dettQ });
  }

  if (ultima.caricoMisto || ultime.some((s) => s.caricoMisto)) {
    return fin('mantieni', 'Le serie hanno carichi diversi. Mantieni i pesi di ogni serie e valuta eventuali variazioni separatamente.');
  }

  // 4) troppo difficile: sforzo oltre l'obiettivo o ripetizioni sotto la fascia, per 2 sedute di fila
  if (ultime.length >= N) {
    const sforzoAlto = rpeObiettivo != null && ultime.every((s) => s.sforzoNoto && s.sforzoMedio >= rpeObiettivo + p('progressione.eccessoRpe'));
    const sotto = ultime.every((s) => s.sottoFascia);
    if (sforzoAlto || sotto) {
      const perche = sotto && !sforzoAlto ? 'ripetizioni sotto la fascia prevista' : 'sforzo oltre l\'obiettivo';
      const a = conCarico && carico > passo ? Math.round((carico - passo) * 100) / 100 : null;
      return fin('riduci', `Per ${ultime.length} sedute di fila: ${perche}. ${a != null ? `Prova a scendere a ${fmt(a)} kg (da ${fmt(carico)} kg)` : 'Valuta di ridurre una serie o di passare a una variante più semplice'} e recupera la qualità.`, { carico: a != null ? { da: carico, a } : null, dettagli, alternative: (ex?.regress || []).slice(0, 3) });
    }
  }

  // 5) aumento: solo con evidenza piena
  const puoiAumentare = ultime.length >= N && ultime.every((s) => s.tutteFatte && s.repsOkTop && !s.disagio);
  if (puoiAumentare) {
    const sforzoOk = ultime.every((s) => s.sforzoNoto && (rpeObiettivo == null || s.sforzoMedio <= rpeObiettivo));
    if (!sforzoOk) {
      const senza = ultime.some((s) => !s.sforzoNoto);
      if (!senza) return fin('mantieni', 'Hai raggiunto il massimo della fascia, ma con sforzo oltre l\'obiettivo: resta a questo carico.', { dettagli });
      // senza RPE non si decide al posto dell'utente: alla prossima seduta si chiede quante ripetizioni aveva ancora (margineBasta)
      const chiedi = conCarico && (!fase || fase.consentiAumenti !== false) ? { da: carico, a: Math.round((carico + passo) * 100) / 100 } : null;
      return fin('mantieni', 'Hai raggiunto il massimo della fascia, ma senza RPE o RIR registrati non so quanto fosse facile. In seduta ti chiedo quante ripetizioni avevi ancora.', { dettagli, chiediMargine: chiedi });
    }
    if (fase && fase.consentiAumenti === false) {
      return fin('mantieni', `Le serie sono pronte per salire, ma non è il momento: ${fase.motivi.join(' ') || fase.indicazione}`, { dettagli });
    }
    if (conCarico) {
      const a = Math.round((carico + passo) * 100) / 100;
      return fin('aumenta', `In ${ultime.length} sedute di fila a ${fmt(carico)} kg hai fatto tutte le serie al massimo della fascia con sforzo non oltre l'obiettivo. Prova ${fmt(a)} kg: ripartirai dalla parte bassa della fascia.`, { carico: { da: carico, a }, dettagli });
    }
    return fin('aumenta', `In ${ultime.length} sedute di fila hai raggiunto il massimo della fascia con sforzo non oltre l'obiettivo: puoi passare a una variante più difficile o aggiungere ripetizioni o zavorra.`, { dettagli, alternative: (ex?.progress || []).slice(0, 3) });
  }

  // 6) stallo documentato: ultime sedute allo STESSO carico, senza più ripetizioni per serie né meno fatica. Si guarda solo per i
  // lavori di forza principali e complementari: in prevenzione, core, equilibrio, salti e tenute restare uguali è normale.
  // Un aumento di carico nel mezzo non è mai uno stallo (le ripetizioni ripartono dal basso, è il metodo).
  const k = p('stallo.sedute');
  const aTempo = ex?.measure === 'time' || ex?.measure === 'kg_time';
  if (andamentoSignificativo(ex) && ruolo !== 'prevenzione' && !aTempo) {
    const finestra = fatte.slice(-k);
    if (finestra.length >= k && fermo(finestra)) {
      const dettStallo = finestra.map((s, i) => `Seduta ${i + 1}: ${dett(s)}, ${fmt(s.perSerie)} ripetizioni per serie`);
      if (fase && fase.consentiAumenti === false) {
        return fin('mantieni', `Stallo documentato (${k} sedute allo stesso carico senza progressi), ma non è il momento di introdurre novità: ${fase.motivi.join(' ') || fase.indicazione} Riprendi la valutazione quando la fase lo consente.`, { stallo: true, dettagli: dettStallo });
      }
      const durante = RUOLI_CONTINUI.includes(ruolo) ? 'È un esercizio da mantenere con continuità: cambia solo se lo ritieni giusto, e scrivine il motivo.' : 'È un esercizio complementare: puoi variarlo.';
      return fin('varia', `Stallo documentato: ${k} sedute ${carico != null ? 'allo stesso carico' : 'di fila'} senza più ripetizioni né meno fatica. Prima valuta recupero e sonno; poi, se serve, una variante. ${durante}`, { stallo: true, dettagli: dettStallo, alternative });
    }
  }

  // 7) mantieni: sali di ripetizioni dentro la fascia
  const ultimaRun = ultime[ultime.length - 1] || ultima;
  const fascia = pe.repsMin != null && pe.repsMax != null && pe.repsMax > pe.repsMin ? `${pe.repsMin}–${pe.repsMax}` : null;
  if (corsa.length < N) return fin('mantieni', 'Hai appena cambiato carico: ripeti almeno 2 sedute prima di valutare un nuovo aumento.', { dettagli: corsa.map(dett) });
  return fin('mantieni', fascia && !ultimaRun.repsOkTop ? `Resta a questo carico e sali di ripetizioni dentro la fascia (${fascia}) prima di aumentare.` : 'Resta a questo carico: le condizioni per salire non ci sono ancora tutte.', { dettagli });
}

// ---------------------------------------------------------------- revisione di tutta una scheda
export function revisioneScheda({ version, exMap, workouts, programId = version?.programId, fase = null, passo = (ex) => p('carico.passoKg') }) {
  const out = [];
  for (const s of version?.sessions || []) {
    for (const pe of s.exercises || []) {
      const ex = exMap.get(pe.exerciseId);
      if (!ex) continue;
      const separa = version.sessions.some((altra) => altra.id !== s.id && altra.exercises?.some((x) => x.exerciseId === pe.exerciseId));
      const storico = storicoPerSeduta(workouts, { programId, sessionId: s.id, separa });
      out.push({ sessionId: s.id, sessionName: s.name, ...valutaEsercizio({ pe, ex, workouts: storico, fase, passo: typeof passo === 'function' ? passo(ex) : passo }) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- continuità tra due versioni
// Esercizi di ruolo «continuo» (principale, potenza, prevenzione) tolti o sostituiti passando da una versione all'altra.
export function continuita(vecchia, nuova, exMap) {
  const out = [];
  const nuoveSedute = nuova?.sessions || [];
  for (const sv of vecchia?.sessions || []) {
    const sn = nuoveSedute.find((x) => x.id === sv.id) || nuoveSedute.find((x) => String(x.name).trim().toLowerCase() === String(sv.name).trim().toLowerCase());
    for (const pe of sv.exercises || []) {
      const ex = exMap.get(pe.exerciseId);
      const ruolo = pe.ruolo || ruoloDi(ex);
      if (!ex || !RUOLI_CONTINUI.includes(ruolo)) continue;
      const ancora = sn?.exercises?.some((x) => x.exerciseId === pe.exerciseId);
      if (ancora) continue;
      const altrove = nuoveSedute.some((x) => x.exercises?.some((y) => y.exerciseId === pe.exerciseId));
      const sostituto = (sn?.exercises || []).find((x) => { const e2 = exMap.get(x.exerciseId); return e2 && e2.pattern === ex.pattern && !(vecchia.sessions.some((z) => z.exercises?.some((y) => y.exerciseId === x.exerciseId))); });
      out.push({ sessione: sv.name, exerciseId: pe.exerciseId, nome: ex.name, ruolo, tipo: altrove ? 'spostato' : sostituto ? 'sostituito' : 'tolto', con: sostituto ? exMap.get(sostituto.exerciseId)?.name : null });
    }
  }
  return out.filter((x) => x.tipo !== 'spostato');
}

// ---------------------------------------------------------------- applicare le variazioni (nuova versione, con registro)
// variazioni: [{tipo:'sostituisci', peId, aExerciseId, motivoId, motivo} | {tipo:'serie', peId, delta, motivoId, motivo}]
// Restituisce {sessions, changeLog}: le sedute nuove (copie) e il registro; non scrive nulla. Le prescrizioni non toccate restano uguali.
export function applicaVariazioni(version, variazioni, exMap, now) {
  const errors = [];
  const registro = [];
  const sessions = (version?.sessions || []).map((s) => ({ ...s, exercises: (s.exercises || []).map((pe) => ({ ...pe })) }));
  for (const v of variazioni) {
    if (!MOTIVI_IDS.includes(v.motivoId)) errors.push('Ogni variazione ha bisogno di un motivo tra quelli indicati.');
    if (!(String(v.motivo || '').trim().length >= p('variazione.motivoMinCaratteri'))) errors.push('Scrivi in poche parole il motivo della variazione.');
    const s = sessions.find((x) => x.exercises.some((pe) => pe.id === v.peId));
    const pe = s?.exercises.find((x) => x.id === v.peId);
    if (!pe) { errors.push('Prescrizione non trovata nella scheda.'); continue; }
    if (v.tipo === 'sostituisci') {
      const nuovo = exMap.get(v.aExerciseId);
      if (!nuovo) { errors.push('Esercizio sostitutivo sconosciuto.'); continue; }
      const vecchioEx = exMap.get(pe.exerciseId);
      registro.push({ id: uid('chg'), at: now, tipo: 'sostituisci', sessionId: s.id, peId: pe.id, da: vecchioEx?.name || pe.exerciseId, a: nuovo.name, daId: pe.exerciseId, aId: nuovo.id, ruolo: pe.ruolo || ruoloDi(vecchioEx), motivoId: v.motivoId, motivo: v.motivo.trim() });
      pe.exerciseId = nuovo.id;
      // Le serie restano equivalenti: «serie per lato» di un unilaterale = serie di un bilaterale. Un unilaterale vecchio conta le righe
      // (Dx e Sx insieme): per lato sono la metà.
      const eraUni = vecchioEx?.laterality === 'unilaterale';
      const eUni = nuovo.laterality === 'unilaterale';
      if (!(eraUni && eUni)) { // da unilaterale a unilaterale non cambia nulla: serie e significato restano quelli della scheda
        const perLatoPrima = eraUni ? (pe.perLato ? pe.sets : Math.max(1, Math.round(pe.sets / 2))) : pe.sets;
        pe.sets = Math.max(1, perLatoPrima);
        pe.perLato = eUni; // il nuovo unilaterale nasce «per lato»; un bilaterale non ha lati
      }
      const pulita = sistemaSerieDiverse(pe, nuovo.measure);
      if (!pulita.leggere) delete pe.leggere;
      if (!pulita.ultimaLibera) delete pe.ultimaLibera;
      Object.assign(pe, pulita);
      delete pe.ruolo;
    } else if (v.tipo === 'serie') {
      const a = Math.max(1, Math.min(20, pe.sets + v.delta));
      if (a === pe.sets) continue;
      registro.push({ id: uid('chg'), at: now, tipo: 'serie', sessionId: s.id, peId: pe.id, da: String(pe.sets), a: String(a), daId: pe.exerciseId, aId: pe.exerciseId, ruolo: pe.ruolo || ruoloDi(exMap.get(pe.exerciseId)), motivoId: v.motivoId, motivo: v.motivo.trim() });
      const dopo = conSerie(pe, a);
      if (!dopo.leggere) delete pe.leggere;
      Object.assign(pe, dopo);
    } else errors.push('Tipo di variazione sconosciuto.');
  }
  // un esercizio sostituito (o il suo vicino) può non essere più abbinabile: il superset si scioglie, ma lo si dice
  const supersetSciolti = [];
  for (const s of sessions) {
    const n = normalizza(s.exercises, exMap);
    if (n.rimossi.length) { s.exercises = n.exercises; for (const r of n.rimossi) supersetSciolti.push({ sessionId: s.id, exerciseId: r.exerciseId, motivo: r.motivo }); }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)], sessions, changeLog: registro, supersetSciolti };
}
