// Motore di creazione delle schede (0.20.0). Produce una BOZZA che l'utente vede, cambia (anche esercizio per esercizio) e
// salva solo dall'editor: non è una scheda definitiva né personale e non tocca schede già salvate.
//
// Passi (ognuno spiegato all'utente):
//  1. contesto (core/obiettivi.js): obiettivo primario e secondari, sport, stagione, esperienza, tempo, giorni, attrezzatura,
//     zone delicate, con l'origine di ogni dato;
//  2. strutture candidate (core/strutture.js: modi diversi di distribuire il lavoro) più i posti delle priorità e degli
//     obiettivi; ogni candidata si riempie con i passi 3–9, poi si confrontano con criteri in ordine e se ne propone una;
//  3. scelta degli esercizi per funzione e direzione (core/identita.js) con criteri in ordine, mai un punteggio e mai il nome;
//  4. prescrizione per scopo (forza, moderata, massa) e metodo di progressione (lineare, doppia, ondulata, mantenimento);
//  5. correzioni automatiche: forza in almeno 2 sedute se richiesta, prevenzione settimanale per chi corre;
//  6. volume per muscolo con il conteggio frazionario, confrontato con il riferimento dell'obiettivo: si aggiungono serie
//     (o un esercizio, per la massa) dove manca, con i limiti per esercizio e per seduta;
//  7. correzioni con il controllo di qualità (equilibrio tra movimenti, serie fuori fascia);
//  8. superset tra i lavori complementari compatibili (core/superset.js), per chi ha esperienza sempre, per chi inizia solo se
//     serve a stare nel tempo; tempo disponibile (si toglie prima ciò che non è prioritario, mai la prevenzione);
//  9. giorni: lontano dalle partite, niente gambe pesanti il giorno prima del campo, sedute distanziate.
//
// Scelte progettuali dichiarate: modelli di seduta, posti, ordine dei criteri e combinazione di più obiettivi sono scelte
// dell'app (documento di partenza MB16 per la sequenza; MB4, MB11, MB47 per la copertura), non risultati di ricerca.
// Dati puri.
import { uid } from './ids.js';
import { attrezzaturaPerScheda } from './elenco.js';
import { qualitaDi } from './qualitaAtletiche.js';
import { prescrizioneConsigliata, METODI } from './prescrizione.js';
import { durataSeduta } from './durata.js';
import { controlliProgramma } from './qualitaProgramma.js';
import { PRIORITA, ZONE_DELICATE, FATTO_ALTROVE, giaFattoAltrove, prioritaAltrove } from './profile.js';
import { ruoloDi } from './catalog.js';
import { compatibili, normalizza } from './superset.js';
import { p } from './parametri.js';
import { contattiPrevisti } from './volume.js';
import { orePrimaGara } from './fase.js';
import { GIORNI_NOMI } from './dates.js';
import { contesto, volumeRiferimento, scopoEsercizio, metodoProgressione, testoAutoregolazione, sportDiCampo, nomeMuscolo, OBIETTIVI, STAGIONI } from './obiettivi.js';
import { muscoliDi, volumeFrazionario, zoneCaricate, monoarticolare } from './muscoli.js';
import { direzioneDi, funzioneDi, allungato, stabilitaRichiesta, faticaGenerale, diRipiego, confrontoCurato } from './identita.js';
import { scambioVolume, contrasti } from './priorita.js';
import { struttureAdatte, STRUTTURE, CRITERI, NOMI_CRITERI, confrontaStrutture, valoriConfronto } from './strutture.js';

// Posti: che cosa serve in quel punto della seduta. `ordine` segue MB16; `facoltativo` si toglie per primo se manca il tempo.
const spinta = (e) => e.categoria === 'forza' && e.pattern === 'push' && e.gruppo !== 'braccia';
const tirata = (e) => e.categoria === 'forza' && e.pattern === 'pull' && e.gruppo === 'schiena' && e.id !== 'shrug';
export const POSTI = {
  mobilita: { ordine: 0, titolo: 'mobilità', breve: 'mobilità', filtro: (e) => e.categoria === 'mobilita', facoltativo: true },
  caviglia: { ordine: 0, titolo: 'prevenzione: equilibrio e caviglia', breve: 'caviglia', filtro: (e) => e.pattern === 'balance' },
  accelerazione: { ordine: 1, titolo: 'sprint di accelerazione', breve: 'sprint', filtro: (e) => e.pattern === 'sprint', facoltativo: true },
  saltoVerticale: { ordine: 1, titolo: 'salto verticale', breve: 'salti', filtro: (e) => e.categoria === 'pliometria' && e.pattern === 'jump' && (e.plane || 'sagittale') === 'sagittale' && e.laterality !== 'unilaterale' && !qualitaDi(e).has('velocita') },
  saltoOrizzontale: { ordine: 1, titolo: 'salto orizzontale', breve: 'salti in avanti', filtro: (e) => (e.categoria === 'pliometria' || e.categoria === 'potenza') && qualitaDi(e).has('velocita') && e.measure !== 'kg_time' },
  frenata: { ordine: 1, titolo: 'frenata e piano laterale', breve: 'frenate', filtro: (e) => e.categoria === 'pliometria' && qualitaDi(e).has('frenata') },
  potenzaAnca: { ordine: 2, titolo: 'potenza dell\'anca', breve: 'potenza', filtro: (e) => e.categoria === 'potenza' && ['hinge', 'jump'].includes(e.pattern), facoltativo: true },
  forzaGinocchio: { ordine: 3, titolo: 'forza principale (squat)', breve: 'squat', funzione: 'principale', filtro: (e) => e.categoria === 'forza' && e.pattern === 'squat' && e.laterality !== 'unilaterale' },
  forzaAnca: { ordine: 3, titolo: 'forza principale (stacco)', breve: 'stacco', funzione: 'principale', filtro: (e) => e.categoria === 'forza' && e.pattern === 'hinge' && e.laterality !== 'unilaterale' && e.gruppo === 'gambe' && e.measure === 'kg_reps' },
  unilaterale: { ordine: 4, titolo: 'forza su una gamba', breve: 'una gamba', funzione: 'sviluppo', filtro: (e) => e.categoria === 'forza' && e.laterality === 'unilaterale' && ['lunge', 'hinge', 'squat'].includes(e.pattern) && (e.plane || 'sagittale') === 'sagittale' },
  laterale: { ordine: 4, titolo: 'forza nel piano laterale', breve: 'laterale', funzione: 'sviluppo', filtro: (e) => e.categoria === 'forza' && e.plane === 'frontale' && ['lunge', 'squat'].includes(e.pattern) },
  spintaOrizzontale: { ordine: 5, titolo: 'spinta orizzontale', breve: 'spinta', funzione: 'sviluppo', direzione: 'spinta-orizzontale', filtro: (e) => spinta(e) && direzioneDi(e) === 'spinta-orizzontale' },
  spintaInclinata: { ordine: 5, titolo: 'spinta inclinata', breve: 'spinta', funzione: 'sviluppo', direzione: 'spinta-inclinata', filtro: (e) => spinta(e) && ['spinta-inclinata', 'spinta-orizzontale'].includes(direzioneDi(e)) },
  spintaVerticale: { ordine: 5, titolo: 'spinta sopra la testa', breve: 'spinta', funzione: 'sviluppo', direzione: 'spinta-verticale', filtro: (e) => spinta(e) && direzioneDi(e) === 'spinta-verticale' },
  tirataVerticale: { ordine: 5, titolo: 'tirata verticale', breve: 'tirata', funzione: 'sviluppo', direzione: 'tirata-verticale', filtro: (e) => tirata(e) && direzioneDi(e) !== 'tirata-orizzontale' },
  tirataOrizzontale: { ordine: 5, titolo: 'tirata orizzontale', breve: 'tirata', funzione: 'sviluppo', direzione: 'tirata-orizzontale', filtro: (e) => tirata(e) && direzioneDi(e) !== 'tirata-verticale' },
  petto: { ordine: 6, titolo: 'petto (esercizio monoarticolare)', breve: 'petto', filtro: (e) => e.categoria === 'forza' && e.pattern === 'fly', facoltativo: true },
  gambeIsolamento: { ordine: 6, titolo: 'gambe: esercizio monoarticolare', breve: 'gambe', filtro: (e) => (e.categoria === 'forza' && e.pattern === 'knee') || e.id === 'leg_curl', facoltativo: true },
  accessorio: { ordine: 6, titolo: 'accessorio (braccia e spalle)', breve: 'braccia', filtro: (e) => e.categoria === 'forza' && ['curl', 'triceps', 'raise'].includes(e.pattern), facoltativo: true },
  curl: { ordine: 6, titolo: 'bicipiti', breve: 'bicipiti', filtro: (e) => e.categoria === 'forza' && e.pattern === 'curl', facoltativo: true },
  tricipiti: { ordine: 6, titolo: 'tricipiti', breve: 'tricipiti', filtro: (e) => e.categoria === 'forza' && e.pattern === 'triceps', facoltativo: true },
  alzate: { ordine: 6, titolo: 'spalle (alzate)', breve: 'spalle', filtro: (e) => e.categoria === 'forza' && e.pattern === 'raise', facoltativo: true },
  core: { ordine: 7, titolo: 'core', breve: 'core', filtro: (e) => e.categoria === 'core' && ['anti-rotation', 'anti-extension', 'lateral-core', 'carry'].includes(e.pattern) },
  ischio: { ordine: 8, titolo: 'prevenzione: ischiocrurali', breve: 'ischiocrurali', filtro: (e) => e.pattern === 'hamstring' },
  adduttori: { ordine: 8, titolo: 'prevenzione: adduttori', breve: 'adduttori', filtro: (e) => e.pattern === 'adductor' },
  polpaccio: { ordine: 8, titolo: 'polpaccio e caviglia', breve: 'polpacci', filtro: (e) => e.pattern === 'calf', facoltativo: true },
  spalla: { ordine: 8, titolo: 'spalla', breve: 'spalla', filtro: (e) => e.pattern === 'shoulder', facoltativo: true },
  sprint: { ordine: 9, titolo: 'sprint ripetuti', breve: 'sprint', filtro: (e) => e.categoria === 'condizionamento' && qualitaDi(e).has('resistenza') && e.measure === 'reps', facoltativo: true },
};

// Posti aggiunti per le priorità e per gli obiettivi (nella prima seduta che non li ha già, fino a due sedute).
const PER_PRIORITA = {
  forza: ['forzaAnca', 'forzaGinocchio'], potenza: ['potenzaAnca', 'saltoOrizzontale'], velocita: ['accelerazione', 'saltoOrizzontale'], frenata: ['frenata', 'laterale'],
  resistenza: ['sprint'], prevenzione: ['ischio', 'adduttori', 'polpaccio', 'caviglia'], mobilita: ['mobilita'],
};
// Posti che non si riempiono se il lavoro è già fatto altrove.
const POSTI_ALTROVE = { sprint: ['accelerazione', 'sprint'], mobilita: ['mobilita'] };
// La massa non ha posti fissi in più: gli esercizi si aggiungono dove il volume manca, prima i muscoli grandi e poi le braccia (0.61).
const CAPACITA_OBIETTIVO = { forza: ['forza'], massa: ['massa'], atletismo: ['potenza', 'velocita'], sport: [], forma: [] };
const OBIETTIVO_DI_CAPACITA = { forza: 'forza', massa: 'massa', potenza: 'atletismo', velocita: 'atletismo' };
// Per la massa, se un muscolo resta sotto il riferimento, si prova ad aggiungere questo posto.
const POSTO_MUSCOLO = { bicipiti: 'curl', tricipiti: 'tricipiti', spalle: 'alzate', petto: 'spintaOrizzontale', dorsali: 'tirataOrizzontale', quadricipiti: 'gambeIsolamento', ischiocrurali: 'ischio', glutei: 'unilaterale', polpacci: 'polpaccio' };
const POSTO_RISERVA = { petto: 'petto' }; // più breve, se il primo non entra nel tempo
const POSTO_IN_PIU = { ischiocrurali: 'gambeIsolamento', glutei: 'forzaAnca', dorsali: 'tirataVerticale', spalle: 'spintaVerticale' }; // per un muscolo da far crescere, se il primo posto è già occupato
const MUSCOLI_GRANDI = new Set(['petto', 'dorsali', 'quadricipiti', 'glutei', 'ischiocrurali']);
const STAGIONE_TESTO = { off: 'Fuori stagione', pre: 'Preparazione', in: 'In stagione', pausa: 'Pausa o recupero' };

