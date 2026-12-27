// Controlli statici sul progetto: file coerenti, importazioni valide, regole di sicurezza del codice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { elencoFile, impronta, RIGA_VERSIONE, BLOCCO_PRECARICO, bloccoPrecarico, moduliIniziali, mappaImport, conImpronta, paginaAggiornata, intestazioniAggiornate } from '../tools/precache.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const jsFiles = elencoFile().filter((f) => f.endsWith('.js'));

test('aggiornamento: la prima installazione non sembra un aggiornamento (nessun ricaricamento da solo)', () => {
  const m = read('js/main.js');
  const corpo = m.slice(m.indexOf('async function registraSW'), m.indexOf('async function boot'));
  // il controller si legge prima di registrare: dopo, alla prima apertura, c'è già quello appena installato (clients.claim)
  assert.ok(corpo.indexOf('const controllava = !!navigator.serviceWorker.controller') >= 0, 'controllava letto in registraSW');
  assert.ok(corpo.indexOf('const controllava') < corpo.indexOf('.register('), 'controllava va letto prima di register()');
  assert.doesNotMatch(corpo, /state === 'installed' && navigator\.serviceWorker\.controller/, 'l\'avviso di aggiornamento dipende da controllava, non dal controller attuale');
  assert.match(corpo, /controllerchange[^\n]*controllava/, 'si ricarica solo se la pagina era già servita da una versione precedente');
});

test('index.html precarica i moduli dell\'avvio (lancia: npm run precache)', () => {
  assert.equal(read('index.html').match(BLOCCO_PRECARICO)?.[0], bloccoPrecarico());
  assert.ok(bloccoPrecarico().includes(`href="${conImpronta('js/core/catalog.js')}"`), 'ci sono anche i moduli importati dagli altri');
});

