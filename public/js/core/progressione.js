// Progressione: che cosa fare, esercizio per esercizio, dopo le sedute realmente svolte.
// Principi:
// - si guarda il lavoro SVOLTO (serie di lavoro fatte, con carico, ripetizioni e sforzo registrati), mai quello previsto;
// - un aumento richiede almeno 2 sedute coerenti allo stesso carico, tutte le serie fatte al massimo della fascia e uno sforzo
//   noto non oltre l'obiettivo. Unica eccezione (0.54, taratura): una seduta MOLTO facile (tutte le serie in cima e sforzo ben sotto
//   l'obiettivo) dice che il carico di partenza era sbagliato; si corregge con un tetto, e sempre con un tocco dell'utente;
// - allo stesso modo una seduta molto sotto la fascia corregge verso il basso, ma non se la volta prima lo stesso carico andava
//   bene: quella è una giornata storta e si ripete;
// - dopo una pausa si riparte più leggeri e si risale verso il carico di prima; le sedute prima della pausa non contano per lo stallo;
// - se è troppo difficile (sforzo oltre l'obiettivo, ripetizioni sotto la fascia) o è stato segnalato disagio, non si aumenta
//   e si propone di ridurre;
// - la CONTINUITÀ degli esercizi principali è la regola: un principale (o di potenza o di prevenzione) cambia solo con un motivo
//   documentato; gli esercizi complementari possono variare di più, sempre con un motivo;
// - ogni variazione applicata nasce come NUOVA versione della scheda con il registro del perché; le sedute già svolte e le versioni
//   precedenti non si toccano.
// Nessuna funzione di questo file scrive nei dati: restituiscono decisioni da mostrare e, se l'utente conferma, variazioni da applicare.
import { isCounted, countedSets, isWrittenLoad, righePreviste, rpeSerie } from './calc.js';
import { serieSospette } from './normalizza.js';
import { andamentoEsercizio, indiceSerie } from './andamento.js';
import { RUOLI_CONTINUI } from './catalogoNucleo.js';
import { ruoloDi } from './catalog.js';
import { uid } from './ids.js';
import { p } from './parametri.js';
import { normalizza } from './superset.js';
import { andamentoSignificativo } from './stimabile.js';
import { serieLeggere, conSerie, sistemaSerieDiverse } from './serieDiverse.js';
import { diagnosiStallo, diagnosiCalo } from './stallo.js';
import { maiFinito } from './restaIndietro.js';
import { posizioneDi } from './isometrie.js';
import { newPrescription } from './programs.js';
import { addDays, daysBetween } from './dates.js';
import { contattiPrevisti, contattiSettimana } from './volume.js';
import { velocitaDelGiorno } from './velocita.js';

const round1 = (n) => Math.round(n * 10) / 10;
const fmt = (n) => String(round1(n)).replace('.', ',');
const byDate = (a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || ''));

export const MOTIVI_VARIAZIONE = [
  { id: 'fase', label: 'Cambio di fase (per esempio avvicinamento a una gara)' },
  { id: 'nuova-capacita', label: 'Nuova capacità da sviluppare' },
  { id: 'stallo', label: 'Fermo o in calo da settimane' },
  { id: 'tolleranza', label: 'Tolleranza o tecnica (disagio, tecnica che peggiora)' },
  { id: 'attrezzatura', label: 'Attrezzatura non disponibile' },
  { id: 'esigenze', label: 'Esigenze dell\'atleta' },
];
export const MOTIVI_IDS = MOTIVI_VARIAZIONE.map((m) => m.id);

// ---------------------------------------------------------------- lettura delle sedute di un esercizio
// Una riga per seduta chiusa in cui l'esercizio era presente (anche saltato), con ciò che serve a decidere.
// `lato`: solo le serie di un lato ('dx' | 'sx'), per i lavori unilaterali con pesi diversi.
// Con carichi diversi tra le serie (piramide, ultima serie alleggerita) la decisione guarda le serie al carico più alto: sono quelle
// che dicono se si può salire. Le altre devono solo restare dentro la fascia.
const media = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
export function seduteEsercizio(workouts, exerciseId, pe, { lato = null } = {}) {
  const out = [];
  const sospette = serieSospette(workouts, exerciseId);
  for (const w of [...workouts].filter(isCounted).sort(byDate)) {
    const pertinenti = (w.entries || []).filter((e) => e.exerciseId === exerciseId && !(e.skipped && (e.skipReason === 'sostituito' || e.replacedFrom))
      // una tenuta si confronta solo con la stessa posizione (core/isometrie.js)
      && (!posizioneDi(pe) || posizioneDi(e.plan) === posizioneDi(pe)));
    // Se lo stesso esercizio ha prescrizioni diverse nella stessa seduta, non attribuirle a questa voce.
    for (const e of pertinenti.length === 1 ? pertinenti : []) {
      if (e.skipped && (e.skipReason === 'sostituito' || e.replacedFrom)) continue; // sostituito: non è né fatto né saltato (si conta a parte)
      // lasciato vuoto in una seduta chiusa vale come saltato: era previsto e non è stato fatto
      const saltato = !!e.skipped || (!!e.plan && !(e.sets || []).some((s) => s.done && !s.deletedAt));
      const piano = e.plan || pe || {};
      const contate = countedSets(e).filter((s) => !sospette.has(s.id) && (!lato || s.side === lato));
      const pesantiFatte = contate.filter((s) => !s.leggera); // serie differenziate: si valuta solo la parte pesante
      // corrette dopo la prima serie (core/correzioneSerie.js): valgono per oggi, il carico della seduta resta quello di partenza
      const diOggi = new Set(pesantiFatte.filter((s) => s.corretta && s.load !== s.corretta.da).map((s) => s.load));
      const intere = pesantiFatte.filter((s) => !diOggi.has(s.load));
      const righe = intere.length ? intere : pesantiFatte;
      const tempo = e.measure === 'time' || e.measure === 'kg_time';
      const kg = righe.filter(isWrittenLoad).map((s) => s.load);
      const caricoTop = kg.length ? Math.max(...kg) : null;
      const caricoMisto = kg.length > 0 && (kg.length !== righe.length || kg.some((v) => v !== kg[0]));
      const rif = caricoMisto ? righe.filter((s) => isWrittenLoad(s) && s.load === caricoTop) : righe;
      // un solo peso per lato, ma diverso tra i lati: ogni lato ha la sua storia
      const pesoLato = (l) => { const v = [...new Set(righe.filter((s) => s.side === l && isWrittenLoad(s)).map((s) => s.load))]; return v.length === 1 ? v[0] : null; };
      const lati = caricoMisto && righe.every((s) => s.side) ? { dx: pesoLato('dx'), sx: pesoLato('sx') } : null;
      const alTop = (s, obiettivo) => tempo
        ? (s.durationSec || 0) >= (obiettivo.durationMax || obiettivo.durationMin || Infinity)
        : (s.reps || 0) >= (obiettivo.repsMax || obiettivo.repsMin || Infinity);
      const sottoFascia = (s) => !tempo && piano.repsMin > 0 && (s.reps || 0) < piano.repsMin;
      // l'ultima serie «libera» si fa fino al limite della tecnica: il suo sforzo non dice se il carico è giusto
      const conSforzo = rif.some((s) => !s.libera) ? rif.filter((s) => !s.libera) : rif;
      const sforzi = conSforzo.map(rpeSerie).filter((v) => v != null);
      const pesanti = (x) => (x ? righePreviste({ ...x, sets: x.sets - serieLeggere(x) }, e.laterality) / (lato ? 2 : 1) : 0);
      const previste = Math.max(pesanti(piano), pesanti(pe));
      const perSerie = rif.length ? media(rif.map((r) => (tempo ? r.durationSec : r.reps) || 0)) : 0;
      // la serie «più corta»: è da lì che parte l'obiettivo della volta dopo (una ripetizione in più)
      const minimo = rif.length ? Math.min(...rif.map((r) => (tempo ? r.durationSec || 0 : r.reps || 0))) : 0;
      // indice di forza della seduta (core/andamento.js): dalle serie con lo sforzo segnato, se ce ne sono
      const perIndice = diOggi.size ? [...rif, ...pesantiFatte.filter((s) => diOggi.has(s.load))] : rif;
      const conRpe = perIndice.filter((s) => rpeSerie(s) != null);
      const indici = tempo ? [] : (conRpe.length ? conRpe : perIndice).map(indiceSerie).filter((v) => v > 0);
      out.push({
        workoutId: w.id, date: w.date, saltato, perTempo: e.skipReason === 'tempo', righe: pesantiFatte.length, previste: pesanti(piano), perSerie, minimo, ...(diOggi.size ? { corretta: true } : {}),
        tutteFatte: !e.stopped && pesantiFatte.length > 0 && (previste ? pesantiFatte.length >= previste : true),
        caricoTop,
        caricoMisto,
        lati: lati?.dx > 0 && lati?.sx > 0 && lati.dx !== lati.sx ? lati : null,
        indice: indici.length ? media(indici) : null,
        repsOkTop: rif.length > 0 && rif.every((s) => alTop(s, piano) && alTop(s, pe || piano)) && !righe.some(sottoFascia), sottoFascia: righe.some(sottoFascia),
        sforzoNoto: rif.length > 0 && sforzi.length >= conSforzo.length / 2,
        sforzoMedio: sforzi.length ? round1(sforzi.reduce((a, b) => a + b, 0) / sforzi.length) : null,
        disagio: pesantiFatte.some((s) => s.flag),
        qualita: righe.some((s) => s.quality === 'in-calo') ? 'in-calo' : righe.length && righe.every((s) => s.quality === 'mantenuta') ? 'mantenuta' : null,
        piano,
        // la prima serie (senza fatica accumulata) è quella su cui si ricalcola il carico
        prima: rif.length ? { reps: rif[0].reps || 0, rpe: rpeSerie(rif[0]) } : null,
      });
    }
  }
  return out;
}

