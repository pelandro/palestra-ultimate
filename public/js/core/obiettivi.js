// Obiettivi, contesto dell'atleta e regole del motore di creazione delle schede (0.20.0). Dati puri.
//
// Che cosa fa:
//  - legge profilo e scelte della creazione guidata e dice, per ogni dato, da dove viene: «dichiarato» (scritto
//    dall'utente), «misurato» (test e sedute registrate), «stimato» (calcolato dall'app), «predefinito» (scelta dell'app
//    perché il dato manca) o «mancante»; dice anche a che cosa serve, così nessuna domanda è inutile;
//  - mette in ordine gli obiettivi (uno primario, fino a due secondari) e ne ricava il volume di riferimento per muscolo
//    (con il conteggio frazionario di core/muscoli.js), lo scopo di ogni esercizio e il metodo di progressione.
//
// Fonti in docs/kit/06 (MB41–MB49) e docs/kit/05 (MB32–MB40). Ogni numero sta in parametri.js con la provenienza; le
// combinazioni di più obiettivi e i valori senza una ricerca precisa sono «scelte applicate» e sono dette tali.
import { p } from './parametri.js';
import { PRIORITA, OBIETTIVI_SECONDARI, ZONE_DELICATE, FATTO_ALTROVE, MUSCOLI_CRESCITA, MUSCOLI_MAX } from './profile.js';
import { livelloAtleta } from './prescrizione.js';
import { MUSCOLI, monoarticolare, muscoliDi } from './muscoli.js';
import { ruoloDi } from './catalog.js';
import { GIORNI_NOMI } from './dates.js';
import { faseDaMesi } from './fase.js';

export const OBIETTIVI = OBIETTIVI_SECONDARI; // stesse chiavi per primario e secondari
export const PRIMARIO_DA_TESTO = { 'Forza': 'forza', 'Massa muscolare': 'massa', 'Potenza e velocità': 'atletismo', 'Prestazione nello sport': 'sport', 'Forma fisica generale': 'forma' };
export const SPORT_DA_TESTO = { 'Ultimate': 'ultimate', 'Altro sport con corsa, salti e cambi di direzione': 'corsa', 'Sport senza corsa né salti': 'altro', 'Nessuno sport': 'nessuno' };
export const STAGIONE_DA_TESTO = { 'Fuori stagione': 'off', 'Preparazione': 'pre', 'In stagione': 'in', 'Pausa o recupero': 'pausa' };
export const STAGIONI = { off: 'fuori stagione', pre: 'preparazione', in: 'in stagione', pausa: 'pausa o recupero' };
export const ORIGINI = { dichiarato: 'dichiarato', misurato: 'misurato', stimato: 'stimato', predefinito: 'scelta dell\'app', mancante: 'mancante' };

// Lo sport fa correre, saltare e cambiare direzione? Allora la scheda comprende salti, frenate e la prevenzione di chi corre.
export const sportDiCampo = (sport) => sport === 'ultimate' || sport === 'corsa';

