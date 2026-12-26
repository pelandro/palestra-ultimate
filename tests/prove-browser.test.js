// Controlli statici sulle prove nel browser: due motori con esiti separati, nessuna promessa su Safari o su un iPhone fisico,
// nessun indebolimento delle prove esistenti. (Non lancia i browser: lo fanno i comandi `npm run test:browser:*` e `test:iphone:*`.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOCCO_PRECARICO } from '../tools/precache.js';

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

test('la CI ha un lavoro per WebKit (quando cambia la PWA) e uno per Chromium (secondario, non a ogni modifica), senza dipendenze nel progetto', () => {
  const y = leggi('.github/workflows/verifica.yml').split('\n').filter((r) => !r.trim().startsWith('#')).join('\n'); // senza i commenti
  const lavoro = (nome) => { const m = y.match(new RegExp(`\\n  ${nome}:\\n([\\s\\S]*?)(?=\\n  [a-z-]+:\\n|$)`)); assert.ok(m, `lavoro ${nome}`); return m[1]; };
  const chromium = lavoro('browser');
  const webkit = lavoro('browser-webkit');
  assert.match(chromium, /playwright install --with-deps chromium/);
  assert.match(chromium, /test:browser:chromium/); assert.match(chromium, /test:iphone:chromium/); assert.match(chromium, /test:aggiornamento:chromium/);
  assert.match(chromium, /if: \(github\.event_name != 'pull_request' && needs\.cambia\.outputs\.web == 'si'\) \|\| contains\(github\.event\.pull_request\.labels\.\*\.name, 'test-chromium'\)/, 'Chromium sulle pull request solo con l\'etichetta test-chromium');
  assert.match(y, /schedule:[\s\S]*cron/, 'Chromium anche ogni settimana');
  assert.match(y, /workflow_dispatch:/, 'e a richiesta');
  assert.match(webkit, /if: github\.event\.action != 'labeled' && needs\.cambia\.outputs\.web == 'si'/, 'WebKit gira anche sulle pull request, se cambia la PWA');
  const cambia = lavoro('cambia');
  assert.match(cambia, /WEB=si\n/, 'nel dubbio si prova'); assert.match(cambia, /\^\(public\/\|tools\//, 'public/ intera: anche le regole condivise con la nativa');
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

test('fondo dello schermo e navigazione con modifiche non salvate: le regole restano', () => {
  const css = leggi('public/css/app.css');
  const main = leggi('public/js/main.js');
  const kit = leggi('public/js/ui/kit.js');
  // il fondo oltre l'app segue ciò che sta in fondo: barra delle schede o pagina (mai un colore fisso diverso dalla pagina)
  assert.match(css, /html \{ background: var\(--bg\);/, 'il fondo del documento è quello della pagina');
  assert.doesNotMatch(css, /html\.con-tabbar \{/, 'con la barra flottante (0.12.0) sotto la capsula c\'è la pagina: nessun fondo del colore della barra');
  assert.doesNotMatch(css, /#tabbar::after \{[^}]*top: 100%/, 'nessuna estensione sotto la barra flottante (dipingerebbe una striscia sotto la capsula)');
  assert.match(css, /#app \{[^}]*background: var\(--bg\)/, 'l\'app dipinge il proprio sfondo');
  // --sab-fix = area sicura meno quanto la pagina è più corta dello schermo (di norma 0): la barra galleggia sopra la barra Home vera
  assert.match(css, /--sab-fix: calc\(var\(--sab\) - var\(--fondo-extra\)\)/, 'distanza dal fondo per gli elementi fissi');
  assert.match(css, /#tabbar \{\n  position: fixed;[^}]*bottom: calc\(var\(--sab-fix\) \+ var\(--tab-gap\)\)/, 'la barra delle schede galleggia sopra la barra Home');
  assert.match(css, /\.restpill \{[^}]*bottom: calc\(var\(--sab-fix\) \+ 14px\)/, 'il timer segue lo stesso fondo');
  assert.match(css, /\.no-tabs #view \{ padding-bottom: calc\(var\(--sab\) \+ 32px\); \}/, 'senza barra delle schede il fondo della pagina lascia libera la barra Home');
  assert.match(css, /html\.installata #app, html\.installata #layer \{[^}]*100lvh[^}]*var\(--schermo-h/, 'app installata: almeno l\'altezza intera dello schermo');
  assert.match(css, /html\.installata, html\.installata body \{ height: max\(/, 'anche il documento arriva fino al fondo vero');
  const tema = leggi('public/js/tema-iniziale.js');
  assert.match(tema, /navigator\.standalone === true && Math\.min\(w\.screen\.width, w\.screen\.height\) < 500/, 'solo iPhone installato');
  assert.match(tema, /--schermo-h/);
  assert.match(main, /disegnaBarra\(bar, TABS, active, visible, tocca\)/);
  assert.match(leggi('public/js/tema-iniziale.js'), /classList\.add\('installata'\)/, 'l\'app installata si riconosce prima del primo disegno');
  assert.match(leggi('public/js/ui/vista.js'), /vv\.offsetTop > 1/, 'la vista spostata (visualViewport) si riallinea');
  // il cambio di schermata passa dal controllo dei pannelli e non procede se l'utente resta nel pannello
  assert.match(main, /window\.addEventListener\('hashchange', alCambioRotta\)/);
  assert.match(main, /ok = await chiudiPannelliConConferma\(\)/);
  assert.match(main, /if \(!ok\) return;/, 'rifiutata la chiusura, la navigazione non prosegue');
  assert.match(kit, /if \(en\.domanda\) \{ if \(!\(await en\.chiusa\)\) return false; continue; \}/, 'una domanda già aperta vale la sua risposta');
  assert.match(kit, /if \(!en\.domanda\) en\.chiudi\(\)/, 'le domande aperte non si chiudono da sole');
  assert.match(kit, /if \(!chiedendo\) chiedendo = askConfirm/, 'una sola richiesta di conferma alla volta');
  // seduta: doppio tocco e salvataggio fallito
  const seduta = leggi('public/js/ui/seduta.js');
  assert.match(seduta, /if \(doppioTocco\(ev\)\) return;/);
  assert.match(leggi('public/js/ui/sedutaFine.js'), /const ok = await persist\([^\n]*\n[^\n]*\n\s*toast\(!ok \? 'Non sono riuscito a salvare: riprova'/, 'nessun «Seduta salvata» se la scrittura fallisce');
  assert.match(seduta, /await codaSalvataggi;\n  let w = await repo\.getWorkout\(id\);/, 'la seduta si rilegge dopo le scritture in coda');
});

test('iPhone: ricerca senza correzione automatica, schermo acceso in seduta, «Fatta» sopra la tastiera', () => {
  for (const f of ['public/js/ui/elencoEsercizi.js']) { // la ricerca di catalogo e selettore sta in un solo componente
    const s = leggi(f);
    assert.match(s, /type: 'search', enterkeyhint: 'search', autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false'/, `${f}: la ricerca degli esercizi non corregge né mette maiuscole`);
  }
  const seduta = leggi('public/js/ui/seduta.js');
  assert.match(seduta, /schermoAcceso\(live\(\) && settings\.schermoAcceso !== false\)/, 'schermo acceso solo con la seduta in corso e l\'impostazione attiva');
  assert.match(seduta, /schermoAcceso\(false\);\n  \} \};/, 'lasciando la seduta lo schermo torna a bloccarsi');
  assert.match(seduta, /removeEventListener\('resize', allaTastiera\)/, 'l\'ascoltatore della tastiera si toglie lasciando la seduta');
  assert.match(seduta, /barraTastiera\.remove\(\);/, 'la barra sopra la tastiera si toglie lasciando la seduta');
  assert.match(leggi('public/css/app.css'), /\.barra-tastiera \{[^}]*bottom: var\(--kb\)/, 'la barra sta sulla tastiera');
  assert.match(leggi('public/js/data/repo.js'), /schermoAcceso: true/);
  const schermo = leggi('public/js/ui/schermo.js');
  assert.match(schermo, /visibilitychange/, 'al ritorno in primo piano lo si chiede di nuovo');
  assert.doesNotMatch(schermo, /^document\./m, 'nessun ascoltatore all\'importazione del modulo');
});

test('vetro liquido: materiale, accessibilità e niente librerie', () => {
  const css = leggi('public/css/app.css');
  for (const t of ['--lg-vetro', '--lg-vetro2', '--lg-pannello', '--lg-barra', '--lg-pieno', '--lg-rim', '--lg-bordo']) {
    assert.ok((css.match(new RegExp(`${t}:`, 'g')) || []).length >= 2, `${t} definito per il tema scuro e per il chiaro`);
  }
  assert.match(css, /#tabbar \{[^}]*backdrop-filter: blur\(22px\) saturate\(1\.9\) brightness\(1\.04\)/, 'la barra sfoca, satura e schiarisce il fondo (come Ultimate Frisbee Stats)');
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\)/, 'Riduci trasparenza: superfici piene');
  assert.match(css, /@media \(prefers-contrast: more\)/, 'Aumenta contrasto: superfici piene');
  assert.match(css, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/, 'senza backdrop-filter: superfici piene');
  assert.doesNotMatch(css, /backdrop-filter:[^;]*url\(/, 'nessun filtro SVG nel backdrop-filter (WebKit non lo regge)');
  const vetro = leggi('public/js/ui/vetro.js');
  assert.match(vetro, /pointercancel/, 'premi e trascina: un gesto interrotto non cambia scheda');
  assert.match(vetro, /setPointerCapture/);
  assert.doesNotMatch(vetro, /\.animate\(/, 'le animazioni passano da movimento.js');
  assert.match(leggi('public/js/ui/movimento.js'), /export function installaMolle/);
});

test('0.13.0: riscaldamento aggiunto (mai trasformato), serie Dx + Sx, schermo intero, collegamento Garmin solo tramite il Worker', () => {
  const seduta = leggi('public/js/ui/seduta.js');
  assert.doesNotMatch(seduta, /warmup: !s\.warmup/, 'nessun tasto che trasforma una serie di lavoro in riscaldamento (toglieva serie dalla scheda)');
  assert.match(seduta, /addRiscaldamento\(/, 'il riscaldamento si aggiunge come serie in più');
  assert.match(seduta, /'Aggiungi riscaldamento'/, 'pulsante visibile sotto le serie');
  assert.match(seduta, /import \{[^}]*unitaSerie[^}]*\} from '\.\.\/core\/lati\.js'/, 'la seduta lavora per serie (Dx + Sx insieme)');
  assert.match(seduta, /u\.righe\.reduce\(\(acc, r\) => propagateLoad\(updateSet\(acc, r\.id, \{ done: true/, '«Fatta» chiude tutte le righe della serie');
  assert.match(seduta, /const u = e \? unitaDi\(e, active\) : null;[\s\S]{0,120}finishSet\(e, u, ev\)/, 'anche «Fatta» sopra la tastiera chiude la serie intera, non una riga');
  const css = leggi('public/css/app.css');
  assert.match(css, /#tabbar\.trascina \.tab::before \{ opacity: 0;/, 'nessun alone sulla scheda di partenza durante la trascinata');
  assert.match(leggi('public/js/ui/vetro.js'), /querySelectorAll\('\.premuto'\)\.forEach/, 'la luce del tocco si toglie appena inizia la trascinata');
  assert.match(leggi('public/js/ui/profilo.js'), /title: 'Schermo'/, 'Informazioni mostra le misure dello schermo');
  // Garmin (0.15.0, in prova): il browser parla solo col Worker dell'utente, mai con Garmin; nessuna chiave Garmin nel codice;
  // il core non usa rete né archivio; i riferimenti stanno solo nei file del collegamento.
  const garmin = leggi('docs/GARMIN.md');
  assert.match(garmin, /collegato e provato con dati veri/i, 'lo stato del collegamento è dichiarato');
  assert.match(garmin, /Non si salvano\*\* i punteggi/, 'si dice che cosa non si salva');
  assert.match(garmin, /non indicato|non si può dire|non verificat/i, 'dice che cosa non si è potuto verificare');
  const dir = path.join(radice, 'public');
  const files = [];
  const giro = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) giro(p); else if (/\.(js|html|css)$/.test(f.name)) files.push(p); } };
  giro(dir);
  const consentiti = ['core/garmin.js', 'ui/garmin.js', 'main.js', 'ui/profilo.js', 'ui/recupero.js', 'ui/azioni.js', 'data/repo.js', 'core/parametri.js', 'core/resoconto.js', 'core/proposteAI.js', 'ui/resoconto.js', 'ui/assistente.js', 'core/insieme.js', 'core/suggerimenti.js', 'ui/oggi.js', 'ui/attivita.js', 'core/eventi.js', 'core/salute.js', 'ui/salute.js'].map((x) => path.join(dir, 'js', x));
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8').replace(BLOCCO_PRECARICO, ''); // l'elenco dei file da precaricare non è un riferimento
    if (!consentiti.includes(f)) assert.doesNotMatch(src, /garmin/i, `${path.relative(radice, f)}: riferimento a Garmin fuori dai file del collegamento`);
    assert.doesNotMatch(src, /GARMIN_PERSONAL_API_KEY|personalapitoken|connectapi\.garmin|ApiKey /i, `${path.relative(radice, f)}: nessuna chiave né indirizzo di Garmin nel browser (si passa dal Worker)`);
  }
  const core = fs.readFileSync(path.join(dir, 'js', 'core', 'garmin.js'), 'utf8');
  assert.doesNotMatch(core, /\bfetch\(|localStorage|document\.|window\./, 'core/garmin.js: nessuna rete né archivio');
});