// Quante delle ultime volte in cui era previsto è stato sostituito in seduta, e con che cosa: chi lo cambia quasi sempre ha già deciso.
function sostituzioniRecenti(workouts, exerciseId) {
  const previste = [];
  for (const w of [...workouts].filter(isCounted).sort(byDate)) {
    const e = (w.entries || []).find((x) => x.exerciseId === exerciseId && x.plan);
    if (e) previste.push(e.skipped && e.skipReason === 'sostituito' ? (w.entries.find((x) => x.replacedFrom === exerciseId) || true) : null);
  }
  const ultime = previste.slice(-p('saltato.finestra'));
  const cambi = ultime.filter(Boolean);
  const nomi = cambi.filter((x) => x.exerciseId);
  return { volte: cambi.length, su: ultime.length, con: nomi.length ? nomi[nomi.length - 1] : null };
}

// Con la stessa alzata in più sedute della scheda, ogni seduta progredisce
// per conto suo. I dati senza contesto restano consultabili nei record generali.
export function storicoPerSeduta(workouts, { programId, sessionId, separa } = {}) {
  if (!programId || !sessionId || !separa) return workouts;
  // in una settimana modificata un esercizio può essere fatto in un'altra seduta (`plan.daSeduta`): resta nella storia della sua
  return workouts.filter((w) => w.source?.programId === programId).map((w) => {
    const sua = w.source.sessionId === sessionId;
    const entries = (w.entries || []).filter((e) => (e.plan?.daSeduta ? e.plan.daSeduta === sessionId : sua));
    return entries.length === (w.entries || []).length ? (sua || entries.length ? w : null) : entries.length ? { ...w, entries } : null;
  }).filter(Boolean);
}

// Dopo la domanda «quante ripetizioni avevi ancora?»: bastano per salire? Con un RPE obiettivo servono le stesse ripetizioni di
// riserva (RPE 8 → 2); senza obiettivo almeno `progressione.margineMinimo`.
export function margineBasta(margine, rpeObiettivo = null) {
  const servono = rpeObiettivo > 0 ? Math.max(1, Math.round(10 - rpeObiettivo)) : p('progressione.margineMinimo');
  return Number.isFinite(margine) && margine >= servono;
}

// ---------------------------------------------------------------- pause e taratura
// Giorni consecutivi senza l'esercizio tra due date, guardando tutte le volte in cui è stato fatto (anche in altre sedute).
function pausaMassima(da, a, date) {
  const punti = [da, ...date.filter((d) => d > da && d < a), a];
  return Math.max(...punti.slice(1).map((d, i) => daysBetween(punti[i], d)));
}
const inSu = (kg, passo) => Math.round(Math.ceil(kg / passo - 1e-9) * passo * 100) / 100;
const inGiu = (kg, passo) => Math.round(Math.floor(kg / passo + 1e-9) * passo * 100) / 100;

// Carico ricalcolato dalla prima serie dell'ultima seduta, per cadere a metà della fascia con lo sforzo previsto (inverso di Epley,
// la stessa formula delle stime). Mai oltre +`taratura.suMaxPct` o −`taratura.giuMaxPct`, almeno un passo.
function caricoTarato(ultima, pe, passo) {
  const { reps, rpe } = ultima.prima;
  const L = ultima.caricoTop;
  const obiettivo = ((pe.repsMin || pe.repsMax) + (pe.repsMax || pe.repsMin)) / 2 + (10 - (pe.rpe || 10));
  const stima = (L * (1 + (reps + (rpe != null ? 10 - rpe : 0)) / 30)) / (1 + obiettivo / 30);
  return {
    su: Math.max(Math.round((L + passo) * 100) / 100, Math.min(inGiu(stima, passo), inGiu(L * (1 + p('taratura.suMaxPct') / 100), passo))),
    giu: Math.min(Math.round((L - passo) * 100) / 100, Math.max(inGiu(stima, passo), inSu(L * (1 - p('taratura.giuMaxPct') / 100), passo))),
  };
}

