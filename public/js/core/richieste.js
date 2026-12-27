// «Che cosa vuoi cambiare?» (0.67): dalle parole a una delle azioni che l'app sa già fare. Niente intelligenza artificiale e nessuna rete:
// parole riconosciute, in ordine, tutte scritte qui. Tre esiti possibili: un'azione, UNA domanda (quando la richiesta è ambigua e le
// risposte portano a scelte diverse) oppure la richiesta pronta per Claude, quando è troppo complessa. Qui non si modifica nulla: ogni
// azione apre la sua proposta, con il perché, l'anteprima e «Annulla». Il testo non si salva. Dati puri.
import { PROFILE_FIELDS, MUSCOLI_CRESCITA, MUSCOLI_MAX, ZONE_DELICATE, PRIORITA, PRIORITA_MAX, ESERCIZI_OBIETTIVO_MAX, diffProfile } from './profile.js';
import { muscoliDi, zoneCaricate } from './muscoli.js';
import { isActive } from './eventi.js';
import { addDays, weekStart, GIORNI_NOMI, formatDate } from './dates.js';
import { elenca } from './priorita.js';
import { p } from './parametri.js';

const semplice = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const parole = (t) => semplice(t).replace(/[^a-z0-9]+/g, ' ').trim();

// ---------------------------------------------------------------- parole
const MUSCOLI = [ // prima i nomi più lunghi: «bicipite femorale» non è un bicipite
  [/\b(ischiocrurali|ischio|femorali|bicipit\w* femoral\w*|(retro|dietro) (della )?cosci\w+)\b/g, ['ischiocrurali']],
  [/\b(quadricipit\w*|quads?|cosc[ei]\w*)\b/g, ['quadricipiti']], [/\b(glute[oi]|sedere)\b/g, ['glutei']], [/\bpolpacc\w+\b/g, ['polpacci']],
  [/\bgambe\b/g, ['quadricipiti', 'glutei', 'ischiocrurali']], [/\b(petto|pettoral[ei])\b/g, ['petto']], [/\b(dorsal[ei]|schiena|dorso)\b/g, ['dorsali']],
  [/\b(spall[ae]|deltoid[ei])\b/g, ['spalle']], [/\bbicipit[ei]\b/g, ['bicipiti']], [/\btricipit[ei]\b/g, ['tricipiti']],
  [/\bbracci[ao]\b/g, ['bicipiti', 'tricipiti']], [/\b(parte alta|busto|parte superiore)\b/g, ['petto', 'dorsali', 'spalle']],
];
const ZONE = { spalla: /\bspall[ae]\b/, gomito: /\b(gomit[oi]|pols[oi])\b/, schiena: /\b(schiena|lombar\w*)\b/, anca: /\b(anc[ah]e?|inguin\w*|puba\w*)\b/, ginocchio: /\bginocchi\w*\b/, caviglia: /\b(cavigli\w+|pied[ei]|tendine|achille)\b/ };
const NUMERI = { un: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, dodici: 12, quindici: 15 };
const MINUTI = { venti: 20, trenta: 30, quaranta: 40, quarantacinque: 45, cinquanta: 50, sessanta: 60, settantacinque: 75, novanta: 90 };
const MINUTI_SEDUTA = [30, 45, 60, 75, 90]; // le scelte offerte, come nella creazione guidata
const numero = (x) => NUMERI[x] || Number(x) || null;
const GIORNI = GIORNI_NOMI.map(parole);