const LIVELLO_MAX = { principiante: 2, intermedio: 3, esperto: 3 };
// Livello degli esercizi preferito a parità di scopo: i più semplici per chi inizia, intermedi con 1–3 anni, avanzati oltre.
const LIVELLO_IDEALE = { principiante: 1, intermedio: 2, esperto: 3 };
// Posti in cui l'esercizio è il lavoro principale della seduta, qualunque sia il suo ruolo nel catalogo.
const POSTI_PRINCIPALI = new Set(['forzaGinocchio', 'forzaAnca']);
// Posti mai abbinati in superset dal motore: equilibrio, mobilità e sprint chiedono attenzione o recupero completo.
const ORDINE_BERSAGLIO = POSTI.forzaGinocchio.ordine - 0.5; // tra la potenza e la forza principale
const NON_ABBINARE = new Set(['caviglia', 'mobilita', 'accelerazione', 'sprint']);
const LETTERE = ['A', 'B', 'C', 'D', 'E', 'F'];
// Versione del motore: resta scritta nella bozza (meta), così si sa con quali regole è nata una proposta.
export const MOTORE = '0.64';

// Ruolo di un esercizio nel suo posto: i posti di forza principale; con obiettivo forza anche la panca con il bilanciere, che si
// fa pesante in una seduta e moderata nell'altra come squat e stacco (MB64).
const ruoloNelPosto = (ex, posto, ctx, bersaglio = false) => (POSTI_PRINCIPALI.has(posto) || (bersaglio && !monoarticolare(ex))
  || (ctx.primario === 'forza' && posto === 'spintaOrizzontale' && funzioneDi(ex) === 'principale' && (ex.equipment || []).includes('bilanciere')) ? 'principale' : ruoloDi(ex));
const principale = (x) => (x.pe.ruolo || ruoloDi(x.ex)) === 'principale';
const gambePesanti = (s) => s.esercizi.some((x) => x.ex.gruppo === 'gambe' && x.ex.categoria === 'forza' && principale(x));
const esplosiva = (s) => s.esercizi.some((x) => x.ex.categoria === 'pliometria' || x.ex.categoria === 'potenza');

// ---------------------------------------------------------------- scelta degli esercizi
// Criteri in ordine (il primo che distingue decide), dichiarati: esercizio obiettivo indicato dalla persona; non già nella
// scheda; non carica una zona delicata; allena direttamente un muscolo ancora sotto il volume di riferimento; nella direzione
// del posto; del nucleo per l'Ultimate se lo sport è di campo; movimento dinamico prima della tenuta isometrica (MB50); già
// nella scheda attuale e non fermo (continuità); adatto alla funzione del posto (principale, sviluppo, rifinitura); non
// ripete un secondo lavoro molto faticoso se l'obiettivo è la massa; preferito; già salito con te in più periodi; livello più vicino a quello adatto
// all'esperienza; stabilità non troppo alta per chi inizia; muscolo caricato in allungamento negli accessori per la massa;
// del catalogo prima dei personali; infine l'ordine curato a mano (core/identita.js). Il nome non decide mai.
const tenuta = (e) => e.measure === 'kg_time' && e.categoria !== 'condizionamento';
function criteriScelta({ usati, ctx, preferiti, mancanti = new Set(), posto = null, continuita = new Set(), faticosi = false, daRipetere = new Set(), risposta = {} }) {
  const ideale = LIVELLO_IDEALE[ctx.livello] || 1;
  const campo = sportDiCampo(ctx.sport);
  const serve = POSTI[posto] || {};
  const bersagli = new Set(ctx.bersagli || []);
  return [
    (e) => (bersagli.has(e.id) ? 0 : 1),
    // chi inizia (e la forza principale di chi punta sulla forza) ripete lo stesso esercizio: si migliora nel gesto che si ripete
    (e) => (daRipetere.size && !daRipetere.has(e.id) ? 1 : 0),
    // già nella scheda: si cambia, se c'è di meglio di un ripiego
    (e) => (usati.has(e.id) || diRipiego(e) ? 1 : 0),
    (e) => (ctx.zone.length && zoneCaricate(e).some((z) => ctx.zone.includes(z)) ? 1 : 0),
    (e) => (mancanti.size && !muscoliDi(e).diretti.some((m) => mancanti.has(m)) ? 1 : 0),
    (e) => (serve.direzione && direzioneDi(e) !== serve.direzione ? 1 : 0),
    (e) => (campo && e.ambito !== 'ultimate' ? 1 : 0),
    (e) => (tenuta(e) ? 1 : 0),
    (e) => (continuita.size && !continuita.has(e.id) ? 1 : 0),
    // funzione: in un posto principale solo esercizi adatti a esserlo; in uno di sviluppo mai una rifinitura, se c'è di meglio
    (e) => (serve.funzione === 'principale' ? funzioneDi(e) !== 'principale' : serve.funzione === 'sviluppo' && funzioneDi(e) === 'rifinitura') ? 1 : 0,
    (e) => (faticosi && ctx.primario === 'massa' && faticaGenerale(e) === 'alta' ? 1 : 0),
    // ischiocrurali per chi gioca: il Nordic (con la sua progressione) è il lavoro con le prove di efficacia (MB13, MB38)
    (e) => (posto === 'ischio' && campo && e.id !== 'nordic_curl' ? 1 : 0),
    // chi inizia e chi ha dai 60 anni in su: prima gli esercizi stabili
    (e) => ((ctx.livello === 'principiante' || ctx.anziano) && stabilitaRichiesta(e) === 'alta' ? 1 : 0),
    (e) => (preferiti.has(e.id) ? 0 : 1),
    // con te sono già saliti in più periodi prima, mai saliti dopo (core/memoria.js); senza storico questo criterio tace
    (e) => (risposta.bene?.includes(e.id) ? 0 : risposta.poco?.includes(e.id) ? 2 : 1),
    (e) => Math.abs((e.level || 1) - ideale),
    // a pari distanza: il più semplice, salvo la forza principale di chi ha già esperienza (serve un esercizio caricabile)
    (e) => (POSTI_PRINCIPALI.has(posto) && ctx.livello && ctx.livello !== 'principiante' ? -(e.level || 1) : (e.level || 1)),
    (e) => (ctx.primario === 'massa' && monoarticolare(e) && !allungato(e) ? 1 : 0),
    (e) => (e.source === 'personale' ? 1 : 0),
  ];
}
const primaDifferenza = (criteri, a, b) => { for (const c of criteri) { const d = c(a) - c(b); if (d) return d; } return 0; };
function ordinaCandidati(lista, opzioni) {
  const criteri = criteriScelta(opzioni);
  const curato = confrontoCurato(opzioni.posto);
  return [...lista].sort((a, b) => primaDifferenza(criteri, a, b) || curato(a, b));
}

const candidatiPosto = (posto, candidati, livelloMax, bersagli = []) => candidati.filter((e) => POSTI[posto].filtro(e) && ((e.level || 1) <= livelloMax || bersagli.includes(e.id)));
// Il posto adatto a un esercizio obiettivo: il primo, tra quelli di forza, che lo accetta nella sua direzione.
const postoDi = (ex) => Object.keys(POSTI).find((k) => POSTI[k].filtro(ex) && (!POSTI[k].direzione || direzioneDi(ex) === POSTI[k].direzione)) || null;

// ---------------------------------------------------------------- giorni
function permutazioni(arr) {
  if (arr.length <= 1) return [arr];
  return arr.flatMap((x, i) => permutazioni([...arr.slice(0, i), ...arr.slice(i + 1)]).map((r) => [x, ...r]));
}
function combinazioni(arr, k) {
  if (!k) return [[]];
  return arr.flatMap((x, i) => combinazioni(arr.slice(i + 1), k - 1).map((r) => [x, ...r]));
}
const SETTE = GIORNI_NOMI.length;
const giornoDopo = (d, n = 1) => ((d - 1 + n) % SETTE) + 1;
const minore = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };

// Sceglie i giorni e l'ordine delle sedute minimizzando, nell'ordine: sedute di gambe pesanti o di salti il giorno della
// partita o nelle 48 ore prima; gambe pesanti il giorno prima del campo o palestra esplosiva lo stesso giorno del campo;
// gambe pesanti in giorni consecutivi; poi la distanza minima tra le sedute più ampia possibile.
function assegnaGiorni(sessions, ctx) {
  const disponibili = [...new Set(ctx.giorni)].sort((a, b) => a - b);
  if (!disponibili.length) return { problemi: [] };
  const k = Math.min(sessions.length, disponibili.length);
  const partite = new Set(ctx.partite);
  const campo = new Set(ctx.campo);
  const giorniDistanza = Math.ceil(orePrimaGara(ctx.livello === 'principiante') / 24);
  const pesanti = sessions.map(gambePesanti);
  const espl = sessions.map(esplosiva);
  // serie per le gambe da far crescere: a parità di tutto il resto le sedute più cariche stanno lontane dal campo (0.64)
  const serieGambe = sessions.map((s) => s.esercizi.reduce((t, x) => t + (x.ex.gruppo === 'gambe' && muscoliDi(x.ex).diretti.some((m) => ctx.crescere.includes(m)) ? x.pe.sets : 0), 0));
  let migliore = null;
  for (const combo of combinazioni(disponibili, k)) {
    for (const ordine of permutazioni([...Array(k).keys()])) {
      const giorno = new Map(ordine.map((si, i) => [si, combo[i]]));
      let c1 = 0; let c2 = 0; let c3 = 0; let c4 = 0;
      for (const [si, d] of giorno) {
        if ((pesanti[si] || espl[si]) && partite.has(d)) c1++;
        else if ((pesanti[si] || espl[si]) && [...Array(giorniDistanza - 1)].some((_, i) => partite.has(giornoDopo(d, i + 1)))) c1++;
        if (pesanti[si] && campo.has(giornoDopo(d)) && !partite.has(giornoDopo(d))) c2++;
        if ((pesanti[si] || espl[si]) && campo.has(d)) c2++;
        if ([d, giornoDopo(d)].some((x) => campo.has(x) || partite.has(x))) c4 += serieGambe[si];
      }
      const pes = [...giorno].filter(([si]) => pesanti[si]).map(([, d]) => d);
      for (const d of pes) if (pes.includes(giornoDopo(d))) c3++;
      const gap = combo.length > 1 ? Math.min(...combo.map((d, i) => ((combo[(i + 1) % combo.length] - d + SETTE - 1) % SETTE) + 1)) : SETTE;
      const costo = [c1, c2, c3, c4, -gap];
      if (!migliore || minore(costo, migliore.costo)) migliore = { costo, giorno };
    }
  }
  for (const [si, d] of migliore.giorno) sessions[si].weekdays = [d];
  const problemi = [];
  if (migliore.costo[0]) problemi.push('con i giorni disponibili non è stato possibile tenere tutte le sedute di forza o salti lontane dalle partite');
  if (migliore.costo[1]) problemi.push('qualche seduta di gambe pesanti o di salti cade il giorno del campo o quello prima');
  if (migliore.costo[2]) problemi.push('due sedute di gambe pesanti in giorni consecutivi');
  if (k < sessions.length) problemi.push(`i giorni disponibili sono ${disponibili.length}: ${sessions.length - k === 1 ? 'una seduta resta' : `${sessions.length - k} sedute restano`} senza giorno`);
  return { problemi };
}

// ---------------------------------------------------------------- volume per muscolo
const comeVersione = (sessions) => ({ sessions: sessions.map((s) => ({ ...s, weekdays: [], exercises: s.esercizi.map((x) => x.pe) })) });

export function confrontoVolume(version, exMap, riferimento) {
  const vf = volumeFrazionario({ sessions: (version.sessions || []).map((s) => ({ ...s, weekdays: [] })) }, exMap).muscoli;
  return Object.entries(riferimento).map(([m, r]) => ({ muscolo: m, nome: nomeMuscolo(m), previsto: vf[m] || 0, obiettivo: r.min, perche: r.perche, fonte: r.fonte, ...(r.crescere ? { crescere: true } : {}), mancano: Math.max(0, Math.round((r.min - (vf[m] || 0)) * 10) / 10) }))
    .sort((a, b) => (b.crescere && b.mancano > 0 ? 1 : 0) - (a.crescere && a.mancano > 0 ? 1 : 0) || b.mancano - a.mancano || a.nome.localeCompare(b.nome, 'it'));
}

