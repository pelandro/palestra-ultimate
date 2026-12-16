// Collegamento con Garmin (Personal API, tramite il Worker «garmin-worker»): logica pura, SENZA rete.
// La chiamata la fa ui/garmin.js. Qui: controllo dell'indirizzo e del token, intervallo di date, e lettura della risposta.
//
// Regole del progetto (CLAUDE.md): niente campi inventati — della risposta si descrive solo ciò che c'è davvero (percorsi, tipi,
// quante volte compare un valore); i dati mancanti restano mancanti; si salvano solo numeri misurati, mai punteggi di Garmin.
import { addDays } from './dates.js';
import { p } from './parametri.js';

export const CATEGORIE = {
  hrv: 'HRV',
  sleep: 'Sonno',
  stress: 'Stress',
  bodyBattery: 'Body Battery',
  heartRate: 'Frequenza cardiaca',
  activities: 'Attività',
};
export const GIORNI_PROVA = 7; // la prova scarica solo gli ultimi giorni
export const MAX_GIORNI = 31; // limite del Worker
export const MIN_TOKEN = 20; // caratteri: il token è una password lunga scelta dall'utente
export const MAX_CAMPI = 300; // elenco dei campi mostrato: non si riempie lo schermo

// Indirizzo del Worker: solo https, solo l'origine (niente percorso, parametri o credenziali). Restituisce { ok, url } o { ok:false, errore }.
export function normalizzaIndirizzo(testo) {
  const t = String(testo || '').trim();
  if (!t) return { ok: false, errore: 'Scrivi l\'indirizzo del Worker (finisce in .workers.dev).' };
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(t) ? t : `https://${t}`); } catch { return { ok: false, errore: 'L\'indirizzo non è valido.' }; }
  if (u.protocol !== 'https:') return { ok: false, errore: 'Serve un indirizzo https.' };
  if (u.username || u.password) return { ok: false, errore: 'L\'indirizzo non deve contenere nome utente o password.' };
  if (!u.hostname.includes('.')) return { ok: false, errore: 'L\'indirizzo non è completo.' };
  return { ok: true, url: u.origin };
}

export function validaToken(testo) {
  const t = String(testo || '').trim();
  if (t.length < MIN_TOKEN) return { ok: false, errore: `Il token è troppo corto (almeno ${MIN_TOKEN} caratteri).` };
  if (/\s/.test(t)) return { ok: false, errore: 'Il token non deve contenere spazi.' };
  return { ok: true, token: t };
}

// Intervallo della prova: gli ultimi N giorni fino a oggi (estremi inclusi).
export function intervalloProva(oggi, giorni = GIORNI_PROVA) {
  const n = Math.min(Math.max(1, Math.floor(giorni)), MAX_GIORNI);
  return { from: addDays(oggi, -(n - 1)), to: oggi };
}

// Messaggio chiaro per ogni risposta del Worker (nessun dettaglio tecnico che non serve).
export function messaggioErrore(stato) {
  switch (stato) {
    case 400: return 'Il Worker ha rifiutato le date della richiesta.';
    case 401: return 'Token non valido: deve essere lo stesso impostato come GARMIN_APP_TOKEN nel Worker.';
    case 403: return 'Il Worker non accetta questa origine: APP_ORIGIN nel Worker deve essere l\'indirizzo esatto della PWA.';
    case 404: return 'Indirizzo non trovato: controlla che sia quello del Worker.';
    case 502: return 'Il Worker non è riuscito a parlare con Garmin: controlla la chiave Garmin salvata nel Worker.';
    case 503: return 'Il Worker non è configurato: mancano la chiave Garmin, il token o APP_ORIGIN.';
    default: return `Risposta inattesa dal Worker (codice ${stato}).`;
  }
}

const tipoDi = (v) => (v === null ? 'vuoto' : Array.isArray(v) ? 'lista' : typeof v === 'number' ? 'numero' : typeof v === 'string' ? 'testo' : typeof v === 'boolean' ? 'sì/no' : typeof v);

