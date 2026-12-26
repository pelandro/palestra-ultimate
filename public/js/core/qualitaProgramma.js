// Controllo di qualità dell'intera scheda. Sono SEGNALAZIONI, non divieti: la scheda resta dell'utente, che può ignorarne
// una scrivendo il motivo (si salva sulla scheda, `controlliIgnorati`, e si può ripristinare).
//
// Ogni controllo: {id, livello, area, testo, perche, affidabilita, soluzione, voluto?}
//  livello      importante (la scheda così non si può fare: per esempio manca l'attrezzatura), avviso (probabile problema),
//               suggerimento (da valutare: spesso può essere voluto)
//  area         di che cosa parla (AREE)
//  perche       la ragione, con la fonte quando c'è
//  affidabilita da dove viene la regola: «documento di partenza (MBx)», «scelta applicata» o «calcolo» (un fatto della scheda)
//  soluzione    che cosa si può fare in concreto
//  voluto       quando lo squilibrio può essere una scelta (per esempio una scheda solo per la parte alta): lo si dice
// Dati puri.
import { righePreviste } from './calc.js';
import { attrezzaturaPerScheda } from './elenco.js';
import { normalizza } from './superset.js';
import { controlliVolume, volumePrevisto } from './volume.js';
import { p, provenienza } from './parametri.js';
import { ruoloDi } from './catalog.js';
import { qualitaDi } from './qualitaAtletiche.js';
import { PRIORITA, giaFattoAltrove, prioritaAltrove } from './profile.js';
import { livelloAtleta } from './prescrizione.js';
import { orePrimaGara } from './fase.js';
import { durataSeduta, proposteRiduzione } from './durata.js';
import { alternativeTipizzate } from './alternative.js';
import { GIORNI_NOMI } from './dates.js';
import { sportDiCampo, SPORT_DA_TESTO, contesto, volumeRiferimento, nomeMuscolo } from './obiettivi.js';
import { volumeFrazionario } from './muscoli.js';
import { direzioneDi } from './identita.js';

export const LIVELLI_CONTROLLO = { importante: 'Importante', avviso: 'Avviso', suggerimento: 'Suggerimento' };
export const AREE = {
  tempo: 'Tempo e giorni', attrezzatura: 'Attrezzatura', ordine: 'Ordine nella seduta', volume: 'Volume', equilibrio: 'Equilibrio',
  priorita: 'Priorità', calendario: 'Campo e partite', livello: 'Livello tecnico', copertura: 'Capacità allenate', superset: 'Superset', scelte: 'Scelte personali',
};
const GAMBE = new Set(['quadricipiti', 'glutei', 'ischiocrurali', 'adduttori', 'polpacci']);
const ORDINE_LIVELLI = ['importante', 'avviso', 'suggerimento'];
const CALCOLO = 'calcolo sulla scheda';

// Somma solo i tempi quantificabili: lavoro a tempo e recuperi espliciti tra serie (il limite più basso possibile).
export function tempoMinimoSeduta(seduta, exMap) {
  const { exercises } = normalizza(seduta.exercises, exMap);
  const dati = exercises.map((pe) => {
    const ex = exMap.get(pe.exerciseId);
    if (!ex) return { serie: 0, lavoro: 0, recupero: 0 };
    const righe = righePreviste(pe, ex.laterality);
    const serie = pe.perLato && ex.laterality === 'unilaterale' ? pe.sets : righe;
    const aTempo = ex.measure === 'time' || ex.measure === 'kg_time';
    return { serie, lavoro: aTempo ? righe * (pe.durationMin ?? pe.durationMax ?? 0) : 0, recupero: pe.restSec ?? 0 };
  });
  let secondi = dati.reduce((somma, x) => somma + x.lavoro, 0);
  for (let i = 0; i < dati.length; i++) {
    const a = dati[i];
    const b = exercises[i + 1]?.abbinato ? dati[i + 1] : null;
    if (!b) {
      secondi += Math.max(0, a.serie - 1) * a.recupero;
      continue;
    }
    const comuni = Math.min(a.serie, b.serie);
    const rimaste = Math.abs(a.serie - b.serie);
    const recuperiComuni = rimaste ? comuni : Math.max(0, comuni - 1);
    secondi += recuperiComuni * Math.max(a.recupero, b.recupero);
    secondi += Math.max(0, rimaste - 1) * (a.serie > b.serie ? a.recupero : b.recupero);
    i++;
  }
  return secondi;
}