function capSerie(x, ctx) {
  if (principale(x) && ctx.livello === 'principiante') return p('prescrizione.serieMaxPrincipiante');
  if (ctx.livello && ctx.stagione !== 'pausa' && muscoliDi(x.ex).diretti.some((m) => ctx.crescere.includes(m))) return Math.max(p('dose.serieMaxComplementare'), principale(x) && x.scopo !== 'forza' ? p('volume.serieMaxPrincipale') : 0);
  if (principale(x) && x.scopo === 'forza') return x.sole ? p('motore.forzaSerieUnica') : p('dose.forzaSerieEsposizione');
  return principale(x) ? p('volume.serieMaxPrincipale') : p('dose.serieMaxComplementare');
}

// Aggiunge una serie alla volta dove un muscolo è sotto il riferimento: prima agli esercizi monoarticolari e complementari
// (meno affaticanti), poi ai principali, senza superare i limiti per esercizio e per seduta. Salti, potenza, mobilità e
// sprint non entrano nel volume per muscolo e non si toccano.
function aumentaVolume(sessions, exMap, riferimento, ctx, aggiunte, durata, rimessa = () => false) {
  for (;;) {
    const manca = confrontoVolume(comeVersione(sessions), exMap, riferimento).filter((v) => v.mancano > 0);
    let fatto = false;
    for (const v of manca) {
      const opzioni = sessions.flatMap((s) => s.esercizi.map((x) => ({ s, x })))
        .filter(({ s, x }) => muscoliDi(x.ex).diretti.includes(v.muscolo) && x.pe.sets < capSerie(x, ctx)
          && (volumeFrazionario(comeVersione([s]), exMap).muscoli[v.muscolo] || 0) + 1 <= p('dose.serieMaxMuscoloSeduta'))
        .sort((a, b) => principale(a.x) - principale(b.x) || a.x.pe.sets - b.x.pe.sets);
      const entra = opzioni.find(({ s, x }) => {
        if (!ctx.minuti) return true;
        x.pe.sets += 1;
        const ok = durata(s) <= ctx.minuti;
        x.pe.sets -= 1;
        return ok;
      });
      if (!entra) continue;
      const { s, x } = entra;
      x.pe.sets += 1;
      if (rimessa(x)) { fatto = true; break; }
      const chiave = `${s.name}: ${x.ex.name}`;
      aggiunte.set(chiave, (aggiunte.get(chiave) || 0) + 1);
      fatto = true;
      break;
    }
    if (!fatto) return;
  }
}

