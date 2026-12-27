// Memoria (0.66): che cosa è successo dopo una modifica, che cosa l'utente ha già rifiutato, quali esercizi con lui progrediscono.
//  - ESITI: qualche settimana dopo una modifica si confronta l'andamento dell'esercizio prima e dopo. È una descrizione: tra una
//    modifica e ciò che succede dopo può esserci solo una coincidenza, e i testi lo dicono sempre.
//  - PREFERENZE: lo stesso cambio rifiutato più volte in giorni diversi non si propone più. Si vede e si toglie nel Profilo. Gli avvisi
//    su un calo, un disagio, la stanchezza o una gara non si spengono così: per loro la chiave del cambio non esiste.
//  - RISPOSTA: un esercizio che è salito in più periodi distinti viene prima, a parità di scopo. Mai da un periodo solo.
// Nessun punteggio e nessuna causa. Dati puri.
import { addDays, daysBetween } from './dates.js';
import { p } from './parametri.js';
import { pendenza, andamentoEsercizio } from './andamento.js';
import { andamentoSignificativo } from './stimabile.js';
import { seduteEsercizio, storicoPerSeduta } from './progressione.js';
import { variazioneIndietro } from './stallo.js';

const giornoDi = (c) => String(c.at || '').slice(0, 10);

// ---------------------------------------------------------------- preferenze
// La chiave di un cambio: che cosa si propone di fare e a quale esercizio. `exId`: l'esercizio della prescrizione che cambierebbe.
export function chiaveCambio(v, exId = null) {
  if (!v) return null;
  if (v.tipo === 'aggiungi') return `nuovo:${v.aExerciseId}`;
  if (!exId) return null;
  if (v.tipo === 'serie') return `${v.delta > 0 ? 'serie-piu' : 'serie-meno'}:${exId}`;
  return { ripetizioni: `fascia:${exId}`, sostituisci: `cambia:${exId}`, togli: `togli:${exId}` }[v.tipo] || null;
}

// La chiave della proposta di una decisione (core/progressione.js); null se è un avviso che non si può spegnere: calo, disagio,
// stanchezza, o un consiglio senza modifica della scheda.
export function chiaveDecisione(d) {
  if (!d?.proposta || d.calo || d.causa === 'troppa-fatica') return null;
  return d.stallo || d.contatti ? chiaveCambio(d.proposta, d.exerciseId) : null;
}

const PREFERENZE = { nuovo: 'Non proporre', cambia: 'Non sostituire', 'serie-piu': 'Non aggiungere serie', 'serie-meno': 'Non togliere serie', fascia: 'Non cambiare le ripetizioni', togli: 'Non togliere' };
const parti = (k) => { const i = String(k).indexOf(':'); return [String(k).slice(0, i), String(k).slice(i + 1)]; };

export const preferenzeAttive = (settings) => new Set((settings?.preferenzeImparate || []).map((x) => x.k));
export const nonProporre = (settings) => (settings?.preferenzeImparate || []).map((x) => parti(x.k)).filter(([tipo]) => tipo === 'nuovo').map(([, id]) => id);

// Le righe del Profilo: {k, titolo, sotto}. Una chiave sconosciuta (di una versione futura) non si mostra ma resta nei dati.
export function elencoPreferenze(settings, exMap) {
  return (settings?.preferenzeImparate || []).map((x) => {
    const [tipo, id] = parti(x.k);
    if (!PREFERENZE[tipo]) return null;
    return { k: x.k, dal: x.dal, detto: x.da === 'detto', titolo: `${PREFERENZE[tipo]}: ${exMap.get(id)?.name || 'esercizio tolto'}`, sotto: x.da === 'detto' ? 'Hai detto che non ti piace' : `Rifiutato ${p('memoria.rifiuti')} volte` };
  }).filter(Boolean);
}