// I controlli del volume (core/volume.js) nel formato completo: livello, area, affidabilità e soluzione.
const DA_VOLUME = {
  simili: { area: 'volume', fonte: 'volume.similiSeduta', soluzione: 'Tieni uno o due esercizi di quel movimento e, se vuoi varietà, scegli tra «Stessa capacità» nel catalogo.' },
  plio: { area: 'volume', fonte: 'volume.contattiPlioSeduta', soluzione: 'Riduci serie o ripetizioni dei salti, oppure distribuiscili su due sedute.' },
  'plio-settimana': { area: 'volume', fonte: 'plio.contattiTettoSettimana', soluzione: 'Riduci serie o ripetizioni dei salti.' },
  'plio-salita': { area: 'volume', fonte: 'plio.passoMassimoPct', soluzione: 'Parti con meno serie di salti e aumentale dopo qualche settimana.' },
  ordine: { area: 'ordine', affidabilita: 'documento di partenza (MB8)', soluzione: 'Sposta i salti all\'inizio, dopo il riscaldamento e prima della forza principale.' },
  poche: { area: 'volume', fonte: 'volume.serieMinPrincipale', soluzione: 'Se lo scopo è la forza, porta l\'esercizio a 2–3 serie.' },
  molte: { area: 'volume', fonte: 'volume.serieMaxPrincipale', soluzione: 'Valuta 3–4 serie; se vuoi più volume, aggiungilo con un esercizio complementare o un\'altra seduta.' },
  superset: { area: 'superset', affidabilita: 'scelta applicata', soluzione: 'Si farà un esercizio alla volta. Per un superset abbina esercizi compatibili (per esempio una spinta e una tirata).' },
  copertura: { area: 'copertura', affidabilita: 'documento di partenza (MB4, MB11)', soluzione: 'Aggiungi un esercizio per ogni capacità mancante, se la scheda è per l\'Ultimate.', voluto: 'Se la scheda ha un altro scopo, può essere voluto.' },
  salto: { area: 'volume', fonte: 'volume.saltoSettimana', soluzione: 'Se non è voluto, riporta le serie vicine a quelle delle settimane precedenti e sali più gradualmente.' },
};
const LIVELLO_VECCHIO = { attenzione: 'avviso', info: 'suggerimento' };

function arricchisci(c) {
  const tipo = String(c.id || '').split(':')[0];
  const d = DA_VOLUME[tipo] || {};
  return { ...c, livello: LIVELLO_VECCHIO[c.livello] || c.livello, area: d.area || c.area || 'volume', affidabilita: d.affidabilita || (d.fonte ? provenienza(d.fonte) : CALCOLO), soluzione: d.soluzione || '', ...(d.voluto ? { voluto: d.voluto } : {}) };
}

const gambePesanti = (s, exMap) => (s.exercises || []).some((pe) => { const ex = exMap.get(pe.exerciseId); return ex?.gruppo === 'gambe' && ex.categoria === 'forza' && (pe.ruolo || ruoloDi(ex)) === 'principale'; });
const esplosiva = (s, exMap) => (s.exercises || []).some((pe) => { const ex = exMap.get(pe.exerciseId); return ex && (ex.categoria === 'pliometria' || ex.categoria === 'potenza'); });
const giornoPrima = (d, n = 1) => ((d - 1 - n + 7 * 4) % 7) + 1; // giorni da 1 (lunedì) a 7 (domenica)
const nomiGiorni = (ds) => ds.map((d) => GIORNI_NOMI[d - 1]).join(', ');

// Giorni con gambe pesanti anche il giorno prima.
function gambeDiFila(sessions, exMap) {
  const giorni = [...new Set(sessions.filter((s) => gambePesanti(s, exMap)).flatMap((s) => s.weekdays || []))].sort((a, b) => a - b);
  return giorni.filter((d) => giorni.includes(giornoPrima(d)));
}