// Elenca i campi di un valore JSON, senza supporre nulla: percorso (le liste contano come `[]`), tipo, quante volte compare con un
// valore e un esempio (l'ultimo valore trovato). `esempio` serve SOLO a chi guarda lo schermo: non finisce mai nella copia da condividere.
export function campi(valore, { massimo = MAX_CAMPI } = {}) {
  const acc = new Map();
  const visita = (v, percorso) => {
    if (acc.size >= massimo && !acc.has(percorso)) return;
    if (Array.isArray(v)) {
      if (!v.length) { segna(percorso, 'lista vuota', null); return; }
      for (const el of v) visita(el, `${percorso}[]`);
    } else if (v && typeof v === 'object') {
      const chiavi = Object.keys(v);
      if (!chiavi.length) { segna(percorso, 'oggetto vuoto', null); return; }
      for (const k of chiavi) visita(v[k], percorso ? `${percorso}.${k}` : k);
    } else segna(percorso || '(valore)', tipoDi(v), v);
  };
  const segna = (percorso, tipo, v) => {
    const cur = acc.get(percorso) || { percorso, tipi: new Set(), n: 0, conValore: 0, esempio: null };
    cur.tipi.add(tipo); cur.n += 1;
    if (v !== null && v !== undefined) { cur.conValore += 1; cur.esempio = typeof v === 'string' ? v.slice(0, 40) : v; }
    acc.set(percorso, cur);
  };
  visita(valore, '');
  return [...acc.values()].map((c) => ({ percorso: c.percorso, tipo: [...c.tipi].join(' / '), n: c.n, conValore: c.conValore, esempio: c.esempio }));
}

// Struttura della risposta senza alcun valore: ogni numero, testo o sì/no diventa il nome del suo tipo e le liste si accorciano a due
// elementi. È ciò che si può copiare e incollare senza condividere dati personali.
export function strutturaSenzaValori(valore, profondita = 0) {
  if (profondita > 12) return '…';
  if (Array.isArray(valore)) return valore.slice(0, 2).map((v) => strutturaSenzaValori(v, profondita + 1)).concat(valore.length > 2 ? [`… (${valore.length} elementi)`] : []);
  if (valore && typeof valore === 'object') return Object.fromEntries(Object.entries(valore).map(([k, v]) => [k, strutturaSenzaValori(v, profondita + 1)]));
  return tipoDi(valore);
}

// Controlla la forma della risposta del Worker. { source, from, to, retrievedAt, data, errors }.
export function leggiRisposta(res) {
  if (!res || typeof res !== 'object' || typeof res.data !== 'object' || res.data === null) return { ok: false, errore: 'La risposta del Worker non ha la forma attesa.' };
  const errori = res.errors && typeof res.errors === 'object' ? res.errors : {};
  const categorie = Object.keys(CATEGORIE).map((id) => {
    const errore = typeof errori[id] === 'string' ? errori[id] : null;
    const presente = Object.prototype.hasOwnProperty.call(res.data, id);
    const valore = presente ? res.data[id] : undefined;
    let stato = 'assente';
    if (errore) stato = 'errore';
    else if (presente && (valore === null || (Array.isArray(valore) && !valore.length))) stato = 'senza-dati';
    else if (presente) stato = 'ricevuto';
    // frequenza cardiaca: una voce per giorno, alcune possono avere un errore proprio
    const giorniConErrore = id === 'heartRate' && Array.isArray(valore) ? valore.filter((x) => x && x.error).length : 0;
    return { id, nome: CATEGORIE[id], stato, errore, giorniConErrore, campi: stato === 'ricevuto' ? campi(valore) : [], valore };
  });
  return { ok: true, da: res.from || null, a: res.to || null, scaricatoIl: res.retrievedAt || null, categorie };
}

// ---------------------------------------------------------------- dati per giorno
// Dalla risposta del Worker si ricava, per ogni giorno, solo ciò che Garmin ha MISURATO: numeri positivi e finiti. Un dato che manca
// resta `null` (mai stimato). I punteggi e i testi di interpretazione di Garmin non si prendono.
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const numero = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const CAMPI_GIORNO = ['restingHr', 'hrvNotte', 'hrvSettimana', 'sonnoSec', 'profondoSec', 'leggeroSec', 'remSec', 'svegliSec', 'stress', 'bbCarica', 'bbScarica'];