// ---------------------------------------------------------------- bozza
// Riempie UNA struttura. Valori mancanti presi dal profilo. `misure`: dati facoltativi dalle registrazioni ({test, gare, oggi,
// sostenuto}). Restituisce {draft, spiegazione, vuoti, controlli, perche, correzioni, contesto, volume, metodo, avvisiZone, sedute, meta}.
function costruisci({ profilo, esercizi, opzioni, misure, ctx, struttura }) {
  const n = ctx.sedute;
  const campo = sportDiCampo(ctx.sport);
  const metodo = metodoProgressione(ctx);
  const riferimento = volumeRiferimento(ctx);
  const preferiti = new Set(opzioni.preferiti || []);
  const risposta = opzioni.risposta || {};
  // esercizi della scheda attuale (facoltativo): a parità di scopo si tengono, così carichi e progressi restano confrontabili
  const continuita = new Set(opzioni.continuita || []);
  // imparati dalle scelte (core/memoria.js): cedono a ciò che l'utente ha scelto apertamente
  const rifiutati = new Set((opzioni.nonProporre || []).filter((id) => !preferiti.has(id) && !continuita.has(id) && !ctx.bersagli.includes(id)));
  const evitati = new Set([...ctx.evitati, ...rifiutati]);
  const variante = Math.max(0, Number(opzioni.variante) || 0);
  const livelloMax = LIVELLO_MAX[ctx.livello] || 2;
  // lavori che l'atleta fa già altrove (sprint in campo, mobilità e riscaldamento): mai nella bozza, nemmeno come variante di un altro posto
  const altrove = ctx.altrove || [];
  const tuoi = new Set([...continuita, ...preferiti, ...ctx.bersagli]);
  // salti: si parte da quelli facili anche con anni di palestra; i più difficili solo se li fai già o li hai scelti (MB62).
  // Dai 60 anni solo i più facili, e solo per chi gioca
  const saltoAdatto = (e) => e.categoria !== 'pliometria' || tuoi.has(e.id) || (ctx.anziano ? campo && (e.level || 1) <= LIVELLO_IDEALE.principiante : (e.level || 1) <= p('plio.livelloPartenza'));
  const fattibili = esercizi.filter((e) => !e.archived && !e.soloSuProposta && !evitati.has(e.id) && !giaFattoAltrove(e, altrove) && saltoAdatto(e) && attrezzaturaPerScheda(e, ctx.attrezzatura) !== 'manca');
  // chi inizia: trazioni alla sbarra solo se non c'è altro per tirare (o se le hai scelte tu)
  const trazione = (e) => e.pesoCorporeo && e.pattern === 'pull';
  const altreTirate = fattibili.some((e) => tirata(e) && !trazione(e) && funzioneDi(e) !== 'rifinitura');
  const candidati = ctx.livello === 'principiante' && altreTirate ? fattibili.filter((e) => !trazione(e) || tuoi.has(e.id)) : fattibili;
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const cresce = new Set(ctx.stagione === 'pausa' ? [] : ctx.crescere); // muscoli da far crescere (0.64)
  const perCrescita = (x) => muscoliDi(x.ex).diretti.some((m) => cresce.has(m));
  const capacitaObiettivi = [...new Set([ctx.primario, ...ctx.secondari].flatMap((k) => CAPACITA_OBIETTIVO[k] || []))];
  const protette = [...new Set([...ctx.priorita, ...capacitaObiettivi])];
  const profiloPrescrizione = { ...profilo, priorita: ctx.priorita, faseStagione: STAGIONE_TESTO[ctx.stagione] || '' };

  const spiegazione = [
    `Obiettivo principale: ${OBIETTIVI[ctx.primario].toLowerCase()}${ctx.secondari.length ? `; secondari: ${ctx.secondari.map((k) => OBIETTIVI[k].toLowerCase()).join(', ')}` : ''}. Decide volume, ripetizioni, sforzo e recuperi.`,
    `${n} ${n === 1 ? 'seduta' : 'sedute'} a settimana, con l'ordine del documento di partenza: salti e potenza da freschi, poi forza principale, lavoro su una gamba, parte alta, core e prevenzione (MB16).`,
    campo ? 'Sport con corsa, salti e cambi di direzione: la scheda comprende salti, frenate, lavoro su una gamba e la prevenzione per ischiocrurali, adduttori e caviglia (MB4, MB11, MB38, MB47, MB53).' : 'Senza uno sport di campo: forza generale senza salti né sprint, se non li chiedi con le priorità o con l\'obiettivo potenza e velocità.',
    ctx.livello ? `Esperienza «${profilo.esperienzaPalestra}»: esercizi fino al livello ${livelloMax}${ctx.livello === 'principiante' ? ', scegliendo i più semplici' : ''}.` : 'Esperienza non indicata: esercizi di livello base e intermedio.',
    ctx.attrezzatura.length ? 'La bozza esclude gli esercizi con un requisito mancante. Controlla gli attrezzi che il profilo non permette di indicare.' : 'Attrezzatura non indicata: nessun esercizio escluso per questo, controlla tu che cosa hai.',
    `Metodo di progressione: ${METODI[metodo.tipo].toLowerCase()}. ${metodo.perche}`,
    testoAutoregolazione(ctx),
  ];
  if (ctx.stagione) spiegazione.push(`Fase della stagione: ${STAGIONI[ctx.stagione]}${ctx.stagioneStimata ? ` (stimata ${ctx.stagioneStimataDa === 'mesi' ? 'dai mesi della stagione' : 'dal calendario delle gare'}: rispondi alla domanda per cambiarla)` : ''}.${ctx.stagione === 'in' || ctx.stagione === 'pausa' ? ' Volume di mantenimento, stessi carichi.' : ''}${ctx.stagioneDiversa ? ` Il calendario fa pensare a «${STAGIONI[ctx.stagioneDiversa]}»: se la fase è cambiata, aggiorna la risposta.` : ''}`);
  if (altrove.length) {
    const servite = [...prioritaAltrove({ fattoAltrove: altrove })].filter((k) => ctx.priorita.includes(k));
    spiegazione.push(`Non inclusi perché li fai già altrove: ${altrove.map((k) => FATTO_ALTROVE[k].replace(/ \(.*\)$/, '').toLowerCase()).join(', ')}, e non contano nel tempo della seduta.${servite.length ? ` ${servite.map((k) => `«${PRIORITA[k]}»`).join(', ')}: ${servite.length === 1 ? 'resta affidata' : 'restano affidate'} a ciò che fai fuori dalla palestra; qui non si aggiunge nulla.` : ''}`);
  }
  if (ctx.evitati.length) spiegazione.push(`Esclusi ${ctx.evitati.length} esercizi che hai scelto di evitare.`);
  if (rifiutati.size) spiegazione.push(`Non proposti, per le tue scelte di prima: ${[...rifiutati].map((id) => exMap.get(id)?.name).filter(Boolean).join(', ')}. Si cambia in Profilo, «Preferenze imparate».`);
  if (continuita.size) spiegazione.push('A parità di scopo si tengono gli esercizi della scheda attuale: carichi e progressi restano confrontabili. Per cambiarli usa «Altri esercizi» o sostituiscili.');
  if (variante) spiegazione.push('Altri esercizi: a parità di scopo sono stati scelti esercizi diversi, dove ce ne sono.');

  // ---- posti per seduta
  const postiAltrove = new Set(altrove.flatMap((k) => POSTI_ALTROVE[k] || []));
  const giorniStruttura = (ctx.primario === 'massa' && struttura.giorniMassa) || (ctx.livello === 'principiante' && struttura.giorniInizio) || struttura.giorni;
  const piano = giorniStruttura.map((posti) => posti.filter((x) => !postiAltrove.has(x)))
    // obiettivo forza: la panca si ripete, invece di una spinta inclinata diversa
    .map((posti) => (ctx.primario === 'forza' && !posti.includes('spintaOrizzontale') ? posti.map((x) => (x === 'spintaInclinata' ? 'spintaOrizzontale' : x)) : posti));
  // esercizi obiettivo: un posto in almeno due sedute, prima dove quel posto c'è già, poi nella seduta mirata, poi nelle più corte
  const bersagli = ctx.bersagli.map((id) => ({ id, ex: candidati.find((e) => e.id === id) }));
  const riservati = bersagli.map(() => new Set());
  bersagli.forEach(({ id, ex }, b) => {
    const nomeEx = exMap.get(id)?.name || id;
    const posto = ex && postoDi(ex);
    if (!posto) { spiegazione.push(ex ? `${nomeEx} è un tuo esercizio obiettivo, ma non è un lavoro che la guida sa mettere nella settimana: aggiungilo nell'editor.` : `${nomeEx} è un tuo esercizio obiettivo, ma non è nella bozza: ${evitati.has(id) ? 'è anche tra quelli da evitare' : 'manca nell\'attrezzatura indicata o lo fai già altrove'}.`); return; }
    const ordine = piano.map((s, i) => i).sort((x, y) => piano[y].includes(posto) - piano[x].includes(posto) || (y === struttura.spec) - (x === struttura.spec) || piano[x].length - piano[y].length || x - y);
    for (const i of ordine.slice(0, Math.min(n, p('dose.forzaEsposizioni')))) { if (!piano[i].includes(posto)) piano[i].push(posto); riservati[b].add(i); }
    bersagli[b].posto = posto;
    spiegazione.push(`Esercizio obiettivo ${nomeEx}: primo lavoro di forza in ${riservati[b].size === 1 ? 'una seduta' : `${riservati[b].size} sedute`}, perché la forza cresce soprattutto nel gesto allenato.`);
  });
  const aggiungiPosti = (k, perche) => {
    const extra = (PER_PRIORITA[k] || []).filter((x) => !postiAltrove.has(x));
    let aggiunti = 0;
    const quanti = (x) => piano.filter((s) => s.includes(x)).length;
    for (const s of piano) {
      if (aggiunti >= Math.min(p('dose.forzaEsposizioni'), n)) break;
      // il posto meno presente nella settimana: mai due volte lo stesso se un altro manca del tutto
      const posto = extra.filter((x) => !s.includes(x)).sort((a, b) => quanti(a) - quanti(b) || extra.indexOf(a) - extra.indexOf(b))[0] || null;
      if (posto) { s.push(posto); aggiunti++; }
    }
    if (aggiunti) spiegazione.push(`${perche}: ${aggiunti === 1 ? 'un posto in più' : `un posto in più in ${aggiunti} sedute`}${perche.startsWith('Priorità') ? ', e una serie in più negli esercizi che la allenano' : ''}.`);
  };
  const obiettivoQui = (i, posto) => bersagli.find((x, b) => x.posto === posto && riservati[b].has(i))?.ex || null;
  const forzaInCoppia = n >= p('dose.forzaEsposizioni'); // con più sedute la forza si distribuisce dopo (squat e stacco in 2 sedute)
  for (const k of ctx.priorita) if (k !== 'forza' || !forzaInCoppia) aggiungiPosti(k, `Priorità «${PRIORITA[k]}»`);
  for (const k of capacitaObiettivi) if (!ctx.priorita.includes(k) && (k !== 'forza' || !forzaInCoppia)) aggiungiPosti(k, `Obiettivo «${OBIETTIVI[OBIETTIVO_DI_CAPACITA[k]]}»`);

  // ---- scelta degli esercizi e prescrizione
  const ritmo = misure.ritmo || 1; // i tempi della persona (core/ritmo.js)
  const durata = (s) => durataSeduta({ exercises: s.esercizi.map((x) => x.pe) }, exMap, { ritmo }).secondi / 60; // esatta, come nei controlli
  const usati = new Set();
  const vuoti = [];
  const perche = {};
  const posti = {};
  const principaliVisti = new Set();
  const usatiPosto = {}; // posto → esercizi già scelti lì, con il numero di sedute
  // dai 60 anni: il lavoro principale delle gambe con salita veloce e carico moderato, niente ricerca dello sforzo massimo (MB67)
  const prudenzaAnziano = (pe, ex, posto) => {
    if (posto !== 'forzaGinocchio' || ex.measure !== 'kg_reps') return;
    pe.rpe = Math.min(pe.rpe ?? p('eta.salitaVeloceRpe'), p('eta.salitaVeloceRpe'));
    if (pe.repsMax < p('scopo.moderataRepsMax')) { pe.repsMin = p('scopo.moderataRepsMin'); pe.repsMax = p('scopo.moderataRepsMax'); }
    pe.intent = 'Sali in fretta, scendi piano e controllato.';
    pe.loadCriterion = 'Carico moderato, che ti lascia salire veloce in tutte le ripetizioni.';
  };
  const prescrivi = (ex, posto, bersaglio = false) => {
    const ruolo = ruoloNelPosto(ex, posto, ctx, bersaglio);
    const chiave = `${ex.pattern}:${ex.laterality === 'unilaterale' ? 'u' : 'b'}`;
    const scopo = scopoEsercizio(ex, ctx, { secondaVolta: ruolo === 'principale' && principaliVisti.has(chiave), metodo: metodo.tipo, ruolo });
    if (ruolo === 'principale') principaliVisti.add(chiave);
    const c = prescrizioneConsigliata(ex, { profilo: profiloPrescrizione, ruolo, scopo, metodo: metodo.tipo, usaRpe: ctx.usaRpe });
    if (ruolo !== ruoloDi(ex)) c.pe.ruolo = ruolo;
    perche[c.pe.id] = c;
    posti[c.pe.id] = posto;
    const nomeScopo = { ipertrofia: 'massa muscolare', moderata: 'seduta moderata', forza: 'forza' }[scopo];
    // minimo della prevenzione quando manca il tempo: le serie della sua prescrizione senza la serie in più della priorità
    // (la prevenzione non si toglie mai, ma la serie in più non vale più delle serie dei lavori principali)
    const base = ex.categoria === 'prevenzione' && ctx.priorita.length
      ? prescrizioneConsigliata(ex, { profilo: { ...profiloPrescrizione, priorita: [] }, ruolo, scopo, metodo: metodo.tipo, usaRpe: ctx.usaRpe }).pe.sets
      : c.pe.sets;
    if (ctx.anziano) prudenzaAnziano(c.pe, ex, posto);
    return { ex, posto, base, bersaglio, scopo, pe: { ...c.pe, rationale: `${POSTI[posto].titolo[0].toUpperCase()}${POSTI[posto].titolo.slice(1)}${nomeScopo ? ` · scopo ${nomeScopo}` : ''} (creazione guidata).` } };
  };
  const sessions = [];
  const equivalenti = {};
  const forzaChiesta = ctx.primario === 'forza' || ctx.secondari.includes('forza') || ctx.priorita.includes('forza');
  const ripeti = (posto) => ctx.livello === 'principiante' || (forzaChiesta && (POSTI_PRINCIPALI.has(posto) || (ctx.primario === 'forza' && posto === 'spintaOrizzontale')));
  const segnaUso = (posto, id) => { usati.add(id); const m = usatiPosto[posto] ||= new Map(); m.set(id, (m.get(id) || 0) + 1); };
  // chi inizia ripete sempre; la forza ripete lo stesso gesto in 2 sedute, una pesante e una moderata, non di più
  const daRipetere = (posto) => new Set(ripeti(posto) ? [...(usatiPosto[posto] || [])].filter(([, volte]) => ctx.livello === 'principiante' || volte < p('dose.forzaEsposizioni')).map(([id]) => id) : []);
  const criteriPosto = (posto) => ({ usati, ctx: { ...ctx, bersagli: [] }, preferiti, mancanti: mancanti(riferimentoBase), posto, continuita, risposta, daRipetere: daRipetere(posto), faticosi: sessions.some((s) => s.esercizi.some((x) => x.posto === posto && faticaGenerale(x.ex) === 'alta')) });
  // gli esercizi dei posti si scelgono come se nessun muscolo avesse la precedenza: la crescita aggiunge serie ed esercizi, non
  // cambia il resto della scheda (altrimenti, per i quadricipiti, lo stacco rumeno diventerebbe un altro squat)
  const riferimentoBase = ctx.crescere.length ? volumeRiferimento({ ...ctx, crescere: [] }) : riferimento;
  const mancanti = (rif = riferimento) => new Set(confrontoVolume(comeVersione(sessions), exMap, rif).filter((v) => v.mancano > 0).map((v) => v.muscolo));
  piano.forEach((lista, i) => {
    const ordinati = [...lista].sort((a, b) => POSTI[a].ordine - POSTI[b].ordine);
    const voci = [];
    sessions.push({ id: uid('ses'), name: `Seduta ${LETTERE[i]}`, order: i, weekdays: [], esercizi: voci });
    for (const posto of ordinati) {
      const bersaglio = obiettivoQui(i, posto);
      if (bersaglio && !voci.some((x) => x.ex.id === bersaglio.id)) { segnaUso(posto, bersaglio.id); voci.push(prescrivi(bersaglio, posto, true)); continue; }
      const contestoScelta = criteriPosto(posto);
      const possibili = ordinaCandidati(candidatiPosto(posto, candidati, livelloMax), contestoScelta).filter((e) => !voci.some((x) => x.ex.id === e.id));
      if (!possibili.length) { vuoti.push(POSTI[posto].titolo); continue; }
      const nuovi = possibili.filter((e) => !usati.has(e.id) && !diRipiego(e));
      const ripetuti = possibili.filter((e) => contestoScelta.daRipetere.has(e.id)).slice(0, 1);
      const tra = ripetuti.length ? ripetuti : nuovi.length ? nuovi : possibili;
      const scelta = tra[variante % Math.min(tra.length, p('motore.alternativePosto'))];
      const criteri = criteriScelta(contestoScelta);
      const pari = tra.filter((e) => e !== scelta && !primaDifferenza(criteri, e, scelta));
      segnaUso(posto, scelta.id);
      const voce = prescrivi(scelta, posto);
      // scelta tra pari: lo si dice, invece di far finta che ci sia una ragione
      if (pari.length) equivalenti[voce.pe.id] = pari.slice(0, p('motore.alternativePosto')).map((e) => e.name);
      voci.push(voce);
    }
  });
  // ---- superset (MB55): due esercizi alternati serie per serie con un solo recupero a fine giro. A parità di volume fanno
  // risparmiare tempo con adattamenti simili di forza e massa, ma la seduta si sente più faticosa: si abbinano solo i lavori
  // complementari compatibili (regole di core/superset.js, scelte applicate), mai i principali, i salti, la potenza, lo sprint,
  // l'equilibrio e la mobilità. 0.24.0: di default solo se la seduta non sta nel tempo (prima di togliere lavoro), così le
  // sedute non si accorciano da sole; sempre solo se lo chiede `opzioni.superset === true` e c'è esperienza (almeno
  // «intermedio»: gestire due esercizi insieme è una cosa in più da imparare). `opzioni.superset === false` li esclude.
  // Dopo ogni cambio della seduta le coppie si rifanno da capo (`sistema`).
  const supersetSempre = opzioni.superset === true && !!ctx.livello && ctx.livello !== 'principiante';
  const supersetPerTempo = new Set(); // sedute di chi inizia in cui i superset servono per stare nel tempo
  // un esercizio obiettivo è il primo lavoro di forza della seduta (dopo salti e potenza)
  const ordineVoce = (x) => (x.bersaglio ? Math.min(POSTI[x.posto].ordine, ORDINE_BERSAGLIO) : POSTI[x.posto].ordine);
  const abbinabile = (x) => !NON_ABBINARE.has(x.posto) && !principale(x);
  const sistema = (s) => {
    const v = s.esercizi;
    v.sort((a, b) => ordineVoce(a) - ordineVoce(b));
    for (const x of v) delete x.pe.abbinato;
    if (!supersetSempre && !supersetPerTempo.has(s)) return;
    for (let i = 0; i < v.length - 1; i++) {
      const a = v[i];
      if (!abbinabile(a)) continue;
      const resto = v.slice(i + 1).filter((b) => abbinabile(b) && compatibili(a.ex, a.pe, b.ex, b.pe).ok);
      if (!resto.length) continue;
      // prima spinta e tirata (muscoli opposti: più ripetizioni, MB55), poi il più vicino nell'ordine della seduta
      const b = resto.find((y) => [a.ex.pattern, y.ex.pattern].sort().join() === 'pull,push') || resto[0];
      v.splice(v.indexOf(b), 1);
      v.splice(i + 1, 0, b);
      b.pe.abbinato = true;
      i++;
    }
  };
  // Una serie in meno a un lavoro di contorno (core, spalla, polpacci, monoarticolari) sopra le 2 serie, per far entrare qualcosa
  // di più importante. Restituisce come annullare, o null se non c'è nulla da accorciare.
  const contorno = (x) => !principale(x) && (['core', 'spalla', 'polpaccio'].includes(x.posto) || (x.ex.categoria === 'forza' && monoarticolare(x.ex)));
  const tolti = [];
  const menoSerie = (s, x) => { x.pe.sets -= 1; const v = tolti.find((y) => y.s === s && y.x === x && !y.via); if (v) v.n += 1; else tolti.push({ s, x, nome: x.ex.name, n: 1 }); };
  // dove basta mantenere (0.64): chi allena solo muscoli che anche con una serie in meno restano al loro riferimento. La prevenzione
  // scende al massimo alla dose breve; mai salti, priorità ed esercizi obiettivo; un lavoro principale solo se l'utente ha detto che quei muscoli basta mantenerli
  const daMantenere = (x) => { const m = muscoliDi(x.ex).diretti; return m.length > 0 && m.every((k) => ctx.mantenere.includes(k)); };
  const restaCoperto = (x, serie = 1) => { const vol = volumeFrazionario(comeVersione(sessions), exMap).muscoli; return muscoliDi(x.ex).diretti.every((m) => !riferimento[m] || vol[m] - serie >= riferimento[m].min); };
  const cedibile = (x) => {
    if (x.bersaglio || !['forza', 'prevenzione'].includes(x.ex.categoria) || ctx.priorita.some((k) => qualitaDi(x.ex).has(k)) || (principale(x) && !daMantenere(x))) return false;
    return restaCoperto(x);
  };
  const faiPosto = (s, salvo = null, perMuscolo = false) => {
    const x = s.esercizi.filter((y) => y !== salvo && !perCrescita(y) && (contorno(y) || (perMuscolo && cedibile(y))) && y.pe.sets > p('volume.serieMinPrincipale'))
      .sort((a, b) => (perMuscolo ? daMantenere(b) - daMantenere(a) : 0) || b.pe.sets - a.pe.sets)[0];
    if (!x) return null;
    menoSerie(s, x);
    return () => { x.pe.sets += 1; const v = tolti.find((y) => y.x === x && !y.via); v.n -= 1; if (!v.n) tolti.splice(tolti.indexOf(v), 1); };
  };
  const aggiungiInSeduta = (posto, s, { entroTempo = false, serie = null, cede = false, muscolo = null } = {}) => {
    // con `muscolo` l'esercizio deve allenarlo davvero (il posto «gambe» comprende anche il leg curl)
    const lista = ordinaCandidati(candidatiPosto(posto, candidati, livelloMax), criteriPosto(posto)).filter((e) => (!muscolo || muscoliDi(e).diretti.includes(muscolo)) && !s.esercizi.some((x) => x.ex.id === e.id));
    if (!lista.length) return null;
    const voce = prescrivi(lista[0], posto);
    if (serie) { voce.pe.sets = Math.min(voce.pe.sets, serie); voce.base = voce.pe.sets; }
    s.esercizi.push(voce);
    sistema(s);
    if (entroTempo && ctx.minuti && durata(s) > ctx.minuti) {
      // prima di rinunciare si prova con i superset compatibili (servono proprio a questo)
      const nuovo = !supersetSempre && opzioni.superset !== false && !supersetPerTempo.has(s);
      if (nuovo) { supersetPerTempo.add(s); sistema(s); }
      const annulla = [];
      for (let u; cede && durata(s) > ctx.minuti && (u = faiPosto(s, voce, cede === 'muscolo'));) annulla.push(u);
      // un muscolo da far crescere può prendere il posto di UN esercizio di contorno (accessorio, spalla, o il core che c'è anche altrove)
      if (cede === 'muscolo' && durata(s) > ctx.minuti) {
        const scambiabile = (x) => x !== voce && !perCrescita(x) && !x.bersaglio && !principale(x) && x.ex.categoria !== 'pliometria' && (x.ex.categoria !== 'prevenzione' || x.posto === 'polpaccio') && !ctx.priorita.some((k) => qualitaDi(x.ex).has(k))
          && (POSTI[x.posto].facoltativo || (x.posto === 'core' && volteIn(['core']) > p('qualita.prevenzioneSettimana'))) && restaCoperto(x, x.pe.sets);
        // si rinuncia a meno serie possibili: prima ciò che l'utente vuole solo mantenere, poi l'esercizio più breve che basta
        for (const x of s.esercizi.filter(scambiabile).sort((a, b) => daMantenere(b) - daMantenere(a) || a.pe.sets - b.pe.sets)) {
          s.esercizi.splice(s.esercizi.indexOf(x), 1); sistema(s);
          if (durata(s) <= ctx.minuti) { voce.alPosto = x.ex.name; break; }
          s.esercizi.push(x); sistema(s);
        }
      }
      if (durata(s) > ctx.minuti) {
        for (const u of annulla.reverse()) u();
        s.esercizi.splice(s.esercizi.indexOf(voce), 1);
        if (nuovo) supersetPerTempo.delete(s);
        sistema(s);
        return null;
      }
    }
    segnaUso(posto, lista[0].id);
    return voce;
  };
  for (const s of sessions) sistema(s);

  // ---- correzioni automatiche che aggiungono esercizi (prima del volume)
  const correzioni = [];
  if (forzaChiesta && n >= p('dose.forzaEsposizioni')) {
    // squat e stacco in almeno 2 sedute ciascuno: prima si completano le sedute che hanno già gambe pesanti (seduta di gambe
    // con squat e stacco), poi, se serve, le sedute più brevi
    for (const [k, altro] of [['forzaGinocchio', 'forzaAnca'], ['forzaAnca', 'forzaGinocchio']]) {
      const quante = () => sessions.filter((x) => x.esercizi.some((y) => y.posto === k)).length;
      const ordine = [...sessions].sort((a, b) => (b.esercizi.some((y) => y.posto === altro) - a.esercizi.some((y) => y.posto === altro)) || durata(a) - durata(b));
      for (const s of ordine) {
        if (quante() >= p('dose.forzaEsposizioni')) break;
        if (s.esercizi.some((y) => y.posto === k)) continue;
        const voce = aggiungiInSeduta(k, s);
        if (voce) correzioni.push(`${s.name}: aggiunto ${voce.ex.name}, così la forza ${k === 'forzaGinocchio' ? 'a dominante di ginocchio (squat e simili)' : 'a dominante d\'anca (stacchi e simili)'} compare in almeno ${p('dose.forzaEsposizioni')} sedute (ACSM 2026, MB32).`);
      }
    }
  }
  if (campo && !sessions.some((s) => s.esercizi.some((x) => ['ischio', 'adduttori'].includes(x.posto)))) {
    const s = [...sessions].sort((a, b) => durata(a) - durata(b))[0];
    if (aggiungiInSeduta('ischio', s) || aggiungiInSeduta('adduttori', s)) correzioni.push(`${s.name}: aggiunto un lavoro per ischiocrurali o adduttori, almeno una volta a settimana (MB38).`);
  }

  // ---- prevenzione secondo la fase (0.61, MB63): fuori stagione e in preparazione adduttori, ischiocrurali ed equilibrio (o
  // atterraggi) in 2 sedute, brevi; in stagione e in pausa 1. La seconda volta entra solo se ci sta: non toglie altro lavoro e, se
  // non ci sta, si propone di farla nel riscaldamento in campo. La caviglia è tra le zone più colpite nell'Ultimate (MB53).
  const preparazione = campo && !['in', 'pausa'].includes(ctx.stagione);
  const volteIn = (posti) => sessions.filter((s) => s.esercizi.some((y) => posti.includes(y.posto))).length;
  const nonEntra = [];
  const completaPrevenzione = (cede = false) => {
    if (!campo) return;
    nonEntra.length = 0;
    const piuVolte = preparazione ? Math.min(n, p('motore.prevenzioneSedute')) : p('qualita.prevenzioneSettimana');
    for (const [posto, valgono, nome, volte] of [
      ['caviglia', ['caviglia', 'frenata'], 'equilibrio su una gamba', Math.max(piuVolte, p('motore.cavigliaSedute'))],
      ['adduttori', ['adduttori'], 'adduttori', piuVolte], ['ischio', ['ischio'], 'ischiocrurali', piuVolte]]) {
      const serie = p('motore.prevenzioneSerieBreve');
      const manca = () => volteIn(valgono) < volte || (posto === 'caviglia' && !volteIn(['caviglia']));
      for (const s of [...sessions].sort((x, y) => durata(x) - durata(y))) {
        if (!manca()) break;
        if (s.esercizi.some((y) => (volteIn(['caviglia']) ? valgono : [posto]).includes(y.posto))) continue;
        const gia = sessions.flatMap((x) => x.esercizi.filter((y) => y.posto === posto && y.ex.categoria === 'prevenzione'));
        const voce = aggiungiInSeduta(posto, s, { entroTempo: true, serie, cede });
        if (!voce) continue;
        // due volte poche serie, invece di una volta tante
        for (const y of gia) if (y.pe.sets > serie && !ctx.priorita.includes('prevenzione')) { y.pe.sets = serie; y.base = serie; }
        correzioni.push(posto === 'caviglia'
          ? `${s.name}: aggiunto ${voce.ex.name} a inizio seduta: la caviglia è tra le zone più colpite nell'Ultimate e nel calcio gli esercizi di equilibrio riducono le distorsioni (MB53).`
          : `${s.name}: aggiunto ${voce.ex.name}, breve: prima della stagione il lavoro per gli ${nome} si fa in due sedute, durante in una (MB63).`);
      }
      if (manca() && candidatiPosto(posto, candidati, livelloMax).length) nonEntra.push(nome);
    }
  };
  completaPrevenzione();
  // dai 60 anni, anche senza sport: equilibrio in 2 sedute, se ci sta (MB67)
  if (ctx.anziano && !campo) {
    for (const s of [...sessions].sort((x, y) => durata(x) - durata(y))) {
      if (volteIn(['caviglia']) >= p('motore.prevenzioneSedute')) break;
      const voce = aggiungiInSeduta('caviglia', s, { entroTempo: true });
      if (voce) correzioni.push(`${s.name}: aggiunto ${voce.ex.name}, vicino a un appoggio: con l'età l'equilibrio va allenato più giorni a settimana (MB67).`);
    }
  }

  // ---- salti: contatti della settimana nella fascia di partenza (plio.*). Prima le ripetizioni dei salti semplici (costano
  // pochi secondi), poi le serie; mai oltre il tempo, la seduta o la fascia
  const salti = () => sessions.flatMap((s) => s.esercizi.filter((x) => x.ex.categoria === 'pliometria').map((x) => ({ s, x })));
  const contatti = (xs = salti().map((v) => v.x)) => xs.reduce((t, x) => t + contattiPrevisti(x.pe, x.ex), 0);
  const [saltiMin, saltiMax] = [p('plio.contattiSettimanaMin'), p('plio.contattiSettimanaMax')];
  const regolaSalti = (cede = false) => {
    const entra = ({ s, x }, prova) => {
      const prima = { ...x.pe };
      if (!prova(x)) return false;
      const annulla = [];
      for (let u; cede && ctx.minuti && durata(s) > ctx.minuti && (u = faiPosto(s));) annulla.push(u);
      const ok = (!ctx.minuti || durata(s) <= ctx.minuti) && contatti(s.esercizi) <= p('volume.contattiPlioSeduta') && contatti() <= saltiMax;
      if (!ok) { Object.assign(x.pe, prima); for (const u of annulla.reverse()) u(); }
      return ok;
    };
    const ripetizione = (x) => {
      const { repsMin, repsMax } = x.ex.proposta || {};
      if (!repsMax || (repsMax <= repsMin && repsMin === 1) || (x.ex.level || 1) > p('plio.livelloPartenza') || x.pe.repsMax >= p('plio.ripetizioniPartenza')) return false;
      x.pe.repsMax += 1; x.pe.repsMin = x.pe.repsMax - 1;
      return true;
    };
    const serie = (x) => { if (x.pe.sets >= p('dose.serieMaxComplementare')) return false; x.pe.sets += 1; return true; };
    for (const mossa of [ripetizione, serie]) {
      for (let ok = true; ok && contatti() < saltiMin;) ok = salti().sort((a, b) => contattiPrevisti(a.x.pe, a.x.ex) - contattiPrevisti(b.x.pe, b.x.ex)).some((v) => entra(v, mossa));
    }
    for (let c; contatti() > saltiMax && (c = salti().filter((v) => v.x.pe.sets > p('volume.serieMinPrincipale')).sort((a, b) => b.x.pe.sets - a.x.pe.sets)[0]);) c.x.pe.sets -= 1;
  };
  regolaSalti();

  // ---- volume per muscolo
  const aggiunte = new Map();
  const segnaSole = () => { for (const s of sessions) for (const x of s.esercizi) x.sole = !sessions.some((z) => z !== s && z.esercizi.some((y) => principale(y) && y.ex.pattern === x.ex.pattern)); };
  segnaSole();
  aumentaVolume(sessions, exMap, riferimento, ctx, aggiunte, durata);
  const esercizioInPiu = (quali) => {
    // un esercizio in più per il muscolo più indietro: prima i muscoli grandi, poi braccia e spalle; mai due volte lo stesso posto
    // se un altro manca ancora. Si ripete finché c'è tempo
    const provati = new Set();
    for (let v; (v = confrontoVolume(comeVersione(sessions), exMap, riferimento).filter((x) => x.mancano > 0 && POSTO_MUSCOLO[x.muscolo] && !provati.has(x.muscolo) && quali(x))
      .sort((a, b) => cresce.has(b.muscolo) - cresce.has(a.muscolo) || MUSCOLI_GRANDI.has(b.muscolo) - MUSCOLI_GRANDI.has(a.muscolo) || b.mancano - a.mancano)[0]);) {
      let voce = null;
      for (const posto of [POSTO_MUSCOLO[v.muscolo], POSTO_RISERVA[v.muscolo], cresce.has(v.muscolo) && POSTO_IN_PIU[v.muscolo]].filter(Boolean)) {
        for (const s of sessions.filter((x) => !x.esercizi.some((y) => y.posto === posto)).sort((a, b) => durata(a) - durata(b))) {
          voce = aggiungiInSeduta(posto, s, { entroTempo: true, cede: cresce.has(v.muscolo) && 'muscolo', muscolo: v.muscolo });
          if (voce) { correzioni.push(`${s.name}: aggiunto ${voce.ex.name} ${cresce.has(v.muscolo) ? `per far crescere ${nomeMuscolo(v.muscolo).toLowerCase()}${voce.alPosto ? `, al posto di ${voce.alPosto}` : ''}` : `perché il volume di «${v.nome}» era sotto il riferimento`}.`); break; }
        }
        if (voce) break;
      }
      if (!voce) provati.add(v.muscolo);
      aumentaVolume(sessions, exMap, riferimento, ctx, aggiunte, durata);
    }
  };
  // massa: se il volume manca perché manca il tempo, i superset compatibili servono proprio a far entrare le serie (MB55). Solo
  // con esperienza e solo nelle sedute che lavorano un muscolo ancora indietro
  const massaChiesta = ctx.primario === 'massa' || ctx.secondari.includes('massa') || ctx.priorita.includes('massa');
  if ((massaChiesta || cresce.size) && ctx.minuti && ctx.livello && ctx.livello !== 'principiante' && opzioni.superset !== false && mancanti().size) {
    for (const s of sessions) if (s.esercizi.some((x) => muscoliDi(x.ex).diretti.some((m) => mancanti().has(m)))) { supersetPerTempo.add(s); sistema(s); }
    aumentaVolume(sessions, exMap, riferimento, ctx, aggiunte, durata);
  }
  if (massaChiesta || cresce.size) {
    esercizioInPiu((v) => massaChiesta || cresce.has(v.muscolo));
    // minuti liberi: polpacci in piedi e core, che il riferimento per muscolo non chiede
    if (massaChiesta) for (const [posto, testo] of [['polpaccio', 'in piedi i polpacci sono cresciuti più che da seduti, in un piccolo studio (MB68)'], ['core', 'un lavoro per il tronco nella settimana']]) {
      if (volteIn([posto])) continue;
      for (const s of [...sessions].sort((a, b) => durata(a) - durata(b))) {
        const voce = aggiungiInSeduta(posto, s, { entroTempo: true });
        if (voce) { correzioni.push(`${s.name}: aggiunto ${voce.ex.name}: ${testo}.`); break; }
      }
    }
  }

  // ---- correzioni con il controllo di qualità: equilibrio tra movimenti e serie fuori fascia
  const riequilibri = new Map(); // esercizio → { serie aggiunte, motivo del primo controllo }
  for (let it = 0; it < p('motore.iterazioniCorrezione'); it++) {
    const ctrl = controlliProgramma({ version: comeVersione(sessions), exMap, profile: {} });
    let cambiato = false;
    for (const c of ctrl) {
      if (c.id === 'equilibrio:spinta-tirata' || c.id === 'equilibrio:ginocchio-anca') {
        const coppia = c.id === 'equilibrio:spinta-tirata' ? [['push'], ['pull']] : [['squat', 'lunge'], ['hinge']];
        const tutte = sessions.flatMap((s) => s.esercizi.map((x) => ({ s, x }))).filter(({ x }) => x.ex.categoria === 'forza');
        const conta = (pts) => tutte.filter(({ x }) => pts.includes(x.ex.pattern)).reduce((t, { x }) => t + x.pe.sets, 0);
        const lato = conta(coppia[0]) < conta(coppia[1]) ? coppia[0] : coppia[1];
        // come il volume, anche il riequilibrio resta nel tempo disponibile: una serie in più che non ci sta non si aggiunge
        // (altrimenti farebbe togliere altro lavoro); lo squilibrio che resta si vede nei controlli
        const entra = ({ s, x: y }) => { if (!ctx.minuti) return true; y.pe.sets += 1; const ok = durata(s) <= ctx.minuti; y.pe.sets -= 1; return ok; };
        const x = tutte.filter(({ x: y }) => lato.includes(y.ex.pattern) && y.pe.sets < capSerie(y, ctx)).sort((a, b) => a.x.pe.sets - b.x.pe.sets).find(entra)?.x;
        if (x) {
          x.pe.sets += 1;
          const r = riequilibri.get(x) || { n: 0, motivo: c.testo.replace(/\.$/, '').toLowerCase() };
          r.n += 1;
          riequilibri.set(x, r);
          cambiato = true;
        }
      }
      if (c.id.startsWith('molte:')) {
        const id = c.id.split(':')[2];
        for (const s of sessions) for (const x of s.esercizi) if (x.pe.exerciseId === id && x.pe.sets > p('volume.serieMaxPrincipale')) { x.pe.sets = p('volume.serieMaxPrincipale'); cambiato = true; correzioni.push(`${x.ex.name}: serie riportate a ${x.pe.sets}.`); }
      }
    }
    if (!cambiato) break;
  }
  for (const [x, r] of riequilibri) correzioni.push(`${x.ex.name}: ${r.n === 1 ? 'una serie' : `${r.n} serie`} in più per riequilibrare (${r.motivo}).`);

  // ---- tempo disponibile: prima i posti facoltativi che non servono a priorità od obiettivi, poi gli altri facoltativi
  // (tenendone uno), poi le serie dei complementari e dei principali (mai sotto il minimo); la prevenzione non si toglie mai.
  if (ctx.minuti) {
    for (const s of sessions) {
      if (!supersetSempre && opzioni.superset !== false && durata(s) > ctx.minuti) { supersetPerTempo.add(s); sistema(s); }
      const togli = (x) => { s.esercizi.splice(s.esercizi.indexOf(x), 1); sistema(s); tolti.push({ s, x, nome: x.ex.name, via: true }); };
      const oltre = () => durata(s) > ctx.minuti;
      const dueSerie = p('volume.serieMinPrincipale');
      const facoltativo = (x) => POSTI[x.posto].facoltativo;
      const protetto = (x) => perCrescita(x) || protette.some((k) => qualitaDi(x.ex).has(k));
      const salto = (x) => campo && x.ex.categoria === 'pliometria';
      const primiTagli = (x) => !principale(x) && !salto(x) && (x.ex.categoria === 'core' || x.ex.pattern === 'shoulder' || monoarticolare(x.ex)) && x.ex.categoria !== 'prevenzione';
      // un muscolo resta coperto se lo allena un altro esercizio della settimana
      const ripetuto = (x) => { const m = muscoliDi(x.ex).diretti; return m.length > 0 && m.every((k) => sessions.some((z) => z.esercizi.some((y) => y !== x && muscoliDi(y.ex).diretti.includes(k)))); };
      const ultima = (x, quante = p('motore.minimoSpintaTirata')) => ['push', 'pull'].includes(x.ex.pattern) && x.ex.categoria === 'forza'
        && sessions.flatMap((z) => z.esercizi).filter((y) => y.ex.categoria === 'forza' && y.ex.pattern === x.ex.pattern).length <= quante;
      const interoBase = (x) => !x.bersaglio && !ultima(x) && !POSTI_PRINCIPALI.has(x.posto) && (!principale(x) || ripetuto(x)) && x.ex.categoria !== 'prevenzione' && !salto(x) && !ctx.priorita.some((k) => qualitaDi(x.ex).has(k));
      const intero = (x) => !perCrescita(x) && interoBase(x);
      const conAltri = (x) => s.esercizi.some((y) => y !== x && y.ex.categoria === x.ex.categoria);
      // una serie in meno agli esercizi che passano il filtro, dal più lungo
      // (i muscoli da far crescere cedono per ultimi)
      const accorcia = (filtro, minimo, ultimi = false) => { for (let xs; oltre() && (xs = s.esercizi.filter((x) => (ultimi || !perCrescita(x)) && filtro(x) && x.pe.sets > (typeof minimo === 'function' ? minimo(x) : minimo))).length;) menoSerie(s, xs.sort((a, b) => b.pe.sets - a.pe.sets)[0]); };
      const via = (filtro, tieni = 0) => { for (let xs; oltre() && (xs = s.esercizi.filter(filtro)).length > tieni;) togli(xs.pop()); };
      via((x) => facoltativo(x) && !protetto(x));
      via(facoltativo, 1);
      accorcia(primiTagli, dueSerie);
      accorcia((x) => principale(x), p('dose.forzaSerieEsposizione'));
      accorcia((x) => !principale(x) && !salto(x), (x) => (x.ex.categoria === 'prevenzione' ? Math.max(x.base, dueSerie) : dueSerie));
      accorcia(salto, p('plio.serieMinTempo'));
      accorcia((x) => x.ex.categoria === 'prevenzione', p('motore.prevenzioneSerieBreve'));
      accorcia((x) => principale(x), dueSerie);
      // poi esercizi interi: il core che c'è anche in un'altra seduta, chi allena muscoli già coperti (per esempio un secondo lavoro
      // di gambe), l'unico core, il resto; mai un principale, la prevenzione, una priorità né l'ultima spinta o tirata della settimana
      const core = (x) => x.ex.categoria === 'core' && intero(x);
      via((x) => core(x) && volteIn(['core']) > p('qualita.prevenzioneSettimana'));
      via((x) => x.ex.categoria !== 'core' && intero(x) && ripetuto(x) && conAltri(x) && !ultima(x, p('dose.forzaEsposizioni')));
      via((x) => x.ex.categoria !== 'core' && intero(x) && ripetuto(x) && conAltri(x));
      via(core);
      accorcia(salto, dueSerie);
      via((x) => intero(x) && conAltri(x));
      accorcia(perCrescita, dueSerie, true);
      via((x) => perCrescita(x) && facoltativo(x));
      via((x) => interoBase(x) && conAltri(x));
      // sedute brevissime: una spinta di gambe, una tirata e una spinta valgono più di un secondo lavoro pesante per le gambe
      via((x) => x.posto === 'forzaAnca' && !x.bersaglio && s.esercizi.some((y) => y.posto === 'forzaGinocchio'));
    }
    // se in una seduta un principale è sceso al minimo, la serie in più della prevenzione non si tiene nelle altre
    if (sessions.some((s) => s.esercizi.some((x) => principale(x) && x.pe.sets <= p('volume.serieMinPrincipale')))) {
      for (const s of sessions) for (const x of s.esercizi) if (x.ex.categoria === 'prevenzione') while (x.pe.sets > x.base) menoSerie(s, x);
    }
    const lunghe = sessions.filter((s) => durata(s) > ctx.minuti);
    spiegazione.push(lunghe.length ? `${lunghe.map((s) => s.name).join(', ')}: ancora oltre i ${ctx.minuti} minuti senza togliere lavoro principale o di prevenzione; scegli tu che cosa accorciare (vedi i controlli).` : `Ogni seduta è stimata entro i ${ctx.minuti} minuti disponibili.`);
    const inPiu = Math.round((ritmo - 1) * 100);
    if (inPiu) spiegazione.push(`Le durate tengono conto dei tuoi tempi: nelle ultime sedute ci hai messo circa il ${Math.abs(inPiu)}% ${inPiu > 0 ? 'in più' : 'in meno'} della stima.`);
  }

  // ---- con la seduta definitiva: prevenzione, salti e volume usano i minuti rimasti
  completaPrevenzione();
  regolaSalti(true);
  completaPrevenzione(true);
  segnaSole();
  // una serie tolta prima per il tempo che ora rientra: si toglie dall'elenco dei tagli, non si dichiara come aggiunta
  aumentaVolume(sessions, exMap, riferimento, ctx, aggiunte, durata, (x) => { const v = tolti.find((y) => y.x === x && !y.via && y.n > 0); if (v) v.n -= 1; return !!v; });
  // un muscolo grande sotto il minimo (dose.minimoMuscolo): una serie in più a chi lo allena vale più della terza serie di un
  // lavoro di contorno nella stessa seduta
  // (per un muscolo da far crescere si arriva fino al riferimento, prendendo le serie anche dove basta mantenere)
  const alzaSerie = () => { for (const v of confrontoVolume(comeVersione(sessions), exMap, riferimento).filter((x) => (MUSCOLI_GRANDI.has(x.muscolo) || cresce.has(x.muscolo)) && x.mancano > 0)) {
    const suo = cresce.has(v.muscolo);
    const serie = () => volumeFrazionario(comeVersione(sessions), exMap).muscoli[v.muscolo] || 0;
    const scambia = () => sessions.flatMap((s) => s.esercizi.map((x) => ({ s, x })))
      .filter(({ s, x }) => muscoliDi(x.ex).diretti.includes(v.muscolo) && (suo || x.ex.categoria === 'forza') && x.pe.sets < capSerie(x, ctx)
        && (!suo || (volumeFrazionario(comeVersione([s]), exMap).muscoli[v.muscolo] || 0) + 1 <= p('dose.serieMaxMuscoloSeduta')))
      .sort((a, b) => (suo ? principale(a.x) - principale(b.x) : 0) || a.x.pe.sets - b.x.pe.sets).some(({ s, x }) => {
        const annulla = [];
        x.pe.sets += 1;
        for (let u; ctx.minuti && durata(s) > ctx.minuti && (u = faiPosto(s, x, suo));) annulla.push(u);
        if (!ctx.minuti || durata(s) <= ctx.minuti) {
          const y = tolti.find((z) => z.x === x && !z.via && z.n > 0);
          if (y) y.n -= 1; else aggiunte.set(`${s.name}: ${x.ex.name}`, (aggiunte.get(`${s.name}: ${x.ex.name}`) || 0) + 1);
          return true;
        }
        x.pe.sets -= 1;
        for (const u of annulla.reverse()) u();
        return false;
      });
    while (serie() < (suo ? v.obiettivo : Math.min(v.obiettivo, p('dose.minimoMuscolo'))) && scambia());
  } };
  // muscoli da far crescere ancora indietro, a tagli fatti: un esercizio in più al posto di uno di contorno, poi le serie
  alzaSerie();
  if (cresce.size) { esercizioInPiu((v) => cresce.has(v.muscolo)); alzaSerie(); }
  // il saldo: una serie aggiunta e poi tolta non si racconta due volte
  for (const v of tolti.filter((y) => !y.via && y.n > 0)) {
    const chiave = `${v.s.name}: ${v.nome}`;
    const n1 = Math.min(aggiunte.get(chiave) || 0, v.n);
    if (n1) { v.n -= n1; aggiunte.set(chiave, aggiunte.get(chiave) - n1); }
  }
  const messe = [...aggiunte].filter(([k, v]) => v > 0 && sessions.some((s) => s.esercizi.some((x) => k === `${s.name}: ${x.ex.name}`)));
  if (messe.length) spiegazione.push(`Volume per muscolo (serie indirette contate a metà, MB41): serie aggiunte a ${messe.map(([k, v]) => `${k} (+${v})`).join('; ')}.`);
  if (tolti.length) {
    const perSeduta = sessions.map((s) => ({ s, voci: tolti.filter((t) => t.s === s && (t.via || (s.esercizi.includes(t.x) && t.n > 0))).map((t) => (t.via ? `tolto ${t.nome}` : `${t.nome} con ${t.n === 1 ? 'una serie' : `${t.n} serie`} in meno`)) })).filter((x) => x.voci.length);
    if (perSeduta.length) spiegazione.push(`Per stare nei ${ctx.minuti} minuti: ${perSeduta.map((x) => `${x.s.name}: ${x.voci.join(', ')}`).join('; ')}.`);
  }
  if (nonEntra.length) spiegazione.push(`Non entra nel tempo la seconda dose di ${elenca(nonEntra)}: puoi farla nel riscaldamento in campo, pochi minuti prima dell'allenamento (MB53, MB63).`);
  if (salti().length) {
    spiegazione.push(`Salti: circa ${contatti()} contatti a settimana${contatti() < saltiMin ? ` (il tempo o i salti adatti non bastano per arrivare a ${saltiMin})` : ''}. Si parte tra ${saltiMin} e ${saltiMax}; se la qualità regge l'app propone di salire poco per volta. I salti fatti giocando si aggiungono.`);
  }
  // ---- ciò che la scheda non contiene, detto in una riga
  if (campo && !altrove.includes('sprint') && !sessions.some((s) => s.esercizi.some((x) => x.ex.pattern === 'sprint'))) spiegazione.push('Sprint: non sono in questa scheda. Si allenano correndo: qualche accelerazione a fondo in campo, da riposato, una o due volte a settimana. Se le fai già in allenamento non serve altro (MB52).');
  if (ctx.primario === 'forma') spiegazione.push('Per la salute i pesi non bastano: aggiungi camminata, corsa, bici o nuoto, circa 150–300 minuti a settimana a ritmo moderato, anche divisi in più giorni (MB69).');
  if (ctx.ragazzo) spiegazione.push('Hai meno di 18 anni: i pesi vanno bene, con un adulto competente che segue la tecnica e carichi che salgono piano (MB66).');
  if (ctx.anziano) spiegazione.push('Dai 60 anni: equilibrio vicino a un appoggio e gambe con salita veloce e carico moderato. Per l\'equilibrio l\'OMS indica almeno 3 giorni a settimana: qualche minuto anche a casa (MB67). Se sei fermo da tempo o hai una malattia, parlane con il medico prima di iniziare.');
  if (ctx.livello === 'principiante') spiegazione.push('Per iniziare: pochi esercizi, ripetuti nella settimana per impararli, e poche serie (MB65). Quando la tecnica è sicura e recuperi bene, dopo qualche settimana puoi aggiungere una serie.');

  // ---- giorni
  if (ctx.giorni.length) {
    const g = assegnaGiorni(sessions, ctx);
    sessions.sort((a, b) => (a.weekdays[0] || SETTE + 1 + a.order) - (b.weekdays[0] || SETTE + 1 + b.order));
    const prima = new Map(sessions.map((s) => [s.name, s]));
    sessions.forEach((s, i) => { s.order = i; s.name = `Seduta ${LETTERE[i]}`; });
    // le spiegazioni scritte finora usano i nomi di prima del riordino: si aggiornano tutte insieme (una sola sostituzione
    // per testo, così «Seduta A» → «Seduta B» e «Seduta B» → «Seduta A» non si confondono)
    const rinomina = (t) => t.replace(/\bSeduta ([A-Z])\b/g, (m) => prima.get(m)?.name || m);
    spiegazione.splice(0, spiegazione.length, ...spiegazione.map(rinomina));
    correzioni.splice(0, correzioni.length, ...correzioni.map(rinomina));
    spiegazione.push(g.problemi.length ? `Giorni: ${g.problemi.join('; ')}. Vedi i controlli.` : `Giorni scelti tra quelli disponibili${ctx.partite.length || ctx.campo.length ? ', lontano dalle partite e senza gambe pesanti il giorno prima del campo' : ''}, con le sedute il più distanziate possibile.`);
  }

  const coppie = sessions.map((s) => ({ s, c: s.esercizi.slice(1).map((b, i) => (b.pe.abbinato ? `${s.esercizi[i].ex.name} + ${b.ex.name}` : null)).filter(Boolean) })).filter((x) => x.c.length);
  if (coppie.length) {
    spiegazione.push(`Superset (due esercizi alternati serie per serie, un solo recupero a fine giro): ${coppie.map((x) => `${x.s.name}: ${x.c.join(', ')}`).join('; ')}. `
      + `${supersetSempre ? 'Fanno risparmiare tempo' : `Solo dove servono a stare nei ${ctx.minuti} minuti: fanno risparmiare tempo`} con adattamenti simili di forza e massa, ma la seduta si sente più faticosa (MB55). `
      + 'Si abbinano solo lavori complementari compatibili, mai i principali, i salti o la potenza (regole dell\'app). Nell\'editor puoi separarli.');
  }

  // ---- volume finale, zone delicate, sedute
  const volume = confrontoVolume(comeVersione(sessions), exMap, riferimento);
  const sotto = volume.filter((v) => v.mancano > 0);
  if (sotto.length) spiegazione.push(`Sotto il volume di riferimento: ${sotto.map((v) => `${v.nome.toLowerCase()} ${v.previsto} su ${v.obiettivo}`).join(', ')} (${ctx.minuti ? 'tempo disponibile o ' : ''}limiti per esercizio e per seduta). È un riferimento, non un obbligo.`);
  const avvisiZone = [];
  for (const s of sessions) for (const x of s.esercizi) {
    const z = zoneCaricate(x.ex).filter((k) => ctx.zone.includes(k));
    if (z.length) avvisiZone.push({ seduta: s.name, esercizio: x.ex.name, peId: x.pe.id, zone: z.map((k) => ZONE_DELICATE[k].toLowerCase()), piuFacili: (x.ex.regress || []).map((id) => exMap.get(id)?.name).filter(Boolean) });
  }
  const sedute = sessions.map((s) => ({ id: s.id, name: s.name, focus: [...new Set(s.esercizi.filter((x) => !['core', 'mobilita'].includes(x.posto)).map((x) => POSTI[x.posto].breve))].slice(0, p('dose.forzaSerieEsposizione')).join(', ') }));
  const conosciuti = [...new Set(sessions.flatMap((s) => s.esercizi.map((x) => x.ex)))].filter((e) => risposta.bene?.includes(e.id)).map((e) => e.name);
  if (conosciuti.length) spiegazione.push(`Con te sono già saliti in più periodi dell'ultimo anno: ${elenca(conosciuti)}. A parità di scopo vengono prima, ma non è una garanzia: la risposta si ripete solo in parte.`);
  if (vuoti.length) spiegazione.push(`Posti non riempiti (nessun esercizio adatto con i filtri attuali): ${[...new Set(vuoti)].join(', ')}.`);

  const draft = {
    name: opzioni.nome || 'Scheda guidata',
    goal: `${OBIETTIVI[ctx.primario]}${ctx.secondari.length ? ` (+ ${ctx.secondari.map((k) => OBIETTIVI[k].toLowerCase()).join(', ')})` : ''}${ctx.priorita.length ? ` · priorità: ${ctx.priorita.map((k) => PRIORITA[k].toLowerCase()).join(', ')}` : ''}`,
    sessions: sessions.map(({ esercizi: es, ...s }) => ({ ...s, exercises: es.map((x) => x.pe) })),
  };
  const profiloControlli = { ...profilo, minutiSeduta: ctx.minuti ?? profilo.minutiSeduta, priorita: ctx.priorita };
  const controlli = controlliProgramma({ version: draft, exMap, profile: profiloControlli, riferimento, sostenuto: ctx.sostenuto, misure: { ritmo } });
  return {
    draft, spiegazione, vuoti: [...new Set(vuoti)], controlli, perche, correzioni, contesto: ctx.dati, volume, metodo, avvisiZone, sedute,
    meta: { motore: MOTORE, posti, opzioni: { ...opzioni }, livelloMax, equivalenti, struttura: struttura.id, riferimento, misure: { sostenuto: ctx.sostenuto, ritmo } },
  };
}

