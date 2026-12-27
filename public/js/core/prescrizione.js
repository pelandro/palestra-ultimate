// Prescrizione consigliata di un esercizio nel contesto dell'atleta: si parte da «come proporlo» del catalogo (valori di
// partenza con la loro fonte) e si adatta a esperienza, fase della stagione, priorità e, se indicata, vicinanza a una gara.
// Ogni modifica porta il suo perché e la provenienza del numero (parametri.js). Non è una prescrizione definitiva: è una
// proposta che l'utente vede e cambia liberamente nell'editor. Senza dati del profilo restano i valori del catalogo.
// Dati puri.
import { newPrescription } from './programs.js';
import { p, provenienza } from './parametri.js';
import { ruoloDi } from './catalog.js';
import { qualitaDi } from './qualitaAtletiche.js';
import { PRIORITA } from './profile.js';
import { monoarticolare } from './muscoli.js';

export const ESPERIENZA = { 'Nessuna o quasi': 'principiante', 'Meno di 1 anno': 'principiante', '1–3 anni': 'intermedio', 'Più di 3 anni': 'esperto' };
export const livelloAtleta = (profilo) => ESPERIENZA[profilo?.esperienzaPalestra] || null;

const FASI_GARA = ['avvicinamento', 'settimana-gara'];

// Scopo di un esercizio di forza nella scheda (0.20.0): cambia ripetizioni, sforzo e recupero. Lo decide il motore di creazione
// (core/obiettivi.js) dall'obiettivo e dal ruolo; senza scopo restano i valori del catalogo, come prima.
export const SCOPI = {
  forza: { titolo: 'forza', reps: ['scopo.forzaRepsMin', 'scopo.forzaRepsMax'], rpe: () => 'scopo.forzaRpe', rec: () => 'scopo.forzaRecuperoSec',
    perche: 'Scopo forza: poche ripetizioni con carichi alti e recuperi lunghi, lontano dal cedimento (i guadagni di forza sono simili con riserve diverse).' },
  moderata: { titolo: 'seduta moderata', reps: ['scopo.moderataRepsMin', 'scopo.moderataRepsMax'], rpe: () => 'scopo.forzaRpe', rec: () => 'scopo.ipertrofiaRecuperoSec',
    perche: 'Seduta moderata dello stesso movimento (progressione ondulata): più ripetizioni con un carico un po\' più basso.' },
  ipertrofia: { titolo: 'massa muscolare', reps: ['scopo.ipertrofiaRepsMin', 'scopo.ipertrofiaRepsMax'],
    rpe: (ex) => (monoarticolare(ex) ? 'scopo.ipertrofiaRpeIsolamento' : 'scopo.ipertrofiaRpe'), rec: (ex) => (monoarticolare(ex) ? 'scopo.isolamentoRecuperoSec' : 'scopo.ipertrofiaRecuperoSec'),
    perche: 'Scopo massa muscolare: ripetizioni medie e più vicino al cedimento, senza arrivarci per regola.' },
};

// Metodi di progressione (core/obiettivi.js li sceglie): qui solo il testo che finisce nella prescrizione.
export const METODI = {
  lineare: 'Lineare', doppia: 'Doppia progressione', ondulata: 'Ondulata', mantenimento: 'Mantenimento',
};
const riserva = (rpe) => (rpe ? `circa ${Math.max(0, 10 - rpe)} ripetizioni in riserva (RPE ${rpe})` : 'qualche ripetizione in riserva');
export function testoProgressione(metodo, pe, { conRpe = true } = {}) {
  const fascia = pe.repsMin === pe.repsMax ? `${pe.repsMax}` : `${pe.repsMin}–${pe.repsMax}`;
  const sforzo = conRpe && pe.rpe ? ` con RPE entro ${pe.rpe}` : '';
  if (metodo === 'lineare') return `Stesse ripetizioni (${fascia}) in tutte le serie: quando le completi in 2 sedute di fila${sforzo}, l'app propone il carico successivo.`;
  if (metodo === 'ondulata') return `Resta nella fascia ${fascia}: quando arrivi in alto in tutte le serie per 2 sedute di fila${sforzo}, l'app propone più carico. Le sedute pesante e moderata dello stesso movimento salgono ognuna per conto suo.`;
  if (metodo === 'mantenimento') return `Obiettivo mantenere: stessi carichi e ripetizioni (${fascia}). Si aumenta solo se per 2 sedute di fila ti viene facile${sforzo}.`;
  return `Resta nella fascia ${fascia}: quando arrivi a ${pe.repsMax} in tutte le serie per 2 sedute di fila${sforzo}, l'app propone più carico e si riparte dal basso.`;
}
const conFonte = (testo, chiave) => ({ testo, fonte: chiave ? provenienza(chiave) : 'catalogo' });