// Contesto: tutto ciò che il motore usa, con origine e uso di ogni dato. `opzioni` sono le scelte fatte nella guida
// (hanno la precedenza sul profilo); `misure` facoltative: {test: n risultati, massimali: n, gare: {future, passate}} dalle registrazioni.
export function contesto(profilo = {}, opzioni = {}, misure = {}) {
  const dati = [];
  const dato = (chiave, etichetta, valore, origine, uso) => { dati.push({ chiave, etichetta, valore, origine, uso }); return valore; };
  const vuoto = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);

  const sportTesto = opzioni.sport ?? profilo.sport;
  const sport = SPORT_DA_TESTO[sportTesto] || null;
  const sportFinale = sport || 'ultimate';
  dato('sport', 'Sport', sport ? sportTesto : 'Ultimate (l\'app nasce per l\'Ultimate)', sport ? 'dichiarato' : 'predefinito', 'salti, frenate, sprint e prevenzione di chi corre');

  const primTesto = opzioni.obiettivoPrimario ?? profilo.obiettivoPrimario;
  let primario = PRIMARIO_DA_TESTO[primTesto] || null;
  const origPrim = primario ? 'dichiarato' : 'predefinito';
  if (!primario) primario = sportDiCampo(sportFinale) ? 'sport' : 'forma';
  dato('obiettivoPrimario', 'Obiettivo principale', OBIETTIVI[primario], origPrim, 'volume, ripetizioni, sforzo e recuperi');
  const secondari = [...new Set((opzioni.obiettiviSecondari ?? profilo.obiettiviSecondari ?? []).filter((k) => k in OBIETTIVI && k !== primario))].slice(0, 2);
  dato('obiettiviSecondari', 'Obiettivi secondari', secondari.map((k) => OBIETTIVI[k]).join(', ') || 'nessuno', secondari.length ? 'dichiarato' : 'mancante', 'metà del volume di riferimento del primario');

  const stTesto = opzioni.faseStagione ?? profilo.faseStagione;
  let stagione = STAGIONE_DA_TESTO[stTesto] || null;
  // Senza risposta, la fase si STIMA: prima dal calendario (misure.gare: {future, passate}, core/fase.js gareVicine: gare in arrivo
  // e anche nelle ultime settimane = in corso; solo in arrivo = preparazione), poi dai mesi della stagione del profilo (faseDaMesi,
  // con misure.oggi). Stima dichiarata, mai un dato dell'utente; la risposta dell'utente vince sempre.
  const mesi = (opzioni.mesiStagione ?? profilo.mesiStagione ?? []).filter(Number.isInteger); // i mesi fuori da 1–12 li scarta faseDaMesi
  const daGare = sportDiCampo(sportFinale) && misure.gare?.future > 0 ? (misure.gare.passate > 0 ? 'in' : 'pre') : null;
  const daMesi = sportDiCampo(sportFinale) && !daGare && mesi.length ? faseDaMesi(mesi, misure.oggi) : null;
  const stima = daGare || daMesi;
  const testoStima = daGare ? `dal calendario: ${misure.gare.future} ${misure.gare.future === 1 ? 'gara' : 'gare'} in arrivo${misure.gare.passate ? ` e ${misure.gare.passate} nelle ultime settimane` : ''}` : daMesi ? 'dai mesi della stagione indicati nel profilo' : '';
  let stagioneStimata = false;
  if (!stagione && stima) { stagione = stima; stagioneStimata = true; }
  // una risposta vecchia (per esempio «in stagione» rimasta da novembre) si segnala, non si cambia: «fuori stagione» e «pausa» sono compatibili
  const gruppo = (x) => (x === 'pausa' ? 'off' : x);
  const stagioneDiversa = !stagioneStimata && stagione && stima && gruppo(stima) !== gruppo(stagione) ? stima : null;
  if (sportDiCampo(sportFinale) || sport === 'altro') {
    dato('faseStagione', 'Fase della stagione', stagioneStimata ? `${STAGIONI[stagione]} (stimata ${testoStima})` : `${stTesto || 'non indicata'}${stagioneDiversa ? ` (ma ${testoStima} sembra «${STAGIONI[stagioneDiversa]}»: se è cambiata, aggiorna la risposta)` : ''}`,
      stagione ? (stagioneStimata ? 'stimato' : 'dichiarato') : 'mancante', 'volume di mantenimento in stagione e sforzo in pausa');
  }

  const livello = livelloAtleta(profilo);
  dato('esperienzaPalestra', 'Esperienza in palestra', profilo.esperienzaPalestra || 'non indicata', livello ? 'dichiarato' : 'mancante', 'livello degli esercizi, volume e metodo di progressione');
  const eta = Number(opzioni.eta ?? profilo.eta) || null;
  const ragazzo = !!eta && eta < p('eta.adulto');
  const anziano = !!eta && eta >= p('eta.anziano');
  if (ragazzo || anziano) dato('eta', 'Età', `${eta} anni`, 'dichiarato', anziano ? 'equilibrio, salita veloce con carichi moderati, esercizi stabili' : 'ripetizioni non troppo basse e un adulto competente che segue');
  const rpeTesto = opzioni.familiaritaRpe ?? profilo.familiaritaRpe;
  const usaRpe = rpeTesto === 'Sì, abitualmente' || rpeTesto === 'Un po\'';
  dato('familiaritaRpe', 'RPE e ripetizioni in riserva', rpeTesto || 'non indicato', rpeTesto ? 'dichiarato' : 'mancante', 'sforzo indicato come obiettivo o solo come guida');

  // Fino a `motore.seduteSenzaStoria` sedute a chiunque; di più solo a chi non gioca, ha esperienza e ne sostiene già abbastanza
  // (misure.sostenuto: core/sostenuto.js). Se se ne chiedono di più lo si dice, non si tace.
  const chieste = Math.min(p('motore.seduteMassime'), Math.max(1, Number(opzioni.sedute ?? profilo.giorniSettimana) || 2));
  const sedute = Math.min(chieste, seduteConsentite({ sport: sportFinale, livello, sostenuto: misure.sostenuto }));
  // `opzioni.predefiniti`: campi che l'interfaccia ha riempito con un valore predefinito (non scelti dall'utente)
  const predef = new Set(opzioni.predefiniti || []);
  dato('sedute', 'Sedute a settimana', chieste > sedute ? `${sedute} (ne hai indicate ${chieste})` : sedute, (!vuoto(opzioni.sedute) || !vuoto(profilo.giorniSettimana)) && !predef.has('giorniSettimana') ? 'dichiarato' : 'predefinito', chieste > sedute ? `oltre ${sedute} solo senza sport di campo, con esperienza e dopo alcune settimane con almeno ${p('motore.seduteSenzaStoria')} sedute svolte` : 'numero di sedute e distribuzione');
  const minuti = Number(opzioni.minuti ?? profilo.minutiSeduta) || null;
  dato('minuti', 'Minuti per seduta', minuti || 'non indicati', !minuti ? 'mancante' : predef.has('minutiSeduta') ? 'predefinito' : 'dichiarato', 'quanto lavoro entra in una seduta');
  const giorni = ((opzioni.giorni?.length ? opzioni.giorni : profilo.giorniDisponibili) || []).filter((d) => Number.isInteger(d) && d >= 1 && d <= GIORNI_NOMI.length);
  dato('giorni', 'Giorni disponibili', giorni.length ? giorni : 'non indicati', giorni.length ? 'dichiarato' : 'mancante', 'giorni delle sedute, lontano dalle partite');
  const campo = (profilo.giorniCampo || []).filter(Number.isInteger);
  const partite = (profilo.giorniPartita || []).filter(Number.isInteger);
  if (sportDiCampo(sportFinale)) {
    dato('giorniCampo', 'Giorni di campo', campo.length ? campo : 'non indicati', campo.length ? 'dichiarato' : 'mancante', 'niente gambe pesanti il giorno prima, se possibile');
    dato('giorniPartita', 'Giorni di partita', partite.length ? partite : 'non indicati', partite.length ? 'dichiarato' : 'mancante', 'niente forza o salti nelle 48 ore prima');
  }
  const priorita = (opzioni.priorita ?? profilo.priorita ?? []).filter((k) => k in PRIORITA);
  dato('priorita', 'Priorità', priorita.map((k) => PRIORITA[k]).join(', ') || 'nessuna', priorita.length ? 'dichiarato' : 'mancante', 'un posto e una serie in più per ciò che è prioritario');
  const muscoli = (k) => [...new Set(opzioni[k] ?? profilo[k] ?? [])].filter((m) => m in MUSCOLI_CRESCITA);
  const crescere = muscoli('muscoliCrescere').slice(0, MUSCOLI_MAX);
  const mantenere = muscoli('muscoliMantenere').filter((m) => !crescere.includes(m));
  if (crescere.length) dato('muscoliCrescere', 'Muscoli da far crescere', crescere.map((m) => MUSCOLI_CRESCITA[m]).join(', '), 'dichiarato', 'più serie qui, meno dove basta mantenere');
  if (mantenere.length) dato('muscoliMantenere', 'Muscoli da mantenere', mantenere.map((m) => MUSCOLI_CRESCITA[m]).join(', '), 'dichiarato', 'poche serie: i primi a cedere tempo');
  const attrezzatura = profilo.attrezzatura || [];
  dato('attrezzatura', 'Attrezzatura', attrezzatura.length ? `${attrezzatura.length} voci` : 'non indicata (nessun esercizio escluso)', attrezzatura.length ? 'dichiarato' : 'mancante', 'solo esercizi che puoi fare');
  const zone = (opzioni.zoneDelicate ?? profilo.zoneDelicate ?? []).filter((k) => k in ZONE_DELICATE);
  dato('zoneDelicate', 'Zone delicate', zone.map((k) => ZONE_DELICATE[k]).join(', ') || 'nessuna', zone.length ? 'dichiarato' : 'mancante', 'segnalare gli esercizi che le caricano molto (senza diagnosi)');
  const altrove = (opzioni.fattoAltrove ?? profilo.fattoAltrove ?? []).filter((k) => k in FATTO_ALTROVE);
  if (altrove.length) dato('fattoAltrove', 'Lavori che fai già altrove', altrove.map((k) => FATTO_ALTROVE[k].replace(/ \(.*\)$/, '').toLowerCase()).join(', '), 'dichiarato', 'non inseriti nella bozza né contati nel tempo');
  const bersagli = [...new Set(opzioni.eserciziObiettivo ?? profilo.eserciziObiettivo ?? [])].slice(0, p('dose.eserciziObiettivo'));
  if (bersagli.length) dato('eserciziObiettivo', 'Esercizi obiettivo', `${bersagli.length}`, 'dichiarato', 'primi nella seduta e in due sedute a settimana');
  if (misure.sostenuto) dato('sostenuto', 'Volume abituale', `${misure.sostenuto.sedute} ${misure.sostenuto.sedute === 1 ? 'seduta' : 'sedute'} a settimana, circa ${Math.round(misure.sostenuto.serie || 0)} serie`, 'misurato', 'il volume della scheda nuova non salta di colpo');
  const evitati = profilo.eserciziEvitati || [];
  if (evitati.length) dato('eserciziEvitati', 'Esercizi da evitare', `${evitati.length}`, 'dichiarato', 'esclusi dalla bozza');
  if (misure.test) dato('test', 'Test atletici registrati', misure.test, 'misurato', 'nessuna decisione della bozza: servono a vedere i progressi');
  if (misure.massimali) dato('massimali', 'Massimali', misure.massimali, misure.massimaliTestati ? 'misurato' : 'stimato', 'il carico si propone in seduta (ultimo usato, massimale testato o stimato), non nella bozza');

  return {
    dati, sport: sportFinale, sportDichiarato: !!sport, primario, secondari, stagione, stagioneStimata, stagioneDiversa, stagioneStimataDa: stagioneStimata ? (daGare ? 'gare' : 'mesi') : null, livello, usaRpe,
    sedute, minuti, giorni, campo, partite, priorita, crescere, mantenere, attrezzatura, zone, evitati, altrove, bersagli, chieste, ragazzo, anziano, sostenuto: misure.sostenuto || null,
  };
}