// ---------------------------------------------------------------- confronto tra strutture
// Misure pratiche di una bozza, per confrontarla con le altre (core/strutture.js dice in che ordine contano).
function misureBozza(r, ctx, exMap, continuita) {
  const sessions = r.draft.sessions;
  const oltre = ctx.minuti ? sessions.filter((s) => durataSeduta(s, exMap, { ritmo: r.meta.misure.ritmo }).secondi > ctx.minuti * 60).length : 0;
  const quote = r.volume.map((v) => (v.obiettivo ? Math.max(0, v.obiettivo - v.previsto) / v.obiettivo : 0));
  const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const presenti = new Set(sessions.flatMap((s) => s.exercises.map((pe) => pe.exerciseId)));
  // quanto si perde, al peggio, saltando una seduta: la quota più alta di lavoro per un muscolo che sta tutta in una seduta
  const totale = volumeFrazionario({ sessions: sessions.map((s) => ({ ...s, weekdays: [] })) }, exMap).muscoli;
  const perSeduta = sessions.map((s) => volumeFrazionario({ sessions: [s] }, exMap, { perSeduta: true }).muscoli);
  const persa = media(r.volume.filter((v) => totale[v.muscolo] > 0).map((v) => Math.max(...perSeduta.map((q) => (q[v.muscolo] || 0) / totale[v.muscolo]))));
  return {
    problemi: r.controlli.filter((c) => c.livello === 'importante').length + oltre + r.vuoti.length,
    scoperto: media(quote),
    calendario: r.controlli.filter((c) => c.area === 'calendario').length,
    persi: continuita.size ? [...continuita].filter((id) => !presenti.has(id)).length / continuita.size : 0,
    imprevisti: persa,
    esercizi: presenti.size,
  };
}

