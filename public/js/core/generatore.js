// Motore di creazione delle schede (0.20.0). Produce una BOZZA che l'utente vede, cambia (anche esercizio per esercizio) e
// salva solo dall'editor: non è una scheda definitiva né personale e non tocca schede già salvate.
//
// Passi (ognuno spiegato all'utente):
//  1. contesto (core/obiettivi.js): obiettivo primario e secondari, sport, stagione, esperienza, tempo, giorni, attrezzatura,
//     zone delicate, con l'origine di ogni dato;
//  2. posti per seduta da modelli (sport di campo o palestra) più i posti delle priorità e degli obiettivi;
//  3. scelta degli esercizi con criteri in ordine (non punteggi): non già usato, non carica una zona delicata, adatto allo
//     sport, livello adatto, preferito, del catalogo;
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
import { GIORNI_NOMI } from './dates.js';
import { contesto, volumeRiferimento, scopoEsercizio, metodoProgressione, testoAutoregolazione, sportDiCampo, nomeMuscolo, OBIETTIVI, STAGIONI } from './obiettivi.js';
import { muscoliDi, volumeFrazionario, zoneCaricate } from './muscoli.js';

// Posti: che cosa serve in quel punto della seduta. `ordine` segue MB16; `facoltativo` si toglie per primo se manca il tempo.
export const POSTI = {
  mobilita: { ordine: 0, titolo: 'mobilità', breve: 'mobilità', filtro: (e) => e.categoria === 'mobilita', facoltativo: true },
  caviglia: { ordine: 0, titolo: 'prevenzione: equilibrio e caviglia', breve: 'caviglia', filtro: (e) => e.pattern === 'balance' },
  accelerazione: { ordine: 1, titolo: 'sprint di accelerazione', breve: 'sprint', filtro: (e) => e.pattern === 'sprint', facoltativo: true },
  saltoVerticale: { ordine: 1, titolo: 'salto verticale', breve: 'salti', filtro: (e) => e.categoria === 'pliometria' && e.pattern === 'jump' && (e.plane || 'sagittale') === 'sagittale' && e.laterality !== 'unilaterale' && !qualitaDi(e).has('velocita') },
  saltoOrizzontale: { ordine: 1, titolo: 'salto orizzontale', breve: 'salti in avanti', filtro: (e) => (e.categoria === 'pliometria' || e.categoria === 'potenza') && qualitaDi(e).has('velocita') && e.measure !== 'kg_time' },
  frenata: { ordine: 1, titolo: 'frenata e piano laterale', breve: 'frenate', filtro: (e) => e.categoria === 'pliometria' && qualitaDi(e).has('frenata') },
  potenzaAnca: { ordine: 2, titolo: 'potenza dell\'anca', breve: 'potenza', filtro: (e) => e.categoria === 'potenza' && ['hinge', 'jump'].includes(e.pattern), facoltativo: true },
  forzaGinocchio: { ordine: 3, titolo: 'forza principale (squat)', breve: 'squat', filtro: (e) => e.categoria === 'forza' && e.pattern === 'squat' && e.laterality !== 'unilaterale' },
  forzaAnca: { ordine: 3, titolo: 'forza principale (stacco)', breve: 'stacco', filtro: (e) => e.categoria === 'forza' && e.pattern === 'hinge' && e.laterality !== 'unilaterale' && e.gruppo === 'gambe' && e.measure === 'kg_reps' },
  unilaterale: { ordine: 4, titolo: 'forza su una gamba', breve: 'una gamba', filtro: (e) => e.categoria === 'forza' && e.laterality === 'unilaterale' && ['lunge', 'hinge', 'squat'].includes(e.pattern) && (e.plane || 'sagittale') === 'sagittale' },
  laterale: { ordine: 4, titolo: 'forza nel piano laterale', breve: 'laterale', filtro: (e) => e.categoria === 'forza' && e.plane === 'frontale' && ['lunge', 'squat'].includes(e.pattern) },
  spinta: { ordine: 5, titolo: 'spinta', breve: 'spinta', filtro: (e) => e.categoria === 'forza' && e.pattern === 'push' && e.gruppo !== 'braccia' },
  tirata: { ordine: 5, titolo: 'tirata', breve: 'tirata', filtro: (e) => e.categoria === 'forza' && e.pattern === 'pull' && e.gruppo === 'schiena' && e.id !== 'shrug' && e.id !== 'straight_arm_pulldown' },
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

// Modelli per chi pratica uno sport di campo (corsa, salti, cambi di direzione): alternano gli stimoli (verticale e
// orizzontale, squat e stacco, spinta e tirata) e mettono la prevenzione in più sedute; l'equilibrio su una gamba (caviglia,
// MB53) una volta a settimana, a inizio seduta. Con una sola seduta si aggiunge solo se c'è tempo (vedi sotto).
const MODELLI_CAMPO = {
  1: [['saltoVerticale', 'forzaGinocchio', 'unilaterale', 'tirata', 'spinta', 'core', 'ischio', 'adduttori']],
  2: [
    ['caviglia', 'saltoVerticale', 'forzaGinocchio', 'unilaterale', 'tirata', 'core', 'adduttori'],
    ['saltoOrizzontale', 'forzaAnca', 'laterale', 'spinta', 'core', 'ischio', 'spalla', 'polpaccio'],
  ],
  3: [
    ['caviglia', 'saltoVerticale', 'forzaGinocchio', 'tirata', 'core', 'adduttori'],
    ['frenata', 'forzaAnca', 'unilaterale', 'spinta', 'ischio', 'polpaccio'],
    ['saltoOrizzontale', 'potenzaAnca', 'laterale', 'spinta', 'tirata', 'core', 'spalla'],
  ],
  4: [
    ['saltoVerticale', 'forzaGinocchio', 'unilaterale', 'core', 'ischio'],
    ['spinta', 'tirata', 'spinta', 'tirata', 'spalla', 'core'],
    ['caviglia', 'frenata', 'forzaAnca', 'laterale', 'adduttori', 'polpaccio'],
    ['saltoOrizzontale', 'tirata', 'spinta', 'accessorio', 'core'],
  ],
};
// Modelli per chi non pratica uno sport di campo: forza generale, senza salti né sprint (si aggiungono solo con le priorità).
const MODELLI_PALESTRA = {
  1: [['forzaGinocchio', 'forzaAnca', 'spinta', 'tirata', 'core']],
  2: [
    ['forzaGinocchio', 'unilaterale', 'spinta', 'tirata', 'core'],
    ['forzaAnca', 'spinta', 'tirata', 'gambeIsolamento', 'core', 'spalla'],
  ],
  3: [
    ['forzaGinocchio', 'spinta', 'tirata', 'core'],
    ['forzaAnca', 'unilaterale', 'spinta', 'tirata'],
    ['forzaGinocchio', 'laterale', 'spinta', 'tirata', 'core'],
  ],
  4: [
    ['forzaGinocchio', 'unilaterale', 'gambeIsolamento', 'polpaccio', 'core'],
    ['spinta', 'tirata', 'spinta', 'tirata', 'alzate'],
    ['forzaAnca', 'laterale', 'ischio', 'core'],
    ['spinta', 'tirata', 'curl', 'tricipiti'],
  ],
};

// Posti aggiunti per le priorità e per gli obiettivi (nella prima seduta che non li ha già, fino a due sedute).
const PER_PRIORITA = {
  forza: ['forzaAnca', 'forzaGinocchio'], potenza: ['potenzaAnca', 'saltoOrizzontale'], velocita: ['accelerazione', 'saltoOrizzontale'], frenata: ['frenata', 'laterale'],
  resistenza: ['sprint'], prevenzione: ['ischio', 'adduttori', 'polpaccio', 'caviglia'], massa: ['curl', 'tricipiti', 'alzate'], mobilita: ['mobilita'],
};
// Posti che non si riempiono se il lavoro è già fatto altrove.
const POSTI_ALTROVE = { sprint: ['accelerazione', 'sprint'], mobilita: ['mobilita'] };
const CAPACITA_OBIETTIVO = { forza: ['forza'], massa: ['massa'], atletismo: ['potenza', 'velocita'], sport: [], forma: [] };
const OBIETTIVO_DI_CAPACITA = { forza: 'forza', massa: 'massa', potenza: 'atletismo', velocita: 'atletismo' };
// Per la massa, se un muscolo resta sotto il riferimento, si prova ad aggiungere questo posto.
const POSTO_MUSCOLO = { bicipiti: 'curl', tricipiti: 'tricipiti', spalle: 'alzate', petto: 'spinta', dorsali: 'tirata', quadricipiti: 'gambeIsolamento', ischiocrurali: 'ischio', glutei: 'unilaterale' };
const STAGIONE_TESTO = { off: 'Fuori stagione', pre: 'Preparazione', in: 'In stagione', pausa: 'Pausa o recupero' };

const LIVELLO_MAX = { principiante: 2, intermedio: 3, esperto: 3 };
// Livello degli esercizi preferito a parità di scopo: i più semplici per chi inizia, intermedi con 1–3 anni, avanzati oltre.
const LIVELLO_IDEALE = { principiante: 1, intermedio: 2, esperto: 3 };
// Posti in cui l'esercizio è il lavoro principale della seduta, qualunque sia il suo ruolo nel catalogo.
const POSTI_PRINCIPALI = new Set(['forzaGinocchio', 'forzaAnca']);
// Posti mai abbinati in superset dal motore: equilibrio, mobilità e sprint chiedono attenzione o recupero completo.
const NON_ABBINARE = new Set(['caviglia', 'mobilita', 'accelerazione', 'sprint']);
const LETTERE = ['A', 'B', 'C', 'D'];

const principale = (x) => (x.pe.ruolo || ruoloDi(x.ex)) === 'principale';
const gambePesanti = (s) => s.esercizi.some((x) => x.ex.gruppo === 'gambe' && x.ex.categoria === 'forza' && principale(x));
const esplosiva = (s) => s.esercizi.some((x) => x.ex.categoria === 'pliometria' || x.ex.categoria === 'potenza');

// ---------------------------------------------------------------- scelta degli esercizi
// Criteri in ordine (il primo che distingue decide), dichiarati: non già nella scheda; non carica una zona delicata;
// allena direttamente un muscolo ancora sotto il volume di riferimento; del nucleo per l'Ultimate se lo sport è di campo;
// movimento dinamico prima della tenuta isometrica (l'isometria affianca la forza dinamica, MB50: le tenute restano tra le
// alternative); già nella scheda attuale (continuità: i progressi restano confrontabili); livello più vicino a quello adatto
// all'esperienza (a pari distanza il più semplice, salvo la forza principale di chi ha esperienza); preferito; del catalogo
// prima dei personali; nome.
const tenuta = (e) => e.measure === 'kg_time' && e.categoria !== 'condizionamento';
function ordinaCandidati(lista, { usati, ctx, preferiti, mancanti = new Set(), posto = null, continuita = new Set() }) {
  const ideale = LIVELLO_IDEALE[ctx.livello] || 1;
  const campo = sportDiCampo(ctx.sport);
  const criteri = [
    (e) => (usati.has(e.id) ? 1 : 0),
    (e) => (ctx.zone.length && zoneCaricate(e).some((z) => ctx.zone.includes(z)) ? 1 : 0),
    (e) => (mancanti.size && !muscoliDi(e).diretti.some((m) => mancanti.has(m)) ? 1 : 0),
    (e) => (campo && e.ambito !== 'ultimate' ? 1 : 0),
    (e) => (tenuta(e) ? 1 : 0),
    (e) => (continuita.size && !continuita.has(e.id) ? 1 : 0),
    // come «forza principale» d'anca prima stacchi e stacco rumeno: l'hip thrust è un complemento, non un sostituto (MB8)
    (e) => (posto === 'forzaAnca' && e.id === 'hip_thrust' ? 1 : 0),
    // ischiocrurali per chi gioca: il Nordic (con la sua progressione) è il lavoro con le prove di efficacia (MB13, MB38)
    (e) => (posto === 'ischio' && campo && e.id !== 'nordic_curl' ? 1 : 0),
    (e) => Math.abs((e.level || 1) - ideale),
    // a pari distanza: il più semplice, salvo la forza principale di chi ha già esperienza (serve un esercizio caricabile)
    (e) => (POSTI_PRINCIPALI.has(posto) && ctx.livello && ctx.livello !== 'principiante' ? -(e.level || 1) : (e.level || 1)),
    (e) => (preferiti.has(e.id) ? 0 : 1),
    (e) => (e.source === 'personale' ? 1 : 0),
  ];
  return [...lista].sort((a, b) => {
    for (const c of criteri) { const d = c(a) - c(b); if (d) return d; }
    return a.name.localeCompare(b.name, 'it');
  });
}

const candidatiPosto = (posto, candidati, livelloMax) => candidati.filter((e) => POSTI[posto].filtro(e) && (e.level || 1) <= livelloMax);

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
  const giorniDistanza = Math.ceil(p('qualita.orePrimaGara') / 24);
  const pesanti = sessions.map(gambePesanti);
  const espl = sessions.map(esplosiva);
  let migliore = null;
  for (const combo of combinazioni(disponibili, k)) {
    for (const ordine of permutazioni([...Array(k).keys()])) {
      const giorno = new Map(ordine.map((si, i) => [si, combo[i]]));
      let c1 = 0; let c2 = 0; let c3 = 0;
      for (const [si, d] of giorno) {
        if ((pesanti[si] || espl[si]) && partite.has(d)) c1++;
        else if ((pesanti[si] || espl[si]) && [...Array(giorniDistanza - 1)].some((_, i) => partite.has(giornoDopo(d, i + 1)))) c1++;
        if (pesanti[si] && campo.has(giornoDopo(d)) && !partite.has(giornoDopo(d))) c2++;
        if ((pesanti[si] || espl[si]) && campo.has(d)) c2++;
      }
      const pes = [...giorno].filter(([si]) => pesanti[si]).map(([, d]) => d);
      for (const d of pes) if (pes.includes(giornoDopo(d))) c3++;
      const gap = combo.length > 1 ? Math.min(...combo.map((d, i) => ((combo[(i + 1) % combo.length] - d + SETTE - 1) % SETTE) + 1)) : SETTE;
      const costo = [c1, c2, c3, -gap];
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
  return Object.entries(riferimento).map(([m, r]) => ({ muscolo: m, nome: nomeMuscolo(m), previsto: vf[m] || 0, obiettivo: r.min, perche: r.perche, fonte: r.fonte, mancano: Math.max(0, Math.round((r.min - (vf[m] || 0)) * 10) / 10) }))
    .sort((a, b) => b.mancano - a.mancano || a.nome.localeCompare(b.nome, 'it'));
}

function capSerie(x, ctx) {
  if (principale(x) && ctx.livello === 'principiante') return p('prescrizione.serieMaxPrincipiante');
  return principale(x) ? p('volume.serieMaxPrincipale') : p('dose.serieMaxComplementare');
}

// Aggiunge una serie alla volta dove un muscolo è sotto il riferimento: prima agli esercizi monoarticolari e complementari
// (meno affaticanti), poi ai principali, senza superare i limiti per esercizio e per seduta. Salti, potenza, mobilità e
// sprint non entrano nel volume per muscolo e non si toccano.
function aumentaVolume(sessions, exMap, riferimento, ctx, aggiunte, durata) {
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
      const chiave = `${s.name}: ${x.ex.name}`;
      aggiunte.set(chiave, (aggiunte.get(chiave) || 0) + 1);
      fatto = true;
      break;
    }
    if (!fatto) return;
  }
}

