// Prova completa nel browser (Playwright) su schermo da telefono, con i flussi reali dell'app.
// Uso: npm run test:browser — screenshot nella cartella indicata da SHOTS (predefinita: ./prova-schermate).
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

const SHOTS = process.env.SHOTS || path.join(__dirname, '..', 'prova-schermate');
fs.mkdirSync(SHOTS, { recursive: true });
const problemi = [];
const nota = (m) => { problemi.push(m); console.log('  ! ' + m); };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const giorno = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

async function controlloLayout(page, nome) {
  const r = await page.evaluate(() => {
    const out = { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 || document.getElementById('view').scrollWidth > document.getElementById('view').clientWidth + 1, piccoli: [], tagliati: [] };
    const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('.sr'); };
    for (const el of document.querySelectorAll('button, a.btn, a.cell, a.tab, a.chip, a.back, a.navbtn, a.iconbtn, input:not([type=file]):not([type=checkbox]), select, textarea')) {
      if (!vis(el)) continue;
      const b = el.getBoundingClientRect();
      if (b.height < 40 || b.width < 36) out.piccoli.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 22)}" ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    for (const el of document.querySelectorAll('.back span')) if (vis(el) && el.scrollWidth > el.clientWidth + 1) out.tagliati.push(`indietro: ${el.textContent}`);
    for (const el of document.querySelectorAll('.btn, .cell .t, .chip, .tab span')) {
      if (vis(el) && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible' && getComputedStyle(el).textOverflow !== 'ellipsis') out.tagliati.push((el.textContent || '').trim().slice(0, 30));
    }
    return out;
  });
  if (r.overflow) nota(`${nome}: scorrimento orizzontale`);
  if (r.piccoli.length) nota(`${nome}: controlli piccoli: ${[...new Set(r.piccoli)].slice(0, 6).join(' | ')}`);
  if (r.tagliati.length) nota(`${nome}: testi tagliati: ${[...new Set(r.tagliati)].slice(0, 4).join(' | ')}`);
  await controlloBarre(page, nome);
  await controlloSpazi(page, nome);
  // di nuovo con la pagina scorsa: il titolo compatto compare accanto ai pulsanti
  try {
    const scorso = await page.evaluate(() => { const v = document.getElementById('view'); if (v.scrollHeight <= v.clientHeight + 200) return false; v.scrollTop = 300; return true; });
    if (scorso) { await page.waitForTimeout(350); await controlloBarre(page, nome + ' (scorsa)'); await page.evaluate(() => { document.getElementById('view').scrollTop = 0; }); }
  } catch (e) { console.log(`  (${nome}: controllo a pagina scorsa saltato: ${e.message.split('\n')[0]})`); }
}

