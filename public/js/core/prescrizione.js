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

export const ESPERIENZA = { 'Nessuna o quasi': 'principiante', 'Meno di 1 anno': 'principiante', '1–3 anni': 'intermedio', 'Più di 3 anni': 'esperto' };
export const livelloAtleta = (profilo) => ESPERIENZA[profilo?.esperienzaPalestra] || null;

const FASI_GARA = ['avvicinamento', 'settimana-gara'];
const conFonte = (testo, chiave) => ({ testo, fonte: chiave ? provenienza(chiave) : 'catalogo' });

// `ex`: esercizio del catalogo. `profilo`: profilo atleta (anche vuoto). `fase`: facoltativa, la fase del calendario
// (core/fase.js); di solito NON si passa quando si costruisce una scheda per più settimane: vicino a una gara l'app lo dice
// già in seduta. `ruolo`: ruolo nella scheda se diverso da quello del catalogo.
export function prescrizioneConsigliata(ex, { profilo = {}, fase = null, ruolo = null } = {}) {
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

  // ---- esperienza
  const liv = livelloAtleta(profilo);
  if (!liv) motivi.push(conFonte('Esperienza in palestra non indicata nel profilo: nessun adattamento all\'esperienza.'));
  if (liv === 'principiante') {
    if (conRpe && pe.rpe > p('prescrizione.rpeMaxPrincipiante') && ['forza', 'potenza'].includes(ex.categoria)) {
      pe.rpe = p('prescrizione.rpeMaxPrincipiante');
      motivi.push(conFonte(`Esperienza breve: sforzo obiettivo RPE ${pe.rpe}, più lontano dal cedimento. I guadagni di forza risultano simili con riserve diverse, e la priorità è la tecnica.`, 'prescrizione.rpeMaxPrincipiante'));
    }
    if (r === 'principale' && pe.sets > p('prescrizione.serieMaxPrincipiante')) {
      pe.sets = p('prescrizione.serieMaxPrincipiante');
      motivi.push(conFonte(`Esperienza breve: ${pe.sets} serie per i lavori principali bastano per la forza.`, 'prescrizione.serieMaxPrincipiante'));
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
  if (prioritarie.length && !FASI_GARA.includes(fase) && r !== 'mobilita') {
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

  if (ex.laterality === 'unilaterale') motivi.push(conFonte('Lavoro su un lato: le serie sono per lato (destra e sinistra insieme contano una serie).'));
  const affidabilita = fonteBase === 'documento' ? 'documento' : 'orientativo';
  return { pe, motivi, avvisi, affidabilita };
}
