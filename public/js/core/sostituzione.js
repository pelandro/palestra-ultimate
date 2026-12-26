// Sostituire un esercizio per un MOTIVO (0.56): conservare la funzione, non trovare «un altro esercizio per lo stesso muscolo». Il
// motivo decide che cosa resta e che cosa può cambiare. Criteri in ordine, mai punteggi; ogni alternativa ha una riga di confronto.
// Con un fastidio l'app propone lavori che caricano meno le stesse zone: non è una cura né una garanzia. Dati puri.
import { direzioneDi, funzioneDi, diRipiego, DIREZIONI, stabilitaRichiesta, faticaGenerale } from './identita.js';
import { famigliaDi } from './alternative.js';
import { zoneCaricate } from './muscoli.js';
import { statoAttrezzatura } from './elenco.js';
import { ZONE_DELICATE } from './profile.js';

// `motivoId`: il motivo corrispondente nel registro della scheda (MOTIVI_VARIAZIONE)
export const MOTIVI_SOSTITUZIONE = [
  { id: 'occupato', label: 'Attrezzo occupato', conserva: 'Stesso lavoro con un altro attrezzo. Vale per oggi: la scheda non cambia.', motivoId: 'attrezzatura' },
  { id: 'non-piace', label: 'Non mi piace', conserva: 'Stessa funzione, esecuzione diversa.', motivoId: 'esigenze' },
  { id: 'disagio', label: 'Fastidio o disagio', conserva: 'Stesso obiettivo della seduta, caricando meno le stesse zone. Non è una cura: se il fastidio resta, fermati e chiedi a un professionista.', motivoId: 'tolleranza' },
  { id: 'fermo', label: 'Non progredisco', conserva: 'Stesso movimento con una variante. Prima di cambiare conviene guardare la progressione: spesso bastano sforzo o serie.', motivoId: 'stallo' },
];

const QUANTI = 6;
const PARTI = 4; // quante differenze si leggono in una riga
const FATICA = { bassa: 0, media: 1, alta: 2 };
const STABILE = { bassa: 0, media: 1, alta: 2 };
const NOMI_ATTREZZO = { 'corpo-libero': 'a corpo libero', manubri: 'con i manubri', bilanciere: 'con il bilanciere', macchina: 'alla macchina', cavo: 'ai cavi', kettlebell: 'con il kettlebell', landmine: 'con il landmine', banda: 'con l\'elastico', 'trap-bar': 'con la trap bar', sbarra: 'alla sbarra', parallele: 'alle parallele', fitball: 'con la fitball' };

const stessaDirezione = (a, b) => { const d = direzioneDi(a); return d ? direzioneDi(b) === d : b.pattern === a.pattern; };
const altroAttrezzo = (a, b) => (a.equipment || []).some((x) => !(b.equipment || []).includes(x));
const curata = (a, b) => (a.equivalents || []).includes(b.id) || (b.equivalents || []).includes(a.id);
const livello = (e) => e.level || 1;
const si = (x) => (x ? 0 : 1);

// La riga che dice che cosa resta e che cosa cambia.
export function confrontoEsercizi(a, b) {
  const d = direzioneDi(a);
  const parti = [d && direzioneDi(b) === d ? `stessa ${DIREZIONI[d].replace(/ \(.*\)/, '')}` : b.pattern === a.pattern ? (a.categoria === 'forza' ? 'stesso movimento' : 'stesso tipo di lavoro') : famigliaDi(a) === famigliaDi(b) ? 'stesso obiettivo, movimento diverso' : 'stessa zona, lavoro diverso'];
  const nuovo = (b.equipment || []).find((x) => !(a.equipment || []).includes(x) && NOMI_ATTREZZO[x]);
  if (nuovo) parti.push(NOMI_ATTREZZO[nuovo]);
  const zone = zoneCaricate(a).filter((z) => !zoneCaricate(b).includes(z)).map((z) => (ZONE_DELICATE[z] || z).toLowerCase());
  if (zone.length) parti.push(`meno carico su ${zone.join(' e ')}`);
  if (livello(b) !== livello(a)) parti.push(livello(b) < livello(a) ? 'più facile da imparare' : 'più tecnico');
  const st = STABILE[stabilitaRichiesta(b)] - STABILE[stabilitaRichiesta(a)];
  if (st && a.gruppo === 'gambe') parti.push(st < 0 ? 'più stabile' : 'chiede più equilibrio');
  const fa = FATICA[faticaGenerale(b)] - FATICA[faticaGenerale(a)];
  if (fa) parti.push(fa < 0 ? 'meno fatica generale' : 'più fatica generale');
  const testo = parti.slice(0, PARTI).join(', ');
  return testo[0].toUpperCase() + testo.slice(1);
}