const CRESCE = /\b(cresc\w*|aument\w*|piu|ingross\w*|svilupp\w*|gross\w*|grand\w*|volume|massa|ipertrofi\w*|insist\w*|concentr\w*|priorita|punta\w*|carent\w*|indietro|miglior\w*|trascurat\w*|debol\w*|aggiung\w*)\b/;
const MANTIENE = /\b(manten\w*|basta\w*|meno|tropp\w*|ridu\w*|diminu\w*)\b/;
const NON_VOGLIO = /\bnon (voglio|vorrei|faccio|mi interessa|mi serve|serve|devo|mi importa)\b/;
const MALE = /\b(mal[ei]? (al|alla|ai|alle|allo|di)|dolor\w*|dolent\w*|fa male|fanno male|fastidi\w*|infortun\w*|infiamm\w*|duole)\b/;
const STANCO = /\b(stanc\w*|affatic\w*|sfinit\w*|esaust\w*|distrutt\w*|scaric\w*|piu legger\w*|settimana legger\w*|alleggeri\w*)\b/;
const GIOCO = /\b(partit[ae]|torne[oi]|gar[ae]|campo|giocare|campionat[oi])\b/;
const EVENTO = /\b(torneo|partita|gara|campionat[oi]|finali)\b/;
const CAMBIA = /\b(non mi piac\w*|odio|detesto|non sopporto|sostitu\w*|rimpiazz\w*|al posto d\w*|cambi\w+ (l |un |questo |quell |qualche )?eserciz\w*)\b/;
const NOIA = /\b(annoia\w*|noios\w*)\b/;
const TOGLI = /\b(togli\w*|elimin\w*|leva\w*|via (il|la|lo|l|i|gli|le))\b/;
const FERMO = /\b(ferm[oaie]|bloccat\w*|stallo|non (miglior\w*|progredisc\w*|salgo|sale|cresco|aument\w*))\b/;
const CARICO = /\b(tropp\w+ (pesant\w*|facil\w*|legger\w*|dur\w*|difficil\w*)|(carico|carichi|peso|pesi|kg|chili))\b/;
const POCO_TEMPO = /\b(poco tempo|meno tempo|di fretta|tempo (limitato|ridotto)|troppo lung\w*|piu (cort|brev)\w*|accorci\w*|dura\w* troppo)\b/;
const SEMPRE = /\b(sempre|di solito|da (ora|oggi|adesso) in poi|d ora in poi|ogni (volta|seduta|settimana)|(a|per) seduta|(a|alla) settimana|d inverno|d estate|questo mese)\b/;
const SETTIMANA = /\b((questa|prossima) settimana|settimana prossima|in questi giorni)\b/;
const OGGI = /\b(oggi|stasera|stamattina|adesso|stavolta)\b/;
const SPOSTA = /\b(spost\w+|rimand\w+|posticip\w+|anticip\w+)\b/;
const SALTA = /\b(non (posso|riesco|ci sono|faccio|vengo|vado)\b.*\b(oggi|domani|stasera|allen\w*|palestra|seduta)|salt(o|are|iamo) (la seduta|l allen\w*|l allenamento|la palestra|oggi|domani|questa seduta))\b/;
const MIGLIORA = /\b(efficac\w*|efficient\w*|ottimizz\w*|miglior\w* (la |questa |mia )*(scheda|programma)|(scheda|programma)\b.*\bmiglior\w*)\b/;
const FASI = [[/\b(stagione (e )?(finit\w*|terminat\w*|conclus\w*)|fine stagione|fuori stagione|fin\w+ la stagione)\b/, 'Fuori stagione'], [/\bpreparazione\b/, 'Preparazione'], [/\b(in stagione|(inizia|comincia|iniziata|ricominci\w*) (la |il )?(stagione|campionato))\b/, 'In stagione']];
const VIA = /\b(vacanz\w*|ferie|in viaggio|sono via)\b/;
const PAUSA = /\b((rientr\w*|tornat\w*|ricominci\w*|ripre\w*|riprend\w*|dopo) .*(pausa|stop|fermo)|dopo .*(settiman\w|mes[ei]) (di )?(pausa|stop|ferm\w))\b/;
const NUOVA = /\b((fammi|crea\w*|voglio|vorrei|prepara\w*) una scheda|cambi\w* tutto|nuova scheda|scheda nuova|altra scheda|cambi\w* (la |tutta la )?(mia )?(scheda|programma)|rif\w+ (la )?scheda|nuovo (blocco|programma|ciclo)|da zero|(stuf|stanc)\w+ (della|di questa) scheda)\b/;
const DIMAGRIRE = /\b(dimagr\w*|perdere peso|grasso|pancia|definizione|definit\w*)\b/;
// (0.71) richieste precise su un esercizio, altri attrezzi, giorni in cui ci si ferma
const MALATO = /\b(malat\w*|influenz\w*|febbre|raffreddat\w*|covid|indispost\w*)\b/;
const PASSATO = /\b(sono stat[oa]|ero|ho avuto|dopo|guarit\w*|passat[oa])\b/;
const INFORTUNATO = /\binfortun\w*\b/;
const CHIUSA = /\bpalestra\b.*\bchius\w*|\bchius\w*\b.*\bpalestra\b/;
const PARTO = /\b(part(o|iamo)|mi fermo|sto fermo|sono fermo per)\b/;
const ATTREZZO = { bilanciere: /\bbilancier[ei]\b/, rack: /\brack\b/, manubri: /\bmanubri\w*\b/, kettlebell: /\bkettlebells?\b/, 'trap-bar': /\btrap ?bar\b/, panca: /\bpanc(a|he)\b/, box: /\b(box|step)\b/, banda: /\belastic[oi]\b/, cavo: /\b(cav[oi]|macchin\w*)\b/, sbarra: /\bsbarra\b/, landmine: /\blandmine\b/, sled: /\bslitta\b|\bslittino\b/ };
const ALTRA_PALESTRA = /\b(altra|diversa) palestra\b|\b(palestra (dell |d )?(hotel|albergo)|in (hotel|albergo)|(mi alleno|alleno|seduta|allenar\w*) (a|in) casa)\b/;
const SOLO_CON = /\b(solo|soltanto|solamente)( con)?( i| gli| le| la| il| dei| degli)? (?=(manubri|elastic|kettlebell|corpo libero|bilancier|cav|macchin))/;
const SENZA = /\b(senza|non (ho|abbiamo|ha|hanno|c e|ci sono)|manca(no)?|e rott[oa])\b/;
const QUANTO = /\b(quant[oi]|che|quale) (carico|peso|kg|chili)\b/;
const RECUPERA_MALE = /\b(recuper\w* (male|poco|a fatica|lentamente)|non recuper\w*)\b/;
const PAUSE = /\b(recuper[oi]|pausa|pause|ripos[oi])\b/;
const PIU = /\b(piu|aument\w*|allung\w*|aggiung\w*|altra)\b/; const MENO = /\b(meno|ridu\w*|diminu\w*|accorci\w*|togli\w*|leva\w*|cort[oiae]|brev[ei])\b/;
const NON_RIESCO = /\bnon (riesco|so|sono capace|ce la faccio|sono in grado)\b/;
const VARIETA = /\b(divertent\w*|variet\w*|piu vari\w*)\b/;
const TROPPI_ESERCIZI = /\btropp\w* eserciz\w*\b/;
const SCHEMI = [/\b(\d{1,2}) ?x ?(\d{1,2})(?: (\d{1,2}))?\b/, /\b(\d{1,2}) serie (?:da|per|x) (\d{1,2})(?: (\d{1,2}))?\b/];
const SERIE_MAX = 10; const RIP_MAX = 30; // oltre non è uno schema serie × ripetizioni: di solito è un tempo o un carico
const OBIETTIVI = [ // [parole, obiettivo principale del profilo, priorità del profilo]
  [/\b(veloc\w*|sprint|scatt\w*|accelera\w*)\b/, 'Potenza e velocità', 'velocita'], [/\b(cambi di direzione|frena\w*|agil\w*)\b/, 'Potenza e velocità', 'frenata'],
  [/\b(esplosiv\w*|potenz\w*|elevazione|salt(o|i|are) (di )?(piu|vertical\w*)|(miglior\w*|aument\w*) (il |i |nel |nei )?(salt[oi]|saltare))\b/, 'Potenza e velocità', 'potenza'], [/\b(forza|fort[ei]|massimal\w*)\b/, 'Forza', 'forza'],
  [/\b(massa|gross\w*|ipertrof\w*|muscol\w*)\b/, 'Massa muscolare', 'massa'], [/\b(resistenza|fiato)\b/, 'Prestazione nello sport', 'resistenza'], [/\b(in forma|tonic\w*|benessere)\b/, 'Forma fisica generale', null],
];

// ---------------------------------------------------------------- lettura
// Quali muscoli far crescere e quali mantenere: si legge una parte di frase per volta, e chi non ha un verbo segue quello accanto.
function muscoliRichiesti(testo) {
  const out = { crescere: [], mantenere: [], senzaVerbo: [] };
  let verbo = null; let sospesi = [];
  for (const parte of semplice(testo).split(/[,.;:!?\n]|\b(?:ma|pero|mentre|invece|senza|e|con)\b/).map(parole)) {
    let resto = parte; const qui = [];
    for (const [re, m] of MUSCOLI) if (resto.search(re) >= 0) { qui.push(...m); resto = resto.replace(re, ' '); }
    const v = MANTIENE.test(resto) || (NON_VOGLIO.test(resto) && CRESCE.test(resto)) ? 'mantenere' : CRESCE.test(resto) ? 'crescere' : null;
    if (v) { verbo = v; out[v].push(...sospesi); sospesi = []; }
    if (verbo) out[verbo].push(...qui); else sospesi.push(...qui);
  }
  const unici = (l) => [...new Set(l)];
  const crescere = unici(out.crescere);
  return { crescere, mantenere: unici(out.mantenere).filter((m) => !crescere.includes(m)), senzaVerbo: unici(sospesi) };
}

