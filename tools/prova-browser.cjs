// Prova completa nel browser (Playwright) su schermo da telefono, con i flussi reali dell'app.
// Uso: npm run test:browser (WebKit, motore principale) oppure npm run test:browser:chromium (secondario) — la stessa prova per i due
// motori, con risultati separati. Screenshot nella cartella indicata da SHOTS (predefinita: ./prova-schermate, ./prova-schermate/chromium).
// WebKit di Playwright è il motore di Safari, non Safari: non è una prova su iPhone fisico.
const playwright = require('playwright');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

const MOTORE = (process.env.MOTORE || 'webkit').toLowerCase(); // motore principale: WebKit; Chromium è secondario (MOTORE=chromium)
assert.ok(['chromium', 'webkit'].includes(MOTORE), `MOTORE deve essere chromium o webkit (ricevuto: ${MOTORE})`);
const SHOTS = process.env.SHOTS || path.join(__dirname, '..', 'prova-schermate', MOTORE === 'webkit' ? '' : MOTORE);
fs.mkdirSync(SHOTS, { recursive: true });
const problemi = [];
const nota = (m) => { problemi.push(m); console.log('  ! ' + m); };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const giorno = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

const { controlloLayout, controlloSpazi, controlloBarre, controlloModuli } = require('./controlli-layout.cjs').creaControlli(nota);