// Quante sedute a settimana si possono proporre: vedi `motore.seduteSenzaStoria`.
export function seduteConsentite({ sport, livello, sostenuto }) {
  const base = p('motore.seduteSenzaStoria');
  return !sportDiCampo(sport) && livello && livello !== 'principiante' && sostenuto?.sedute >= base ? p('motore.seduteMassime') : base;
}

// ---------------------------------------------------------------- volume di riferimento per muscolo
const MUSCOLI_MASSA = ['quadricipiti', 'glutei', 'ischiocrurali', 'petto', 'dorsali', 'spalle', 'bicipiti', 'tricipiti'];
const MUSCOLI_GAMBE = ['quadricipiti', 'glutei', 'ischiocrurali'];
const MUSCOLI_ALTO = ['petto', 'dorsali'];

// Volume minimo di riferimento (serie frazionarie a settimana) per muscolo: {muscolo: {min, perche, fonte}}.
// Per ogni obiettivo si calcola un riferimento; un muscolo prende il più alto. I secondari valgono `dose.secondarioPct`.
export function volumeRiferimento(ctx) {
  const quota = p('dose.secondarioPct') / 100;
  const forza = p('dose.forzaEsposizioni') * p('dose.forzaSerieEsposizione');
  const massa = ctx.livello && ctx.livello !== 'principiante' ? p('dose.ipertrofiaAllenato') : p('dose.ipertrofiaMin');
  const fonteMassa = ctx.livello && ctx.livello !== 'principiante' ? 'dose.ipertrofiaAllenato' : 'dose.ipertrofiaMin';
  const out = {};
  const metti = (muscoli, v, perche, fonte) => {
    for (const m of muscoli) if (!out[m] || out[m].min < v) out[m] = { min: Math.round(v * 10) / 10, perche, fonte };
  };
  const perObiettivo = (k, fattore, etichetta) => {
    if (k === 'massa') metti(MUSCOLI_MASSA, massa * fattore, `${etichetta} massa muscolare`, fonteMassa);
    if (k === 'forza' || k === 'forma') { metti(MUSCOLI_GAMBE, forza * fattore, `${etichetta} ${OBIETTIVI[k].toLowerCase()}`, 'dose.forzaSerieEsposizione'); metti(MUSCOLI_ALTO, forza * fattore, `${etichetta} ${OBIETTIVI[k].toLowerCase()}`, 'dose.forzaSerieEsposizione'); }
    if (k === 'sport' || k === 'atletismo') { metti(MUSCOLI_GAMBE, forza * fattore, `${etichetta} ${OBIETTIVI[k].toLowerCase()} (gambe)`, 'dose.forzaSerieEsposizione'); metti(MUSCOLI_ALTO, Math.max(p('dose.minimoMuscolo'), forza * fattore * quota), `${etichetta} ${OBIETTIVI[k].toLowerCase()} (parte alta come secondaria)`, 'dose.secondarioPct'); }
  };
  perObiettivo(ctx.primario, 1, 'obiettivo principale:');
  for (const k of ctx.secondari) perObiettivo(k, quota, 'obiettivo secondario:');
  if (ctx.stagione === 'in' || ctx.stagione === 'pausa') {
    for (const m of Object.keys(out)) if (out[m].min > p('dose.mantenimentoSerie')) out[m] = { min: p('dose.mantenimentoSerie'), perche: `${STAGIONI[ctx.stagione]}: volume di mantenimento`, fonte: 'dose.mantenimentoSerie' };
  }
  // muscoli scelti (0.64): da mantenere al più il mantenimento; da far crescere il riferimento della massa, anche in stagione (il minimo
  // per crescere, perché si gioca già). In pausa niente crescita. Con la massa come obiettivo gli altri scendono al minimo per crescere
  const scelti = ctx.stagione === 'pausa' ? [] : ctx.crescere || [];
  const allenato = ctx.livello && ctx.livello !== 'principiante';
  if (scelti.length && ctx.primario === 'massa') for (const m of Object.keys(out)) if (out[m].min > p('dose.ipertrofiaMin')) out[m] = { ...out[m], min: p('dose.ipertrofiaMin'), fonte: 'dose.ipertrofiaMin', perche: `${out[m].perche}; la precedenza va ai muscoli scelti` };
  for (const m of ctx.mantenere || []) if (out[m]?.min > p('dose.mantenimentoSerie')) out[m] = { min: p('dose.mantenimentoSerie'), perche: 'da mantenere: lo hai scelto tu', fonte: 'dose.mantenimentoSerie' };
  for (const m of scelti) {
    const [min, fonte] = ctx.stagione === 'in' ? [p('dose.ipertrofiaMin'), 'dose.ipertrofiaMin'] : ctx.primario === 'massa' && allenato ? [p('priorita.crescitaConMassa'), 'priorita.crescitaConMassa'] : [massa, fonteMassa];
    out[m] = { min: Math.max(min, out[m]?.min || 0), perche: `da far crescere: lo hai scelto tu${ctx.stagione === 'in' ? ' (in stagione il minimo per crescere)' : ''}`, fonte, crescere: true };
  }
  // si riparte dal volume sostenuto: un muscolo non passa di colpo oltre `volume.saltoSettimana` volte quello delle ultime
  // settimane (mai sotto il mantenimento). Solo con dati; il riferimento pieno resta scritto accanto.
  if (ctx.sostenuto) for (const m of Object.keys(out)) {
    const abituale = ctx.sostenuto.muscoli[m] || 0;
    const tetto = Math.round(Math.max(p('dose.mantenimentoSerie'), abituale * p('volume.saltoSettimana')));
    if (out[m].min > tetto) out[m] = { ...out[m], min: tetto, pieno: out[m].min, perche: `${out[m].perche}; si parte dal tuo volume abituale (${String(abituale).replace('.', ',')} serie), poi si sale verso ${String(out[m].min).replace('.', ',')}` };
  }
  return out;
}