// ---------------------------------------------------------------- decisione per un esercizio
// `pe`: la prescrizione attuale della scheda; `ex`: l'esercizio del catalogo; `fase`: da fase.js (facoltativa).
// Restituisce {azione, motivo, dettagli, carico:{da,a}|null, alternative, sedute, stallo, ruolo}.
//   azione: 'aumenta' | 'mantieni' | 'riduci' | 'rientro' | 'varia' (fermo) | 'cala' | 'chiedi' | 'dati'
//   `soloTop`: il carico proposto vale solo per le serie più pesanti; `lato`: solo per un lato; `andamento`: vedi andamento.js.
// `oggi`: giorno della decisione (serve a riconoscere una pausa); `tutti`: tutte le sedute, se `workouts` è filtrato su una sola
// seduta della scheda; `interventi`: changeLog delle versioni; `faticaDiffusa`: vedi stallo.js; `tieni`: l'utente ha già risposto «Tienilo
// così» alla domanda sugli esercizi che restano indietro (core/restaIndietro.js); `salta`: i passi contro lo stallo da non proporre
// (rifiutati dall'utente o già provati senza risultati: core/memoria.js); `velocita`: le misure del bilanciere (core/velocita.js), che
// possono far aspettare un aumento o spiegare uno stallo che non c'è, mai proporre un aumento da sole.
export function valutaEsercizio({ pe, ex, workouts, fase = null, passo = p('carico.passoKg'), oggi = null, tutti = workouts, interventi = [], faticaDiffusa = false, salti = null, lato = null, tieni = false, exMap = null, salta = new Map(), mantiene = false, velocita = [] }) {
  const ruolo = pe.ruolo || ruoloDi(ex);
  const tutte = seduteEsercizio(workouts, pe.exerciseId, pe, { lato });
  const fatte = tutte.filter((s) => !s.saltato && s.righe > 0);
  const N = p('progressione.sedute');
  const base = { exerciseId: pe.exerciseId, peId: pe.id, nome: ex?.name || pe.exerciseId, ruolo, carico: null, alternative: [], dettagli: [], sedute: fatte.length, stallo: false };
  const alternative = [...new Set([...(pe.alternatives || []), ...(ex?.progress || []), ...(ex?.equivalents || [])])].filter((id) => id !== pe.exerciseId).slice(0, 4);
  const fin = (azione, motivo, extra = {}) => ({ ...base, azione, motivo, ...extra });

  if (ex?.soloSuProposta) return fin('mantieni', 'Tenuta d\'integrazione: contano la posizione e lo sforzo. Non si allunga e non si confronta come un record.');

  // 1) saltato spesso: si chiede perché, non si decide al posto dell'utente
  const ultime3 = tutte.slice(-p('saltato.finestra'));
  if (!tieni && ultime3.filter((s) => s.saltato).length >= p('saltato.sedute')) {
    const perTempo = ultime3.filter((s) => s.perTempo).length >= p('saltato.sedute');
    return fin('chiedi', `Lo hai saltato in ${ultime3.filter((s) => s.saltato).length} delle ultime ${ultime3.length} sedute in cui era previsto${perTempo ? ', quasi sempre per mancanza di tempo: puoi farlo prima nella seduta, o toglierlo se conta poco' : ': perché? (tecnica, attrezzatura, dolore, tempo)'}. Se serve, puoi sostituirlo con un\'alternativa.`, { alternative, domanda: { tipo: 'saltato' } });
  }
  const cambi = lato || tieni ? { volte: 0 } : sostituzioniRecenti(workouts, pe.exerciseId);
  if (cambi.volte >= p('saltato.sedute')) {
    const con = cambi.con;
    return fin('chiedi', `Lo hai sostituito in ${cambi.volte} delle ultime ${cambi.su} sedute${con ? `, l'ultima volta con ${con.exerciseName}` : ''}: se preferisci l'altro, mettilo nella scheda; così anche la progressione segue l'esercizio che fai davvero.`, { alternative: con ? [con.exerciseId, ...alternative.filter((x) => x !== con.exerciseId)] : alternative, sostituito: true, domanda: { tipo: 'sostituito', con: con?.exerciseId || null } });
  }
  // 1b) taratura e rientro: solo lavori di forza con un carico scritto
  const ultimaFatta = fatte[fatte.length - 1];
  const aumentiOk = !fase || fase.consentiAumenti !== false;
  if (ultimaFatta?.lati && !lato) return valutaLati({ pe, ex, workouts, fase, passo, oggi, tutti, interventi, faticaDiffusa, salti, exMap, salta, mantiene, velocita }, ultimaFatta.lati);
  const conPeso = !!ultimaFatta && ultimaFatta.caricoTop != null && ex?.measure === 'kg_reps' && andamentoSignificativo(ex);
  // carichi diversi tra le serie: si cambia solo quella più pesante, le altre restano come l'utente le ha scelte
  const soloTop = !!ultimaFatta?.caricoMisto;
  const altreSerie = soloTop ? ' Riguarda le serie più pesanti: le altre restano come sono.' : '';
  const dateFatte = tutti === workouts ? fatte.map((s) => s.date) : seduteEsercizio(tutti, pe.exerciseId, pe, { lato }).filter((s) => !s.saltato && s.righe > 0).map((s) => s.date);
  const settimane = (g) => `${Math.floor(g / 7)} settimane`;
  if (oggi && ultimaFatta && andamentoSignificativo(ex)) {
    const g = pausaMassima(ultimaFatta.date, oggi, dateFatte);
    if (g >= p('rientro.giorni')) {
      const lunga = g > p('rientro.giorniLunga');
      const L = ultimaFatta.caricoTop;
      const a = conPeso && L > passo ? Math.min(Math.round((L - passo) * 100) / 100, inGiu(L * (1 - p(lunga ? 'taratura.giuMaxPct' : 'rientro.menoPct') / 100), passo)) : null;
      return fin('rientro', `Non lo fai da ${settimane(g)}: riparti ${a > 0 ? `da ${fmt(a)} kg (prima ${fmt(L)} kg)` : 'con calma'} e con circa metà delle serie la prima settimana, tre quarti la seconda. Se è facile, si torna in fretta al carico di prima.`, { carico: a > 0 ? { da: L, a } : null, ...(soloTop ? { soloTop } : {}) });
    }
  }
  // l'ultima pausa lunga nella storia: da lì ripartono risalita e conteggio dello stallo
  let ripresa = 0;
  for (let i = fatte.length - 1; i > 0 && !ripresa; i--) if (pausaMassima(fatte[i - 1].date, fatte[i].date, dateFatte) >= p('rientro.giorni')) ripresa = i;
  const dopoPausa = ripresa ? fatte.length - ripresa : 0;
  if (conPeso && !ultimaFatta.disagio) {
    const L = ultimaFatta.caricoTop;
    const obiettivo = pe.rpe > 0 ? pe.rpe : null;
    const stessoPrima = fatte.length > 1 && fatte[fatte.length - 1 - 1].caricoTop === L && dopoPausa !== 1 ? fatte[fatte.length - 1 - 1] : null;
    const unaRiga = [`${ultimaFatta.date}: ${ultimaFatta.righe} serie a ${fmt(L)} kg${ultimaFatta.sforzoMedio != null ? `, RPE medio ${fmt(ultimaFatta.sforzoMedio)}` : ''}`];
    // risalita dopo una pausa: finché si è sotto il carico di prima e il lavoro riesce senza sforzo pieno
    const primaDellaPausa = ripresa ? fatte[ripresa - 1].caricoTop : null;
    if (dopoPausa && dopoPausa <= p('rientro.sedute') && primaDellaPausa > L && aumentiOk && obiettivo != null && ultimaFatta.tutteFatte && !ultimaFatta.sottoFascia && ultimaFatta.sforzoNoto && ultimaFatta.sforzoMedio <= obiettivo) {
      const a = Math.min(primaDellaPausa, Math.max(Math.round((L + passo) * 100) / 100, inGiu(L * (1 + p('rientro.risalitaPct') / 100), passo)));
      return fin('aumenta', `Stai riprendendo dopo la pausa e l'ultima seduta è andata bene: prova ${fmt(a)} kg, verso i ${fmt(primaDellaPausa)} kg di prima.${altreSerie}`, { carico: { da: L, a }, soloTop, dettagli: unaRiga });
    }
    const t = caricoTarato(ultimaFatta, pe, passo);
    // la fascia della scheda è cambiata: il carico di prima non vale più
    const pianoPrima = ultimaFatta.piano;
    const nuovaFascia = pianoPrima.repsMax > 0 && pe.repsMax > 0 && (pianoPrima.repsMax < pe.repsMin || pe.repsMax < pianoPrima.repsMin || Math.abs(pianoPrima.repsMax - pe.repsMax) > p('taratura.sottoReps'));
    if (nuovaFascia && ultimaFatta.sforzoNoto && obiettivo != null) {
      const sale = pe.repsMax < pianoPrima.repsMax;
      if (sale && !aumentiOk) return fin('mantieni', `La fascia è cambiata, ma non è il momento di salire: ${fase.motivi.join(' ') || fase.indicazione}`, { dettagli: unaRiga });
      const a = sale ? t.su : t.giu;
      if (a > 0) return fin(sale ? 'aumenta' : 'riduci', `La fascia della scheda è cambiata (ora ${pe.repsMin}–${pe.repsMax}): il carico si adegua a ${fmt(a)} kg (da ${fmt(L)} kg).${altreSerie}`, { carico: { da: L, a }, soloTop, dettagli: unaRiga });
    }
    // molto facile: tutte le serie in cima e sforzo ben sotto l'obiettivo. Se la volta prima lo stesso carico era giusto, non basta
    const facile = obiettivo != null && ultimaFatta.tutteFatte && ultimaFatta.repsOkTop && ultimaFatta.sforzoNoto && ultimaFatta.sforzoMedio <= obiettivo - p('taratura.rpeMeno');
    if (facile && !(stessoPrima && stessoPrima.sforzoNoto && stessoPrima.sforzoMedio >= obiettivo)) {
      if (!aumentiOk) return fin('mantieni', `Era molto facile, ma non è il momento di salire: ${fase.motivi.join(' ') || fase.indicazione}`, { dettagli: unaRiga });
      return fin('aumenta', `L'ultima seduta a ${fmt(L)} kg era molto facile: tutte le serie in cima alla fascia e sforzo ben sotto l'obiettivo. Prova ${fmt(t.su)} kg.${altreSerie}`, { carico: { da: L, a: t.su }, soloTop, dettagli: unaRiga });
    }
    // molto pesante: prima serie ben sotto la fascia
    const crollo = (s) => pe.repsMin > 0 && s.prima.reps < pe.repsMin - p('taratura.sottoReps');
    if (crollo(ultimaFatta)) {
      if (stessoPrima && !crollo(stessoPrima) && !stessoPrima.sottoFascia) return fin('mantieni', `L'ultima volta sei andato molto sotto le ripetizioni previste, ma quella prima lo stesso carico andava bene: una seduta sola non cambia niente. Ripeti ${fmt(L)} kg; se ricapita si scende.`, { dettagli: unaRiga });
      if (t.giu > 0) return fin('riduci', `Con ${fmt(L)} kg la prima serie si è fermata a ${ultimaFatta.prima.reps} ripetizioni, molto sotto la fascia (${pe.repsMin}–${pe.repsMax || pe.repsMin}). Prova ${fmt(t.giu)} kg.${altreSerie}`, { carico: { da: L, a: t.giu }, soloTop, dettagli: unaRiga });
    }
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
    // più salti, poco per volta: una ripetizione per serie, mai insieme a un salto più difficile
    const piu = ex.categoria === 'pliometria' && salti && !salta.has('ripetizioni') ? crescitaSalti({ pe, ex, fatte, salti, aumentiOk }) : null;
    if (piu?.aspetta) return fin('mantieni', 'Hai appena aggiunto dei salti: aspetta qualche seduta prima di cambiare ancora.', { dettagli: dettQ });
    if (piu) return fin('aumenta', piu.motivo, { dettagli: dettQ, proposta: piu.proposta, contatti: piu.extra });
    const complete = recenti.filter((s) => s.tutteFatte && !s.disagio && s.qualita === 'mantenuta');
    if (fatte.length >= k && complete.length >= k) {
      return fin('mantieni', `Salti e lanci si valutano dalla qualità, non dal numero di ripetizioni. In ${k} sedute hai completato tutte le serie: se l'esecuzione è stata sempre pulita (atterraggi stabili e silenziosi, altezza o distanza costanti), puoi passare a una variante più impegnativa.`, { dettagli: dettQ, alternative: (ex?.progress || []).slice(0, 3) });
    }
    return fin('mantieni', 'Salti e lanci si valutano dalla qualità (altezza, atterraggio, velocità), non dal numero di ripetizioni: mantieni il dosaggio e fermati quando la qualità cala.', { dettagli: dettQ });
  }

  // 3c) l'andamento delle ultime settimane (core/andamento.js). Si guarda solo per i lavori di forza principali e complementari: in
  // prevenzione, core, equilibrio, salti e tenute restare uguali è normale. Le sedute prima di una pausa, quelle della ripresa e
  // quelle prima dell'ultimo cambio di serie, fascia o recupero non contano: dopo un cambio si dà il tempo di vedere l'effetto.
  const aTempo = ex?.measure === 'time' || ex?.measure === 'kg_time';
  const suoi = interventi.filter((x) => (x.peId === pe.id || x.aId === pe.exerciseId) && (!oggi || x.at.slice(0, 10) >= addDays(oggi, -p('stallo.interventiGiorni'))));
  const miei = suoi.filter((x) => x.motivoId === 'stallo');
  const ultimoCambio = suoi.filter((x) => CAMBI_DOSE.includes(x.tipo) && x.peId === pe.id).sort((a, b) => a.at.localeCompare(b.at)).pop() || null;
  const dal = suoi.filter((x) => CAMBI_DOSE.includes(x.tipo)).map((x) => x.at.slice(0, 10)).sort().pop() || '';
  const valide = fatte.slice(ripresa ? ripresa + p('rientro.sedute') : 0).filter((s) => s.date >= dal);
  const andamento = andamentoSignificativo(ex) && ruolo !== 'prevenzione' && !aTempo ? andamentoEsercizio(valide) : null;
  if (andamento) base.andamento = andamento;
  const finestra = andamento?.dal ? valide.filter((s) => s.date >= andamento.dal) : [];
  const dettAndamento = finestra.slice(-p('stallo.sedute')).map((s) => `${dett(s)}, ${fmt(s.perSerie)} ripetizioni per serie`);
  const calo = andamento?.kind === 'cala' ? diagnosiCalo({ pe, finestra, faticaDiffusa, fase, modifica: ultimoCambio, exMap }) : null;

  // 4) troppo difficile: sforzo oltre l'obiettivo o ripetizioni sotto la fascia, per 2 sedute di fila
  if (ultime.length >= N) {
    const sforzoAlto = rpeObiettivo != null && ultime.every((s) => s.sforzoNoto && s.sforzoMedio >= rpeObiettivo + p('progressione.eccessoRpe'));
    const sotto = ultime.every((s) => s.sottoFascia);
    if (sforzoAlto || sotto) {
      const perche = sotto && !sforzoAlto ? 'ripetizioni sotto la fascia prevista' : 'sforzo oltre l\'obiettivo';
      const a = conCarico && carico > passo ? Math.round((carico - passo) * 100) / 100 : null;
      return fin('riduci', `Per ${ultime.length} sedute di fila: ${perche}. ${a != null ? `Prova a scendere a ${fmt(a)} kg (da ${fmt(carico)} kg)` : 'Valuta di ridurre una serie o di passare a una variante più semplice'} e recupera la qualità.${a != null ? altreSerie : ''}${calo ? ` ${calo.perche}` : ''}`, { carico: a != null ? { da: carico, a } : null, soloTop, dettagli, alternative: (ex?.regress || []).slice(0, 3), ...(calo ? { calo: true, ...calo } : {}) });
    }
  }

  // 4b) in calo da settimane: non è uno stallo, e aggiungere lavoro sarebbe il contrario di ciò che serve
  if (calo) {
    const quanto = `In calo da ${Math.round(andamento.giorni / 7)} settimane: circa ${fmt(Math.abs(andamento.pct))}% a settimana in meno, su ${andamento.sedute} sedute.`;
    if (!aumentiOk) return fin('mantieni', `${quanto} Con una gara vicina o appena passata può essere normale: non aggiungere lavoro e riguardalo dopo.`, { calo: true, dettagli: dettAndamento });
    return fin('cala', `${quanto} ${calo.perche} ${calo.proposta.testo}`, { calo: true, ...calo, dettagli: dettAndamento });
  }

  // 4c) mai finito: finché mancano sempre delle serie il carico non può salire. Si chiede se servono tutte
  const incompleto = tieni || lato ? null : maiFinito(fatte, pe, ex?.laterality === 'unilaterale' && pe.perLato ? 2 : 1);
  if (incompleto) {
    return fin('chiedi', `Nelle ultime ${incompleto.volte} volte non hai mai finito tutte le serie: di solito ne fai ${incompleto.solite} su ${pe.sets}. Finché resta incompleto l'app non può proporti di salire: meglio poche serie fatte davvero.`, { alternative, dettagli, domanda: { tipo: 'non-finito', solite: incompleto.solite } });
  }

  // la velocità del bilanciere nell'ultima seduta rispetto al solito, a parità di peso: solo se il confronto è solido
  const vel = velocitaDelGiorno(velocita, ex, ultima.date, ultima.caricoTop);
  const quantoVel = vel ? `${fmt(Math.abs(vel.differenza))} m/s` : '';
  if (vel) dettagli.push(`Velocità del bilanciere a ${fmt(ultima.caricoTop)} kg: ${vel.verso === 'pari' ? 'come al solito' : `${quantoVel} ${vel.verso === 'su' ? 'in più' : 'in meno'} del solito`}`);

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
      if (vel?.verso === 'giu') return fin('mantieni', `Ripetizioni e fatica sono pronte per salire, ma nell'ultima seduta il bilanciere andava più piano del solito (${quantoVel} in meno a ${fmt(carico)} kg): ripeti questo peso ancora una volta.`, { dettagli });
      // il peso successivo è un salto grande (carichi leggeri): prima qualche ripetizione oltre la fascia, poi il peso
      const extra = (pe.repsMax || 0) + p('progressione.repsExtraPassoGrande');
      if (ex?.measure === 'kg_reps' && pe.repsMax > 0 && passo > carico * p('progressione.passoGrandePct') / 100 && ultime.some((s) => s.minimo < extra)) {
        return fin('mantieni', `Sei in cima alla fascia, ma il peso successivo (${fmt(a)} kg, circa ${Math.round((passo / carico) * 100)}% in più) è un salto grande: prima arriva a ${extra} ripetizioni per serie con ${fmt(carico)} kg.`, { dettagli, ripetizioniExtra: extra });
      }
      return fin('aumenta', `In ${ultime.length} sedute di fila a ${fmt(carico)} kg hai fatto tutte le serie al massimo della fascia con sforzo non oltre l'obiettivo. Prova ${fmt(a)} kg: ripartirai dalla parte bassa della fascia.${altreSerie}`, { carico: { da: carico, a }, soloTop, dettagli });
    }
    return fin('aumenta', `In ${ultime.length} sedute di fila hai raggiunto il massimo della fascia con sforzo non oltre l'obiettivo: puoi passare a una variante più difficile o aggiungere ripetizioni o zavorra.`, { dettagli, alternative: (ex?.progress || []).slice(0, 3) });
  }

  // 6) fermo da settimane (non da un numero di sedute): la causa più semplice per prima, una proposta sola
  if (andamento?.kind === 'fermo') {
    const quanto = `Fermo da ${Math.round(andamento.giorni / 7)} settimane (${andamento.sedute} sedute senza progressi).`;
    if (!aumentiOk) {
      return fin('mantieni', `${quanto} Non è il momento di introdurre novità: ${fase.motivi.join(' ') || fase.indicazione} Riprendi la valutazione quando la fase lo consente.`, { stallo: true, dettagli: dettAndamento });
    }
    if (vel?.verso === 'su') return fin('mantieni', `Peso e ripetizioni sono uguali da ${Math.round(andamento.giorni / 7)} settimane, ma il bilanciere sale più veloce (${quantoVel} in più a ${fmt(ultima.caricoTop)} kg): stai migliorando. Prova una ripetizione in più prima di cambiare qualcosa.`, { dettagli: [...dettAndamento, dettagli.at(-1)] });
    // in stagione e in pausa restare uguali è l'obiettivo, non un problema (docs/ricerca: stag-mantenere)
    if (mantiene) return fin('mantieni', `${quanto} In questa fase va bene così: la palestra serve a mantenere, senza aggiungere lavoro.`, { mantiene: true, dettagli: dettAndamento });
    const origine = interventi.find((x) => x.tipo === 'ripetizioni' && x.peId === pe.id && x.aId === pe.exerciseId)?.da || null;
    const dia = diagnosiStallo({ pe, finestra, origine, interventi: miei, faticaDiffusa, andamento, salta });
    if (dia.proposta.scelto) return fin('mantieni', `${quanto} ${dia.perche} ${dia.proposta.testo}`, { stallo: true, ...dia, dettagli: dettAndamento });
    const continuo = RUOLI_CONTINUI.includes(ruolo) ? ' È un esercizio da mantenere con continuità: cambialo solo se lo ritieni giusto, e scrivine il motivo.' : '';
    return fin('varia', `${quanto} ${dia.perche} ${dia.proposta.testo}${continuo}`, { stallo: true, ...dia, dettagli: dettAndamento, alternative });
  }

  // 7) mantieni: sali di ripetizioni dentro la fascia
  const ultimaRun = ultime[ultime.length - 1] || ultima;
  const fascia = pe.repsMin != null && pe.repsMax != null && pe.repsMax > pe.repsMin ? `${pe.repsMin}–${pe.repsMax}` : null;
  // le ripetizioni scendono allo stesso carico, ma le sedute sono ancora poche per parlare di calo: intanto non si aggiunge nulla
  const discesa = corsa.slice(-N - 1);
  if (discesa.length > N && discesa.every((s, i) => !i || s.perSerie <= discesa[i - 1].perSerie) && discesa[0].perSerie - ultima.perSerie >= p('progressione.caloRipetizioni')) {
    return fin('mantieni', `Le ripetizioni stanno scendendo allo stesso carico (da ${fmt(discesa[0].perSerie)} a ${fmt(ultima.perSerie)} per serie). Per ora ripeti questo carico e non aggiungere serie: se continua, si alleggerisce.`, { dettagli: discesa.map(dett) });
  }
  // si lavora lontano dall'obiettivo di sforzo: dirlo serve più di «sali di ripetizioni»
  const facile = rpeObiettivo != null && ultime.length >= N && ultime.every((s) => s.sforzoNoto && s.sforzoMedio <= rpeObiettivo - p('stallo.sforzoBasso'));
  if (facile && !ultimaRun.repsOkTop) return fin('mantieni', `Ti fermi presto: sforzo medio RPE ${fmt(ultimaRun.sforzoMedio)}, l'obiettivo è ${fmt(rpeObiettivo)}. Tieni il carico e fai una ripetizione in più per serie, finché ci arrivi vicino.`, { dettagli });
  if (corsa.length < N) return fin('mantieni', 'Hai appena cambiato carico: ripeti almeno 2 sedute prima di valutare un nuovo aumento.', { dettagli: corsa.map(dett) });
  return fin('mantieni', fascia && !ultimaRun.repsOkTop ? `Resta a questo carico e sali di ripetizioni dentro la fascia (${fascia}) prima di aumentare.` : 'Resta a questo carico: le condizioni per salire non ci sono ancora tutte.', { dettagli });
}

