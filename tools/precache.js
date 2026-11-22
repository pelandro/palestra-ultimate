// Genera public/precache.json: l'elenco dei file che il service worker salva per l'uso offline.
// Si lancia con `node tools/precache.js`; `npm run check` verifica che sia aggiornato.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
// index.html non c'è: Cloudflare Pages lo reindirizza a «/», e le risposte reindirizzate non valgono per le navigazioni.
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(path.join(root, 'precache.json'), JSON.stringify(elencoFile(), null, 2) + '\n');
  console.log('precache.json aggiornato');
}