(async () => {
  const { creaServer } = await import('./serve.js');
  const server = creaServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await playwright[MOTORE].launch();
  console.log(`Motore: ${MOTORE} ${browser.version()}`);
  // WebKit non ammette i permessi «clipboard-*» di Playwright: lì il contenuto degli appunti non si legge (si controlla solo l'avviso di copia)
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true, locale: 'it-IT', ...(MOTORE === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) });
  const page = await ctx.newPage();
  const errori = [];
  // gli errori della console dicono in quale sezione della prova sono comparsi
  let sezione = '';
  const stampa = console.log.bind(console);
  console.log = (...a) => { const t = String(a[0]); if (/^\d+[a-z]?\. /.test(t)) sezione = t.slice(0, 40); stampa(...a); };
  page.on('pageerror', (e) => errori.push(`pageerror [${sezione}]: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errori.push(`console [${sezione}]: ${m.text()}`); });
  const shot = async (nome) => { await page.waitForTimeout(300); await page.waitForFunction(() => document.getAnimations().filter((x) => x.playState === 'running' && !(x instanceof CSSTransition) && x.effect?.getTiming?.().iterations !== Infinity).length === 0, null, { timeout: 3000 }).catch(() => {}); await page.screenshot({ path: path.join(SHOTS, nome + '.png') }); await controlloLayout(page, nome); };
  const btn = (name, o = {}) => page.getByRole('button', { name, ...o }).first();
  // attende la fine delle animazioni finite (le entrate dei pannelli e delle schermate), non di quelle continue
  const fermo = () => page.waitForFunction(() => document.getAnimations().filter((x) => x.playState === 'running' && !(x instanceof CSSTransition) && x.effect?.getTiming?.().iterations !== Infinity).length === 0, null, { timeout: 3000 });
  const sheet = () => page.locator('.sheet');
  // editor scheda: spostare e togliere un esercizio si fa dal suo pannello (nella riga resta solo il testo)
  const apriEsercizio = async (nome) => { await page.locator(`.cell:has-text("${nome}") button[aria-label^="Modifica"]`).click(); await page.waitForSelector('.sheet .sheet-bar'); };
  const spostaEsercizio = async (nome, verso) => { await apriEsercizio(nome); await sheet().locator(`button[aria-label="${verso}"]`).click(); await page.waitForSelector('.sheet', { state: 'detached' }); };
  const statoSposta = async (nome, verso) => { await apriEsercizio(nome); const d = await sheet().locator(`button[aria-label="${verso}"]`).isDisabled(); await sheet().getByRole('button', { name: 'Fine' }).click(); await page.waitForSelector('.sheet', { state: 'detached' }); return d; };
  // azioni rare della seduta: stanno nel menu «⋯» in alto (annullare, cambiare data o esito, riaprire)
  const dalMenuSeduta = async (voce) => { await page.getByRole('button', { name: 'Altre azioni della seduta' }).click(); await sheet().locator('button.cell', { hasText: voce }).click(); };
  const vai = async (h) => { await page.goto(base + '#/' + h); await page.waitForTimeout(250); };

  console.log('1. Primo avvio');
  await page.goto(base);
  await page.waitForSelector('text=Benvenuto');
  await shot('01-oggi-vuoto');

  console.log('2. Scheda con giorni previsti');
  await vai('schede/nuova');
  await page.getByLabel('Nome della scheda').fill('Prova forza');
  for (const [cerca, nome] of [['goblet', 'Goblet squat'], ['plank laterale', 'Plank laterale']]) {
    await btn('Aggiungi esercizio').click();
    await page.getByLabel('Cerca esercizio').fill(cerca);
    await sheet().locator('.rowmain', { hasText: nome }).first().click();
    await page.waitForSelector(`.sheet .sheet-bar .ttl:text("${nome}")`);
    if (nome === 'Goblet squat') await shot('02-prescrizione');
    await sheet().getByRole('button', { name: 'Fine' }).click();
  }
  for (const g of ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica']) await page.getByRole('button', { name: g, exact: true }).click();
  await shot('03-editor-scheda');
  await btn('Salva', { exact: true }).click();
  await page.waitForSelector('text=Scheda attuale');
  await shot('04-scheda-dettaglio');

  console.log('3. Seduta prevista oggi: inserimento rapido, timer, chiusura');
  await vai('oggi');
  await page.waitForSelector('text=Seduta di oggi'); // scheda in evidenza con la seduta prevista
  await shot('05-oggi-con-scheda');
  await btn('Inizia la seduta').click();
  await page.waitForSelector('.panel');
  await shot('06-seduta-serie-attiva');
  // come un utente vero: scrive il carico e passa alle ripetizioni (senza Tab), poi tocca «Fatta»
  await page.getByLabel('carico (kg)').fill('20');
  await page.getByLabel('ripetizioni (ripetizioni)').click();
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'ripetizioni (ripetizioni)', 'il fuoco deve restare sul campo toccato');
  await page.getByLabel('ripetizioni (ripetizioni)').fill('8');
  await page.locator('.rpe-toggle').click(); // nei comandi fissi in basso la fatica sta dietro un tocco
  await btn('7', { exact: true }).click();
  await page.getByLabel('carico (kg)').fill('20');
  await btn('Fatta', { exact: true }).click();
  await page.waitForSelector('.setrow.done');
  assert.match(await page.locator('.setrow.done').first().textContent(), /8 rip · 20 kg/, 'il valore scritto subito prima di «Fatta» va salvato');
  // timer di recupero partito da solo
  await page.waitForSelector('.restpill');
  const t1 = await page.locator('.restpill .time').textContent();
  await btn('Aggiungi 15 secondi').click();
  const t2 = await page.locator('.restpill .time').textContent();
  const sec = (t) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
  assert.ok(sec(t2) > sec(t1), `+15 s deve allungare il recupero (${t1} → ${t2})`);
  await shot('07-timer-recupero');
  await btn('Chiudi il timer').click();
  // «Copia» compare solo quando cambierebbe qualcosa: si cambia il carico e si riportano i valori della serie precedente
  assert.equal(await btn('Copia precedente', { exact: true }).count(), 0, 'con gli stessi valori della serie precedente «Copia» non serve');
  await btn('Aumenta carico').click();
  await btn('Copia precedente', { exact: true }).click();
  assert.equal(await page.getByLabel('carico (kg)').inputValue(), '20', 'Copia precedente deve riportare 20 kg');
  await btn('Fatta', { exact: true }).click();
  await page.getByLabel('carico (kg)').fill('22,5'); await page.getByLabel('carico (kg)').press('Tab');
  await btn('Aumenta carico').click();
  assert.equal(await page.getByLabel('carico (kg)').inputValue(), '24,5', 'goblet squat: il passo di manubri e kettlebell è 2 kg, con la virgola');
  await btn('Fatta', { exact: true }).click();
  await page.getByLabel('durata (secondi)').fill('30'); await page.getByLabel('durata (secondi)').press('Tab');
  // lavoro unilaterale: una serie comprende Dx e Sx insieme, con un solo «Fatta» (niente scelta del lato)
  assert.match(await page.locator('.panel .head').first().textContent(), /Serie 1 di 3.*Dx e Sx/, 'la serie unilaterale dice che comprende Dx e Sx');
  assert.equal(await page.locator('.panel .head .chip').count(), 0, 'nessuna scelta del lato: la serie ha entrambi i lati');
  await btn('Fatta', { exact: true }).click();
  assert.equal(await page.locator('.setrow.done', { hasText: 'Dx e Sx' }).count(), 1, `una sola riga svolta per Dx e Sx insieme (righe svolte: ${JSON.stringify(await page.locator('.setrow.done').allTextContents())})`);
  assert.match(await page.locator('.sessionbar .meta').innerText(), /\b4\/6 serie/, '3 serie bilaterali + 1 serie unilaterale (Dx e Sx) su 6 previste');
  await shot('08-seduta-unilaterale');
  await page.locator('.sessionbar').getByRole('button', { name: 'Termina' }).click();
  await page.waitForSelector('.sheet .ttl:text("Com\'è andata?")');
  await sheet().getByRole('group', { name: /Sforzo della seduta/ }).getByRole('button', { name: '7', exact: true }).click();
  await shot('09-termina-seduta');
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForSelector('text=Serie svolte');
  assert.match(await page.locator('.sessionbar .status').textContent(), /Parziale/, 'Con 4 serie su 6 lo stato suggerito è parziale');
  assert.equal(await page.locator('.restpill').count(), 0, 'nessun timer a seduta chiusa');
  await shot('10-seduta-conclusa');

  console.log('4. Torneo e suggerimento motivato');
  await vai(`attivita/nuova?tipo=torneo&data=${giorno(2)}`);
  await page.locator('label.field', { hasText: 'Nome' }).locator('input').fill('Coppa di prova');
  await page.locator('label.field', { hasText: 'Al (facoltativo)' }).locator('input').fill(giorno(3));
  await page.getByLabel('Partite previste', { exact: true }).fill('6');
  // la fine non può precedere l'inizio: spostando l'inizio, la fine lo segue; una fine anteriore è segnalata subito
  const dal = page.locator('label.field', { hasText: 'Dal' }).locator('input'); const al = page.locator('label.field', { hasText: 'Al (facoltativo)' }).locator('input');
  await dal.fill(giorno(10));
  assert.equal(await al.inputValue(), giorno(11), 'spostando l\'inizio la fine lo segue');
  assert.equal(await al.getAttribute('min'), giorno(10), 'il minimo della fine segue l\'inizio');
  await al.fill(giorno(5));
  assert.equal(await page.locator('.notice.danger').count(), 1, 'una fine prima dell\'inizio va segnalata subito');
  await dal.fill(giorno(2)); await al.fill(giorno(3));
  assert.equal(await page.locator('.notice.danger').count(), 0, 'il segnale sparisce quando le date tornano in ordine');
  // campo a fuoco e poi lasciato: il documento non deve essere scorso e la barra deve restare in fondo
  await page.locator('label.field', { hasText: 'Note' }).locator('textarea').focus();
  await page.evaluate(() => window.scrollTo(0, 300)); await page.locator('label.field', { hasText: 'Note' }).locator('textarea').blur(); await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => document.scrollingElement.scrollTop), 0, 'il documento non deve restare scorso');
  await shot('11-nuovo-torneo');
  await btn('Salva', { exact: true }).click();
  await page.waitForSelector('h1:text("Coppa di prova")');
  await shot('12-torneo');
  await vai('oggi');
  await page.waitForSelector('text=Coppa di prova tra 2 giorni');
  const testo = await page.locator('.hint', { hasText: 'Coppa di prova' }).textContent();
  // dalla 0.65 non è più un consiglio generico: una proposta pronta, che si apre e si applica solo con un tocco (core/orizzonte.js)
  assert.match(testo, /Vedi e applica/, 'il suggerimento porta a una proposta da guardare prima di applicarla');
  assert.ok(!/vietat|niente palestra|non fare/i.test(testo), 'niente regole rigide');
  await page.locator('.hint', { hasText: 'Coppa di prova' }).getByRole('button', { name: 'Perché?' }).click();
  await page.waitForSelector('text=/Incertezza: (media|alta)/');
  await shot('13-oggi-suggerimento');

  console.log('5. Allenamento di Ultimate svolto con carico');
  await vai(`attivita/nuova?tipo=ultimate&data=${giorno(0)}`);
  // un solo passo: «Già svolta» è acceso per oggi, durata e sforzo si scrivono nello stesso modulo
  assert.ok(await page.getByRole('switch', { name: 'Già svolta' }).isChecked(), 'per un giorno già arrivato l\'attività si registra subito');
  await page.getByLabel('Durata in minuti').fill('85'); await page.getByRole('button', { name: 'Aumenta: Durata (min)' }).click(); // si scrive o si cambia con «+»
  assert.equal(await page.getByLabel('Durata in minuti').inputValue(), '90', '«+» aggiunge 5 minuti a ciò che si è scritto');
  await page.getByRole('group', { name: /Sforzo/ }).getByRole('button', { name: '7', exact: true }).click();
  await btn('Salva', { exact: true }).click();
  await page.waitForSelector('h2:text("Com\'è andata")');
  assert.ok(await page.locator('.mid', { hasText: '630' }).count(), 'carico 90 × 7 = 630');

  console.log('6. Seduta prevista domani: saltata, poi annullato l\'esito');
  await vai(`calendario/giorno/${giorno(1)}`);
  await page.locator('.cell', { hasText: 'Seduta A' }).first().click();
  await sheet().locator('.cell', { hasText: 'Goblet squat' }).waitFor(); // il pannello della seduta prevista mostra i suoi esercizi
  await sheet().getByRole('button', { name: 'Salta questa seduta' }).click();
  await sheet().getByRole('button', { name: 'Impegni' }).click();
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForSelector('.cell .status.saltata');
  await page.locator('.toast').getByRole('button', { name: 'Annulla' }).click();
  await page.waitForSelector('.cell .status.programmata');
  console.log('   saltata e ripristinata con «Annulla»');

  console.log('7. Calendario mese e settimana');
  await vai('calendario');
  await page.waitForSelector('.cal');
  await shot('14-calendario');
  await vai('calendario/settimana/' + giorno(0));
  await page.waitForSelector('.week');
  await shot('15-calendario-settimana');

  console.log('8. Test atletici');
  await vai('progressi/test');
  await btn('Registra un risultato').click();
  // il campo «Risultato» ha il fuoco automatico: WebKit può applicarlo in ritardo, al primo disegno, e riportare lì il cursore
  // mentre la prova scrive già il protocollo (i due testi finivano nello stesso campo). Si aspetta che il pannello sia disegnato.
  await fermo();
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await sheet().locator('label.field', { hasText: 'Risultato' }).locator('input').fill('40,5');
  await sheet().locator('label.field', { hasText: 'Protocollo' }).locator('input').fill('mani sui fianchi, 3 prove');
  assert.equal(await sheet().locator('label.field', { hasText: 'Risultato' }).locator('input').inputValue(), '40,5', 'il risultato resta nel suo campo');
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForTimeout(500);
  await page.waitForSelector('.cell:has-text("CMJ")');
  // la lista si ridisegna dopo il salvataggio: si aspetta il risultato appena scritto (con la macchina lenta 500 ms non bastano)
  await page.locator('.cell', { hasText: '40,5 cm' }).first().waitFor({ timeout: 20000 });
  assert.match(await page.locator('.cell', { hasText: 'CMJ' }).first().textContent(), /40,5 cm/);
  await shot('16-test');

  // ripetizioni massime a corpo libero: nessun limite a 10 (trazioni, 12 ripetizioni)
  await vai('progressi/test');
  await btn('Registra un risultato').click();
  await sheet().getByRole('combobox', { name: 'Test', exact: true }).selectOption({ label: 'Ripetizioni massime (a corpo libero)' });
  await sheet().locator('.field', { hasText: 'Esercizio' }).getByRole('button').click();
  await page.getByLabel('Cerca esercizio').fill('trazioni');
  await page.locator('.sheet .rowmain', { hasText: 'Trazioni alla sbarra' }).first().click();
  await page.waitForSelector('.sheet .ttl:text("Nuovo risultato")');
  await sheet().locator('label.field', { hasText: 'Risultato' }).locator('input').fill('12');
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForSelector('.cell:has-text("Rip. massime")');
  assert.match(await page.locator('.cell', { hasText: 'Rip. massime' }).first().textContent(), /12 rip/);
  // peso corporeo automatico: trazioni senza carico indicato = peso del profilo
  await page.evaluate(async () => {
    const { openBackend } = await import('/js/data/backends.js');
    const { createRepo } = await import('/js/data/repo.js');
    await createRepo(await openBackend()).saveProfile({ pesoKg: 76 });
  });
  await vai('oggi');
  await page.getByRole('button', { name: 'Aggiungi: seduta o attività' }).click();
  await sheet().getByRole('button', { name: 'Seduta libera in palestra' }).click();
  await page.waitForSelector('.sessionbar');
  await btn('Aggiungi esercizio').click();
  await page.getByLabel('Cerca esercizio').fill('trazioni');
  await page.locator('.sheet .rowmain', { hasText: 'Trazioni alla sbarra' }).first().click();
  await page.waitForSelector('.panel');
  await page.waitForSelector('text=Se lasci vuoto vale il tuo peso corporeo (76 kg)');
  await page.getByLabel('ripetizioni (ripetizioni)').fill('12');
  await btn('Fatta', { exact: true }).click();
  await page.waitForSelector('.setrow.done');
  assert.match(await page.locator('.setrow.done').first().textContent(), /12 rip · 76 kg \(corpo\)/, 'peso corporeo inserito in automatico');
  // con una zavorra, il carico scritto vale così com'è
  await page.locator('.setrow:not(.done)').first().click();
  await page.getByLabel('carico (kg)').fill('86');
  await page.getByLabel('ripetizioni (ripetizioni)').fill('8');
  await btn('Fatta', { exact: true }).click();
  assert.match(await page.locator('.setrow.done').nth(1).textContent(), /8 rip · 86 kg/);
  await page.locator('.sessionbar').getByRole('button', { name: 'Termina' }).click();
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForSelector('text=Serie svolte');
  // serie a corpo libero con 12 ripetizioni in una seduta: compare tra i record
  await page.evaluate(async () => {
    const { openBackend } = await import('/js/data/backends.js');
    const { createRepo } = await import('/js/data/repo.js');
    const W = await import('/js/core/workout.js');
    const r = createRepo(await openBackend());
    const now = new Date().toISOString();
    let w = W.emptyWorkout({ date: new Date().toISOString().slice(0, 10), name: 'Trazioni' }, now);
    let e = W.newEntry({ id: 'pull_up', name: 'Trazioni alla sbarra', measure: 'kg_reps' }, null, now);
    e = W.addSet(e, { load: 0, reps: 12, done: true }, now);
    await r.saveWorkout(W.finishWorkout({ ...w, entries: [e] }, 'completata', now));
    // altre due sedute in giorni diversi: con tre misurazioni compare l'andamento
    for (const [giorni, reps] of [[1, 10], [2, 11]]) {
      const d = new Date(Date.now() - giorni * 864e5).toISOString().slice(0, 10);
      let w2 = W.emptyWorkout({ date: d, name: 'Trazioni' }, now);
      let e2 = W.newEntry({ id: 'pull_up', name: 'Trazioni alla sbarra', measure: 'kg_reps' }, null, now);
      e2 = W.addSet(e2, { load: 0, reps, done: true }, now);
      await r.saveWorkout(W.finishWorkout({ ...w2, entries: [e2] }, 'completata', now));
    }
  });
  await vai('progressi/esercizio/pull_up');
  await page.waitForSelector('text=Più ripetizioni');
  assert.ok(await page.locator('.card:has-text("Più ripetizioni") .mid:text-is("12")').count(), 'record di 12 ripetizioni visibile');
  // un grafico alla volta, scelto con il selettore: parte da quello con dati (ripetizioni a corpo libero)
  assert.ok(await page.locator('text=Ripetizioni a corpo libero').count(), 'grafico delle ripetizioni a corpo libero');
  await page.getByRole('group', { name: 'Che cosa mostrare' }).getByRole('button', { name: 'Carico', exact: true }).click();
  assert.ok(await page.locator('text=/Carico (totale )?più alto per seduta/').count(), 'con una zavorra registrata (86 kg) compare il grafico del carico (carico totale, perché le trazioni usano il peso corporeo)');
  await page.getByRole('group', { name: 'Che cosa mostrare' }).getByRole('button', { name: 'Ripetizioni', exact: true }).click();
  await shot('18b-trazioni');
  assert.ok(await page.evaluate(() => getComputedStyle(document.body).touchAction === 'manipulation'), 'doppio tocco senza zoom');

  console.log('9. Progressi e storico');
  await vai('progressi');
  await page.waitForSelector('text=Presenza');
  await shot('17-progressi');
  await vai('progressi/esercizio/goblet_squat');
  await page.waitForSelector('text=Carico massimo');
  assert.ok(await page.locator('text=Massimale stimato').count(), 'la stima e1RM è etichettata');
  assert.ok(await page.locator('text=Servono almeno 3 sedute').count(), 'con una sola seduta niente andamento');
  await shot('18-progressi-esercizio');
  await vai('progressi/storico');
  await page.waitForSelector('.cell:has-text("Allenamento di Ultimate")');
  assert.equal(await page.locator('.cell:has-text("Coppa di prova")').count(), 0, 'lo storico non mostra le gare future');
  await shot('19-storico');
  await vai('esercizi/back_squat');
  await page.waitForSelector('a.cell:has-text("Tecnica del back squat")'); // video curato, con canale e data di verifica
  assert.ok(await page.locator('a.cell:has-text("Squat University")').count() && await page.locator('a.cell:has-text("verificato il")').count(), 'il video curato mostra canale e data di verifica');
  await page.waitForSelector('text=Cerca altri video');
  // mappa dei muscoli (0.41.0): sagoma davanti e dietro, diretti e indiretti scritti anche a parole
  assert.equal(await page.locator('.mappa-blocco .mm-svg').count(), 2, 'la pagina dell\'esercizio mostra la mappa davanti e dietro');
  assert.ok(await page.locator('.mm-voce:has-text("Diretti: Quadricipiti, Glutei")').count(), 'la mappa dice a parole i muscoli diretti');
  assert.ok(await page.locator('.mappa-blocco .mm-m.mm-l3').count() > 0 && await page.locator('.mappa-blocco .mm-m.mm-ind').count() > 0, 'diretti pieni e indiretti tratteggiati');
  await shot('20-esercizio');
  await vai('esercizi/sled_push');
  await page.waitForSelector('text=Cerca su YouTube'); // nessun video curato: resta la ricerca di ripiego
  assert.equal(await page.locator('.mappa-blocco').count(), 0, 'il condizionamento non ha la mappa dei muscoli');
  await vai('profilo');
  await page.waitForSelector('.cell:has-text("Versione")');
  const ver = fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8').match(/"version": "([^"]+)"/)[1];
  assert.ok(await page.locator(`.cell:has-text("Versione") .v:text-is("${ver}")`).count(), `Profilo mostra la versione ${ver}`);
  await page.locator('button.cell', { hasText: 'Dettagli tecnici' }).click(); // chiusi finché non servono
  await page.waitForFunction(() => {
    const c = [...document.querySelectorAll('.cell')].find((x) => x.textContent.includes('Identificativo'));
    return /^[0-9a-f]{12}$|non disponibile/.test(c?.querySelector('.num')?.textContent || '');
  });
  await shot('21-profilo');
  await vai('profilo/dati'); await shot('22-profilo-dati'); await controlloModuli(page, '22-profilo-dati');
  assert.equal(await page.locator('a.cell').count(), 6, 'Dati atleta è un indice di sei sezioni');
  await page.locator('a.cell:has-text("Dati di base")').click();
  await page.waitForSelector('h1:text-is("Dati di base")');
  await shot('22b-profilo-sezione'); await controlloModuli(page, '22b-profilo-sezione');
  // un valore con unità: niente segnaposto doppio e il salvataggio riporta all'indice dei dati atleta
  await page.getByLabel(/Età/).fill('19');
  await page.getByRole('button', { name: 'Salva', exact: true }).first().click();
  await page.waitForSelector('h1:text-is("Dati atleta")');
  assert.ok(await page.locator('a.cell:has-text("Dati di base"):has-text("compilati")').count(), 'l\'indice dice quanti campi sono compilati');
  await vai('profilo/dati/0');
  assert.equal(await page.getByLabel(/Età/).inputValue(), '19', 'il valore del profilo è stato salvato');
  await vai('profilo/impostazioni'); await shot('23-impostazioni');

  console.log('9b. Modifica, cancellazione e recupero');
  // attività eliminata e recuperata con «Annulla»
  await vai(`calendario/giorno/${giorno(2)}`);
  await page.locator('a.cell', { hasText: 'Coppa di prova' }).first().click();
  await page.waitForSelector('h1:text("Coppa di prova")');
  await btn('Altre azioni').click();
  await sheet().locator('button.cell', { hasText: 'Elimina' }).click();
  await sheet().getByRole('button', { name: 'Elimina' }).click();
  await page.waitForSelector('.toast');
  await page.locator('.toast').getByRole('button', { name: 'Annulla' }).click();
  await page.waitForSelector('h1:text("Coppa di prova")');
  assert.equal(await page.locator('text=Questa attività è stata eliminata').count(), 0, 'attività recuperata');
  // risultato di un test eliminato e recuperato
  await vai('progressi/test');
  await page.locator('a.cell', { hasText: 'CMJ' }).first().click();
  await page.waitForSelector('text=Risultati');
  await page.locator('.cell', { hasText: '40,5 cm' }).last().click();
  await sheet().locator('button.cell', { hasText: 'Elimina' }).click();
  await sheet().getByRole('button', { name: 'Elimina' }).click();
  await page.waitForSelector('.toast');
  await page.locator('.toast').getByRole('button', { name: 'Annulla' }).click();
  await vai('progressi/test');
  await page.locator('.cell', { hasText: '40,5 cm' }).first().waitFor({ timeout: 20000 });
  // seduta annullata e ripristinata, cambio data, riapertura rifiutata con un'altra in corso
  await vai('progressi/storico');
  await page.locator('a.cell[href^="#/seduta/"]:has(.status.parziale)').first().click();
  await page.waitForSelector('.sessionbar .status.parziale');
  const urlSeduta = page.url();
  await dalMenuSeduta('Annulla questa seduta');
  await sheet().getByRole('button', { name: 'Annulla la seduta' }).click();
  await page.waitForSelector('.sessionbar .status.annullata');
  await btn('Ripristina la seduta').click();
  await page.waitForSelector('.sessionbar .status.parziale');
  await dalMenuSeduta('Cambia data');
  await sheet().locator('input[type=date]').fill(giorno(-1));
  await sheet().getByRole('button', { name: 'Fine' }).click();
  await page.waitForSelector('.toast:has-text("Data aggiornata")');
  await vai('oggi');
  await page.getByRole('button', { name: 'Aggiungi: seduta o attività' }).click();
  await sheet().getByRole('button', { name: 'Seduta libera in palestra' }).click();
  await page.waitForSelector('.sessionbar .status, .sessionbar button:has-text("Termina")');
  const urlLibera = page.url();
  await page.goto(urlSeduta); await page.waitForTimeout(300);
  await dalMenuSeduta('Riapri per continuare');
  await page.waitForSelector('.toast:has-text("già una seduta in corso")');
  assert.ok(await page.locator('.sessionbar .status.parziale').count(), 'la seduta resta chiusa');
  // con una seduta già in corso: riprendere, chiuderla e iniziare, oppure tenerle aperte tutte e due
  await vai('oggi');
  await page.getByRole('button', { name: 'Aggiungi: seduta o attività' }).click();
  await sheet().getByRole('button', { name: 'Seduta libera in palestra' }).click();
  await page.waitForSelector('.sheet .ttl:text-is("Hai già una seduta in corso")');
  assert.ok(await page.getByRole('button', { name: 'Riprendi quella' }).count() && await page.getByRole('button', { name: 'Tienile aperte tutte e due' }).count(), 'le tre scelte: riprendi, chiudi e inizia, tieni aperte');
  await page.getByRole('button', { name: /Chiudi quella \(non svolta\) e inizia/ }).click();
  await page.waitForSelector('.sessionbar');
  const urlNuova = page.url();
  assert.notEqual(urlNuova, urlLibera, 'è nata una seduta nuova');
  await dalMenuSeduta('Annulla questa seduta');
  await sheet().getByRole('button', { name: 'Annulla la seduta' }).click();
  await page.waitForSelector('.sessionbar .status.annullata');
  await page.goto(urlLibera); await page.waitForTimeout(300);
  assert.ok(await page.locator('.sessionbar .status.saltata').count(), 'la vecchia seduta, senza serie, è stata chiusa come non svolta');
  await dalMenuSeduta('Annulla questa seduta');
  await sheet().getByRole('button', { name: 'Annulla la seduta' }).click();
  await page.waitForSelector('.sessionbar .status.annullata');
  console.log('   eliminazioni annullabili, ripristino, cambio data e riapertura protetta: ok');

  console.log('9c. Chiedi a Claude: richiesta, risposta, revisione, approvazione, rifiuto');
  await page.evaluate(async () => {
    const { openBackend } = await import('/js/data/backends.js');
    const { createRepo } = await import('/js/data/repo.js');
    await createRepo(await openBackend()).saveProfile({ nome: 'Nome Prova', esperienzaPalestra: '1–3 anni', giorniSettimana: 3, minutiSeduta: 60, faseStagione: 'In stagione', obiettivi: 'Potenza', attrezzatura: ['manubri', 'box', 'corpo-libero', 'sbarra'], limitazioni: 'nessuna', note: 'nota privata' });
  });
  const contaSedute = () => page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return JSON.stringify(await createRepo(await openBackend()).listWorkouts()); });
  const sedutePrima = await contaSedute();
  // con una scheda già presente i modi di crearne un'altra stanno in un solo menu, il «+» in alto
  await vai('schede'); await page.waitForSelector('.nav button[aria-label="Nuova scheda"]'); await shot('29-schede-con-claude');
  assert.equal(await page.locator('a.cell:has-text("Chiedi una scheda a Claude")').count(), 0, 'le tre righe grandi non si ripetono a ogni visita');
  await page.locator('.nav button[aria-label="Nuova scheda"]').click(); // 0.42.0: solo il «+» in alto (la riga lo ripeteva)
  await sheet().getByRole('button', { name: /Chiedi a Claude/ }).click();
  await page.waitForSelector('text=Cosa viene copiato');
  await shot('30-chiedi-a-claude');
  await controlloModuli(page, '30-chiedi-a-claude');
  await page.locator('.cell', { hasText: 'Cosa viene copiato' }).click(); // una riga che si apre (0.36.0)
  await btn('Mostra il testo completo').click();
  const testoRichiesta = await page.getByLabel('Testo completo della richiesta').inputValue();
  assert.ok(!testoRichiesta.includes('Nome Prova'), 'il nome non viene mai copiato');
  assert.ok(!testoRichiesta.includes('nota privata'), 'le note libere non sono incluse di default');
  assert.ok(testoRichiesta.includes('"schemaVersion": 1') && testoRichiesta.includes('"allowedExercises"') && testoRichiesta.includes('Prova forza'), 'riepilogo con dati reali');
  assert.ok(testoRichiesta.includes('"limitazioni": "nessuna"'));
  assert.ok(testoRichiesta.includes('BASE METODOLOGICA') && testoRichiesta.includes('MB6 [coach]'), 'la base metodologica è inclusa di default');
  assert.ok(testoRichiesta.indexOf('BASE METODOLOGICA') < testoRichiesta.indexOf('DATI (JSON)'));
  // gli interruttori «Cosa includere» stanno in un pannello, aperto dalla riga «Cosa includi»
  const includi = async (nome) => { await btn(/Cosa includi/).click(); await sheet().getByRole('switch', { name: nome }).click(); await sheet().getByRole('button', { name: 'Fine' }).click(); await page.waitForSelector('.sheet', { state: 'detached' }); };
  assert.ok(await page.locator('.sec:has-text("2. Incolla la risposta"):not(.attivo)').count(), 'il passo 2 si evidenzia dopo la copia');
  await btn('Copia la richiesta').click();
  await page.waitForSelector('.toast:has-text("Copiato")');
  assert.ok(await page.locator('.sec.attivo:has-text("2. Incolla la risposta")').count(), 'dopo la copia il passo 2 è evidente');
  if (MOTORE === 'chromium') assert.equal(await page.evaluate(() => navigator.clipboard.readText()), testoRichiesta, 'gli appunti contengono esattamente il testo mostrato');
  await includi('Test atletici');
  await page.waitForFunction(() => !document.querySelector('textarea[aria-label="Testo completo della richiesta"]').value.includes('"tests"'));
  await includi('Base metodologica');
  await page.waitForFunction(() => !document.querySelector('textarea[aria-label="Testo completo della richiesta"]').value.includes('BASE METODOLOGICA'));
  await includi('Base metodologica'); // si rimette
  await page.waitForFunction(() => document.querySelector('textarea[aria-label="Testo completo della richiesta"]').value.includes('MB19 ['));
  await includi('Limitazioni, infortuni e zone delicate');
  await page.waitForFunction(() => !document.querySelector('textarea[aria-label="Testo completo della richiesta"]').value.includes('"limitazioni"'));
  await shot('31-richiesta-mostrata');
  // risposte non valide: nulla viene importato
  const incolla = async (testo) => { await page.getByLabel('Risposta di Claude').fill(testo); await btn('Controlla la proposta').click(); };
  await incolla('Ecco la tua scheda, ma senza JSON');
  await page.waitForSelector('text=Non trovo un JSON valido');
  const piano = (extra = {}, conBase = true) => JSON.stringify({ type: 'plan', schemaVersion: 1, name: 'Blocco potenza in stagione', goal: 'Potenza con volume contenuto', rationale: 'Sei in stagione con un torneo in calendario: privilegio qualità esplosiva e un volume contenuto.',
    sessions: [
      { name: 'Seduta A', weekdays: [1], exercises: [
        { exerciseId: 'goblet_squat', sets: 4, repsMin: 5, repsMax: 6, rpe: 7, restSec: 150, rationale: 'Forza di base degli arti inferiori', progression: 'Aumenta il carico quando tutte le serie arrivano a 6', alternatives: ['reverse_lunge'], ...(conBase ? { basis: ['MB6', 'MB4'] } : {}) },
        { exerciseId: 'bird_dog', sets: 2, repsMin: 8, repsMax: 8, rationale: 'Controllo del tronco' }] },
      { name: 'Seduta C', weekdays: [4], exercises: [{ exerciseId: 'cmj', sets: 3, repsMin: 3, repsMax: 3, rationale: 'Potenza verticale con poche ripetizioni' }] }],
    assumptions: ['Hai il recupero completo tra le sedute'], uncertainties: [{ topic: 'Volume nella settimana di gara', level: 'alta', note: 'Dipende da come recuperi' }], missingData: ['Data esatta del torneo'], warnings: ['Se senti dolore, fermati'],
    changes: [{ what: 'Più serie di squat', why: 'Più stimolo di forza' }], ...extra });
  await incolla(piano({ sessions: [{ name: 'A', exercises: [{ exerciseId: 'esercizio_inventato', sets: 3, repsMin: 5, rationale: 'prova prova' }] }] }));
  await page.waitForSelector('text=esercizio sconosciuto');
  await incolla(piano({ uncertainties: [] }));
  await page.waitForSelector('text=uncertainties');
  assert.equal(await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('palestra-ultimate'); r.onsuccess = () => { const g = r.result.transaction('proposals').objectStore('proposals').getAll(); g.onsuccess = () => { r.result.close(); res(g.result.length); }; }; })), 0, 'una risposta non valida non crea nulla');
  await shot('32-risposta-non-valida');
  await incolla(JSON.stringify({ type: 'questions', schemaVersion: 1, questions: ['Quante settimane mancano al torneo?', 'Hai accesso a un bilanciere?'] }));
  await page.waitForSelector('text=Claude ha bisogno di chiarimenti');
  await shot('33-domande');
  // proposta valida (anche dentro un blocco di codice con testo attorno)
  await incolla('Ecco la proposta:\n```json\n' + piano() + '\n```\nBuon allenamento!');
  await page.waitForSelector('h1:text("Blocco potenza in stagione")');
  await page.waitForSelector('text=Controlli dell\'app');
  await page.waitForSelector('text=Cosa cambia rispetto a');
  await shot('34-revisione');
  await controlloModuli(page, '34-revisione');
  // barra in alto con titolo lungo e scorrimento: «indietro» e titolo compatto non si sovrappongono
  await page.locator('#view').evaluate((v) => { v.scrollTop = 900; });
  await page.waitForTimeout(400);
  const sovrapposti = await page.evaluate(() => { const a = document.querySelector('.nav .back')?.getBoundingClientRect(); const t = document.querySelector('.nav .ctitle')?.getBoundingClientRect(); return !!(a && t && t.width > 0 && a.right > t.left + 1); });
  assert.equal(sovrapposti, false, 'il pulsante indietro si sovrappone al titolo compatto');
  await page.locator('#view').evaluate((v) => { v.scrollTop = 0; });
  await page.waitForSelector('text=Su cosa si appoggia');
  assert.ok(await page.locator('.cell:has-text("MB6 · Dosaggi di riferimento della forza")').count(), 'punto della base citato');
  await page.locator('button.cell', { hasText: 'Goblet squat' }).first().click(); // nella scheda proposta (le righe del confronto non sono pulsanti)
  await page.waitForSelector('.sheet >> text=Perché questo esercizio');
  await shot('35-dettaglio-esercizio');
  assert.ok(await page.locator('.sheet >> text=Base metodologica').count(), 'il dettaglio dell\'esercizio mostra la base');
  await sheet().getByRole('button', { name: 'Chiudi' }).click();
  // fino all'approvazione la scheda non cambia
  assert.equal(await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const r = createRepo(await openBackend()); return (await r.listProgramsFull()).find((p) => p.isCurrent).versions.length; }), 1);
  await btn('Approva').click();
  await sheet().getByRole('button', { name: 'Approva' }).click();
  await page.waitForSelector('h1:text("Prova forza")');
  await btn('Storia').click(); // le versioni stanno nella vista «Storia»
  await page.waitForSelector('text=Versione 2 · attiva');
  assert.equal(await contaSedute(), sedutePrima, 'lo storico delle sedute è intatto dopo l\'approvazione');
  await shot('36-scheda-versione-ai');
  // seconda proposta: rifiutata, annullata, poi rifiutata davvero
  await vai('schede/claude');
  await incolla(piano({ name: 'Seconda proposta' }, false));
  await page.waitForSelector('h1:text("Seconda proposta")');
  await page.waitForSelector('text=non cita punti della base metodologica');
  await btn('Rifiuta').click();
  await page.waitForSelector('.toast:has-text("Proposta rifiutata")');
  await page.locator('.toast').getByRole('button', { name: 'Annulla' }).click();
  await page.waitForSelector('h1:text("Seconda proposta")');
  await page.waitForSelector('.status:has-text("Da rivedere")');
  await btn('Rifiuta').click();
  await page.waitForSelector('text=Le tue proposte');
  await page.waitForSelector('.cell:has-text("Seconda proposta") .status:has-text("Rifiutata")');
  await page.waitForSelector('.cell:has-text("Blocco potenza in stagione") .status:has-text("Approvata")');
  await shot('37-proposte-elenco');
  assert.equal((await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return (await createRepo(await openBackend()).listProgramsFull()).find((p) => p.isCurrent).versions.length; })), 2, 'il rifiuto non crea versioni');
  await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); await createRepo(await openBackend()).saveProfile({ nome: '', note: '' }); });

  console.log('10. Backup, azzeramento e ripristino');
  await vai('profilo/backup');
  await page.waitForSelector('text=Esporta backup completo');
  const lastBackup = () => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('palestra-ultimate'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('settings'); g.onsuccess = () => { r.result.close(); res(g.result?.lastBackupAt ?? null); }; }; }));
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
  await page.waitForSelector('text=Backup scaricato');
  const dati = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(dati.formato, 4);
  assert.ok(Array.isArray(dati.data.recovery), "il backup contiene il diario del recupero");
  assert.equal(dati.data.proposals.length, 2);
  assert.equal(dati.data.workouts.filter((w) => w.status !== 'annullata').length >= 1, true);
  assert.equal(dati.data.events.length, 2);
  assert.equal(dati.data.tests.length, 2);
  // l'app, vedendo cancellare il proprio archivio, si ricarica da sola (db.onversionchange): può farlo proprio mentre
  // questa chiamata risponde, e il contesto della pagina sparisce. È il comportamento previsto, non un errore.
  await page.evaluate(() => new Promise((res) => { const r = indexedDB.deleteDatabase('palestra-ultimate'); r.onsuccess = r.onerror = r.onblocked = () => res(); }))
    .catch((e) => { if (!/Execution context was destroyed|Target (page|closed)/.test(e.message)) throw e; });
  await page.waitForTimeout(1000);
  await vai('oggi'); await page.reload(); await page.waitForSelector('text=Benvenuto');
  await vai('profilo/backup');
  await page.setInputFiles('input[type=file]', file);
  await page.waitForSelector('.sheet .ttl:text("Ripristinare questo backup?")');
  await shot('24-ripristino');
  await btn('Sostituisci').click();
  await vai('progressi/storico'); await page.waitForSelector('.cell:has-text("Allenamento di Ultimate")');
  await page.reload(); await page.waitForSelector('.cell .status.parziale');
  await vai('schede/claude'); await page.waitForSelector('.cell:has-text("Blocco potenza in stagione") .status:has-text("Approvata")');
  console.log('   dati ripristinati e persistenti dopo il ricaricamento');
  fs.writeFileSync(path.join(SHOTS, 'rotto.json'), '{"app":"altro"}');
  await vai('profilo/backup');
  await page.setInputFiles('input[type=file]', path.join(SHOTS, 'rotto.json'));
  await page.waitForSelector('.sheet .ttl:text("Backup non valido")');
  await sheet().getByRole('button', { name: 'Chiudi' }).click();

  console.log('10b. Revisione: navigazione, recupero, finestre, tornei per giornata, profilo, sostituzione, promemoria, grafici');
  // navigazione: «Schede» contiene Schede ed Esercizi (0.34.0: era «Allenamento»)
  await vai('oggi');
  await page.locator('#tabbar a.tab', { hasText: 'Schede' }).click();
  await page.waitForSelector('h1:text("Schede")');
  await page.locator('.segmented a', { hasText: 'Esercizi' }).click();
  await page.waitForSelector('input[type=search]');
  assert.equal(await page.locator('#tabbar a.tab[aria-current="page"]').textContent().then((t) => t.trim()), 'Schede', 'la voce resta evidenziata negli esercizi');

  // diario del recupero (facoltativo) e finestre: sfondo inerte, protezione dalle modifiche perse, Esc, fuoco di ritorno
  await vai('oggi');
  await page.waitForSelector('text=Come stai oggi?');
  await btn('Come stai oggi?', { exact: true }).click();
  await sheet().waitFor();
  assert.equal(await page.locator('#app').getAttribute('inert'), '', 'con una finestra aperta lo sfondo è inerte');
  await sheet().getByRole('button', { name: 'Qualità del sonno 4', exact: true }).click();
  await page.keyboard.press('Escape'); // c'è una modifica: chiede conferma
  await page.waitForSelector('.sheet h2:text("Scartare le modifiche?")');
  await btn('Continua a modificare').click();
  await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1);
  assert.equal(await page.locator('.sheet[aria-label="Diario del recupero"]').count(), 1, 'la finestra con le modifiche è ancora aperta');
  await sheet().getByRole('button', { name: 'Stanchezza generale 2', exact: true }).click();
  await sheet().locator('textarea').fill('Dormito poco');
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForSelector('text=Recupero di oggi');
  const nRec = await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); return (await (await openBackend()).getAll('recovery')).length; });
  assert.equal(nRec, 1, 'una registrazione del recupero');
  await page.locator('button.cell', { hasText: 'Recupero di oggi' }).click();
  await sheet().waitFor();
  await page.keyboard.press('Escape'); // nessuna modifica: si chiude subito
  await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 0);
  assert.equal(await page.locator('#app').getAttribute('inert'), null, 'chiusa la finestra lo sfondo torna attivo');
  assert.ok(await page.evaluate(() => (document.activeElement?.textContent || '').includes('Recupero di oggi')), 'il fuoco torna dov\'era');
  await shot('40-oggi-recupero');

  // torneo di due giorni: carico reale per giornata, nessuna ripartizione
  const evId = await page.evaluate(async (d) => {
    const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
    return (await createRepo(await openBackend()).saveEvent({ type: 'torneo', date: d[0], endDate: d[1], title: 'Torneo a giornate' })).id;
  }, [giorno(-1), giorno(0)]);
  await vai(`attivita/${evId}`);
  await page.waitForSelector('h2:text("Giornate")');
  await page.locator('button.cell', { hasText: 'Da registrare' }).first().click();
  await sheet().getByLabel('Partite giocate', { exact: true }).fill('3');
  await sheet().getByLabel('Durata complessiva del gioco in minuti').fill('80');
  await sheet().getByRole('button', { name: '7', exact: true }).click();
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForSelector('text=carico 560');
  await page.locator('button.cell', { hasText: 'Da registrare' }).first().click();
  await sheet().getByLabel('Durata complessiva del gioco in minuti').fill('40');
  await sheet().getByRole('button', { name: '5', exact: true }).click();
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForSelector('.card:has-text("Carico del torneo"):has-text("760")');
  await shot('41-torneo-giornate');
  await vai('progressi');
  await page.waitForSelector('.card:has-text("Carico registrato")');
  assert.equal(await page.locator('text=ripartito in parti uguali').count(), 0, 'con le giornate registrate nessun carico è stimato');

  // profilo: valori impossibili bloccati con il messaggio accanto al campo
  await vai('profilo/dati/0');
  await page.getByLabel('Età (anni)').fill('150');
  await btn('Salva', { exact: true }).click();
  await page.waitForSelector('#err-eta:not([hidden])');
  assert.match(await page.locator('#err-eta').textContent(), /da 10 a 99/);
  assert.equal(await page.getByLabel('Età (anni)').getAttribute('aria-invalid'), 'true');
  await shot('42-profilo-errore');
  assert.ok(page.url().endsWith('profilo/dati/0'), 'con un errore non si salva e non si esce');
  await page.getByLabel('Età (anni)').fill('19');
  await page.getByLabel('Peso corporeo (kg)').fill('76,5');
  await btn('Salva', { exact: true }).click();
  await page.waitForFunction(() => location.hash === '#/profilo/dati');

  // sostituzione con serie già svolte: restano al loro esercizio, il nuovo ne prevede solo le rimaste
  const wid = await page.evaluate(async () => {
    const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const W = await import('/js/core/workout.js');
    const r = createRepo(await openBackend());
    const now = new Date().toISOString();
    const mk = (id, name, nDone) => { let e = W.newEntry({ id, name, measure: 'kg_reps', laterality: 'bilaterale' }, { sets: 3, repsMin: 5, repsMax: 5 }, now); for (let i = 0; i < 3; i++) e = W.addSet(e, { load: 60, reps: 5, done: i < nDone }, now); return e; };
    const w = { ...W.emptyWorkout({ date: new Date().toISOString().slice(0, 10), name: 'Prova sostituzione' }, now), entries: [mk('back_squat', 'Back squat', 1), mk('front_squat', 'Front squat', 3)] };
    return (await r.saveWorkout(w)).id;
  });
  await vai(`seduta/${wid}`);
  await page.waitForSelector('.panel');
  await page.getByLabel('Azioni per Front squat').click();
  await sheet().locator('button.cell', { hasText: 'Sostituisci esercizio' }).click();
  await page.waitForSelector('text=sono già svolte');
  await page.getByLabel('Azioni per Back squat').click();
  await sheet().locator('button.cell', { hasText: 'Sostituisci esercizio' }).click();
  await sheet().locator('.cell', { hasText: 'Cerca in tutto il catalogo' }).click(); // 0.56: prima il motivo, il catalogo resta a un tocco
  await page.getByLabel('Cerca esercizio').fill('goblet');
  await page.locator('.sheet .rowmain', { hasText: 'Goblet squat' }).first().click();
  await page.waitForSelector('text=restano 2 serie');
  await page.waitForFunction(() => !document.querySelector('.sessionbar .saved:not([hidden])')); // «Salvato» non si mostra: resta visibile solo un problema
  const dopo = await page.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const w = await (await openBackend()).get('workouts', id); return w.entries.map((e) => ({ id: e.exerciseId, plan: e.plan?.sets, visibili: e.sets.filter((s) => !s.deletedAt).length, fatte: e.sets.filter((s) => s.done && !s.deletedAt).length })); }, wid);
  assert.deepEqual(dopo.slice(0, 2), [{ id: 'back_squat', plan: 1, visibili: 1, fatte: 1 }, { id: 'goblet_squat', plan: 2, visibili: 2, fatte: 0 }], 'la serie svolta resta, il nuovo esercizio ne prevede 2');
  await shot('43-seduta-sostituita');
  await page.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const W = await import('/js/core/workout.js'); const r = createRepo(await openBackend()); await r.saveWorkout(W.finishWorkout(await r.getWorkout(id), 'annullata', new Date().toISOString())); }, wid);

  // pesi riproposti: l'ultima volta (20 kg al goblet squat) e, nella stessa seduta, la serie dopo riparte dal peso appena usato
  const wid2 = await page.evaluate(async () => {
    const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const W = await import('/js/core/workout.js'); const S = await import('/js/data/sessione.js');
    const r = createRepo(await openBackend());
    const ex = (await r.listExercises()).find((e) => e.id === 'goblet_squat');
    const now = new Date().toISOString();
    const w = { ...W.emptyWorkout({ date: now.slice(0, 10), name: 'Prova pesi' }, now), entries: [await S.entryFor(r, ex, null)] };
    return (await r.saveWorkout(w)).id;
  });
  await vai(`seduta/${wid2}`);
  await page.waitForSelector('.panel');
  assert.equal(await page.getByLabel('carico (kg)').inputValue(), '20', 'come default si ripropone il peso dell\'ultima volta');
  await page.getByLabel('carico (kg)').fill('25');
  await page.getByLabel('ripetizioni (ripetizioni)').fill('8');
  await btn('Fatta', { exact: true }).click();
  await page.waitForSelector('.setrow.done');
  assert.equal(await page.getByLabel('carico (kg)').inputValue(), '25', 'la serie dopo riparte dal peso appena usato');
  await shot('43b-pesi-riproposti');
  await page.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const W = await import('/js/core/workout.js'); const r = createRepo(await openBackend()); await r.saveWorkout(W.finishWorkout(await r.getWorkout(id), 'annullata', new Date().toISOString())); }, wid2);

  // promemoria nel calendario del telefono
  await vai('profilo/promemoria');
  await page.waitForSelector('text=Gli avvisi li dà il Calendario');
  assert.ok(await page.getByRole('button', { name: /Aggiungi al Calendario/ }).count(), 'pulsante per creare il file di calendario');
  await shot('44-promemoria');

  // grafici: tastiera, valore esatto, alternativa testuale
  await vai('progressi');
  await page.waitForSelector('svg.chart');
  const svg = page.locator('svg.chart').first();
  assert.equal(await svg.getAttribute('tabindex'), '0', 'il grafico si raggiunge con Tab');
  await svg.focus();
  await page.keyboard.press('ArrowRight');
  const letto = await page.locator('.chart-callout .v').first().textContent();
  assert.ok(letto && letto.trim(), 'con le frecce si legge il valore esatto');
  await page.locator('details.chart-data summary').first().click();
  assert.ok(await page.locator('details.chart-data[open] table tbody tr').count(), 'tabella dei dati come alternativa testuale');
  await shot('45-grafico-tabella');

  console.log('10c. Catalogo esteso: ricerca per muscolo, filtri, «come proporlo», scheda con i valori di partenza');
  await vai('esercizi');
  await page.getByLabel('Cerca un esercizio').fill('bicipiti');
  await page.waitForSelector('a.rowmain:has-text("Curl con bilanciere")');
  assert.ok(await page.locator('a.rowmain:has-text("Trazioni supine")').count(), 'la ricerca per muscolo trova anche le trazioni supine');
  await page.getByLabel('Cerca un esercizio').fill('');
  await page.getByRole('button', { name: 'Filtri' }).click(); // i filtri stanno in un pannello compatto
  await page.getByRole('button', { name: 'Generali', exact: true }).click();
  await page.getByRole('button', { name: 'Schiena', exact: true }).click();
  await page.waitForSelector('a.rowmain:has-text("Rematore con bilanciere")');
  assert.equal(await page.locator('a.rowmain:has-text("Pliometria")').count(), 0, 'tra i generali non compaiono esercizi di pliometria');
  assert.ok(await page.locator('.foot:text-matches("^\\\\d+ esercizi$")').count(), 'il numero di esercizi trovati');
  await shot('46-esercizi-schiena');
  await vai('esercizi/barbell_row');
  await page.waitForSelector('text=Dose di partenza');
  assert.ok(await page.locator('.mappa-blocco').count() && await page.locator('.foot:has-text("In dettaglio:")').count(), 'i muscoli coinvolti: mappa e testo del catalogo');
  assert.ok(await page.locator('.card:has-text("3 × 6–10")').count(), 'la proposta di partenza: 3 × 6–10');
  await shot('47-esercizio-come-proporlo');
  // l'esercizio entra in una scheda con i valori di partenza della proposta (e il gruppo muscolare si può filtrare nel selettore)
  await vai('schede/nuova');
  await btn('Aggiungi esercizio').click();
  await sheet().getByRole('button', { name: 'Filtri' }).click();
  await sheet().getByRole('button', { name: 'Braccia', exact: true }).click();
  await sheet().locator('.rowmain', { hasText: 'Curl con bilanciere' }).first().click();
  await page.waitForSelector('.sheet .ttl:text("Curl con bilanciere")');
  assert.equal(await sheet().getByLabel('Ripetizioni, da', { exact: true }).inputValue(), '8');
  assert.equal(await sheet().getByLabel('Ripetizioni, a', { exact: true }).inputValue(), '12');
  // il recupero si legge in minuti e secondi, si scrive in secondi e si cambia di 15 in 15; minimo e massimo non si scavalcano
  const rec = sheet().getByLabel('Recupero in secondi');
  assert.equal(await rec.inputValue(), '1′15');
  await sheet().getByRole('button', { name: 'Aumenta: Recupero' }).click(); assert.equal(await rec.inputValue(), '1′30');
  await rec.focus(); assert.equal(await rec.inputValue(), '90'); await rec.fill('75'); await rec.blur(); assert.equal(await rec.inputValue(), '1′15');
  for (let i = 0; i < 5; i++) await sheet().getByRole('button', { name: 'Aumenta: Ripetizioni, da' }).click();
  assert.equal(await sheet().getByLabel('Ripetizioni, a', { exact: true }).inputValue(), '13', 'il massimo segue il minimo');
  await sheet().getByLabel('Ripetizioni, da', { exact: true }).fill('8'); await sheet().getByLabel('Ripetizioni, a', { exact: true }).fill('12');
  await shot('48-prescrizione-curl');
  await sheet().getByRole('button', { name: 'Fine' }).click();


  console.log('10c2. Revisione dell\'interfaccia: editor, preferiti, recenti, filtri, attrezzatura, Oggi, Progressi e confronto');
  // editor: i comandi di spostamento si spengono ai bordi (qui ci sono una seduta e un esercizio)
  // (con una sola seduta il menu della seduta non offre «Sposta»: ai bordi le voci non ci sono)
  await page.getByRole('button', { name: /Altre azioni di/ }).first().click();
  assert.equal(await sheet().getByRole('button', { name: 'Sposta su' }).count() + await sheet().getByRole('button', { name: 'Sposta giù' }).count(), 0, 'unica seduta: nessuno spostamento offerto');
  await sheet().getByRole('button', { name: 'Annulla' }).last().click();
  await page.waitForSelector('.sheet', { state: 'detached' });
  assert.equal(await statoSposta('Curl con bilanciere', 'Sposta su'), true, 'primo esercizio: «Sposta su» spento');
  assert.equal(await statoSposta('Curl con bilanciere', 'Sposta giù'), true, 'unico esercizio: «Sposta giù» spento');
  await btn('Aggiungi esercizio').click();
  await page.getByLabel('Cerca esercizio').fill('goblet');
  await sheet().locator('.rowmain', { hasText: 'Goblet squat' }).first().click();
  await sheet().getByRole('button', { name: 'Fine' }).click();
  assert.equal(await statoSposta('Curl con bilanciere', 'Sposta giù'), false, 'ora il primo si può spostare giù');
  assert.equal(await statoSposta('Goblet squat', 'Sposta giù'), true, 'ultimo: «Sposta giù» spento');
  assert.equal(await statoSposta('Goblet squat', 'Sposta su'), false);
  await shot('49-editor-frecce-spente');
  // Oggi: un solo menu per aggiungere (niente griglia «Registra» che lo ripete)
  await vai('oggi');
  assert.equal(await page.locator('h2:text-is("Registra")').count(), 0, 'nessuna sezione «Registra» che ripete il «+»');
  await page.getByRole('button', { name: 'Aggiungi: seduta o attività' }).click();
  for (const voce of ['Seduta libera in palestra', 'Allenamento di Ultimate', 'Torneo o partita', 'Risultato di un test', 'Altra attività o riposo']) assert.ok(await sheet().getByRole('button', { name: voce }).count(), `il menu «+» contiene «${voce}»`);
  await sheet().getByRole('button', { name: 'Annulla' }).click();
  await page.waitForFunction(() => !document.querySelector('#layer .sh'));
  // preferiti: la stella resta dopo aver ricaricato l'app, entra nel backup e si vede nella vista «Preferiti»
  await vai('esercizi');
  assert.equal(await page.locator('button.starbtn[aria-pressed="true"]').count(), 0, 'all\'inizio nessun preferito');
  // (0.42.0) nel catalogo le stelle vuote non ci sono più: il preferito si mette dalla pagina dell'esercizio e la stella piena compare nell'elenco
  assert.equal(await page.locator('button.starbtn[aria-pressed="false"]').count(), 0, 'nel catalogo nessuna stella vuota');
  await page.getByLabel('Cerca un esercizio').fill('goblet squat');
  await page.locator('.rowmain:has-text("Goblet squat")').first().click();
  await page.locator('.nav button.starnav[aria-label="Aggiungi ai preferiti"]').click();
  await page.waitForSelector('.nav button.starnav[aria-pressed="true"]');
  await vai('esercizi');
  await page.getByLabel('Cerca un esercizio').fill('goblet squat');
  await page.waitForSelector('button.starbtn[aria-label="Togli Goblet squat dai preferiti"]');
  await page.getByLabel('Cerca un esercizio').fill('');
  await page.reload(); await page.waitForSelector('.page');
  await page.getByRole('button', { name: /Preferiti/ }).click();
  assert.equal(await page.locator('.rowmain:has-text("Goblet squat")').count(), 1, 'dopo il ricaricamento il preferito c\'è');
  assert.ok(await page.locator('.filtricount:text("1 esercizio tra i preferiti")').count(), 'il conteggio dice dove si guarda');
  await shot('50-preferiti');
  const bk = await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const b = await createRepo(await openBackend()).exportBackup(); return JSON.stringify(b); });
  assert.ok(bk.includes('"preferiti":["goblet_squat"]'), 'i preferiti sono nel backup');
  // recenti: dagli esercizi usati nelle sedute, al massimo 12
  await page.getByRole('button', { name: 'Recenti' }).click();
  const nRecenti = await page.locator('.rowmain').count();
  assert.ok(nRecenti >= 1 && nRecenti <= 12, `recenti: ${nRecenti} esercizi (tra 1 e 12)`);
  // ricerca per nome: vale su tutti gli esercizi anche stando in «Recenti»
  await page.getByLabel('Cerca un esercizio').fill('curl con bilanciere');
  assert.ok(await page.locator('.rowmain:has-text("Curl con bilanciere")').count(), 'la ricerca trova anche ciò che non è tra i recenti');
  await page.getByLabel('Cerca un esercizio').fill('');
  await page.getByRole('button', { name: 'Tutti', exact: true }).click();
  // filtri: compatti, visibili quando sono attivi, azzerabili
  assert.equal(await page.locator('.filtripanel:not([hidden])').count(), 0, 'il pannello dei filtri è chiuso di default');
  await page.getByRole('button', { name: 'Filtri' }).click();
  await page.getByRole('button', { name: 'Schiena', exact: true }).click();
  await page.getByRole('button', { name: 'Generali', exact: true }).click();
  assert.ok(await page.locator('.filtribar button:has-text("Filtri (2)")').count(), 'i filtri attivi si contano');
  assert.ok(await page.locator('button[aria-label="Togli il filtro Schiena"]').count(), 'ogni filtro attivo si vede e si toglie');
  assert.ok(await page.locator('.filtricount:text-matches("^\\\\d+ esercizi")').count(), 'il conteggio dei risultati');
  await shot('51-filtri-attivi');
  await page.locator('.filtribar button:text-is("Azzera")').click();
  assert.equal(await page.locator('button[aria-label^="Togli il filtro"]').count(), 0, 'azzerando non resta nessun filtro');
  // attrezzatura: con il profilo vuoto non esclude nulla; con un'attrezzatura indicata nasconde solo ciò che manca e lo dice
  await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); await createRepo(await openBackend()).saveProfile({ attrezzatura: [] }); });
  await vai('esercizi/per/tutti'); // (0.50) il catalogo si apre sull'indice per movimento: l'elenco completo ha la sua pagina
  await page.reload(); await page.waitForSelector('.page');
  const totale = await page.locator('.rowmain').count();
  await page.getByRole('button', { name: 'Filtri' }).click();
  assert.equal(await page.locator('.filtrattr input').isDisabled(), true, 'senza attrezzatura nel Profilo il filtro è spento e lo spiega');
  await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); await createRepo(await openBackend()).saveProfile({ attrezzatura: ['manubri'] }); });
  await page.reload(); await page.waitForSelector('.page');
  await page.getByRole('button', { name: 'Filtri' }).click();
  await page.getByRole('switch', { name: 'Con la mia attrezzatura' }).click();
  const conAttr = await page.locator('.rowmain').count();
  assert.ok(conAttr > 0 && conAttr < totale, `con i soli manubri: ${conAttr} su ${totale} esercizi`);
  assert.ok(await page.locator('.filtricount:has-text("nascosti dall\'attrezzatura")').count(), 'dice quanti esercizi ha nascosto');
  await page.locator('.filtricount .linkbtn').click();
  assert.equal(await page.locator('.rowmain').count(), totale, 'un tocco e gli esercizi nascosti tornano');
  await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); await createRepo(await openBackend()).saveProfile({ attrezzatura: [] }); });
  // selettore: preferiti e recenti sopra l'elenco completo (che resta completo)
  await vai('schede/nuova');
  await btn('Aggiungi esercizio').click();
  await sheet().locator('.group-h:text-is("Preferiti")').waitFor({ timeout: 8000 }).catch(() => {}); // il pannello si apre dopo aver letto i dati
  assert.ok(await sheet().locator('.group-h:text-is("Preferiti")').count(), 'il selettore mostra i preferiti');
  assert.ok(await sheet().locator('.group-h:text-is("Recenti")').count(), 'il selettore mostra i recenti');
  assert.ok(await sheet().locator('.group-h:text-is("Tutti gli esercizi")').count(), 'e sotto l\'elenco completo');
  await shot('52-selettore');
  await sheet().getByRole('button', { name: 'Annulla' }).click();
  await page.waitForFunction(() => !document.querySelector('#layer .sh'));
  // Progressi: la valutazione «atleta migliore» è nella pagina principale; il confronto tra due periodi si apre e si cambia
  await vai('progressi');
  await page.waitForSelector('a.cell[href="#/progressi/test"]:has-text("Sto diventando un atleta migliore?")');
  await shot('53-progressi-in-cima');
  await page.getByRole('link', { name: /Due periodi o due schede/ }).click();
  await page.waitForSelector('span.fw-6:text-is("Periodo A")');
  assert.ok(await page.locator('span.fw-6:text-is("Periodo B")').count(), 'i due periodi sono nominati');
  assert.ok(await page.locator('.group-f:has-text("non le cause")').count(), 'nessuna conclusione sulle cause');
  await shot('54-confronto');
  await page.getByRole('button', { name: '4 sett.', exact: true }).click();
  await page.getByRole('button', { name: 'Date', exact: true }).click();
  assert.ok(await page.locator('input[type=date]').count() >= 4, 'date a scelta per i due periodi');
  await shot('55-confronto-date');

  console.log('10c3. Crea con la guida: scelte, bozza con perché e controlli, apertura nell\'editor senza salvare');
  for (const [w, hgt] of [[390, 844], [320, 568]]) {
    await page.setViewportSize({ width: w, height: hgt });
    await vai('schede');
    await page.locator('.nav button[aria-label="Nuova scheda"]').click(); // 0.42.0: solo il «+» in alto (la riga lo ripeteva)
    await sheet().getByRole('button', { name: /Crea con la guida/ }).click();
    // percorso a passi: se il profilo ha già i dati principali si parte dalle risposte, altrimenti dal passo 1
    await page.waitForSelector('h2:text("Obiettivo"), h2:text("Le tue risposte")');
    if (await page.locator('h2:text("Le tue risposte")').count()) {
      await page.getByRole('button', { name: 'Modifica: Obiettivo' }).click();
      await page.waitForSelector('h2:text("Obiettivo")');
      assert.ok(await btn('Torna alle risposte').count(), 'da «Modifica» si torna alle risposte');
      await btn('Indietro').click(); // dal primo passo, entrati con «Modifica», Indietro riporta alle risposte
      await page.waitForSelector('h2:text("Le tue risposte")');
      await page.getByRole('button', { name: 'Modifica: Sport e stagione' }).click();
    } else {
      await page.waitForSelector('text=Passo 1 di 5');
      assert.equal(await btn('Indietro').count(), 0, 'al primo passo non c\'è Indietro');
      await btn('Avanti').click();
    }
    // passo 2: senza sport di campo spariscono i giorni di campo e di partita
    await page.waitForSelector('h2:text("Sport e stagione")');
    assert.ok(await page.locator('[role="progressbar"][aria-valuenow="2"]').count(), 'avanzamento visibile: passo 2 di 5');
    await page.getByRole('combobox', { name: 'Sport praticato' }).selectOption('Nessuno sport');
    assert.equal(await page.getByRole('group', { name: 'Giorni di partita abituali' }).count(), 0, 'senza sport niente giorni di partita');
    await page.getByRole('combobox', { name: 'Sport praticato' }).selectOption('Ultimate');
    assert.equal(await page.getByRole('group', { name: 'Giorni di partita abituali' }).count(), 1, 'con l\'Ultimate i giorni di partita');
    // da «Modifica» il pulsante principale riporta alle risposte; dal percorso normale va avanti
    if (await btn('Torna alle risposte').count()) {
      await btn('Torna alle risposte').click();
      await page.getByRole('button', { name: 'Modifica: Tempo' }).click();
    } else await btn('Avanti').click();
    await page.waitForSelector('h2:text("Tempo")');
    await page.getByRole('group', { name: 'Sedute a settimana' }).getByRole('button', { name: '3' }).click();
    await btn('Indietro').click();
    await page.waitForSelector('h2:text("Sport e stagione")');
    assert.equal(await page.getByRole('combobox', { name: 'Sport praticato' }).inputValue(), 'Ultimate', 'tornando indietro le risposte restano');
    await btn(/Avanti|Torna alle risposte/).click();
    if (await page.locator('h2:text("Le tue risposte")').count()) await page.getByRole('button', { name: 'Modifica: Esperienza' }).click();
    else { await page.waitForSelector('h2:text("Tempo")'); await btn('Avanti').click(); }
    // passo 4: la familiarità con l'RPE compare solo con un po' di esperienza
    await page.waitForSelector('h2:text("Esperienza")');
    await page.getByRole('combobox', { name: 'Esperienza in palestra' }).selectOption('Nessuna o quasi');
    assert.equal(await page.getByRole('combobox', { name: /Usi RPE/ }).count(), 0, 'senza esperienza non si chiede l\'RPE');
    await page.getByRole('combobox', { name: 'Esperienza in palestra' }).selectOption('1–3 anni');
    assert.equal(await page.getByRole('combobox', { name: /Usi RPE/ }).count(), 1, 'con esperienza si chiede l\'RPE');
    if (await btn('Torna alle risposte').count()) await btn('Torna alle risposte').click();
    else { await btn('Avanti').click(); await page.waitForSelector('h2:text("Attenzioni")'); await btn('Controlla le risposte').click(); }
    // tutte le risposte insieme, visibili prima della bozza
    await page.waitForSelector('h2:text("Le tue risposte")');
    assert.ok(await page.locator('.cell:has-text("3. Tempo"):has-text("3 sedute")').count(), 'le risposte date si vedono nel riepilogo');
    assert.ok(await page.locator('.cell:has-text("4. Esperienza"):has-text("1–3 anni")').count(), 'esperienza nel riepilogo');
    await shot(`55a-guidata-risposte-${w}`);
    await btn('Mostra la bozza').click();
    await page.waitForSelector('h2:text("Bozza")');
    assert.equal(await page.locator('.card .card-h:has-text("Seduta")').count(), 3, 'tre sedute nella bozza');
    assert.ok(await page.locator('summary:text("Riepilogo dei dati")').count(), 'riepilogo con l\'origine dei dati');
    assert.ok(await page.locator('h2:text("Volume per muscolo")').count(), 'volume per muscolo');
    assert.ok(await page.locator('h2:text("Perché così")').count(), 'la bozza spiega le scelte');
    assert.ok(await page.locator('text=scelte dell\'app').count(), 'modelli dichiarati come scelte applicate');
    await shot(`55b-guidata-${w}`);
  }
  // 0.53: sintesi in tre righe e altre strutture a un tocco
  assert.equal(await page.locator('.card.sintesi p').count(), 3, 'la bozza si spiega in tre righe');
  const primaRiga = await page.locator('.card.sintesi p').first().textContent();
  const altraStruttura = page.getByRole('button', { name: /^Usa questa struttura: / }).first();
  const nomeAltra = (await altraStruttura.getAttribute('aria-label')).replace('Usa questa struttura: ', '');
  await altraStruttura.click();
  await page.waitForFunction((n) => document.querySelector('.card.sintesi p')?.textContent.startsWith(n), nomeAltra);
  await page.getByRole('button', { name: `Usa questa struttura: ${primaRiga.split(':')[0]}` }).click();
  await page.waitForFunction((n) => document.querySelector('.card.sintesi p')?.textContent.startsWith(n), primaRiga.split(':')[0]);
  // sostituzione di un esercizio: resta dopo «Altri esercizi»
  await page.locator('.card .cell:has-text("Cambia")').first().click();
  await page.waitForSelector('.sheet h2:text-matches("Al posto di")');
  const sceltaNome = (await page.locator('.sheet .list .cell .t').first().textContent()).trim();
  await page.locator('.sheet .list .cell').first().click();
  await page.waitForSelector('text=scelto da te');
  await btn('Altri esercizi').click();
  await page.waitForSelector('text=scelto da te');
  assert.ok(await page.locator(`.card .cell .t:text-is("${sceltaNome}")`).count(), 'la sostituzione fatta a mano resta dopo la rigenerazione');
  await page.setViewportSize({ width: 390, height: 844 });
  await btn('Apri nell\'editor').click();
  await page.waitForSelector('text=Bozza dalla creazione guidata.');
  assert.ok(await page.locator('.cell .t').count() >= 12, 'la bozza arriva nell\'editor con i suoi esercizi');
  await shot('55c-guidata-editor');
  await page.locator('header.nav .back', { hasText: 'Annulla' }).click();
  await btn('Esci senza salvare').click();
  await page.waitForFunction(() => location.hash === '#/schede');

  console.log('10c. Durata e chiusura della scheda (0.52.0)');
  {
    // contesto a parte: dati propri, orologio della pagina spostabile (la chiusura dipende dal giorno)
    const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'it-IT', serviceWorkers: 'block' });
    const pg = await c2.newPage();
    pg.on('pageerror', (e) => errori.push(`pageerror [10c]: ${e.message}`));
    await pg.clock.setFixedTime(new Date(2026, 9, 5, 9)); // lunedì 5 ottobre 2026
    const scatto = async (nome) => { await pg.waitForTimeout(350); await pg.screenshot({ path: path.join(SHOTS, `${nome}.png`) }); };
    await pg.goto(base); await pg.waitForSelector('text=Benvenuto');
    const idS = await pg.evaluate(async () => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
      const repo = createRepo(await openBackend());
      const { program } = await repo.createProgram({ name: 'Forza autunno', sessions: [{ id: 's1', name: 'Seduta A', order: 0, weekdays: [1, 4], exercises: [{ id: 'pe1', exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 8, rpe: 8, restSec: 150 }] }] });
      await repo.setCurrentProgram(program.id);
      return program.id;
    });
    const apri = async () => { await pg.goto(`${base}#/schede/${idS}`); await pg.locator('.cell:has-text("Scheda attuale")').first().click(); await pg.waitForSelector('.sheet:has-text("Durata e chiusura")'); };
    const chiudiOk = () => pg.waitForSelector('.sheet', { state: 'detached' });
    await apri();
    assert.match(await pg.locator('.sheet [data-fine]').textContent(), /Si chiude domenica 15 novembre/, 'sei settimane da lunedì 5 ottobre');
    await pg.locator('.sheet').getByRole('button', { name: '4 sett.' }).click();
    assert.match(await pg.locator('.sheet [data-fine]').textContent(), /Si chiude domenica 1 novembre/, 'la data segue la durata');
    await pg.locator('.sheet').getByRole('switch', { name: 'Così anche per le prossime schede' }).click();
    await scatto('49a-chiusura-foglio');
    for (const w of [320, 390]) { await pg.setViewportSize({ width: w, height: 844 }); assert.ok(await pg.evaluate(() => { const b = document.querySelector('.sheet'); return b.scrollWidth <= b.clientWidth + 1; }), `il foglio sta in ${w} px`); }
    await pg.locator('.sheet').getByRole('button', { name: 'Salva' }).click(); await chiudiOk();
    await pg.waitForSelector('.cell:has-text("Si chiude da sola il 1 novembre")');
    await scatto('49b-chiusura-scheda');
    // ultima settimana: la data si ricorda in Oggi e nel Calendario
    await pg.clock.setFixedTime(new Date(2026, 9, 29, 9));
    await pg.goto(base + '#/oggi'); await pg.reload();
    await pg.waitForSelector('.cell:has-text("La scheda si chiude domenica 1 novembre")');
    await scatto('49c-chiusura-avviso');
    await pg.goto(base + '#/calendario'); await pg.waitForSelector('.cell:has-text("Ultimo giorno della scheda")');
    // dopo la data: la scheda si chiude da sola e si può riprendere
    await pg.clock.setFixedTime(new Date(2026, 10, 3, 9));
    await pg.goto(base + '#/oggi'); await pg.reload();
    await pg.waitForSelector('.card:has-text("Scheda conclusa")');
    assert.equal(await pg.locator('text=Inizia la seduta').count(), 0, 'nessuna seduta proposta dopo la chiusura');
    await scatto('49d-scheda-conclusa');
    await pg.getByRole('button', { name: 'Riprendi questa' }).click();
    await pg.waitForSelector('text=Ripresa: si chiude il 30 novembre');
    await pg.waitForSelector('.card:has-text("Scheda conclusa")', { state: 'detached' });
    // una data scelta a mano; senza data non si salva
    await apri();
    await pg.locator('.sheet').getByRole('button', { name: 'Data', exact: true }).click();
    await pg.locator('.sheet').getByRole('button', { name: 'Salva' }).click();
    await pg.waitForSelector('.sheet:has-text("Scegli l\'ultimo giorno.")');
    await pg.getByLabel('Ultimo giorno').fill('2026-12-20');
    await scatto('49e-chiusura-data');
    await pg.locator('.sheet').getByRole('button', { name: 'Salva' }).click(); await chiudiOk();
    await pg.waitForSelector('.cell:has-text("Si chiude da sola il 20 dicembre")');
    await c2.close();
  }

  console.log('10c5. Perché un esercizio è fermo (0.54.0): causa, una proposta, applicazione con il motivo già scritto');
  {
    const c3 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'it-IT', serviceWorkers: 'block' });
    const pg = await c3.newPage();
    pg.on('pageerror', (e) => errori.push(`pagina [10c5]: ${e.message}`));
    await pg.goto(base); await pg.waitForSelector('text=Benvenuto');
    const idF = await pg.evaluate(async () => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
      const { emptyWorkout, newEntry, addSet, finishWorkout } = await import('/js/core/workout.js'); const { dateStr, addDays } = await import('/js/core/dates.js');
      const { CATALOGO_MAP } = await import('/js/core/catalog.js');
      const repo = createRepo(await openBackend());
      const pe = { id: 'pe1', exerciseId: 'back_squat', sets: 3, repsMin: 6, repsMax: 10, rpe: 8, restSec: 150 };
      const { program, version } = await repo.createProgram({ name: 'Scheda ferma', sessions: [{ id: 's1', name: 'Seduta A', order: 0, weekdays: [1], exercises: [pe] }] });
      await repo.setCurrentProgram(program.id);
      // 13 settimane uguali: «fermo» lo dice l'andamento, non quattro sedute (0.62.0)
      for (let g = 91; g > 0; g -= 7) {
        const d = addDays(dateStr(), -g); const at = `${d}T10:00:00.000Z`;
        let e = newEntry(CATALOGO_MAP.get('back_squat'), pe, at);
        for (let i = 0; i < 3; i++) e = addSet(e, { load: 100, reps: 7, rpe: 8, done: true, doneAt: at }, at);
        await repo.saveWorkout(finishWorkout({ ...emptyWorkout({ date: d, name: 'Seduta A', source: { programId: program.id, versionId: version.id, sessionId: 's1' } }, at), entries: [e] }, 'completata', at));
      }
      return program.id;
    });
    await pg.goto(`${base}#/schede/${idF}/progressione`);
    await pg.locator('.cell:has-text("Fermo")').first().click();
    await pg.waitForSelector('.sheet:has-text("Causa più probabile: stimolo esaurito")');
    await pg.waitForTimeout(350); await pg.screenshot({ path: path.join(SHOTS, '49f-stallo.png') });
    await pg.locator('.sheet .cell:has-text("Aggiungi una serie")').click();
    await pg.waitForSelector('.sheet textarea');
    assert.match(await pg.locator('.sheet textarea').inputValue(), /Fermo da \d+ settimane/, 'il motivo è già scritto e si può cambiare');
    await pg.locator('.sheet').getByRole('button', { name: 'Applica' }).click();
    await pg.waitForSelector('text=Versione 2 creata');
    await pg.waitForSelector('.cell:has-text("Fermo")', { state: 'detached' });
    // un valore scritto male si chiede prima di contarlo (0.62.0): «Correggo» lascia la serie da fare, «È giusto» la segna
    const idS = await pg.evaluate(async (id) => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const { startFromProgram } = await import('/js/data/sessione.js'); const { dateStr } = await import('/js/core/dates.js');
      const repo = createRepo(await openBackend()); const prog = await repo.getProgram(id);
      const w = await startFromProgram(repo, id, prog.active.id, prog.active.sessions[0].id, { date: dateStr() }); await repo.saveWorkout(w); return w.id;
    }, idF);
    await pg.goto(`${base}#/seduta/${idS}`);
    const campoKg = pg.getByLabel('carico (kg)').first();
    await campoKg.fill('1000'); await campoKg.press('Tab');
    await pg.getByRole('button', { name: 'Fatta', exact: true }).first().click();
    await pg.waitForSelector('.sheet:has-text("Hai scritto 1000 kg. Di solito qui usi circa 100")');
    await pg.waitForTimeout(350); await pg.screenshot({ path: path.join(SHOTS, '49g-valore-strano.png') });
    await pg.locator('.sheet').getByRole('button', { name: 'Correggo' }).click(); await pg.waitForSelector('.sheet', { state: 'detached' });
    assert.equal(await campoKg.inputValue(), '1000', 'il valore resta da correggere');
    await campoKg.fill('102,5'); await campoKg.press('Tab');
    await pg.getByRole('button', { name: 'Fatta', exact: true }).first().click();
    await pg.waitForSelector('text=Serie 2 di 4'); // nessuna domanda per un aumento normale
    await c3.close();
  }

  console.log('10c6. Questa settimana è diversa (0.55.0): giorni, anteprima, applica, Oggi, annulla; la scheda non cambia');
  {
    const c4 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'it-IT', serviceWorkers: 'block' });
    const pg = await c4.newPage();
    pg.on('pageerror', (e) => errori.push(`pagina [10c6]: ${e.message}`));
    await pg.goto(base); await pg.waitForSelector('text=Benvenuto');
    await pg.evaluate(async () => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
      const repo = createRepo(await openBackend());
      const pe = (id, exerciseId, sets = 3) => ({ id, exerciseId, sets, repsMin: 6, repsMax: 10, rpe: 8, restSec: 120 });
      const { program } = await repo.createProgram({ name: 'Quattro sedute', sessions: [
        { id: 'A', name: 'Seduta A', order: 0, weekdays: [1], exercises: [pe('a1', 'back_squat', 4), pe('a2', 'barbell_bench_press')] },
        { id: 'B', name: 'Seduta B', order: 1, weekdays: [3], exercises: [pe('b1', 'rdl'), pe('b2', 'pull_up')] },
        { id: 'C', name: 'Seduta C', order: 2, weekdays: [5], exercises: [pe('c1', 'overhead_press'), pe('c2', 'barbell_row')] }] });
      await repo.setCurrentProgram(program.id);
    });
    const leggi = () => pg.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const b = await openBackend(); return JSON.stringify([await b.getAll('programs'), await b.getAll('programVersions')]); });
    const prima = await leggi();
    await pg.goto(`${base}#/schede`); await pg.goto(`${base}#/oggi`);
    await pg.goto(`${base}#/calendario/settimana/${await pg.evaluate(async () => (await import('/js/core/dates.js')).dateStr())}`);
    await pg.locator('.cell', { hasText: 'Questa settimana è diversa' }).click();
    await pg.waitForSelector('.sheet .daypick');
    if (await pg.locator('.sheet').getByRole('button', { name: 'La prossima' }).count()) await pg.locator('.sheet').getByRole('button', { name: 'La prossima' }).click();
    // si toglie il terzo giorno: due sedute al posto di tre
    await pg.locator('.sheet .daypick button').nth(4).click();
    await pg.waitForSelector('.sheet .elenco-cambi:has-text("2 sedute invece di 3")');
    await pg.waitForTimeout(350); await pg.screenshot({ path: path.join(SHOTS, '49g-settimana-diversa.png') });
    assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'niente scorrimento orizzontale');
    await pg.locator('.sheet').getByRole('button', { name: 'Applica' }).click();
    await pg.waitForSelector('text=La scheda resta com');
    assert.equal(await leggi(), prima, 'scheda e versioni identiche');
    const lunedi = await pg.evaluate(async () => { const { dateStr, addDays, weekStart } = await import('/js/core/dates.js'); return addDays(weekStart(dateStr()), 7); });
    await pg.goto(`${base}#/calendario/settimana/${lunedi}`);
    await pg.waitForSelector('text=Settimana modificata');
    assert.equal(await pg.locator('.week .cell:has-text("Seduta")').count(), 2, 'due sedute nel calendario');
    await pg.waitForTimeout(350); await pg.screenshot({ path: path.join(SHOTS, '49h-settimana-calendario.png') });
    await pg.locator('.cell:has-text("Settimana modificata")').click();
    await pg.locator('.sheet .cell:has-text("Torna alla scheda")').click();
    await pg.waitForFunction(() => document.querySelectorAll('.week .cell:not(.vuoto)').length === 3);
    await c4.close();
  }

  console.log('10c7. Cambiare poco (0.56.0): sostituzione per motivo, anche nella scheda, altre modifiche, nuovo blocco, tenuta, una proposta in Oggi');
  {
    const c5 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'it-IT', serviceWorkers: 'block' });
    const pg = await c5.newPage();
    pg.on('pageerror', (e) => errori.push(`pagina [10c7]: ${e.message}`));
    const foto = async (n) => { await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(SHOTS, `${n}.png`) }); assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${n}: niente scorrimento orizzontale`); };
    const foglio = () => pg.locator('.sheet').last();
    await pg.goto(base); await pg.waitForSelector('text=Benvenuto');
    const idB = await pg.evaluate(async () => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
      const { emptyWorkout, newEntry, addSet, finishWorkout } = await import('/js/core/workout.js');
      const { dateStr, addDays, isoWeekday } = await import('/js/core/dates.js'); const { CATALOGO_MAP } = await import('/js/core/catalog.js');
      const repo = createRepo(await openBackend());
      const pe = (id, exerciseId, x = {}) => ({ id, exerciseId, sets: 3, repsMin: 6, repsMax: 10, rpe: 8, restSec: 120, ...x });
      const panca = pe('p1', 'barbell_bench_press'); const curl = pe('p2', 'barbell_curl');
      const { program, version } = await repo.createProgram({ name: 'Blocco uno', sessions: [
        { id: 'A', name: 'Seduta A', order: 0, weekdays: [isoWeekday(dateStr())], exercises: [panca, curl, { id: 'p3', exerciseId: 'iso_split_squat', sets: 3, durationMin: 20, durationMax: 30, rpe: 8, restSec: 90, perLato: true }] },
        { id: 'B', name: 'Seduta B', order: 1, weekdays: [], exercises: [pe('p4', 'rdl')] }] });
      await repo.setCurrentProgram(program.id);
      // tredici settimane: la panca sale, il curl resta uguale (con meno storia l'andamento è incerto e non si dice «fermo», 0.62.0)
      for (let g = 91; g > 0; g -= 7) {
        const d = addDays(dateStr(), -g); const at = `${d}T10:00:00.000Z`;
        const fa = (x, load) => { let e = newEntry(CATALOGO_MAP.get(x.exerciseId), x, at); for (let i = 0; i < 3; i++) e = addSet(e, { load, reps: 8, rpe: 8, done: true, doneAt: at }, at); return e; };
        await repo.saveWorkout(finishWorkout({ ...emptyWorkout({ date: d, name: 'Seduta A', source: { programId: program.id, versionId: version.id, sessionId: 'A' } }, at), entries: [fa(panca, 60 + Math.floor((91 - g) / 14) * 2.5), fa(curl, 30)] }, 'completata', at));
      }
      return program.id;
    });
    await pg.goto(`${base}#/schede`); await pg.goto(`${base}#/oggi`);
    // prima ciò che riguarda oggi (qui il profilo da completare), poi la proposta sulla scheda
    await pg.getByRole('button', { name: /Altri suggerimenti/ }).click();
    await pg.waitForSelector('.hint:has-text("Curl con bilanciere: fermo")');
    assert.equal(await pg.locator('.hint:has-text("fermo da")').count(), 1, 'una proposta sola');
    await foto('49i-proposta-oggi');
    await pg.locator('.hint:has-text("fermo da")').getByRole('button', { name: 'Chiudi il suggerimento' }).click();
    await pg.waitForSelector('.hint:has-text("fermo da")', { state: 'detached' });
    await pg.reload(); await pg.waitForSelector('text=Seduta A'); await pg.waitForTimeout(600);
    assert.equal(await pg.locator('.hint:has-text("fermo da")').count(), 0, 'chiusa, non torna subito');
    // in seduta: motivo, riga di confronto, anche nella scheda
    const sed = await pg.evaluate(async (id) => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const { startFromProgram } = await import('/js/data/sessione.js');
      const repo = createRepo(await openBackend()); const p = await repo.getProgram(id);
      return (await startFromProgram(repo, id, p.active.id, 'A')).id;
    }, idB);
    await pg.goto(`${base}#/seduta/${sed}`); await pg.waitForSelector('.panel');
    await pg.getByLabel('Azioni per Panca piana con bilanciere').click();
    await foglio().locator('button.cell', { hasText: 'Sostituisci esercizio' }).click();
    await pg.waitForSelector('.sheet .cell:has-text("Stessa spinta orizzontale")');
    await foto('49l-sostituisci-motivo');
    await foglio().getByRole('button', { name: 'Fastidio o disagio' }).click();
    await pg.waitForSelector('.sheet:has-text("Non è una cura")');
    await foglio().getByRole('button', { name: 'Non mi piace' }).click();
    await foglio().locator('.cell', { hasText: 'Panca con manubri' }).first().click();
    await pg.getByRole('button', { name: 'Anche nella scheda' }).click();
    await pg.waitForSelector('text=Versione 2 della scheda creata');
    const v2 = await pg.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const p = await createRepo(await openBackend()).getProgram(id); return { ora: p.active.sessions[0].exercises[0].exerciseId, prima: p.versions[0].sessions[0].exercises[0].exerciseId, motivo: p.active.changeLog[0].motivoId }; }, idB);
    assert.deepEqual(v2, { ora: 'db_bench_press', prima: 'barbell_bench_press', motivo: 'esigenze' });
    // altre modifiche con il motivo: più recupero
    await pg.goto(`${base}#/schede/${idB}/progressione`);
    // (il curl resta com'è: dopo un cambio di dose l'app aspetta di vederne l'effetto prima di proporre altro, 0.62.0)
    await pg.locator('.cell:has-text("Curl con bilanciere")').first().click();
    await foglio().locator('.cell', { hasText: 'Altre modifiche' }).click();
    await pg.getByRole('button', { name: 'Più recupero' }).waitFor();
    await pg.getByRole('button', { name: 'Fallo prima nella seduta' }).click();
    await pg.waitForSelector('.sheet textarea');
    await pg.locator('.sheet textarea').fill('Voglio farlo da fresco');
    await foglio().getByRole('button', { name: 'Applica' }).click();
    await pg.waitForSelector('text=Versione 3 creata');
    // nuovo blocco dalla scheda: il curl fermo si propone, la durata si sceglie
    await pg.goto(`${base}#/schede/${idB}`);
    await pg.locator('.cell:has-text("Nuovo blocco")').click();
    await pg.waitForSelector('.sheet:has-text("Che cosa cambia")');
    await pg.waitForSelector('.sheet .cell:has-text("Curl con bilanciere →")');
    await foto('49m-nuovo-blocco');
    await foglio().getByRole('button', { name: 'Inizia' }).click();
    await pg.waitForSelector('text=Nuovo blocco iniziato con la versione 4');
    const v4 = await pg.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const { dateStr } = await import('/js/core/dates.js'); const p = await createRepo(await openBackend()).getProgram(id); return { n: p.versions.length, oggi: p.blocco.inizio === dateStr(), curl: p.active.sessions[0].exercises.every((x) => x.exerciseId !== 'barbell_curl') }; }, idB);
    assert.deepEqual(v4, { n: 4, oggi: true, curl: true });
    // tenuta per scopo nell'editor
    await pg.goto(`${base}#/schede/${idB}/modifica`);
    await pg.locator('button[aria-label^="Modifica "]', { hasText: 'Tenuta' }).first().click(); // la riga dell'editor, non quella del dettaglio appena lasciato
    await foglio().getByRole('button', { name: 'Forza con meno fatica' }).click();
    await foglio().getByLabel('Posizione della tenuta').selectOption('Ginocchio a 90°');
    await foto('49n-tenuta-scopo');
    assert.equal(await foglio().getByLabel('Secondi, a', { exact: true }).inputValue(), '5', 'lo scopo porta la sua dose');
    await foglio().getByRole('button', { name: 'Fine' }).click();
    await pg.getByRole('button', { name: 'Salva' }).first().click();
    await pg.waitForSelector('text=Ginocchio a 90°');
    await c5.close();
  }

  console.log('10c8. Durante la seduta (0.63.0): correzione dopo la prima serie, durata sui propri tempi, esercizi mai finiti');
  {
    const c6 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'it-IT', serviceWorkers: 'block' });
    const pg = await c6.newPage();
    pg.on('pageerror', (e) => errori.push(`pagina [10c8]: ${e.message}`));
    const foto = async (n) => { await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(SHOTS, `${n}.png`) }); assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${n}: niente scorrimento orizzontale`); };
    await pg.goto(base); await pg.waitForSelector('text=Benvenuto');
    const idP = await pg.evaluate(async () => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
      const { emptyWorkout, newEntry, addSet } = await import('/js/core/workout.js'); const { dateStr, addDays, isoWeekday } = await import('/js/core/dates.js');
      const { CATALOGO_MAP } = await import('/js/core/catalog.js'); const { durataSeduta } = await import('/js/core/durata.js');
      const repo = createRepo(await openBackend());
      const pe = (id, exerciseId, sets) => ({ id, exerciseId, sets, repsMin: 6, repsMax: 10, rpe: 8, restSec: 120 });
      const exs = [pe('q1', 'back_squat', 3), pe('q2', 'lateral_raise', 4)];
      const { program, version } = await repo.createProgram({ name: 'Tempi veri', sessions: [{ id: 's1', name: 'Seduta A', order: 0, weekdays: [isoWeekday(dateStr())], exercises: exs }] });
      await repo.setCurrentProgram(program.id);
      for (let g = 42; g > 0; g -= 7) {
        const d = addDays(dateStr(), -g); const at = new Date(`${d}T10:00:00`).toISOString();
        const fa = (x, n, load) => { let e = newEntry(CATALOGO_MAP.get(x.exerciseId), x, at); for (let i = 0; i < n; i++) e = addSet(e, { load, reps: 8, rpe: 8, done: true, doneAt: at }, at); return e; };
        const sec = durataSeduta({ exercises: exs.map((x, i) => ({ ...x, sets: i ? 2 : 3, repsMin: 8, repsMax: 8 })) }, CATALOGO_MAP).secondi;
        await repo.saveWorkout({ ...emptyWorkout({ date: d, name: 'Seduta A', source: { programId: program.id, versionId: version.id, sessionId: 's1' } }, at), entries: [fa(exs[0], 3, 100), fa(exs[1], 2, 10)], status: 'completata', activeMs: Math.round(sec * 1250) });
      }
      return program.id;
    });
    // durata: corretta sulla mediana delle proprie sedute, e lo dice
    await pg.goto(`${base}#/schede/${idP}`);
    await pg.locator('.durata-stimata .info-btn').first().click();
    await pg.waitForSelector('.sheet:has-text("circa il 25% in più della stima (mediana delle tue ultime 6 sedute)")');
    await foto('49o-durata-tua');
    await pg.locator('.sheet').getByRole('button', { name: 'Chiudi' }).click(); await pg.waitForSelector('.sheet', { state: 'detached' });
    // Oggi: la domanda sull'esercizio mai finito porta già sulle risposte
    await pg.goto(`${base}#/oggi`); await pg.waitForSelector('text=Seduta A');
    const domanda = pg.locator('.hint:has-text("Di solito non finisci tutte le serie")'); await domanda.waitFor({ state: 'attached' });
    if (!(await domanda.isVisible())) await pg.getByRole('button', { name: /Altri suggerimenti/ }).click();
    await domanda.getByText('Rispondi').click();
    await pg.waitForSelector('.sheet .cell:has-text("Porta a 2 serie")');
    await foto('49p-mai-finito');
    await pg.locator('.sheet .cell:has-text("Tienilo così")').click();
    await pg.waitForSelector('text=Resta com'); await pg.locator('.toast').getByRole('button', { name: 'Annulla' }).click();
    await pg.locator('.cell:has-text("Alzate laterali")').first().click();
    await pg.locator('.sheet .cell:has-text("Porta a 2 serie")').click();
    await pg.locator('.sheet').getByRole('button', { name: 'Applica' }).click();
    await pg.waitForSelector('text=Versione 2 creata');
    // in seduta: prima serie sotto la fascia, un passo in meno per le altre, solo oggi, con «Annulla»
    const idW = await pg.evaluate(async (id) => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const { startFromProgram } = await import('/js/data/sessione.js'); const { dateStr } = await import('/js/core/dates.js');
      const repo = createRepo(await openBackend()); const prog = await repo.getProgram(id);
      const w = await startFromProgram(repo, id, prog.active.id, 's1', { date: dateStr() }); await repo.saveWorkout(w); return w.id;
    }, idP);
    const carichi = () => pg.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const w = await (await openBackend()).get('workouts', id); return w.entries[0].sets.map((s) => s.load); }, idW);
    await pg.goto(`${base}#/seduta/${idW}`);
    const rip = pg.getByLabel('ripetizioni (ripetizioni)').first(); await rip.fill('4'); await rip.press('Tab');
    await pg.getByRole('button', { name: 'Fatta', exact: true }).first().click();
    const chip = pg.locator('button.proposta-obiettivo[aria-label^="Prossime serie di oggi"]').first();
    await chip.waitFor(); await foto('49q-correzione');
    await chip.click(); await pg.waitForSelector('text=solo oggi');
    await pg.waitForTimeout(300); assert.deepEqual(await carichi(), [100, 97.5, 97.5], 'un passo in meno solo sulle serie rimaste');
    await foto('49r-correzione-applicata');
    await pg.locator('.toast').getByRole('button', { name: 'Annulla' }).click();
    await pg.waitForTimeout(300); assert.deepEqual(await carichi(), [100, 100, 100], 'si annulla');
    await c6.close();
  }

  console.log('10c9. Obiettivi e «Migliora questa scheda» (0.64.0): muscoli da far crescere nella guida, cambi provati, annulla e ritorno a una versione');
  {
    const c7 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'it-IT', serviceWorkers: 'block' });
    const pg = await c7.newPage();
    pg.on('pageerror', (e) => errori.push(`pagina [10c9]: ${e.message}`));
    const foto = async (n) => { await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(SHOTS, `${n}.png`) }); assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${n}: niente scorrimento orizzontale`); };
    await pg.goto(base); await pg.waitForSelector('text=Benvenuto');
    const idP = await pg.evaluate(async () => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const { generaBozza } = await import('/js/core/generatore.js'); const { dateStr } = await import('/js/core/dates.js');
      const repo = createRepo(await openBackend());
      const profilo = { sport: 'Ultimate', obiettivoPrimario: 'Prestazione nello sport', giorniSettimana: 2, minutiSeduta: 60, esperienzaPalestra: '1–3 anni', familiaritaRpe: 'Un po\'', giorniDisponibili: [1, 5], giorniCampo: [2, 4] };
      await repo.saveProfile(profilo);
      const b = generaBozza({ profilo, esercizi: await repo.listExercises(), misure: { oggi: dateStr() } });
      const { program } = await repo.createProgram({ name: 'Due sedute', sessions: b.draft.sessions }); await repo.setCurrentProgram(program.id); return program.id;
    });
    const versioni = () => pg.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const g = await createRepo(await openBackend()).getProgram(id); return [g.versions.length, g.active.number, g.active.ripristina || 0]; }, idP);
    // nulla da migliorare: lo dice, senza inventare cambi
    const riga = pg.locator('.cell:has-text("Migliora questa scheda")');
    await pg.goto(`${base}#/schede/${idP}`); await riga.click(); await pg.waitForSelector('.sheet:has-text("tienila così")'); await foto('49s-migliora-niente');
    await pg.locator('.sheet').getByRole('button', { name: 'Chiudi' }).click(); await pg.waitForSelector('.sheet', { state: 'detached' });
    // guida: i muscoli dietro un tocco, un muscolo in un solo elenco, la bozza dice che cosa si sposta
    await pg.goto(`${base}#/schede/guidata`); await pg.locator('.cell:has-text("Obiettivo")').first().click();
    await pg.locator('.cell:has-text("Muscoli da far crescere")').click();
    await pg.getByRole('button', { name: 'Quadricipiti: basta mantenerli' }).click();
    await pg.getByRole('button', { name: 'Quadricipiti: da far crescere' }).click();
    assert.equal(await pg.getByRole('button', { name: 'Quadricipiti: basta mantenerli' }).getAttribute('aria-pressed'), 'false', 'un muscolo sta in un solo elenco');
    await pg.getByRole('button', { name: 'Quadricipiti: da far crescere' }).scrollIntoViewIfNeeded(); await foto('49t-guida-muscoli');
    await pg.getByRole('button', { name: 'Torna alle risposte' }).click(); await pg.waitForSelector('text=far crescere quadricipiti');
    await pg.getByRole('button', { name: 'Mostra la bozza' }).click(); await pg.waitForSelector('text=/Quadricipiti da 9 a \\d+ serie a settimana/');
    await pg.locator('.cell:has-text("Obiettivi che si toccano")').click(); await pg.waitForSelector('text=Più gambe e campo da freschi'); await foto('49u-bozza-contrasti');
    // «Migliora questa scheda» con il muscolo nel profilo: cambio, che cosa sposta, applica, annulla
    await pg.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); await createRepo(await openBackend()).saveProfile({ muscoliCrescere: ['quadricipiti'] }); });
    await pg.goto(`${base}#/schede/${idP}`); await riga.click(); await pg.waitForSelector('.sheet:has-text("Il tempo resta lo stesso")');
    await pg.locator('.sheet .cell:has-text("Che cosa sposta")').first().click(); await pg.waitForSelector('.sheet:has-text("da 9 a 11 serie a settimana")'); await foto('49v-migliora');
    await pg.locator('.sheet').getByRole('button', { name: 'Applica' }).click(); await pg.waitForSelector('.toast:has-text("Versione 2 creata")'); assert.deepEqual(await versioni(), [2, 2, 0]);
    await pg.locator('.toast').getByRole('button', { name: 'Annulla' }).click(); await pg.waitForSelector('text=La scheda è quella di prima'); assert.deepEqual(await versioni(), [1, 1, 0], '«Annulla» toglie la versione nuova');
    // applicata di nuovo: da Storia si torna alla prima
    await riga.click(); await pg.locator('.sheet').getByRole('button', { name: 'Applica' }).click(); await pg.waitForSelector('.toast:has-text("Versione 2 creata")');
    await pg.getByRole('button', { name: 'Storia', exact: true }).click(); await pg.locator('.cell:has-text("Versione 1")').click(); await pg.waitForSelector('.sheet:has-text("Torna a questa versione")'); await foto('49w-versione');
    await pg.locator('.sheet').getByRole('button', { name: 'Torna a questa versione' }).click(); await pg.waitForSelector('text=Sei tornato alla versione 1'); assert.deepEqual(await versioni(), [3, 3, 1]);
    // profilo: i due elenchi si aprono e si salvano
    await pg.goto(`${base}#/profilo/dati`); await foto('49x-profilo');
    await c7.close();
  }

  console.log('10d. Programmazione adattiva: volume, progressione motivata, carico proposto, riscaldamento, serie per lato, atleta');
  await vai('oggi');
  const seme = await page.evaluate(async () => {
    const { openBackend } = await import('/js/data/backends.js');
    const { createRepo } = await import('/js/data/repo.js');
    const { emptyWorkout, newEntry, addSet, finishWorkout } = await import('/js/core/workout.js');
    const { dateStr, addDays, isoWeekday, weekStart } = await import('/js/core/dates.js');
    const { CATALOGO_MAP } = await import('/js/core/catalog.js');
    const repo = createRepo(await openBackend());
    const oggi = dateStr();
    // una seduta libera nella settimana scorsa, qualunque giorno sia oggi (prima la prova contava su «ieri», che cade nella settimana scorsa solo di lunedì)
    {
      const d = addDays(weekStart(oggi), -4);
      const at = new Date(Date.parse(`${d}T10:00:00Z`)).toISOString();
      let e = newEntry(CATALOGO_MAP.get('face_pull'), null, at);
      for (let i = 0; i < 3; i++) e = addSet(e, { load: 15, reps: 15, rpe: 7, done: true, doneAt: at }, at);
      await repo.saveWorkout(finishWorkout({ ...emptyWorkout({ date: d, name: 'Seduta libera' }, at), entries: [e], sessionRpe: 6, durationMin: 20 }, 'completata', at));
    }
    const domani = addDays(oggi, 1);
    // si riparte da un calendario pulito: la fase dipende dai tornei vicini e i passi precedenti ne hanno creati
    for (const e of await repo.listEvents()) await repo.deleteEvent(e.id);
    const pe = (id, extra) => ({ id: `pe-${id}`, exerciseId: id, sets: 3, repsMin: 3, repsMax: 6, rpe: 8, restSec: 180, intent: '', loadCriterion: '', note: '', progression: '', rationale: '', alternatives: [], ...extra });
    const sessions = [
      { id: 'sesA', name: 'Seduta A', order: 0, weekdays: [isoWeekday(domani)], exercises: [pe('cmj', { sets: 3, repsMin: 3, repsMax: 3, rpe: null, restSec: 120 }), pe('back_squat'), pe('bulgarian_split_squat', { repsMin: 5, repsMax: 8, perLato: true, restSec: 120 }), pe('nordic_curl', { repsMin: 4, repsMax: 8 })] },
    ];
    const { program, version } = await repo.createProgram({ name: 'Forza e potenza', goal: 'Prova programmazione', sessions });
    await repo.setCurrentProgram(program.id);
    for (const g of [21, 14]) {
      const at = new Date(Date.now() - g * 86400000).toISOString();
      let w = emptyWorkout({ date: addDays(oggi, -g), name: 'Seduta A', source: { programId: program.id, versionId: version.id, sessionId: 'sesA' } }, at);
      let e = newEntry(CATALOGO_MAP.get('back_squat'), sessions[0].exercises[1], at);
      for (let i = 0; i < 3; i++) e = addSet(e, { load: 100, reps: 6, rpe: 8, done: true, doneAt: at }, at);
      w = finishWorkout({ ...w, entries: [e], sessionRpe: 7, durationMin: 50 }, 'completata', at);
      await repo.saveWorkout(w);
    }
    await repo.saveEvent({ type: 'ultimate', title: 'Allenamento di squadra', date: domani, status: 'programmato' });
    await repo.saveEvent({ type: 'torneo', title: 'Torneo di fine stagione', date: addDays(oggi, 40), endDate: addDays(oggi, 41), priority: 'A', gamesPlanned: 5 });
    await repo.saveTest({ typeId: 'squat_jump', date: addDays(oggi, -100), value: 40, protocol: 'mani sui fianchi' });
    await repo.saveTest({ typeId: 'squat_jump', date: addDays(oggi, -5), value: 44, protocol: 'mani sui fianchi' });
    await repo.saveTest({ typeId: 'pro_agility', date: addDays(oggi, -100), value: 5.4, protocol: 'fotocellule' });
    await repo.saveTest({ typeId: 'pro_agility', date: addDays(oggi, -5), value: 5.25, protocol: 'fotocellule' });
    await repo.saveTest({ typeId: 'forza', date: addDays(oggi, -10), value: 140, reps: 1, exerciseId: 'back_squat', protocol: 'singola al massimo' });
    return { id: program.id, ver: version.id };
  });
  // scheda: volume della settimana tipo, controlli, progressione
  await vai(`schede/${seme.id}`);
  // il dettaglio ha tre viste: Sedute (predefinita), Analisi, Storia
  assert.ok(await btn('Sedute').getAttribute('aria-pressed') === 'true', 'si apre sulle sedute');
  assert.ok(await page.locator('.sec:has-text("esercizi")', { hasText: /(oggi|lun|mar|mer|gio|ven|sab|dom)[a-zì]* · /i }).count(), 'i giorni di ogni seduta, a parole');
  assert.ok(await page.locator('.sec:has-text("min")').count(), 'la durata stimata sta accanto a ogni seduta');
  await btn(/^Analisi/).click();
  await page.waitForSelector('text=Volume della settimana tipo');
  assert.ok(await page.locator('.bo-riga:has-text("Quadricipiti")').count(), 'volume per muscolo (barre orizzontali, un solo conteggio dalla 0.62.0)');
  assert.ok(await page.locator('text=Contatti pliometrici').count(), 'contatti pliometrici');
  assert.ok(await page.locator('text=Controlli sulla scheda').count(), 'controlli sulla scheda');
  assert.ok(await page.locator('text=nello stesso giorno').count(), 'forza pesante e allenamento di squadra lo stesso giorno: segnalato');
  assert.ok(await page.locator('text=Settimana scorsa: svolte e previste').count(), 'volume svolto e previsto della settimana scorsa, per muscolo');
  await shot('50-scheda-volume');
  // revisione della progressione: due sedute a 100 kg × 6 con RPE 8 → pronto per salire
  // «Rivedi la progressione» sta in fondo alle Sedute (0.34.0)
  await btn('Sedute').click();
  await page.getByRole('link', { name: /Rivedi la progressione/ }).click();
  // la spiegazione sta dietro «ⓘ» accanto a «Da cambiare»: il testo completo a un tocco
  await page.locator('.sec-title .info-btn').first().click();
  await page.waitForSelector('.sheet:has-text("Si guarda solo il lavoro svolto")');
  await page.locator('.sheet').getByRole('button', { name: 'Chiudi' }).click();
  await page.waitForSelector('.sheet', { state: 'detached' });
  assert.ok(await page.locator('.cell:has-text("Back squat") .tag:text("Sali")').count(), 'il back squat è pronto per salire');
  assert.ok(await page.locator('.sec:has-text("Dati insufficienti") .cell:has-text("Nordic hamstring curl")').count(), 'senza sedute non si decide');
  await shot('51-progressione');
  await page.locator('.cell:has-text("Back squat")').first().click();
  await page.waitForSelector('.sheet:has-text("102,5 kg")');
  assert.ok(await page.locator('.sheet:has-text("2 sedute di fila")').count(), 'il perché con i numeri');
  await shot('52-progressione-dettaglio');
  // togliere una serie richiede un motivo e crea una versione nuova (la precedente resta)
  await sheet().getByText('Togli una serie').click();
  await page.waitForSelector('.sheet:has-text("Motivo (obbligatorio)")');
  await btn('Applica').click();
  await page.waitForSelector('text=Scegli il motivo');
  await sheet().getByText('Cambio di fase', { exact: false }).first().click();
  await sheet().getByLabel('Motivo in poche parole').fill('Avvicinamento al torneo');
  await shot('53-progressione-motivo');
  await btn('Applica').click();
  await page.waitForSelector('text=Versione 2 creata');
  await vai(`schede/${seme.id}`);
  await btn('Storia').click();
  await page.waitForSelector('.cell:has-text("1 variazione motivata")');
  await page.locator('.cell:has-text("1 variazione motivata")').first().click();
  await page.waitForSelector('.sheet:has-text("Avvicinamento al torneo")');
  await shot('54-variazioni-versione');
  await btn('Chiudi').click();
  // seduta: proposta di carico con il perché, riscaldamento, serie per lato
  const w1 = await page.evaluate(async (m) => {
    const { openBackend } = await import('/js/data/backends.js');
    const { createRepo } = await import('/js/data/repo.js');
    const { startFromProgram } = await import('/js/data/sessione.js');
    const repo = createRepo(await openBackend());
    const prog = await repo.getProgram(m.id);
    const w = await startFromProgram(repo, m.id, prog.active.id, 'sesA');
    return { id: w.id, righeBulgaro: w.entries.find((e) => e.exerciseId === 'bulgarian_split_squat').sets.map((s) => s.side), serieSquat: w.entries.find((e) => e.exerciseId === 'back_squat').sets.length };
  }, seme);
  assert.deepEqual(w1.righeBulgaro, ['dx', 'sx', 'dx', 'sx', 'dx', 'sx'], 'tre serie per lato = sei righe, Dx e Sx a turno');
  await vai(`seduta/${w1.id}`);
  await page.waitForSelector('text=Back squat');
  // gli esercizi non ancora iniziati sono una riga compatta: si apre toccandola (e diventa quello in corso)
  assert.equal(await page.locator('.entry.compatta:has-text("Back squat")').count() + await page.locator('.entry:not(.compatta):has-text("Back squat")').count(), 1, 'una sola card per il back squat');
  if (await page.locator('.entry.compatta:has-text("Back squat")').count()) await page.getByRole('button', { name: 'Apri Back squat' }).click();
  assert.ok(await page.locator('button.chip:has-text("Prova 3 rip · 102,5 kg")').count(), 'la proposta di salire compare come tocco, non applicata da sola');
  assert.equal(await page.locator('.entry:has-text("Back squat") .setrow:has-text("102,5")').count(), 0, 'il carico non è stato cambiato in silenzio');
  await shot('55-seduta-proposta');
  await page.locator('.dock-serie button:has-text("Perché?")').click();
  await page.waitForSelector('.sheet:has-text("Massimale testato")');
  assert.ok(await page.locator('.sheet:has-text("Massimale stimato")').count(), 'provato e stimato sono distinti');
  assert.ok(await page.locator('.sheet:has-text("Ultimo carico usato")').count());
  await shot('56-seduta-perche');
  await btn('Chiudi').click();
  await page.locator('button.chip:has-text("Prova 3 rip · 102,5 kg")').click();
  await page.waitForSelector('.dock-serie .tag:has-text("102,5 kg applicato")');
  assert.equal(await page.locator('.dock-serie input[aria-label^="ripetizioni"]').inputValue(), '3', 'applicare l’aumento riporta le ripetizioni al minimo');
  // riscaldamento: si aggiunge in più (anche più volte, con carichi diversi), non conta nelle serie e non toglie serie di lavoro
  const card = page.locator('.entry:has-text("Back squat")');
  const lavoro = () => card.evaluate((el) => [...el.querySelectorAll('.setrow:not(.warm), .panel')].filter((x) => !/Riscaldamento/.test(x.classList.contains('panel') ? x.querySelector('.head').textContent : '')).length);
  const serieLavoroPrima = await lavoro();
  assert.ok(serieLavoroPrima >= 1, `il back squat ha le sue serie di lavoro (${serieLavoroPrima})`);
  assert.equal(await card.locator('.panel .chip:has-text("Riscaldamento")').count(), 0, 'nessun tasto che trasforma una serie di lavoro in riscaldamento');
  // (0.59.0) un solo comando: se la rampa ha senso si sceglie tra la rampa e una serie sola, altrimenti la serie si aggiunge subito
  const unRiscaldamento = async () => {
    await card.getByRole('button', { name: 'Aggiungi riscaldamento' }).click(); await page.waitForTimeout(500);
    const una = page.locator('.sheet button', { hasText: 'Una serie, scelgo io il carico' });
    if (await una.count()) { assert.ok(await page.locator('.sheet button', { hasText: 'Rampa: ' }).count(), 'accanto alla serie sola c\'è la rampa, con i carichi scritti'); await una.click(); }
  };
  await unRiscaldamento();
  await page.waitForSelector('.panel .head:has-text("Riscaldamento")');
  await page.getByLabel('carico (kg)').fill('40'); await page.getByLabel('carico (kg)').press('Tab');
  await page.getByLabel('ripetizioni (ripetizioni)').fill('8'); await page.getByLabel('ripetizioni (ripetizioni)').press('Tab');
  await shot('57-seduta-riscaldamento');
  await page.locator('.panel button:has-text("Fatta")').click();
  await unRiscaldamento();
  await page.waitForSelector('.panel .head:has-text("Riscaldamento 2")');
  await page.getByLabel('carico (kg)').fill('60'); await page.getByLabel('carico (kg)').press('Tab');
  await page.locator('.panel button:has-text("Fatta")').click();
  assert.equal(await card.locator('.setrow.warm').count(), 2, 'due serie di riscaldamento');
  assert.match(await card.locator('.setrow.warm').nth(0).textContent(), /8 rip · 40 kg/);
  assert.match(await card.locator('.setrow.warm').nth(1).textContent(), /60 kg/, 'carichi diversi nei due riscaldamenti');
  assert.equal(await lavoro(), serieLavoroPrima, 'le serie di lavoro sono le stesse di prima: il riscaldamento si aggiunge, non ne toglie');
  const txt = await page.locator('.sessionbar .meta').innerText();
  assert.match(txt, /\b0\/\d+ serie/, 'il riscaldamento svolto non conta nelle serie di lavoro');
  // atleta: confronto dei test
  await vai('progressi/test');
  await page.waitForSelector('text=Sto diventando un atleta migliore');
  assert.ok(await page.locator('text=/Su \\d+ test confrontabili/').count(), 'i test confrontabili');
  assert.ok(await page.locator('.cell:has-text("Squat jump") .delta.up[title="Migliorato"]').count(), 'squat jump migliorato');
  assert.ok(await page.locator('.cell:has-text("Pro-agility") .delta.up[title="Migliorato"]').count(), 'pro-agility: un tempo più basso è meglio');
  assert.match(await page.locator('.cell:has-text("Pro-agility") .delta.up').first().textContent(), /↓/, 'la freccia segue il numero (tempo sceso), il colore dice che è un passo avanti');
  assert.ok(await page.locator('text=non il gioco').count(), 'dice che cosa non misura');
  await shot('58-atleta');
  // esercizio: provato, stimato e ultimo usato come tre cose distinte
  await vai('progressi/esercizio/back_squat');
  await page.waitForSelector('text=Massimali e carichi');
  assert.ok(await page.locator('.cell:has-text("Massimale testato")').count() && await page.locator('.cell:has-text("Massimale stimato")').count() && await page.locator('.cell:has-text("Ultimo carico usato")').count());
  await shot('59-esercizio-massimali');

  console.log('10d2. Com\'è andata la scheda: resoconto, cambio di scheda e richiesta a Claude');
  await vai(`schede/${seme.id}`);
  await btn('Sedute').click();
  await page.locator('a.cell', { hasText: 'Com\'è andata' }).click();
  await page.waitForSelector('h1:text-is("Com\'è andata")');
  assert.ok(await page.locator('.card:has-text("Sedute")').count(), 'il resoconto mostra le sedute');
  // (0.42.0) in vista una riga; la frase completa dietro «ⓘ»
  assert.ok(await page.locator('text=Descrive ciò che hai registrato, senza voti né cause.').count(), 'descrive, non giudica');
  await page.getByRole('button', { name: 'Spiegazione: Com\'è andata' }).click();
  await sheet().locator('text=non dà voti e non dice perché le cose sono andate così').waitFor();
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#layer .sh'));
  await shot('59-resoconto-scheda');
  // cambiando scheda attuale si vede com'è andata quella che si lascia, e si può annullare
  const altra = await page.evaluate(async () => {
    const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
    const repo = createRepo(await openBackend());
    const { program } = await repo.createProgram({ name: 'Scheda di ripiego', goal: 'prova', sessions: [{ id: 'sesZ', name: 'Z', order: 0, weekdays: [], exercises: [{ id: 'peZ', exerciseId: 'goblet_squat', sets: 3, repsMin: 8, repsMax: 10, alternatives: [] }] }] });
    return program.id;
  });
  await vai(`schede/${altra}`);
  await page.getByRole('button', { name: 'Imposta come attuale' }).click();
  await page.waitForSelector('.sheet:has-text("Com\'è andata «Forza e potenza»")');
  assert.ok(await page.locator('.sheet:has-text("sedute svolte")').count(), 'il riassunto della scheda che si lascia');
  await shot('60-resoconto-cambio-scheda');
  await sheet().getByRole('button', { name: 'Annulla' }).last().click();
  await page.waitForFunction(() => !document.querySelector('#layer .sh'));
  assert.ok(await page.getByRole('button', { name: 'Imposta come attuale' }).count(), 'annullando la scheda attuale non cambia');
  await page.getByRole('button', { name: 'Imposta come attuale' }).click();
  await page.waitForSelector('.sheet:has-text("Com\'è andata «Forza e potenza»")');
  await sheet().getByRole('button', { name: /Passa a «Scheda di ripiego»/ }).click();
  await page.waitForSelector('.toast:has-text("Impostata come scheda attuale")');
  await page.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); await createRepo(await openBackend()).setCurrentProgram(id); }, seme.id); // si rimette quella di prima
  // richiesta a Claude: periodo da analizzare e blocchi opzionali
  await vai('schede/claude');
  await page.waitForSelector('text=Periodo da analizzare');
  await btn(/Cosa includi/).click();
  assert.ok(await sheet().getByRole('switch', { name: 'Com\'è andata la scheda attuale' }).count(), 'interruttore del resoconto');
  assert.ok(await sheet().getByRole('switch', { name: 'Recupero e orologio' }).count(), 'interruttore del recupero');
  await sheet().getByRole('button', { name: 'Fine' }).click(); await page.waitForSelector('.sheet', { state: 'detached' });
  await page.getByRole('button', { name: 'Dalla scheda' }).click();
  await page.locator('.cell', { hasText: 'Cosa viene copiato' }).click(); // le righe della richiesta stanno dietro una riga (0.36.0)
  await page.waitForSelector('.card:has-text("Com\'è andata la scheda attuale: dal")');
  await shot('61-richiesta-periodo');

  console.log('10e. Superset: solo coppie compatibili, editor, seduta a giri, recupero a fine giro');
  await vai('schede/nuova');
  await page.getByLabel('Nome della scheda').fill('Prova superset');
  const aggiungi = async (cerca, nome) => {
    await btn('Aggiungi esercizio').click();
    await page.getByLabel('Cerca esercizio').fill(cerca);
    await sheet().locator('.rowmain', { hasText: nome }).first().click();
    await page.waitForSelector(`.sheet .sheet-bar .ttl:text("${nome}")`);
  };
  await aggiungi('panca con manubri', 'Panca con manubri');
  assert.equal(await sheet().getByRole('switch', { name: /Superset/ }).count(), 0, 'il primo esercizio non ha un esercizio prima');
  await sheet().getByRole('button', { name: 'Fine' }).click();
  await aggiungi('rematore con appoggio', 'Rematore con appoggio al petto');
  assert.ok(await sheet().getByRole('switch', { name: /Superset/ }).count(), 'spinta e tirata complementari: l\'interruttore c\'è');
  await shot('60-superset-interruttore');
  await sheet().getByRole('switch', { name: /Superset/ }).click();
  await sheet().getByRole('button', { name: 'Fine' }).click();
  assert.ok(await page.locator('.cell.ss:has-text("Rematore con appoggio") .s:text("A2 ·")').count(), 'la coppia si vede nell\'elenco');
  await aggiungi('back squat', 'Back squat');
  assert.equal(await sheet().getByRole('switch', { name: /Superset/ }).count(), 0, 'due lavori impegnativi non si abbinano: niente interruttore');
  assert.ok(await sheet().locator('text=Non consigliato').count(), 'si legge perché no');
  await shot('61-superset-non-consigliato');
  await sheet().getByRole('button', { name: 'Fine' }).click();
  // riordinare sposta la coppia: il superset si scioglie se non regge più
  await spostaEsercizio('Back squat', 'Sposta su');
  await spostaEsercizio('Rematore con appoggio', 'Sposta su');
  await page.waitForSelector('text=Superset sciolto');
  await spostaEsercizio('Rematore con appoggio', 'Sposta giù');
  await spostaEsercizio('Back squat', 'Sposta giù');
  assert.equal(await page.locator('.cell.ss:has-text("Rematore con appoggio") .s:text("A2 ·")').count(), 0, 'dopo lo scioglimento non resta nessun legame');
  // si rimette (ora i due sono di nuovo vicini) e si salva
  await page.locator('.cell:has-text("Rematore con appoggio") button[aria-label^="Modifica"]').click();
  await sheet().getByRole('switch', { name: /Superset/ }).click();
  await sheet().getByRole('button', { name: 'Fine' }).click();
  await page.getByRole('button', { name: 'lunedì', exact: true }).click();
  await btn('Salva', { exact: true }).click();
  await page.waitForSelector('.cell.ss:has-text("Rematore con appoggio") .s:text("A2 ·")');
  await shot('62-superset-scheda');
  const idSs = await page.evaluate(() => location.hash.split('/')[2]);
  const wss = await page.evaluate(async (id) => {
    const { openBackend } = await import('/js/data/backends.js');
    const { createRepo } = await import('/js/data/repo.js');
    const { startFromProgram } = await import('/js/data/sessione.js');
    const repo = createRepo(await openBackend());
    const prog = await repo.getProgram(id);
    const w = await startFromProgram(repo, id, prog.active.id, prog.active.sessions[0].id);
    return { id: w.id, righe: w.entries.map((e) => e.exerciseName), abbinati: w.entries.map((e) => !!e.plan?.abbinato) };
  }, idSs);
  assert.deepEqual(wss.abbinati.slice(0, 2), [false, true], 'il secondo esercizio è in superset con il primo');
  await vai(`seduta/${wss.id}`);
  await page.waitForSelector('.entry:has(.namebtn:text-is("Panca con manubri")) .tag:text("Superset")');
  assert.ok(await page.locator('.panel:has-text("Poi: Rematore con appoggio al petto, senza recupero")').count(), 'dopo la prima serie si passa all\'altro esercizio');
  await shot('63-superset-seduta');
  await page.locator('.dock-serie .panel button:has-text("Fatta")').click();
  await page.waitForSelector('.dock-serie .dock-titolo b:text-is("Rematore con appoggio al petto")');
  assert.equal(await page.locator('.restpill').count(), 0, 'nessun recupero a metà giro');
  // tra le due serie del giro passa il tempo dell'esercizio: un secondo «Fatta» entro 400 ms nello stesso punto è un doppio tocco
  // accidentale e viene ignorato apposta (0.11.0). Il pannello del secondo esercizio si centra proprio dove stava il primo «Fatta».
  await page.waitForTimeout(500);
  await page.locator('.dock-serie .panel button:has-text("Fatta")').click();
  await page.waitForSelector('.restpill');
  await page.waitForSelector('.dock-serie .dock-titolo b:text-is("Panca con manubri")', { timeout: 3000 });
  await shot('64-superset-recupero-fine-giro');

  console.log('10f. Movimento e gesti: annulla dopo «Fatta», pannello trascinato, ritorno al punto, tocco sulla sezione, movimento ridotto');
  // un tocco sbagliato su «Fatta» si annulla: dal timer appena partito (0.42.0) o, senza recupero, dall'avviso; la serie torna da fare
  const fatteprima = await page.locator('.setrow.done').count();
  await page.locator('.panel button:has-text("Fatta")').first().click();
  await page.waitForSelector(':is(.toast, .restpill):has-text("fatta")');
  assert.equal(await page.locator('.setrow.done').count(), fatteprima + 1);
  await page.locator(':is(.toast, .restpill):has-text("fatta")').getByRole('button', { name: 'Annulla' }).click();
  await page.waitForFunction((n) => document.querySelectorAll('.setrow.done').length === n, fatteprima);
  assert.ok(await page.locator('.panel button:has-text("Fatta")').count(), 'la serie annullata torna attiva');
  console.log('   ok: annulla dopo «Fatta»');
  // il recupero resta visibile fuori dalla seduta e riporta alla seduta
  await page.locator('.panel button:has-text("Fatta")').first().click();
  await page.locator('.entry:has(.setrow.attiva) button[aria-label^="Azioni per"]').first().click(); // l'esercizio in corso: sempre in vista, mai sotto i comandi fissi
  await page.getByText('Avvia recupero').click();
  await vai('calendario');
  await page.waitForSelector('#restmini');
  await shot('65-recupero-fuori-dalla-seduta');
  // il tocco va alla pillola intera, mai alla cifra che si riscrive ogni mezzo secondo (in WebKit si perdeva)
  assert.equal(await page.evaluate(() => { const b = document.querySelector('#restmini .time').getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.id; }), 'restmini', 'il tocco sul tempo arriva alla pillola');
  await page.locator('#restmini').click();
  await page.waitForSelector('.sessionbar');
  // anche mentre la seduta entra animata il timer resta in basso, dentro lo schermo
  await page.waitForTimeout(80);
  const rp = await page.locator('.restpill').boundingBox();
  assert.ok(rp && rp.y > 500 && rp.y + rp.height <= 844, `timer al suo posto durante l'entrata (${rp && Math.round(rp.y)})`);
  assert.equal(await page.locator('#restmini').count(), 0, 'sulla seduta c\'è il timer grande, non la pillola');
  console.log('   ok: recupero fuori dalla seduta');
  // un pannello si chiude trascinandolo verso il basso dalla maniglia
  await page.locator('.entry:has(.setrow.attiva) button[aria-label^="Azioni per"]').first().click(); // l'esercizio in corso: sempre in vista, mai sotto i comandi fissi
  await page.waitForSelector('.sheet .grab');
  await fermo();
  const gb = await page.locator('.sheet .grab').boundingBox();
  await page.mouse.move(gb.x + gb.width / 2, gb.y + 2);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(gb.x + gb.width / 2, gb.y + 2 + k * 40);
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('#layer .sheet'));
  await page.waitForFunction(() => !document.querySelector('#layer .sh'), null, { timeout: 2000 });
  assert.equal(await page.locator('#app[inert]').count(), 0, 'chiuso il pannello, l\'app torna utilizzabile');
  console.log('   ok: pannello trascinato');
  // un trascinamento corto non chiude: il pannello torna su
  await page.locator('.entry:has(.setrow.attiva) button[aria-label^="Azioni per"]').first().click(); // l'esercizio in corso: sempre in vista, mai sotto i comandi fissi
  await page.waitForSelector('.sheet .grab');
  await fermo();
  const gb2 = await page.locator('.sheet .grab').boundingBox();
  await page.mouse.move(gb2.x + gb2.width / 2, gb2.y + 2); await page.mouse.down();
  for (const dy of [10, 20, 30, 40]) { await page.mouse.move(gb2.x + gb2.width / 2, gb2.y + dy); await page.waitForTimeout(60); }
  await page.mouse.up();
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#layer .sheet').count(), 1, 'trascinamento corto: il pannello resta aperto');
  await sheet().getByRole('button', { name: 'Annulla' }).click();
  await page.waitForFunction(() => !document.querySelector('#layer .sh'));
  console.log('   ok: trascinamento corto');
  // tornando indietro si ritrova il punto della lista in cui si era
  await vai('esercizi/per/tutti');
  await page.waitForSelector('.list .cell');
  await page.evaluate(() => { document.getElementById('view').scrollTop = 900; });
  const scrollPrima = await page.evaluate(() => document.getElementById('view').scrollTop);
  const voce = page.locator('a.rowmain[href^="#/esercizi/"]').filter({ has: page.locator('.t') });
  const visibile = await page.evaluate(() => { const v = document.getElementById('view').getBoundingClientRect(); return [...document.querySelectorAll('a.rowmain[href^="#/esercizi/"]')].findIndex((a) => { const r = a.getBoundingClientRect(); return r.top > v.top + 120 && r.bottom < v.bottom - 80; }); });
  await voce.nth(visibile).click();
  await page.waitForSelector('#view .vista-esercizio');
  await page.locator('.nav .back').click();
  await page.waitForSelector('.list .cell');
  await page.waitForTimeout(150);
  const scrollDopo = await page.evaluate(() => document.getElementById('view').scrollTop);
  assert.ok(Math.abs(scrollDopo - scrollPrima) < 40, `ritorno al punto della lista (${scrollPrima} → ${scrollDopo})`);
  console.log('   ok: ritorno al punto');
  // toccare la sezione in cui si è riporta in cima
  await vai('progressi');
  await page.waitForSelector('.chart');
  await page.evaluate(() => { document.getElementById('view').scrollTop = 500; });
  await page.locator('#tabbar a.tab[aria-current="page"]').click();
  await page.waitForFunction(() => document.getElementById('view').scrollTop < 5, null, { timeout: 3000 });
  console.log('   ok: tocco sulla sezione');
  // movimento ridotto: nessuna animazione in corso cambiando schermata o aprendo un pannello
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await vai('oggi');
  await page.waitForSelector('.largetitle');
  // se fallisce, il messaggio dice quali animazioni sono ancora in corso (tipo, nome e elemento): su GitHub (Chromium) è comparso una volta
  // senza che in locale si riuscisse a riprodurlo
  const inCorso = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => `${a.constructor.name} ${a.animationName || a.transitionProperty || a.id || ''} su ${a.effect?.target ? `${a.effect.target.tagName}.${a.effect.target.className}` : '?'} (${Math.round(a.currentTime)} ms)`));
  assert.deepEqual(inCorso, [], `nessuna animazione con «Riduci movimento» (in corso: ${JSON.stringify(inCorso)})`);
  await page.locator('.nav .navbtn[aria-label^="Aggiungi"]').click();
  await page.waitForSelector('.sheet');
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0, 'il pannello compare senza animazione');
  await btn('Annulla').click();
  assert.equal(await page.locator('#layer .sh').count(), 0, 'con il movimento ridotto il pannello sparisce subito');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  console.log('10h. Collegamento Garmin (in prova): schermata, Worker simulato, nessun dato salvato');
  {
    // Worker simulato dalla prova: si sostituisce fetch nella pagina (il WebKit di Playwright non permette di simulare il «preflight» CORS
    // di un altro dominio). La politica di sicurezza (connect-src) è controllata a parte, nei test statici.
    await vai('profilo');
    const mockWorker = () => {
      const originale = window.fetch.bind(window);
      window.__garminRichiesta = null; window.__garminChiamate = 0;
      window.fetch = async (url, opzioni = {}) => {
        if (!String(url).startsWith('https://prova-worker.workers.dev/')) return originale(url, opzioni);
        window.__garminChiamate += 1;
        const corpo = JSON.parse(opzioni.body || '{}');
        window.__garminRichiesta = { auth: opzioni.headers?.Authorization, corpo, metodo: opzioni.method };
        const risposta = (stato, json) => new Response(JSON.stringify(json), { status: stato, headers: { 'content-type': 'application/json' } });
        if (opzioni.headers?.Authorization !== 'Bearer token-di-prova-molto-lungo-123') return risposta(401, { error: 'Non autorizzato' });
        const giorno = (indietro) => { const d = new Date(); d.setDate(d.getDate() - indietro); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
        return risposta(200, { source: 'garmin-connect-personal-api', from: corpo.from, to: corpo.to, retrievedAt: new Date().toISOString(),
          data: { hrv: { hrvSummaries: [{ calendarDate: giorno(1), lastNightAvg: 61, status: 'BALANCED' }, { calendarDate: giorno(0), lastNightAvg: 58 }] }, sleep: null, stress: [], heartRate: [{ date: giorno(0), data: { restingHeartRate: 49 } }],
            // una corsa di ieri (dati di esempio): l'app la riconosce dal tipo e la aggiunge da sola al calendario
            activities: [{ activityId: 9001, startTimeLocal: `${giorno(1)} 07:30:00`, duration: 42 * 60, distance: 8200, averageHR: 152, maxHR: 171, activityType: { typeKey: 'running' } }] }, errors: { stress: 'Garmin API: HTTP 404' } });
      };
    };
    await page.evaluate(mockWorker);
    await page.locator('a.cell', { hasText: 'Collegamento Garmin' }).click();
    await page.waitForSelector('text=Qui vedi quali dati arrivano da Garmin');
    // token sbagliato: messaggio chiaro, nessun dato
    await page.getByLabel('Indirizzo del Worker').fill('prova-worker.workers.dev');
    await page.getByLabel('Token', { exact: true }).fill('token-sbagliato-ma-abbastanza-lungo');
    await page.getByRole('button', { name: /Prova: ultimi 7 giorni/ }).click();
    await page.waitForSelector('.notice.danger:has-text("Token non valido")');
    // token giusto: stato di ogni categoria
    await page.getByLabel('Token', { exact: true }).fill('token-di-prova-molto-lungo-123');
    await page.getByRole('button', { name: /Prova: ultimi 7 giorni/ }).click();
    await page.waitForSelector('.card:has(h3:text-is("HRV")):has-text("Ricevuto")');
    assert.ok(await page.locator('.card:has(h3:text-is("Sonno")):has-text("Nessun dato")').count(), 'sonno: nessun dato');
    assert.ok(await page.locator('.card:has(h3:text-is("Stress")):has-text("Errore")').count(), 'stress: errore dichiarato');
    assert.ok(await page.locator('.card:has(h3:text-is("Body Battery")):has-text("Non arrivato")').count(), 'ciò che manca resta «non arrivato»');
    const richiesta = await page.evaluate(() => window.__garminRichiesta);
    assert.equal(richiesta.corpo.to, giorno(0), 'la prova arriva fino a oggi');
    assert.equal(richiesta.metodo, 'POST');
    await page.locator('.card:has(h3:text-is("HRV")) button:has-text("Mostra i campi")').click();
    assert.ok(await page.locator('.cell:has-text("hrvSummaries[].lastNightAvg")').count(), 'si vedono i campi veri della risposta');
    await shot('56-garmin-prova');
    // prima di salvare nulla di Garmin è nell'archivio né nel backup; indirizzo e token mai nel backup
    const nelBackup = () => page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return JSON.stringify(await createRepo(await openBackend()).exportBackup()); });
    assert.equal(/garmin|lastNightAvg/i.test(await nelBackup()), false, 'finché non si salva, nel backup non c\'è nulla di Garmin');
    assert.equal((await page.evaluate(() => Object.keys(localStorage).filter((k) => /garmin/i.test(k)))).length, 1, 'solo la configurazione sta sul dispositivo');
    // salvataggio nell'app: un record per giorno, senza duplicati se si salva due volte
    await page.getByRole('button', { name: /Salva questi giorni nell'app/ }).click();
    await page.waitForSelector('text=Nell\'app: 2 giorni di dati Garmin');
    await page.getByRole('button', { name: /Salva questi giorni nell'app/ }).click();
    await page.waitForTimeout(400);
    assert.ok(await page.locator('text=Nell\'app: 2 giorni di dati Garmin').count(), 'salvare due volte non duplica i giorni');
    // 0.35.0: la corsa è riconosciuta dal tipo («supposto dal nome»), aggiunta una volta sola con le sue misure; la fatica la scrive l'utente
    await page.waitForSelector('.cell:has-text("running"):has-text("supposto dal nome"):has-text("Corsa")');
    assert.ok(await page.getByRole('switch', { name: 'Aggiungi le attività al calendario' }).count(), 'interruttore della registrazione automatica');
    await shot('56b-garmin-tipi');
    const corse = await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return (await createRepo(await openBackend()).listEvents()).filter((e) => e.type === 'corsa'); });
    assert.equal(corse.length, 1, 'una corsa sola anche salvando due volte');
    assert.equal(corse[0].orologio.distanzaM, 8200);
    assert.equal(corse[0].actual.rpe, null, 'la fatica non si deduce');
    await vai('oggi');
    const suggCorsa = page.locator('.card.hint', { hasText: 'Corsa di ieri: quanto è stata faticosa?' });
    await suggCorsa.waitFor({ state: 'attached' });
    if (!(await suggCorsa.isVisible())) await page.getByRole('button', { name: /^Altri suggerimenti/ }).click();
    assert.match(await suggCorsa.textContent(), /8,2 km · 5:07 \/km · battito medio 152/, 'il suggerimento mostra le misure della corsa');
    await suggCorsa.getByRole('button', { name: 'Scrivi la fatica' }).click();
    await page.waitForSelector('.sheet:has-text("Com\'è andata?")');
    assert.equal(await page.locator('.sheet input').first().inputValue(), '42', 'i minuti sono quelli dell\'orologio');
    await page.locator('.sheet .rpe button', { hasText: /^6$/ }).click();
    await page.locator('.sheet').getByRole('button', { name: 'Salva' }).click();
    await page.waitForSelector('.sheet', { state: 'detached' });
    await page.waitForSelector('h2:text-is("Dall\'orologio")');
    assert.ok(await page.locator('.card:has-text("Distanza"):has-text("8,2")').count() && await page.locator('.card:has-text("Passo medio"):has-text("5:07")').count(), 'distanza e passo della corsa');
    assert.ok(await page.locator('.card:has-text("Battito medio"):has-text("152")').count(), 'battito medio');
    assert.ok(await page.locator('.card:has-text("Carico"):has-text("252")').count(), 'carico = fatica × minuti misurati');
    await shot('56c-corsa-orologio');
    await vai('profilo/garmin');
    await page.waitForSelector('text=Nell\'app: 2 giorni di dati Garmin');
    const dopo = await nelBackup();
    assert.ok(/garmin-\d{4}-\d{2}-\d{2}/.test(dopo), 'i giorni salvati sono nel backup');
    assert.equal(/token-di-prova|prova-worker/.test(dopo), false, 'token e indirizzo non sono nel backup');
    assert.equal(/BALANCED/.test(dopo), false, 'le interpretazioni di Garmin non si salvano');
    // Progressi riassume l'orologio in una riga (0.58.0) che porta alla schermata «Recupero», dove stanno i dati, i grafici e il giorno per giorno
    await vai('progressi');
    await page.locator('a.cell[href="#/progressi/recupero"]:has-text("Dall\'orologio")').click();
    await page.waitForSelector('h1:text-is("Progressi")');
    await page.waitForSelector('a[aria-current="page"]:text-is("Recupero")'); // Recupero è una delle quattro viste di Progressi
    const orologio = page.locator('.sec', { has: page.locator('h2:text-is("Dall\'orologio")') });
    await orologio.waitFor();
    assert.ok(await orologio.locator('.cell:has-text("ne servono almeno")').count(), 'con pochi giorni non si conclude');
    assert.equal(await orologio.getByRole('button', { name: 'Aggiorna da Garmin' }).count(), 1, 'c\'è il pulsante per aggiornare');
    await page.getByRole('button', { name: 'Spiegazione: Dall\'orologio' }).click();
    await sheet().locator('text=Non dicono se stai bene o male').waitFor();
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#layer .sh'));
    await shot('57-recupero-garmin');
    // il grafico di una misura sta sotto la sua riga; con pochi giorni non si disegna e lo dice
    await orologio.locator('button.cell', { hasText: 'HRV' }).first().click();
    await orologio.locator('text=Servono almeno 3 giorni con il dato').first().waitFor();
    await shot('58-recupero-schermata');
    // giorno per giorno: sensazioni e orologio insieme; il foglio del diario mostra i numeri dell'orologio di quel giorno
    await page.locator('.cell:has-text("Orologio HRV")').first().click();
    // (0.59.0) una riga sola sotto le domande: i numeri dell'orologio non guidano le risposte
    const rigaOrologio = page.locator('.sheet .con-info:has-text("Orologio")');
    await rigaOrologio.waitFor();
    assert.match(await rigaOrologio.textContent(), /HRV \d+/, 'nel foglio del diario ci sono i numeri dell\'orologio');
    assert.ok(await page.evaluate(() => { const g = document.querySelector('.sheet [aria-label^="Sensazione di recupero"]'); const righe = [...document.querySelectorAll('.sheet .con-info')].find((x) => x.textContent.includes('Orologio')); return !!(g.compareDocumentPosition(righe) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'i numeri dell\'orologio stanno dopo le domande');
    await page.getByRole('button', { name: 'Annulla' }).first().click();
    await page.waitForFunction(() => !document.querySelector('#layer .sh'));
    // cancellazione dei soli dati salvati
    await vai('profilo/garmin');
    await page.getByRole('button', { name: /Cancella i dati Garmin salvati/ }).click();
    await page.getByRole('button', { name: 'Cancella', exact: true }).last().click();
    await page.waitForFunction(() => !document.body.textContent.includes('Nell\'app: 2 giorni'));
    assert.equal(/garmin-\d{4}/.test(await nelBackup()), false, 'dopo la cancellazione non resta nulla');
    // scollega: indirizzo e token spariscono
    await page.getByRole('button', { name: /Scollega/ }).click();
    await page.getByRole('button', { name: 'Scollega', exact: true }).last().click();
    await page.waitForFunction(() => !Object.keys(localStorage).some((k) => /garmin/i.test(k)));
    // aggiornamento automatico: all'apertura, solo se Garmin è collegato, l'opzione è attiva e l'ultimo aggiornamento è vecchio
    const chiamate = () => page.evaluate(() => window.__garminChiamate);
    const giorniSalvati = () => page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return (await createRepo(await openBackend()).listGarminGiorni()).length; });
    await page.evaluate(() => localStorage.setItem('pu-garmin-collegamento', JSON.stringify({ url: 'https://prova-worker.workers.dev', token: 'token-di-prova-molto-lungo-123', auto: true })));
    await page.addInitScript(mockWorker);
    await page.reload(); await page.waitForSelector('.page');
    await page.waitForFunction(() => window.__garminChiamate >= 1, null, { timeout: 15000 });
    await page.waitForTimeout(800);
    assert.equal(await chiamate(), 1, 'all\'apertura i dati si aggiornano da soli, una volta');
    assert.equal(await giorniSalvati(), 2, 'e i giorni sono stati salvati');
    // riaprendo subito non si riscarica: l'ultimo aggiornamento è recente e l'ultimo tentativo pure
    await page.reload(); await page.waitForSelector('.page'); await page.waitForTimeout(1500);
    assert.equal(await chiamate(), 0, 'riaprendo entro poco tempo non parte nessuna chiamata');
    // opzione spenta: nessun aggiornamento automatico, nemmeno con dati vecchi
    await page.evaluate(async () => {
      const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
      await createRepo(await openBackend()).deleteGarminGiorni();
      localStorage.setItem('pu-garmin-collegamento', JSON.stringify({ url: 'https://prova-worker.workers.dev', token: 'token-di-prova-molto-lungo-123', auto: false }));
    });
    await page.reload(); await page.waitForSelector('.page'); await page.waitForTimeout(1500);
    assert.equal(await chiamate(), 0, 'con «Aggiorna da solo» spento non si scarica nulla');
    await page.evaluate(() => localStorage.removeItem('pu-garmin-collegamento'));
    await page.reload(); await page.waitForSelector('.page'); // toglie la simulazione di fetch
  }

  console.log('11. Tema chiaro e dimensioni di schermo');
  await vai('profilo/impostazioni'); await btn('Chiaro').click();
  for (const r of ['oggi', 'calendario', 'progressi', 'progressi/test', `schede/${seme.id}`, `schede/${seme.id}/progressione`, 'progressi/atleta', 'progressi/confronto', 'progressi/recupero', 'profilo/garmin', `schede/${seme.id}/resoconto`, 'schede/guidata', `seduta/${w1.id}`]) { await vai(r); await shot(`25-chiaro-${r.replace(/\//g, '-')}`); }
  await vai('profilo/impostazioni'); await btn('Scuro').click();
  for (const [w, hgt, nome] of [[320, 568, 'iphone-320'], [375, 667, 'iphone-se'], [430, 932, 'iphone-max'], [768, 1024, 'tablet'], [1280, 800, 'desktop']]) {
    await page.setViewportSize({ width: w, height: hgt });
    for (const r of ['oggi', 'calendario', 'progressi', 'progressi/storico', 'schede', 'esercizi', 'profilo', 'profilo/promemoria', 'progressi/test', `schede/${seme.id}`, `schede/${seme.id}/progressione`, 'progressi/atleta', 'progressi/confronto', 'progressi/recupero', 'profilo/garmin', `schede/${seme.id}/resoconto`, 'schede/guidata', 'progressi/esercizio/back_squat', `seduta/${wss.id}`]) { await vai(r); await shot(`26-${nome}-${r.replace(/\//g, '-')}`); }
    for (const r of ['profilo/dati', 'profilo/dati/0', 'attivita/nuova', 'esercizi/nuovo']) { await vai(r); await shot(`26-${nome}-${r.replace(/\//g, '-')}`); await controlloModuli(page, `26-${nome}-${r}`); }
  }
  // testi molto lunghi, anche senza spazi: devono andare a capo senza allargare la pagina (schermo piccolo compreso)
  await page.setViewportSize({ width: 320, height: 568 });
  const lungo = await page.evaluate(async (g) => {
    const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
    const r = createRepo(await openBackend());
    const e = await r.saveEvent({ type: 'ultimate', date: g, title: 'Supercalifragilistichespiralidosoallenamentoconnomesenzaspazi', location: 'Palazzetto "Città di Castelfranco Veneto", via dei Giardini 123', plannedMin: 90 });
    return e.id;
  }, giorno(1));
  for (const r of ['oggi', `attivita/${lungo}`, `attivita/${lungo}/modifica`, 'attivita/nuova']) { await vai(r); await shot(`28-lungo-${r.split('/')[0]}`); }
  await page.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); await createRepo(await openBackend()).deleteEvent(id); }, lungo);
  // menu e campi dentro i pannelli (prescrizione di un esercizio)
  await page.setViewportSize({ width: 390, height: 844 });
  await vai('schede/nuova');
  await btn('Aggiungi esercizio').click();
  await page.getByLabel('Cerca esercizio').fill('goblet');
  await sheet().locator('.rowmain', { hasText: 'Goblet squat' }).first().click();
  await page.waitForSelector('.sheet .ttl:text("Goblet squat")');
  await controlloModuli(page, '28-pannello-prescrizione');
  await sheet().getByRole('button', { name: 'Fine' }).click();
  await page.setViewportSize({ width: 375, height: 667 });
  await vai('progressi/storico'); await page.locator('a.cell[href^="#/seduta/"]').first().click(); await page.waitForSelector('.sessionbar'); await shot('27-seduta-375');

  console.log('11b. Dimensioni del testo di iPhone: la più piccola e la più grande ammesse');
  // Su iPhone la base dei testi segue le Impostazioni (entro 15–23 px). Qui la si forza sulla radice, come farebbe iOS.
  const baseTesto = async (px) => page.evaluate((v) => { let t = document.getElementById('prova-testo'); if (!t) { t = document.createElement('style'); t.id = 'prova-testo'; document.head.append(t); } t.textContent = v ? `html { font-size: ${v}px !important; }` : ''; }, px);
  for (const [px, larghezze] of [[23, [320, 390]], [15, [390]]]) {
    for (const w of larghezze) {
      await page.setViewportSize({ width: w, height: w === 320 ? 568 : 844 });
      for (const r of ['oggi', 'calendario', 'progressi', 'schede', `schede/${seme.id}`, 'profilo', 'profilo/dati', 'profilo/dati/3', `seduta/${wss.id}`]) {
        await vai(r); await baseTesto(px); await page.waitForTimeout(120);
        await shot(`29-testo${px}-${w}-${r.replace(/\//g, '-')}`);
        if (px === 15) {
          // con il testo piccolo i campi restano almeno a 16 px: altrimenti iPhone ingrandisce la pagina quando li tocchi
          const piccoli = await page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=file]), select, textarea')].filter((el) => el.offsetParent && parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => `${el.getAttribute('aria-label') || el.name || el.type} ${getComputedStyle(el).fontSize}`));
          assert.deepEqual(piccoli, [], `campi sotto i 16 px con il testo piccolo (${r}): ${piccoli.join(', ')}`);
        }
      }
    }
  }
  await baseTesto(null);
  await page.setViewportSize({ width: 390, height: 844 });

  console.log('12. Uso offline');
  const sw = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()));
  if (!sw) nota('service worker non registrato'); else {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForTimeout(1200);
    // Chromium: rete spenta dal contesto. WebKit di Playwright con rete spenta e service worker dà un errore interno al ricaricamento
    // (limite dello strumento, non dell'app): lì si spegne il server locale, e il service worker deve rispondere da solo.
    const porta = server.address().port;
    const rete = async (accesa) => {
      if (MOTORE === 'chromium') return ctx.setOffline(!accesa);
      if (accesa) await new Promise((r) => server.listen(porta, r));
      else { server.closeAllConnections(); await new Promise((r) => server.close(r)); }
    };
    await rete(false);
    await page.reload({ timeout: 15000 });
    await page.waitForSelector('.page', { timeout: 15000 });
    await page.goto(base + 'index.html', { timeout: 15000 });
    await page.waitForSelector('.page', { timeout: 15000 });
    console.log('   app caricata offline, anche da /index.html');
    await rete(true);
  }

  await browser.close(); server.close();
  // Unico errore ammesso, e solo qui: nella sezione 10 la prova cancella di proposito l'archivio sotto i piedi dell'app, che si
  // ricarica da sola (db.onversionchange). Se in quell'istante qualcosa sta ancora scrivendo, WebKit lo segnala con
  // «InvalidStateError … connection is closing» (Chromium no). Succede solo per quella cancellazione voluta; ogni altro errore resta un fallimento.
  const atteso = (e) => /^console \[10\. Backup, azzeramento e ripristino\]: InvalidStateError: .*database connection is closing/.test(e);
  const veri = errori.filter((e) => !atteso(e));
  const ammessi = errori.filter(atteso);
  if (ammessi.length) console.log(`\n(Ammesso: ${new Set(ammessi).size} errore per la cancellazione volontaria dell'archivio nella sezione 10 — vedi il commento nel codice.)`);
  if (veri.length) { console.log('\nERRORI NELLA CONSOLE:'); [...new Set(veri)].forEach((e) => console.log(' - ' + e)); }
  console.log(problemi.length ? `\nSegnalazioni (${problemi.length}):` : '\nNessuna segnalazione di impaginazione.');
  problemi.forEach((p) => console.log(' - ' + p));
  const esito = veri.length || problemi.length ? 'NON SUPERATO' : 'SUPERATO';
  console.log(`\n${MOTORE.toUpperCase()} (prova completa): ${esito}${MOTORE === 'webkit' ? ' — verifica del motore WebKit, non equivale a Safari su iPhone fisico.' : ''}`);
  process.exit(veri.length || problemi.length ? 1 : 0);
})().catch((e) => { console.error('\nPROVA FALLITA:', e.message); process.exit(1); });
