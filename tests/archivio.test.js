// L'archivio del telefono può smettere di rispondere (iOS: «Connection to Indexed Database server lost»): la connessione si riapre,
// le scritture si ripetono senza doppioni e, se non si riesce, la seduta si mette da parte e torna al riavvio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { idbBackend, memoryBackend, connessioneMorta } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { creaEmergenza, recuperaEmergenza } from '../public/js/ui/emergenza.js';

const ATTESE = { apertura: 100, lettura: 100, scrittura: 100, tutto: 100 };
const errore = (name, message = name) => Object.assign(new Error(message), { name });

// Un IndexedDB finto, quanto basta per provare la riconnessione: connessioni che si chiudono, transazioni che falliscono o non rispondono.
function idbFinto() {
  const dati = new Map();
  const stato = { connessioni: [], abortisci: 0, muto: 0, nonApre: false, erroreScrittura: null };
  const connetti = () => {
    const c = {
      chiusa: false,
      objectStoreNames: { contains: (n) => dati.has(n) },
      createObjectStore: (n) => dati.set(n, new Map()),
      close() { this.chiusa = true; },
      transaction(nomi) {
        if (this.chiusa) throw errore('InvalidStateError', 'The database connection is closing.');
        const richieste = [];
        const tx = { error: null, abort() { this.annullata = true; } };
        const aggiungi = (fai) => { const r = {}; richieste.push({ r, fai }); return r; };
        tx.objectStore = (n) => {
          const m = dati.get(n);
          return {
            put: (o) => { if (stato.erroreScrittura) throw errore(stato.erroreScrittura); return aggiungi(() => { m.set(o.id, structuredClone(o)); return o.id; }); },
            get: (id) => aggiungi(() => structuredClone(m.get(id))),
            getAll: () => aggiungi(() => [...m.values()].map((v) => structuredClone(v))),
            delete: (id) => aggiungi(() => { m.delete(id); }),
            clear: () => aggiungi(() => { m.clear(); }),
          };
        };
        if (stato.muto > 0) { stato.muto--; return tx; } // non risponde mai
        setTimeout(() => {
          if (stato.abortisci > 0 || tx.annullata) {
            if (stato.abortisci > 0) stato.abortisci--;
            // la richiesta risponde «ok» ma la transazione non va a buon fine: la scrittura NON deve risultare riuscita
            for (const { r } of richieste) r.onsuccess?.();
            tx.error = errore('AbortError');
            tx.onabort?.();
            return;
          }
          for (const { r, fai } of richieste) { r.result = fai(); r.onsuccess?.(); }
          tx.oncomplete?.();
        }, 0);
        return tx;
      },
    };
    stato.connessioni.push(c);
    return c;
  };
  let creato = false;
  return {
    stato,
    dati,
    open() {
      const req = {};
      if (stato.nonApre) return req;
      setTimeout(() => {
        req.result = connetti();
        if (!creato) { creato = true; req.onupgradeneeded?.(); }
        req.onsuccess?.();
      }, 0);
      return req;
    },
  };
}

test('connessione morta: si riconosce, gli altri errori no', () => {
  for (const n of ['InvalidStateError', 'UnknownError', 'AbortError', 'TimeoutError']) assert.ok(connessioneMorta(errore(n)), n);
  assert.ok(connessioneMorta(errore('Error', 'Connection to Indexed Database server lost. Refresh the page to try again')));
  for (const n of ['QuotaExceededError', 'DataError', 'ConstraintError']) assert.equal(connessioneMorta(errore(n, 'no')), false, n);
});

test('connessione chiusa dal browser: la scrittura successiva riapre e salva', async () => {
  const f = idbFinto();
  const b = await idbBackend(f, ATTESE);
  await b.put('workouts', { id: 'w1', n: 1 });
  f.stato.connessioni[0].close();
  await b.put('workouts', { id: 'w1', n: 2 });
  assert.equal(f.stato.connessioni.length, 2);
  assert.equal((await b.get('workouts', 'w1')).n, 2);
  assert.equal((await b.getAll('workouts')).length, 1, 'riprovare non duplica');
});

test('richiesta senza risposta: scade, si riapre e riprova', async () => {
  const f = idbFinto();
  const b = await idbBackend(f, ATTESE);
  f.stato.muto = 1;
  await b.put('workouts', { id: 'w1' });
  assert.equal(f.stato.connessioni.length, 2);
  assert.ok(await b.get('workouts', 'w1'));
});

test('una scrittura è riuscita solo a transazione confermata', async () => {
  const f = idbFinto();
  const b = await idbBackend(f, ATTESE);
  f.stato.abortisci = 5; // anche riprovando
  await assert.rejects(b.put('workouts', { id: 'w1' }));
  f.stato.abortisci = 0;
  assert.equal(await b.get('workouts', 'w1'), null);
});

test('un errore del dato si restituisce subito, senza riaprire', async () => {
  const f = idbFinto();
  const b = await idbBackend(f, ATTESE);
  f.stato.erroreScrittura = 'DataError';
  await assert.rejects(b.put('workouts', { id: 'w1' }), { name: 'DataError' });
  assert.equal(f.stato.connessioni.length, 1);
});

test('se non si riesce più ad aprire, l\'errore arriva (non resta appeso)', async () => {
  const f = idbFinto();
  const b = await idbBackend(f, ATTESE);
  f.stato.connessioni[0].close();
  f.stato.nonApre = true;
  await assert.rejects(b.put('workouts', { id: 'w1' }), { name: 'TimeoutError' });
});

const memoriaLocale = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('copia di emergenza: torna nell\'archivio solo se è più recente, e una sola volta', async () => {
  let ora = '2026-01-10T10:00:00.000Z';
  const repo = createRepo(memoryBackend(), { now: () => ora });
  const salvata = await repo.saveWorkout({ id: 'w1', date: '2026-01-10', startedAt: ora, status: 'in_corso', entries: [] });
  const em = creaEmergenza(memoriaLocale());
  em.salva({ ...salvata, entries: [{ id: 'e1' }] }, '2026-01-10T10:05:00.000Z');
  ora = '2026-01-10T10:20:00.000Z';
  const rec = await recuperaEmergenza(repo, em);
  assert.equal(rec.entries.length, 1);
  assert.equal((await repo.listWorkouts()).length, 1);
  assert.equal(em.leggi(), null);
  assert.equal(await recuperaEmergenza(repo, em), null);
  // una copia superata non sovrascrive ciò che è stato salvato dopo
  em.salva({ ...salvata, entries: [] }, '2026-01-10T10:10:00.000Z');
  assert.equal(await recuperaEmergenza(repo, em), null);
  assert.equal((await repo.getWorkout('w1')).entries.length, 1);
  assert.equal(em.leggi(), null);
});

test('copia di emergenza: testo rovinato ignorato, archivio di sessione pieno non blocca', () => {
  const rotto = memoriaLocale();
  rotto.setItem('palestra-seduta-emergenza', '{non è json');
  assert.equal(creaEmergenza(rotto).leggi(), null);
  const pieno = { getItem: () => null, setItem: () => { throw errore('QuotaExceededError'); }, removeItem: () => {} };
  assert.equal(creaEmergenza(pieno).salva({ id: 'w1' }), false);
});