const minuscola = (t) => t[0].toLowerCase() + t.slice(1);
const elenca = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] || '');

// Le due righe della sintesi che parlano di volume: che cosa riceve più lavoro e che cosa resta indietro.
function righeVolume(vol, minuti) {
  const num = (x) => String(x).replace('.', ',');
  const piu = [...vol].sort((a, b) => b.previsto - a.previsto).filter((v) => v.previsto > 0).slice(0, p('dose.forzaSerieEsposizione'));
  const meno = vol.filter((v) => v.mancano > 0);
  return [
    piu.length ? `Più lavoro per ${elenca(piu.map((v) => `${minuscola(v.nome)} (${num(v.previsto)} serie)`))}.` : 'Nessun volume per muscolo da mostrare.',
    meno.length ? `Sotto il riferimento: ${elenca(meno.map((v) => `${minuscola(v.nome)} (${num(v.previsto)} serie su ${num(v.obiettivo)})`))}${minuti ? ', con il tempo che hai' : ''}.` : 'Nessun muscolo del tuo obiettivo resta sotto il riferimento.',
  ];
}

const muscoliBozza = (r, exMap) => volumeFrazionario({ sessions: r.draft.sessions.map((s) => ({ ...s, weekdays: [] })) }, exMap).muscoli;
function prioritaMuscoli({ profilo, esercizi, opzioni, misure, ctx, struttura, r, exMap }) {
  if (!ctx.crescere.length && !ctx.mantenere.length) return { r, scambio: null, contrasti: [] };
  const rifai = (altro) => costruisci({ profilo, esercizi, opzioni, misure, ctx: { ...ctx, ...altro }, struttura });
  const base = rifai({ crescere: [], mantenere: [] });
  const senza = muscoliBozza(base, exMap);
  const lunghe = (x) => (ctx.minuti ? x.draft.sessions.filter((s) => durataSeduta(s, exMap, { ritmo: x.meta.misure.ritmo }).secondi > ctx.minuti * 60).length : 0);
  // se nessun muscolo scelto ci guadagna (o le sedute si allungano oltre il tempo) la scheda resta quella di prima: mai togliere senza dare
  const con = muscoliBozza(r, exMap);
  if (ctx.crescere.length && (!ctx.crescere.some((m) => (con[m] || 0) > (senza[m] || 0)) || lunghe(r) > lunghe(base))) {
    r = { ...base, contesto: r.contesto, volume: confrontoVolume(base.draft, exMap, r.meta.riferimento), meta: { ...base.meta, riferimento: r.meta.riferimento, posti: base.meta.posti, opzioni: r.meta.opzioni } };
  }
  r.meta.senzaScelta = senza;
  return { r, scambio: scambioVolume(ctx, muscoliBozza(r, exMap), senza), contrasti: contrasti(ctx, { sessions: r.draft.sessions, exMap, volume: r.volume, prova: (minuti) => muscoliBozza(rifai({ minuti }), exMap) }) };
}

