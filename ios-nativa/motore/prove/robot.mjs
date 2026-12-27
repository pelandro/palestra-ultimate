// Il robot apre ogni schermata e tocca ogni comando, anche dentro i pannelli e le scelte, su una copia nuova dei dati ogni volta.
// Cerca: errori, schermate rotte, testi sbagliati («undefined», «NaN»), indirizzi che non esistono, comandi che non fanno niente.
import { ospite } from './ospite.mjs';

const CIFRE = /\d+([.,:]\d+)?/g;
const uno = (t) =>
  String(t ?? '')
    .replace(CIFRE, '#')
    .slice(0, 40);
export const BRUTTI = /undefined|\bNaN\b|\[object|\bnull\b|function\s*\(/;
const PAROLE = ['icona', 'icona2', 'tinta', 'tintaEtichetta', 'tono', 'stile', 'genere', 'forma', 'stato', 'verso', 'quadro', 'categoria', 'muscolo', 'esito']; // da qui i nomi che l'app deve saper disegnare
const uguale = (p) => JSON.stringify(p).replace(/"\d+\.\d+"/g, '"f"'); // una pagina, a parte i numeri dei comandi
const OGGI = new Date().toISOString().slice(0, 10);

// ogni funzione della pagina con il percorso, il nome e un valore plausibile da mandare
export function comandi(p) {
  const out = [];
  const visita = (x, via, padre, nonno) => {
    if (Array.isArray(x)) {
      const v = x.length > 6 && via.endsWith('righe') ? [...x.slice(0, 2), ...x.slice(-1)] : x.length > 6 && via.endsWith('giorni') ? x.slice(0, 2) : x;
      v.forEach((y) => visita(y, `${via}*`, y, padre));
      return;
    }
    if (x && typeof x === 'object') {
      for (const [k, y] of Object.entries(x)) {
        if (typeof y === 'string' && /^\d+\.\d+$/.test(y) && !['valore', 'testo', 'titolo', 'sotto', 'versione', 'etichetta', 'nome'].includes(k))
          out.push({
            f: y,
            via: `${via}.${k}`,
            nome: uno(x.nome || x.etichetta || x.titolo || padre?.titolo || ''),
            gia: x.spunta === true || x.attiva === true,
            valori: valori(x, k),
          });
        else visita(y, `${via}.${k}`, x, padre);
      }
    }
  };
  visita(p, '', p, null);
  return out;
}
function valori(x, k) {
  const c = x.controllo;
  const n = (o) => o.numero ?? o.min ?? 0;
  if (k === 'sposta') return x.righe ? [{ da: 0, a: x.righe.length - 1 }] : [15];
  if (k === 'scriviNota') return ['Nota di prova'];
  if (k === 'rispondi') return [2];
  if (c) {
    if (c.tipo === 'interruttore') return [!c.acceso];
    if (c.tipo === 'numero') return [Math.min(c.max, n(c) + c.passo), null];
    if (c.tipo === 'data') return [OGGI, ...(c.facoltativa ? [''] : [])];
    if (c.tipo === 'ora') return ['18:30'];
    if (c.tipo === 'scelta') return c.opzioni.map((_, i) => i).slice(-2);
    return c.genere === 'intero' ? ['12', 'abc'] : c.genere === 'decimale' ? ['12,5', '-1'] : ['Prova', ''];
  }
  if (k !== 'azione') return [undefined];
  if (x.opzioni) return typeof x.opzioni[0] === 'object' ? [...new Set([0, x.opzioni.length - 1])] : [x.opzioni[0]];
  if (x.tipo === 'sforzo') return [7];
  if (x.tipo === 'scala') return [4];
  if (x.tipo === 'nota' || x.tipo === 'cerca') return ['prova'];
  if (x.tipo === 'apribile') return [!x.aperto];
  if (x.chiave) return [n(x) + x.passo, null];
  return [undefined];
}

export async function robot(dati, vie, { profondita = 3, nativo = {}, ogni = () => {} } = {}) {
  const visti = new Set();
  const problemi = [];
  let tocchi = 0;
  const inventario = new Map();
  const parole = new Map();
  const nota = (dove, che) => problemi.push(`${dove}: ${che}`);
  const guarda = (o, dove, da) => {
    for (const m of o.messaggi.slice(da)) {
      const t = JSON.stringify(m.tipo === 'nativo' ? { nome: m.nome } : m);
      const b = t.match(BRUTTI);
      if (b) nota(dove, `testo «${t.slice(Math.max(0, b.index - 60), b.index + 40)}»`);
      if (m.tipo === 'pagina') {
        if (m.pagina.errore) nota(dove, `schermata rotta: ${m.pagina.errore}`);
        inventaria(m.pagina, 'pagina');
        for (const x of t.matchAll(/"href":"([^"]+)"/g)) if (!o.P.esiste(x[1])) nota(dove, `indirizzo che non esiste ${x[1]}`);
      }
      if (m.tipo === 'vai' && !o.P.esiste(m.href)) nota(dove, `va a ${m.href}, che non esiste`);
      if (m.tipo === 'nativo') ogni(m);
    }
    for (const e of o.errori.splice(0)) nota(dove, e.split('\n').slice(0, 3).join(' '));
  };
  const inventaria = (x, tipo) => {
    if (Array.isArray(x)) return x.forEach((y) => inventaria(y, tipo));
    if (!x || typeof x !== 'object') return;
    const t = x.tipo ? `${tipo.split('/')[0]}/${x.tipo}` : tipo;
    const k = inventario.get(t) || new Map();
    inventario.set(t, k);
    for (const [c, v] of Object.entries(x)) {
      const s = k.get(c) || new Set();
      k.set(c, s);
      s.add(Array.isArray(v) ? `[${typeof v[0]}]` : typeof v);
      if (typeof v === 'string' && PAROLE.includes(c)) {
        const w = parole.get(c) || new Set();
        parole.set(c, w);
        w.add(v);
      }
      inventaria(v, c);
    }
  };

  // passi: [{ pagina: 'radice'|'foglio', via, nome, valore } | { risposta }]
  async function ripeti(via, passi) {
    const o = await ospite(dati, { nativo });
    const base = await o.apri(`#/${via}`);
    let cima = base;
    let da = 0;
    let prima = new Map();
    for (const s of passi) {
      da = o.messaggi.length;
      prima = new Map([...o.pagine].map(([k, p]) => [k, uguale(p)]));
      if ('risposta' in s) {
        if (!o.domande.length) return null;
        await o.rispondi(s.risposta);
      } else {
        cima = o.fogli[o.fogli.length - 1] || base;
        const c = comandi(o.pagine.get(cima) || {}).find((x) => x.via === s.via && x.nome === s.nome);
        if (!c) return null;
        await o.tocca(cima, c.f, s.valore);
      }
    }
    return { o, base, da, prima };
  }
  async function esplora(modello, via, passi) {
    const r = await ripeti(via, passi);
    if (!r) return;
    const { o, base, da, prima } = r;
    const dove = `${modello}${passi.map((s) => ('risposta' in s ? ` ⇒ risposta ${s.risposta}` : ` → ${s.nome || s.via}${s.valore === undefined ? '' : ` = ${JSON.stringify(s.valore)}`}`)).join('')}`;
    tocchi++;
    guarda(o, dove, da);
    const visto = o.messaggi.slice(da).filter((m) => m.tipo !== 'pagina' || uguale(m.pagina) !== prima.get(m.istanza));
    if (
      passi.length &&
      !visto.length &&
      !passi[passi.length - 1].gia &&
      !('risposta' in passi[passi.length - 1]) &&
      passi[passi.length - 1].valore === undefined &&
      !o.domande.length
    )
      nota(dove, `il comando non fa nulla (${passi[passi.length - 1].via})`);
    if (passi.length >= profondita) return;
    if (o.domande.length) {
      const d = o.domande[0];
      const ch = `${modello}|${uno(d.titolo)}`;
      const v = d.tipo === 'domanda' ? [true, false] : [...d.voci.map((_, i) => i), null];
      for (const x of v) {
        const k = `${ch}|${d.tipo === 'scelta' && x !== null ? uno(d.voci[x].etichetta) : x}`;
        if (visti.has(k)) continue;
        visti.add(k);
        await esplora(modello, via, [...passi, { risposta: x }]);
      }
      return;
    }
    const cima = o.fogli[o.fogli.length - 1] || base;
    const p = o.pagine.get(cima);
    if (!p) return;
    const testa = cima === base ? modello : uno(p.titolo);
    for (const c of comandi(p))
      for (const [i, valore] of c.valori.entries()) {
        const k = `${testa}|${c.via}|${c.nome}|${i}`;
        if (visti.has(k)) continue;
        visti.add(k);
        await esplora(modello, via, [...passi, { via: c.via, nome: c.nome, valore, gia: c.gia }]);
      }
  }
  for (const [modello, via] of vie) await esplora(modello, via, []);
  return { problemi: [...new Set(problemi)], tocchi, inventario, parole };
}
