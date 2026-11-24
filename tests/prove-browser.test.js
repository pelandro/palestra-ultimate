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

test('gli script per ciascun motore esistono; senza indicazione si usa WebKit (principale), Chromium è secondario', () => {
  assert.equal(pkg.scripts['test:browser'], 'node tools/prova-browser.cjs', 'test:browser è la prova principale (WebKit)');
  assert.equal(pkg.scripts['test:browser:chromium'], 'MOTORE=chromium node tools/prova-browser.cjs');
  assert.equal(pkg.scripts['test:browser:webkit'], 'MOTORE=webkit node tools/prova-browser.cjs');
  assert.equal(pkg.scripts['test:iphone:chromium'], 'MOTORE=chromium node tools/prova-iphone.cjs');
  assert.equal(pkg.scripts['test:iphone:webkit'], 'MOTORE=webkit node tools/prova-iphone.cjs');
  assert.ok(pkg.scripts['test:browser:ci'] && pkg.scripts['test:aggiornamento'], 'gli altri script restano');
  assert.equal(pkg.scripts['test:aggiornamento:chromium'], 'MOTORE=chromium node tools/prova-aggiornamento.cjs');
  for (const f of ['tools/prova-browser.cjs', 'tools/prova-iphone.cjs', 'tools/prova-aggiornamento.cjs']) assert.match(leggi(f), /MOTORE \|\| 'webkit'/, `${f}: senza MOTORE gira WebKit`);
});

test('la CI ha un lavoro per WebKit (sempre) e uno per Chromium (secondario, non a ogni modifica), senza dipendenze nel progetto', () => {
  const y = leggi('.github/workflows/verifica.yml').split('\n').filter((r) => !r.trim().startsWith('#')).join('\n'); // senza i commenti
  const lavoro = (nome) => { const m = y.match(new RegExp(`\\n  ${nome}:\\n([\\s\\S]*?)(?=\\n  [a-z-]+:\\n|$)`)); assert.ok(m, `lavoro ${nome}`); return m[1]; };
  const chromium = lavoro('browser');
  const webkit = lavoro('browser-webkit');
  assert.match(chromium, /playwright install --with-deps chromium/);
  assert.match(chromium, /test:browser:chromium/); assert.match(chromium, /test:iphone:chromium/); assert.match(chromium, /test:aggiornamento:chromium/);
  assert.match(chromium, /if: github\.event_name != 'pull_request' \|\| contains\(github\.event\.pull_request\.labels\.\*\.name, 'test-chromium'\)/, 'Chromium sulle pull request solo con l\'etichetta test-chromium');
  assert.match(y, /schedule:[\s\S]*cron/, 'Chromium anche ogni settimana');
  assert.match(y, /workflow_dispatch:/, 'e a richiesta');
  assert.doesNotMatch(webkit, /if: github\.event_name != 'pull_request'/, 'WebKit gira anche sulle pull request');
  assert.doesNotMatch(chromium, /webkit/i, 'il lavoro di Chromium non mescola WebKit');
  assert.match(webkit, /playwright install --with-deps webkit/);
  assert.match(webkit, /test:browser:webkit/); assert.match(webkit, /test:iphone:webkit/); assert.match(webkit, /npm run test:aggiornamento\n/, 'l\'aggiornamento reale gira su WebKit');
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
  assert.ok(leggi('README.md').includes('test:browser:chromium') && leggi('README.md').includes('test:iphone'), 'README: comandi dei due motori');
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

test('gesti e timer: interruzioni gestite e ascoltatori sempre tolti', () => {
  const kit = leggi('public/js/ui/kit.js');
  const gesti = leggi('public/js/ui/gesti.js');
  const seduta = leggi('public/js/ui/seduta.js');
  assert.match(kit, /pointercancel/, 'i pannelli gestiscono pointercancel');
  assert.match(kit, /touchstart[^\n]*else interrompi\(\)/, 'un secondo dito interrompe il trascinamento del pannello');
  assert.match(kit, /touchend', \(e\) => \{ if \(!e\.touches\.length\) termina\(\)/, 'il pannello si conclude solo quando l\'ultimo dito si alza');
  assert.match(gesti, /touchcancel', ripristina/, 'il gesto «indietro» ripristina su touchcancel');
  assert.match(gesti, /e\.touches\.length !== 1\) \{ ripristina\(\)/, 'un secondo dito ripristina il gesto «indietro»');
  assert.match(kit, /apertoAl/, 'il doppio tocco non richiude un pannello appena aperto');
  assert.match(kit, /export function chiudiPannelli/);
  assert.match(leggi('public/js/main.js'), /if \(first\) chiudiPannelli\(\)/, 'cambiando schermata i pannelli si chiudono');
  // ogni ascoltatore messo dalla seduta su document/window viene tolto alla chiusura della schermata
  for (const ev of ['visibilitychange', 'pageshow', 'pagehide']) {
    const aggiunti = (seduta.match(new RegExp(`addEventListener\\('${ev}'`, 'g')) || []).length;
    const tolti = (seduta.match(new RegExp(`removeEventListener\\('${ev}'`, 'g')) || []).length;
    assert.ok(aggiunti >= 1 && aggiunti === tolti, `seduta.js: ${ev} aggiunto ${aggiunti} volte, tolto ${tolti}`);
  }
  assert.match(seduta, /aggiornaTempo\?\.\(\); aggiornaRecupero\?\.\(\)/, 'al ritorno in primo piano il tempo si ricalcola dagli orari');
  assert.ok(fs.existsSync(path.join(radice, 'docs/CHECKLIST_IPHONE.md')), 'checklist per l\'iPhone reale');
});
