// Due implementazioni dello stesso archivio: IndexedDB (nel browser) e memoria (test e ripiego).
import { STORES } from '../core/backup.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

export function memoryBackend() {
  const stores = Object.fromEntries(STORES.map((s) => [s, new Map()]));
  return {
    kind: 'memoria',
    async getAll(store) { return [...stores[store].values()].map(clone); },
    async get(store, id) { const v = stores[store].get(id); return v ? clone(v) : null; },
    async put(store, obj) { stores[store].set(obj.id, clone(obj)); return obj; },
    async putMany(store, objs) { for (const o of objs) stores[store].set(o.id, clone(o)); },
    async delete(store, id) { stores[store].delete(id); },
    // Scritture su più archivi insieme: o si applicano tutte o nessuna (come una transazione di IndexedDB).
    // ops: [{store, put: oggetto} | {store, delete: id}]
    async batch(ops) {
      for (const op of ops) if (!stores[op.store] || (op.put === undefined && op.delete === undefined) || (op.put !== undefined && !op.put?.id)) throw new Error(`Scrittura non valida (${op.store})`);
      const staged = new Map();
      for (const op of ops) if (!staged.has(op.store)) staged.set(op.store, new Map(stores[op.store]));
      for (const op of ops) {
        const m = staged.get(op.store);
        if (op.put !== undefined) m.set(op.put.id, clone(op.put)); else m.delete(op.delete);
      }
      for (const [name, m] of staged) stores[name] = m;
    },
    async dump() { const out = {}; for (const s of STORES) out[s] = await this.getAll(s); return out; },
    async replaceAll(data) {
      for (const s of STORES) {
        stores[s].clear();
        for (const o of data[s] || []) stores[s].set(o.id, clone(o));
      }
    },
  };
}

const DB_NAME = 'palestra-ultimate';
// Versione 2: «events» e «tests». Versione 3: «proposals». Versione 4: «recovery». La creazione è generica (onupgradeneeded).
const DB_VERSION = 4;
// Attese massime (millisecondi). iOS a volte lascia una richiesta senza mai rispondere: senza un limite la coda dei salvataggi si fermerebbe.
export const ATTESE_DB = { apertura: 5000, lettura: 12000, scrittura: 7000, tutto: 90000 };

// Errore con un nome, senza dipendere da DOMException (che in Node non c'è sempre).
class DOMExceptionLike extends Error {
  constructor(name, message) { super(message); this.name = name; }
}

function reqP(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
function txP(tx) {
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new DOMExceptionLike('AbortError', 'Transazione annullata')); });
}

function conScadenza(promessa, ms) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new DOMExceptionLike('TimeoutError', 'L\'archivio non risponde')), ms);
    promessa.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
}

// La connessione è morta (chiusa dal browser, «Connection to Indexed Database server lost» di iOS, richiesta rimasta senza risposta):
// vale la pena riaprirla e riprovare una volta. Gli altri errori (spazio finito, dato non valido) si restituiscono subito.
export function connessioneMorta(e) {
  if (!e) return false;
  if (['InvalidStateError', 'UnknownError', 'AbortError', 'TransactionInactiveError', 'TimeoutError'].includes(e.name)) return true;
  return /connection|closing|server lost/i.test(String(e.message || ''));
}

function openDb(idb, version) {
  return new Promise((res, rej) => {
    const open = version ? idb.open(DB_NAME, version) : idb.open(DB_NAME);
    open.onupgradeneeded = () => {
      for (const s of STORES) if (!open.result.objectStoreNames.contains(s)) open.result.createObjectStore(s, { keyPath: 'id' });
    };
    open.onsuccess = () => res(open.result);
    open.onerror = () => rej(open.error);
    open.onblocked = () => rej(new Error('Archivio bloccato da un\'altra scheda dell\'app'));
  });
}