// opzioni: {sedute, minuti, priorita, giorni, nome, obiettivoPrimario, obiettiviSecondari, sport, faseStagione, familiaritaRpe,
// zoneDelicate, preferiti, variante, continuita, eserciziObiettivo, struttura}. `struttura`: id scelto dall'utente tra le alternative.
// Oltre alla bozza restituisce `struttura` {id, nome, perche}, `alternative` [{id, nome, differenza}] e `sintesi`: tre righe
// (perché questa struttura, che cosa riceve più lavoro, a che cosa si rinuncia).
export function generaBozza({ profilo = {}, esercizi = [], opzioni = {}, misure = {} }) {
  const ctx = contesto(profilo, opzioni, misure);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const continuita = new Set(opzioni.continuita || []);
  const ambiente = sportDiCampo(ctx.sport) || ctx.primario === 'atletismo' ? 'campo' : 'palestra';
  // le strutture di campo arrivano a 4 sedute: chi non gioca ma punta sulla potenza ne ha al massimo altrettante
  if (!struttureAdatte(ambiente, ctx.sedute).length) ctx.sedute = Math.max(...STRUTTURE.filter((s) => s.ambiente === ambiente).map((s) => s.giorni.length));
  const candidate = struttureAdatte(ambiente, ctx.sedute).map((struttura) => {
    const r = costruisci({ profilo, esercizi, opzioni, misure, ctx, struttura });
    return { id: struttura.id, nome: struttura.nome, r, valori: valoriConfronto(misureBozza(r, ctx, exMap, continuita)) };
  });
  const ordinate = confrontaStrutture(candidate);
  const scelta = ordinate.find((c) => c.id === opzioni.struttura) || ordinate[0];
  const altre = ordinate.filter((c) => c !== scelta);
  const consigliata = scelta === ordinate[0];
  const seconda = altre[0];
  const motivo = !consigliata ? `l'hai scelta tu al posto di «${ordinate[0].nome}», che l'app metteva per prima`
    : !seconda ? 'con questo numero di sedute è la distribuzione più semplice'
      : seconda.criterio ? `rispetto a «${seconda.nome}» ${seconda.criterio.testo}` : `equivale a «${seconda.nome}»: scegli quella che preferisci`;
  // muscoli da far crescere o mantenere (0.64): che cosa si sposta rispetto alla stessa scheda senza la scelta, e i contrasti
  const priorita = prioritaMuscoli({ profilo, esercizi, opzioni, misure, ctx, struttura: STRUTTURE.find((s) => s.id === scelta.id), r: scelta.r, exMap });
  scelta.r = priorita.r;
  const sintesi = [`${scelta.nome}: ${motivo}.`, ...(priorita.scambio ? [priorita.scambio.testo] : []), ...righeVolume(scelta.r.volume, ctx.minuti)];
  const differenza = (c) => {
    if (!consigliata && c === ordinate[0]) return `È quella che l'app mette per prima: ${scelta.criterio ? scelta.criterio.testo : 'le due si equivalgono'}.`;
    const vs = (id) => c.valori[id] - scelta.valori[id];
    const meglio = scelta && CRITERI.filter((x) => vs(x.id) < 0).map((x) => x.testo);
    const peggio = CRITERI.filter((x) => vs(x.id) > 0).map((x) => x.id);
    const contro = peggio.length ? `peggiore per ${elenca(peggio.map((k) => NOMI_CRITERI[k]))}` : '';
    return `${[meglio.length ? `${meglio[0][0].toUpperCase()}${meglio[0].slice(1)}` : '', contro].filter(Boolean).join('; ') || 'Si equivalgono: cambia solo come sono distribuite le sedute'}.`.replace(/^./, (x) => x.toUpperCase());
  };
  return {
    ...scelta.r,
    struttura: { id: scelta.id, nome: scelta.nome, perche: motivo },
    alternative: altre.slice(0, p('motore.struttureAlternative')).map((c) => ({ id: c.id, nome: c.nome, differenza: differenza(c) })),
    sintesi, scambio: priorita.scambio, contrasti: priorita.contrasti,
  };
}