// Attività registrate con l'orologio (Personal API: /activitylist-service/activities/search/activities, campi ridotti dal Worker).
// Si tengono solo i dati misurati che servono: giorno e ora di inizio (ora locale), tipo di attività di Garmin, durata, distanza,
// frequenza cardiaca media e massima. Niente nome, posizione, «training effect», carico o altri punteggi di Garmin.
const ORA_RE = /^\d{4}-\d{2}-\d{2}[ T](\d{2}:\d{2})/;
export function attivitaDaElemento(x) {
  const id = x?.activityId;
  const inizio = typeof x?.startTimeLocal === 'string' ? x.startTimeLocal : '';
  const data = inizio.slice(0, 10);
  const durata = numero(x?.duration);
  if ((typeof id !== 'number' && typeof id !== 'string') || !String(id).trim() || !DATA_RE.test(data) || !durata) return null;
  const tipo = typeof x.activityType?.typeKey === 'string' && x.activityType.typeKey.trim() ? x.activityType.typeKey.trim() : 'sconosciuto';
  return { id: String(id), date: data, ora: inizio.match(ORA_RE)?.[1] || '', tipo, durataMin: Math.round(durata / 60), distanzaM: numero(x.distance), fcMedia: numero(x.averageHR), fcMax: numero(x.maxHR) };
}

export const giornoGarminValido = (g) => !!g && typeof g.id === 'string' && g.id === `garmin-${g.date}` && DATA_RE.test(g.date || '') && g.tipo === 'garmin-giorno';

export function giorniDaRisposta(res, adesso = new Date().toISOString()) {
  const giorni = new Map();
  const dato = (data) => {
    if (typeof data !== 'string' || !DATA_RE.test(data)) return null;
    if (!giorni.has(data)) giorni.set(data, { id: `garmin-${data}`, tipo: 'garmin-giorno', date: data, ...Object.fromEntries(CAMPI_GIORNO.map((k) => [k, null])), attivita: [], aggiornatoAl: adesso });
    return giorni.get(data);
  };
  const lista = (x) => (Array.isArray(x) ? x : []);
  const d = res?.data || {};
  for (const x of lista(d.hrv?.hrvSummaries)) { const g = dato(x?.calendarDate); if (g) { g.hrvNotte = numero(x.lastNightAvg); g.hrvSettimana = numero(x.weeklyAvg); } }
  for (const x of lista(d.sleep)) {
    const g = dato(x?.calendarDate); if (!g) continue;
    g.sonnoSec = numero(x.sleepTimeSeconds); g.profondoSec = numero(x.deepSleepSeconds); g.leggeroSec = numero(x.lightSleepSeconds); g.remSec = numero(x.remSleepSeconds); g.svegliSec = numero(x.awakeSleepSeconds);
  }
  for (const x of lista(d.stress)) { const g = dato(x?.calendarDate); if (g) g.stress = numero(x.values?.overallStressLevel); } // -1 e 0 = non misurato
  for (const x of lista(d.bodyBattery)) { const g = dato(x?.date); if (g) { g.bbCarica = numero(x.charged); g.bbScarica = numero(x.drained); } }
  for (const x of lista(d.heartRate)) { if (x?.error) continue; const g = dato(x?.date); if (g) g.restingHr = numero(x.data?.restingHeartRate); }
  for (const x of lista(d.activities)) { const a = attivitaDaElemento(x); if (a) { const g = dato(a.date); if (!g.attivita.some((y) => y.id === a.id)) g.attivita.push(a); } }
  // un giorno senza nessun numero né attività non si salva
  return [...giorni.values()].filter((g) => CAMPI_GIORNO.some((k) => g[k] !== null) || g.attivita.length).sort((a, b) => a.date.localeCompare(b.date));
}

// Riscaricare un giorno lo aggiorna: un valore nuovo sostituisce il vecchio, un valore mancante NON cancella quello già salvato.
export function unisciGiorno(vecchio, nuovo) {
  if (!vecchio) return { ...nuovo };
  const out = { ...vecchio, ...nuovo };
  for (const k of CAMPI_GIORNO) out[k] = nuovo[k] ?? vecchio[k] ?? null;
  // attività: unite per id (quella riscaricata aggiorna la vecchia; una che non arriva più resta)
  const att = new Map([...(Array.isArray(vecchio.attivita) ? vecchio.attivita : []), ...(Array.isArray(nuovo.attivita) ? nuovo.attivita : [])].map((a) => [a.id, a]));
  out.attivita = [...att.values()].sort((a, b) => (a.ora || '').localeCompare(b.ora || ''));
  return out;
}