export const nomeMuscolo = (m) => MUSCOLI[m] || m;

// ---------------------------------------------------------------- scopo di un esercizio e metodo di progressione
// Scopo (prescrizione.js, SCOPI) di un esercizio di forza: forza, moderata (seconda seduta dello stesso movimento con la
// progressione ondulata) o massa muscolare. null = valori del catalogo (salti, potenza, core, prevenzione, mobilità).
export function scopoEsercizio(ex, ctx, { secondaVolta = false, metodo = null, ruolo = null } = {}) {
  if (!ex || ex.categoria !== 'forza') return null;
  const r = ruolo || ruoloDi(ex);
  const massa = ctx.primario === 'massa' || ctx.secondari.includes('massa');
  if (monoarticolare(ex)) return 'ipertrofia';
  if (r !== 'principale' && ctx.stagione !== 'pausa' && muscoliDi(ex).diretti.some((m) => ctx.crescere?.includes(m))) return 'ipertrofia'; // muscolo da far crescere
  if (r === 'principale') {
    if (ctx.primario === 'massa' || ctx.primario === 'forma') return 'ipertrofia';
    // un ragazzo che inizia: ripetizioni medie finché la tecnica non è sicura (MB66)
    if (ctx.ragazzo && (!ctx.livello || ctx.livello === 'principiante')) return 'moderata';
    return metodo === 'ondulata' && secondaVolta ? 'moderata' : 'forza';
  }
  // obiettivo principale forza: i multiarticolari con carico che non sono il lavoro principale (spinte e tirate) vanno nella
  // fascia moderata, più vicina alla forza che alla massa (scelta dell'app)
  if (ctx.primario === 'forza' && ex.measure === 'kg_reps' && ex.laterality !== 'unilaterale') return 'moderata';
  return massa || ctx.primario === 'forma' ? 'ipertrofia' : null;
}