const CAMBI_DOSE = ['serie', 'ripetizioni', 'recupero', 'sostituisci'];
const LATO = { dx: 'destra', sx: 'sinistra' };

// Lavoro su un lato alla volta con pesi diversi: ogni lato ha la sua storia. Sale prima il lato con il peso più basso e l'altro
// aspetta; si scende dal lato che fatica. Mai oltre il peso dell'altro lato: prima si pareggia, poi si sale insieme.
function valutaLati(opzioni, pesi) {
  const debole = pesi.dx < pesi.sx ? 'dx' : 'sx';
  const forte = debole === 'dx' ? 'sx' : 'dx';
  const d = { [debole]: valutaEsercizio({ ...opzioni, lato: debole }), [forte]: valutaEsercizio({ ...opzioni, lato: forte }) };
  const intro = `Destra ${fmt(pesi.dx)} kg, sinistra ${fmt(pesi.sx)} kg.`;
  if (d[forte].azione === 'rientro' && d[debole].azione === 'rientro') {
    const { dx, sx } = { dx: d.dx.carico, sx: d.sx.carico };
    const riparti = dx?.a > 0 && sx?.a > 0 ? `Riparti da ${fmt(dx.a)} kg a destra e ${fmt(sx.a)} kg a sinistra, con circa metà delle serie la prima settimana.` : 'Riparti con calma e con circa metà delle serie la prima settimana.';
    return { ...d[debole], motivo: `${intro} Non lo fai da un po'. ${riparti} Se è facile, si torna in fretta ai carichi di prima.`, lati: { dx, sx } };
  }
  if (d[forte].azione === 'riduci' && d[debole].azione !== 'riduci') return { ...d[forte], lato: forte, motivo: `${intro} Sulla ${LATO[forte]}: ${d[forte].motivo}` };
  const x = d[debole];
  if (x.azione === 'aumenta' && x.carico) {
    const a = Math.min(x.carico.a, pesi[forte]);
    return { ...x, lato: debole, carico: { da: x.carico.da, a }, motivo: `${intro} La ${LATO[debole]} è pronta per ${fmt(a)} kg; la ${LATO[forte]} aspetta che i pesi siano pari.` };
  }
  return { ...x, lato: debole, motivo: `${intro} Sale prima la ${LATO[debole]}, l'altro lato aspetta. ${x.motivo}` };
}

