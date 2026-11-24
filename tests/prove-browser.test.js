// Controlli statici sulle prove nel browser: due motori con esiti separati, nessuna promessa su Safari o su un iPhone fisico,
// nessun indebolimento delle prove esistenti. (Non lancia i browser: lo fanno i comandi `npm run test:browser:*` e `test:iphone:*`.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const leggi = (f) => fs.readFileSync(path.join(radice, f), 'utf8');
const pkg = JSON.parse(leggi('package.json'));

test('gli script per ciascun motore esistono e quello storico resta su Chromium', () => {
  assert.equal(pkg.scripts['test:browser'], 'node tools/prova-browser.cjs', 'test:browser non cambia');
  assert.equal(pkg.scripts['test:browser:chromium'], 'MOTORE=chromium node tools/prova-browser.cjs');
  assert.equal(pkg.scripts['test:browser:webkit'], 'MOTORE=webkit node tools/prova-browser.cjs');
  assert.equal(pkg.scripts['test:iphone:chromium'], 'MOTORE=chromium node tools/prova-iphone.cjs');
  assert.equal(pkg.scripts['test:iphone:webkit'], 'MOTORE=webkit node tools/prova-iphone.cjs');
  assert.ok(pkg.scripts['test:browser:ci'] && pkg.scripts['test:aggiornamento'], 'gli altri script restano');
  assert.match(leggi('tools/prova-browser.cjs'), /MOTORE \|\| 'chromium'/, 'senza MOTORE la prova completa gira su Chromium, come prima');
});

test('la CI ha un lavoro per Chromium e uno per WebKit, con le prove giuste e senza dipendenze nel progetto', () => {
  const y = leggi('.github/workflows/verifica.yml').split('\n').filter((r) => !r.trim().startsWith('#')).join('\n'); // senza i commenti
  const lavoro = (nome) => { const m = y.match(new RegExp(`\\n  ${nome}:\\n([\\s\\S]*?)(?=\\n  [a-z-]+:\\n|$)`)); assert.ok(m, `lavoro ${nome}`); return m[1]; };
  const chromium = lavoro('browser');
  const webkit = lavoro('browser-webkit');
  assert.match(chromium, /playwright install --with-deps chromium/);
  assert.match(chromium, /test:browser:chromium/); assert.match(chromium, /test:iphone:chromium/); assert.match(chromium, /test:aggiornamento/);
  assert.doesNotMatch(chromium, /webkit/i, 'il lavoro di Chromium non mescola WebKit');
  assert.match(webkit, /playwright install --with-deps webkit/);
  assert.match(webkit, /test:browser:webkit/); assert.match(webkit, /test:iphone:webkit/);
  assert.doesNotMatch(webkit, /chromium/i, 'il lavoro di WebKit non mescola Chromium');
  assert.match(y, /playwright@1\.63\.0/);
  assert.equal(pkg.dependencies, undefined, 'Playwright non entra in package.json');
  assert.equal(pkg.devDependencies, undefined);
});

test('le prove dichiarano che WebKit non è Safari né un iPhone fisico, e la documentazione ha i comandi di ciascun motore', () => {
  for (const f of ['tools/prova-iphone.cjs', 'tools/prova-browser.cjs']) assert.match(leggi(f), /non (è|equivale a) Safari/i, `${f} dichiara il limite`);
  const doc = leggi('docs/PROVE_BROWSER.md');
  for (const c of ['test:browser:chromium', 'test:browser:webkit', 'test:iphone:chromium', 'test:iphone:webkit', 'playwright install --with-deps webkit']) assert.ok(doc.includes(c), `docs/PROVE_BROWSER.md cita ${c}`);
  assert.match(doc, /Non sono Safari, non sono iOS e non sono un iPhone fisico/);
  assert.ok(!/(equivale|uguale) a Safari (reale|su iPhone)/i.test(doc.replace(/non equivale a Safari/gi, '')), 'nessuna equivalenza dichiarata');
  assert.ok(leggi('README.md').includes('test:browser:webkit'));
  assert.ok(leggi('CLAUDE.md').includes('docs/PROVE_BROWSER.md'));
});

test('la prova completa conserva i controlli di Chromium (appunti, offline) e quella iPhone verifica touchcancel', () => {
  const b = leggi('tools/prova-browser.cjs');
  assert.match(b, /MOTORE === 'chromium'\) assert\.equal\(await page\.evaluate\(\(\) => navigator\.clipboard\.readText\(\)\)/, 'gli appunti restano confrontati per intero su Chromium');
  assert.match(b, /ctx\.setOffline\(!accesa\)/, 'su Chromium l\'offline resta quello del contesto');
  assert.match(b, /process\.exit\(veri\.length \|\| problemi\.length \? 1 : 0\)/);
  const ammesso = b.match(/const atteso = \(e\) => (\/.*\/)\.test\(e\);/);
  assert.ok(ammesso && ammesso[1].includes('10\\. Backup') && ammesso[1].includes('connection is closing'), 'l\'unico errore ammesso è quello della sezione 10');
  const i = leggi('tools/prova-iphone.cjs');
  assert.match(i, /touchcancel/); assert.match(i, /controlloFuoriSchermo/);
  assert.match(i, /\$\{ETICHETTA\}: \$\{ko\.length/, 'esito finale con il nome del motore');
});

test('i gesti annullano su touchcancel invece di concludere', () => {
  const kit = leggi('public/js/ui/kit.js');
  const gesti = leggi('public/js/ui/gesti.js');
  assert.doesNotMatch(kit, /addEventListener\('touchcancel', termina\)/, 'il pannello non tratta touchcancel come un dito alzato');
  assert.doesNotMatch(gesti, /addEventListener\('touchcancel', termina\)/, 'il gesto indietro non tratta touchcancel come un dito alzato');
});