// `presenti`: ID già nella seduta (non si ripetono); `evita`: esercizi che l'utente non vuole; `rispondono`: esercizi saliti con lui in
// più periodi (core/memoria.js), prima degli altri a parità di scopo. Restituisce [{ex, confronto}].
export function alternativePerMotivo({ ex, esercizi, motivo, attrezzi = [], evita = [], presenti = [], preferiti = [], rispondono = [] }) {
  if (!ex) return [];
  const usabili = esercizi.filter((e) => e.id !== ex.id && !e.archived && !e.soloSuProposta && !evita.includes(e.id) && !presenti.includes(e.id) && statoAttrezzatura(e, attrezzi) !== 'manca');
  const famiglia = (e) => e.categoria === ex.categoria && famigliaDi(e) === famigliaDi(ex) && (e.plane || 'sagittale') === (ex.plane || 'sagittale');
  const direzione = (e) => e.categoria === ex.categoria && stessaDirezione(ex, e);
  const zone = zoneCaricate(ex);
  const comuni = (e) => zoneCaricate(e).filter((z) => zone.includes(z)).length;
  const misura = (e) => si(e.measure === ex.measure);
  const funzione = (e) => si(funzioneDi(e) === funzioneDi(ex));
  const vicino = (e) => Math.abs(livello(e) - livello(ex));
  const comune = [(e) => si(!diRipiego(e)), funzione, (e) => si(curata(ex, e)), (e) => si(preferiti.includes(e.id)), (e) => si(rispondono.includes(e.id)), vicino, (e) => Math.abs(STABILE[stabilitaRichiesta(e)] - STABILE[stabilitaRichiesta(ex)])];
  // «meno impegnativo»: meno zone in comune, meno fatica generale o un livello più basso; mai un salto
  const piuLeggero = (e) => e.categoria !== 'pliometria' && (comuni(e) < zone.length || FATICA[faticaGenerale(e)] < FATICA[faticaGenerale(ex)] || livello(e) < livello(ex));
  const regole = {
    occupato: { filtri: [(e) => direzione(e) && altroAttrezzo(ex, e), (e) => famiglia(e) && altroAttrezzo(ex, e)], criteri: [misura, ...comune] },
    'non-piace': { filtri: [direzione, famiglia], criteri: [misura, ...comune] },
    disagio: {
      filtri: [(e) => piuLeggero(e) && (famiglia(e) || direzione(e)), (e) => piuLeggero(e) && e.categoria === ex.categoria && e.gruppo === ex.gruppo],
      criteri: [comuni, (e) => si(direzione(e)), (e) => si(famiglia(e)), misura, (e) => FATICA[faticaGenerale(e)], livello, (e) => STABILE[stabilitaRichiesta(e)]],
    },
    fermo: { filtri: [(e) => direzione(e) && e.measure === ex.measure], criteri: comune },
  }[motivo];
  if (!regole) return [];
  const scelti = [];
  for (const filtro of regole.filtri) {
    if (scelti.length > 1) break; // il filtro più largo serve solo se quello stretto non dà una scelta
    const gruppo = usabili.filter((e) => filtro(e) && !scelti.includes(e));
    gruppo.sort((a, b) => { for (const c of regole.criteri) { const n = c(a) - c(b); if (n) return n; } return a.name.localeCompare(b.name, 'it'); });
    scelti.push(...gruppo);
  }
  return scelti.slice(0, QUANTI).map((e) => ({ ex: e, confronto: `${confrontoEsercizi(ex, e)}${rispondono.includes(e.id) ? ', con te è già cresciuto' : ''}` }));
}
