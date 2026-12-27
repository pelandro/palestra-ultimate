// Adattamento della scheda INTERA (non del singolo esercizio): guarda le ultime settimane e propone, senza applicare nulla,
// che cosa rivedere. Regole:
//  - mai una reazione a una seduta sola: ogni segnale chiede un periodo (`adattamento.settimane`) e un minimo di dati;
//  - le sedute saltate non si recuperano: con poca aderenza si propone una scheda più sostenibile, non di fare di più;
//  - una settimana più leggera si propone SOLO se almeno due segnali vanno nella stessa direzione (sforzo alto, stalli diffusi,
//    carico dello sport più alto del solito). Lo scarico non è automatico: le ricerche non ne fissano frequenza e durata (MB37);
//  - vicino a una gara si propone di ridurre il volume mantenendo i carichi (MB36);
//  - correlazione non è causalità: i segnali descrivono ciò che è registrato, non ne spiegano il perché.
// Dati puri.
import { planInRange, adherence } from './pianificazione.js';
import { contestoScheda } from './contestoDecisione.js';
import { isCounted, countedSets, rpeSerie } from './calc.js';
import { addDays } from './dates.js';
import { p, provenienza } from './parametri.js';

const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);

// `program`: scheda con `versions`, `planPeriods`, `activeVersionId`. `fase`: faseDelGiorno (facoltativa).
// Restituisce {periodo:{from,to}, segnali:[{id, testo, perche, affidabilita}], proposte:[{id, testo, perche, affidabilita}], datiInsufficienti}.
export function adattamentoScheda({ program, workouts = [], exMap, profile = {}, today, fase = null, events = [], settings = {}, velocita = [] }) {
  const from = addDays(today, -p('adattamento.settimane') * 7 + 1);
  const segnali = [];
  const proposte = [];
  const versione = program?.versions?.find((v) => v.id === program.activeVersionId) || program?.versions?.[program.versions.length - 1];
  if (!program || !versione) return { periodo: { from, to: today }, segnali, proposte, datiInsufficienti: true };
  const delProgramma = workouts.filter((w) => w.source?.programId === program.id && w.date >= from && w.date <= today);
  const svolte = delProgramma.filter(isCounted);

  // 1) aderenza alle sedute previste
  const { items } = planInRange([program], workouts, from, today, today);
  const ad = adherence(items, from, today, today);
  if (ad.planned >= p('adattamento.minSedutePreviste') && ad.pct < p('adattamento.aderenzaBassaPct')) {
    const motivi = items.filter((o) => o.status === 'saltata' && o.reason).map((o) => o.reason);
    const frequente = motivi.length ? Object.entries(motivi.reduce((m, r) => ({ ...m, [r]: (m[r] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0][0] : null;
    segnali.push({ id: 'aderenza', testo: `Svolte ${ad.completed + ad.partial} sedute su ${ad.planned} previste nelle ultime ${p('adattamento.settimane')} settimane (${ad.pct}%).`, perche: frequente ? `Motivo indicato più spesso: «${frequente}».` : 'Nessun motivo indicato per le sedute saltate.', affidabilita: provenienza('adattamento.aderenzaBassaPct') });
    const nSedute = versione.sessions.reduce((n, s) => n + (s.weekdays?.length || 0), 0);
    proposte.push({ id: 'sostenibile', testo: nSedute > 1 ? `Valuta una scheda più sostenibile: ${nSedute - 1} sedute a settimana invece di ${nSedute}, oppure sedute più brevi con i soli lavori prioritari.` : 'Valuta sedute più brevi con i soli lavori prioritari, o un altro giorno più comodo.', perche: 'Una scheda che si riesce a fare dà più di una scheda ideale che si salta. Le sedute saltate non si recuperano: si riparte dalla successiva.', affidabilita: provenienza('adattamento.aderenzaBassaPct') });
  }

  // 2) durata reale oltre il tempo disponibile
  const minuti = Number(profile.minutiSeduta);
  const durate = svolte.map((w) => w.durationMin).filter((x) => x > 0);
  if (minuti > 0 && durate.length >= p('adattamento.minSeduteDurata')) {
    const med = mediana(durate);
    if (med > minuti * (1 + p('adattamento.durataOltrePct') / 100)) {
      segnali.push({ id: 'durata', testo: `Le sedute durano in mediana ${Math.round(med)} minuti, contro i ${minuti} disponibili.`, perche: `Calcolato su ${durate.length} sedute svolte con la durata registrata.`, affidabilita: provenienza('adattamento.durataOltrePct') });
      proposte.push({ id: 'accorcia', testo: 'Accorcia le sedute partendo dagli esercizi complementari che non allenano le tue priorità (i controlli della scheda dicono quali, seduta per seduta).', perche: 'Il tempo che hai è un vincolo: meglio togliere ciò che conta meno che saltare sedute intere.', affidabilita: provenienza('adattamento.durataOltrePct') });
    }
  }

  // 3) progressione: principali fermi o in calo, con le stesse decisioni di Oggi, Progressione e seduta
  const rev = contestoScheda({ program, version: versione, exMap, workouts, events, settings, oggi: today, fase, profilo: profile, velocita }).decisioni;
  const principali = rev.filter((r) => r.ruolo === 'principale' && r.azione !== 'dati');
  const inStallo = principali.filter((r) => r.stallo || r.calo);
  const stalliDiffusi = principali.length > 0 && pct(inStallo.length, principali.length) >= p('adattamento.quotaStalliPct');
  if (stalliDiffusi) {
    segnali.push({ id: 'stalli', testo: `${inStallo.length} esercizi principali su ${principali.length} sono fermi o in calo: ${inStallo.map((r) => r.nome).join(', ')}.`, perche: 'Si guarda l\'andamento di almeno cinque settimane, non una o due sedute.', affidabilita: provenienza('adattamento.quotaStalliPct') });
    proposte.push({ id: 'rivedi-blocco', testo: 'Rivedi il blocco: prima controlla recupero, sonno e carico del campo; poi valuta un cambio di stimolo per i principali (fascia di ripetizioni o variante), con una nuova versione e il motivo «stallo».', perche: 'Quando molti principali si fermano insieme il problema raramente è un esercizio solo. Il cambio resta una tua scelta.', affidabilita: provenienza('adattamento.quotaStalliPct') });
  }

  // 4) sforzo alto diffuso (RPE medio delle sedute)
  const rpeSeduta = svolte.map((w) => { const r = (w.entries || []).flatMap((e) => countedSets(e).map(rpeSerie).filter((v) => v != null)); return r.length >= p('fase.minSerieRpe') ? r.reduce((a, b) => a + b, 0) / r.length : null; }).filter((x) => x != null);
  const sforzoAlto = rpeSeduta.length >= p('adattamento.minSeduteDurata') && pct(rpeSeduta.filter((x) => x >= p('fase.rpeAlto')).length, rpeSeduta.length) >= p('adattamento.quotaSforzoAltoPct');
  if (sforzoAlto) segnali.push({ id: 'sforzo', testo: `Sforzo medio molto alto (RPE ${p('fase.rpeAlto')} o più) in ${rpeSeduta.filter((x) => x >= p('fase.rpeAlto')).length} sedute su ${rpeSeduta.length}.`, perche: 'Il documento di partenza invita a non lavorare sempre vicino al cedimento.', affidabilita: provenienza('adattamento.quotaSforzoAltoPct') });

  // 5) carico dello sport più alto del solito (dalla fase)
  const c = fase?.carico;
  const sportAlto = !!(c && !c.sportMancanti && c.sportMediaPrecedenti && c.sportUltimaSettimana > c.sportMediaPrecedenti * p('fase.saltoCarico'));
  if (sportAlto) segnali.push({ id: 'sport', testo: 'Il carico fuori palestra degli ultimi 7 giorni è più alto del tuo solito.', perche: 'Confronto con le tue settimane precedenti (RPE × minuti registrati), non un limite di sicurezza.', affidabilita: provenienza('fase.saltoCarico') });

  // 6) settimana più leggera: solo con segnali concordi
  // le riduzioni proposte per sforzo alto NON contano qui: sono lo stesso dato dello sforzo (si conterebbe due volte)
  const progressioneFerma = stalliDiffusi;
  const concordi = [sforzoAlto, progressioneFerma, sportAlto].filter(Boolean).length;
  if (concordi >= p('adattamento.segnaliConcordi')) proposte.push({ id: 'leggera', testo: 'Valuta una settimana più leggera: stessi esercizi, circa metà delle serie, carichi un po\' più bassi.', perche: `Più segnali vanno nella stessa direzione (${[sforzoAlto && 'sforzo alto', progressioneFerma && 'progressione ferma', sportAlto && 'campo più carico'].filter(Boolean).join(', ')}). Le ricerche non fissano quando fare uno scarico: è una proposta, non una regola.`, affidabilita: 'documento di partenza (MB37): definizione di consenso, frequenza non stabilita' });

  // 7) gara vicina: taper
  if (fase && ['avvicinamento', 'settimana-gara'].includes(fase.fase)) {
    const indice = proposte.findIndex((x) => x.id === 'leggera');
    if (indice >= 0) proposte.splice(indice, 1);
    proposte.push({ id: 'taper', testo: `${fase.etichetta}${fase.evento ? ` («${fase.evento.titolo}»)` : ''}: riduci le serie di circa la metà mantenendo carichi e ripetizioni.`, perche: 'Nel taper si riduce il volume (41–60%) senza ridurre intensità e frequenza (studi su sport prevalentemente individuali).', affidabilita: provenienza('prescrizione.riduzioneVolumeGaraPct') });

  }
  const datiInsufficienti = ad.planned < p('adattamento.minSedutePreviste') && svolte.length < p('adattamento.minSeduteDurata');
  return { periodo: { from, to: today }, segnali, proposte, datiInsufficienti, aderenza: ad, principali: principali.length };
}
