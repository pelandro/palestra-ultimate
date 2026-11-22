// Piccolo server statico per provare l'app in locale: node tools/serve.js [porta]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };

// Legge public/_headers (stesso formato di Cloudflare Pages) per provare in locale anche la CSP.
function leggiHeaders(root) {
  const out = [];
  let cur = null;
  const f = path.join(root, '_headers');
  if (!fs.existsSync(f)) return out;
  for (const riga of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!riga.trim() || riga.trim().startsWith('#')) continue;
    if (!/^\s/.test(riga)) { cur = { path: riga.trim(), h: {} }; out.push(cur); continue; }
    const i = riga.indexOf(':');
    if (cur && i > 0) cur.h[riga.slice(0, i).trim()] = riga.slice(i + 1).trim();
  }
  return out;
}

// `root`: cartella da servire (per le prove di aggiornamento si può servire una versione precedente).
export function creaServer(root = PUBLIC) {
  const regole = leggiHeaders(root);
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    // Cloudflare Pages reindirizza /index.html a /: lo si riproduce per provare l'avvio offline com'è davvero.
    if (url.pathname === '/index.html') { res.writeHead(308, { Location: '/' + url.search }).end(); return; }
    const extra = {};
    for (const r of regole) if (r.path === '/*' || r.path === url.pathname) Object.assign(extra, r.h);
    let file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404).end('Non trovato'); return; }
    res.writeHead(200, { 'Content-Type': TIPI[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...extra });
    fs.createReadStream(file).pipe(res);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const porta = Number(process.argv[2]) || 8080;
  creaServer().listen(porta, () => console.log(`App su http://localhost:${porta}`));
}