// ---------------------------------------------------------------- attività che contano come Ultimate
// I tipi di attività (chiavi di Garmin, per esempio «ultimate_disc» o «soccer») trovati nei giorni salvati, con quante volte compaiono.
export function tipiAttivita(giorni) {
  const n = new Map();
  for (const g of giorni || []) for (const a of g.attivita || []) n.set(a.tipo, (n.get(a.tipo) || 0) + 1);
  return [...n.entries()].map(([tipo, volte]) => ({ tipo, volte })).sort((a, b) => b.volte - a.volte || a.tipo.localeCompare(b.tipo));
}
// Nome leggibile di un tipo di Garmin: «ultimate_disc» → «ultimate disc». Non si traduce: è la chiave di Garmin.
export const nomeTipo = (tipo) => String(tipo || '').replace(/_/g, ' ');
// Che cosa è ogni tipo di attività dell'orologio: «ultimate», «corsa» oppure nulla (non si registra).
// Vince la scelta dell'utente (impostazione `garminCategorie`, { tipoGarmin: 'ultimate' | 'corsa' | 'ignora' }); con l'impostazione delle
// versioni prima della 0.35.0 (`garminTipiUltimate`, elenco dei tipi di Ultimate) i tipi elencati sono Ultimate e quelli con «ultimate» nel
// nome che l'utente aveva spento restano spenti. Senza una scelta l'app SUPPONE dal nome della chiave di Garmin (`supposta: true`, da
// confermare nella schermata Garmin): «ultimate» → Ultimate; «running», «trail_running», «treadmill_running», «virtual_run»… → corsa.
export const CATEGORIE_OROLOGIO = { ultimate: 'Ultimate', corsa: 'Corsa', ignora: 'Non registrare' };
const CORSA_RE = /(^|_)run(ning)?($|_)/i;
export function categoriaTipo(tipo, { garminCategorie = null, garminTipiUltimate = null } = {}) {
  const scelta = garminCategorie && typeof garminCategorie === 'object' && Object.prototype.hasOwnProperty.call(garminCategorie, tipo) ? garminCategorie[tipo] : undefined;
  if (CATEGORIE_OROLOGIO[scelta]) return { categoria: scelta === 'ignora' ? null : scelta, supposta: false };
  if (Array.isArray(garminTipiUltimate)) {
    if (garminTipiUltimate.includes(tipo)) return { categoria: 'ultimate', supposta: false };
    if (/ultimate/i.test(tipo)) return { categoria: null, supposta: false }; // spento dall'utente nelle versioni precedenti
  }
  if (/ultimate/i.test(tipo)) return { categoria: 'ultimate', supposta: true };
  if (CORSA_RE.test(tipo)) return { categoria: 'corsa', supposta: true };
  return { categoria: null, supposta: true };
}

// Quali tipi contano come allenamento di Ultimate. `scelti` è l'impostazione delle versioni precedenti (`garminTipiUltimate`) oppure
// l'intero oggetto delle impostazioni (con `garminCategorie`); `tipi` sono i tipi trovati nei giorni salvati.
export function tipiUltimate(scelti, tipi = []) {
  const imp = scelti && !Array.isArray(scelti) && typeof scelti === 'object' ? scelti : { garminTipiUltimate: scelti };
  return new Set(tipi.map((t) => (typeof t === 'string' ? t : t.tipo)).concat(Array.isArray(imp.garminTipiUltimate) ? imp.garminTipiUltimate : [])
    .filter((t) => categoriaTipo(t, imp).categoria === 'ultimate'));
}