// Aggiunge i rifiuti di oggi (al massimo uno al giorno per lo stesso cambio) e, arrivati al numero stabilito, li trasforma in preferenza.
// Restituisce la modifica delle impostazioni e `nuove`: le preferenze nate adesso.
export function segnaRifiuti(settings, chiavi, oggi) {
  const attive = preferenzeAttive(settings);
  const dal = addDays(oggi, -p('memoria.giorniStorico'));
  let rifiuti = (settings?.rifiuti || []).filter((x) => x.data >= dal);
  const nuove = [];
  for (const k of new Set((chiavi || []).filter(Boolean))) {
    if (attive.has(k) || rifiuti.some((x) => x.k === k && x.data === oggi)) continue;
    rifiuti.push({ k, data: oggi });
    if (rifiuti.filter((x) => x.k === k).length >= p('memoria.rifiuti')) { nuove.push({ k, dal: oggi, da: 'rifiuti' }); rifiuti = rifiuti.filter((x) => x.k !== k); }
  }
  return { patch: { rifiuti, ...(nuove.length ? { preferenzeImparate: [...(settings?.preferenzeImparate || []), ...nuove] } : {}) }, nuove };
}

// «Non mi piace», detto con le parole dell'utente mentre cambia la scheda: vale subito, senza aspettare tre volte.
export function segnaDetto(settings, k, oggi) {
  if (!k || preferenzeAttive(settings).has(k)) return null;
  return { preferenzeImparate: [...(settings?.preferenzeImparate || []), { k, dal: oggi, da: 'detto' }], rifiuti: (settings?.rifiuti || []).filter((x) => x.k !== k) };
}

// Applicare un cambio cancella i rifiuti di quel cambio: vale l'ultima scelta. `exIdDi(peId)`: l'esercizio di una prescrizione.
export const chiaviAccettate = (variazioni, exIdDi) => variazioni.flatMap((v) => [chiaveCambio(v, exIdDi(v.peId)), v.aExerciseId ? `nuovo:${v.aExerciseId}` : null]).filter(Boolean);
export const AVVISO_PREFERENZA = `Rifiutato ${p('memoria.rifiuti')} volte: non lo propongo più. Lo trovi in Profilo, «Preferenze imparate».`;

// Tolta dal Profilo, o accettato quel cambio: si ricomincia da zero.
export function dimentica(settings, chiavi) {
  const via = new Set(chiavi);
  return { preferenzeImparate: (settings?.preferenzeImparate || []).filter((x) => !via.has(x.k)), rifiuti: (settings?.rifiuti || []).filter((x) => !via.has(x.k)) };
}

// ---------------------------------------------------------------- esiti delle modifiche
// Le parole delle schermate, uguali nella PWA e nell'app nativa.
export const ESITI = { sale: '↑ Salito', fermo: '= Uguale', cala: '↓ Sceso', incerto: '? Non si capisce', presto: '… Presto', dati: '… Pochi dati',
  spiega: ['L\'app confronta carico e ripetizioni dell\'esercizio prima e dopo ogni modifica, per 4–12 settimane.', 'Dice che cosa è successo, non perché: nello stesso periodo possono essere cambiati anche sonno, impegni o altri esercizi. Con poche sedute il risultato spesso «non si capisce»: è normale.'] };
const MISURABILI = ['serie', 'ripetizioni', 'recupero', 'sostituisci'];
const segnato = (n) => (n > 0 ? `+${n}%` : `−${Math.abs(n)}%`);
const PRIMA = { sale: 'saliva', fermo: 'era fermo', cala: 'calava' };

// Che cosa ha fatto l'esercizio dopo: finché non arriva un'altra modifica o una pausa, al massimo per `memoria.giorniDopo` giorni.
function leggiDopo(punti) {
  if (punti.length < p('memoria.sedute')) return null;
  const r = pendenza(punti);
  if (!r) return null;
  const kind = r.lo > 0 ? 'sale' : r.hi < 0 && r.pct <= -p('andamento.caloMinPct') ? 'cala' : r.hi < p('andamento.crescitaMinPct') && r.pct > -p('stallo.caloDubbioPct') ? 'fermo' : 'incerto';
  return { kind, pct: Math.round((r.a / r.da - 1) * 100) };
}
const finoAllaPausa = (sedute, dal) => {
  const out = [];
  for (const s of sedute) { if (daysBetween(out.length ? out[out.length - 1].date : dal, s.date) >= p('rientro.giorni')) break; out.push(s); }
  return out;
};