// Spaziature e sovrapposizioni: schede, liste e avvisi uno sotto l'altro devono avere sempre lo stesso respiro (mai
// attaccati), e nessun pulsante o campo deve coprirne un altro né stargli addosso nella stessa riga.
async function controlloSpazi(page, nome) {
  const r = await page.evaluate(() => {
    const out = [];
    const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.position !== 'fixed' && !el.closest('.sr, svg, #layer, .restpill, .banner-update'); };
    const nom = (el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} «${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 22)}»`;
    const BLOCCO = '.card, .list, .notice, .sec, section, .segmented, .chips, .hint, .empty, .btn.block, .stack, .grid2, .grid-wide, .ring-wrap';
    // 1. blocchi consecutivi nello stesso contenitore
    for (const parent of document.querySelectorAll('#view .page, #view .sec, #view .stack, #view .card')) {
      const kids = [...parent.children].filter((c) => vis(c) && c.matches(BLOCCO) && getComputedStyle(c).position !== 'sticky');
      for (let i = 1; i < kids.length; i++) {
        const a = kids[i - 1].getBoundingClientRect(); const b = kids[i].getBoundingClientRect();
        const gap = b.top - a.bottom;
        if (gap < 6 && b.top >= a.top) out.push(`attaccati (${Math.round(gap)} px): ${nom(kids[i - 1])} e ${nom(kids[i])}`);
      }
    }
    // 2. controlli che si coprono (esclusi i contenitori e i contenuti di uno stesso controllo)
    const ctl = [...document.querySelectorAll('#view button, #view a[href], #view input:not([type=hidden]):not(.sr), #view select, #view textarea, #tabbar a')].filter((e) => vis(e) && !e.closest('.sr') && e.getAttribute('tabindex') !== '-1' || e.matches('input[type=checkbox]'));
    const rects = ctl.map((e) => [e, e.getBoundingClientRect()]);
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const [a, ra] = rects[i]; const [b, rb] = rects[j];
      if (a.contains(b) || b.contains(a)) continue;
      // barre fisse e barra delle schede: il contenuto scorre sotto di loro, non è una sovrapposizione
      const fissa = (e) => e.closest('.nav, .sessionbar, #tabbar, .sheet');
      if (!!fissa(a) !== !!fissa(b)) continue;
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left); const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 2 && h > 2) out.push(`si coprono: ${nom(a)} e ${nom(b)}`);
    }
    // 3. pulsanti nella stessa riga troppo vicini
    for (const parent of document.querySelectorAll('#view .row, #view .stack, #view .grid2, #view .acts, #view .chips')) {
      const kids = [...parent.children].filter((c) => vis(c) && c.matches('.btn, .chip, .iconbtn, button, .card.tap'));
      for (let i = 1; i < kids.length; i++) {
        const a = kids[i - 1].getBoundingClientRect(); const b = kids[i].getBoundingClientRect();
        const stessaRiga = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4;
        const gapX = b.left - a.right;
        if (stessaRiga && gapX >= 0 && gapX < 5 && !parent.matches('.segmented')) out.push(`troppo vicini (${Math.round(gapX)} px): ${nom(kids[i - 1])} e ${nom(kids[i])}`);
      }
    }
    return out;
  });
  for (const m of [...new Set(r)].slice(0, 6)) nota(`${nome}: ${m}`);
}

// Barre e pannelli: i pulsanti e il titolo non si devono sovrapporre (è già successo: «Salva» sopra «Nuova attività»),
// il pulsante a destra deve stare a destra, il documento non deve scorrere e la barra delle schede deve toccare il fondo.
async function controlloBarre(page, nome) {
  const r = await page.evaluate(() => {
    const out = [];
    const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const incrocia = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    const nom = (el) => (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).toString().trim().slice(0, 24);
    const gruppi = [];
    for (const nav of document.querySelectorAll('.nav')) {
      const t = nav.querySelector('.ctitle');
      const voci = [...nav.querySelectorAll('.left > *, .right > *')].filter(vis);
      if (t && vis(t) && +getComputedStyle(t).opacity > 0.5) voci.push(t);
      gruppi.push({ voci, contenitore: nav, destra: nav.querySelector('.right'), tipo: 'barra' });
    }
    for (const bar of document.querySelectorAll('.sheet-bar')) gruppi.push({ voci: [...bar.children].filter((c) => vis(c) && (c.textContent || '').trim()), contenitore: bar, destra: bar.querySelector('.r'), tipo: 'pannello' });
    for (const g of gruppi) {
      const rr = g.voci.map((el) => [el, el.getBoundingClientRect()]);
      for (let i = 0; i < rr.length; i++) for (let j = i + 1; j < rr.length; j++) if (incrocia(rr[i][1], rr[j][1])) out.push(`${g.tipo}: «${nom(rr[i][0])}» si sovrappone a «${nom(rr[j][0])}»`);
      if (g.destra && vis(g.destra) && g.destra.children.length) {
        const c = g.contenitore.getBoundingClientRect(); const d = g.destra.getBoundingClientRect();
        if (d.right < c.right - 30 || d.left < c.left + c.width / 2 - 1) out.push(`${g.tipo}: i pulsanti a destra non stanno a destra (${Math.round(d.left)}–${Math.round(d.right)} su ${Math.round(c.width)})`);
      }
    }
    const se = document.scrollingElement;
    if (se.scrollTop !== 0 || se.scrollLeft !== 0) out.push(`il documento è scorso (${se.scrollTop})`);
    const tb = document.getElementById('tabbar');
    if (tb && vis(tb) && Math.abs(tb.getBoundingClientRect().bottom - innerHeight) > 1) out.push(`la barra delle schede non tocca il fondo (${Math.round(tb.getBoundingClientRect().bottom)} su ${innerHeight})`);
    return out;
  });
  for (const m of [...new Set(r)].slice(0, 5)) nota(`${nome}: ${m}`);
}

// Controlli sui moduli: etichette su una riga, campi allineati, frecce dei menu, nessun segnaposto doppio,
// caselle di spunta di dimensione normale, nessun contorno del browser sui campi.
async function controlloModuli(page, nome) {
  const r = await page.evaluate(() => {
    const out = { vanno_a_capo: [], allineamento: [], senzaFreccia: 0, doppioni: 0, caselle: [], contorno: [] };
    for (const l of document.querySelectorAll('.formcell:not(.col) > label')) if (l.getBoundingClientRect().height > 28) out.vanno_a_capo.push(l.textContent);
    for (const g of document.querySelectorAll('.grid2, .row')) {
      const campi = [...g.children].filter((c) => c.classList.contains('field')).map((c) => c.querySelector('input,select,textarea')).filter(Boolean);
      if (campi.length > 1 && new Set(campi.map((c) => Math.round(c.getBoundingClientRect().top))).size > 1) out.allineamento.push(campi.map((c) => c.getAttribute('aria-label') || c.placeholder || c.tagName).join('/'));
    }
    for (const s of document.querySelectorAll('select')) if (getComputedStyle(s).backgroundImage === 'none') out.senzaFreccia += 1;
    for (const i of document.querySelectorAll('.formcell input')) if (i.type !== 'checkbox' && i.placeholder && [...i.parentElement.querySelectorAll('.unit')].some((u) => u.textContent.trim() === i.placeholder)) out.doppioni += 1;
    for (const c of document.querySelectorAll('input[type=checkbox]:not([role=switch])')) { const b = c.getBoundingClientRect(); if (b.width > 26 || b.height > 26) out.caselle.push(`${Math.round(b.width)}x${Math.round(b.height)}`); }
    for (const i of document.querySelectorAll('input:not([type=checkbox]), textarea, select')) { i.focus(); if (getComputedStyle(i).outlineStyle !== 'none') out.contorno.push(i.getAttribute('aria-label') || i.tagName); i.blur(); }
    return out;
  });
  if (r.vanno_a_capo.length) nota(`${nome}: etichette a capo: ${r.vanno_a_capo.join(' | ')}`);
  if (r.allineamento.length) nota(`${nome}: campi non allineati: ${r.allineamento.slice(0, 3).join(' | ')}`);
  if (r.senzaFreccia) nota(`${nome}: ${r.senzaFreccia} menu senza freccia`);
  if (r.doppioni) nota(`${nome}: segnaposto uguale all'unità`);
  if (r.caselle.length) nota(`${nome}: caselle di spunta fuori misura ${r.caselle[0]}`);
  if (r.contorno.length) nota(`${nome}: contorno del browser sui campi: ${[...new Set(r.contorno)].slice(0, 3).join(', ')}`);
}

