// La seduta di oggi secondo «Come stai» (0.70, decisione dell'utente): se le sensazioni scritte oggi sono peggiori del solito, l'app CHIEDE se
// togliere una serie agli esercizi secondari. Mai da sola, mai un voto né una somma: si contano le sensazioni peggiori della propria
// normalità. I principali, la potenza, la prevenzione e la mobilità restano com'erano; il carico non cambia. Vale solo per oggi. Dati puri.
import { CAMPI_RECUPERO } from './recupero.js';
import { conSerie } from './serieDiverse.js';
import { ruoloDi } from './catalog.js';
import { addDays } from './dates.js';
import { p } from './parametri.js';

const MIGLIORE_SE_ALTO = new Set(['sonno', 'recupero']);
const A_PAROLE = { sonno: 'il sonno', stanchezza: 'la stanchezza', indolenzimento: 'l\'indolenzimento', recupero: 'il recupero' };
const ESTREMI = 6; // scala da 1 a 5: 6 - valore la rovescia
const peggio = (k, v) => (MIGLIORE_SE_ALTO.has(k) ? ESTREMI - v : v); // da 1 (bene) a 5 (male)
const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

// Quali sensazioni di oggi sono peggiori del solito. Con poche registrazioni il «solito» non si conosce: ne servono di più, tutte brutte.
export function sensazioniPeggiori(recovery, oggi) {
  const vivi = (recovery || []).filter((r) => !r.deletedAt);
  const r = vivi.find((x) => x.date === oggi); if (!r) return { voci: [], conStoria: false, basta: false };
  const prima = vivi.filter((x) => x.date < oggi && x.date >= addDays(oggi, -p('giornata.giorniSolito')));
  const conStoria = prima.length >= p('giornata.registrazioniMin');
  const voci = CAMPI_RECUPERO.map((c) => c.key).filter((k) => {
    if (r[k] == null || peggio(k, r[k]) < p('giornata.valoreBrutto')) return false;
    const suoi = prima.map((x) => x[k]).filter((v) => v != null).map((v) => peggio(k, v));
    return !conStoria || !suoi.length || peggio(k, r[k]) > mediana(suoi);
  });
  return { voci, conStoria, basta: voci.length >= p(conStoria ? 'giornata.sensazioniMin' : 'giornata.sensazioniSenzaStoria') };
}

const RESTANO = ['principale', 'potenza', 'prevenzione', 'mobilita'];
export function sedutaMenoUna(sessione, exMap) {
  return { ...sessione, exercises: sessione.exercises.map((pe) => {
    const ex = exMap.get(pe.exerciseId);
    if (!ex || pe.sets <= 1 || RESTANO.includes(pe.ruolo || ruoloDi(ex))) return pe;
    if (ex.laterality === 'unilaterale' && !pe.perLato) return pe; // prescrizioni storiche a righe
    const { ultimaLibera, ...meno } = conSerie(pe, pe.sets - 1);
    return meno;
  }) };
}

// { session, tolte, testo, perche } oppure null se non c'è niente da proporre.
export function propostaGiornata({ recovery, oggi, seduta, exMap }) {
  const s = sensazioniPeggiori(recovery, oggi); if (!s.basta || !seduta?.exercises?.length) return null;
  const session = sedutaMenoUna(seduta, exMap);
  const cambiati = session.exercises.filter((pe, i) => pe.sets < seduta.exercises[i].sets);
  if (!cambiati.length) return null;
  const nomi = s.voci.map((k) => A_PAROLE[k]);
  const voci = nomi.length > 1 ? `${nomi.slice(0, -1).join(', ')} e ${nomi.at(-1)}` : nomi[0];
  return { session, tolte: cambiati.length, testo: `Tolgo una serie ${cambiati.length === 1 ? `a ${exMap.get(cambiati[0].exerciseId).name}` : `ai ${cambiati.length} esercizi secondari`}? I principali restano uguali, con gli stessi carichi.`,
    perche: `Oggi ${voci} ${s.voci.length === 1 ? 'è peggiore' : 'sono peggiori'} ${s.conStoria ? 'di come li segni di solito' : 'del normale'}. Sono sensazioni tue, non misure: come stai lo sai tu, e spesso scaldandosi va meglio. Le ricerche non danno una regola su quante serie togliere: è una scelta prudente dell'app.` };
}