// Gli esercizi nominati: contano le parole che li distinguono; l'attrezzo serve solo a scegliere tra nomi simili.
const CONTORNO = new Set('con alla allo alle dal del della delle per una uno due singola singolo gamba gambe braccio braccia presa manubri manubrio bilanciere macchina cavo cavi elastico corpo libero petto spalle schiena core peso terra piedi alto alta basso bassa'.split(' '));
const LETTERE = { parola: 3, lunga: 6, coda: 2 }; // sotto 3 lettere non si guarda; le parole lunghe valgono anche al plurale o al femminile
export function eserciziNominati(testo, esercizi) {
  const t = parole(testo).split(' ').filter((x) => x.length >= LETTERE.parola);
  const detta = (w) => { const lunga = w.length >= LETTERE.lunga; return t.some((x) => (lunga ? x.startsWith(w.slice(0, w.length - LETTERE.coda)) && Math.abs(x.length - w.length) <= LETTERE.coda : x === w)); };
  let migliore = [0, 0]; let trovati = [];
  for (const ex of esercizi) {
    const w = [...new Set(parole(ex.name).split(' ').filter((x) => x.length >= LETTERE.parola))];
    const punti = [w.filter((x) => !CONTORNO.has(x) && detta(x)).length, w.filter((x) => CONTORNO.has(x) && detta(x)).length];
    if (!punti[0]) continue;
    const d = punti[0] - migliore[0] || punti[1] - migliore[1];
    if (d > 0) { migliore = punti; trovati = [ex]; } else if (!d) trovati.push(ex);
  }
  return trovati;
}

function minutiDetti(n) {
  const c = n.match(/\b(\d{2,3}) ?(min|minuti|minutini)\b/); if (c) return Number(c[1]);
  if (/\bun ora e mezz[ao]\b/.test(n)) return MINUTI.novanta;
  if (/\btre quarti d ora\b/.test(n)) return MINUTI.quarantacinque;
  if (/\bmezz ?ora\b/.test(n)) return MINUTI.trenta;
  if (/\b(un|1) ora\b/.test(n)) return MINUTI.sessanta;
  const p2 = n.match(/\b([a-z]+) minut[io]\b/); return (p2 && MINUTI[p2[1]]) || null;
}
// «per due settimane», «una settimana», «10 giorni»: quanti giorni, oppure null.
function durataDetta(n) {
  const m = n.match(/\b(\d{1,2}|[a-z]+) (giorn[oi]|settiman[ae]|mes[ei])\b/); const k = m && !/^questa|prossima$/.test(m[1]) ? numero(m[1]) : null;
  return k ? k * (/^g/.test(m[2]) ? 1 : /^s/.test(m[2]) ? GIORNI.length : GIORNI_MESE) : null;
}
const GIORNI_MESE = 30;
// Gli attrezzi nominati: { attrezzi } se si hanno solo quelli, { senza } se mancano quelli.
function attrezziDetti(n) {
  const detti = Object.keys(ATTREZZO).filter((k) => ATTREZZO[k].test(n)); const solo = SOLO_CON.test(n) || /\ba corpo libero\b/.test(n) || (/\bcon\b/.test(n) && ALTRA_PALESTRA.test(n));
  return solo ? { attrezzi: detti } : SENZA.test(n) && detti.length ? { senza: detti } : null;
}
// «sostituisci A con B», «metti B al posto di A»: le due parti della frase, oppure null.
function scambioDetto(n) {
  const al = n.match(/^(.*)\bal posto (?:di|del|dello|della|dell|dei|degli|delle)\b(.*)$/); if (al) return { nuovo: al[1], vecchio: al[2] };
  const con = n.match(/\b(?:sostitu\w*|cambi\w*|rimpiazz\w*|scambi\w*)\b(.*?)\bcon\b(.*)$/); return con ? { vecchio: con[1], nuovo: con[2] } : null;
}
const giorniDetti = (n) => GIORNI.map((g, i) => (new RegExp(`\\b${g}\\b`).test(n) ? i + 1 : null)).filter(Boolean);
function dataDetta(n, oggi) {
  if (/\bdopodomani\b/.test(n)) return addDays(oggi, 2);
  if (/\bdomani\b/.test(n)) return addDays(oggi, 1);
  if (OGGI.test(n)) return oggi;
  const tra = n.match(/\b(?:tra|fra) (\d|[a-z]+) (giorni|settiman[ae])\b/);
  if (tra && numero(tra[1])) return addDays(oggi, numero(tra[1]) * (tra[2] === 'giorni' ? 1 : GIORNI.length));
  const prossima = /\bprossim[ao]\b/.test(n);
  const g = giorniDetti(n)[0] || (/\b(week ?end|fine settimana)\b/.test(n) ? GIORNI.indexOf('sabato') + 1 : null);
  if (!g) return null;
  const qui = addDays(weekStart(oggi), g - 1);
  return qui < oggi || prossima ? addDays(qui, GIORNI.length) : qui;
}
const quandoDetto = (n) => (SEMPRE.test(n) ? 'sempre' : SETTIMANA.test(n) ? 'settimana' : OGGI.test(n) ? 'oggi' : null);

// Ci si ferma per qualche giorno: malattia, infortunio, palestra chiusa, viaggio lungo. `al`: l'ultimo giorno, se si capisce.
function fermoDetto(n, oggi, precisa) {
  const giorni = durataDetta(n); const al = giorni ? addDays(oggi, giorni - 1) : '';
  if (MALATO.test(n)) return PASSATO.test(n) ? { id: 'rientro' } : { id: 'fermo', motivo: 'malattia', al };
  if (INFORTUNATO.test(n) && !precisa) return PASSATO.test(n) && !/\bmi sono\b/.test(n) ? { id: 'rientro' } : { id: 'fermo', motivo: 'infortunio', al };
  if (CHIUSA.test(n) && !giorniDetti(n).length) { const d = dataDetta(n, oggi); return d && !giorni ? { id: 'sposta', data: d } : { id: 'fermo', motivo: 'altro', al: al || (SETTIMANA.test(n) ? addDays(weekStart(oggi), GIORNI.length - 1) : '') }; }
  if (giorni >= GIORNI.length && (PARTO.test(n) || VIA.test(n))) return { id: 'fermo', motivo: 'viaggio', al };
  return null;
}

