// Il cuore tra regole e schermate native. Una «pagina» è una funzione che descrive che cosa c'è sullo schermo (blocchi, righe, comandi):
// SwiftUI la disegna con componenti di sistema. I comandi sono funzioni qui dentro: all'app ne arriva solo il numero.
export function creaNucleo({ repo, manda, rotte, versione }) {
  const istanze = new Map();
  const domande = new Map();
  const ascoltatori = new Set();
  let n = 0;
  const nuovo = (p) => `${p}${++n}`;
  const attesa = (msg) =>
    new Promise((resolve) => {
      const id = nuovo('d');
      domande.set(id, resolve);
      manda({ ...msg, id });
    });

  // Le funzioni dentro la descrizione diventano numeri («disegno.posto»). Quelle degli ultimi disegni restano valide: scrivendo in fretta
  // arrivano più tocchi di quante pagine lo schermo abbia già ricevuto, e nessuno deve perdersi (una lettera, una cifra del carico).
  const DISEGNI = 30;
  function registra(ist, x) {
    if (typeof x === 'function') {
      const id = `${ist.giro}.${ist.funzioni.size}`;
      ist.funzioni.set(id, x);
      return id;
    }
    if (Array.isArray(x))
      return x
        .flat(Infinity)
        .filter((v) => v != null && v !== false)
        .map((v) => registra(ist, v));
    if (x && typeof x === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(x)) if (v != null) out[k] = registra(ist, v);
      return out;
    }
    return x;
  }

  // Un disegno già in attesa vale per tutti i cambiamenti arrivati prima che cominci.
  function disegna(ist) {
    if (ist.attesa) return ist.attesa;
    ist.attesa = ist.coda = ist.coda.then(async () => {
      ist.attesa = null;
      if (ist.chiusa) return;
      let p;
      try {
        p = await ist.fn(ist.ctx, ist.params);
      } catch (e) {
        console.error(e?.stack || e);
        p = {
          titolo: 'Qualcosa non va',
          blocchi: [
            { tipo: 'vuoto', icona: 'attenzione', titolo: 'Non riesco ad aprire questa schermata', testo: 'I tuoi dati sono al sicuro sul telefono.' },
            { tipo: 'bottone', etichetta: 'Riprova', stile: 'principale', azione: () => disegna(ist) },
          ],
          errore: String(e?.message || e),
        };
      }
      if (ist.chiusa) return;
      ist.giro += 1;
      ist.funzioni = new Map();
      ist.disegni.set(ist.giro, ist.funzioni);
      ist.disegni.delete(ist.giro - DISEGNI);
      ist.versione = versione();
      manda({ tipo: 'pagina', istanza: ist.id, pagina: registra(ist, p) });
    });
    return ist.coda;
  }

  const comune = (ist) => ({
    repo,
    stato: ist?.stato ?? {},
    render: () => (ist ? disegna(ist) : null),
    vai: (href, { sostituisci = false } = {}) => manda({ tipo: 'vai', istanza: ist?.id, href, sostituisci }),
    indietro: () => manda({ tipo: 'indietro', istanza: ist?.id }),
    avviso: (testo, { etichetta = 'Annulla', fn = null } = {}) => manda({ tipo: 'avviso', testo, ...(fn ? { etichetta, azione: globale(fn) } : {}) }),
    chiedi: (d) => attesa({ tipo: 'domanda', ...d }).then((v) => v === true),
    scegli: (titolo, voci, testo = null) => {
      const v = voci.filter(Boolean);
      return attesa({
        tipo: 'scelta',
        titolo,
        testo,
        voci: v.map((x, i) => ({ etichetta: x.etichetta, icona: x.icona, pericolo: x.pericolo, valore: i })),
      }).then((i) => (Number.isInteger(i) ? (v[i].fn ? v[i].fn() : v[i].valore) : null));
    },
    nativo: (nome, dati = {}) => attesa({ tipo: 'nativo', nome, dati }),
    segnala: (nome, dati = {}) => manda({ tipo: 'nativo', nome, dati }),
    // un foglio è una pagina come le altre: la promessa si chiude con ciò che la pagina passa a ctx.chiudi
    foglio: (fn, params = {}, { misura = null } = {}) =>
      new Promise((resolve) => {
        const f = crea(fn, params, resolve);
        manda({ tipo: 'foglio', istanza: f.id, misura });
        disegna(f);
      }),
    chiudi: (valore = null) => {
      if (ist) {
        manda({ tipo: 'chiudi', istanza: ist.id });
        togli(ist.id, valore);
      }
    },
    spiega: (titolo, ...testi) => manda({ tipo: 'spiega', titolo, testi: testi.flat().filter(Boolean) }),
    ascolta: (fn) => {
      ist.uscite.push(fn);
    },
  });

  const globali = new Map();
  function globale(fn) {
    const id = nuovo('g');
    globali.set(id, fn);
    if (globali.size > 40) globali.delete(globali.keys().next().value);
    return id;
  }

  function crea(fn, params, esito = null, id = nuovo('p')) {
    const ist = {
      id,
      fn,
      params,
      stato: {},
      funzioni: new Map(),
      disegni: new Map(),
      giro: 0,
      coda: Promise.resolve(),
      attesa: null,
      esito,
      uscite: [],
      versione: -1,
    };
    ist.ctx = comune(ist);
    istanze.set(ist.id, ist);
    return ist;
  }
  function togli(id, valore = null) {
    const ist = istanze.get(id);
    if (!ist) return;
    ist.chiusa = true;
    istanze.delete(id);
    for (const f of ist.uscite) f();
    ist.esito?.(valore);
  }
  function trova(href) {
    const [path, q = ''] = String(href).replace(/^#/, '').split('?');
    const pezzi = path.split('/').filter(Boolean);
    for (const [modello, fn] of rotte) {
      const m = modello.split('/').filter(Boolean);
      if (m.length !== pezzi.length || !m.every((x, i) => x.startsWith(':') || x === pezzi[i])) continue;
      const params = {
        q: Object.fromEntries(
          q
            .split('&')
            .filter(Boolean)
            .map((c) => {
              const [k, ...v] = c.split('=');
              return [k, decodeURIComponent(v.join('='))];
            }),
        ),
      };
      m.forEach((x, i) => {
        if (x.startsWith(':')) params[x.slice(1)] = decodeURIComponent(pezzi[i]);
      });
      return { fn, params };
    }
    return { fn: () => ({ titolo: 'Non trovato', blocchi: [{ tipo: 'vuoto', icona: 'info', titolo: 'Schermata non trovata' }] }), params: {} };
  }

  const errore = (e) => {
    if (!e?.errors) console.error(e?.stack || e); // un campo da correggere non è un guasto
    manda({ tipo: 'avviso', testo: e?.message || 'Qualcosa non è andato: riprova' });
  };
  return {
    comune,
    crea,
    istanze,
    esiste: (href) => {
      const h = String(href).replace(/^#/, '').split('?')[0].split('/').filter(Boolean);
      return rotte.some(([m]) => {
        const a = m.split('/').filter(Boolean);
        return a.length === h.length && a.every((x, i) => x.startsWith(':') || x === h[i]);
      });
    },
    apri(href, id) {
      const { fn, params } = trova(href);
      disegna(crea(fn, params, null, id));
    },
    // `valore`: ciò che l'utente ha scritto o scelto; le pagine aperte si ridisegnano se i dati sono cambiati
    async tocca(id, f, valore) {
      const ist = istanze.get(id);
      const fn = f.startsWith('g') ? globali.get(f) : ist?.disegni.get(Number.parseInt(f, 10))?.get(f);
      if (!fn) {
        if (ist) disegna(ist);
        return;
      } // mai in silenzio: la schermata torna com'è davvero
      const prima = versione();
      const coda = ist?.coda;
      try {
        await fn(valore);
      } catch (e) {
        errore(e);
      }
      // un comando cambia sempre qualcosa di visibile (una scelta, un interruttore): se la pagina non l'ha chiesto, si ridisegna qui
      if (ist && !ist.chiusa && ist.coda === coda && !f.startsWith('g')) disegna(ist);
      if (versione() !== prima) {
        manda({ tipo: 'cambiati' });
        for (const a of ascoltatori) a();
      }
    },
    risposta(id, valore) {
      const r = domande.get(id);
      domande.delete(id);
      r?.(valore);
    },
    // al ritorno su una pagina: si ridisegna solo se i dati sono cambiati (o se lo si chiede)
    aggiorna(id, sempre = false) {
      const ist = istanze.get(id);
      if (ist && (sempre || ist.versione !== versione())) return disegna(ist);
      return null;
    },
    chiudi(id) {
      togli(id);
    },
    quandoCambia: (fn) => {
      ascoltatori.add(fn);
    },
  };
}