// `ex`: esercizio del catalogo. `profilo`: profilo atleta (anche vuoto). `fase`: facoltativa, la fase del calendario
// (core/fase.js); di solito NON si passa quando si costruisce una scheda per più settimane: vicino a una gara l'app lo dice
// già in seduta. `ruolo`: ruolo nella scheda se diverso da quello del catalogo.
// `scopo` (facoltativo, SCOPI) e `metodo` (facoltativo, METODI) arrivano dal motore di creazione; `usaRpe` dice se l'atleta
// usa l'RPE (se no, lo sforzo resta indicativo e conta finire le ripetizioni con buona tecnica).
export function prescrizioneConsigliata(ex, { profilo = {}, fase = null, ruolo = null, scopo = null, metodo = null, usaRpe = true } = {}) {
  const pe = newPrescription(ex);
  const motivi = [];
  const avvisi = [];
  const r = ruolo || ruoloDi(ex);
  const tempo = ex.measure === 'time' || ex.measure === 'kg_time';
  const conRpe = pe.rpe != null;
  const fonteBase = ex.proposta?.fonte || null;
  motivi.push(conFonte(ex.proposta
    ? `Si parte da «come proporlo» del catalogo (${fonteBase === 'documento' ? 'dentro una fascia dei documenti di partenza' : 'valore orientativo dell\'app'}).`
    : 'L\'esercizio non dice come proporlo: valori generici di partenza, da adattare.'));

  // ---- scopo (dal motore di creazione): ripetizioni, sforzo e recupero per forza, seduta moderata o massa muscolare
  const sc = SCOPI[scopo];
  const conRipetizioni = ex.measure === 'kg_reps' || ex.measure === 'reps';
  if (sc && ex.categoria === 'forza' && conRipetizioni) {
    pe.repsMin = p(sc.reps[0]);
    pe.repsMax = p(sc.reps[1]);
    if (metodo === 'lineare') {
      const fisse = p(scopo === 'ipertrofia' ? 'metodo.repsLineareIpertrofia' : 'metodo.repsLineareForza');
      pe.repsMin = Math.min(pe.repsMax, Math.max(pe.repsMin, fisse));
      pe.repsMax = pe.repsMin;
    }
    if (ex.measure === 'kg_reps') pe.rpe = p(sc.rpe(ex));
    pe.restSec = p(sc.rec(ex));
    // forza: 2–3 serie per esercizio e per seduta; il resto del guadagno viene dal ripetere il gesto in un'altra seduta (MB64)
    if (scopo === 'forza' && r === 'principale') pe.sets = Math.min(pe.sets, p('dose.forzaSerieEsposizione'));
    motivi.push(conFonte(`${sc.perche} ${pe.repsMin === pe.repsMax ? pe.repsMax : `${pe.repsMin}–${pe.repsMax}`} ripetizioni${pe.rpe ? `, RPE ${pe.rpe}` : ''}, recupero ${Math.round(pe.restSec / 60 * 10) / 10} min.`, sc.reps[0]));
  }

  // ---- esperienza
  const liv = livelloAtleta(profilo);
  if (!liv) motivi.push(conFonte('Esperienza in palestra non indicata nel profilo: nessun adattamento all\'esperienza.'));
  if (liv === 'principiante') {
    if (conRpe && pe.rpe > p('prescrizione.rpeMaxPrincipiante') && ['forza', 'potenza', 'prevenzione', 'core'].includes(ex.categoria)) {
      pe.rpe = p('prescrizione.rpeMaxPrincipiante');
      motivi.push(conFonte(`Esperienza breve: sforzo obiettivo RPE ${pe.rpe}, più lontano dal cedimento. I guadagni di forza risultano simili con riserve diverse, e la priorità è la tecnica.`, 'prescrizione.rpeMaxPrincipiante'));
    }
    if (r === 'principale' && pe.sets > p('prescrizione.serieMaxPrincipiante')) {
      pe.sets = p('prescrizione.serieMaxPrincipiante');
      motivi.push(conFonte(`Esperienza breve: ${pe.sets} serie per i lavori principali bastano per la forza.`, 'prescrizione.serieMaxPrincipiante'));
    }
    // solo dal motore di creazione (metodo indicato): poche serie per cominciare, poi si sale
    if (metodo && r !== 'principale' && ['forza', 'core', 'prevenzione'].includes(ex.categoria) && pe.sets > p('motore.serieInizio')) {
      pe.sets = p('motore.serieInizio');
      motivi.push(conFonte(`Esperienza breve: si parte da ${pe.sets} serie. Nei primi mesi poche serie bastano a migliorare; si aggiunge dopo.`, 'motore.serieInizio'));
    }
    if ((ex.level || 1) >= p('prescrizione.livelloAvanzato')) {
      avvisi.push({ testo: `${ex.name} è un esercizio avanzato e l'esperienza indicata è breve: valuta una versione più facile${ex.regress?.length ? ' (vedi «Più facili» nel catalogo)' : ''} finché la tecnica è sicura.` });
    }
  }

  // ---- fase della stagione (profilo)
  if (profilo?.faseStagione === 'In stagione' && ['principale', 'complementare'].includes(r) && !tempo && pe.sets > p('volume.serieMinPrincipale')) {
    pe.sets = Math.max(p('volume.serieMinPrincipale'), pe.sets - p('prescrizione.riduzioneSerieStagione'));
    motivi.push(conFonte('In stagione: una serie in meno, stessi carichi e stesse ripetizioni. Mantenere l\'intensità con meno volume ha mantenuto forza e sprint in calciatori con una seduta a settimana.', 'prescrizione.riduzioneSerieStagione'));
  }

  // ---- priorità
  const priorita = (profilo?.priorita || []).filter((k) => k in PRIORITA);
  const qualita = qualitaDi(ex);
  const prioritarie = priorita.filter((k) => qualita.has(k));
  // in stagione si mantiene: la priorità decide l'ordine e che cosa resta, non aggiunge serie ai lavori di forza (annullerebbe la riduzione)
  const mantiene = profilo?.faseStagione === 'In stagione' && ['principale', 'complementare'].includes(r) && !tempo;
  if (prioritarie.length && !mantiene && !FASI_GARA.includes(fase) && r !== 'mobilita') {
    const max = p('volume.serieMaxPrincipale');
    if (pe.sets < max) {
      pe.sets += p('prescrizione.seriePriorita');
      motivi.push(conFonte(`Allena una tua priorità (${prioritarie.map((k) => PRIORITA[k].toLowerCase()).join(', ')}): una serie in più.`, 'prescrizione.seriePriorita'));
    }
  }

  // ---- vicino a una gara (solo se la fase è passata)
  if (FASI_GARA.includes(fase) && !tempo && r !== 'mobilita' && r !== 'prevenzione') {
    const prima = pe.sets;
    pe.sets = Math.max(1, Math.round(pe.sets * (1 - p('prescrizione.riduzioneVolumeGaraPct') / 100)));
    if (pe.sets < prima) motivi.push(conFonte(`Gara vicina: serie da ${prima} a ${pe.sets}, senza ridurre carico né ripetizioni (nel taper si riduce il volume, non l'intensità).`, 'prescrizione.riduzioneVolumeGaraPct'));
  }

  // ---- potenza con carico: volume basso-moderato
  if (ex.categoria === 'potenza' && ex.measure === 'kg_reps' && pe.repsMax && pe.sets * pe.repsMax > p('prescrizione.ripetizioniMaxPotenza')) {
    pe.repsMax = Math.max(pe.repsMin || 1, Math.floor(p('prescrizione.ripetizioniMaxPotenza') / pe.sets));
    if (pe.repsMin > pe.repsMax) pe.repsMin = pe.repsMax;
    motivi.push(conFonte(`Potenza: al massimo circa ${p('prescrizione.ripetizioniMaxPotenza')} ripetizioni in tutto, per mantenere la velocità.`, 'prescrizione.ripetizioniMaxPotenza'));
  }

  // ---- pausa o recupero: sforzo più basso
  if (profilo?.faseStagione === 'Pausa o recupero' && pe.rpe != null && pe.rpe > p('stagione.rpeMaxPausa')) {
    pe.rpe = p('stagione.rpeMaxPausa');
    motivi.push(conFonte(`Pausa o recupero: sforzo obiettivo RPE ${pe.rpe}, si mantiene l'abitudine senza cercare il limite.`, 'stagione.rpeMaxPausa'));
  }

  // ---- testi per l'editor (solo se arriva dal motore): come scegliere il carico e come progredire
  if (sc && ex.categoria === 'forza' && conRipetizioni) {
    pe.loadCriterion = ex.measure === 'kg_reps'
      ? `Carico con cui chiudi ogni serie con ${riserva(pe.rpe)}${usaRpe ? '' : ' (indicativo: conta finire le ripetizioni con buona tecnica)'}. Mai al cedimento per regola.`
      : 'Ripetizioni pulite, con qualche ripetizione in riserva.';
  }
  if (metodo && METODI[metodo] && !tempo && ex.categoria === 'forza' && conRipetizioni) pe.progression = testoProgressione(metodo, pe, { conRpe: usaRpe });

  if (ex.laterality === 'unilaterale') motivi.push(conFonte('Lavoro su un lato: le serie sono per lato (destra e sinistra insieme contano una serie).'));
  const affidabilita = fonteBase === 'documento' ? 'documento' : 'orientativo';
  return { pe, motivi, avvisi, affidabilita };
}