// Una richiesta precisa su esercizi, serie, recuperi o attrezzi: si riconosce prima delle altre, perché le stesse parole («serie», «meno»,
// «sposta») da sole vogliono dire altro.
function precisoDetto(n, { nominati, dentro, esercizi, sessions }) {
  const exIds = nominati.map((e) => e.id); const vivi = esercizi.filter((e) => !e.archived);
  const attrezzi = attrezziDetti(n);
  if (ALTRA_PALESTRA.test(n) || (attrezzi && (!nominati.length || (attrezzi.senza && nominati.every((e) => e.equipment?.some((q) => attrezzi.senza.includes(q))))))) return { id: 'palestra', attrezzi: attrezzi?.attrezzi || null, senza: attrezzi?.senza || null, sempre: SEMPRE.test(n) };
  if (RECUPERA_MALE.test(n)) return { id: GIOCO.test(n) ? 'fresco' : 'leggera' };
  const s = scambioDetto(n);
  if (s) {
    const nuovi = eserciziNominati(s.nuovo, vivi); const vecchi = eserciziNominati(s.vecchio, dentro);
    const salti = !vecchi.length && /\bsalt[oi]\b/.test(s.vecchio) ? dentro.filter((e) => e.categoria === 'pliometria') : [];
    if (nuovi.length && (vecchi.length || salti.length)) return { id: 'scambio', exIds: (vecchi.length ? vecchi : salti).map((e) => e.id), conIds: nuovi.map((e) => e.id) };
  }
  if (nominati.length && QUANTO.test(n)) return { id: 'carico', exIds };
  for (const re of nominati.length ? SCHEMI : []) {
    const m = n.match(re); if (!m) continue; const [sets, a, b] = [m[1], m[2], m[3] || m[2]].map(Number);
    if (sets >= 1 && sets <= SERIE_MAX && a >= 1 && a <= b && b <= RIP_MAX) return { id: 'schema', exIds, sets, repsMin: a, repsMax: b };
  }
  const verso = MENO.test(n) ? -1 : PIU.test(n) || /\blung\w*\b/.test(n) ? 1 : 0;
  if (verso && PAUSE.test(n) && /\b(tra|fra|seri[ea]|recuper[oi]|pausa|pause)\b/.test(n) && !PAUSA.test(n)) return { id: 'recuperi', exIds, verso };
  if (verso && nominati.length && /\bseri[ea]\b/.test(n)) return { id: 'serie', exIds, delta: verso };
  if (nominati.length && SPOSTA.test(n) && sessions.length > 1 && !/\b(seduta|allenamento)\b/.test(n)) return { id: 'spostaEsercizio', exIds, giorni: giorniDetti(n) };
  if (nominati.length && NON_RIESCO.test(n)) return { id: 'facile', exIds };
  if (TROPPI_ESERCIZI.test(n)) { const m = muscoliRichiesti(n); return { id: 'esercizio', motivo: 'non-piace', togli: true, exIds: [], muscoli: [...new Set([...m.mantenere, ...m.crescere, ...m.senzaVerbo])] }; }
  if (VARIETA.test(n) && !NUOVA.test(n) && !/\bscheda\b/.test(n)) return { id: 'varieta' };
  return null;
}

// Che cosa si riconosce nel testo: un elenco di intenti, già ripulito da quelli che dicono la stessa cosa.
export function riconosci(testo, { sessions = [], esercizi = [], oggi }) {
  const n = parole(testo); if (!n) return [];
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const dentro = [...new Set(sessions.flatMap((s) => s.exercises.map((pe) => pe.exerciseId)))].map((id) => exMap.get(id)).filter(Boolean);
  const nominati = eserciziNominati(testo, dentro);
  const zone = Object.keys(ZONE).filter((z) => ZONE[z].test(n));
  const pausa = fermoDetto(n, oggi, zone.length || nominati.length); if (pausa) return [pausa];
  if (MALE.test(n)) return [{ id: 'fastidio', zone, exIds: nominati.map((e) => e.id) }]; // prima di tutto, e da solo
  const preciso = precisoDetto(n, { nominati, dentro, esercizi, sessions }); if (preciso) return [preciso];
  const out = new Map(); const metti = (id, dati = {}) => out.set(id, { id, ...dati });
  const muscoli = muscoliRichiesti(testo);
  const quando = quandoDetto(n);

  if ((GIOCO.test(n) && STANCO.test(n)) || (GIOCO.test(n) && /\b(fresc\w*|riposat\w*|pesant\w*)\b/.test(n)) || /\bmanten\w* (la |un po di )?forza\b/.test(n)) metti('fresco');
  else if (EVENTO.test(n)) metti('evento', { tipo: /\bpartita\b/.test(n) ? 'partita' : 'torneo', data: dataDetta(n, oggi), questa: /\bquesta settimana\b/.test(n) });
  if (NUOVA.test(n)) metti('nuova', { patch: {} });

  if (NOIA.test(n) && !nominati.length && !out.has('nuova')) metti('nuova', { patch: {} });
  const fase = FASI.find(([re]) => re.test(n)); if (fase && !out.size) metti('fase', { fase: fase[1] });
  if (PAUSA.test(n)) metti('rientro');

  const togli = TOGLI.test(n);
  if (CAMBIA.test(n) || (NOIA.test(n) && nominati.length) || (nominati.length && (NON_VOGLIO.test(n) || /\bniente\b/.test(n))) || (togli && (nominati.length || /\beserciz\w*\b/.test(n))) || (nominati.length && /\bcambi\w*\b/.test(n) && !NUOVA.test(n))) metti('esercizio', { motivo: 'non-piace', togli: togli && !/\bsostitu\w*\b/.test(n), exIds: nominati.map((e) => e.id), muscoli: muscoli.senzaVerbo });
  else if (!muscoli.crescere.length && !out.size && (FERMO.test(n) || ((nominati.length || /\bscheda\b/.test(n)) && CARICO.test(n)) || (nominati.length && /\bmiglior\w*\b/.test(n) && !OBIETTIVI.some(([re]) => re.test(n))))) metti('progressione');
  else if (/\b(aggiung\w*|inseri\w*|metti\w*)\b/.test(n)) { const ex = eserciziNominati(testo, esercizi.filter((e) => !e.archived)); if (ex.length) metti('aggiungi', { exIds: ex.map((e) => e.id) }); }
  if (/\bniente\b/.test(n) && !nominati.length) muscoli.mantenere.push(...muscoli.senzaVerbo.splice(0));
  if (togli && !out.size && muscoli.senzaVerbo.length) metti('esercizio', { togli: true, exIds: [], muscoli: muscoli.senzaVerbo });
  if ((muscoli.crescere.length || muscoli.mantenere.length) && !out.has('aggiungi')) metti('crescere', { muscoli: muscoli.crescere, mantenere: muscoli.mantenere });
  else if (muscoli.senzaVerbo.length && !out.size) metti('muscolo', { muscoli: muscoli.senzaVerbo });

  // tempo e giorni: insieme sono una cosa sola
  const freq = n.match(/\b(\d|[a-z]+) (?:volt\w|giorn\w|sedut\w|allenament\w)(?: (?:a|alla|la|per|ogni|in) (?:\w+ )?settimana|$| in palestra)/);
  const saltate = /\b(ho|abbiamo) (saltato|perso)\b/.test(n);
  const sedute = sessions.reduce((t, s) => t + Math.max(1, s.weekdays?.length || 0), 0);
  const delta = /\b(un|una) (seduta|allenamento|giorno|volta) (in |di )?piu\b/.test(n) || /\baggiung\w* (un|una) (seduta|allenamento|giorno)\b/.test(n) ? 1 : /\b(un|una) (seduta|allenamento|giorno|volta) (in |di )?meno\b/.test(n) || /\b(togli\w*|leva\w*) (un|una) (seduta|allenamento|giorno)\b/.test(n) ? -1 : 0;
  const volte = delta ? Math.max(1, sedute + delta) : !saltate && !/\b(scambi\w*|invert\w*|le|gli|i) (due|tre|quattro) (sedut|allenament)/.test(n) ? freq && numero(freq[1]) : null;
  const giorni = out.has('evento') ? [] : giorniDetti(n);
  const nonPosso = /\b(non (posso|riesco|ci sono|vengo|vado|mi alleno|voglio|faccio)|chius[ao])\b/.test(n); const anche = /\b(anche|scambi\w*|invert\w*)\b/.test(n);
  const minuti = minutiDetti(n);
  const spostaSalta = !volte && !giorni.length && (SPOSTA.test(n) ? 'sposta' : SALTA.test(n) ? 'salta' : null);
  if (giorni.length && (SPOSTA.test(n) || (nonPosso && quando !== 'sempre'))) metti('sposta', { data: dataDetta(n, oggi), libera: giorni, chiedi: !SPOSTA.test(n) && !quando });
  else if (giorni.length && !out.has('fresco')) metti('giorni', { giorni: nonPosso || anche ? [] : giorni, libera: nonPosso ? giorni : [], anche: anche && !nonPosso ? giorni : [], minuti, quando: quando === 'oggi' ? null : quando });
  else if (volte) metti('volte', { volte, quando: SETTIMANA.test(n) ? 'settimana' : 'sempre' });
  else if (spostaSalta) metti(spostaSalta, { data: dataDetta(n, oggi) });
  else if (saltate) metti('saltate');
  else if (VIA.test(n)) metti('via', { prossima: /\b(prossima settimana|settimana prossima)\b/.test(n) });
  if ((minuti || POCO_TEMPO.test(n)) && !out.has('giorni')) metti('tempo', { minuti, quando });
  if (STANCO.test(n) && !['fresco', 'evento', 'nuova', 'sposta', 'salta', 'rientro'].some((k) => out.has(k))) metti('leggera');

  if (!['esercizio', 'aggiungi', 'fresco', 'fase'].some((k) => out.has(k))) {
    const o = OBIETTIVI.find(([re]) => re.test(n));
    if (o && !(out.has('crescere') && o[2] === 'massa')) metti('obiettivo', { obiettivo: o[1], priorita: o[2], exIds: o[2] === 'forza' ? nominati.map((e) => e.id) : [] });
    else if (!o && DIMAGRIRE.test(n)) metti('dimagrire');
  }
  if (MIGLIORA.test(n) && !out.size) metti('migliora');

  // chi chiede una scheda nuova ha già detto come la vuole
  const nuova = out.get('nuova');
  if (nuova) {
    const o = out.get('obiettivo'); const c = out.get('crescere'); const v = out.get('volte'); const t = out.get('tempo');
    nuova.patch = { ...(o ? { obiettivoPrimario: o.obiettivo } : {}), ...(c?.muscoli.length ? { muscoliCrescere: c.muscoli.slice(0, MUSCOLI_MAX) } : {}), ...(v ? { giorniSettimana: v.volte } : {}), ...(t?.minuti ? { minutiSeduta: t.minuti } : {}) };
    for (const k of ['obiettivo', 'crescere', 'volte', 'tempo']) out.delete(k);
  }
  return [...out.values()];
}

