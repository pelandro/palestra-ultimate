// Prova completa nel browser (Playwright): flusso reale su schermo da telefono.
// Uso: npm run test:browser  — salva gli screenshot nella cartella indicata da SHOTS (predefinita: ./prova-schermate).
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

const SHOTS = process.env.SHOTS || path.join(__dirname, '..', 'prova-schermate');
fs.mkdirSync(SHOTS, { recursive: true });
const problemi = [];
const nota = (m) => { problemi.push(m); console.log('  ! ' + m); };

async function controlloLayout(page, nome) {
  const r = await page.evaluate(() => {
    const out = { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, piccoli: [] };
    const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('.sr'); };
    for (const el of document.querySelectorAll('button, a.btn, a.item, a.tab, input:not([type=file]):not([type=checkbox]), select, textarea, .chip')) {
      if (!vis(el)) continue;
      const b = el.getBoundingClientRect();
      if (b.height < 40 || b.width < 36) out.piccoli.push(`${el.tagName.toLowerCase()}.${el.className.toString().split(' ')[0]} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}" ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    return out;
  });
  if (r.overflow) nota(`${nome}: scroll orizzontale`);
  if (r.piccoli.length) nota(`${nome}: controlli piccoli: ${[...new Set(r.piccoli)].slice(0, 6).join(' | ')}`);
}

(async () => {
  const { creaServer } = await import('./serve.js');
  const server = creaServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true, locale: 'it-IT' });
  const page = await ctx.newPage();
  const errori = [];
  page.on('pageerror', (e) => errori.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errori.push('console: ' + m.text()); });
  const shot = async (nome) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, nome + '.png') }); await controlloLayout(page, nome); };
  const btn = (name, o = {}) => page.getByRole('button', { name, ...o }).first();

  console.log('1. Primo avvio');
  await page.goto(base);
  await page.waitForSelector('text=Comincia da qui');
  await shot('01-oggi-vuoto');

  console.log('2. Crea una scheda');
  await page.goto(base + '#/schede/nuova');
  await page.getByLabel('Nome della scheda').fill('Prova forza');
  for (const [cerca, nome] of [['goblet', 'Goblet squat'], ['plank laterale', 'Plank laterale']]) {
    await page.getByRole('button', { name: 'Aggiungi esercizio' }).first().click();
    await page.getByLabel('Cerca esercizio').fill(cerca);
    await page.locator('.sheet button.item', { hasText: nome }).first().click();
    await page.waitForSelector(`.sheet h2:text("${nome}")`);
    if (nome === 'Goblet squat') await shot('02-prescrizione');
    await btn('Fatto').click();
  }
  await shot('03-editor-scheda');
  await btn('Salva scheda').click();
  await page.waitForSelector('text=Scheda attuale');
  await shot('04-scheda-dettaglio');

  console.log('3. Registra una seduta');
  await page.goto(base + '#/oggi');
  await page.waitForSelector('text=Prossima seduta');
  await shot('05-oggi-con-scheda');
  await btn('Inizia seduta').click();
  await page.waitForSelector('.panel');
  await shot('06-seduta-serie-attiva');
  // come un utente vero: scrive il carico e passa subito alle ripetizioni (senza Tab), poi tocca «Fatta» senza altro
  await page.getByLabel('carico (kg)').fill('20');
  await page.getByLabel('ripetizioni (ripetizioni)').click();
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'ripetizioni (ripetizioni)', 'il fuoco deve restare sul campo toccato');
  await page.getByLabel('ripetizioni (ripetizioni)').fill('8');
  await btn('7', { exact: true }).click();
  await page.getByLabel('carico (kg)').fill('20');
  await btn('Fatta', { exact: true }).click();
  await page.waitForSelector('.setrow.done');
  assert.match(await page.locator('.setrow.done').first().textContent(), /20 kg × 8/, 'il valore scritto subito prima di «Fatta» deve essere salvato');
  // la serie successiva è precompilata? serve 1 solo tocco per copiare
  await btn('Copia precedente', { exact: true }).click();
  assert.equal(await page.getByLabel('carico (kg)').inputValue(), '20', 'Copia precedente deve riportare 20 kg');
  await btn('Fatta', { exact: true }).click();
  await page.getByLabel('carico (kg)').fill('22,5'); await page.getByLabel('carico (kg)').press('Tab');
  await btn('Aumenta carico').click();
  assert.equal(await page.getByLabel('carico (kg)').inputValue(), '25', 'Stepper +2,5 da 22,5');
  await btn('Fatta', { exact: true }).click();
  await shot('07-seduta-primo-esercizio-fatto');
  // seconda scheda: plank laterale (durata)
  await page.getByLabel('durata (secondi)').fill('30'); await page.getByLabel('durata (secondi)').press('Tab');
  await btn('Dx', { exact: true }).click();
  await btn('Fatta', { exact: true }).click();
  await shot('08-seduta-unilaterale');
  await btn('Termina seduta').click();
  await page.waitForSelector('.sheet h2:text("Termina seduta")');
  await shot('09-termina-seduta');
  await page.locator('.sheet button.btn.primary', { hasText: 'Salva' }).click();
  await page.waitForSelector('text=serie svolte');
  await shot('10-seduta-conclusa');
  const badgeStato = await page.locator('.sessionbar .badge').textContent();
  assert.match(badgeStato, /Parziale/, 'Con 4 serie su 6 lo stato suggerito è parziale');

  console.log('4. Storico, progressi, calendario');
  await page.goto(base + '#/progressi'); await page.waitForSelector('text=seduta svolta'); await shot('11-progressi');
  await page.goto(base + '#/progressi/storico'); await page.waitForSelector('text=Prova forza'.replace('Prova forza', 'Parziale')); await shot('12-storico');
  await page.goto(base + '#/progressi/esercizio/goblet_squat'); await page.waitForSelector('text=Carico massimo sollevato'); await shot('13-progressi-esercizio');
  assert.ok(await page.locator('text=Massimale stimato').count(), 'la stima è etichettata');
  assert.ok(await page.locator('text=Servono almeno 3 sedute').count(), 'con una sola seduta niente trend');
  await page.goto(base + '#/calendario'); await page.waitForSelector('.cal'); await shot('14-calendario');
  await page.goto(base + '#/esercizi'); await page.waitForSelector('text=59 esercizi'); await shot('15-esercizi');
  await page.goto(base + '#/esercizi/back_squat'); await page.waitForSelector('text=Cerca su YouTube'); await shot('16-esercizio-dettaglio');
  await page.goto(base + '#/profilo'); await shot('17-profilo');
  await page.goto(base + '#/profilo/dati'); await shot('18-profilo-dati');
  await page.goto(base + '#/oggi'); await shot('19-oggi-dopo-seduta');

  console.log('5. Backup, azzeramento e ripristino');
  await page.goto(base + '#/profilo/backup'); await page.waitForSelector('text=1 sedute');
  const lastBackup = () => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('palestra-ultimate'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('settings'); g.onsuccess = () => { r.result.close(); res(g.result?.lastBackupAt ?? null); }; }; }));
  // condivisione che fallisce (il gesto dell'utente è scaduto): il backup NON va segnato come fatto
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = () => Promise.reject(Object.assign(new Error('gesto scaduto'), { name: 'NotAllowedError' })); });
  await btn('Esporta backup completo').click();
  await page.waitForSelector('.sheet h2:text("Non sono riuscito a salvare il file")');
  assert.equal(await lastBackup(), null, 'backup segnato come fatto senza un file salvato');
  await page.evaluate(() => { navigator.share = () => Promise.resolve(); });
  await btn('Condividi il file').click();
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  assert.ok(await lastBackup(), 'dopo la condivisione riuscita il backup va segnato');
  await page.evaluate(() => { navigator.canShare = undefined; navigator.share = undefined; });
  const [dl] = await Promise.all([page.waitForEvent('download'), btn('Esporta backup completo').click()]);
  const file = path.join(SHOTS, 'backup-prova.json');
  await dl.saveAs(file);
  await page.waitForSelector('text=Backup scaricato'); // l'app finisce di segnare il backup prima che io azzeri l'archivio
  const dati = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(dati.app, 'palestra-ultimate'); assert.equal(dati.data.workouts.length, 1);
  await page.evaluate(() => new Promise((res) => { const r = indexedDB.deleteDatabase('palestra-ultimate'); r.onsuccess = r.onerror = r.onblocked = () => res(); }));
  await page.waitForTimeout(1000); // l'app si ricarica da sola quando l'archivio cambia sotto di lei
  await page.goto(base + '#/oggi'); await page.reload(); await page.waitForSelector('text=Comincia da qui');
  await page.goto(base + '#/profilo/backup');
  await page.setInputFiles('input[type=file]', file);
  await page.waitForSelector('.sheet h2:text("Ripristinare questo backup?")'); await shot('20-ripristino');
  await btn('Sostituisci').click();
  await page.goto(base + '#/progressi/storico'); await page.waitForSelector('text=Parziale');
  await page.reload(); await page.waitForSelector('text=Parziale');
  console.log('   dati ripristinati e persistenti dopo il ricaricamento');
  // file non valido: nessuna modifica
  fs.writeFileSync(path.join(SHOTS, 'rotto.json'), '{"app":"altro"}');
  await page.goto(base + '#/profilo/backup');
  await page.setInputFiles('input[type=file]', path.join(SHOTS, 'rotto.json'));
  await page.waitForSelector('.sheet h2:text("Backup non valido")');
  await page.locator('.sheet').getByRole('button', { name: 'Chiudi' }).click();

  console.log('6. Tema chiaro e schermo piccolo');
  await page.goto(base + '#/profilo/impostazioni'); await btn('Chiaro').click();
  await page.goto(base + '#/oggi'); await shot('21-oggi-chiaro');
  await page.goto(base + '#/progressi'); await shot('22-progressi-chiaro');
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(base + '#/profilo/impostazioni'); await btn('Scuro').click();
  await page.goto(base + '#/oggi'); await shot('23-oggi-375');
  await page.goto(base + '#/progressi/storico'); await page.locator('a.item').first().click(); await page.waitForSelector('.sessionbar'); await shot('24-seduta-375');
  await page.setViewportSize({ width: 1024, height: 768 }); await page.goto(base + '#/oggi'); await shot('25-oggi-tablet');

  console.log('7. Service worker e uso offline');
  const sw = await page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); return !!reg; });
  if (!sw) nota('service worker non registrato'); else {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForTimeout(800);
    await ctx.setOffline(true);
    await page.reload({ timeout: 15000 });
    await page.waitForSelector('#view *', { timeout: 15000 });
    console.log('   app caricata anche offline');
    await page.goto(base + 'index.html', { timeout: 15000 }); // avvio dall'icona: start_url + reindirizzamento di Cloudflare
    await page.waitForSelector('#view *', { timeout: 15000 });
    console.log('   avvio offline da /index.html riuscito');
    await ctx.setOffline(false);
  }

  await browser.close(); server.close();
  if (errori.length) { console.log('\nERRORI NELLA CONSOLE:'); [...new Set(errori)].forEach((e) => console.log(' - ' + e)); }
  console.log(problemi.length ? `\nSegnalazioni layout (${problemi.length}):` : '\nNessuna segnalazione di layout.');
  problemi.forEach((p) => console.log(' - ' + p));
  process.exit(errori.length ? 1 : 0);
})().catch((e) => { console.error('\nPROVA FALLITA:', e.message); process.exit(1); });