// ---------------------------------------------------------------- bozza
// opzioni: {sedute, minuti, priorita, giorni, nome, obiettivoPrimario, obiettiviSecondari, sport, faseStagione, familiaritaRpe,
// zoneDelicate, preferiti, variante}. Valori mancanti presi dal profilo. `misure`: conteggi facoltativi delle registrazioni.
// Restituisce {draft, spiegazione, vuoti, controlli, perche, correzioni, contesto, volume, metodo, avvisiZone, sedute, meta}.
export function generaBozza({ profilo = {}, esercizi = [], opzioni = {}, misure = {} }) {
  const ctx = contesto(profilo, opzioni, misure);
  const n = ctx.sedute;
  const campo = sportDiCampo(ctx.sport);
  const metodo = metodoProgressione(ctx);
  const riferimento = volumeRiferimento(ctx);
  const evitati = new Set(ctx.evitati);
  const preferiti = new Set(opzioni.preferiti || []);
  // esercizi della scheda attuale (facoltativo): a parità di scopo si tengono, così carichi e progressi restano confrontabili
  const continuita = new Set(opzioni.continuita || []);
  const variante = Math.max(0, Number(opzioni.variante) || 0);
  const livelloMax = LIVELLO_MAX[ctx.livello] || 2;
  // lavori che l'atleta fa già altrove (sprint in campo, mobilità e riscaldamento): mai nella bozza, nemmeno come variante di un altro posto
  const altrove = ctx.altrove || [];
  const candidati = esercizi.filter((e) => !e.archived && !evitati.has(e.id) && !giaFattoAltrove(e, altrove) && attrezzaturaPerScheda(e, ctx.attrezzatura) !== 'manca');
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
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
  if (evitati.size) spiegazione.push(`Esclusi ${evitati.size} esercizi che hai scelto di evitare.`);
  if (continuita.size) spiegazione.push('A parità di scopo si tengono gli esercizi della scheda attuale: carichi e progressi restano confrontabili. Per cambiarli usa «Altri esercizi» o sostituiscili.');
  if (variante) spiegazione.push('Altri esercizi: a parità di scopo sono stati scelti esercizi diversi, dove ce ne sono.');

  // ---- posti per seduta
  const modelli = campo || ctx.primario === 'atletismo' ? MODELLI_CAMPO : MODELLI_PALESTRA;
  const postiAltrove = new Set(altrove.flatMap((k) => POSTI_ALTROVE[k] || []));
  const piano = modelli[n].map((posti) => posti.filter((x) => !postiAltrove.has(x)));
  const aggiungiPosti = (k, perche) => {
    const extra = (PER_PRIORITA[k] || []).filter((x) => !postiAltrove.has(x));
    let aggiunti = 0;
    for (const s of piano) {
      if (aggiunti >= Math.min(p('dose.forzaEsposizioni'), n)) break;
      const posto = extra.find((x) => !s.includes(x)) || null;
      if (posto) { s.push(posto); aggiunti++; }
    }
    if (aggiunti) spiegazione.push(`${perche}: ${aggiunti === 1 ? 'un posto in più' : `un posto in più in ${aggiunti} sedute`}${perche.startsWith('Priorità') ? ', e una serie in più negli esercizi che la allenano' : ''}.`);
  };
  const forzaInCoppia = n >= p('dose.forzaEsposizioni'); // con più sedute la forza si distribuisce dopo (squat e stacco in 2 sedute)
  for (const k of ctx.priorita) if (k !== 'forza' || !forzaInCoppia) aggiungiPosti(k, `Priorità «${PRIORITA[k]}»`);
  for (const k of capacitaObiettivi) if (!ctx.priorita.includes(k) && (k !== 'forza' || !forzaInCoppia)) aggiungiPosti(k, `Obiettivo «${OBIETTIVI[OBIETTIVO_DI_CAPACITA[k]]}»`);

  // ---- scelta degli esercizi e prescrizione
  const durata = (s) => durataSeduta({ exercises: s.esercizi.map((x) => x.pe) }, exMap).minuti;
  const usati = new Set();
  const vuoti = [];
  const perche = {};
  const posti = {};
  const principaliVisti = new Set();
  const prescrivi = (ex, posto) => {
    const ruolo = POSTI_PRINCIPALI.has(posto) ? 'principale' : ruoloDi(ex);
    const chiave = `${ex.pattern}:${ex.laterality === 'unilaterale' ? 'u' : 'b'}`;
    const scopo = scopoEsercizio(ex, ctx, { secondaVolta: ruolo === 'principale' && principaliVisti.has(chiave), metodo: metodo.tipo, ruolo });
    if (ruolo === 'principale') principaliVisti.add(chiave);
    const c = prescrizioneConsigliata(ex, { profilo: profiloPrescrizione, ruolo, scopo, metodo: metodo.tipo, usaRpe: ctx.usaRpe });
    if (POSTI_PRINCIPALI.has(posto) && ruoloDi(ex) !== 'principale') c.pe.ruolo = 'principale';
    perche[c.pe.id] = c;
    posti[c.pe.id] = posto;
    const nomeScopo = { ipertrofia: 'massa muscolare', moderata: 'seduta moderata', forza: 'forza' }[scopo];
    // minimo della prevenzione quando manca il tempo: le serie della sua prescrizione senza la serie in più della priorità
    // (la prevenzione non si toglie mai, ma la serie in più non vale più delle serie dei lavori principali)
    const base = ex.categoria === 'prevenzione' && ctx.priorita.length
      ? prescrizioneConsigliata(ex, { profilo: { ...profiloPrescrizione, priorita: [] }, ruolo, scopo, metodo: metodo.tipo, usaRpe: ctx.usaRpe }).pe.sets
      : c.pe.sets;
    return { ex, posto, base, pe: { ...c.pe, rationale: `${POSTI[posto].titolo[0].toUpperCase()}${POSTI[posto].titolo.slice(1)}${nomeScopo ? ` · scopo ${nomeScopo}` : ''} (creazione guidata).` } };
  };
  const sessions = [];
  const mancanti = () => new Set(confrontoVolume(comeVersione(sessions), exMap, riferimento).filter((v) => v.mancano > 0).map((v) => v.muscolo));
  piano.forEach((lista, i) => {
    const ordinati = [...lista].sort((a, b) => POSTI[a].ordine - POSTI[b].ordine);
    const voci = [];
    sessions.push({ id: uid('ses'), name: `Seduta ${LETTERE[i]}`, order: i, weekdays: [], esercizi: voci });
    for (const posto of ordinati) {
      const possibili = ordinaCandidati(candidatiPosto(posto, candidati, livelloMax), { usati, ctx, preferiti, mancanti: mancanti(), posto, continuita }).filter((e) => !voci.some((x) => x.ex.id === e.id));
      if (!possibili.length) { vuoti.push(POSTI[posto].titolo); continue; }
      const nuovi = possibili.filter((e) => !usati.has(e.id));
      const tra = nuovi.length ? nuovi : possibili;
      const scelta = tra[variante % Math.min(tra.length, p('motore.alternativePosto'))];
      usati.add(scelta.id);
      voci.push(prescrivi(scelta, posto));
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
  const abbinabile = (x) => !NON_ABBINARE.has(x.posto) && !principale(x);
  const sistema = (s) => {
    const v = s.esercizi;
    v.sort((a, b) => POSTI[a.posto].ordine - POSTI[b.posto].ordine);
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
  const aggiungiInSeduta = (posto, s, { entroTempo = false } = {}) => {
    const lista = ordinaCandidati(candidatiPosto(posto, candidati, livelloMax), { usati, ctx, preferiti, mancanti: mancanti(), posto, continuita }).filter((e) => !s.esercizi.some((x) => x.ex.id === e.id));
    if (!lista.length) return null;
    const voce = prescrivi(lista[0], posto);
    s.esercizi.push(voce);
    sistema(s);
    if (entroTempo && ctx.minuti && durata(s) > ctx.minuti) { s.esercizi.splice(s.esercizi.indexOf(voce), 1); sistema(s); return null; }
    usati.add(lista[0].id);
    return voce;
  };
  for (const s of sessions) sistema(s);

  // ---- correzioni automatiche che aggiungono esercizi (prima del volume)
  const correzioni = [];
  const forzaChiesta = ctx.primario === 'forza' || ctx.secondari.includes('forza') || ctx.priorita.includes('forza');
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

  // caviglia: la zona più colpita nell'Ultimate insieme al ginocchio; l'equilibrio su una gamba ha la prova più chiara (calcio,
  // MB53). Poco tempo e nessuna fatica: si aggiunge prima delle serie in più per il volume, nelle sedute più brevi e solo se ci sta,
  // fino a `motore.cavigliaSedute`; se non ci sta non si toglie altro lavoro: lo si dice e si propone di farlo nel riscaldamento.
  if (campo) {
    const conCaviglia = () => sessions.filter((x) => x.esercizi.some((y) => y.posto === 'caviglia')).length;
    for (const s of [...sessions].sort((a, b) => durata(a) - durata(b))) {
      if (conCaviglia() >= p('motore.cavigliaSedute')) break;
      if (s.esercizi.some((y) => y.posto === 'caviglia')) continue;
      const voce = aggiungiInSeduta('caviglia', s, { entroTempo: true });
      if (voce) correzioni.push(`${s.name}: aggiunto ${voce.ex.name} a inizio seduta: la caviglia è tra le zone più colpite nell'Ultimate e nel calcio gli esercizi di equilibrio riducono le distorsioni (MB53).`);
    }
    if (conCaviglia() < p('motore.cavigliaSedute') && candidatiPosto('caviglia', candidati, livelloMax).length) {
      spiegazione.push(`Equilibrio su una gamba non aggiunto perché le sedute sono già piene per i ${ctx.minuti} minuti: puoi farlo nel riscaldamento in campo, pochi minuti una volta a settimana (MB53).`);
    }
  }

  // ---- volume per muscolo
  const aggiunte = new Map();
  aumentaVolume(sessions, exMap, riferimento, ctx, aggiunte, durata);
  if (ctx.primario === 'massa' || ctx.secondari.includes('massa')) {
    for (const v of confrontoVolume(comeVersione(sessions), exMap, riferimento).filter((x) => x.mancano > 0)) {
      const posto = POSTO_MUSCOLO[v.muscolo];
      if (!posto) continue;
      const s = sessions.filter((x) => !x.esercizi.some((y) => y.posto === posto)).sort((a, b) => durata(a) - durata(b))[0];
      const voce = s ? aggiungiInSeduta(posto, s, { entroTempo: true }) : null;
      if (voce) correzioni.push(`${s.name}: aggiunto ${voce.ex.name} perché il volume di «${v.nome}» era sotto il riferimento.`);
    }
    aumentaVolume(sessions, exMap, riferimento, ctx, aggiunte, durata);
  }
  if (aggiunte.size) spiegazione.push(`Volume per muscolo (serie indirette contate a metà, MB41): serie aggiunte a ${[...aggiunte].map(([k, v]) => `${k} (+${v})`).join('; ')}.`);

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
  const tolti = [];
  if (ctx.minuti) {
    for (const s of sessions) {
      if (!supersetSempre && opzioni.superset !== false && durata(s) > ctx.minuti) { supersetPerTempo.add(s); sistema(s); }
      const togli = (x) => { s.esercizi.splice(s.esercizi.indexOf(x), 1); sistema(s); tolti.push({ s, nome: x.ex.name, via: true }); };
      const menoSerie = (x) => { x.pe.sets -= 1; const t = tolti.find((y) => y.s === s && y.nome === x.ex.name && !y.via); if (t) t.n += 1; else tolti.push({ s, nome: x.ex.name, n: 1 }); };
      const togliibili = () => s.esercizi.filter((x) => POSTI[x.posto].facoltativo && !protette.some((k) => qualitaDi(x.ex).has(k)));
      while (durata(s) > ctx.minuti && togliibili().length) togli(togliibili().pop());
      const facoltativi = () => s.esercizi.filter((x) => POSTI[x.posto].facoltativo);
      while (durata(s) > ctx.minuti && facoltativi().length > 1) togli(facoltativi().pop());
      const complementari = () => s.esercizi.filter((x) => !principale(x) && x.pe.sets > (x.ex.categoria === 'prevenzione' ? x.base : p('volume.serieMinPrincipale')));
      while (durata(s) > ctx.minuti && complementari().length) menoSerie(complementari().sort((a, b) => b.pe.sets - a.pe.sets)[0]);
      const principali = () => s.esercizi.filter((x) => principale(x) && x.pe.sets > p('volume.serieMinPrincipale'));
      while (durata(s) > ctx.minuti && principali().length) menoSerie(principali().sort((a, b) => b.pe.sets - a.pe.sets)[0]);
      // ultima possibilità: si toglie un esercizio complementare intero (dal fondo della seduta), mai principale, di
      // prevenzione o legato a una priorità, e mai l'ultimo della sua capacità nella seduta
      const interi = () => s.esercizi.filter((x) => !principale(x) && x.ex.categoria !== 'prevenzione' && !ctx.priorita.some((k) => qualitaDi(x.ex).has(k))
        && s.esercizi.some((y) => y !== x && y.ex.categoria === x.ex.categoria));
      while (durata(s) > ctx.minuti && interi().length) togli(interi().pop());
    }
    if (tolti.length) {
      const perSeduta = sessions.map((s) => ({ s, voci: tolti.filter((t) => t.s === s).map((t) => (t.via ? `tolto ${t.nome}` : `${t.nome} con ${t.n === 1 ? 'una serie' : `${t.n} serie`} in meno`)) })).filter((x) => x.voci.length);
      spiegazione.push(`Per stare nei ${ctx.minuti} minuti: ${perSeduta.map((x) => `${x.s.name}: ${x.voci.join(', ')}`).join('; ')}.`);
    }
    const lunghe = sessions.filter((s) => durata(s) > ctx.minuti);
    spiegazione.push(lunghe.length ? `${lunghe.map((s) => s.name).join(', ')}: ancora oltre i ${ctx.minuti} minuti senza togliere lavoro principale o di prevenzione; scegli tu che cosa accorciare (vedi i controlli).` : `Ogni seduta è stimata entro i ${ctx.minuti} minuti disponibili.`);
  }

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
  if (vuoti.length) spiegazione.push(`Posti non riempiti (nessun esercizio adatto con i filtri attuali): ${[...new Set(vuoti)].join(', ')}.`);

  const draft = {
    name: opzioni.nome || 'Scheda guidata',
    goal: `${OBIETTIVI[ctx.primario]}${ctx.secondari.length ? ` (+ ${ctx.secondari.map((k) => OBIETTIVI[k].toLowerCase()).join(', ')})` : ''}${ctx.priorita.length ? ` · priorità: ${ctx.priorita.map((k) => PRIORITA[k].toLowerCase()).join(', ')}` : ''}`,
    sessions: sessions.map(({ esercizi: es, ...s }) => ({ ...s, exercises: es.map((x) => x.pe) })),
  };
  const profiloControlli = { ...profilo, minutiSeduta: ctx.minuti ?? profilo.minutiSeduta, priorita: ctx.priorita };
  const controlli = controlliProgramma({ version: draft, exMap, profile: profiloControlli });
  return {
    draft, spiegazione, vuoti: [...new Set(vuoti)], controlli, perche, correzioni, contesto: ctx.dati, volume, metodo, avvisiZone, sedute,
    meta: { posti, opzioni: { ...opzioni }, livelloMax },
  };
}

// ---------------------------------------------------------------- sostituzioni nella bozza
// Alternative per un esercizio della bozza: stesso posto (stesso scopo nella seduta), stessi filtri del profilo, non già
// nella stessa seduta, ordinate con gli stessi criteri della scelta.
export function alternativePosto(risultato, peId, { profilo = {}, esercizi = [] } = {}) {
  const posto = risultato?.meta?.posti?.[peId];
  if (!posto) return [];
  const ctx = contesto(profilo, risultato.meta.opzioni);
  const evitati = new Set(ctx.evitati);
  const s = risultato.draft.sessions.find((x) => x.exercises.some((pe) => pe.id === peId));
  const presenti = new Set(s.exercises.map((pe) => pe.exerciseId));
  const usati = new Set(risultato.draft.sessions.flatMap((x) => x.exercises.map((pe) => pe.exerciseId)));
  const candidati = esercizi.filter((e) => !e.archived && !evitati.has(e.id) && !presenti.has(e.id) && attrezzaturaPerScheda(e, ctx.attrezzatura) !== 'manca');
  return ordinaCandidati(candidatiPosto(posto, candidati, risultato.meta.livelloMax), { usati, ctx, preferiti: new Set(risultato.meta.opzioni.preferiti || []), posto })
    .slice(0, p('motore.alternativePosto'));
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
  const ruolo = POSTI_PRINCIPALI.has(posto) ? 'principale' : ruoloDi(nuovo);
  const secondaVolta = ruolo === 'principale' && prima.some((pe) => { const e = exMap.get(pe.exerciseId); return e && e.pattern === nuovo.pattern && (pe.ruolo === 'principale' || ruoloDi(e) === 'principale'); });
  const scopo = scopoEsercizio(nuovo, ctx, { secondaVolta, metodo: metodo.tipo, ruolo });
  const c = prescrizioneConsigliata(nuovo, { profilo: { ...profilo, priorita: ctx.priorita, faseStagione: STAGIONE_TESTO[ctx.stagione] || '' }, ruolo, scopo, metodo: metodo.tipo, usaRpe: ctx.usaRpe });
  if (POSTI_PRINCIPALI.has(posto)) c.pe.ruolo = 'principale';
  const pe = { ...c.pe, sets: vecchioEx?.measure === nuovo.measure ? vecchio.sets : c.pe.sets, rationale: `${vecchio.rationale || ''} Sostituisce ${vecchioEx?.name || vecchio.exerciseId}.`.trim() };
  if (vecchio.abbinato) pe.abbinato = true;
  s.exercises[i] = pe;
  // il nuovo esercizio può non essere compatibile con il compagno: la coppia si scioglie (normalizza), mai un blocco
  s.exercises = normalizza(s.exercises, exMap).exercises;
  const posti = { ...risultato.meta.posti, [pe.id]: posto };
  delete posti[peId];
  const perche = { ...risultato.perche, [pe.id]: c };
  delete perche[peId];
  const volume = confrontoVolume(draft, exMap, volumeRiferimento(ctx));
  const controlli = controlliProgramma({ version: draft, exMap, profile: { ...profilo, minutiSeduta: ctx.minuti ?? profilo.minutiSeduta, priorita: ctx.priorita } });
  const avvisiZone = (risultato.avvisiZone || []).filter((a) => a.peId !== peId);
  const z = zoneCaricate(nuovo).filter((k) => ctx.zone.includes(k));
  if (z.length) avvisiZone.push({ seduta: s.name, esercizio: nuovo.name, peId: pe.id, zone: z.map((k) => ZONE_DELICATE[k].toLowerCase()), piuFacili: (nuovo.regress || []).map((id) => exMap.get(id)?.name).filter(Boolean) });
  return { ...risultato, draft, perche, controlli, volume, avvisiZone, meta: { ...risultato.meta, posti } };
}