/**
 * Restituisce un esito per ogni modifica misurabile, dalla più recente: {id, c, data, kind, pct, settimane, prima, testo, indietro}.
 *   kind: 'presto' (si guarda dal giorno `riguarda`) | 'dati' | 'sale' | 'fermo' | 'cala' | 'incerto'
 *   `indietro`: la variazione che rimette tutto com'era, solo se è andata peggio e nel frattempo non è cambiato altro in quell'esercizio.
 * `interventi`: interventiDi(program). Solo lavori di forza: per salti, prevenzione, core e tenute restare uguali è normale.
 */
export function esitiModifiche({ interventi = [], version, programId, workouts = [], exMap, oggi }) {
  const utili = interventi.filter((c) => c.at && !c.stagione && MISURABILI.includes(c.tipo) && giornoDi(c) <= oggi && andamentoSignificativo(exMap.get(c.aId)));
  const storie = new Map();
  const sedute = (exId, sessionId) => {
    const k = `${exId}|${sessionId}`;
    if (!storie.has(k)) {
      const separa = !!version?.sessions.some((s) => s.id !== sessionId && s.exercises.some((x) => x.exerciseId === exId));
      storie.set(k, seduteEsercizio(storicoPerSeduta(workouts, { programId, sessionId, separa }), exId, {}).filter((s) => s.indice > 0 && s.date <= oggi));
    }
    return storie.get(k);
  };
  return utili.map((c) => {
    const data = giornoDi(c);
    const stesse = utili.filter((x) => x !== c && x.peId === c.peId).map(giornoDi);
    const precedente = stesse.filter((d) => d < data).sort().pop() || '';
    const seguente = stesse.filter((d) => d > data).sort()[0] || null;
    const fine = [addDays(data, p('memoria.giorniDopo')), seguente || oggi, oggi].sort()[0];
    const base = { id: c.id, c, data, prima: null, indietro: null };
    const insieme = finoAllaPausa(sedute(c.aId, c.sessionId).filter((s) => s.date > data && s.date <= fine), data);
    const ultima = insieme[insieme.length - 1]?.date;
    if (!ultima || daysBetween(data, ultima) < p('memoria.giorniEsito')) {
      const riguarda = addDays(data, p('memoria.giorniEsito'));
      if (!seguente && riguarda > oggi) return { ...base, kind: 'presto', riguarda, testo: 'È presto per dire com\'è andata.' };
      return { ...base, kind: 'dati', testo: 'Dopo la modifica ci sono poche sedute di fila: non si può dire com\'è andata.' };
    }
    const dopo = leggiDopo(insieme.map((s) => ({ date: s.date, v: s.indice })));
    if (!dopo) return { ...base, kind: 'dati', testo: 'Dopo la modifica ci sono poche sedute: non si può dire com\'è andata.' };
    const prima = andamentoEsercizio(sedute(c.daId, c.sessionId).filter((s) => s.date <= data && s.date > precedente)).kind;
    const settimane = Math.round(daysBetween(data, ultima) / 7);
    const altro = c.tipo === 'sostituisci';
    const testi = {
      sale: `Nelle ${settimane} settimane dopo è salito: circa ${segnato(dopo.pct)}.`, cala: `Nelle ${settimane} settimane dopo è sceso: circa ${segnato(dopo.pct)}.`,
      fermo: `Nelle ${settimane} settimane dopo è rimasto più o meno uguale.`,
      incerto: `Nelle ${settimane} settimane dopo ${dopo.pct ? `circa ${segnato(dopo.pct)}` : 'quasi nessun cambiamento'}, ma è poco per dirlo: può essere la differenza tra una giornata e l'altra.`,
    };
    const cambiatoAltro = interventi.some((x) => x !== c && x.peId !== c.peId && giornoDi(x) >= data && giornoDi(x) <= ultima);
    const testo = [testi[dopo.kind], PRIMA[prima] ? `Prima ${altro ? `${exMap.get(c.daId)?.name || 'l\'altro'} ` : ''}${PRIMA[prima]}.` : null,
      ['sale', 'cala'].includes(dopo.kind) ? `Non è detto che dipenda dalla modifica${cambiatoAltro ? ': nello stesso periodo hai cambiato anche altro' : ''}.` : null,
      altro && dopo.kind === 'sale' ? 'Con un esercizio nuovo i primi progressi sono anche abitudine al gesto.' : null].filter(Boolean).join(' ');
    const pe = !seguente && version?.sessions.flatMap((s) => s.exercises).find((x) => x.id === c.peId);
    return { ...base, kind: dopo.kind, pct: dopo.pct, settimane, prima: PRIMA[prima] ? prima : null, testo, indietro: dopo.kind === 'cala' && pe ? variazioneIndietro(c, pe, exMap) : null };
  }).reverse();
}