// Metodo di progressione per il profilo: {tipo, perche, fonte}. Nessuno è dimostrato superiore per tutti: si sceglie il più
// semplice che le ricerche sostengono per quella situazione (MB44), con la regola delle 2 sedute coerenti per ogni aumento.
export function metodoProgressione(ctx) {
  if (ctx.stagione === 'in' || ctx.stagione === 'pausa') return { tipo: 'mantenimento', perche: `${STAGIONI[ctx.stagione][0].toUpperCase()}${STAGIONI[ctx.stagione].slice(1)}: l'obiettivo è mantenere con meno volume e la stessa intensità (MB36, MB43).`, fonte: 'MB43' };
  if (!ctx.livello || ctx.livello === 'principiante') return { tipo: 'lineare', perche: `${ctx.livello ? 'Esperienza breve' : 'Esperienza non indicata'}: progressione lineare, la più semplice. Stesse ripetizioni in tutte le serie e carico che sale dopo 2 sedute coerenti; nei non allenati lineare e ondulata danno risultati simili (MB44).`, fonte: 'MB44' };
  if (['forza', 'sport', 'atletismo'].includes(ctx.primario) && ctx.sedute >= p('dose.forzaEsposizioni')) return { tipo: 'ondulata', perche: 'Esperienza di almeno un anno e obiettivo di forza o atletico: progressione ondulata, con una seduta pesante e una moderata per lo stesso movimento. Nelle persone allenate ha dato un po\' più forza della lineare (MB44); le differenze sono piccole.', fonte: 'MB44' };
  return { tipo: 'doppia', perche: 'Doppia progressione: si sale di ripetizioni dentro la fascia e poi di carico. Per la massa muscolare il metodo conta poco, conta il volume (MB44, MB41).', fonte: 'MB44' };
}

// Testo del perché dell'autoregolazione disponibile.
export function testoAutoregolazione(ctx) {
  return ctx.usaRpe
    ? 'Autoregolazione con l\'RPE che registri: il carico si adatta allo sforzo, con la regola delle 2 sedute. APRE e allenamento basato sulla velocità hanno dato risultati migliori dei carichi fissi; l\'RPE in modo meno costante. Con un video l\'app misura la velocità del bilanciere e la confronta con la tua (MB45).'
    : 'Non usi l\'RPE: la progressione segue le ripetizioni completate e lo sforzo indicato è solo una guida. Se impari a stimarlo (quante ripetizioni ti restano), l\'app può usarlo per regolare il carico (MB45).';
}