// Dopo «Aggiorna» WebKit riprende dalla memoria i moduli già letti: con lo stesso indirizzo la pagina nuova girava con pezzi vecchi (vuota).
test('ogni modulo ha un indirizzo che cambia con il contenuto, e la politica di sicurezza ammette solo quella mappa', () => {
  const pagina = read('index.html');
  assert.equal(pagina, paginaAggiornata(pagina), 'indirizzi non aggiornati: lancia npm run precache');
  assert.equal(read('_headers'), intestazioniAggiornate(read('_headers')), '_headers non aggiornato: lancia npm run precache');
  const { imports } = JSON.parse(mappaImport());
  // dalla 0.67 le regole nuove possono servire solo all'app nativa: allora le usa il suo motore. Un modulo che non usa nessuno resta un errore
  const motore = path.join(root, '..', 'ios-nativa', 'motore');
  const nativi = new Set(['.', 'pagine', 'vista'].flatMap((d) => fs.readdirSync(path.join(motore, d)).filter((x) => x.endsWith('.js')).flatMap((x) => [...fs.readFileSync(path.join(motore, d, x), 'utf8').matchAll(/public\/(js\/[^']+\.js)'/g)].map((m) => m[1]))));
  // anche ciò che quei moduli importano a loro volta
  for (const f of nativi) for (const m of read(f).matchAll(/from '(\.[^']+\.js)'/g)) nativi.add(path.posix.join(path.posix.dirname(f), m[1]));
  for (const f of jsFiles.filter((x) => !['sw.js', 'js/tema-iniziale.js'].includes(x) && !(x.startsWith('js/core/') && nativi.has(x) && !imports[`./${x}`]))) {
    assert.match(imports[`./${f}`] || '', /\?v=[0-9a-f]{8}$/, `${f}: manca nella mappa degli import (nessun modulo lo importa?)`);
  }
  assert.equal(Object.keys(imports).length, moduliIniziali().length + 1, 'tutti i moduli e main.js (un solo main.js: una sola app)');
  assert.ok(pagina.indexOf('type="importmap"') < pagina.indexOf('rel="modulepreload"'), 'la mappa viene prima di ogni modulo');
  assert.doesNotMatch(read('_headers'), /script-src[^;]*unsafe-inline/, 'niente script scritti nella pagina, a parte la mappa');
  assert.match(read('sw.js'), /ignoreSearch: true/, 'il service worker trova i file anche con l\'impronta nell\'indirizzo');
});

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

test('programmazione: ogni parametro è descritto in docs/PROGRAMMAZIONE.md, con la sua provenienza', async () => {
  const { PARAMETRI, provenienza } = await import('../public/js/core/parametri.js');
  const doc = fs.readFileSync(path.join(root, '..', 'docs', 'PROGRAMMAZIONE.md'), 'utf8');
  for (const k of Object.keys(PARAMETRI)) {
    assert.ok(doc.includes(`\`${k}\``), `docs/PROGRAMMAZIONE.md non descrive il parametro ${k}`);
    assert.ok(doc.includes(provenienza(k)), `docs/PROGRAMMAZIONE.md non riporta la provenienza di ${k}`);
  }
});

test('programmazione: nessuna soglia fuori da parametri.js (i moduli del motore non hanno numeri magici di decisione)', () => {
  const dir = path.join(root, 'js', 'core');
  for (const f of ['carichi.js', 'progressione.js', 'fase.js', 'prestazione.js', 'volume.js', 'superset.js', 'prescrizione.js', 'adattamento.js', 'durata.js', 'qualitaProgramma.js', 'muscoli.js', 'obiettivi.js', 'generatore.js', 'identita.js', 'strutture.js', 'sostenuto.js', 'stallo.js', 'settimana.js', 'orizzonte.js', 'serieLeggere.js', 'sostituzione.js', 'nuovoBlocco.js', 'isometrie.js', 'tenuteProposte.js', 'normalizza.js', 'contestoDecisione.js', 'suggerimenti.js', 'tendenze.js', 'obiettivoSerie.js', 'andamento.js', 'correzioneSerie.js', 'ritmo.js', 'restaIndietro.js', 'priorita.js', 'adattaFase.js', 'migliora.js', 'memoria.js', 'richieste.js', 'velocita.js', 'consiglioVelocita.js', 'esecuzione.js']) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    // le uniche costanti ammesse sono arrotondamenti, indici e conversioni di unità
    // confronti con un numero (due cifre, decimali o da 2 a 9) e finestre fisse (slice(-N)): le soglie stanno in parametri.js
    const trovata = src.replace(/\.length/g, '').match(/(>=|<=|>|<)\s*([2-9]\b|\d{2,}|\d\.\d+)|slice\(-\d/);
    assert.ok(!trovata, `${f}: soglia numerica nel codice («${trovata?.[0]}»): spostala in parametri.js`);
  }
});

test('movimento: le animazioni passano tutte da movimento.js (che con «Riduci movimento» non anima) e non ci sono librerie', () => {
  const dir = path.join(root, 'js');
  const files = [];
  const giro = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) giro(p); else if (f.name.endsWith('.js')) files.push(p); } };
  giro(dir);
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    if (!f.endsWith(path.join('ui', 'movimento.js'))) assert.ok(!/\.animate\(/.test(src), `${path.relative(root, f)}: usa .animate() direttamente (usa anima() di movimento.js)`);
    assert.ok(!/from ['"](https?:|motion|@formkit)/.test(src), `${path.relative(root, f)}: importa una libreria esterna`);
  }
  const mov = fs.readFileSync(path.join(dir, 'ui', 'movimento.js'), 'utf8');
  assert.match(mov, /prefers-reduced-motion: reduce/);
});

test('sistema grafico: spaziature, testi e raggi solo dalla scala (niente valori scritti a mano)', () => {
  const css = fs.readFileSync(path.join(root, 'css', 'app.css'), 'utf8');
  const dopoRoot = css.slice(css.indexOf('* { box-sizing'));
  // testi: solo i token della scala (--fs-…), mai pixel fissi fuori da :root
  const fs1 = dopoRoot.match(/font-size:\s*\d+(\.\d+)?px/g) || [];
  assert.deepEqual(fs1, [], `app.css: grandezze di testo fuori scala: ${fs1.join(', ')}`);
  // raggi: token, oppure piccoli raggi (≤ 4 px) per barre e indicatori
  const raggi = (dopoRoot.match(/border-radius:\s*(\d+)px/g) || []).filter((r) => Number(r.match(/(\d+)px/)[1]) > 4);
  assert.deepEqual(raggi, [], `app.css: raggi fuori scala: ${raggi.join(', ')}`);
  // colori: solo nei token (dentro :root), mai esadecimali nelle regole
  const hex = dopoRoot.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.deepEqual(hex, [], `app.css: colori fissi fuori dai token: ${hex.join(', ')}`);
  // schermate: negli stili in linea niente pixel per spaziature e testi (si usano le classi mt-*, fs-* o i token --sp-*)
  const dir = path.join(root, 'js', 'ui');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const stili = src.match(/style: ['`][^'`]*['`]/g) || [];
    for (const s of stili) {
      assert.ok(!/(margin|padding|gap)[a-z-]*:[^;'`]*\d+px/.test(s), `ui/${f}: spaziatura scritta a mano (${s}): usa mt-*, mb-*… o var(--sp-*)`);
      assert.ok(!/font-size/.test(s), `ui/${f}: grandezza del testo scritta a mano (${s}): usa fs-*`);
    }
  }
});

test('interfaccia: ogni icona usata esiste e ogni componente di kit.js usato è importato', () => {
  const kit = read('js/ui/kit.js');
  const icone = new Set([...kit.slice(kit.indexOf('const ICONE'), kit.indexOf('export function icon(')).matchAll(/^ {2}(\w+): '</gm)].map((m) => m[1]));
  assert.ok(icone.size > 30, 'elenco delle icone letto');
  const esportati = [...kit.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => m[1]);
  for (const f of jsFiles) {
    const src = read(f);
    // un'icona che non esiste lascia un quadratino vuoto, senza nessun errore
    for (const m of src.matchAll(/\b(?:icon|tile|navButton)\('([a-z][\w-]*)'|\bicona?: '([\w-]+)'/g)) assert.ok(icone.has(m[1] || m[2]), `${f}: icona «${m[1] || m[2]}» inesistente`);
    if (!f.startsWith('js/ui/') || f.endsWith('kit.js')) continue;
    // un componente usato ma non importato blocca la schermata solo quando si arriva a quella riga
    const senzaCommenti = src.replace(/^\s*\/\/.*$/gm, '');
    for (const nome of esportati) {
      const usato = new RegExp(`(?<![\\w.'"\`-])${nome}\\(`).test(senzaCommenti);
      const noto = new RegExp(`import \\{[^}]*\\b${nome}\\b[^}]*\\} from|(?:function|const|let) ${nome}\\b|[(,{] ?${nome}\\b[^)]*\\) ?(?:=>|\\{)`).test(senzaCommenti);
      assert.ok(!usato || noto, `${f}: usa ${nome}() senza importarlo`);
    }
  }
});