// ---------------------------------------------------------------- dall'intento all'azione, o a una domanda
const nomeM = (m) => MUSCOLI_CRESCITA[m];
const minusc = (l) => l.map((m) => nomeM(m).toLowerCase());
const FRASI = {
  crescere: (x) => [x.muscoli.length ? `Far crescere ${elenca(minusc(x.muscoli))}` : null, x.mantenere.length ? `mantenere ${elenca(minusc(x.mantenere))}` : null].filter(Boolean).join(' e ').replace(/^m/, 'M'),
  muscolo: (x) => elenca(x.muscoli.map(nomeM)), evento: (x) => (x.tipo === 'partita' ? 'Una partita vicina' : 'Un torneo vicino'), fresco: () => 'Arrivare fresco alle partite', fastidio: () => 'Un fastidio', esercizio: (x) => (x.togli ? 'Togliere un esercizio' : 'Cambiare un esercizio'),
  aggiungi: () => 'Aggiungere un esercizio', progressione: () => 'Capire perché sei fermo', giorni: () => 'Altri giorni di palestra', volte: (x) => (x.volte === 1 ? 'Una seduta a settimana' : `${x.volte} sedute a settimana`), tempo: (x) => (x.minuti ? `Sedute da ${x.minuti} minuti` : 'Sedute più corte'), fase: (x) => (x.fase === 'Preparazione' ? 'Inizia la preparazione' : x.fase), rientro: () => 'Ripartire dopo una pausa', saltate: () => 'Sedute saltate', via: () => 'Una settimana via',
  leggera: () => 'Una settimana più leggera', sposta: () => 'Spostare una seduta', salta: () => 'Saltare una seduta', obiettivo: (x) => `Più ${{ 'Forza': 'forza', 'Massa muscolare': 'massa', 'Potenza e velocità': 'potenza e velocità' }[x.obiettivo] || 'forma'}`, dimagrire: () => 'Dimagrire', migliora: () => 'Una scheda più efficace', nuova: () => 'Una scheda nuova',
  fermo: () => 'Fermarti per un po\'', palestra: () => 'Altri attrezzi', scambio: () => 'Scambiare un esercizio', carico: () => 'Quanto carico usare', schema: (x) => `${x.sets} serie da ${x.repsMin === x.repsMax ? x.repsMin : `${x.repsMin}–${x.repsMax}`}`, recuperi: (x) => (x.verso > 0 ? 'Più recupero tra le serie' : 'Meno recupero tra le serie'), serie: (x) => (x.delta > 0 ? 'Una serie in più' : 'Una serie in meno'),
  spostaEsercizio: () => 'Spostare un esercizio', facile: () => 'Un esercizio più facile', varieta: () => 'Un po\' di varietà',
};
export const inBreve = (x) => FRASI[x.id](x);
const azione = (nome, dati = {}) => ({ tipo: 'azione', azione: nome, ...dati });
const domanda = (testo, scelte, altro = {}) => ({ tipo: 'domanda', testo, scelte: scelte.filter(Boolean), ...altro });
const scelta = (titolo, sotto, esito) => ({ titolo, sotto, esito }); // `esito`: ciò che succede scegliendola (un'azione o un'altra domanda)
const CLAUDE = scelta('Prepara la richiesta per Claude', 'Con le tue parole: la leggi prima di copiarla', azione('claude'));