// Sedute, campo, partite e giorni consecutivi: solo ciò che dipende dai giorni della settimana.
export function controlliCalendario({ sessions, exMap, profile = {} }) {
  const out = [];
  const add = (c) => out.push(c);
  const campo = new Set(profile.giorniCampo || []);
  const partite = new Set(profile.giorniPartita || []);
  const giorniDistanza = Math.ceil(orePrimaGara(livelloAtleta(profile) === 'principiante') / 24);
  for (const s of sessions) {
    const pesante = gambePesanti(s, exMap);
    const espl = esplosiva(s, exMap);
    const salti = (s.exercises || []).some((pe) => exMap.get(pe.exerciseId)?.categoria === 'pliometria');
    for (const d of s.weekdays || []) {
      if ((pesante || espl) && partite.has(d)) add({ id: `partita-stesso:${s.id}:${d}`, livello: 'avviso', area: 'calendario', testo: `«${s.name}» (${pesante ? 'gambe pesanti' : 'salti o potenza'}) cade il ${GIORNI_NOMI[d - 1]}, giorno abituale di partita.`, perche: 'Tra forza o potenza e una partita i tecnici lasciano di solito almeno 48 ore.', affidabilita: provenienza('qualita.orePrimaGara'), soluzione: `Sposta la seduta ad almeno ${giorniDistanza} giorni dalla partita.` });
      else if ((pesante || salti) && [...Array(giorniDistanza - 1)].some((_, i) => partite.has(((d + i) % 7) + 1))) add({ id: `partita-prima:${s.id}:${d}`, livello: 'avviso', area: 'calendario', testo: `«${s.name}» (${pesante ? 'gambe pesanti' : 'salti'}) il ${GIORNI_NOMI[d - 1]}, a meno di ${orePrimaGara(livelloAtleta(profile) === 'principiante')} ore da una partita abituale.`, perche: 'Il recupero di 48 ore tra forza o potenza e gara è il più usato dai tecnici (indicazione pratica, non una soglia sperimentale); con poca esperienza se ne lasciano di più.', affidabilita: provenienza('qualita.orePrimaGara'), soluzione: 'Sposta la seduta prima nella settimana, o alleggerisci gambe e salti in quella seduta.' });
      if ((pesante || espl) && campo.has(d)) add({ id: `campo-stesso:${s.id}:${d}`, livello: 'suggerimento', area: 'calendario', testo: `«${s.name}» e l'allenamento di Ultimate nello stesso giorno (${GIORNI_NOMI[d - 1]}).`, perche: 'Nello studio l\'allenamento di resistenza nella stessa seduta attenuava la forza esplosiva; con almeno 3 ore di distanza l\'effetto non era significativo. Il campo non equivale all\'aerobico studiato.', affidabilita: provenienza('qualita.oreDistanzaCampo'), soluzione: `Se possibile separa palestra e campo di almeno ${p('qualita.oreDistanzaCampo')} ore, o metti la seduta in un altro giorno.`, voluto: 'Concentrare il lavoro nello stesso giorno lascia altri giorni liberi per recuperare: può essere una scelta.' });
      if (pesante && campo.has((d % 7) + 1) && !partite.has((d % 7) + 1)) add({ id: `campo-prima:${s.id}:${d}`, livello: 'suggerimento', area: 'calendario', testo: `«${s.name}» (gambe pesanti) il giorno prima dell'allenamento di Ultimate.`, perche: 'Le gambe possono arrivare stanche al campo, dove si corre, si salta e si frena.', affidabilita: 'scelta applicata', soluzione: 'Se al campo vuoi essere fresco, sposta la seduta o mettila dopo il campo.', voluto: 'Se il campo di quel giorno è leggero, va bene così.' });
    }
  }
  const consecutivi = gambeDiFila(sessions, exMap);
  if (consecutivi.length) add({ id: 'gambe-consecutive', livello: 'suggerimento', area: 'calendario', testo: `Gambe pesanti in giorni consecutivi (${nomiGiorni(consecutivi.map((d) => giornoPrima(d)).concat(consecutivi).filter((x, i, a) => a.indexOf(x) === i).sort((a, b) => a - b))}).`, perche: 'Due sedute pesanti per le gambe di fila lasciano poco recupero tra l\'una e l\'altra.', affidabilita: 'scelta applicata', soluzione: 'Separa le sedute di gambe con almeno un giorno, o alterna gambe pesanti e parte alta.', voluto: 'Con sedute leggere o di tecnica può essere voluto.' });
  return out;
}

