// Copia dei dati presa prima di un ripristino da backup. Sta in un archivio a parte (il ripristino sostituisce quello
// principale), così si può tornare indietro per qualche giorno. È sullo stesso telefono: non sostituisce il backup.
import { daysBetween } from '../core/dates.js';

const DB = 'palestra-ultimate-copie';
const STORE = 'copie';
const CHIAVE = 'prima-del-ripristino';
export const GIORNI_COPIA = 7;

export function creaCopie(idb = globalThis.indexedDB) {
  if (!idb) {
    const memoria = new Map();
    return { salva: async (v) => { memoria.set(CHIAVE, v); }, leggi: async () => memoria.get(CHIAVE) || null, togli: async () => { memoria.delete(CHIAVE); } };
  }
  const apri = () => new Promise((res, rej) => {
    const r = idb.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('archivio bloccato'));
  });
  const operazione = async (modo, fn) => {
    const db = await apri();
    try {
      return await new Promise((res, rej) => {
        const t = db.transaction(STORE, modo);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => res(req?.result);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
      });
    } finally { db.close(); }
  };
  return {
    salva: (valore) => operazione('readwrite', (s) => s.put(valore, CHIAVE)),
    leggi: async () => (await operazione('readonly', (s) => s.get(CHIAVE))) || null,
    togli: () => operazione('readwrite', (s) => s.delete(CHIAVE)),
  };
}

export const copiaValida = (c, oggi) => !!(c?.backup && c.at) && daysBetween(c.at.slice(0, 10), oggi) <= GIORNI_COPIA;
