// L'archivio visto dalle regole: una copia in memoria per leggere in fretta e, per ogni scrittura, l'app che scrive su SQLite in una
// sola transazione. Se la scrittura su disco fallisce, la copia in memoria NON cambia e l'errore arriva a chi ha chiesto.
// Ogni record viaggia già come testo JSON: l'app lo conserva così com'è, senza riscriverne i numeri.
import { STORES } from '../../public/js/core/backup.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

export function archivioNativo(iniziale, disco) {
  let versione = 0;
  let archivi = Object.fromEntries(STORES.map((s) => [s, new Map((iniziale[s] || []).map((o) => [o.id, o]))]));
  const verifica = (op) => {
    if (!archivi[op.store] || (op.put === undefined && op.delete === undefined) || (op.put !== undefined && !op.put?.id)) throw new Error(`Scrittura non valida (${op.store})`);
  };
  const applica = (ops) => {
    if (!ops.length) return;
    ops.forEach(verifica);
    const copie = ops.map((op) => (op.put !== undefined ? { store: op.store, id: op.put.id, put: clone(op.put) } : { store: op.store, id: op.delete }));
    disco.scrivi(JSON.stringify(copie.map((op) => (op.put !== undefined ? { store: op.store, id: op.id, json: JSON.stringify(op.put) } : op)))); // lancia un errore se la transazione non è andata a buon fine
    for (const op of copie) if (op.put !== undefined) archivi[op.store].set(op.id, op.put); else archivi[op.store].delete(op.id);
    versione += 1;
  };
  return {
    kind: 'nativo',
    versione: () => versione,
    async getAll(store) { return [...archivi[store].values()].map(clone); },
    async get(store, id) { const v = archivi[store].get(id); return v ? clone(v) : null; },
    async put(store, obj) { applica([{ store, put: obj }]); return obj; },
    async putMany(store, objs) { applica(objs.map((put) => ({ store, put }))); },
    async delete(store, id) { applica([{ store, delete: id }]); },
    async batch(ops) { applica(ops); },
    async dump() { return Object.fromEntries(STORES.map((s) => [s, [...archivi[s].values()].map(clone)])); },
    async replaceAll(data) {
      const puliti = Object.fromEntries(STORES.map((s) => [s, clone(data[s] || [])]));
      disco.sostituisci(JSON.stringify(STORES.flatMap((s) => puliti[s].map((o) => ({ store: s, id: o.id, json: JSON.stringify(o) })))));
      archivi = Object.fromEntries(STORES.map((s) => [s, new Map(puliti[s].map((o) => [o.id, o]))]));
      versione += 1;
    },
  };
}
