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

function reqP(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
function txP(tx) {
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Transazione annullata')); });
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

export async function idbBackend(idb = globalThis.indexedDB) {
  let db;
  try {
    db = await openDb(idb, DB_VERSION);
  } catch (e) {
    // Archivio già aggiornato da una versione più recente dell'app (per esempio una copia in cache
    // non ancora aggiornata): lo si apre così com'è invece di ripiegare sulla memoria e «perdere» i dati.
    if (e?.name !== 'VersionError') throw e;
    db = await openDb(idb, null);
  }
  // Se un'altra scheda aggiorna o cancella l'archivio, si richiude e si ricarica per non lavorare su una connessione morta.
  db.onversionchange = () => { db.close(); globalThis.location?.reload?.(); };
  const store = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);
  return {
    kind: 'indexeddb',
    getAll: (s) => reqP(store(s).getAll()),
    get: async (s, id) => (await reqP(store(s).get(id))) || null,
    put: async (s, o) => { await reqP(store(s, 'readwrite').put(o)); return o; },
    async putMany(s, objs) {
      const tx = db.transaction(s, 'readwrite');
      for (const o of objs) tx.objectStore(s).put(o);
      await txP(tx);
    },
    delete: (s, id) => reqP(store(s, 'readwrite').delete(id)),
    // Una sola transazione su tutti gli archivi toccati: se qualcosa va storto non resta nulla a metà.
    async batch(ops) {
      const names = [...new Set(ops.map((o) => o.store))];
      if (!names.length) return;
      const tx = db.transaction(names, 'readwrite');
      const finished = txP(tx);
      try {
        for (const op of ops) {
          const os = tx.objectStore(op.store);
          if (op.put !== undefined) os.put(op.put); else os.delete(op.delete);
        }
      } catch (e) {
        try { tx.abort(); } catch { /* già conclusa */ }
        await finished.catch(() => {});
        throw e;
      }
      await finished;
    },
    async dump() {
      const out = {};
      for (const s of STORES) out[s] = await reqP(store(s).getAll());
      return out;
    },
    // Una sola transazione: o si importa tutto o non cambia nulla.
    async replaceAll(data) {
      const tx = db.transaction(STORES, 'readwrite');
      for (const s of STORES) {
        const os = tx.objectStore(s);
        os.clear();
        for (const o of data[s] || []) os.put(o);
      }
      await txP(tx);
    },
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