(async () => {
  const { creaServer } = await import('./serve.js');
  const server = creaServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true, locale: 'it-IT', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errori = [];
  page.on('pageerror', (e) => errori.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errori.push('console: ' + m.text()); });
  const shot = async (nome) => { await page.waitForTimeout(300); await page.waitForFunction(() => document.getAnimations().filter((x) => x.playState === 'running' && !(x instanceof CSSTransition) && x.effect?.getTiming?.().iterations !== Infinity).length === 0, null, { timeout: 3000 }).catch(() => {}); await page.screenshot({ path: path.join(SHOTS, nome + '.png') }); await controlloLayout(page, nome); };
  const btn = (name, o = {}) => page.getByRole('button', { name, ...o }).first();
  // attende la fine delle animazioni finite (le entrate dei pannelli e delle schermate), non di quelle continue
  const fermo = () => page.waitForFunction(() => document.getAnimations().filter((x) => x.playState === 'running' && !(x instanceof CSSTransition) && x.effect?.getTiming?.().iterations !== Infinity).length === 0, null, { timeout: 3000 });
  const sheet = () => page.locator('.sheet');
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
    await sheet().locator('button.cell', { hasText: nome }).first().click();
    await page.waitForSelector(`.sheet .sheet-bar .ttl:text("${nome}")`);
    if (nome === 'Goblet squat') await shot('02-prescrizione');
    await sheet().getByRole('button', { name: 'Fine' }).click();
  }
  for (const g of ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica']) await page.getByRole('button', { name: g, exact: true }).click();
  await shot('03-editor-scheda');
  await btn('Salva scheda').click();
  await page.waitForSelector('text=Scheda attuale');
  await shot('04-scheda-dettaglio');

  console.log('3. Seduta prevista oggi: inserimento rapido, timer, chiusura');
  await vai('oggi');
  await page.waitForSelector('text=Oggi tocca a te'); // scheda in evidenza con la seduta prevista
  await shot('05-oggi-con-scheda');
  await btn('Inizia la seduta').click();
  await page.waitForSelector('.panel');
  await shot('06-seduta-serie-attiva');
  // come un utente vero: scrive il carico e passa alle ripetizioni (senza Tab), poi tocca «Fatta»
  await page.getByLabel('carico (kg)').fill('20');
  await page.getByLabel('ripetizioni (ripetizioni)').click();
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'ripetizioni (ripetizioni)', 'il fuoco deve restare sul campo toccato');
  await page.getByLabel('ripetizioni (ripetizioni)').fill('8');
  await btn('7', { exact: true }).click();
  await page.getByLabel('carico (kg)').fill('20');
  await btn('Fatta', { exact: true }).click();
  await page.waitForSelector('.setrow.done');
  assert.match(await page.locator('.setrow.done').first().textContent(), /20 kg × 8/, 'il valore scritto subito prima di «Fatta» va salvato');
  // timer di recupero partito da solo
  await page.waitForSelector('.restpill');
  const t1 = await page.locator('.restpill .time').textContent();
  await btn('Aggiungi 15 secondi').click();
  const t2 = await page.locator('.restpill .time').textContent();
  const sec = (t) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
  assert.ok(sec(t2) > sec(t1), `+15 s deve allungare il recupero (${t1} → ${t2})`);
  await shot('07-timer-recupero');
  await btn('Chiudi il timer').click();
  await btn('Copia precedente', { exact: true }).click();
  assert.equal(await page.getByLabel('carico (kg)').inputValue(), '20', 'Copia precedente deve riportare 20 kg');
  await btn('Fatta', { exact: true }).click();
  await page.getByLabel('carico (kg)').fill('22,5'); await page.getByLabel('carico (kg)').press('Tab');
  await btn('Aumenta carico').click();
  assert.equal(await page.getByLabel('carico (kg)').inputValue(), '25', 'Stepper +2,5 da 22,5');
  await btn('Fatta', { exact: true }).click();
  await page.getByLabel('durata (secondi)').fill('30'); await page.getByLabel('durata (secondi)').press('Tab');
  await btn('Dx', { exact: true }).click();
  await btn('Fatta', { exact: true }).click();
  await shot('08-seduta-unilaterale');
  await page.locator('.sessionbar').getByRole('button', { name: 'Termina' }).click();
  await page.waitForSelector('.sheet .ttl:text("Termina seduta")');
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
  await page.locator('label.field', { hasText: 'Partite previste' }).locator('input').fill('6');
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
  await btn('Aggiungi attività').click();
  await page.waitForSelector('h1:text("Coppa di prova")');
  await shot('12-torneo');
  await vai('oggi');
  await page.waitForSelector('text=Coppa di prova tra 2 giorni');
  const testo = await page.locator('.hint', { hasText: 'Coppa di prova' }).textContent();
  assert.match(testo, /Valuta/, 'il suggerimento invita a valutare');
  assert.ok(!/vietat|niente palestra|non fare/i.test(testo), 'niente regole rigide');
  await page.locator('.hint', { hasText: 'Coppa di prova' }).getByRole('button', { name: 'Perché?' }).click();
  await page.waitForSelector('text=Incertezza: alta');
  await shot('13-oggi-suggerimento');

  console.log('5. Allenamento di Ultimate svolto con carico');
  await vai(`attivita/nuova?tipo=ultimate&data=${giorno(0)}`);
  await btn('Aggiungi attività').click();
  await page.waitForSelector('text=Com\'è andata?');
  await btn('Svolta').click();
  await sheet().locator('label.field', { hasText: 'Durata' }).locator('input').fill('90');
  await sheet().getByRole('group', { name: /Sforzo/ }).getByRole('button', { name: '7', exact: true }).click();
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForSelector('text=Carico registrato');
  assert.ok(await page.locator('.mid', { hasText: '630' }).count(), 'carico 90 × 7 = 630');

  console.log('6. Seduta prevista domani: saltata, poi annullato l\'esito');
  await vai(`calendario/giorno/${giorno(1)}`);
  await page.locator('.cell', { hasText: 'Seduta A' }).first().click();
  await sheet().locator('button.cell', { hasText: 'Segna come saltata' }).click();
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
  await sheet().locator('label.field', { hasText: 'Risultato' }).locator('input').fill('40,5');
  await sheet().locator('label.field', { hasText: 'Protocollo' }).locator('input').fill('mani sui fianchi, 3 prove');
  await sheet().getByRole('button', { name: 'Salva' }).click();
  await page.waitForTimeout(500);
  await page.waitForSelector('text=I tuoi test');
  assert.match(await page.locator('.cell', { hasText: 'CMJ' }).first().textContent(), /40,5 cm/);
  await shot('16-test');

  // ripetizioni massime a corpo libero: nessun limite a 10 (trazioni, 12 ripetizioni)
  await vai('progressi/test');
  await btn('Registra un risultato').click();
  await sheet().locator('select').selectOption({ label: 'Ripetizioni massime (a corpo libero)' });
  await sheet().locator('.field', { hasText: 'Esercizio' }).getByRole('button').click();
  await page.getByLabel('Cerca esercizio').fill('trazioni');
  await page.locator('.sheet button.cell', { hasText: 'Trazioni alla sbarra' }).first().click();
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
  await page.locator('button.card', { hasText: 'Seduta libera' }).click();
  await page.waitForSelector('.sessionbar');
  await btn('Aggiungi esercizio').click();
  await page.getByLabel('Cerca esercizio').fill('trazioni');
  await page.locator('.sheet button.cell', { hasText: 'Trazioni alla sbarra' }).first().click();
  await page.waitForSelector('.panel');
  await page.waitForSelector('text=Se lasci vuoto vale il tuo peso corporeo (76 kg)');
  await page.getByLabel('ripetizioni (ripetizioni)').fill('12');
  await btn('Fatta', { exact: true }).click();
  await page.waitForSelector('.setrow.done');
  assert.match(await page.locator('.setrow.done').first().textContent(), /76 kg \(corpo\) × 12/, 'peso corporeo inserito in automatico');
  // con una zavorra, il carico scritto vale così com'è
  await page.locator('.setrow', { hasText: 'da fare' }).first().click();
  await page.getByLabel('carico (kg)').fill('86');
  await page.getByLabel('ripetizioni (ripetizioni)').fill('8');
  await btn('Fatta', { exact: true }).click();
  assert.match(await page.locator('.setrow.done').nth(1).textContent(), /86 kg × 8/);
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
  });
  await vai('progressi/esercizio/pull_up');
  await page.waitForSelector('text=Più ripetizioni');
  assert.ok(await page.locator('.card:has-text("Più ripetizioni") .mid:text-is("12")').count(), 'record di 12 ripetizioni visibile');
  assert.ok(await page.locator('text=Ripetizioni a corpo libero').count(), 'grafico delle ripetizioni a corpo libero');
  assert.ok(await page.locator('text=/Carico (totale )?più alto per seduta/').count(), 'con una zavorra registrata (86 kg) compaiono le schede di carico (carico totale, perché le trazioni usano il peso corporeo)');
  await shot('18b-trazioni');
  assert.ok(await page.evaluate(() => getComputedStyle(document.body).touchAction === 'manipulation'), 'doppio tocco senza zoom');

  console.log('9. Progressi e storico');
  await vai('progressi');
  await page.waitForSelector('text=Costanza');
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
  await shot('20-esercizio');
  await vai('esercizi/sled_push');
  await page.waitForSelector('text=Cerca su YouTube'); // nessun video curato: resta la ricerca di ripiego
  await vai('profilo');
  await page.waitForSelector('.cell:has-text("Versione")');
  const ver = fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8').match(/"version": "([^"]+)"/)[1];
  assert.ok(await page.locator(`.cell:has-text("Versione") .v:text-is("${ver}")`).count(), `Profilo mostra la versione ${ver}`);
  await page.waitForFunction(() => {
    const c = [...document.querySelectorAll('.cell')].find((x) => x.textContent.includes('Identificativo'));
    return /^[0-9a-f]{12}$|non disponibile/.test(c?.querySelector('.num')?.textContent || '');
  });
  await shot('21-profilo');
  await vai('profilo/dati'); await shot('22-profilo-dati'); await controlloModuli(page, '22-profilo-dati');
  // un valore con unità: niente segnaposto doppio e il salvataggio riporta al Profilo
  await page.getByLabel(/Età/).fill('19');
  await page.getByRole('button', { name: 'Salva', exact: true }).first().click();
  await page.waitForSelector('h1:text("Profilo")');
  await vai('profilo/dati');
  assert.equal(await page.getByLabel(/Età/).inputValue(), '19', 'il valore del profilo è stato salvato');
  await vai('profilo/impostazioni'); await shot('23-impostazioni');

  console.log('9b. Modifica, cancellazione e recupero');
  // attività eliminata e recuperata con «Annulla»
  await vai(`calendario/giorno/${giorno(2)}`);
  await page.locator('a.cell', { hasText: 'Coppa di prova' }).first().click();
  await page.waitForSelector('h1:text("Coppa di prova")');
  await page.locator('.cell', { hasText: 'Elimina' }).click();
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
  await page.waitForSelector('text=I tuoi test');
  // seduta annullata e ripristinata, cambio data, riapertura rifiutata con un'altra in corso
  await vai('progressi/storico');
  await page.locator('a.cell[href^="#/seduta/"]:has(.status.parziale)').first().click();
  await page.waitForSelector('.sessionbar .status.parziale');
  const urlSeduta = page.url();
  await btn('Annulla questa seduta').click();
  await sheet().getByRole('button', { name: 'Annulla la seduta' }).click();
  await page.waitForSelector('.sessionbar .status.annullata');
  await btn('Ripristina la seduta').click();
  await page.waitForSelector('.sessionbar .status.parziale');
  await page.locator('.cell', { hasText: 'Cambia data' }).click();
  await sheet().locator('input[type=date]').fill(giorno(-1));
  await sheet().getByRole('button', { name: 'Fine' }).click();
  await page.waitForSelector('.toast:has-text("Data aggiornata")');
  await vai('oggi');
  await page.locator('button.card', { hasText: 'Seduta libera' }).click();
  await page.waitForSelector('.sessionbar .status, .sessionbar button:has-text("Termina")');
  const urlLibera = page.url();
  await page.goto(urlSeduta); await page.waitForTimeout(300);
  await page.locator('.cell', { hasText: 'Riapri per continuare' }).click();
  await page.waitForSelector('.toast:has-text("già una seduta in corso")');
  assert.ok(await page.locator('.sessionbar .status.parziale').count(), 'la seduta resta chiusa');
  await page.goto(urlLibera); await page.waitForTimeout(300);
  await btn('Annulla questa seduta').click();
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
  await vai('schede'); await page.waitForSelector('text=Chiedi una scheda a Claude'); await shot('29-schede-con-claude');
  await page.locator('a.cell', { hasText: 'Chiedi una scheda a Claude' }).click();
  await page.waitForSelector('text=Cosa viene copiato');
  await shot('30-chiedi-a-claude');
  await controlloModuli(page, '30-chiedi-a-claude');
  await btn('Mostra il testo completo').click();
  const testoRichiesta = await page.getByLabel('Testo completo della richiesta').inputValue();
  assert.ok(!testoRichiesta.includes('Nome Prova'), 'il nome non viene mai copiato');
  assert.ok(!testoRichiesta.includes('nota privata'), 'le note libere non sono incluse di default');
  assert.ok(testoRichiesta.includes('"schemaVersion": 1') && testoRichiesta.includes('"allowedExercises"') && testoRichiesta.includes('Prova forza'), 'riepilogo con dati reali');
  assert.ok(testoRichiesta.includes('"limitazioni": "nessuna"'));
  assert.ok(testoRichiesta.includes('BASE METODOLOGICA') && testoRichiesta.includes('MB6 [coach]'), 'la base metodologica è inclusa di default');
  assert.ok(testoRichiesta.indexOf('BASE METODOLOGICA') < testoRichiesta.indexOf('DATI (JSON)'));
  await btn('Copia la richiesta').click();
  await page.waitForSelector('.toast:has-text("Copiato")');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), testoRichiesta, 'gli appunti contengono esattamente il testo mostrato');
  await page.getByRole('switch', { name: 'Test atletici' }).click();
  await page.waitForFunction(() => !document.querySelector('textarea[aria-label="Testo completo della richiesta"]').value.includes('"tests"'));
  await page.getByRole('switch', { name: 'Base metodologica' }).click();
  await page.waitForFunction(() => !document.querySelector('textarea[aria-label="Testo completo della richiesta"]').value.includes('BASE METODOLOGICA'));
  await page.getByRole('switch', { name: 'Base metodologica' }).click(); // si rimette
  await page.waitForFunction(() => document.querySelector('textarea[aria-label="Testo completo della richiesta"]').value.includes('MB19 ['));
  await page.getByRole('switch', { name: 'Limitazioni e infortuni' }).click();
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
  await sheet().getByRole('button', { name: 'Fine' }).click();
  // fino all'approvazione la scheda non cambia
  assert.equal(await page.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const r = createRepo(await openBackend()); return (await r.listProgramsFull()).find((p) => p.isCurrent).versions.length; }), 1);
  await btn('Approva').click();
  await sheet().getByRole('button', { name: 'Approva' }).click();
  await page.waitForSelector('h1:text("Prova forza")');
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
  await page.waitForSelector('.sheet h2:text("Ripristinare questo backup?")');
  await shot('24-ripristino');
  await btn('Sostituisci').click();
  await vai('progressi/storico'); await page.waitForSelector('.cell:has-text("Allenamento di Ultimate")');
  await page.reload(); await page.waitForSelector('.cell .status.parziale');
  await vai('schede/claude'); await page.waitForSelector('.cell:has-text("Blocco potenza in stagione") .status:has-text("Approvata")');
  console.log('   dati ripristinati e persistenti dopo il ricaricamento');
  fs.writeFileSync(path.join(SHOTS, 'rotto.json'), '{"app":"altro"}');
  await vai('profilo/backup');
  await page.setInputFiles('input[type=file]', path.join(SHOTS, 'rotto.json'));
  await page.waitForSelector('.sheet h2:text("Backup non valido")');
  await sheet().getByRole('button', { name: 'Chiudi' }).click();

  console.log('10b. Revisione: navigazione, recupero, finestre, tornei per giornata, profilo, sostituzione, promemoria, grafici');
  // navigazione: «Allenamento» contiene Schede ed Esercizi
  await vai('oggi');
  await page.locator('#tabbar a.tab', { hasText: 'Allenamento' }).click();
  await page.waitForSelector('h1:text("Allenamento")');
  await page.locator('.segmented a', { hasText: 'Esercizi' }).click();
  await page.waitForSelector('input[type=search]');
  assert.equal(await page.locator('#tabbar a.tab[aria-current="page"]').textContent().then((t) => t.trim()), 'Allenamento', 'la voce resta evidenziata negli esercizi');

  // diario del recupero (facoltativo) e finestre: sfondo inerte, protezione dalle modifiche perse, Esc, fuoco di ritorno
  await vai('oggi');
  await page.waitForSelector('text=Come stai oggi?');
  await btn('Registra', { exact: true }).click();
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
  await page.waitForSelector('text=Carico registrato');
  assert.equal(await page.locator('text=ripartito in parti uguali').count(), 0, 'con le giornate registrate nessun carico è stimato');

  // profilo: valori impossibili bloccati con il messaggio accanto al campo
  await vai('profilo/dati');
  await page.getByLabel('Età (anni)').fill('150');
  await btn('Salva profilo').click();
  await page.waitForSelector('#err-eta:not([hidden])');
  assert.match(await page.locator('#err-eta').textContent(), /da 10 a 99/);
  assert.equal(await page.getByLabel('Età (anni)').getAttribute('aria-invalid'), 'true');
  await shot('42-profilo-errore');
  assert.ok(page.url().endsWith('profilo/dati'), 'con un errore non si salva e non si esce');
  await page.getByLabel('Età (anni)').fill('19');
  await page.getByLabel('Peso corporeo (kg)').fill('76,5');
  await btn('Salva profilo').click();
  await page.waitForFunction(() => location.hash === '#/profilo');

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
  await page.getByLabel('Cerca esercizio').fill('goblet');
  await page.locator('.sheet button.cell', { hasText: 'Goblet squat' }).first().click();
  await page.waitForSelector('text=restano 2 serie');
  await page.waitForSelector('text=Salvato');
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
  await page.waitForSelector('a.cell:has-text("Curl con bilanciere")');
  assert.ok(await page.locator('a.cell:has-text("Trazioni supine")').count(), 'la ricerca per muscolo trova anche le trazioni supine');
  await page.getByLabel('Cerca un esercizio').fill('');
  await page.getByRole('button', { name: 'Generali', exact: true }).click();
  await page.getByRole('button', { name: 'Schiena', exact: true }).click();
  await page.waitForSelector('a.cell:has-text("Rematore con bilanciere")');
  assert.equal(await page.locator('a.cell:has-text("Pliometria")').count(), 0, 'tra i generali non compaiono esercizi di pliometria');
  assert.ok(await page.locator('.foot:text-matches("^\\\\d+ esercizi$")').count(), 'il numero di esercizi trovati');
  await shot('46-esercizi-schiena');
  await vai('esercizi/barbell_row');
  await page.waitForSelector('text=Come proporlo');
  assert.ok(await page.locator('text=Muscoli coinvolti').count(), 'i muscoli coinvolti');
  assert.ok(await page.locator('.card:has-text("3 × 6–10")').count(), 'la proposta di partenza: 3 × 6–10');
  await shot('47-esercizio-come-proporlo');
  // l'esercizio entra in una scheda con i valori di partenza della proposta (e il gruppo muscolare si può filtrare nel selettore)
  await vai('schede/nuova');
  await btn('Aggiungi esercizio').click();
  await sheet().getByRole('button', { name: 'Braccia', exact: true }).click();
  await sheet().locator('button.cell', { hasText: 'Curl con bilanciere' }).first().click();
  await page.waitForSelector('.sheet .ttl:text("Curl con bilanciere")');
  assert.equal(await sheet().locator('label.field:has-text("Rip. min") input').inputValue(), '8');
  assert.equal(await sheet().locator('label.field:has-text("Rip. max") input').inputValue(), '12');
  assert.equal(await sheet().locator('label.field:has-text("Recupero (s)") input').inputValue(), '75');
  await shot('48-prescrizione-curl');
  await sheet().getByRole('button', { name: 'Fine' }).click();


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
  await page.waitForSelector('text=Volume della settimana tipo');
  assert.ok(await page.locator('.cell:has-text("Gambe e glutei")').count(), 'volume per gruppo muscolare');
  assert.ok(await page.locator('text=Contatti pliometrici').count(), 'contatti pliometrici');
  assert.ok(await page.locator('text=Controlli sulla scheda').count(), 'controlli sulla scheda');
  assert.ok(await page.locator('text=nello stesso giorno').count(), 'forza pesante e allenamento di squadra lo stesso giorno: segnalato');
  assert.ok(await page.locator('text=Settimana scorsa: svolte e previste').count(), 'volume svolto e previsto della settimana scorsa, per gruppo');
  await shot('50-scheda-volume');
  // revisione della progressione: due sedute a 100 kg × 6 con RPE 8 → pronto per salire
  await page.getByRole('link', { name: /Rivedi la progressione/ }).click();
  await page.waitForSelector('text=Si guarda solo il lavoro svolto');
  assert.ok(await page.locator('.cell:has-text("Back squat") .tag:text("Sali")').count(), 'il back squat è pronto per salire');
  assert.ok(await page.locator('.cell:has-text("Nordic hamstring curl") .tag:text("Pochi dati")').count(), 'senza sedute non si decide');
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
  assert.ok(await page.locator('button.chip:has-text("Prova 102,5 kg")').count(), 'la proposta di salire compare come tocco, non applicata da sola');
  assert.equal(await page.locator('.entry:has-text("Back squat") .setrow:has-text("102,5")').count(), 0, 'il carico non è stato cambiato in silenzio');
  await shot('55-seduta-proposta');
  await page.locator('.entry:has-text("Back squat") button:has-text("Perché?")').click();
  await page.waitForSelector('.sheet:has-text("Massimale testato")');
  assert.ok(await page.locator('.sheet:has-text("Massimale stimato")').count(), 'provato e stimato sono distinti');
  assert.ok(await page.locator('.sheet:has-text("Ultimo carico usato")').count());
  await shot('56-seduta-perche');
  await btn('Chiudi').click();
  await page.locator('button.chip:has-text("Prova 102,5 kg")').click();
  await page.waitForSelector('.entry:has-text("Back squat") .tag:has-text("102,5 kg applicato")');
  // riscaldamento: non conta nelle serie
  await page.locator('.entry:has-text("Back squat") button[aria-label^="Azioni per"]').click();
  await page.getByText('Aggiungi riscaldamento').click();
  await page.waitForSelector('.panel .head:has-text("Riscaldamento")');
  assert.ok(await page.locator('.panel .chip[aria-pressed="true"]:has-text("Riscaldamento")').count(), 'la serie è segnata come riscaldamento');
  await shot('57-seduta-riscaldamento');
  await page.locator('.panel button:has-text("Fatta")').click();
  const txt = await page.locator('.sessionbar .meta').innerText();
  assert.match(txt, /\b0\/\d+ serie/, 'il riscaldamento svolto non conta nelle serie di lavoro');
  // atleta: confronto dei test
  await vai('progressi/atleta');
  await page.waitForSelector('text=Sto diventando un atleta migliore');
  assert.ok(await page.locator('text=/Su \\d+ test confrontabili/').count(), 'i test confrontabili');
  assert.ok(await page.locator('.cell:has-text("Squat jump") .tag:text("Migliorato")').count(), 'squat jump migliorato');
  assert.ok(await page.locator('.cell:has-text("Pro-agility") .tag:text("Migliorato")').count(), 'pro-agility: un tempo più basso è meglio');
  assert.ok(await page.locator('text=non il gioco').count(), 'dice che cosa non misura');
  await shot('58-atleta');
  // esercizio: provato, stimato e ultimo usato come tre cose distinte
  await vai('progressi/esercizio/back_squat');
  await page.waitForSelector('text=Massimali e carichi');
  assert.ok(await page.locator('.cell:has-text("Massimale testato")').count() && await page.locator('.cell:has-text("Massimale stimato")').count() && await page.locator('.cell:has-text("Ultimo carico usato")').count());
  await shot('59-esercizio-massimali');

  console.log('10e. Superset: solo coppie compatibili, editor, seduta a giri, recupero a fine giro');
  await vai('schede/nuova');
  await page.getByLabel('Nome della scheda').fill('Prova superset');
  const aggiungi = async (cerca, nome) => {
    await btn('Aggiungi esercizio').click();
    await page.getByLabel('Cerca esercizio').fill(cerca);
    await sheet().locator('button.cell', { hasText: nome }).first().click();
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
  assert.ok(await page.locator('.cell:has-text("Rematore con appoggio") :text("superset")').count(), 'la coppia si vede nell\'elenco');
  await aggiungi('back squat', 'Back squat');
  assert.equal(await sheet().getByRole('switch', { name: /Superset/ }).count(), 0, 'due lavori impegnativi non si abbinano: niente interruttore');
  assert.ok(await sheet().locator('text=non consigliato').count(), 'si legge perché no');
  await shot('61-superset-non-consigliato');
  await sheet().getByRole('button', { name: 'Fine' }).click();
  // riordinare sposta la coppia: il superset si scioglie se non regge più
  await page.locator('.cell:has-text("Back squat") button[aria-label="Sposta su"]').click();
  await page.locator('.cell:has-text("Rematore con appoggio") button[aria-label="Sposta su"]').click();
  await page.waitForSelector('text=Superset sciolto');
  await page.locator('.cell:has-text("Rematore con appoggio") button[aria-label="Sposta giù"]').click();
  await page.locator('.cell:has-text("Back squat") button[aria-label="Sposta giù"]').click();
  assert.equal(await page.locator('.cell:has-text("Rematore con appoggio") :text("superset")').count(), 0, 'dopo lo scioglimento non resta nessun legame');
  // si rimette (ora i due sono di nuovo vicini) e si salva
  await page.locator('.cell:has-text("Rematore con appoggio") button[aria-label^="Modifica"]').click();
  await sheet().getByRole('switch', { name: /Superset/ }).click();
  await sheet().getByRole('button', { name: 'Fine' }).click();
  await page.getByRole('button', { name: 'lunedì', exact: true }).click();
  await btn('Salva scheda').click();
  await page.waitForSelector('.cell:has-text("Rematore con appoggio") :text("superset")');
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
  await page.locator('.entry:has(.namebtn:text-is("Panca con manubri")) .panel button:has-text("Fatta")').click();
  await page.waitForSelector('.entry:has(.namebtn:text-is("Rematore con appoggio al petto")) .panel');
  assert.equal(await page.locator('.restpill').count(), 0, 'nessun recupero a metà giro');
  assert.equal(await page.locator('.entry:has(.namebtn:text-is("Panca con manubri")) .panel').count(), 0, 'il pannello è passato al secondo esercizio');
  await page.locator('.entry:has(.namebtn:text-is("Rematore con appoggio al petto")) .panel button:has-text("Fatta")').click();
  await page.waitForSelector('.restpill');
  await page.waitForSelector('.entry:has(.namebtn:text-is("Panca con manubri")) .panel', { timeout: 3000 });
  await shot('64-superset-recupero-fine-giro');

  console.log('10f. Movimento e gesti: annulla dopo «Fatta», pannello trascinato, ritorno al punto, tocco sulla sezione, movimento ridotto');
  // un tocco sbagliato su «Fatta» si annulla dall'avviso: la serie torna da fare
  const fatteprima = await page.locator('.setrow.done').count();
  await page.locator('.panel button:has-text("Fatta")').first().click();
  await page.waitForSelector('.toast:has-text("fatta")');
  assert.equal(await page.locator('.setrow.done').count(), fatteprima + 1);
  await page.locator('.toast').getByRole('button', { name: 'Annulla' }).click();
  await page.waitForFunction((n) => document.querySelectorAll('.setrow.done').length === n, fatteprima);
  assert.ok(await page.locator('.panel button:has-text("Fatta")').count(), 'la serie annullata torna attiva');
  console.log('   ok: annulla dopo «Fatta»');
  // il recupero resta visibile fuori dalla seduta e riporta alla seduta
  await page.locator('.panel button:has-text("Fatta")').first().click();
  await page.locator('.entry button[aria-label^="Azioni per"]').first().click();
  await page.getByText('Avvia recupero').click();
  await vai('calendario');
  await page.waitForSelector('#restmini');
  await shot('65-recupero-fuori-dalla-seduta');
  await page.locator('#restmini').click();
  await page.waitForSelector('.sessionbar');
  // anche mentre la seduta entra animata il timer resta in basso, dentro lo schermo
  await page.waitForTimeout(80);
  const rp = await page.locator('.restpill').boundingBox();
  assert.ok(rp && rp.y > 500 && rp.y + rp.height <= 844, `timer al suo posto durante l'entrata (${rp && Math.round(rp.y)})`);
  assert.equal(await page.locator('#restmini').count(), 0, 'sulla seduta c\'è il timer grande, non la pillola');
  console.log('   ok: recupero fuori dalla seduta');
  // un pannello si chiude trascinandolo verso il basso dalla maniglia
  await page.locator('.entry button[aria-label^="Azioni per"]').first().click();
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
  await page.locator('.entry button[aria-label^="Azioni per"]').first().click();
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
  await vai('esercizi');
  await page.waitForSelector('.list .cell');
  await page.evaluate(() => { document.getElementById('view').scrollTop = 900; });
  const scrollPrima = await page.evaluate(() => document.getElementById('view').scrollTop);
  const voce = page.locator('a.cell[href^="#/esercizi/"]').filter({ has: page.locator('.t') });
  const visibile = await page.evaluate(() => { const v = document.getElementById('view').getBoundingClientRect(); return [...document.querySelectorAll('a.cell[href^="#/esercizi/"]')].findIndex((a) => { const r = a.getBoundingClientRect(); return r.top > v.top + 120 && r.bottom < v.bottom - 80; }); });
  await voce.nth(visibile).click();
  await page.waitForSelector('.nav .back');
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
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0, 'nessuna animazione con «Riduci movimento»');
  await page.locator('.nav .navbtn[aria-label^="Aggiungi"]').click();
  await page.waitForSelector('.sheet');
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0, 'il pannello compare senza animazione');
  await btn('Annulla').click();
  assert.equal(await page.locator('#layer .sh').count(), 0, 'con il movimento ridotto il pannello sparisce subito');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  console.log('11. Tema chiaro e dimensioni di schermo');
  await vai('profilo/impostazioni'); await btn('Chiaro').click();
  for (const r of ['oggi', 'calendario', 'progressi', 'progressi/test', `schede/${seme.id}`, `schede/${seme.id}/progressione`, 'progressi/atleta', `seduta/${w1.id}`]) { await vai(r); await shot(`25-chiaro-${r.replace(/\//g, '-')}`); }
  await vai('profilo/impostazioni'); await btn('Scuro').click();
  for (const [w, hgt, nome] of [[320, 568, 'iphone-320'], [375, 667, 'iphone-se'], [430, 932, 'iphone-max'], [768, 1024, 'tablet'], [1280, 800, 'desktop']]) {
    await page.setViewportSize({ width: w, height: hgt });
    for (const r of ['oggi', 'calendario', 'progressi', 'progressi/storico', 'schede', 'esercizi', 'profilo', 'profilo/promemoria', 'progressi/test', `schede/${seme.id}`, `schede/${seme.id}/progressione`, 'progressi/atleta', 'progressi/esercizio/back_squat', `seduta/${wss.id}`]) { await vai(r); await shot(`26-${nome}-${r.replace(/\//g, '-')}`); }
    for (const r of ['profilo/dati', 'attivita/nuova', 'esercizi/nuovo']) { await vai(r); await shot(`26-${nome}-${r.replace(/\//g, '-')}`); await controlloModuli(page, `26-${nome}-${r}`); }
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
  await sheet().locator('button.cell', { hasText: 'Goblet squat' }).first().click();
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
      for (const r of ['oggi', 'calendario', 'progressi', 'schede', `schede/${seme.id}`, 'profilo', 'profilo/dati', `seduta/${wss.id}`]) {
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
    await ctx.setOffline(true);
    await page.reload({ timeout: 15000 });
    await page.waitForSelector('.page', { timeout: 15000 });
    await page.goto(base + 'index.html', { timeout: 15000 });
    await page.waitForSelector('.page', { timeout: 15000 });
    console.log('   app caricata offline, anche da /index.html');
    await ctx.setOffline(false);
  }

  await browser.close(); server.close();
  if (errori.length) { console.log('\nERRORI NELLA CONSOLE:'); [...new Set(errori)].forEach((e) => console.log(' - ' + e)); }
  console.log(problemi.length ? `\nSegnalazioni (${problemi.length}):` : '\nNessuna segnalazione di impaginazione.');
  problemi.forEach((p) => console.log(' - ' + p));
  process.exit(errori.length || problemi.length ? 1 : 0);
})().catch((e) => { console.error('\nPROVA FALLITA:', e.message); process.exit(1); });
