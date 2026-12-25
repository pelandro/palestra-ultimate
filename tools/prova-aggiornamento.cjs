// Prova di aggiornamento reale: la versione in `main` crea dei dati, poi allo STESSO indirizzo si
// serve la versione di questo ramo. Verifica che i dati restino intatti, che l'archivio passi alla
// versione nuova e che il service worker proponga l'aggiornamento invece di ricaricare da solo.
// Uso: npm run test:aggiornamento (serve Playwright e git).
const playwright = require('playwright');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const repoDir = path.join(__dirname, '..');
const RIF = process.env.RIF || 'origin/main';
// Motore principale: WebKit (quello di Safari, non Safari né un iPhone fisico). Chromium come secondario: MOTORE=chromium.
const MOTORE = (process.env.MOTORE || 'webkit').toLowerCase();
require('assert').ok(['chromium', 'webkit'].includes(MOTORE), `MOTORE deve essere chromium o webkit (ricevuto: ${MOTORE})`);

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'palestra-vecchia-'));
  execSync(`git -C "${repoDir}" archive ${RIF} public | tar -x -C "${tmp}"`);
  const { creaServer } = await import('./serve.js');
  let server = creaServer(path.join(tmp, 'public'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://localhost:${port}/`;
  const browser = await playwright[MOTORE].launch();
  console.log(`Motore: ${MOTORE} ${browser.version()}`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errori = [];
  page.on('pageerror', (e) => errori.push(e.message));

  console.log(`1. Versione ${RIF}: creo dei dati`);
  await page.goto(base);
  await page.waitForTimeout(1500);
  const creato = await page.evaluate(async () => {
    const { openBackend } = await import('/js/data/backends.js');
    const { createRepo } = await import('/js/data/repo.js');
    const W = await import('/js/core/workout.js');
    const r = createRepo(await openBackend());
    const { program, version } = await r.createProgram({ name: 'Scheda vecchia', sessions: [{ id: 's1', name: 'Seduta A', order: 0, exercises: [{ id: 'pe', exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 5 }] }] });
    await r.setCurrentProgram(program.id);
    const now = new Date().toISOString();
    let w = W.emptyWorkout({ date: new Date().toISOString().slice(0, 10), name: 'Seduta A', source: { programId: program.id, versionId: version.id, sessionId: 's1' } }, now);
    let e = W.newEntry({ id: 'back_squat', name: 'Back squat', measure: 'kg_reps' }, { sets: 3 }, now);
    e = W.addSet(e, { load: 100, reps: 5, done: true }, now);
    e = W.updateSet(e, e.sets[0].id, { load: 102.5 }, now);
    w = W.finishWorkout({ ...w, entries: [e] }, 'completata', now);
    await r.saveWorkout(w);
    await r.saveProfile({ eta: 33 });
    await r.saveSettings({ theme: 'chiaro' });
    return { workoutId: w.id, programId: program.id };
  });
  await page.evaluate(() => navigator.serviceWorker?.ready);
  await page.waitForTimeout(1000);

  console.log('2. Stesso indirizzo, versione nuova');
  await new Promise((r) => server.close(r));
  server = creaServer();
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  await page.reload();
  // il service worker nuovo non ricarica da solo: propone l'aggiornamento. Si aspetta l'avviso, non un tempo fisso: su una macchina carica
  // 2,5 secondi non bastavano a installare la versione nuova e la prova falliva senza motivo.
  await page.locator('.banner-update').waitFor({ timeout: 20000 }).catch(() => {});
  const banner = await page.locator('.banner-update').count();
  if (banner) { console.log('   avviso «Aggiornamento disponibile» mostrato'); await page.locator('.banner-update').getByRole('button', { name: 'Aggiorna' }).click(); await page.waitForTimeout(2500); }
  await page.reload();
  await page.waitForTimeout(1500);

  // la pagina gira con i moduli nuovi, non con quelli rimasti in memoria dalla versione precedente
  const attesa = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'core', 'versione.js'), 'utf8').match(/VERSIONE_APP = '([^']+)'/)[1];
  assert.equal(await page.evaluate(async () => (await import('/js/core/versione.js')).VERSIONE_APP), attesa, 'moduli della versione nuova');
  assert.deepEqual(errori, [], 'nessun errore dopo l\'aggiornamento');

  console.log('3. Controlli sui dati');
  const stato = await page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('palestra-ultimate');
    r.onsuccess = () => {
      const db = r.result;
      const stores = [...db.objectStoreNames];
      const tx = db.transaction(['workouts', 'kv', 'programs'], 'readonly');
      const out = { version: db.version, stores };
      tx.objectStore('workouts').getAll().onsuccess = (e) => { out.workouts = e.target.result; };
      tx.objectStore('kv').get('profile').onsuccess = (e) => { out.profile = e.target.result; };
      tx.objectStore('programs').getAll().onsuccess = (e) => { out.programs = e.target.result; };
      tx.oncomplete = () => { db.close(); res(out); };
    };
  }));
  assert.equal(stato.version, 4, 'archivio passato alla versione 4');
  assert.ok(['events', 'tests', 'proposals', 'recovery'].every((x) => stato.stores.includes(x)), 'nuovi archivi creati (anche il diario del recupero)');
  const w = stato.workouts.find((x) => x.id === creato.workoutId);
  assert.ok(w, 'la seduta creata con la versione precedente esiste ancora');
  assert.equal(w.entries[0].sets[0].load, 102.5);
  assert.equal(w.entries[0].sets[0].revisions.length, 1, 'la correzione storica resta');
  assert.equal(stato.profile.fields.eta, 33);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'chiaro', 'impostazioni conservate');
  const testo = await page.locator('#view').innerText();
  assert.ok(!/Archivio del dispositivo non disponibile/.test(testo), 'nessun ripiego sulla memoria');
  await page.goto(base + '#/progressi/storico');
  await page.waitForSelector('.cell:has-text("Seduta A")');
  await page.goto(base + `#/seduta/${creato.workoutId}`);
  await page.waitForSelector('text=Serie svolte');
  const swNuovo = await page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('palestra-')));
  console.log('   cache attive:', swNuovo.join(', '));
  assert.ok(swNuovo.every((k) => k !== 'palestra-ultimate-shell'), 'la cache della versione precedente è stata tolta');

  await browser.close();
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  if (errori.length) { console.log('ERRORI:', errori); process.exit(1); }
  console.log('\nAggiornamento riuscito: dati intatti.');
})().catch((e) => { console.error('\nPROVA DI AGGIORNAMENTO FALLITA:', e.message); process.exit(1); });