// Più contatti di salto (docs/kit/08): solo con la qualità mantenuta, finché la settimana è sotto l'obiettivo, di una ripetizione
// per serie e senza superare il passo massimo. `salti`: {contatti: a settimana, volte: quante sedute con questo esercizio, ultimo: data dell'ultimo aumento}.
function crescitaSalti({ pe, ex, fatte, salti, aumentiOk }) {
  const dopo = salti.ultimo ? fatte.filter((s) => s.date > salti.ultimo) : fatte;
  if (salti.ultimo && (salti.aspetta || dopo.length < p('plio.sedutePerCrescita'))) return { aspetta: true };
  const recenti = dopo.slice(-p('plio.sedutePerCrescita'));
  if (!aumentiOk || recenti.length < p('plio.sedutePerCrescita') || !recenti.every((s) => s.tutteFatte && !s.disagio && s.qualita === 'mantenuta')) return null;
  if (!(pe.repsMax > 0) || pe.repsMax >= p('plio.ripetizioniMaxSerie') || salti.contatti >= salti.tetto) return null;
  const nuova = { repsMin: (pe.repsMin || pe.repsMax) + 1, repsMax: pe.repsMax + 1 };
  const extra = (contattiPrevisti({ ...pe, ...nuova }, ex) - contattiPrevisti(pe, ex)) * salti.volte;
  if (!(extra > 0) || extra > salti.contatti * p('plio.passoMassimoPct') / 100) return null;
  const testo = `Aggiungi una ripetizione per serie: da ${salti.contatti} a ${salti.contatti + extra} contatti di salto a settimana.`;
  return { extra, proposta: { tipo: 'ripetizioni', ...nuova, testo }, motivo: `Qualità mantenuta in ${recenti.length} sedute. ${testo} Stesso salto: si aumenta il numero o la difficoltà, mai insieme.` };
}