// ---------------------------------------------------------------- misure di una o più attività
// Somme e medie di ciò che l'orologio ha misurato. Distanza e battito ci sono solo se li hanno TUTTE le attività (una somma parziale
// sembrerebbe un dato completo); il battito medio è pesato sui minuti di ogni attività, il massimo è il più alto.
export function misureOrologio(attivita = []) {
  const att = attivita.filter((a) => a && a.durataMin > 0);
  if (!att.length) return null;
  const tutte = (k) => att.every((a) => typeof a[k] === 'number' && a[k] > 0);
  const durataMin = att.reduce((s, a) => s + a.durataMin, 0);
  return {
    durataMin,
    distanzaM: tutte('distanzaM') ? Math.round(att.reduce((s, a) => s + a.distanzaM, 0)) : null,
    fcMedia: tutte('fcMedia') ? Math.round(att.reduce((s, a) => s + a.fcMedia * a.durataMin, 0) / durataMin) : null,
    fcMax: tutte('fcMax') ? Math.max(...att.map((a) => a.fcMax)) : null,
    n: att.length,
  };
}
// Passo medio in secondi al chilometro: calcolato da durata e distanza misurate (non è un dato di Garmin). Null senza distanza.
export const passoSecKm = (distanzaM, durataMin) => (distanzaM > 0 && durataMin > 0 ? Math.round((durataMin * 60) / (distanzaM / 1000)) : null);
export const passoTesto = (sec) => (sec > 0 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} /km` : '');
export const kmTesto = (m) => (m > 0 ? `${String(Math.round(m / 10) / 100).replace('.', ',')} km` : '');

// ---------------------------------------------------------------- registrazione automatica delle attività riconosciute
// Che cosa fare con le attività dell'orologio degli ultimi giorni (garmin.giorniRegistrazione), senza scrivere nulla: un elenco di
// { azione: 'crea', evento } oppure { azione: 'collega', id, campi }. Regole:
// - un'attività già legata a un'attività dell'app (`garminIds`, anche se eliminata: eliminarla vuol dire «non la voglio») non si riprende;
// - le attività di Ultimate dello stesso giorno sono UN allenamento (due partite registrate a parte si sommano); ogni corsa è a sé;
// - se nel calendario c'è già l'attività di quel giorno (Ultimate o partita, oppure la corsa senza orologio) le misure si collegano a
//   quella: una prevista diventa svolta con i minuti misurati; ciò che ha scritto l'utente non si sovrascrive mai;
// - un torneo o una partita di più giorni prende solo il collegamento (le giornate le registra l'utente); una «saltata» non si tocca;
// - la fatica (RPE) non si deduce mai: resta vuota e la scrive l'utente (finché manca, il carico manca e non si stima).
export function pianoRegistrazione({ giorni = [], events = [], impostazioni = {}, today }) {
  const da = addDays(today, -(p('garmin.giorniRegistrazione') - 1));
  const usati = new Set(events.flatMap((e) => (Array.isArray(e.garminIds) ? e.garminIds : [])));
  const vivi = events.filter((e) => !e.deletedAt && e.status !== 'annullato');
  const copre = (e, d) => e.date <= d && (e.endDate || e.date) >= d;
  const unGiorno = (e) => !e.endDate || e.endDate === e.date;
  const out = [];
  for (const g of giorni) {
    if (!g?.date || g.date < da || g.date > today) continue;
    const tutte = Array.isArray(g.attivita) ? g.attivita : [];
    const nuove = { ultimate: [], corsa: [] };
    for (const a of tutte) {
      if (usati.has(a.id)) continue;
      const c = categoriaTipo(a.tipo, impostazioni).categoria;
      if (c) nuove[c].push(a);
    }
    if (nuove.ultimate.length) {
      const idGiorno = new Set(tutte.map((a) => a.id));
      const gia = vivi.find((e) => ['ultimate', 'partita', 'torneo'].includes(e.type) && copre(e, g.date) && (e.garminIds || []).some((id) => idGiorno.has(id)));
      const esistente = gia || vivi.find((e) => ['ultimate', 'partita'].includes(e.type) && unGiorno(e) && copre(e, g.date)) || vivi.find((e) => e.type === 'torneo' && copre(e, g.date));
      out.push(azione(esistente, 'ultimate', g.date, nuove.ultimate, tutte));
    }
    for (const a of nuove.corsa) {
      const esistente = vivi.find((e) => e.type === 'corsa' && e.date === g.date && !(e.garminIds || []).length && !out.some((x) => x.id === e.id));
      out.push(azione(esistente, 'corsa', g.date, [a], tutte));
    }
  }
  return out.filter(Boolean);

  function azione(e, tipo, data, att, delGiorno) {
    const ids = att.map((a) => a.id);
    const ora = att.map((a) => a.ora).filter(Boolean).sort()[0] || '';
    if (!e) {
      const m = misureOrologio(att);
      if (!m) return null;
      return { azione: 'crea', evento: { type: tipo, date: data, time: ora, status: 'svolto', origine: 'orologio', garminIds: ids, orologio: m, actual: { durationMin: m.durataMin, rpe: null, games: null, note: '' } } };
    }
    if (e.status === 'saltato') return null; // l'utente ha detto che non l'ha fatta: non si contraddice da soli
    const garminIds = [...(e.garminIds || []), ...ids];
    if (!unGiorno(e)) return { azione: 'collega', id: e.id, campi: { garminIds } };
    const m = misureOrologio(delGiorno.filter((a) => garminIds.includes(a.id)));
    if (!m) return null;
    const campi = { garminIds, orologio: m };
    if (!e.time && ora) campi.time = ora;
    if (e.status === 'programmato') campi.status = 'svolto';
    const prima = e.actual || null;
    // i minuti si scrivono solo se mancano o se erano quelli dell'orologio (una seconda attività dello stesso allenamento li aggiorna)
    if (e.status === 'programmato' || prima?.durationMin == null || prima.durationMin === e.orologio?.durataMin) {
      campi.actual = { durationMin: m.durataMin, rpe: prima?.rpe ?? null, games: prima?.games ?? (e.type === 'partita' ? 1 : null), note: prima?.note || '' };
    }
    return { azione: 'collega', id: e.id, campi };
  }
}

// Per ogni giorno tra `from` e `to`, le attività di Ultimate dell'orologio riunite: minuti misurati in tutto, ora della prima,
// id delle attività. Un giorno con due attività (per esempio due partite registrate a parte) le somma.
export function ultimateDaOrologio(giorni, tipi, from, to) {
  const out = [];
  for (const g of giorni || []) {
    if (g.date < from || g.date > to) continue;
    const att = (g.attivita || []).filter((a) => tipi.has(a.tipo));
    if (!att.length) continue;
    out.push({ date: g.date, ids: att.map((a) => a.id), minuti: att.reduce((s, a) => s + a.durataMin, 0), ora: att.map((a) => a.ora).filter(Boolean).sort()[0] || '', n: att.length });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------- confronto con la propria media
export const METRICHE = [
  { id: 'riposo', nome: 'Frequenza a riposo', unita: 'bpm', dec: 0, leggi: (g) => g.restingHr },
  { id: 'hrv', nome: 'HRV notturna', unita: 'ms', dec: 0, leggi: (g) => g.hrvNotte },
  { id: 'sonno', nome: 'Sonno', unita: 'h', dec: 1, leggi: (g) => (g.sonnoSec ? g.sonnoSec / 3600 : null) },
  { id: 'stress', nome: 'Stress medio', unita: '', dec: 0, leggi: (g) => g.stress },
  { id: 'bb', nome: 'Ricarica Body Battery', unita: '', dec: 0, leggi: (g) => g.bbCarica },
];

const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const deviazione = (v) => (v.length < 2 ? 0 : Math.sqrt(v.reduce((a, b) => a + (b - media(v)) ** 2, 0) / (v.length - 1)));

// Per ogni dato: la media degli ultimi giorni e, se ci sono abbastanza giorni precedenti, il confronto con la propria media.
// Stati: 'pochi-dati' (meno giorni recenti del minimo), 'senza-confronto' (recenti ok, ma pochi giorni precedenti), 'confronto'.
// Esito del confronto: 'in-linea' | 'piu-alta' | 'piu-bassa' — descrizione, mai un giudizio.
export function confrontoRecupero(giorni, oggi) {
  const nRecenti = p('garmin.giorniRecenti');
  const daR = addDays(oggi, -(nRecenti - 1));
  const daB = addDays(daR, -p('garmin.giorniBase'));
  return METRICHE.map((m) => {
    const valori = (da, a) => giorni.filter((g) => g.date >= da && g.date <= a).map((g) => ({ date: g.date, v: m.leggi(g) })).filter((x) => x.v !== null && x.v !== undefined);
    const recenti = valori(daR, oggi); const base = valori(daB, addDays(daR, -1));
    const out = { ...m, recenti: recenti.length, base: base.length, serie: valori(daB, oggi).map((x) => x.v) };
    if (recenti.length < p('garmin.minimoRecenti')) return { ...out, stato: 'pochi-dati' };
    const mr = media(recenti.map((x) => x.v));
    if (base.length < p('garmin.minimoBase')) return { ...out, stato: 'senza-confronto', mediaRecente: mr };
    const bv = base.map((x) => x.v); const mb = media(bv); const sd = deviazione(bv);
    const diff = mr - mb;
    const esito = Math.abs(diff) <= sd * p('garmin.sogliaDeviazioni') ? 'in-linea' : diff > 0 ? 'piu-alta' : 'piu-bassa';
    return { ...out, stato: 'confronto', mediaRecente: mr, mediaBase: mb, deviazione: sd, esito };
  });
}

// Ultimo aggiornamento dei dati salvati (il più recente tra i giorni).
export const ultimoAggiornamento = (giorni) => giorni.reduce((a, g) => (g.aggiornatoAl && g.aggiornatoAl > a ? g.aggiornatoAl : a), '') || null;

// ---------------------------------------------------------------- per i grafici e per il diario
const fmtV = (v, dec) => String(Math.round(v * 10 ** dec) / 10 ** dec).replace('.', ',');

// I valori di un giorno in una riga di testo (solo quelli che ci sono): «Riposo 49 bpm · HRV 58 ms · Sonno 7,5 h · …».
export function testoGiorno(g) {
  if (!g) return '';
  const parti = METRICHE.map((m) => { const v = m.leggi(g); return v === null || v === undefined ? null : `${m.nome.replace('Frequenza a riposo', 'Riposo').replace('Ricarica Body Battery', 'Body Battery').replace('HRV notturna', 'HRV').replace('Stress medio', 'Stress')} ${fmtV(v, m.dec)}${m.unita ? ` ${m.unita}` : ''}`; });
  return parti.filter(Boolean).join(' · ');
}

// Punti per un grafico di una metrica: solo i giorni con il dato, in ordine di data. y è in unità della metrica (il sonno in ore).
export function serieMetrica(giorni, metricaId, from, to) {
  const m = METRICHE.find((x) => x.id === metricaId);
  if (!m) return [];
  return giorni.filter((g) => g.date >= from && g.date <= to).map((g) => ({ date: g.date, y: m.leggi(g) })).filter((x) => x.y !== null && x.y !== undefined).sort((a, b) => a.date.localeCompare(b.date));
}

// La «propria media» disegnata nel grafico: media e deviazione standard dei giorni di riferimento (quelli che precedono gli ultimi giorni
// recenti, come nel confronto). Null se i giorni sono pochi.
export function riferimentoPersonale(giorni, metricaId, oggi) {
  const m = METRICHE.find((x) => x.id === metricaId);
  if (!m) return null;
  const daR = addDays(oggi, -(p('garmin.giorniRecenti') - 1));
  const base = serieMetrica(giorni, metricaId, addDays(daR, -p('garmin.giorniBase')), addDays(daR, -1)).map((x) => x.y);
  if (base.length < p('garmin.minimoBase')) return null;
  const mb = media(base); const sd = deviazione(base);
  return { media: mb, sd, giorni: base.length, da: mb - sd * p('garmin.sogliaDeviazioni'), a: mb + sd * p('garmin.sogliaDeviazioni') };
}

// Confronto di due gruppi di valori (per esempio il periodo di una scheda e i giorni prima): stesse regole del confronto recente/propria media.
// Stati: 'pochi-dati' | 'senza-confronto' | 'confronto' con esito 'in-linea' | 'piu-alta' | 'piu-bassa' (descrizione, mai un giudizio).
export function confrontaValori(recenti, base) {
  if (recenti.length < p('garmin.minimoRecenti')) return { stato: 'pochi-dati', recenti: recenti.length, base: base.length };
  const mr = media(recenti);
  if (base.length < p('garmin.minimoBase')) return { stato: 'senza-confronto', recenti: recenti.length, base: base.length, mediaRecente: mr };
  const mb = media(base); const sd = deviazione(base); const diff = mr - mb;
  return { stato: 'confronto', recenti: recenti.length, base: base.length, mediaRecente: mr, mediaBase: mb, deviazione: sd, esito: Math.abs(diff) <= sd * p('garmin.sogliaDeviazioni') ? 'in-linea' : diff > 0 ? 'piu-alta' : 'piu-bassa' };
}