// Modifiche già provate su un esercizio senza risultati (fermo o in calo dopo): la prossima volta si parte dal passo successivo.
// Map esercizio → Set di 'serie' | 'ripetizioni'.
export function giaProvate(esiti, oggi) {
  const dal = addDays(oggi, -p('memoria.giorniStorico'));
  const out = new Map();
  for (const e of esiti) {
    if (e.data < dal || !['fermo', 'cala'].includes(e.kind)) continue;
    if (e.c.tipo !== 'ripetizioni' && !(e.c.tipo === 'serie' && Number(e.c.a) > Number(e.c.da))) continue;
    out.set(e.c.aId, (out.get(e.c.aId) || new Set()).add(e.c.tipo));
  }
  return out;
}

// ---------------------------------------------------------------- risposta agli esercizi
// L'ultimo anno di ogni esercizio, a periodi che non si toccano, dal più recente: ognuno è la finestra che l'andamento ha guardato (8–12
// settimane). `bene`: è salito in almeno
// `memoria.periodiMin` periodi e nella maggior parte di quelli leggibili; `poco`: altrettanti periodi letti, mai salito.
export function rispostaEsercizi({ workouts = [], exMap, oggi }) {
  const dal = addDays(oggi, -p('memoria.giorniStorico'));
  const nelPeriodo = workouts.filter((w) => w.date >= dal && w.date <= oggi);
  const ids = new Set(nelPeriodo.flatMap((w) => (w.entries || []).map((e) => e.exerciseId)));
  const out = new Map();
  for (const id of ids) {
    if (!andamentoSignificativo(exMap.get(id))) continue;
    const punti = seduteEsercizio(nelPeriodo, id, {}).filter((s) => s.indice > 0);
    let resto = punti; const letti = [];
    for (;;) {
      const { kind, dal: inizio } = andamentoEsercizio(resto);
      if (kind === 'dati') break;
      letti.push(kind);
      resto = resto.filter((s) => s.date < inizio);
    }
    const saliti = letti.filter((k) => k === 'sale').length;
    const chiari = letti.filter((k) => k !== 'incerto').length;
    if (saliti >= p('memoria.periodiMin') && saliti > letti.length - saliti) out.set(id, { esito: 'bene', saliti, periodi: letti.length });
    else if (chiari >= p('memoria.periodiMin') && !saliti) out.set(id, { esito: 'poco', saliti, periodi: letti.length });
  }
  return out;
}
// Le opzioni della creazione guidata che vengono dalla memoria (generaBozza): che cosa non proporre e chi, a parità di scopo, viene prima.
export function opzioniMemoria({ settings, workouts, exMap, oggi }) {
  const r = rispostaEsercizi({ workouts, exMap, oggi });
  return { nonProporre: nonProporre(settings), risposta: { bene: cheRispondono(r, 'bene'), poco: cheRispondono(r, 'poco') } };
}
export const cheRispondono = (risposta, esito) => [...risposta].filter(([, r]) => r.esito === esito).map(([id]) => id);