// stato: { sessions, esercizi, eventi, oggi, inCorso, previstaOggi, giorniPartita }
export function risolvi(x, stato) {
  const { sessions = [], esercizi = [], eventi = [], oggi, attuale = true } = stato;
  if (!attuale && ['evento', 'fresco', 'sposta', 'salta', 'leggera', 'via', 'saltate', 'rientro', 'fermo', 'palestra'].includes(x.id)) return { tipo: 'nota', testo: 'Questo riguarda la scheda che stai seguendo: aprilo da lì, o da Oggi.' };
  const exMap = new Map(esercizi.map((e) => [e.id, e]));
  const posti = sessions.flatMap((s) => s.exercises.map((pe) => ({ s, pe, ex: exMap.get(pe.exerciseId) }))).filter((v) => v.ex);
  const unaVolta = (voci) => [...new Map(voci.map((v) => [v.ex.id, v])).values()].map((v) => ({ ex: v.ex, dove: [...new Set(voci.filter((x) => x.ex.id === v.ex.id).map((x) => x.s.name))].join(' e ') }));
  const scegliPosto = (testo, voci, dati, altro) => domanda(testo, unaVolta(voci).map((v) => scelta(v.ex.name, v.dove, azione('esercizio', { exId: v.ex.id, ...dati }))), altro);
  switch (x.id) {
    case 'crescere': {
      if (x.muscoli.length > MUSCOLI_MAX) return domanda(`Ne posso spingere ${MUSCOLI_MAX} per volta. Da quale parto?`, x.muscoli.map((m) => scelta(nomeM(m), null, azione('crescere', { muscoli: [m], mantenere: x.mantenere }))));
      return azione('crescere', { muscoli: x.muscoli, mantenere: x.mantenere });
    }
    case 'muscolo': return domanda(`${inBreve(x)}: che cosa vuoi?`, [scelta('Farli crescere di più', 'Più serie, nello stesso tempo', risolvi({ id: 'crescere', muscoli: x.muscoli, mantenere: [] }, stato)), scelta('Mi basta mantenerli', 'Cedono tempo per primi', azione('crescere', { muscoli: [], mantenere: x.muscoli })),
      posti.some((v) => muscoliDi(v.ex).diretti.some((m) => x.muscoli.includes(m))) ? scelta('Cambiare un esercizio', null, risolvi({ id: 'esercizio', motivo: 'non-piace', exIds: [], muscoli: x.muscoli }, stato)) : null]);
    case 'evento': {
      const fine = addDays(oggi, p('orizzonte.settimane') * GIORNI.length);
      const vicini = eventi.filter((e) => ['torneo', 'partita'].includes(e.type) && isActive(e) && e.status !== 'svolto' && e.status !== 'saltato' && (e.endDate || e.date) >= oggi && e.date <= fine && (x.tipo !== 'torneo' || x.qualunque || e.type === 'torneo')).sort((a, b) => (a.date < b.date ? -1 : 1));
      const giusto = x.data ? vicini.find((e) => e.date <= x.data && (e.endDate || e.date) >= x.data) : vicini.find((e) => !x.questa || weekStart(e.date) === weekStart(oggi));
      return giusto ? azione('gara', { eventoId: giusto.id }) : azione('nuovoEvento', { evento: x.tipo, data: x.data });
    }
    case 'fresco': {
      const gara = risolvi({ id: 'evento', tipo: 'partita', data: null }, stato);
      return domanda('Che cosa ti serve?', [gara.azione === 'gara' ? scelta('Prepara la settimana della gara', 'Giorni e serie, solo per quella settimana', gara) : null,
        stato.giorniPartita?.length ? scelta('Allontana le gambe dalle partite', 'Stesse sedute, giorni diversi', azione('giorniScheda', { giorni: null, lontano: true })) : null,
        scelta('Una settimana più leggera', 'Circa metà delle serie, stessi carichi', azione('settimana', { leggera: true })),
        scelta('La scheda da stagione', 'Stessi esercizi e carichi, meno serie e salti', azione('migliora', { patch: { faseStagione: 'In stagione' }, solo: { momento: true } }))]);
    }
    case 'esercizio': {
      const dati = x.togli ? { togli: true } : { motivo: x.motivo };
      const voci = x.exIds.length ? posti.filter((v) => x.exIds.includes(v.pe.exerciseId)) : posti.filter((v) => !x.muscoli?.length || muscoliDi(v.ex).diretti.some((m) => x.muscoli.includes(m)));
      if (!posti.length) return { tipo: 'nota', testo: 'La scheda non ha ancora esercizi.' };
      if (unaVolta(voci).length === 1) return azione('esercizio', { exId: voci[0].ex.id, ...dati });
      return scegliPosto(x.exIds.length ? 'Quale di questi?' : x.togli ? 'Quale esercizio vuoi togliere?' : 'Quale esercizio vuoi cambiare?', voci.length ? voci : posti, dati);
    }
    case 'aggiungi': {
      const dove = (ex) => (sessions.length === 1 ? azione('aggiungi', { exId: ex.id, sessionId: sessions[0].id }) : domanda(`In quale seduta metto ${ex.name}?`, sessions.map((s) => scelta(s.name, null, azione('aggiungi', { exId: ex.id, sessionId: s.id })))));
      const xs = x.exIds.map((id) => exMap.get(id)); return xs.length === 1 ? dove(xs[0]) : domanda('Quale di questi?', xs.slice(0, p('richieste.scelteMax')).map((ex) => scelta(ex.name, null, dove(ex))));
    }
    case 'fermo': return azione('fermo', { motivo: x.motivo, al: x.al || '' });
    case 'palestra': {
      const oggiSolo = azione('palestra', { attrezzi: x.attrezzi, senza: x.senza }); const mia = stato.attrezzatura || [];
      const nuova = x.attrezzi ? x.attrezzi : x.senza ? mia.filter((k) => !x.senza.includes(k)) : null;
      return x.sempre && nuova?.length ? domanda('Per quando vale?', [scelta('Solo la prossima seduta', 'Cambiano gli esercizi che lì non puoi fare', oggiSolo), scelta('Da ora in poi', 'Una bozza nuova con questi attrezzi', azione('guidata', { patch: { attrezzatura: nuova } }))]) : oggiSolo;
    }
    case 'scambio': {
      const uno = (daId, aId) => azione('scambia', { exId: daId, aExId: aId });
      const con = (daId) => (x.conIds.length === 1 ? uno(daId, x.conIds[0]) : domanda('Con quale di questi?', x.conIds.slice(0, p('richieste.scelteMax')).map((id) => scelta(exMap.get(id).name, null, uno(daId, id)))));
      const voci = unaVolta(posti.filter((v) => x.exIds.includes(v.ex.id)));
      return voci.length === 1 ? con(voci[0].ex.id) : domanda('Al posto di quale?', voci.map((v) => scelta(v.ex.name, v.dove, con(v.ex.id))));
    }
    case 'carico': case 'schema': case 'serie': case 'spostaEsercizio': case 'facile': return suUno(x, { posti, unaVolta, sessions, exMap });
    case 'recuperi': {
      const di = (chi) => azione('recuperi', { verso: x.verso, ...chi }); if (x.exIds.length) return suUno(x, { posti, unaVolta, sessions, exMap });
      const quanto = `${p('variazione.passoRecuperoSec')} secondi ${x.verso > 0 ? 'in più' : 'in meno'}`;
      return domanda('Per quali esercizi?', [scelta('I principali', quanto, di({ principali: true })), scelta('Tutti', `${quanto}: cambia anche la durata`, di({}))]);
    }
    case 'varieta': return domanda('Che cosa cambio?', [scelta('Un esercizio solo', null, risolvi({ id: 'esercizio', motivo: 'non-piace', exIds: [] }, stato)), attuale ? scelta('Qualche complementare', 'Un nuovo blocco: resta ciò che progredisce', azione('blocco')) : null, CLAUDE]);
    case 'fastidio': {
      const avviso = 'Non posso dirti che cos\'è: se non passa o peggiora, chiedi a un medico o a un fisioterapista.';
      const nominati = posti.filter((v) => x.exIds.includes(v.pe.exerciseId)); const zona = posti.filter((v) => zoneCaricate(v.ex).some((z) => x.zone.includes(z)));
      const voci = nominati.length ? nominati : zona.length ? zona : posti;
      return scegliPosto(nominati.length ? (nominati.length === 1 ? 'Posso cercare un esercizio che carica meno le stesse zone.' : 'Quale ti dà fastidio?') : zona.length ? `Questi caricano di più: ${elenca(x.zone.map((z) => ZONE_DELICATE[z].toLowerCase()))}. Quale ti dà fastidio?` : 'Con quale esercizio lo senti?', voci, { motivo: 'disagio' }, { avviso });
    }
    case 'tempo': {
      const oggiSi = stato.inCorso || stato.previstaOggi;
      const campo = PROFILE_FIELDS.flatMap((g) => g.items).find((f) => f.key === 'minutiSeduta'); const minuti = x.minuti >= campo.min && x.minuti <= campo.max ? x.minuti : null;
      const sempre = minuti ? azione('tempoSempre', { minuti }) : domanda('Quanti minuti hai per ogni seduta?', MINUTI_SEDUTA.map((m) => scelta(`${m} minuti`, null, azione('tempoSempre', { minuti: m }))));
      if (x.quando === 'sempre' || !attuale) return sempre;
      if (x.quando === 'settimana') return azione('settimana', { minuti });
      if (x.quando === 'oggi' && oggiSi) return azione('tempoOggi', { minuti });
      return domanda(x.quando === 'oggi' ? 'Oggi non hai una seduta in programma. Per quando vale?' : 'Per quando vale?', [oggiSi ? scelta('Solo oggi', 'La seduta di oggi si accorcia', azione('tempoOggi', { minuti })) : null,
        scelta('Questa settimana', 'Poi torna la scheda', azione('settimana', { minuti })), scelta('Da ora in poi', 'La scheda si accorcia', sempre)]);
    }
    case 'giorni': {
      const settimana = azione('settimana', { giorni: x.giorni, minuti: x.minuti }); const sempre = azione('giorniScheda', { giorni: x.giorni.length ? x.giorni : null, ...(x.libera?.length ? { libera: x.libera } : {}), ...(x.anche?.length ? { anche: x.anche } : {}) });
      return !attuale || x.quando === 'sempre' ? sempre : x.quando === 'settimana' ? settimana : domanda('Per quando vale?', [scelta('Solo questa settimana', 'Poi torna la scheda', settimana), scelta('Da ora in poi', 'Cambiano i giorni della scheda', sempre)]);
    }
    case 'volte': {
      if (x.quando === 'settimana') return azione('settimana', {});
      const ora = sessions.reduce((t, s) => t + Math.max(1, s.weekdays?.length || 0), 0);
      return ora === x.volte ? { tipo: 'nota', testo: `La tua scheda ha già ${ora} ${ora === 1 ? 'seduta' : 'sedute'} a settimana.` } : azione('guidata', { patch: { giorniSettimana: x.volte } });
    }
    case 'sposta': return x.chiedi ? domanda('Per quando vale?', [scelta(`Solo ${formatDate(x.data, { weekday: true })}`, 'Sposti quella seduta', azione('sposta', { data: x.data })), scelta('Da ora in poi', 'Cambiano i giorni della scheda', azione('giorniScheda', { giorni: null, libera: x.libera }))]) : azione('sposta', { data: x.data });
    case 'salta': return azione('salta', { data: x.data });
    case 'leggera': return azione('settimana', { leggera: true });
    case 'via': return azione('settimana', { prossima: x.prossima });
    case 'saltate': return { tipo: 'nota', testo: 'Le sedute saltate non si recuperano: si riparte dalla prossima, senza serie in più. Se in quella seduta c\'era un lavoro importante, lo trovi proposto in Oggi al posto di uno meno importante.' };
    case 'rientro': return domanda('Dopo una pausa i carichi ripartono più bassi da soli, seduta per seduta. Vuoi altro?', [scelta('Anche meno serie, questa settimana', 'Circa metà delle serie', azione('settimana', { leggera: true })), scelta('Guarda le proposte sui carichi', null, azione('progressione'))]);
    case 'fase': return domanda(`${inBreve(x)}: come procedo?`, [attuale ? scelta('Adatta questa scheda', 'Stessi esercizi: cambiano serie, salti e prevenzione', azione('migliora', { patch: { faseStagione: x.fase }, solo: { momento: true } })) : null, scelta('Prepara una bozza nuova', 'La scheda di adesso resta dov\'è', azione('guidata', { patch: { faseStagione: x.fase } })), attuale ? null : scelta('Segnalo nel profilo', 'Vale per le prossime proposte', azione('profilo', { patch: { faseStagione: x.fase } }))]);
    case 'progressione': return azione('progressione');
    case 'migliora': return azione('migliora');
    case 'nuova': return Object.keys(x.patch).length ? azione('guidata', { patch: x.patch }) : domanda('Che cosa vuoi tenere?', [attuale ? scelta('Quasi tutto', 'Un nuovo blocco: resta ciò che progredisce', azione('blocco')) : null, scelta('Solo obiettivi e giorni', 'Una bozza nuova con la guida', azione('guidata', { patch: {} })), CLAUDE]);
    case 'obiettivo': {
      const ex = x.exIds.length === 1 ? exMap.get(x.exIds[0]) : null;
      const nuovo = ex ? { eserciziObiettivo: [ex.id] } : { obiettivoPrimario: x.obiettivo, ...(x.priorita ? { priorita: [x.priorita] } : {}) };
      return domanda(ex ? `${ex.name} come esercizio obiettivo: come procedo?` : 'Un obiettivo diverso cambia serie, ripetizioni e recuperi. Come procedo?', [scelta('Prepara una bozza nuova', 'La scheda di adesso resta dov\'è', azione('guidata', { patch: nuovo })),
        scelta('Tieni questa scheda', ex ? 'Lo segno nel profilo: vale per le prossime proposte' : 'Lo segno tra le priorità: vale per le prossime proposte', azione('profilo', { patch: ex ? nuovo : x.priorita ? { priorita: [x.priorita] } : nuovo }))]);
    }
    case 'dimagrire': return domanda('Il peso dipende soprattutto da quanto mangi, e di quello l\'app non si occupa. In palestra conviene tenere forza e muscoli.', [scelta('Migliora la scheda che ho', null, azione('migliora')), CLAUDE]);
    default: return { tipo: 'niente' };
  }
}