// ---------------------------------------------------------------- revisione di tutta una scheda
// `interventi`: tutte le voci di changeLog della scheda. Se molti esercizi di forza sono fermi insieme con sforzo pieno, la causa più
// probabile è una fatica generale: si rivalutano sapendolo, così non si propone di cambiarli uno per uno.
export const revisioneScheda = (opzioni) => revisioneConContesto(opzioni).decisioni;
export function revisioneConContesto(opzioni) {
  const prima = valutaTutti(opzioni);
  const forza = prima.filter((d) => d.azione !== 'dati' && andamentoSignificativo(opzioni.exMap.get(d.exerciseId)));
  const pieni = forza.filter((d) => d.calo || ['stimolo-esaurito', 'troppa-fatica', 'forse-calo'].includes(d.causa));
  const faticaDiffusa = pieni.length >= p('stallo.diffusaMin') && pieni.length >= forza.length * p('adattamento.quotaStalliPct') / 100;
  return { decisioni: unSaltoAllaVolta(faticaDiffusa ? valutaTutti({ ...opzioni, faticaDiffusa }) : prima), faticaDiffusa };
}

// Le proposte di più salti si fanno una per volta: la prima che si trova, le altre restano come sono.
function unSaltoAllaVolta(decisioni) {
  const prima = decisioni.findIndex((d) => d.contatti);
  return decisioni.map((d, i) => (d.contatti && i !== prima
    ? { ...d, azione: 'mantieni', motivo: 'I salti crescono un esercizio alla volta: intanto resta così.', proposta: undefined, contatti: undefined } : d));
}