// `version`: {sessions}. `profile`: profilo (anche vuoto). `settimane`: volumeSettimane per il confronto con lo storico.
// `ignorati`: [{id, motivo, at}] della scheda: i controlli ignorati restano nell'elenco con `ignorato` (la schermata li
// mostra a parte, con il motivo e la possibilità di ripristinarli).
// `sostenuto`: volume abituale (core/sostenuto.js, facoltativo). `misure`: come in obiettivi.js (oggi, gare), per la fase; `misure.ritmo` corregge le durate.
// `riferimento`: volume di riferimento già calcolato (creazione guidata); altrimenti si ricava dal profilo, se l'obiettivo c'è.
// `sportInSalita`: il carico fuori palestra è più alto del solito (core/fase.js).
export function controlliProgramma({ version, exMap, profile = {}, settimane = [], ignorati = [], recuperoPredefinito, sostenuto = null, misure = {}, riferimento = null, sportInSalita = false } = {}) {
  const out = [];
  const add = (c) => out.push(c);
  const sessions = (version?.sessions || []).filter((s) => s);
  const nome = (id) => exMap.get(id)?.name || id;
  const giorni = new Set(sessions.flatMap((s) => s.weekdays || []));
  const disponibili = profile.giorniSettimana === '' ? null : Number(profile.giorniSettimana ?? NaN);
  const minuti = Number(profile.minutiSeduta);
  const ritmo = misure.ritmo || 1; // i tempi della persona (core/ritmo.js)
  const priorita = (profile.priorita || []).filter((k) => k in PRIORITA);
  const evitati = new Set(profile.eserciziEvitati || []);
  const altrove = Array.isArray(profile.fattoAltrove) ? profile.fattoAltrove : []; // sprint in campo, mobilità e riscaldamento: già fatti
  const servite = prioritaAltrove(profile); // priorità che si allenano fuori dalla palestra
  const tutti = [...exMap.values()];

  // ---- tempo e giorni
  const rotazioni = sessions.filter((s) => !s.weekdays?.length).length;
  if (Number.isInteger(disponibili) && disponibili >= 0 && giorni.size > disponibili) add({
    id: 'giorni', livello: 'avviso', area: 'tempo', testo: `La scheda usa ${giorni.size} giorni diversi, ma ne hai indicati ${disponibili} a settimana.`,
    perche: 'Una scheda che non sta nella settimana porta a saltare sedute, e le sedute saltate non si recuperano.', affidabilita: CALCOLO,
    soluzione: disponibili > 0 ? `Riduci a ${disponibili} sedute (unisci le più brevi) o aggiorna i giorni disponibili nel profilo.` : 'Aggiorna i giorni disponibili nel profilo.',
  });
  if (rotazioni) add({
    id: 'senza-giorno', livello: 'suggerimento', area: 'tempo', testo: 'Alcune sedute non hanno un giorno assegnato.',
    perche: 'Puoi ruotarle liberamente. Il calendario, la disponibilità e i controlli su campo e partite considerano soltanto i giorni fissati.', affidabilita: CALCOLO,
    soluzione: 'Se hai giorni fissi, assegnali nell\'editor: così l\'app può controllare campo, partite e giorni consecutivi.',
  });

  // ---- per seduta: attrezzatura, esercizi da evitare, livello, ordine, durata
  const esperto = livelloAtleta(profile);
  for (const s of sessions) {
    const visti = new Set();
    const voci = (s.exercises || []).map((pe) => ({ pe, ex: exMap.get(pe.exerciseId) }));
    for (const { pe, ex } of voci) {
      const n = ex?.name || pe.exerciseId;
      if (visti.has(pe.exerciseId)) add({ id: `doppio:${s.id}:${pe.exerciseId}`, livello: 'suggerimento', area: 'volume', testo: `«${s.name}»: ${n} compare più volte.`, perche: 'Può essere voluto (per esempio con carichi diversi), ma spesso è una ripetizione per errore.', affidabilita: CALCOLO, soluzione: 'Se non è voluto, togli la seconda voce o aggiungi serie alla prima.' });
      visti.add(pe.exerciseId);
      if (!ex) continue;
      if (attrezzaturaPerScheda(ex, profile.attrezzatura) === 'manca') {
        const alt = alternativeTipizzate(ex, tutti, { attrezzi: profile.attrezzatura, evita: [...evitati] }).find((g) => g.tipo === 'attrezzatura');
        add({ id: `attrezzi:${s.id}:${pe.exerciseId}`, livello: 'importante', area: 'attrezzatura', testo: `«${s.name}»: per ${n} manca l'attrezzatura indicata nel profilo.`, perche: 'Con l\'attrezzatura che hai indicato questo esercizio non si può fare.', affidabilita: CALCOLO,
          soluzione: alt?.esercizi.length ? `Sostituiscilo, per esempio con ${alt.esercizi.slice(0, 3).map((e) => e.name).join(', ')}; oppure aggiorna l'attrezzatura nel profilo.` : 'Scegli un esercizio con lo stesso scopo che puoi fare, o aggiorna l\'attrezzatura nel profilo.' });
      }
      if (evitati.has(pe.exerciseId)) {
        const alt = alternativeTipizzate(ex, tutti, { attrezzi: profile.attrezzatura, evita: [...evitati], max: 3 }).filter((g) => g.tipo !== 'progressione').flatMap((g) => g.esercizi).slice(0, 3);
        add({ id: `evitato:${s.id}:${pe.exerciseId}`, livello: 'avviso', area: 'scelte', testo: `«${s.name}»: ${n} è tra gli esercizi che hai scelto di evitare.`, perche: 'Lo hai indicato nel profilo.', affidabilita: CALCOLO,
          soluzione: alt.length ? `Valuta ${alt.map((e) => e.name).join(', ')}.` : 'Scegli un esercizio con lo stesso scopo.', voluto: 'Se ora lo vuoi fare, ignora pure la segnalazione o toglilo dagli esercizi da evitare.' });
      }
      if (giaFattoAltrove(ex, altrove)) add({ id: `altrove:${s.id}:${pe.exerciseId}`, livello: 'suggerimento', area: 'scelte', testo: `«${s.name}»: ${n} è un lavoro che hai detto di fare già altrove.`, perche: 'Lo hai indicato nel profilo (sprint in campo, mobilità e riscaldamento per conto tuo): qui occupa tempo senza aggiungere nulla.', affidabilita: CALCOLO,
        soluzione: 'Puoi toglierlo e usare quel tempo per altro.', voluto: 'Se vuoi farlo anche in palestra, ignora la segnalazione.' });
      if (esperto === 'principiante' && (ex.level || 1) >= p('prescrizione.livelloAvanzato')) {
        const piuFacili = (ex.regress || []).map(nome);
        add({ id: `livello:${s.id}:${pe.exerciseId}`, livello: 'suggerimento', area: 'livello', testo: `«${s.name}»: ${n} è un esercizio avanzato e l'esperienza indicata è breve.`, perche: 'Gli esercizi avanzati chiedono una tecnica già sicura; con poca esperienza una versione più semplice dà lo stesso stimolo con meno rischio di errori.', affidabilita: provenienza('prescrizione.livelloAvanzato'),
          soluzione: piuFacili.length ? `Parti da ${piuFacili.join(' o ')} e passa a ${n} quando la tecnica è sicura.` : 'Parti con carichi leggeri e chiedi un controllo della tecnica.', voluto: 'Se lo sai già eseguire bene, ignoralo.' });
      }
    }
    // core o condizionamento affaticanti prima della forza principale
    const iForza = voci.findIndex(({ pe, ex }) => ex && ex.categoria === 'forza' && (pe.ruolo || ruoloDi(ex)) === 'principale');
    const prima = iForza > 0 ? voci.slice(0, iForza).filter(({ ex }) => ex && (ex.categoria === 'condizionamento' || (ex.categoria === 'core' && (ex.level || 1) > 1))) : [];
    if (prima.length) add({ id: `ordine-core:${s.id}`, livello: 'suggerimento', area: 'ordine', testo: `«${s.name}»: ${prima.map(({ ex }) => ex.name).join(', ')} prima della forza principale.`, perche: 'La sequenza del documento di partenza mette core e condizionamento dopo potenza e forza: un tronco già stanco sostiene peggio i carichi alti.', affidabilita: 'documento di partenza (MB16)', soluzione: 'Sposta core e condizionamento dopo la forza principale.' });
    // durata stimata
    if (minuti > 0 && voci.some((v) => v.ex)) {
      const d = durataSeduta(s, exMap, { recuperoPredefinito, ritmo });
      if (d.secondi > minuti * 60) {
        const rid = proposteRiduzione(s, exMap, { minuti, priorita, recuperoPredefinito, ritmo });
        const soluzione = rid.proposte.slice(0, 3).map(({ testo, risparmioSec }) => {
          if (!risparmioSec) return testo;
          const min = Math.round(risparmioSec / 60);
          return `${testo} Risparmi circa ${min ? `${min} min` : `${risparmioSec} secondi`}.`;
        }).join(' ');
        add({ id: `durata:${s.id}`, livello: 'avviso', area: 'tempo', testo: `«${s.name}»: durata stimata circa ${d.minuti} minuti, oltre i ${minuti} minuti disponibili.`, perche: 'La stima comprende riscaldamento, lavoro, recuperi e cambi di esercizio, con tempi medi: è indicativa.', affidabilita: provenienza('durata.secondiRipetizione'),
          soluzione: soluzione || 'Riduci serie o esercizi complementari.' });
      }
    }
  }

  // ---- equilibrio della settimana tipo (serie previste per movimento)
  const vol = volumePrevisto({ sessions }, exMap).pattern || {};
  const confronto = (id, aN, a, bN, b, perche) => {
    if (a + b < p('qualita.squilibrioMinSerie')) return;
    const [maggiore, minore, nM, nm] = a >= b ? [a, b, aN, bN] : [b, a, bN, aN];
    if (maggiore > Math.max(minore, 0.5) * p('qualita.squilibrioRapporto')) add({ id, livello: 'suggerimento', area: 'equilibrio', testo: `Serie di ${nM} (${maggiore}) molto più numerose di quelle di ${nm} (${minore}) nella settimana.`, perche, affidabilita: provenienza('qualita.squilibrioRapporto'),
      soluzione: `Se non è voluto, aggiungi qualche serie di ${nm} o toglile a ${nM}.`, voluto: 'Uno squilibrio può essere voluto (per esempio per una priorità o una limitazione): in quel caso ignoralo con il motivo.' });
  };
  const r1 = (x) => Math.round((x || 0) * 10) / 10;
  confronto('equilibrio:spinta-tirata', 'spinta', r1(vol.push), 'tirata', r1(vol.pull), 'Spinta e tirata per la parte alta del corpo sono di solito bilanciate; un forte squilibrio dovrebbe essere una scelta, non una dimenticanza.');
  confronto('equilibrio:ginocchio-anca', 'squat e affondi', r1((vol.squat || 0) + (vol.lunge || 0)), 'stacchi e anca', r1(vol.hinge), 'Esercizi dominanti di ginocchio e di anca allenano catene muscolari diverse (quadricipiti; glutei e ischiocrurali): entrambe servono a correre, saltare e frenare.');

  // ---- priorità
  const sedutePer = (k) => sessions.filter((s) => (s.exercises || []).some((pe) => qualitaDi(exMap.get(pe.exerciseId)).has(k))).length;
  for (const k of priorita) {
    if (servite.has(k)) continue; // allenata fuori dalla palestra: non si cerca un esercizio qui
    const n = sedutePer(k);
    if (!n) {
      const esempi = tutti.filter((e) => !e.archived && e.ambito === 'ultimate' && qualitaDi(e).has(k) && !evitati.has(e.id) && attrezzaturaPerScheda(e, profile.attrezzatura) !== 'manca' && (e.level || 1) <= (esperto === 'principiante' ? 1 : 2)).slice(0, 3);
      add({ id: `priorita:${k}`, livello: 'avviso', area: 'priorita', testo: `«${PRIORITA[k]}» è tra le tue priorità, ma nessun esercizio della scheda la allena.`, perche: 'Le priorità del profilo dicono dove mettere più lavoro.', affidabilita: CALCOLO,
        soluzione: esempi.length ? `Aggiungi per esempio ${esempi.map((e) => e.name).join(', ')}.` : 'Aggiungi un esercizio che la alleni.' });
    } else if (k === 'forza' && n < p('qualita.frequenzaForza') && sessions.length >= p('qualita.frequenzaForza')) {
      add({ id: 'priorita:forza-frequenza', livello: 'avviso', area: 'priorita', testo: `La forza è una tua priorità, ma la allena solo ${n} seduta su ${sessions.length}.`, perche: 'Per la forza la position stand ACSM 2026 indica almeno 2 sedute a settimana (adulti sani).', affidabilita: provenienza('qualita.frequenzaForza'), soluzione: 'Metti un esercizio di forza principale in almeno due sedute.' });
    }
  }

  // ---- forza delle gambe con più sedute: almeno due esposizioni a settimana, una dominante di ginocchio e una d'anca (per chi gioca
  // o ha la forza come obiettivo o priorità). Le due esposizioni vengono da MB32; dividerle tra ginocchio e anca è una scelta dell'app.
  if (sessions.length >= p('qualita.seduteGambe') && (sportDiCampo(SPORT_DA_TESTO[profile.sport]) || priorita.includes('forza') || profile.obiettivoPrimario === 'forza')) {
    const gambe = (s, tipi) => (s.exercises || []).some((pe) => { const ex = exMap.get(pe.exerciseId); return ex?.categoria === 'forza' && ex.gruppo === 'gambe' && tipi.includes(ex.pattern); });
    const conGinocchio = sessions.some((s) => gambe(s, ['squat', 'lunge']));
    const conAnca = sessions.some((s) => gambe(s, ['hinge']));
    const volte = sessions.filter((s) => gambe(s, ['squat', 'lunge', 'hinge'])).length;
    const manca = [!conGinocchio ? 'una dominante di ginocchio (squat o affondi)' : null, !conAnca ? 'una dominante d\'anca (stacco o stacco rumeno)' : null].filter(Boolean);
    if (manca.length || volte < p('qualita.frequenzaForza')) add({ id: 'gambe-frequenza', livello: 'suggerimento', area: 'equilibrio',
      testo: manca.length ? `Nella settimana manca la forza per le gambe ${manca.join(' e ')}.` : `La forza per le gambe compare in ${volte} seduta sola.`,
      perche: 'Per la forza servono almeno 2 esposizioni a settimana (ACSM 2026); alternare ginocchio e anca copre catene muscolari diverse.',
      affidabilita: provenienza('qualita.seduteGambe'), soluzione: 'Metti la forza per le gambe in almeno due sedute: una con squat o affondi, una con stacco o stacco rumeno.' });
  }

  // ---- prevenzione: continuità settimanale per ischiocrurali e adduttori
  const haPrev = sessions.some((s) => (s.exercises || []).some((pe) => exMap.get(pe.exerciseId)?.categoria === 'prevenzione'));
  const haIschiAdd = sessions.some((s) => (s.exercises || []).some((pe) => ['hamstring', 'adductor'].includes(exMap.get(pe.exerciseId)?.pattern)));
  if (sessions.length && haPrev && !haIschiAdd) add({ id: 'prevenzione-settimana', livello: 'suggerimento', area: 'copertura', testo: 'Nella scheda non c\'è un lavoro per ischiocrurali o adduttori.', perche: 'I programmi con il Nordic e con il Copenhagen adduction hanno ridotto i problemi a ischiocrurali e inguine in altri sport, con almeno una seduta a settimana in stagione (non sono studi sull\'Ultimate).', affidabilita: provenienza('qualita.prevenzioneSettimana'), soluzione: 'Aggiungi Nordic hamstring curl o Copenhagen adduction (o una loro versione più facile) in almeno una seduta.' });

  // ---- campo e partite (giorni abituali del profilo) e giorni consecutivi
  out.push(...controlliCalendario({ sessions, exMap, profile }));
  const consecutivi = gambeDiFila(sessions, exMap);

  // ---- muscoli dell'obiettivo: molto sotto il riferimento, e se il volume che manca potrebbe entrare nel tempo indicato
  const rif = riferimento || (profile.obiettivoPrimario ? volumeRiferimento(contesto(profile, {}, { ...misure, sostenuto })) : null);
  const muscoli = volumeFrazionario({ sessions }, exMap).muscoli;
  if (rif && sessions.some((s) => s.exercises?.length)) {
    const righe = Object.entries(rif).map(([m, r]) => ({ m, nome: nomeMuscolo(m).toLowerCase(), ha: muscoli[m] || 0, vuole: r.min }));
    const scoperti = righe.filter((x) => x.ha < x.vuole * p('qualita.coperturaPct') / 100);
    const num = (n) => String(r1(n)).replace('.', ',');
    if (scoperti.length) add({ id: `copertura-muscoli:${scoperti.map((x) => x.m).sort().join('+')}`, livello: 'avviso', area: 'copertura',
      testo: `Poco lavoro per ${scoperti.map((x) => `${x.nome} (${num(x.ha)} serie su ${num(x.vuole)})`).join(', ')}.`,
      perche: 'Sono muscoli del tuo obiettivo e nella settimana hanno meno della metà delle serie di riferimento (quelle in cui lavorano solo in parte contano metà).', affidabilita: provenienza('qualita.coperturaPct'),
      soluzione: 'Aggiungi un esercizio che li alleni direttamente, oppure togli serie a un muscolo già coperto.', voluto: 'Se hai scelto di dare la precedenza ad altro, ignoralo con il motivo.' });
    const manca = righe.reduce((t, x) => t + Math.max(0, x.vuole - x.ha), 0);
    if (minuti > 0 && manca > 0) {
      const liberi = sessions.reduce((t, s) => t + Math.max(0, minuti * 60 - durataSeduta(s, exMap, { recuperoPredefinito, ritmo }).secondi), 0);
      if (manca * p('qualita.secondiSerie') > liberi) add({ id: 'obiettivo-tempo', livello: 'suggerimento', area: 'tempo',
        testo: `Con ${sessions.length} ${sessions.length === 1 ? 'seduta' : 'sedute'} da ${minuti} minuti il volume di riferimento non ci sta per tutti i muscoli.`,
        perche: `Mancano circa ${num(manca)} serie a settimana e il tempo libero nelle sedute non basta: ${righe.filter((x) => x.ha < x.vuole).map((x) => `${x.nome} ${num(x.ha)} su ${num(x.vuole)}`).join(', ')}.`, affidabilita: provenienza('qualita.secondiSerie'),
        soluzione: 'Si può accettare (anche meno serie danno risultati), allungare le sedute, aggiungerne una o restringere l\'obiettivo a meno muscoli.', voluto: 'Il riferimento è un orientamento: una scheda più corta che si riesce a fare va bene.' });
    }
  }
  // ---- rispetto a ciò che fai di solito (solo con abbastanza settimane registrate)
  if (sostenuto) {
    const alti = Object.entries(muscoli).filter(([m, v]) => (sostenuto.muscoli?.[m] || 0) >= p('volume.mediaMinimaSalto') && v > sostenuto.muscoli[m] * p('volume.saltoSettimana'));
    if (alti.length) add({ id: `volume-abituale:${alti.map(([m]) => m).sort().join('+')}`, livello: 'suggerimento', area: 'volume',
      testo: `Molte più serie del tuo solito per ${alti.map(([m, v]) => `${nomeMuscolo(m).toLowerCase()} (${v}, di solito ${sostenuto.muscoli[m]})`).join(', ')}.`.replace(/(\d)\.(\d)/g, '$1,$2'),
      perche: 'Il confronto è con le tue ultime settimane, non con un limite di sicurezza.', affidabilita: provenienza('volume.saltoSettimana'), soluzione: 'Se non è voluto, parti con una o due serie in meno e sali dopo qualche settimana.' });
    const sedutePreviste = sessions.reduce((n, s) => n + Math.max(1, s.weekdays?.length || 0), 0);
    const seriePreviste = volumePrevisto({ sessions }, exMap).serie;
    const aumenti = [sedutePreviste > sostenuto.sedute ? `sedute (${sedutePreviste}, di solito ${sostenuto.sedute})` : null, sostenuto.serie > 0 && seriePreviste > sostenuto.serie * p('volume.saltoSettimana') ? `serie (${seriePreviste}, di solito ${sostenuto.serie})` : null, sportInSalita ? 'lavoro fuori dalla palestra' : null].filter(Boolean);
    if (aumenti.length > 1) add({ id: 'troppi-aumenti', livello: 'avviso', area: 'volume', testo: `Aumentano insieme: ${aumenti.join(' e ')}.`.replace(/(\d)\.(\d)/g, '$1,$2'), perche: 'Se cambia tutto insieme è difficile capire a che cosa rispondi bene e che cosa ti stanca.', affidabilita: 'scelta applicata', soluzione: 'Aumenta una cosa per volta: prima le sedute con poche serie, poi le serie.' });
  }
  // ---- giorni consecutivi: esercizi quasi uguali e stesso muscolo molto carico (le gambe pesanti hanno già il loro controllo)
  for (const a of sessions) for (const b of sessions) {
    if (a === b || !(a.weekdays || []).some((d) => (b.weekdays || []).includes((d % 7) + 1))) continue;
    const forza = (s) => (s.exercises || []).map((pe) => exMap.get(pe.exerciseId)).filter((ex) => ex?.categoria === 'forza');
    const coppie = forza(a).flatMap((x) => forza(b).filter((y) => x.pattern === y.pattern && x.gruppo === y.gruppo && direzioneDi(x) === direzioneDi(y) && x.laterality === y.laterality && !(consecutivi.length && x.gruppo === 'gambe')).map((y) => [x, y]));
    if (coppie.length) add({ id: `quasi-uguali:${a.id}:${b.id}`, livello: 'suggerimento', area: 'volume', testo: `«${a.name}» e «${b.name}», in giorni consecutivi, hanno esercizi quasi uguali: ${[...new Set(coppie.map(([x, y]) => (x.id === y.id ? x.name : `${x.name} e ${y.name}`)))].slice(0, p('motore.struttureAlternative')).join('; ')}.`, perche: 'Lo stesso movimento due giorni di fila si fa con i muscoli ancora stanchi.', affidabilita: 'scelta applicata', soluzione: 'Sposta una seduta o cambia uno dei due esercizi con un\'altra direzione.', voluto: 'Con un esercizio obiettivo o una seduta leggera può essere voluto.' });
    const va = volumeFrazionario({ sessions: [a] }, exMap, { perSeduta: true }).muscoli;
    const vb = volumeFrazionario({ sessions: [b] }, exMap, { perSeduta: true }).muscoli;
    const stessi = Object.keys(va).filter((m) => va[m] >= p('qualita.serieDistretto') && vb[m] >= p('qualita.serieDistretto') && !(consecutivi.length && GAMBE.has(m)));
    if (stessi.length) add({ id: `distretto-consecutivo:${a.id}:${b.id}`, livello: 'suggerimento', area: 'calendario', testo: `«${a.name}» e «${b.name}», in giorni consecutivi, caricano tutte e due ${stessi.map((m) => nomeMuscolo(m).toLowerCase()).join(', ')}.`, perche: 'Tra due sedute impegnative per lo stesso muscolo di solito si lascia almeno un giorno.', affidabilita: provenienza('qualita.serieDistretto'), soluzione: 'Separa le due sedute di un giorno o alternale con una che lavora altro.' });
  }

  // ---- volume, ordine dei salti, superset, copertura, salto del volume (core/volume.js)
  // chi ha dichiarato di non praticare uno sport di campo non riceve il controllo delle capacità per l'Ultimate
  const senzaCampo = ['Sport senza corsa né salti', 'Nessuno sport'].includes(profile.sport);
  out.push(...controlliVolume({ version: { sessions }, exMap, settimane }).map(arricchisci).filter((c) => !(senzaCampo && c.id === 'copertura')));

  const ign = new Map((ignorati || []).map((x) => [x.id, x]));
  return out
    .map((c) => (ign.has(c.id) ? { ...c, ignorato: { motivo: ign.get(c.id).motivo, at: ign.get(c.id).at } } : c))
    .sort((a, b) => ORDINE_LIVELLI.indexOf(a.livello) - ORDINE_LIVELLI.indexOf(b.livello));
}

// Riassunto per la schermata: quanti per livello (esclusi gli ignorati).
export function riassuntoControlli(controlli) {
  const attivi = controlli.filter((c) => !c.ignorato);
  return Object.fromEntries(ORDINE_LIVELLI.map((l) => [l, attivi.filter((c) => c.livello === l).length]));
}
