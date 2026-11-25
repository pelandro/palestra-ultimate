// Collegamento con Garmin (Personal API, tramite il Worker «garmin-worker»): logica pura, SENZA rete.
// La chiamata la fa ui/garmin.js. Qui: controllo dell'indirizzo e del token, intervallo di date, e lettura della risposta.
//
// Regole del progetto (CLAUDE.md): niente campi inventati — della risposta si descrive solo ciò che c'è davvero (percorsi, tipi,
// quante volte compare un valore); i dati mancanti restano mancanti; nessun dato di Garmin viene salvato in questa versione.
import { addDays } from './dates.js';

export const CATEGORIE = {
  hrv: 'HRV',
  sleep: 'Sonno',
  stress: 'Stress',
  bodyBattery: 'Body Battery',
  heartRate: 'Frequenza cardiaca',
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