function valutaTutti({ version, exMap, workouts, programId = version?.programId, fase = null, passo = (ex) => p('carico.passoKg'), oggi = null, interventi = [], faticaDiffusa = false, tenuti = null, daSaltare = () => new Map(), mantiene = () => false, velocita = [], tettoSalti = p('plio.contattiObiettivo') }) {
  const out = [];
  // i salti si guardano sulla settimana: quanti contatti, e da quanto è passato l'ultimo aumento
  const contatti = contattiSettimana(version, exMap);
  const ultimo = interventi.filter((x) => x.tipo === 'ripetizioni' && exMap.get(x.daId)?.categoria === 'pliometria').map((x) => x.at.slice(0, 10)).sort().pop() || null;
  const aspetta = !!(ultimo && oggi && daysBetween(ultimo, oggi) < p('plio.giorniTraCrescite'));
  for (const s of version?.sessions || []) {
    for (const pe of s.exercises || []) {
      const ex = exMap.get(pe.exerciseId);
      if (!ex) continue;
      const salti = ex.categoria === 'pliometria' ? { contatti, tetto: tettoSalti, volte: Math.max(1, s.weekdays?.length || 0), ultimo, aspetta } : null;
      const separa = version.sessions.some((altra) => altra.id !== s.id && altra.exercises?.some((x) => x.exerciseId === pe.exerciseId));
      const storico = storicoPerSeduta(workouts, { programId, sessionId: s.id, separa });
      out.push({ sessionId: s.id, sessionName: s.name, ...valutaEsercizio({ pe, ex, workouts: storico, tutti: workouts, oggi, interventi, faticaDiffusa, salti, fase, tieni: !!tenuti?.has(pe.id), exMap, salta: daSaltare(pe.exerciseId, pe), mantiene: mantiene(ex), velocita, passo: typeof passo === 'function' ? passo(ex) : passo }) });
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

// ---------------------------------------------------------------- un altro esercizio nella stessa prescrizione
// Che cosa resta e che cosa no quando si cambia esercizio: una regola sola per scheda, editor e proposta di Claude.
// Restano la posizione, le serie e, a parità di tipo di lavoro, la dose. Le parole scritte per l'esercizio di prima (come si fa, come
// si sceglie il carico, progressione, note, perché, fonti) non valgono per quello nuovo e si tolgono: le versioni precedenti le conservano.
const PAROLE_ESERCIZIO = ['intent', 'loadCriterion', 'progression', 'note', 'rationale'];
const ALTRO_LAVORO = ['pliometria', 'mobilita', 'condizionamento'];
export function conAltroEsercizio(prima, vecchioEx, nuovo) {
  const pe = { ...prima, exerciseId: nuovo.id };
  for (const k of PAROLE_ESERCIZIO) if (k in pe) pe[k] = '';
  delete pe.basis;
  delete pe.ruolo;
  delete pe.tenuta; // scopo e posizione valgono per la tenuta di prima
  if (pe.alternatives) pe.alternatives = pe.alternatives.filter((id) => id !== nuovo.id);
  // Le serie restano equivalenti: «serie per lato» di un unilaterale = serie di un bilaterale. Un unilaterale vecchio conta le righe
  // (Dx e Sx insieme): per lato sono la metà.
  const eraUni = vecchioEx?.laterality === 'unilaterale';
  const eUni = nuovo.laterality === 'unilaterale';
  if (!(eraUni && eUni)) { // da unilaterale a unilaterale non cambia nulla: serie e significato restano quelli della scheda
    const perLatoPrima = eraUni ? (pe.perLato ? pe.sets : Math.max(1, Math.round(pe.sets / 2))) : pe.sets;
    pe.sets = Math.max(1, perLatoPrima);
    pe.perLato = eUni; // il nuovo unilaterale nasce «per lato»; un bilaterale non ha lati
  }
  // tra un lavoro a tempo e uno a ripetizioni la dose non si traduce, e nemmeno tra un salto e un lavoro di forza: si riparte da quella
  // del nuovo esercizio (le serie restano)
  const aTempo = (m) => m === 'time' || m === 'kg_time';
  const altroLavoro = vecchioEx && vecchioEx.categoria !== nuovo.categoria && [vecchioEx.categoria, nuovo.categoria].some((c) => ALTRO_LAVORO.includes(c));
  if (altroLavoro || (vecchioEx && aTempo(vecchioEx.measure) !== aTempo(nuovo.measure))) {
    const { repsMin, repsMax, durationMin, durationMax, rpe, restSec } = newPrescription(nuovo);
    Object.assign(pe, { repsMin, repsMax, durationMin, durationMax, rpe }, altroLavoro ? { restSec } : {});
  }
  // una tenuta con la sua dose (contrazioni ripetute) la porta con sé: serie, durata, recupero e ritmo
  if (nuovo.proposta?.tenuta) {
    const { sets, durationMin, durationMax, repsMin, repsMax, rpe, restSec, tenuta } = newPrescription(nuovo);
    Object.assign(pe, { sets, durationMin, durationMax, repsMin, repsMax, rpe, restSec, tenuta });
  }
  const pulita = sistemaSerieDiverse(pe, nuovo.measure);
  if (!pulita.leggere) delete pe.leggere;
  if (!pulita.ultimaLibera) delete pe.ultimaLibera;
  return Object.assign(pe, pulita);
}

// ---------------------------------------------------------------- applicare le variazioni (nuova versione, con registro)
// variazioni: [{tipo:'sostituisci', peId, aExerciseId, motivoId, motivo} | {tipo:'serie', peId, delta, motivoId, motivo}
//               | {tipo:'ripetizioni', peId, repsMin, repsMax, motivoId, motivo} | {tipo:'recupero', peId, restSec, motivoId, motivo}
//               | {tipo:'ordine', peId, delta, motivoId, motivo} | {tipo:'sposta', peId, aSessionId, motivoId, motivo}]
// Restituisce {sessions, changeLog}: le sedute nuove (copie) e il registro; non scrive nulla. Le prescrizioni non toccate restano uguali.
export function applicaVariazioni(version, variazioni, exMap, now) {
  const errors = [];
  const registro = []; const inizi = []; // da quale voce del registro parte ogni variazione
  const voce = (s, pe, v) => ({ id: uid('chg'), at: now, tipo: v.tipo, sessionId: s.id, peId: pe.id, daId: pe.exerciseId, aId: pe.exerciseId, ruolo: pe.ruolo || ruoloDi(exMap.get(pe.exerciseId)), motivoId: v.motivoId, motivo: String(v.motivo || '').trim() });
  const sessions = (version?.sessions || []).map((s) => ({ ...s, exercises: (s.exercises || []).map((pe) => ({ ...pe })) }));
  for (const v of variazioni) {
    inizi.push(registro.length);
    if (!MOTIVI_IDS.includes(v.motivoId)) errors.push('Ogni variazione ha bisogno di un motivo tra quelli indicati.');
    if (!(String(v.motivo || '').trim().length >= p('variazione.motivoMinCaratteri'))) errors.push('Scrivi in poche parole il motivo della variazione.');
    if (v.tipo === 'aggiungi') {
      // un esercizio in più: in fondo alla seduta, o subito dopo `dopoPeId` (mai in mezzo a un superset)
      const s = sessions.find((x) => x.id === v.aSessionId);
      const nuovo = exMap.get(v.aExerciseId);
      if (!s || !nuovo) { errors.push('Seduta o esercizio da aggiungere non trovati.'); continue; }
      if (s.exercises.some((x) => x.exerciseId === nuovo.id)) { errors.push('L\'esercizio c\'è già nella seduta.'); continue; }
      const pe = newPrescription(nuovo);
      if (Number.isInteger(v.sets) && v.sets >= 1) pe.sets = v.sets;
      if (v.posizione && pe.tenuta) pe.tenuta = { ...pe.tenuta, posizione: v.posizione };
      let i = s.exercises.findIndex((x) => x.id === v.dopoPeId);
      i = i < 0 ? s.exercises.length : i + 1;
      while (s.exercises[i]?.abbinato) i++;
      s.exercises.splice(i, 0, pe);
      registro.push({ id: uid('chg'), at: now, tipo: 'aggiungi', sessionId: s.id, peId: pe.id, da: '—', a: nuovo.name, daId: nuovo.id, aId: nuovo.id, ruolo: ruoloDi(nuovo), motivoId: v.motivoId, motivo: String(v.motivo || '').trim() });
      continue;
    }
    const s = sessions.find((x) => x.exercises.some((pe) => pe.id === v.peId));
    const pe = s?.exercises.find((x) => x.id === v.peId);
    if (!pe) { errors.push('Prescrizione non trovata nella scheda.'); continue; }
    if (v.tipo === 'togli') {
      if (s.exercises.length === 1) { errors.push('È l\'unico esercizio della seduta: togliendolo resterebbe vuota.'); continue; }
      registro.push({ ...voce(s, pe, v), da: exMap.get(pe.exerciseId)?.name || pe.exerciseId, a: '—' });
      const i = s.exercises.indexOf(pe);
      // il compagno di superset che resta si fa da solo: non si abbina per caso a quello sopra
      if (!pe.abbinato && s.exercises[i + 1]?.abbinato) s.exercises[i + 1] = { ...s.exercises[i + 1], abbinato: false };
      s.exercises.splice(i, 1);
      continue;
    }
    if (v.tipo === 'sostituisci') {
      const nuovo = exMap.get(v.aExerciseId);
      if (!nuovo) { errors.push('Esercizio sostitutivo sconosciuto.'); continue; }
      const vecchioEx = exMap.get(pe.exerciseId);
      registro.push({ id: uid('chg'), at: now, tipo: 'sostituisci', sessionId: s.id, peId: pe.id, da: vecchioEx?.name || pe.exerciseId, a: nuovo.name, daId: pe.exerciseId, aId: nuovo.id, ruolo: pe.ruolo || ruoloDi(vecchioEx), motivoId: v.motivoId, motivo: v.motivo.trim() });
      const dopo = conAltroEsercizio(pe, vecchioEx, nuovo);
      for (const k of Object.keys(pe)) if (!(k in dopo)) delete pe[k];
      Object.assign(pe, dopo);
    } else if (v.tipo === 'serie') {
      const a = Math.max(1, Math.min(20, pe.sets + v.delta));
      if (a === pe.sets) continue;
      registro.push({ id: uid('chg'), at: now, tipo: 'serie', sessionId: s.id, peId: pe.id, da: String(pe.sets), a: String(a), daId: pe.exerciseId, aId: pe.exerciseId, ruolo: pe.ruolo || ruoloDi(exMap.get(pe.exerciseId)), motivoId: v.motivoId, motivo: v.motivo.trim() });
      const dopo = conSerie(pe, a);
      if (!dopo.leggere) delete pe.leggere;
      Object.assign(pe, dopo);
    } else if (v.tipo === 'ripetizioni') {
      if (!(Number.isInteger(v.repsMin) && Number.isInteger(v.repsMax) && v.repsMin >= 1 && v.repsMin <= v.repsMax) || pe.repsMin == null) { errors.push('Fascia di ripetizioni non valida.'); continue; }
      const fascia = (a, b) => (a === b ? String(a) : `${a}–${b}`);
      if (pe.repsMin === v.repsMin && pe.repsMax === v.repsMax) continue;
      registro.push({ id: uid('chg'), at: now, tipo: 'ripetizioni', sessionId: s.id, peId: pe.id, da: fascia(pe.repsMin, pe.repsMax ?? pe.repsMin), a: fascia(v.repsMin, v.repsMax), daId: pe.exerciseId, aId: pe.exerciseId, ruolo: pe.ruolo || ruoloDi(exMap.get(pe.exerciseId)), motivoId: v.motivoId, motivo: v.motivo.trim() });
      pe.repsMin = v.repsMin; pe.repsMax = v.repsMax;
      // le serie leggere erano pensate per la fascia di prima: senza una regola certa si tolgono, le serie totali restano
      if (pe.leggere) { delete pe.leggere; }
    } else if (v.tipo === 'recupero') {
      if (!(Number.isInteger(v.restSec) && v.restSec >= 0 && v.restSec <= p('variazione.recuperoMaxSec'))) { errors.push('Recupero non valido.'); continue; }
      if (v.restSec === pe.restSec) continue;
      registro.push({ ...voce(s, pe, v), da: pe.restSec == null ? '—' : String(pe.restSec), a: String(v.restSec) });
      pe.restSec = v.restSec;
    } else if (v.tipo === 'sforzo') {
      if (!(v.rpe > 0 && v.rpe <= p('variazione.rpeMax')) || pe.rpe == null) { errors.push('Sforzo non valido.'); continue; }
      if (v.rpe === pe.rpe) continue;
      registro.push({ ...voce(s, pe, v), da: String(pe.rpe), a: String(v.rpe) });
      pe.rpe = v.rpe;
    } else if (v.tipo === 'ordine') {
      const i = s.exercises.indexOf(pe);
      const j = i + v.delta;
      if (!Number.isInteger(v.delta) || !v.delta || j < 0 || j >= s.exercises.length) { errors.push('Posizione non valida nella seduta.'); continue; }
      registro.push({ ...voce(s, pe, v), da: String(i + 1), a: String(j + 1) });
      s.exercises.splice(j, 0, ...s.exercises.splice(i, 1));
    } else if (v.tipo === 'sposta') {
      const verso = sessions.find((x) => x.id === v.aSessionId);
      if (!verso || verso === s) { errors.push('Seduta di arrivo non valida.'); continue; }
      if (s.exercises.length === 1) { errors.push('È l\'unico esercizio della seduta: spostandolo resterebbe vuota.'); continue; }
      if (verso.exercises.some((x) => x.exerciseId === pe.exerciseId)) { errors.push('L\'esercizio c\'è già nella seduta di arrivo.'); continue; }
      registro.push({ ...voce(s, pe, v), da: s.name, a: verso.name });
      s.exercises = s.exercises.filter((x) => x !== pe);
      const { abbinato, ...solo } = pe;
      verso.exercises.push(solo);
    } else errors.push('Tipo di variazione sconosciuto.');
  }
  variazioni.forEach((v, i) => { if (v.stagione) for (const c of registro.slice(inizi[i], inizi[i + 1])) c.stagione = v.stagione; }); // core/adattaFase.js
  // un esercizio sostituito (o il suo vicino) può non essere più abbinabile: il superset si scioglie, ma lo si dice
  const supersetSciolti = [];
  for (const s of sessions) {
    const n = normalizza(s.exercises, exMap);
    if (n.rimossi.length) { s.exercises = n.exercises; for (const r of n.rimossi) supersetSciolti.push({ sessionId: s.id, exerciseId: r.exerciseId, motivo: r.motivo }); }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)], sessions, changeLog: registro, supersetSciolti };
}

// Una variazione del registro in parole («Back squat, recupero: 2′ → 3′»), uguale in tutte le schermate.
const minutiTesto = (x) => { const n = Number(x); return Number.isFinite(n) && x !== '—' ? `${Math.floor(n / 60)}′${n % 60 ? String(n % 60).padStart(2, '0') : ''}` : x; };
export function testoVariazione(c, exMap) {
  const nome = exMap?.get(c.daId)?.name || 'Esercizio';
  if (c.tipo === 'aggiungi') return `Aggiunto ${c.a}`;
  if (c.tipo === 'togli') return `Tolto ${c.da}`;
  if (c.tipo === 'serie') return `${nome}, serie: ${c.da} → ${c.a}`;
  if (c.tipo === 'ripetizioni') return `${nome}, ripetizioni: ${c.da} → ${c.a}`;
  if (c.tipo === 'sforzo') return `${nome}, RPE obiettivo: ${c.da} → ${c.a}`;
  if (c.tipo === 'recupero') return `${nome}, recupero: ${minutiTesto(c.da)} → ${minutiTesto(c.a)}`;
  if (c.tipo === 'ordine') return `${nome}, posto nella seduta: ${c.da} → ${c.a}`;
  if (c.tipo === 'sposta') return `${nome}: da ${c.da} a ${c.a}`;
  return `${c.da} → ${c.a}`;
}