export async function idbBackend(idb = globalThis.indexedDB, attese = ATTESE_DB) {
  const apri = async () => {
    try {
      return await openDb(idb, DB_VERSION);
    } catch (e) {
      // Archivio già aggiornato da una versione più recente dell'app (per esempio una copia in cache
      // non ancora aggiornata): lo si apre così com'è invece di ripiegare sulla memoria e «perdere» i dati.
      if (e?.name !== 'VersionError') throw e;
      return openDb(idb, null);
    }
  };
  let db = null;
  let apertura = null; // una sola riapertura alla volta, anche con più operazioni insieme
  const connessione = () => {
    if (db) return Promise.resolve(db);
    if (!apertura) {
      apertura = conScadenza(apri(), attese.apertura).then((nuova) => {
        db = nuova;
        // Se un'altra scheda aggiorna o cancella l'archivio, si richiude e si ricarica per non lavorare su una connessione morta.
        nuova.onversionchange = () => { nuova.close(); globalThis.location?.reload?.(); };
        // Chiusura decisa dal browser (memoria, processo di archiviazione riavviato): alla prossima operazione si riapre.
        nuova.onclose = () => { if (db === nuova) db = null; };
        return nuova;
      }).finally(() => { apertura = null; });
    }
    return apertura;
  };
  const scarta = (morta) => {
    if (db && db === morta) db = null;
    try { morta?.close(); } catch { /* era già chiusa */ }
  };
  // Esegue l'operazione; se la connessione risulta morta la riapre e riprova UNA volta. Tutte le operazioni si possono ripetere senza
  // duplicati (si scrive per ID), quindi riprovare è sicuro.
  async function esegui(fn, ms) {
    const prima = await connessione();
    try {
      return await conScadenza(Promise.resolve().then(() => fn(prima)), ms);
    } catch (e) {
      if (!connessioneMorta(e)) throw e;
      scarta(prima);
      const dopo = await connessione();
      return conScadenza(Promise.resolve().then(() => fn(dopo)), ms);
    }
  }
  await connessione();
  const leggi = (s, fn) => esegui((d) => reqP(fn(d.transaction(s, 'readonly').objectStore(s))), attese.lettura);
  // Una scrittura è riuscita solo quando la transazione è confermata (`complete`), non quando risponde la singola richiesta.
  const scrivi = (stores, fn, ms = attese.scrittura) => esegui(async (d) => {
    const tx = d.transaction(stores, 'readwrite');
    const fatta = txP(tx);
    try {
      fn(tx);
    } catch (e) {
      try { tx.abort(); } catch { /* già conclusa */ }
      await fatta.catch(() => {});
      throw e;
    }
    await fatta;
  }, ms);
  return {
    kind: 'indexeddb',
    getAll: (s) => leggi(s, (os) => os.getAll()),
    get: async (s, id) => (await leggi(s, (os) => os.get(id))) || null,
    put: async (s, o) => { await scrivi(s, (tx) => tx.objectStore(s).put(o)); return o; },
    putMany: (s, objs) => scrivi(s, (tx) => { for (const o of objs) tx.objectStore(s).put(o); }),
    delete: (s, id) => scrivi(s, (tx) => tx.objectStore(s).delete(id)),
    // Una sola transazione su tutti gli archivi toccati: se qualcosa va storto non resta nulla a metà.
    async batch(ops) {
      const names = [...new Set(ops.map((o) => o.store))];
      if (!names.length) return;
      await scrivi(names, (tx) => {
        for (const op of ops) {
          const os = tx.objectStore(op.store);
          if (op.put !== undefined) os.put(op.put); else os.delete(op.delete);
        }
      });
    },
    async dump() {
      const out = {};
      for (const s of STORES) out[s] = await leggi(s, (os) => os.getAll());
      return out;
    },
    // Una sola transazione: o si importa tutto o non cambia nulla.
    replaceAll: (data) => scrivi(STORES, (tx) => {
      for (const s of STORES) {
        const os = tx.objectStore(s);
        os.clear();
        for (const o of data[s] || []) os.put(o);
      }
    }, attese.tutto),
  };
}

// In caso di archivio non disponibile (ad esempio navigazione privata) si usa la memoria:
// l'app funziona ma i dati non restano. Il chiamante deve avvisare l'utente.
export async function openBackend() {
  try {
    if (!globalThis.indexedDB) throw new Error('IndexedDB assente');
    return await idbBackend();
  } catch (e) {
    const b = memoryBackend();
    b.fallbackReason = String(e.message || e);
    return b;
  }
}
