// Un finto iPhone per le prove: il motore gira in un contesto vuoto (niente URL, niente timer, niente fetch), come in JavaScriptCore.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { randomFillSync } from 'node:crypto';
const script = new vm.Script(readFileSync(new URL('../../App/Risorse/motore.js', import.meta.url), 'utf8'), { filename: 'motore.js' });

export async function ospite(dati = {}, { nativo = {}, guasto = null } = {}) {
  const o = { messaggi: [], errori: [], pagine: new Map(), fogli: [], domande: [], disco: structuredClone(dati), daParte: '', scritture: 0, guasto };
  const risposte = {
    dispositivo: { versione: '1.0', build: '1', ios: '26' },
    'garmin-stato': {},
    'condividi-file': true,
    'copia-salva': true,
    'copia-leggi': null,
    'salute-autorizza': { disponibile: true },
    'salute-scrivi': { ok: true },
    incolla: '',
    'scegli-file': null,
    ...nativo,
  };
  const c = vm.createContext({
    __manda(t) {
      const m = JSON.parse(t);
      o.messaggi.push(m);
      if (m.tipo === 'pagina') o.pagine.set(m.istanza, m.pagina);
      if (m.tipo === 'foglio') o.fogli.push(m.istanza);
      if (m.tipo === 'chiudi') o.fogli = o.fogli.filter((x) => x !== m.istanza);
      if (['domanda', 'scelta'].includes(m.tipo)) o.domande.push(m);
      if (m.tipo === 'nativo' && m.id)
        queueMicrotask(() => {
          const r = risposte[m.nome];
          c.Palestra.risposta(m.id, JSON.stringify((typeof r === 'function' ? r(m.dati) : r) ?? null));
        });
      if (m.tipo === 'cambiati')
        queueMicrotask(() => {
          for (const i of [...o.pagine.keys()]) c.Palestra.aggiorna(i, false);
        });
    },
    __scrivi(t) {
      if (o.guasto?.()) throw new Error('disco pieno');
      o.scritture++;
      for (const op of JSON.parse(t)) {
        const s = (o.disco[op.store] ||= []);
        const i = s.findIndex((x) => x.id === op.id);
        if (op.json) {
          const put = JSON.parse(op.json);
          if (i < 0) s.push(put);
          else s[i] = put;
        } else if (i >= 0) s.splice(i, 1);
      }
    },
    __sostituisci(t) {
      o.disco = {};
      for (const op of JSON.parse(t)) (o.disco[op.store] ||= []).push(JSON.parse(op.json));
    },
    __casuali: (n) => Array.from(randomFillSync(new Uint8Array(n))),
    __daParte: () => o.daParte,
    __mettiDaParte: (t) => {
      o.daParte = t;
      return true;
    },
  });
  c.console = { log() {}, warn() {}, error: (t) => o.errori.push(String(t)) };
  script.runInContext(c);
  o.P = c.Palestra;
  let n = 0;
  o.fermo = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
  };
  await o.P.avvia(JSON.stringify(dati));
  await o.fermo();
  o.apri = async (href) => {
    const id = `s${++n}`;
    o.P.apri(href, id);
    await o.fermo();
    return id;
  };
  o.tocca = async (id, f, v) => {
    o.P.tocca(id, f, v === undefined ? undefined : JSON.stringify(v));
    await o.fermo();
  };
  o.rispondi = async (v) => {
    const d = o.domande.shift();
    o.P.risposta(d.id, JSON.stringify(v));
    await o.fermo();
    return d;
  };
  return o;
}
