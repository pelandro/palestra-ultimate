// Genera public/precache.json (i file salvati per l'uso offline) e scrive in public/sw.js
// l'impronta del loro contenuto. Così ogni versione dell'app ha la sua cache, installata tutta
// insieme: niente file vecchi e nuovi mescolati. `npm test` verifica che entrambi siano aggiornati.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
// index.html non c'è: Cloudflare lo reindirizza a «/», e le risposte reindirizzate non valgono per le navigazioni.
const ESCLUDI = new Set(['precache.json', '_headers', 'sw.js', 'index.html']);

export function elencoFile() {
  const out = [];
  (function walk(dir) {
    for (const f of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, f);
      if (fs.statSync(full).isDirectory()) walk(full);
      else {
        const rel = path.relative(root, full).split(path.sep).join('/');
        if (!ESCLUDI.has(rel)) out.push(rel);
      }
    }
  })(root);
  return ['./', ...out];
}

// Impronta di tutti i file dell'app (compresa la pagina), indipendente dal sistema operativo.
export function impronta() {
  const h = crypto.createHash('sha256');
  for (const f of ['index.html', ...elencoFile().slice(1)]) {
    h.update(f);
    h.update(fs.readFileSync(path.join(root, f)));
  }
  return h.digest('hex').slice(0, 12);
}

// Primo avvio più rapido (0.50): senza queste righe il browser scopre i moduli un livello alla volta, ogni volta con un giro di rete.
// Con `modulepreload` li chiede tutti subito. L'elenco è quello degli import statici a partire da main.js.
export function moduliIniziali(ingresso = 'js/main.js') {
  const visti = new Set([ingresso]);
  const coda = [ingresso];
  while (coda.length) {
    const f = coda.shift();
    const testo = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of testo.matchAll(/^(?:import|export)\b[^'";]*?(?:from\s*)?'(\.{1,2}\/[^']+\.js)'/gm)) {
      const rel = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]));
      if (!visti.has(rel)) { visti.add(rel); coda.push(rel); }
    }
  }
  return [...visti].filter((f) => f !== ingresso).sort();
}

export const BLOCCO_PRECARICO = /<!-- precarico -->[\s\S]*?<!-- \/precarico -->/;
export const bloccoPrecarico = () => ['<!-- precarico -->', ...moduliIniziali().map((f) => `  <link rel="modulepreload" href="${f}">`), '  <!-- /precarico -->'].join('\n');

export const RIGA_VERSIONE = /^const VERSIONE = '[0-9a-f]*';$/m;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // prima la pagina (entra nell'impronta)
  const pagina = path.join(root, 'index.html');
  fs.writeFileSync(pagina, fs.readFileSync(pagina, 'utf8').replace(BLOCCO_PRECARICO, bloccoPrecarico()));
  fs.writeFileSync(path.join(root, 'precache.json'), JSON.stringify(elencoFile(), null, 2) + '\n');
  const sw = path.join(root, 'sw.js');
  const src = fs.readFileSync(sw, 'utf8');
  if (!RIGA_VERSIONE.test(src)) throw new Error('sw.js: manca la riga «const VERSIONE = \'…\';»');
  fs.writeFileSync(sw, src.replace(RIGA_VERSIONE, `const VERSIONE = '${impronta()}';`));
  console.log('precache.json e impronta di sw.js aggiornati');
}