// ---------------------------------------------------------------- sostituzioni nella bozza
// Alternative per un esercizio della bozza: stesso posto (stesso scopo nella seduta), stessi filtri del profilo, non già
// nella stessa seduta, ordinate con gli stessi criteri della scelta.
export function alternativePosto(risultato, peId, { profilo = {}, esercizi = [] } = {}) {
  const posto = risultato?.meta?.posti?.[peId];
  if (!posto) return [];
  const ctx = contesto(profilo, risultato.meta.opzioni);
  const evitati = new Set([...ctx.evitati, ...(risultato.meta.opzioni.nonProporre || [])]);
  const s = risultato.draft.sessions.find((x) => x.exercises.some((pe) => pe.id === peId));
  const presenti = new Set(s.exercises.map((pe) => pe.exerciseId));
  const usati = new Set(risultato.draft.sessions.flatMap((x) => x.exercises.map((pe) => pe.exerciseId)));
  const candidati = esercizi.filter((e) => !e.archived && !e.soloSuProposta && !evitati.has(e.id) && !presenti.has(e.id) && attrezzaturaPerScheda(e, ctx.attrezzatura) !== 'manca');
  return ordinaCandidati(candidatiPosto(posto, candidati, risultato.meta.livelloMax, ctx.bersagli), { usati, ctx, preferiti: new Set(risultato.meta.opzioni.preferiti || []), risposta: risultato.meta.opzioni.risposta || {}, posto })
    .slice(0, p('motore.alternativePosto'));
}

// Con quali esercizi il motore allenerebbe un muscolo, nell'ordine in cui li sceglierebbe («Migliora questa scheda», core/migliora.js).
export function eserciziPerMuscolo(m, { profilo = {}, esercizi = [], ctx = contesto(profilo), usati = new Set(), preferiti = new Set() } = {}) {
  const evitati = new Set(ctx.evitati);
  const candidati = esercizi.filter((e) => !e.archived && !e.soloSuProposta && !evitati.has(e.id) && attrezzaturaPerScheda(e, ctx.attrezzatura) !== 'manca' && muscoliDi(e).diretti.includes(m)
    && !(ctx.zone.length && zoneCaricate(e).some((z) => ctx.zone.includes(z))));
  const posti = [POSTO_MUSCOLO[m], POSTO_RISERVA[m], POSTO_IN_PIU[m]].filter((x) => x && !POSTI_PRINCIPALI.has(x));
  return [...new Set(posti.flatMap((posto) => ordinaCandidati(candidatiPosto(posto, candidati, LIVELLO_MAX[ctx.livello] || LIVELLO_MAX.principiante), { usati, ctx, preferiti, posto })))];
}

// Sostituisce un esercizio della bozza mantenendo posto, scopo e (con la stessa misura) il numero di serie; ricalcola
// controlli, volume e zone. Restituisce un NUOVO risultato: quello di prima non cambia.
export function sostituisciInBozza(risultato, peId, nuovo, { profilo = {}, esercizi = [] } = {}) {
  const posto = risultato?.meta?.posti?.[peId];
  if (!posto || !nuovo) return risultato;
  const ctx = contesto(profilo, risultato.meta.opzioni);
  const metodo = metodoProgressione(ctx);
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const draft = JSON.parse(JSON.stringify(risultato.draft));
  const s = draft.sessions.find((x) => x.exercises.some((pe) => pe.id === peId));
  const i = s.exercises.findIndex((pe) => pe.id === peId);
  const vecchio = s.exercises[i];
  const vecchioEx = exMap.get(vecchio.exerciseId);
  const prima = draft.sessions.slice(0, draft.sessions.indexOf(s)).flatMap((x) => x.exercises).concat(s.exercises.slice(0, i));
  const ruolo = ruoloNelPosto(nuovo, posto, ctx);
  const secondaVolta = ruolo === 'principale' && prima.some((pe) => { const e = exMap.get(pe.exerciseId); return e && e.pattern === nuovo.pattern && (pe.ruolo === 'principale' || ruoloDi(e) === 'principale'); });
  const scopo = scopoEsercizio(nuovo, ctx, { secondaVolta, metodo: metodo.tipo, ruolo });
  const c = prescrizioneConsigliata(nuovo, { profilo: { ...profilo, priorita: ctx.priorita, faseStagione: STAGIONE_TESTO[ctx.stagione] || '' }, ruolo, scopo, metodo: metodo.tipo, usaRpe: ctx.usaRpe });
  if (ruolo !== ruoloDi(nuovo)) c.pe.ruolo = ruolo;
  const pe = { ...c.pe, sets: vecchioEx?.measure === nuovo.measure ? vecchio.sets : c.pe.sets, rationale: `${vecchio.rationale || ''} Sostituisce ${vecchioEx?.name || vecchio.exerciseId}.`.trim() };
  if (vecchio.abbinato) pe.abbinato = true;
  s.exercises[i] = pe;
  // il nuovo esercizio può non essere compatibile con il compagno: la coppia si scioglie (normalizza), mai un blocco
  s.exercises = normalizza(s.exercises, exMap).exercises;
  const posti = { ...risultato.meta.posti, [pe.id]: posto };
  delete posti[peId];
  const perche = { ...risultato.perche, [pe.id]: c };
  delete perche[peId];
  const riferimento = risultato.meta.riferimento || volumeRiferimento(ctx);
  const volume = confrontoVolume(draft, exMap, riferimento);
  const controlli = controlliProgramma({ version: draft, exMap, profile: { ...profilo, minutiSeduta: ctx.minuti ?? profilo.minutiSeduta, priorita: ctx.priorita }, riferimento, sostenuto: risultato.meta.misure?.sostenuto || null, misure: { ritmo: risultato.meta.misure?.ritmo || 1 } });
  const avvisiZone = (risultato.avvisiZone || []).filter((a) => a.peId !== peId);
  const z = zoneCaricate(nuovo).filter((k) => ctx.zone.includes(k));
  if (z.length) avvisiZone.push({ seduta: s.name, esercizio: nuovo.name, peId: pe.id, zone: z.map((k) => ZONE_DELICATE[k].toLowerCase()), piuFacili: (nuovo.regress || []).map((id) => exMap.get(id)?.name).filter(Boolean) });
  const equivalenti = { ...risultato.meta.equivalenti };
  delete equivalenti[peId];
  const scambio = risultato.meta.senzaScelta ? scambioVolume(ctx, muscoliBozza({ draft }, exMap), risultato.meta.senzaScelta) : null;
  const sintesi = risultato.sintesi ? [risultato.sintesi[0], ...(scambio ? [scambio.testo] : []), ...righeVolume(volume, ctx.minuti)] : undefined;
  return { ...risultato, draft, perche, controlli, volume, avvisiZone, sintesi, scambio, meta: { ...risultato.meta, posti, equivalenti } };
}