// Le richieste che valgono per un esercizio nominato: se il nome ne indica più di uno si chiede quale.
function suUno(x, { posti, unaVolta, sessions, exMap }) {
  const voci = unaVolta(posti.filter((v) => x.exIds.includes(v.ex.id)));
  const fai = {
    carico: (id) => azione('carico', { exId: id }), recuperi: (id) => azione('recuperi', { verso: x.verso, exId: id }), serie: (id) => azione('serie', { exId: id, delta: x.delta }),
    schema: (id) => azione('schema', { exId: id, sets: x.sets, repsMin: x.repsMin, repsMax: x.repsMax }),
    facile: (id) => {
      const facili = (exMap.get(id).regress || []).map((k) => exMap.get(k)).filter((e) => e && !e.archived);
      const altro = azione('esercizio', { exId: id, motivo: 'non-piace' });
      return facili.length ? domanda(`Una versione più facile di ${exMap.get(id).name}: quale provi?`, [...facili.map((e) => scelta(e.name, null, azione('scambia', { exId: id, aExId: e.id }))), scelta('Vedi altre alternative', null, altro)]) : altro;
    },
    spostaEsercizio: (id) => {
      const qui = posti.filter((v) => v.ex.id === id).map((v) => v.s.id); const altre = sessions.filter((s) => !qui.includes(s.id)); const giuste = altre.filter((s) => s.weekdays?.some((g) => x.giorni.includes(g)));
      const a = (s) => azione('spostaEsercizio', { exId: id, aSessionId: s.id }); if (!altre.length) return { tipo: 'nota', testo: 'C\'è già in tutte le sedute della scheda.' };
      return giuste.length === 1 ? a(giuste[0]) : domanda(x.giorni.length ? 'In quel giorno non c\'è una seduta della scheda. Dove lo metto?' : 'In quale seduta lo metto?', altre.map((s) => scelta(s.name, null, a(s))));
    },
  }[x.id];
  return voci.length === 1 ? fai(voci[0].ex.id) : domanda('Quale di questi?', voci.map((v) => scelta(v.ex.name, v.dove, fai(v.ex.id))));
}

