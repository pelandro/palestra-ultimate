// Controlli statici sul progetto: file coerenti, importazioni valide, regole di sicurezza del codice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { elencoFile, impronta, RIGA_VERSIONE } from '../tools/precache.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const jsFiles = elencoFile().filter((f) => f.endsWith('.js'));

test('precache.json e impronta di sw.js aggiornati (lancia: npm run precache)', () => {
  const salvato = JSON.parse(read('precache.json'));
  assert.deepEqual(salvato, elencoFile());
  const riga = read('sw.js').match(RIGA_VERSIONE)?.[0];
  assert.equal(riga, `const VERSIONE = '${impronta()}';`, 'l\'impronta in sw.js non corrisponde ai file: lancia npm run precache');
});

test('manifest: icone presenti e campi essenziali', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(root, i.src)), i.src);
  assert.ok(fs.existsSync(path.join(root, 'icons/apple-touch-icon.png')), 'serve una icona PNG per iOS');
  assert.match(read('index.html'), /apple-touch-icon\.png/);
  assert.match(read('index.html'), /viewport-fit=cover/);
});

test('ogni importazione relativa punta a un file esistente', () => {
  for (const f of jsFiles) {
    const src = read(f);
    for (const m of src.matchAll(/(?:from|import\()\s*['"](\.[^'"]+)['"]/g)) {
      const target = path.join(path.dirname(path.join(root, f)), m[1]);
      assert.ok(fs.existsSync(target), `${f} importa ${m[1]} che non esiste`);
    }
  }
});

test('sicurezza: innerHTML solo per le icone statiche, niente eval, confirm() o alert()', () => {
  for (const f of jsFiles) {
    const src = read(f);
    if (f !== 'js/ui/kit.js') assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src), `${f}: usa HTML non controllato`);
    assert.ok(!/\beval\(|new Function\(/.test(src), `${f}: eval`);
    assert.ok(!/(^|[^.\w])(confirm|alert|prompt)\(/.test(src), `${f}: usa le finestre del browser`);
  }
});

test('il motore dati e i calcoli non toccano la pagina', () => {
  for (const f of jsFiles.filter((x) => x.startsWith('js/core/') || x.startsWith('js/data/'))) {
    const src = read(f);
    assert.ok(!/\bdocument\b|\bwindow\b|\blocalStorage\b/.test(src), `${f}: usa la pagina`);
  }
});

test('nessuna chiave o indirizzo privato nei file dell\'app', () => {
  for (const f of elencoFile().filter((x) => /\.(js|html|css|json|webmanifest)$/.test(x))) {
    const src = read(f);
    assert.ok(!/sk-ant-|api[_-]?key\s*[:=]\s*['"]\w{8,}|@gmail\.|@[a-z0-9-]+\.(com|it)\b/i.test(src), `${f}: dato riservato`);
  }
});

test('i file di sorgente finiscono con un a capo', () => {
  for (const f of elencoFile().filter((x) => /\.(js|css|html)$/.test(x))) assert.ok(read(f).endsWith('\n'), f);
});

test('ogni modulo si carica senza errori di sintassi', async () => {
  for (const f of jsFiles.filter((x) => x !== 'js/main.js' && x !== 'sw.js')) await import(path.join(root, f));
});

test('wrangler.toml pubblica la cartella public come risorse statiche (un Worker, non Pages)', () => {
  const w = fs.readFileSync(path.join(root, '..', 'wrangler.toml'), 'utf8');
  assert.match(w, /^\[assets\]\s*\ndirectory\s*=\s*"\.\/public"/m, 'serve [assets] directory = "./public"');
  assert.ok(!/^\s*pages_build_output_dir/m.test(w), 'pages_build_output_dir fa fallire il deploy come Worker');
});

test('la versione è la stessa in versione.js, package.json e cronologia', async () => {
  const { VERSIONE_APP } = await import(path.join(root, 'js/core/versione.js'));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, '..', 'package.json'), 'utf8'));
  assert.equal(pkg.version, VERSIONE_APP, 'package.json e js/core/versione.js devono avere lo stesso numero');
  const log = fs.readFileSync(path.join(root, '..', 'docs', 'CHANGELOG.md'), 'utf8');
  assert.match(log.split('\n').find((r) => r.startsWith('## ')), new RegExp(`^## ${VERSIONE_APP.replace(/\./g, '\\.')}$`), 'la prima voce della cronologia deve essere la versione corrente');
});

test('niente zoom al doppio tocco, ma lo zoom con due dita resta possibile (accessibilità)', () => {
  assert.match(read('css/app.css'), /touch-action:\s*manipulation/);
  const viewport = read('index.html').match(/<meta name="viewport" content="([^"]+)"/)[1];
  assert.ok(!/user-scalable\s*=\s*no|maximum-scale/i.test(viewport), 'non si deve bloccare lo zoom con due dita');
});

test('proposte di Claude: nessuna rete e nessuna chiave nei moduli', () => {
  for (const f of ['js/core/proposteAI.js', 'js/core/assistente.js', 'js/ui/assistente.js']) {
    const src = read(f);
    assert.ok(!/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/.test(src), `${f}: usa la rete`);
    assert.ok(!/api[_-]?key|sk-ant|Authorization/i.test(src), `${f}: chiave o intestazione di autorizzazione`);
  }
});