// Dal testo alla risposta. `capito`: che cosa ho riconosciuto, in poche parole.
export function capisci(testo, stato) {
  const intenti = riconosci(testo, stato);
  if (!intenti.length) return { tipo: 'niente', capito: [], testo: 'Non ho capito che cosa cambiare. Prova con altre parole, scegli qui sotto o prepara la richiesta per Claude.', scelte: [CLAUDE] };
  const capito = intenti.map(inBreve);
  if (intenti.length === 1) return { capito, ...risolvi(intenti[0], stato) };
  const una = intenti.map((x, i) => scelta(capito[i], null, risolvi(x, stato)));
  const tante = intenti.length > p('richieste.insiemeMax');
  return { capito, ...domanda(tante ? 'Hai chiesto più cose insieme: per tenerle tutte conviene Claude. Oppure una per volta.' : 'Sono due cose diverse. Da quale parto?', tante ? [CLAUDE, ...una] : [...una, CLAUDE]) };
}

// Che cosa si scrive nel profilo dopo una richiesta. Negli elenchi le novità vanno davanti e ciò che c'era resta, finché c'è posto; un
// muscolo sta in un elenco solo.
const MASSIMI = { muscoliCrescere: MUSCOLI_MAX, priorita: PRIORITA_MAX, eserciziObiettivo: ESERCIZI_OBIETTIVO_MAX };
export function unisciProfilo(profilo, patch) {
  const out = { ...profilo };
  for (const [k, v] of Object.entries(patch)) out[k] = Array.isArray(v) ? [...new Set([...v, ...(profilo[k] || [])])].slice(0, MASSIMI[k] || Infinity) : v;
  const via = (k, altri) => { if (altri?.length && out[k]?.some((m) => altri.includes(m))) out[k] = out[k].filter((m) => !altri.includes(m)); };
  via('muscoliCrescere', patch.muscoliMantenere?.filter((m) => !patch.muscoliCrescere?.includes(m))); via('muscoliMantenere', patch.muscoliCrescere);
  return out;
}
// Le stesse modifiche, a parole: [{ campo, titolo, sotto }].
export function cambiProfilo(prima, dopo, exMap = new Map()) {
  const campi = new Map(PROFILE_FIELDS.flatMap((g) => g.items).map((f) => [f.key, f]));
  const nomi = { muscoliCrescere: MUSCOLI_CRESCITA, muscoliMantenere: MUSCOLI_CRESCITA, priorita: PRIORITA };
  const dire = (k, v) => (Array.isArray(v) ? v.map((x) => nomi[k]?.[x] || exMap.get(x)?.name || x).join(', ') : String(v ?? '')) || 'non indicato';
  return diffProfile(prima, dopo).map((c) => ({ campo: c.field, titolo: campi.get(c.field)?.label.replace(/ \(fino a \d+\)$/, '') || c.field, sotto: `${dire(c.field, c.to)} (prima: ${dire(c.field, c.from)})` }));
}

// Frasi d'esempio, da toccare al posto di un campo vuoto: la prova controlla che si capiscano tutte.
export const ESEMPI = ['Ho solo 45 minuti', 'Più glutei, meno petto', 'Più recupero tra le serie', 'La palestra non ha il bilanciere', 'Sono malato'];

// Le richieste già pronte: le stesse strade del testo, senza scriverlo.
export function pronte(stato) {
  const m = Object.keys(MUSCOLI_CRESCITA);
  return [
    { id: 'migliora', icona: 'stella', titolo: 'Rendila più efficace', sotto: 'Pochi cambi, ognuno con il perché', esito: azione('migliora') },
    { id: 'crescere', icona: 'piu', titolo: 'Fai crescere un muscolo', esito: domanda('Quale muscolo?', m.map((k) => scelta(nomeM(k), null, azione('crescere', { muscoli: [k], mantenere: [] })))) },
    { id: 'esercizio', icona: 'scambia', titolo: 'Cambia un esercizio', esito: risolvi({ id: 'esercizio', motivo: 'non-piace', exIds: [] }, stato) },
    { id: 'tempo', icona: 'cronometro', titolo: 'Ho meno tempo', esito: risolvi({ id: 'tempo' }, stato) },
    { id: 'giorni', icona: 'calendario', titolo: 'Cambia i giorni', esito: risolvi({ id: 'giorni', giorni: [] }, stato) },
    stato.attuale === false ? null : { id: 'gara', icona: 'trofeo', titolo: 'Ho una gara vicina', esito: risolvi({ id: 'evento', tipo: 'torneo', qualunque: true, data: null }, stato) },
    { id: 'nuova', icona: 'schede', titolo: 'Voglio un\'altra scheda', esito: risolvi({ id: 'nuova', patch: {} }, stato) },
  ].filter(Boolean);
}
