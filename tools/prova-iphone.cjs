// Prova mirata «da iPhone» (Playwright): profili di iPhone reali (viewport, touch, scala dello schermo), gesti, pannelli trascinabili,
// tastiera, timer, completamento serie, area sicura, scorrimento, finestre, tema chiaro/scuro e schermate con controlli di impaginazione.
//
// Uso:  npm run test:iphone:webkit     (motore WebKit)       npm run test:iphone:chromium   (motore Chromium)
// I due motori hanno risultati separati: il riepilogo finale dice «WEBKIT: SUPERATO» o «CHROMIUM: SUPERATO», mai un unico verdetto.
//
// Che cosa è e che cosa NON è:
//  - WebKit di Playwright è il MOTORE di Safari, costruito per Linux. Non è Safari, non è iOS e non è un iPhone fisico: tastiera,
//    area sicura (notch, barra Home), barre del browser, gesti di sistema, vibrazione, installazione sulla Home restano da provare a mano.
//  - I gesti sono eventi touch SINTETICI (Playwright non sa trascinare un dito): provano la logica dell'app (soglie, annullamento,
//    ripristino), non il riconoscimento dei gesti di iOS. Il tocco semplice invece è un vero tocco di Playwright (`tap`).
//  - La tastiera e l'area sicura sono SIMULATE: una `visualViewport` finta che si restringe, e le variabili `--sat/--sab/--sal/--sar`
//    impostate a mano (come farebbe `env(safe-area-inset-*)` su un iPhone con notch). Verificano che l'app usi quei valori.
const playwright = require('playwright');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

const MOTORE = (process.env.MOTORE || 'webkit').toLowerCase();
assert.ok(['chromium', 'webkit'].includes(MOTORE), `MOTORE deve essere chromium o webkit (ricevuto: ${MOTORE})`);
const ETICHETTA = MOTORE.toUpperCase();
const SHOTS = process.env.SHOTS || path.join(__dirname, '..', 'prova-schermate', `iphone-${MOTORE}`);
fs.mkdirSync(SHOTS, { recursive: true });

// Profilo principale per i flussi, e i profili su cui si fanno le schermate (tutti presi da Playwright, non inventati)
const PRINCIPALE = 'iPhone 14';
// 375, 390, 402, 430 px e un iPad (320 px è nella sezione 19)
const PROFILI_SCHERMATE = ['iPhone SE (3rd gen)', 'iPhone 14', 'iPhone 17', 'iPhone 15 Pro Max', 'iPad Mini'];
const PROFILO_ORIZZONTALE = 'iPhone 14 landscape';

const problemi = [];
const nota = (m) => { problemi.push(m); console.log('  ! ' + m); };
const { controlloLayout, controlloFuoriSchermo } = require('./controlli-layout.cjs').creaControlli(nota);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const giorno = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

// ---- riepilogo per sezione
const esiti = [];
// SOLO=3,6 ripete soltanto le sezioni indicate (comodo per il lavoro in locale; in CI girano tutte)
const SOLO = process.env.SOLO ? process.env.SOLO.split(',').map((x) => x.trim()) : null;
async function prova(nome, fn) {
  if (SOLO && !SOLO.includes(nome.split('.')[0])) return;
  console.log(nome);
  const prima = problemi.length;
  try {
    await fn();
    const nuove = problemi.slice(prima);
    esiti.push({ nome, ok: !nuove.length, motivo: nuove.length ? `${nuove.length} segnalazioni di impaginazione` : '' });
  } catch (e) {
    const dettaglio = e.message.split('\n').filter((r) => r.trim() && !/^Call log/.test(r)).slice(0, 3).map((r) => r.replace(/\x1b\[[0-9;]*m/g, '').trim()).join(' | ');
    esiti.push({ nome, ok: false, motivo: dettaglio });
    console.log('  ✗ ' + dettaglio);
    // dove si è fermata la prova (riga di questo file): con un'attesa scaduta il messaggio da solo non lo dice
    const righe = (e.stack || '').split('\n').filter((r) => r.includes('prova-iphone.cjs:') && !/at prova \(/.test(r)).slice(0, 2);
    for (const r of righe) console.log('    ' + r.trim());
  }
}

// ---- contesti
function opzioniDispositivo(nome) {
  const d = playwright.devices[nome];
  assert.ok(d, `profilo «${nome}» assente in questa versione di Playwright`);
  const { defaultBrowserType, ...resto } = d; // il motore lo sceglie MOTORE, non il profilo
  return { ...resto, locale: 'it-IT', acceptDownloads: true };
}

// Come su iPhone con l'app sulla Home: `navigator.standalone` è vero (i gesti «indietro» valgono solo così).
const SCRIPT_STANDALONE = "Object.defineProperty(navigator, 'standalone', { get: () => true, configurable: true });";
// Tastiera simulata: una visualViewport finta che l'app legge come quella vera. `__tastiera(px)` la apre di quell'altezza.
const SCRIPT_TASTIERA = `(() => {
  const vv = new EventTarget(); let kb = 0;
  let spost = 0; let scala = 1;
  Object.defineProperties(vv, { height: { get: () => innerHeight - kb }, width: { get: () => innerWidth }, offsetTop: { get: () => spost }, offsetLeft: { value: 0 }, pageTop: { get: () => spost + scrollY }, pageLeft: { value: 0 }, scale: { get: () => scala } });
  window.__vista = (o, s) => { spost = o; scala = s; };
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
  window.__tastiera = (px) => { kb = px; vv.dispatchEvent(new Event('resize')); };
})();`;

// Strumenti di misura: contano i listener attivi su document e window (per scoprire quelli dimenticati o duplicati)
// e i timer setInterval ancora attivi (per scoprire timer duplicati). Non si usano insieme all'orologio finto.
const SCRIPT_STRUMENTI = `(() => {
  const ascolti = new Map();
  const nome = (o) => (o === document ? 'document' : o === window ? 'window' : null);
  const cattura = (o) => (typeof o === 'object' ? !!o?.capture : !!o);
  const add = EventTarget.prototype.addEventListener; const rem = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (t, f, o) { const n = nome(this); if (n && f) { const k = n + '|' + t + '|' + cattura(o); if (!ascolti.has(k)) ascolti.set(k, new Set()); ascolti.get(k).add(f); } return add.call(this, t, f, o); };
  EventTarget.prototype.removeEventListener = function (t, f, o) { const n = nome(this); if (n) { const k = n + '|' + t + '|' + cattura(o); ascolti.get(k)?.delete(f); } return rem.call(this, t, f, o); };
  window.__ascolti = () => Object.fromEntries([...ascolti].map(([k, s]) => [k, s.size]).filter(([, n]) => n));
  const si = window.setInterval.bind(window); const ci = window.clearInterval.bind(window); const attivi = new Set();
  window.setInterval = (...a) => { const i = si(...a); attivi.add(i); return i; };
  window.clearInterval = (i) => { attivi.delete(i); return ci(i); };
  window.__intervalli = () => attivi.size;
})();`;

// Schermo acceso: un `navigator.wakeLock` finto che conta richieste e rilasci (WebKit di Playwright non ha un blocco schermo).
// `__schermo.ultimo.__sistema()` simula iOS che toglie il blocco quando l'app va in background.
const SCRIPT_SCHERMO = `(() => {
  const st = { richieste: 0, attive: 0, rilasci: 0, ultimo: null };
  window.__schermo = st;
  const crea = () => { const t = new EventTarget(); let rel = false;
    t.release = async () => { if (rel) return; rel = true; st.attive--; st.rilasci++; t.dispatchEvent(new Event('release')); };
    Object.defineProperty(t, 'released', { get: () => rel }); t.__sistema = () => t.release(); return t; };
  Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { st.richieste++; st.attive++; const s = crea(); st.ultimo = s; return s; } }, configurable: true });
})();`;

// comandi della serie in basso (predefiniti dalla 0.47.0) o in linea nell'elenco: la prova che riguarda il pannello in linea li spegne
const comandiFissi = (p, v) => p.evaluate(async (valore) => {
  const { openBackend } = await import('/js/data/backends.js');
  const { createRepo } = await import('/js/data/repo.js');
  await createRepo(await openBackend()).saveSettings({ comandiFissi: valore });
}, v);

async function apri(browser, base, profilo, { standalone = false, tastiera = false, clock = false, tema = 'scuro', area = null, strumenti = false, vivo = true, movimentoRidotto = false, viewport = null, testoPx = null, schermo = false, schermoFisico = null } = {}) {
  const ctx = await browser.newContext({ ...opzioniDispositivo(profilo), ...(movimentoRidotto ? { reducedMotion: 'reduce' } : {}), ...(viewport ? { viewport } : {}) });
  if (strumenti) await ctx.addInitScript(SCRIPT_STRUMENTI);
  if (schermo) await ctx.addInitScript(SCRIPT_SCHERMO);
  if (testoPx) await ctx.addInitScript((px) => { const aggiungi = () => { const t = document.createElement('style'); t.textContent = `html { font-size: ${px}px !important; }`; (document.head || document.documentElement).append(t); }; if (document.head) aggiungi(); else document.addEventListener('DOMContentLoaded', aggiungi); }, testoPx);
  // dimensione fisica dello schermo (screen.width/height) diversa da quella della pagina: come su un iPhone installato con la pagina più corta
  if (schermoFisico) await ctx.addInitScript((d) => { Object.defineProperty(screen, 'width', { get: () => d.w, configurable: true }); Object.defineProperty(screen, 'height', { get: () => d.h, configurable: true }); }, schermoFisico);
  if (standalone) await ctx.addInitScript(SCRIPT_STANDALONE);
  if (tastiera) await ctx.addInitScript(SCRIPT_TASTIERA);
  if (clock) await ctx.clock.install();
  // area sicura simulata: le variabili si impostano a ogni caricamento della pagina (anche dopo una ricarica), prima del disegno
  if (area) await ctx.addInitScript((a) => {
    const aplica = () => { const r = document.documentElement; if (!r) return false; r.style.setProperty('--sat', a.t + 'px'); r.style.setProperty('--sab', a.b + 'px'); r.style.setProperty('--sal', a.l + 'px'); r.style.setProperty('--sar', a.r + 'px'); return true; };
    if (!aplica()) new MutationObserver((_, o) => { if (aplica()) o.disconnect(); }).observe(document, { childList: true }); // lo script parte prima che esista <html>
  }, area);
  const page = await ctx.newPage();
  const errori = [];
  page.on('pageerror', (e) => errori.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errori.push('console: ' + m.text()); });
  await page.goto(base);
  await page.waitForSelector('text=Benvenuto');
  const dati = await semina(page, tema, vivo);
  return { ctx, page, errori, dati };
}

// Dati di prova creati dall'app stessa (nessun dato reale): una scheda con due sedute ogni giorno, una seduta svolta ieri,
// una seduta in corso e un impegno di Ultimate. Restituisce gli id per le schermate.
async function semina(page, tema, vivo = true) {
  const dati = await page.evaluate(async ({ ieri, tra2, tema, vivo }) => {
    const { openBackend } = await import('/js/data/backends.js');
    const { createRepo } = await import('/js/data/repo.js');
    const W = await import('/js/core/workout.js');
    const { startFromProgram } = await import('/js/data/sessione.js');
    const repo = createRepo(await openBackend());
    const tutti = [1, 2, 3, 4, 5, 6, 7];
    const { program, version } = await repo.createProgram({ name: 'Scheda di prova', sessions: [
      { id: 's1', name: 'Seduta A', order: 0, weekdays: tutti, exercises: [{ id: 'p1', exerciseId: 'goblet_squat', sets: 3, repsMin: 8, repsMax: 10 }, { id: 'p2', exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 5 }] },
      { id: 's2', name: 'Seduta B', order: 1, weekdays: tutti, exercises: [{ id: 'p3', exerciseId: 'goblet_squat', sets: 2, repsMin: 10, repsMax: 12 }] },
    ] });
    await repo.setCurrentProgram(program.id);
    await repo.saveProfile({ pesoKg: 70 });
    await repo.saveSettings({ theme: tema });
    // una seduta svolta ieri, per calendario, storico e progressi
    const now = new Date().toISOString();
    let w = W.emptyWorkout({ date: ieri, name: 'Seduta A', source: { programId: program.id, versionId: version.id, sessionId: 's1' } }, now);
    let e = W.newEntry({ id: 'goblet_squat', name: 'Goblet squat', measure: 'kg_reps' }, { sets: 3 }, now);
    for (const c of [16, 18, 20]) e = W.addSet(e, { load: c, reps: 8, done: true }, now);
    await repo.saveWorkout(W.finishWorkout({ ...w, entries: [e] }, 'completata', now));
    await repo.saveEvent({ type: 'ultimate', date: tra2, title: 'Allenamento di squadra', plannedMin: 90 });
    const inCorso = vivo ? await startFromProgram(repo, program.id, version.id, 's1') : null;
    return { programId: program.id, versionId: version.id, vivoId: inCorso?.id || null };
  }, { ieri: giorno(-1), tra2: giorno(2), tema, vivo });
  await page.evaluate(() => { location.hash = '#/oggi'; });
  await page.reload();
  await page.waitForSelector('.largetitle');
  return dati;
}

// ---- gesti touch sintetici (vedi l'intestazione)
async function dito(page, tipo, x, y) {
  return page.evaluate(([tipo, x, y]) => {
    if (tipo === 'touchstart') window.__bersaglio = document.elementFromPoint(x, y) || document.body;
    const target = window.__bersaglio || document.body;
    const t = { identifier: 1, target, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, radiusX: 1, radiusY: 1, force: 1 };
    const ev = new Event(tipo, { bubbles: true, cancelable: true });
    const attivi = tipo === 'touchend' || tipo === 'touchcancel' ? [] : [t];
    Object.defineProperties(ev, { touches: { value: attivi }, targetTouches: { value: attivi }, changedTouches: { value: [t] } });
    target.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, [tipo, x, y]);
}
// Evento touch con più dita: `punti` sono tutte le dita a contatto dopo l'evento, `cambiati` quelle che hanno cambiato stato.
async function ditoN(page, tipo, punti, cambiati) {
  return page.evaluate(([tipo, punti, cambiati]) => {
    const target = window.__bersaglio || document.body;
    const mk = (q, i) => ({ identifier: i + 1, target, clientX: q[0], clientY: q[1], pageX: q[0], pageY: q[1], screenX: q[0], screenY: q[1] });
    const ev = new Event(tipo, { bubbles: true, cancelable: true });
    Object.defineProperties(ev, { touches: { value: punti.map(mk) }, targetTouches: { value: punti.map(mk) }, changedTouches: { value: cambiati.map(mk) } });
    target.dispatchEvent(ev);
  }, [tipo, punti, cambiati]);
}
// Puntatore (mouse o penna): eventi pointer sintetici. pointerdown sull'elemento indicato, il resto sul documento, come fanno i browser.
async function puntatore(page, tipo, x, y, sel = null) {
  return page.evaluate(([tipo, x, y, sel]) => {
    const t = tipo === 'pointerdown' ? (document.querySelector(sel) || document) : document;
    t.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, isPrimary: true, button: 0, buttons: tipo === 'pointerup' || tipo === 'pointercancel' ? 0 : 1, clientX: x, clientY: y }));
  }, [tipo, x, y, sel]);
}
// Trascinamento da (x0,y0) a (x1,y1) in `passi` tappe; `fine`: 'end' (il dito si alza), 'cancel' (il sistema annulla il gesto), null (resta giù).
async function trascina(page, [x0, y0], [x1, y1], { passi = 8, fine = 'end', ritardo = 18 } = {}) {
  await dito(page, 'touchstart', x0, y0);
  for (let i = 1; i <= passi; i++) { await dito(page, 'touchmove', x0 + ((x1 - x0) * i) / passi, y0 + ((y1 - y0) * i) / passi); await page.waitForTimeout(ritardo); }
  if (fine) await dito(page, fine === 'cancel' ? 'touchcancel' : 'touchend', x1, y1);
}

// Ogni sezione sul contesto principale parte da «Oggi» con la pagina ricaricata: una sezione fallita non lascia pannelli aperti alle successive.
const riparti = async (page) => { await page.evaluate(() => { location.hash = '#/oggi'; }); await page.reload(); await page.waitForSelector('#view > .page'); await animazioniFinite(page); };
// Aspetta che nel punto (x, y) ci sia davvero il pannello (e non lo sfondo): su una macchina lenta un'animazione può restare ferma
// all'inizio per qualche istante e il dito cadrebbe altrove. Non cambia ciò che si verifica, solo il momento in cui si tocca.
const sulPannello = (page, x, y) => page.waitForFunction(([x, y]) => !!document.elementFromPoint(x, y)?.closest('#layer .sheet'), [x, y], { timeout: 10000 });
const animazioniFinite = (page) => page.waitForFunction(() => document.getAnimations().filter((x) => x.playState === 'running' && !(x instanceof CSSTransition) && x.effect?.getTiming?.().iterations !== Infinity).length === 0, null, { timeout: 4000 }).catch(() => {});
const hash = (page) => page.evaluate(() => location.hash);
const vai = async (page, h) => { await page.evaluate((x) => { location.hash = '#/' + x; }, h); await page.waitForTimeout(250); await animazioniFinite(page); };
const dimPng = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
const num = (px) => parseFloat(px) || 0;
// Lettura dei pixel di uno screenshot PNG (8 bit, RGB o RGBA, senza interlacciamento: quelli di Playwright), senza dipendenze.
function leggiPng(buf) {
  const zlib = require('zlib');
  let p = 8; let w = 0; let hgt = 0; let tipo = 0; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p); const nome = buf.toString('ascii', p + 4, p + 8); const dati = buf.subarray(p + 8, p + 8 + len);
    if (nome === 'IHDR') { w = dati.readUInt32BE(0); hgt = dati.readUInt32BE(4); tipo = dati[9]; assert.equal(dati[8], 8, 'PNG a 8 bit'); assert.equal(dati[12], 0, 'PNG non interlacciato'); }
    else if (nome === 'IDAT') idat.push(dati);
    else if (nome === 'IEND') break;
    p += 12 + len;
  }
  const bpp = tipo === 6 ? 4 : tipo === 2 ? 3 : 0;
  assert.ok(bpp, `PNG di tipo ${tipo} non gestito`);
  const raw = zlib.inflateSync(Buffer.concat(idat)); const riga = w * bpp; const out = Buffer.alloc(hgt * riga);
  for (let y = 0; y < hgt; y++) {
    const f = raw[y * (riga + 1)];
    for (let x = 0; x < riga; x++) {
      const a = raw[y * (riga + 1) + 1 + x]; const l = x >= bpp ? out[y * riga + x - bpp] : 0; const u = y ? out[(y - 1) * riga + x] : 0; const ul = x >= bpp && y ? out[(y - 1) * riga + x - bpp] : 0;
      let v = a;
      if (f === 1) v = a + l; else if (f === 2) v = a + u; else if (f === 3) v = a + ((l + u) >> 1);
      else if (f === 4) { const pp = l + u - ul; const pa = Math.abs(pp - l); const pb = Math.abs(pp - u); const pc = Math.abs(pp - ul); v = a + (pa <= pb && pa <= pc ? l : pb <= pc ? u : ul); }
      out[y * riga + x] = v & 255;
    }
  }
  return { w, h: hgt, px: (x, y) => [out[y * riga + x * bpp], out[y * riga + x * bpp + 1], out[y * riga + x * bpp + 2]] };
}
const rgbDi = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
const distanza = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
// Playwright non sa scorrere con la rotella in WebKit mobile (e un dito vero qui non c'è): si sposta l'area che scorre, come farebbe il dito.
const scorri = (page, dy) => page.evaluate((d) => { document.getElementById('view').scrollBy({ top: d, behavior: 'instant' }); }, dy);

(async () => {
  const { creaServer } = await import('./serve.js');
  const server = creaServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await playwright[MOTORE].launch();
  console.log(`Motore: ${MOTORE} ${browser.version()} — profilo principale: ${PRINCIPALE}`);
  console.log('Nota: è il motore del browser, non Safari né un iPhone fisico (tastiera, area sicura e gesti di sistema qui sono simulati).\n');
  const tuttiErrori = [];
  const raccogli = (c) => tuttiErrori.push(...c.errori);

  // ===================================================================================================================
  await prova('1. Profili iPhone: viewport, touch, scala dello schermo, adattamento', async () => {
    for (const nome of [...PROFILI_SCHERMATE, PROFILO_ORIZZONTALE]) {
      const d = playwright.devices[nome];
      const ctx = await browser.newContext(opzioniDispositivo(nome));
      const page = await ctx.newPage();
      await page.goto(base);
      await page.waitForSelector('text=Benvenuto');
      const r = await page.evaluate(() => ({
        w: innerWidth, h: innerHeight, dpr: devicePixelRatio, doc: document.documentElement.clientWidth,
        grossolano: matchMedia('(pointer: coarse)').matches, senzaHover: matchMedia('(hover: none)').matches,
        touch: 'ontouchstart' in window, ua: navigator.userAgent,
        meta: document.querySelector('meta[name=viewport]')?.content, scorreOrizz: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      }));
      assert.equal(r.w, d.viewport.width, `${nome}: larghezza ${r.w} invece di ${d.viewport.width} (la pagina non si adatta al telefono)`);
      assert.equal(r.h, d.viewport.height, `${nome}: altezza ${r.h} invece di ${d.viewport.height}`);
      assert.equal(r.dpr, d.deviceScaleFactor, `${nome}: scala dello schermo ${r.dpr} invece di ${d.deviceScaleFactor}`);
      assert.ok(r.grossolano && r.senzaHover && r.touch, `${nome}: tocco non riconosciuto (pointer coarse ${r.grossolano}, hover none ${r.senzaHover}, ontouchstart ${r.touch})`);
      assert.ok(/iPhone|iPad/.test(r.ua), `${nome}: user agent senza iPhone né iPad`);
      assert.ok(/viewport-fit=cover/.test(r.meta), 'viewport-fit=cover serve per usare tutto lo schermo e l\'area sicura');
      assert.ok(!r.scorreOrizz, `${nome}: scorrimento orizzontale`);
      // un tocco vero cambia schermata
      await page.getByRole('link', { name: 'Calendario' }).tap();
      await page.waitForFunction(() => location.hash.startsWith('#/calendario'));
      // lo screenshot ha i pixel del telefono: larghezza × scala
      const px = dimPng(await page.screenshot());
      assert.deepEqual(px, { w: d.viewport.width * d.deviceScaleFactor, h: d.viewport.height * d.deviceScaleFactor }, `${nome}: screenshot ${px.w}×${px.h}`);
      console.log(`   ok: ${nome} ${r.w}×${r.h} @${r.dpr}x`);
      await ctx.close();
    }
  });

  // ===================================================================================================================
  // Contesto principale: aspetto di Safari nel browser (non installata), tema scuro
  let { ctx, page, errori, dati } = await apri(browser, base, PRINCIPALE);
  const sheet = () => page.locator('#layer .sheet');
  const btn = (name, o = {}) => page.getByRole('button', { name, ...o }).first();
  const shot = async (nome, p = page) => {
    await p.waitForTimeout(250); await animazioniFinite(p);
    await p.screenshot({ path: path.join(SHOTS, nome + '.png') });
    await controlloLayout(p, nome); await controlloFuoriSchermo(p, nome);
  };

  await prova('2. Navigazione con il tocco: schede in basso, indietro, cronologia, ricarica', async () => {
    await riparti(page);
    for (const [nome, rotta] of [['Calendario', '#/calendario'], ['Schede', '#/schede'], ['Progressi', '#/progressi'], ['Profilo', '#/profilo'], ['Oggi', '#/oggi']]) {
      await page.locator('#tabbar').getByRole('link', { name: nome }).tap();
      await page.waitForFunction((r) => location.hash.startsWith(r), rotta);
      await animazioniFinite(page);
      await page.locator('#tabbar a[aria-current="page"]', { hasText: nome }).waitFor({ timeout: 3000 }).catch(() => {});
      assert.equal(await page.locator('#tabbar a[aria-current="page"]').textContent().then((t) => t.trim()), nome, `la scheda «${nome}» è quella attiva`);
      assert.equal(await page.locator('#view > .page').count(), 1, 'una sola schermata alla volta (niente copie durante la transizione)');
    }
    // dentro una schermata e indietro con il pulsante a sinistra (tocco)
    await vai(page, 'esercizi/per/tutti');
    await page.locator('a.rowmain[href^="#/esercizi/"]').first().tap();
    await page.waitForSelector('#view .vista-esercizio');
    await page.locator('.nav .back').tap();
    await page.waitForFunction(() => location.hash === '#/esercizi/per/tutti');
    // cronologia del browser (il pulsante «indietro» di Safari) e avanti
    await page.goBack(); await page.waitForTimeout(300);
    assert.notEqual(await hash(page), '#/esercizi/per/tutti', 'la cronologia torna alla schermata precedente');
    await page.goForward(); await page.waitForTimeout(300);
    assert.equal(await hash(page), '#/esercizi/per/tutti');
    // ricarica: resta sulla stessa schermata
    await page.reload(); await page.waitForSelector('#view > .page');
    assert.equal(await hash(page), '#/esercizi/per/tutti');
    // la barra delle schede tocca il fondo dello schermo e non copre il contenuto
    // barra delle schede flottante: staccata dal fondo (sopra la barra Home) ma vicina, dentro lo schermo
    const bb = await page.locator('#tabbar').boundingBox(); const stacco = page.viewportSize().height - (bb.y + bb.height);
    assert.ok(stacco >= 4 && stacco <= 60, `barra delle schede che galleggia sopra il fondo (${Math.round(stacco)} px)`);
  });

  // ===================================================================================================================
  await prova('3. Pannelli trascinabili: chiusura, trascinamento corto, touchcancel, modifiche non salvate', async () => {
    await riparti(page);
    await vai(page, 'oggi');
    const apriPannello = async () => { await page.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap(); await page.waitForSelector('#layer .sheet .grab'); await animazioniFinite(page); };
    const maniglia = async () => { const b = await page.locator('#layer .sheet .grab').boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    // a) trascinamento lungo verso il basso: chiude
    await apriPannello();
    let [x, y] = await maniglia();
    await trascina(page, [x, y], [x, y + 320]);
    await page.waitForFunction(() => !document.querySelector('#layer .sheet'));
    await page.waitForFunction(() => !document.querySelector('#layer .sh'), null, { timeout: 2500 });
    assert.equal(await page.locator('#app[inert]').count(), 0, 'chiuso il pannello l\'app torna utilizzabile');
    // b) trascinamento corto: il pannello torna su
    await apriPannello(); [x, y] = await maniglia();
    await trascina(page, [x, y], [x, y + 30]);
    await page.waitForTimeout(450);
    assert.equal(await sheet().count(), 1, 'trascinamento corto: il pannello resta');
    assert.equal(await sheet().evaluate((e) => e.style.transform), '', 'il pannello è tornato al suo posto');
    // c) touchcancel a metà di un trascinamento lungo: il sistema ha interrotto il gesto, il pannello NON si chiude e torna su
    await trascina(page, [x, y], [x, y + 320], { fine: 'cancel' });
    await page.waitForTimeout(450);
    assert.equal(await sheet().count(), 1, 'touchcancel: il pannello non deve chiudersi');
    assert.equal(await sheet().evaluate((e) => e.style.transform), '', 'touchcancel: il pannello torna al suo posto');
    assert.equal(await page.locator('#app[inert]').count(), 1, 'touchcancel: l\'app dietro resta inattiva finché il pannello è aperto');
    // d) trascinamento verso l'alto: nessuna chiusura (è lo scorrimento del contenuto)
    await trascina(page, [x, y], [x, y - 120]);
    assert.equal(await sheet().count(), 1);
    // e) un campo non avvia il trascinamento (il dito serve a scrivere)
    await page.locator('#layer .sheet').getByRole('button', { name: 'Annulla' }).tap();
    await page.waitForFunction(() => !document.querySelector('#layer .sh'));
    await vai(page, 'progressi/test');
    await btn('Registra un risultato').tap();
    await page.waitForSelector('#layer .sheet input');
    await animazioniFinite(page);
    const campo = await sheet().locator('label.field', { hasText: 'Risultato' }).locator('input').boundingBox();
    await trascina(page, [campo.x + 20, campo.y + 10], [campo.x + 20, campo.y + 340]);
    assert.equal(await sheet().count(), 1, 'trascinare su un campo non chiude il pannello');
    // f) con modifiche non scritte, trascinare in basso chiede conferma invece di perdere i dati
    await sheet().locator('label.field', { hasText: 'Risultato' }).locator('input').fill('41');
    const g = await page.locator('#layer .sheet .grab').boundingBox();
    await trascina(page, [g.x + g.width / 2, g.y + 3], [g.x + g.width / 2, g.y + 340]);
    await page.waitForSelector('#layer .sheet:has-text("Scartare le modifiche?")');
    await page.locator('#layer .sheet', { hasText: 'Scartare le modifiche?' }).getByRole('button', { name: 'Continua a modificare' }).tap();
    await page.waitForTimeout(400);
    assert.equal(await sheet().locator('label.field', { hasText: 'Risultato' }).locator('input').inputValue(), '41', 'il valore scritto non si perde');
    await shot('pannello-aperto');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#layer .sheet:has-text("Scartare le modifiche?")');
    await page.locator('#layer .sheet', { hasText: 'Scartare le modifiche?' }).getByRole('button', { name: 'Scarta' }).tap();
    await page.waitForFunction(() => !document.querySelector('#layer .sheet'));
  });

  await prova('4. Finestre modali: app inattiva, fuoco, Esc, tocco fuori, pannelli sovrapposti, scorrimento di sfondo', async () => {
    await riparti(page);
    await vai(page, 'oggi');
    await page.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap();
    await page.waitForSelector('#layer .sheet');
    await animazioniFinite(page);
    assert.equal(await page.locator('#app[inert]').count(), 1, 'l\'app dietro è inattiva');
    assert.equal(await sheet().getAttribute('aria-modal'), 'true');
    assert.equal(await sheet().getAttribute('role'), 'dialog');
    assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.sheet')), 'il fuoco passa dentro il pannello');
    // il Tab (tastiera esterna) non esce dal pannello
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.sheet')), 'Tab resta nel pannello'); }
    // lo scorrimento sul pannello non muove la pagina dietro
    const v0 = await page.evaluate(() => document.getElementById('view').scrollTop);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#layer .sheet')).overscrollBehaviorY), 'contain', 'il pannello non passa lo scorrimento alla pagina');
    assert.equal(await page.evaluate(() => document.getElementById('app').inert), true, 'la pagina dietro non reagisce (né tocchi né scorrimento)');
    assert.equal(await page.evaluate(() => document.getElementById('view').scrollTop), v0);
    assert.equal(await page.evaluate(() => document.scrollingElement.scrollTop), 0, 'il documento non scorre');
    // Esc chiude
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
    // un tocco sullo sfondo chiude
    await page.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap();
    await page.waitForSelector('#layer .sheet');
    // un tocco sullo sfondo subito dopo l'apertura (doppio tocco sul pulsante) non chiude il pannello...
    await page.touchscreen.tap(195, 30); await page.waitForTimeout(100);
    assert.equal(await sheet().count(), 1, 'un tocco sullo sfondo nei primi istanti non richiude il pannello appena aperto');
    // ...mentre dopo qualche istante sì
    await page.waitForTimeout(400);
    await page.touchscreen.tap(195, 30);
    await page.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
    assert.equal(await page.locator('#app[inert]').count(), 0);
    // conferma sopra un pannello: chiusa la conferma, il pannello sotto resta e l'app resta inattiva
    await vai(page, 'progressi/test');
    await btn('Registra un risultato').tap();
    await page.waitForSelector('#layer .sheet input'); await animazioniFinite(page);
    await sheet().locator('label.field', { hasText: 'Risultato' }).locator('input').fill('12');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#layer .sheet:has-text("Scartare le modifiche?")');
    assert.equal(await page.locator('#layer .sheet:has-text("Scartare le modifiche?")').count(), 1, 'la richiesta di conferma sta sopra il pannello');
    await page.locator('#layer .sheet', { hasText: 'Scartare le modifiche?' }).getByRole('button', { name: 'Continua a modificare' }).tap();
    await page.locator('#layer .sheet', { hasText: 'Scartare le modifiche?' }).waitFor({ state: 'detached' });
    assert.equal(await page.locator('#layer .sheet').count(), 1, 'sotto resta il pannello con i dati scritti');
    assert.equal(await page.locator('#app[inert]').count(), 1, 'sotto resta il pannello: l\'app è ancora inattiva');
    await page.keyboard.press('Escape');
    await page.locator('#layer .sheet', { hasText: 'Scartare le modifiche?' }).getByRole('button', { name: 'Scarta' }).tap();
    await page.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
    assert.equal(await page.locator('#app[inert]').count(), 0);
  });

  // ===================================================================================================================
  await prova('5. Scorrimento: solo l\'area interna scorre, barre fisse, titolo compatto, nessun rimbalzo del documento', async () => {
    await riparti(page);
    await vai(page, 'esercizi/per/tutti');
    await page.waitForSelector('.list .cell');
    const stato = () => page.evaluate(() => ({
      doc: document.scrollingElement.scrollTop, vista: document.getElementById('view').scrollTop, max: document.getElementById('view').scrollHeight - document.getElementById('view').clientHeight,
      tab: document.getElementById('tabbar').getBoundingClientRect().bottom, alto: innerHeight, overscroll: getComputedStyle(document.getElementById('view')).overscrollBehaviorY,
      compatto: +getComputedStyle(document.querySelector('.nav .ctitle')).opacity,
    }));
    const prima = await stato();
    assert.ok(prima.max > 600, 'la lista è abbastanza lunga da scorrere');
    await scorri(page, 700); await page.waitForTimeout(400);
    // il titolo compatto compare con una breve dissolvenza: su una macchina lenta si aspetta che finisca (al massimo 3 s)
    await page.waitForFunction(() => +getComputedStyle(document.querySelector('.nav .ctitle')).opacity > 0.5, null, { timeout: 3000 }).catch(() => {});
    const dopo = await stato();
    assert.ok(dopo.vista > 300, `la vista scorre (${dopo.vista})`);
    assert.equal(dopo.doc, 0, 'il documento non scorre mai');
    assert.equal(dopo.tab, prima.tab, 'la barra delle schede resta al suo posto scorrendo');
    assert.ok(dopo.compatto > 0.5, `il titolo compatto compare scorrendo (${dopo.compatto})`);
    // fino in fondo e oltre: il documento non si sposta (niente fascia vuota sotto la barra)
    await page.evaluate(() => { document.getElementById('view').scrollTop = 1e6; });
    await scorri(page, 900); await page.waitForTimeout(250);
    const fondo = await stato();
    assert.equal(fondo.doc, 0); assert.equal(fondo.tab, prima.tab);
    await shot('scorrimento-in-fondo');
    // dall'alto, scorrere verso l'alto non sposta il documento
    await page.evaluate(() => { document.getElementById('view').scrollTop = 0; });
    await scorri(page, -900); await page.waitForTimeout(250);
    assert.equal((await stato()).doc, 0);
    // il pannello ha il proprio scorrimento, che non passa alla pagina
    await vai(page, 'progressi/test');
    await btn('Registra un risultato').tap();
    await page.waitForSelector('#layer .sheet'); await animazioniFinite(page);
    assert.equal(await sheet().evaluate((e) => getComputedStyle(e).overscrollBehaviorY), 'contain', 'il pannello non passa lo scorrimento alla pagina');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
    // tornando indietro da una scheda esercizio si ritrova il punto della lista
    await vai(page, 'esercizi/per/tutti');
    await page.evaluate(() => { document.getElementById('view').scrollTop = 900; });
    const scrollPrima = await page.evaluate(() => document.getElementById('view').scrollTop);
    const i = await page.evaluate(() => { const v = document.getElementById('view').getBoundingClientRect(); return [...document.querySelectorAll('a.rowmain[href^="#/esercizi/"]')].findIndex((a) => { const r = a.getBoundingClientRect(); return r.top > v.top + 120 && r.bottom < v.bottom - 80; }); });
    await page.locator('a.rowmain[href^="#/esercizi/"]').nth(i).tap();
    await page.waitForSelector('#view .vista-esercizio'); await page.locator('.nav .back').tap();
    await page.waitForSelector('.list .cell'); await page.waitForTimeout(200);
    assert.ok(Math.abs((await page.evaluate(() => document.getElementById('view').scrollTop)) - scrollPrima) < 40, 'ritorno al punto della lista');
  });

  // ===================================================================================================================
  await prova('6. Seduta: completamento delle serie, annulla, valori scritti, recupero visibile', async () => {
    await riparti(page);
    await vai(page, `seduta/${dati.vivoId}`);
    await page.waitForSelector('.panel');
    await animazioniFinite(page);
    await shot('seduta-serie-attiva');
    // un vero tocco su un campo lo mette a fuoco e non lo ingrandisce (testo ≥ 16 px)
    const carico = page.getByLabel('carico (kg)');
    await carico.tap();
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'carico (kg)');
    assert.ok(num(await carico.evaluate((e) => getComputedStyle(e).fontSize)) >= 16, 'campo ≥ 16 px: iPhone non ingrandisce la pagina');
    assert.equal(await page.evaluate(() => visualViewport?.scale ?? 1), 1, 'nessuno zoom della pagina');
    await carico.fill('20');
    await page.getByLabel('ripetizioni (ripetizioni)').fill('8');
    const fatte = () => page.locator('.setrow.done').count();
    await page.getByRole('button', { name: 'Fatta', exact: true }).tap();
    await page.waitForSelector('.setrow.done');
    assert.match(await page.locator('.setrow.done').first().textContent(), /8 rip · 20 kg/, 'il valore scritto subito prima di «Fatta» è salvato');
    assert.equal(await fatte(), 1);
    await page.waitForSelector('.restpill');
    // «Annulla» nel timer appena partito (0.42.0: prima era un avviso sopra il timer): la serie torna da fare
    await page.waitForSelector('.restpill:has-text("fatta")');
    await page.locator('.restpill').getByRole('button', { name: 'Annulla' }).tap();
    await page.waitForFunction(() => document.querySelectorAll('.setrow.done').length === 0);
    // si rifà e si va avanti: «Copia precedente» e +2,5 kg
    await page.getByLabel('carico (kg)').fill('20'); await page.getByLabel('ripetizioni (ripetizioni)').fill('8');
    await page.getByRole('button', { name: 'Fatta', exact: true }).tap();
    await page.waitForFunction(() => document.querySelectorAll('.setrow.done').length === 1);
    // «Copia» compare solo quando cambierebbe qualcosa: si cambia il carico e si riportano i valori della serie precedente
    await page.getByRole('button', { name: 'Aumenta carico' }).tap();
    await page.getByRole('button', { name: 'Copia precedente', exact: true }).tap();
    assert.equal(await page.getByLabel('carico (kg)').inputValue(), '20');
    await page.getByRole('button', { name: 'Aumenta carico' }).tap();
    const dopoPiu = await page.getByLabel('carico (kg)').inputValue();
    assert.equal(dopoPiu.replace(',', '.'), '22', `il pulsante + aggiunge 2 kg con manubri e kettlebell (il campo mostra «${dopoPiu}»)`);
    await page.getByRole('button', { name: 'Fatta', exact: true }).tap();
    await page.waitForFunction(() => document.querySelectorAll('.setrow.done').length === 2);
    // il timer non copre il pulsante «Fatta» e sta dentro lo schermo
    await animazioniFinite(page); // la pillola sale dal basso: si misura a fine entrata
    const rp = await page.locator('.restpill').boundingBox();
    const alto = page.viewportSize().height;
    assert.ok(rp.y >= 0 && rp.y + rp.height <= alto, `timer dentro lo schermo (${Math.round(rp.y)}–${Math.round(rp.y + rp.height)} su ${alto})`);
    await shot('seduta-con-timer');
  });

  await prova('7. Timer di recupero: conto alla rovescia, ±15 s, fine, ricarica e ritorno da altre schermate', async () => {
    const { ctx: c2, page: p2, errori: e2, dati: d2 } = await apri(browser, base, PRINCIPALE, { clock: true });
    try {
      await vai(p2, `seduta/${d2.vivoId}`);
      await p2.waitForSelector('.panel');
      await p2.getByLabel('carico (kg)').fill('20'); await p2.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await p2.getByRole('button', { name: 'Fatta', exact: true }).tap();
      await p2.waitForSelector('.restpill');
      const sec = async () => { const t = await p2.locator('.restpill .time').textContent(); const [m, s] = t.replace('+', '').split(':').map(Number); return m * 60 + s; };
      const t0 = await sec();
      assert.ok(t0 > 20, `il recupero parte da un tempo ragionevole (${t0} s)`);
      await p2.clock.fastForward(30000);
      await p2.waitForFunction((t) => { const [m, s] = document.querySelector('.restpill .time').textContent.split(':').map(Number); return m * 60 + s <= t - 28; }, t0, { timeout: 4000 });
      const t1 = await sec();
      assert.ok(t0 - t1 >= 28 && t0 - t1 <= 32, `dopo 30 s mancano ${t0 - t1} s in meno`);
      // ±15 s: il confronto tiene conto del tempo passato davvero tra le due letture (orologio della pagina), così una macchina
      // lenta non fa sembrare sbagliato un recupero giusto; la tolleranza resta di 1 s come prima
      const ora = () => p2.evaluate(() => Date.now());
      const dopoTocco = async (nome) => {
        const testo = await p2.locator('.restpill .time').textContent();
        const prima = await sec(); const t0p = await ora();
        await p2.getByRole('button', { name: nome }).tap();
        // si aspetta il ridisegno dopo il tocco (il tempo mostrato cambia di circa 15 s, non di 1)
        await p2.waitForFunction(([v, p]) => { const [m, s] = document.querySelector('.restpill .time').textContent.replace('+', '').split(':').map(Number); return document.querySelector('.restpill .time').textContent !== v && Math.abs(m * 60 + s - p) >= 10; }, [testo, prima], { timeout: 3000 }).catch(() => {});
        const dopo = await sec(); const passati = Math.ceil(((await ora()) - t0p) / 1000);
        return { prima, dopo, passati };
      };
      const piu = await dopoTocco('Aggiungi 15 secondi');
      assert.ok(piu.dopo >= piu.prima + 15 - piu.passati - 1, `+15 s allunga il recupero (${piu.prima} → ${piu.dopo}, ${piu.passati} s passati)`);
      const meno = await dopoTocco('Togli 15 secondi');
      assert.ok(Math.abs(meno.dopo - (meno.prima - 15)) <= meno.passati + 1, `−15 s lo accorcia (${meno.prima} → ${meno.dopo}, ${meno.passati} s passati)`);
      // ricaricando la pagina (iOS può chiudere l'app in background) il recupero resta quello: l'istante di fine è salvato con la seduta
      // (si confronta l'istante salvato, non il conto: l'orologio finto riparte a ogni caricamento)
      const fine = () => p2.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return (await createRepo(await openBackend()).getWorkout(id)).rest?.endsAt || null; }, d2.vivoId);
      const fineAttesa = await fine();
      assert.ok(fineAttesa, 'il recupero è salvato con la seduta');
      await p2.reload(); await p2.waitForSelector('.restpill');
      assert.equal(await fine(), fineAttesa, 'dopo la ricarica il recupero non riparte da capo');
      // e si vede anche fuori dalla seduta (pillola) e riporta alla seduta
      await vai(p2, 'calendario');
      await p2.waitForSelector('#restmini');
      await p2.locator('#restmini').tap();
      await p2.waitForSelector('.sessionbar');
      // alla fine: «Recupero finito», poi si chiude da solo
      await p2.clock.fastForward((await sec()) * 1000 + 5000);
      await p2.waitForSelector('.restpill.done');
      assert.match(await p2.locator('.restpill .lab').textContent(), /finito/i);
      await p2.getByRole('button', { name: 'Chiudi il timer' }).tap();
      assert.equal(await p2.locator('.restpill').count(), 0, 'chiuso il timer non resta nulla');
    } finally { raccogli({ errori: e2 }); await c2.close(); }
  });

  // ===================================================================================================================
  await prova('8. Tema chiaro, scuro e automatico (segue l\'iPhone)', async () => {
    await riparti(page);
    const colore = () => page.evaluate(() => ({ tema: document.documentElement.dataset.theme, sfondo: getComputedStyle(document.body).backgroundColor, testo: getComputedStyle(document.body).color, meta: document.querySelector('meta[name=theme-color]')?.getAttribute('content'), schema: matchMedia('(prefers-color-scheme: dark)').matches ? 'scuro' : 'chiaro' }));
    await vai(page, 'profilo/impostazioni');
    await page.getByRole('button', { name: 'Chiaro', exact: true }).tap(); await page.waitForTimeout(300);
    const chiaro = await colore();
    await page.getByRole('button', { name: 'Scuro', exact: true }).tap(); await page.waitForTimeout(300);
    const scuro = await colore();
    assert.equal(chiaro.tema, 'chiaro'); assert.equal(scuro.tema, 'scuro');
    assert.notEqual(chiaro.sfondo, scuro.sfondo, 'lo sfondo cambia');
    assert.notEqual(chiaro.testo, scuro.testo, 'il testo cambia');
    assert.notEqual(chiaro.meta, scuro.meta, 'il colore della barra del telefono (theme-color) cambia');
    // automatico: segue l'impostazione dell'iPhone, anche mentre l'app è aperta
    await page.getByRole('button', { name: 'Automatico', exact: true }).tap();
    await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(400);
    assert.equal((await colore()).tema, 'chiaro', 'automatico + iPhone chiaro → tema chiaro');
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(400);
    assert.equal((await colore()).tema, 'scuro', 'automatico + iPhone scuro → tema scuro');
    // la scelta resta dopo la ricarica, senza lampo del tema sbagliato: il tema è già applicato prima del disegno
    await page.emulateMedia({ colorScheme: 'light' });
    await page.reload(); await page.waitForSelector('#view > .page');
    assert.equal((await colore()).tema, 'chiaro', 'dopo la ricarica il tema automatico segue ancora l\'iPhone');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.getByRole('button', { name: 'Scuro', exact: true }).tap();
    await page.emulateMedia({ colorScheme: null });
  });

  raccogli({ errori });
  await ctx.close();

  // ===================================================================================================================
  await prova('9. Tastiera (simulata): pannello sopra la tastiera, campo visibile, nessun salto della pagina', async () => {
    const { ctx: c3, page: p3, errori: e3 } = await apri(browser, base, PRINCIPALE, { tastiera: true });
    try {
      const alto = p3.viewportSize().height;
      await vai(p3, 'progressi/test');
      await p3.getByRole('button', { name: 'Registra un risultato' }).first().tap();
      await p3.waitForSelector('#layer .sheet input'); await animazioniFinite(p3);
      const campo = p3.locator('#layer .sheet label.field', { hasText: 'Risultato' }).locator('input');
      await campo.tap();
      assert.ok(num(await campo.evaluate((e) => getComputedStyle(e).fontSize)) >= 16, 'campo ≥ 16 px: nessuno zoom alla comparsa della tastiera');
      const KB = 336; // altezza tipica della tastiera di iPhone in verticale
      await p3.evaluate((px) => window.__tastiera(px), KB);
      await p3.waitForFunction(() => document.documentElement.classList.contains('kb-aperta'));
      assert.equal(await p3.evaluate(() => document.documentElement.style.getPropertyValue('--kb')), `${KB}px`, 'l\'app misura l\'altezza della tastiera');
      await p3.waitForTimeout(250);
      const bs = await p3.locator('#layer .sheet').boundingBox();
      assert.ok(bs.y + bs.height <= alto - KB + 1, `il pannello sta sopra la tastiera (fondo a ${Math.round(bs.y + bs.height)}, tastiera da ${alto - KB})`);
      assert.ok(bs.y >= 0, 'il pannello non esce dalla cima dello schermo');
      const bc = await campo.boundingBox();
      assert.ok(bc.y >= 0 && bc.y + bc.height <= alto - KB, `il campo in modifica è visibile (${Math.round(bc.y)}–${Math.round(bc.y + bc.height)})`);
      assert.equal(await p3.evaluate(() => document.scrollingElement.scrollTop), 0, 'il documento non scorre con la tastiera');
      await campo.fill('37,5');
      assert.equal(await campo.inputValue(), '37,5');
      await shot('tastiera-simulata', p3);
      // tastiera chiusa: il pannello riprende il suo posto e il documento è fermo
      await p3.evaluate(() => window.__tastiera(0));
      await p3.waitForFunction(() => !document.documentElement.classList.contains('kb-aperta'));
      assert.equal(await p3.evaluate(() => document.documentElement.style.getPropertyValue('--kb')), '0px');
      await p3.waitForTimeout(500); // l'app riallinea la vista dopo la chiusura
      assert.equal(await p3.evaluate(() => document.scrollingElement.scrollTop), 0);
      // anche in una seduta, con i campi di carico e ripetizioni: la tastiera aperta non sposta il documento né allarga la pagina.
      // (Che iOS faccia scorrere la vista fino al campo toccato è comportamento di Safari: qui non si può provare.)
      await p3.keyboard.press('Escape'); // il campo ha un valore: chiede se scartarlo
      await p3.locator('#layer .sheet', { hasText: 'Scartare le modifiche?' }).getByRole('button', { name: 'Scarta' }).tap();
      await p3.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
      const d3 = await p3.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const { startFree } = await import('/js/data/sessione.js'); const w = await startFree(createRepo(await openBackend())); return w.id; });
      await vai(p3, `seduta/${d3}`);
      await p3.getByRole('button', { name: 'Aggiungi esercizio' }).first().tap();
      await p3.getByLabel('Cerca esercizio').fill('goblet');
      await p3.locator('#layer .sheet .rowmain', { hasText: 'Goblet squat' }).first().tap();
      await p3.waitForSelector('.panel'); await animazioniFinite(p3);
      await p3.evaluate((px) => window.__tastiera(px), KB);
      await p3.getByLabel('carico (kg)').tap();
      await p3.waitForTimeout(300);
      assert.equal(await p3.evaluate(() => document.scrollingElement.scrollTop), 0, 'in seduta, con la tastiera, il documento non scorre');
      assert.equal(await p3.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1), false, 'in seduta, con la tastiera, nessuno scorrimento orizzontale');
      await p3.evaluate(() => window.__tastiera(0));
    } finally { raccogli({ errori: e3 }); await c3.close(); }
  });

  // ===================================================================================================================
  await prova('10. Gesto «indietro» dal bordo (app installata): soglie, scorrimento verticale, touchcancel', async () => {
    const { ctx: c4, page: p4, errori: e4 } = await apri(browser, base, PRINCIPALE, { standalone: true });
    try {
      const L = p4.viewportSize().width;
      const alla = async (rotta) => { await vai(p4, 'esercizi/per/tutti'); await p4.waitForSelector('.list .cell'); await p4.locator('a.rowmain[href^="#/esercizi/"]').first().tap(); await p4.waitForSelector('#view .vista-esercizio'); await animazioniFinite(p4); return hash(p4); };
      const dettaglio = await alla();
      const trasforma = () => p4.evaluate(() => { const e = document.querySelector('#view > .page'); return { t: e?.style.transform || '', o: e?.style.opacity || '' }; });
      // a) dal bordo, oltre un terzo dello schermo: torna indietro
      await trascina(p4, [6, 400], [Math.round(L * 0.6), 405], { passi: 10 });
      await p4.waitForFunction(() => location.hash === '#/esercizi/per/tutti');
      // b) non dal bordo (a metà schermo): niente
      await p4.goForward().catch(() => {}); await p4.waitForFunction((d) => location.hash === d, dettaglio).catch(async () => { await vai(p4, dettaglio.slice(2)); });
      await animazioniFinite(p4);
      await trascina(p4, [Math.round(L / 2), 400], [Math.round(L * 0.9), 405], { passi: 10 });
      await p4.waitForTimeout(400);
      assert.equal(await hash(p4), dettaglio, 'un gesto che non parte dal bordo non fa tornare indietro');
      // c) gesto corto dal bordo: la schermata torna al suo posto
      await trascina(p4, [6, 400], [60, 402], { passi: 6 });
      await p4.waitForTimeout(500);
      assert.equal(await hash(p4), dettaglio, 'gesto corto: resta');
      assert.deepEqual(await trasforma(), { t: '', o: '' }, 'gesto corto: nessuna trasformazione rimasta');
      // d) dal bordo ma in verticale (scorrimento): niente
      await trascina(p4, [6, 300], [12, 650], { passi: 10 });
      await p4.waitForTimeout(400);
      assert.equal(await hash(p4), dettaglio, 'scorrimento verticale dal bordo: resta');
      // e) touchcancel dopo un trascinamento lungo: il sistema ha interrotto il gesto → NON si torna indietro e si ripulisce
      await trascina(p4, [6, 400], [Math.round(L * 0.7), 405], { passi: 10, fine: 'cancel' });
      await p4.waitForTimeout(500);
      assert.equal(await hash(p4), dettaglio, 'touchcancel: il gesto annullato dal sistema non deve far cambiare schermata');
      assert.deepEqual(await trasforma(), { t: '', o: '' }, 'touchcancel: la schermata torna al suo posto');
      // f) con un pannello aperto il gesto non vale
      await p4.locator('.nav .navbtn').first().tap().catch(() => {});
      // g) fuori dall'app installata (Safari) il gesto non esiste: prova nel contesto principale
    } finally { raccogli({ errori: e4 }); await c4.close(); }
    const { ctx: c5, page: p5, errori: e5 } = await apri(browser, base, PRINCIPALE, { standalone: false });
    try {
      await vai(p5, 'esercizi/per/tutti'); await p5.waitForSelector('.list .cell'); await p5.locator('a.rowmain[href^="#/esercizi/"]').first().tap(); await p5.waitForSelector('#view .vista-esercizio'); await animazioniFinite(p5);
      const h0 = await hash(p5);
      await trascina(p5, [6, 400], [Math.round(p5.viewportSize().width * 0.7), 405], { passi: 10 });
      await p5.waitForTimeout(400);
      assert.equal(await hash(p5), h0, 'in Safari il gesto è del browser: l\'app non lo duplica');
    } finally { raccogli({ errori: e5 }); await c5.close(); }
  });

  // ===================================================================================================================
  await prova('11. Area sicura (simulata): notch, barra Home, orizzontale', async () => {
    // Playwright non ha notch: si impostano a mano le variabili che l'app legge da env(safe-area-inset-*) (--sat/--sab/--sal/--sar)
    const prova1 = async (profilo, area, controlli) => {
      const { ctx: c6, page: p6, errori: e6, dati: d6 } = await apri(browser, base, profilo, { standalone: true, area });
      try {
        assert.equal(await p6.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sab').trim()), area.b + 'px', 'area sicura impostata');
        await controlli(p6, d6);
      } finally { raccogli({ errori: e6 }); await c6.close(); }
    };
    // verticale: notch/isola in alto 47 px, barra Home in basso 34 px (valori di un iPhone 14)
    await prova1(PRINCIPALE, { t: 47, b: 34, l: 0, r: 0 }, async (p, d) => {
      const alto = p.viewportSize().height;
      await vai(p, 'oggi'); await p.waitForSelector('.largetitle');
      const nav = await p.evaluate(() => { const n = document.querySelector('.nav'); const cs = getComputedStyle(n); const primo = [...n.querySelectorAll('button, a, .ctitle')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.getBoundingClientRect().top); return { padTop: parseFloat(cs.paddingTop), minH: parseFloat(cs.minHeight), primo: Math.min(...primo, 999), top: n.getBoundingClientRect().top }; });
      assert.ok(nav.padTop >= 47, `la barra in alto lascia 47 px per il notch (padding ${nav.padTop})`);
      assert.ok(nav.primo >= 47 - 1 || nav.primo === 999, `nessun pulsante sotto il notch (primo a ${nav.primo})`);
      const tb = await p.evaluate(() => { const t = document.getElementById('tabbar'); const cs = getComputedStyle(t); const r = t.getBoundingClientRect(); const icone = [...t.querySelectorAll('.tab')].map((a) => a.getBoundingClientRect()); return { padB: parseFloat(cs.paddingBottom), bottom: r.bottom, h: r.height, tabBottom: Math.max(...icone.map((i) => i.bottom)) }; });
      // barra flottante: galleggia sopra la barra Home (34 px) con il suo stacco
      assert.ok(tb.bottom <= alto - 34 && tb.bottom >= alto - 34 - 20, `la barra delle schede galleggia subito sopra la barra Home (fondo a ${Math.round(tb.bottom)}, barra Home da ${alto - 34})`);
      assert.ok(tb.tabBottom <= alto - 34 + 1, `i pulsanti delle schede stanno sopra la barra Home (fondo a ${Math.round(tb.tabBottom)}, limite ${alto - 34})`);
      // il pannello: contenuto sopra la barra Home
      await p.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap(); await p.waitForSelector('#layer .sheet'); await animazioniFinite(p);
      const sp = await p.evaluate(() => { const s = document.querySelector('#layer .sheet'); const cs = getComputedStyle(s); const ult = [...s.querySelectorAll('button, a')].filter((e) => e.getBoundingClientRect().height > 0).pop(); return { padB: parseFloat(cs.paddingBottom), ultimoBottom: ult.getBoundingClientRect().bottom, fondo: s.getBoundingClientRect().bottom, alto: innerHeight }; });
      assert.ok(sp.fondo <= sp.alto - 34, `il pannello galleggia sopra la barra Home (fondo a ${Math.round(sp.fondo)}, barra Home da ${sp.alto - 34})`);
      assert.ok(sp.ultimoBottom <= sp.alto - 34, 'l\'ultimo pulsante del pannello è fuori dalla zona della barra Home');
      // con la tastiera aperta l'area sicura in basso non serve (il pannello poggia sulla tastiera): vedi sezione 9
      await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
      // seduta: la barra in alto sotto il notch e il timer sopra la barra Home
      await vai(p, `seduta/${d.vivoId}`); await p.waitForSelector('.sessionbar');
      const sb = await p.evaluate(() => ({ pad: parseFloat(getComputedStyle(document.querySelector('.sessionbar')).paddingTop) }));
      assert.ok(sb.pad >= 47, `la barra della seduta lascia 47 px in alto (padding ${sb.pad})`);
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await p.getByRole('button', { name: 'Fatta', exact: true }).tap(); await p.waitForSelector('.restpill'); await animazioniFinite(p);
      const rp = await p.locator('.restpill').boundingBox(); const tbb = await p.locator('#tabbar').boundingBox().catch(() => null);
      assert.ok(rp.y + rp.height <= alto - 34, `il timer sta sopra la barra Home (fondo a ${Math.round(rp.y + rp.height)}, limite ${alto - 34})`);
      await shot('area-sicura-verticale', p);
      // un avviso (toast) non finisce sotto la barra delle schede
      const tz = await p.locator('.toast').boundingBox().catch(() => null);
      if (tz && tbb) assert.ok(tz.y + tz.height <= tbb.y + 1, 'l\'avviso sta sopra la barra delle schede');
    });
    // orizzontale: notch a sinistra (o a destra) di 47 px, barra Home di 21 px
    await prova1(PROFILO_ORIZZONTALE, { t: 0, b: 21, l: 47, r: 47 }, async (p, d) => {
      await vai(p, 'oggi'); await p.waitForSelector('.largetitle');
      const r = await p.evaluate(() => {
        const cs = getComputedStyle(document.getElementById('view'));
        const tab = document.querySelector('#tabbar .in') || document.getElementById('tabbar');
        const tcs = getComputedStyle(document.getElementById('tabbar'));
        const titolo = document.querySelector('.largetitle, h1'); const tb = titolo.getBoundingClientRect();
        const tabs = [...document.querySelectorAll('#tabbar .tab')].map((a) => a.getBoundingClientRect());
        return { padL: parseFloat(cs.paddingLeft), padR: parseFloat(cs.paddingRight), tabPadL: parseFloat(tcs.paddingLeft), tabPadR: parseFloat(tcs.paddingRight), titoloSx: tb.left, primaTab: Math.min(...tabs.map((x) => x.left)), ultimaTab: Math.max(...tabs.map((x) => x.right)), W: innerWidth, scorre: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
      });
      assert.ok(r.padL >= 47 && r.padR >= 47, `i contenuti lasciano 47 px ai lati (${r.padL}/${r.padR})`);
      assert.ok(r.titoloSx >= 47, `il titolo non finisce sotto il notch (parte da ${Math.round(r.titoloSx)})`);
      assert.ok(r.primaTab >= 47 && r.ultimaTab <= r.W - 47, `le schede restano nell'area sicura (${Math.round(r.primaTab)}–${Math.round(r.ultimaTab)} su ${r.W})`);
      assert.ok(!r.scorre, 'nessuno scorrimento orizzontale');
      await shot('area-sicura-orizzontale', p);
      // seduta in orizzontale (schermo basso 340 px): la barra in alto non resta fissa a occupare metà schermo e «Fatta» si raggiunge
      await vai(p, `seduta/${d.vivoId}`); await p.waitForSelector('.panel'); await animazioniFinite(p);
      const barra = await p.evaluate(() => { const b = document.querySelector('.sessionbar'); return { pos: getComputedStyle(b).position, h: b.getBoundingClientRect().height, H: innerHeight }; });
      assert.ok(barra.pos !== 'sticky' || barra.h <= barra.H * 0.4, `orizzontale: la barra della seduta occupa troppo (${barra.pos}, ${Math.round(barra.h)} su ${barra.H})`);
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await p.getByRole('button', { name: 'Fatta', exact: true }).scrollIntoViewIfNeeded(); await p.getByRole('button', { name: 'Fatta', exact: true }).tap();
      await p.waitForSelector('.setrow.done');
      await shot('seduta-orizzontale', p);
    });
  });

  // ===================================================================================================================
  // tutte le schermate dell'app (a 320 px, testo normale e grande)
  const TUTTE_LE_SCHERMATE = (d) => [['oggi', 'oggi'], ['seduta', `seduta/${d.vivoId}`], ['calendario', 'calendario'], ['calendario-settimana', `calendario/settimana/${giorno(0)}`], ['calendario-giorno', `calendario/giorno/${giorno(0)}`],
    ['nuova-attivita', 'attivita/nuova'], ['allenamento', 'schede'], ['scheda', `schede/${d.programId}`], ['progressione', `schede/${d.programId}/progressione`], ['nuova-scheda', 'schede/nuova'], ['chiedi-a-claude', 'schede/claude'], ['importa', 'schede/importa'],
    ['esercizi', 'esercizi'], ['esercizio-catalogo', 'esercizi/goblet_squat'], ['progressi', 'progressi'], ['storico', 'progressi/storico'], ['esercizio', 'progressi/esercizio/goblet_squat'], ['atleta', 'progressi/atleta'], ['test', 'progressi/test'],
    ['profilo', 'profilo'], ['dati', 'profilo/dati'], ['dati-sezione', 'profilo/dati/3'], ['impostazioni', 'profilo/impostazioni'], ['backup', 'profilo/backup'], ['promemoria', 'profilo/promemoria']];
  const SCHERMATE = (d) => [['oggi', 'oggi'], ['calendario', 'calendario'], ['allenamento', 'schede'], ['scheda', `schede/${d.programId}`], ['progressi', 'progressi'], ['esercizi', 'esercizi'], ['esercizio', 'progressi/esercizio/goblet_squat'], ['profilo', 'profilo'], ['seduta', `seduta/${d.vivoId}`], ['nuova-attivita', 'attivita/nuova']];
  for (const tema of ['scuro', 'chiaro']) {
    await prova(`12. Schermate su iPhone, tema ${tema}: screenshot, scorrimento orizzontale, sovrapposizioni, testi tagliati`, async () => {
      for (const profilo of PROFILI_SCHERMATE) {
        const { ctx: c7, page: p7, errori: e7, dati: d7 } = await apri(browser, base, profilo, { tema });
        try {
          const etichetta = profilo.replace(/[^A-Za-z0-9]+/g, '-').replace(/-$/, '');
          for (const [nome, rotta] of SCHERMATE(d7)) { await vai(p7, rotta); await shot(`schermata-${tema}-${etichetta}-${nome}`, p7); }
          // un pannello aperto e un avviso
          await vai(p7, 'oggi');
          await p7.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap(); await p7.waitForSelector('#layer .sheet'); await animazioniFinite(p7);
          await shot(`schermata-${tema}-${etichetta}-pannello`, p7);
          assert.equal(await p7.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming?.().iterations === Infinity).length), 0, 'nessuna animazione infinita');
          // testo grande (come in Impostazioni di iPhone): niente si rompe
          await p7.keyboard.press('Escape'); await p7.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
          await p7.evaluate(() => { const t = document.createElement('style'); t.id = 'prova-testo'; t.textContent = 'html { font-size: 23px !important; }'; document.head.append(t); });
          for (const [nome, rotta] of SCHERMATE(d7).filter(([n]) => ['oggi', 'seduta', 'profilo'].includes(n))) { await vai(p7, rotta); await shot(`schermata-${tema}-${etichetta}-testo-grande-${nome}`, p7); }
          console.log(`   ok: ${profilo}`);
        } finally { raccogli({ errori: e7 }); await c7.close(); }
      }
    });
  }

  // ===================================================================================================================
  // Revisione di rifinitura (0.10.0): gesti interrotti, pannelli, timer in background, seduta, dashboard, movimento ridotto, schermi piccoli
  // ===================================================================================================================
  await prova('13. Gesti robusti: secondo dito, pointercancel, dito fuori dal componente, listener non duplicati', async () => {
    const { ctx: c, page: p, errori: e } = await apri(browser, base, PRINCIPALE, { standalone: true, strumenti: true });
    try {
      const apriPannello = async () => { await animazioniFinite(p); await p.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap(); await p.waitForSelector('#layer .sheet .grab'); await animazioniFinite(p); const b = await p.locator('#layer .sheet .grab').boundingBox(); await sulPannello(p, b.x + b.width / 2, b.y + 3); return [b.x + b.width / 2, b.y + 3]; };
      const chiudiPannello = async () => { await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh')); };
      const transform = () => p.locator('#layer .sheet').evaluate((el) => el.style.transform);
      await riparti(p);
      const base0 = await p.evaluate(() => window.__ascolti());
      const gestoDocumento = (a) => Object.keys(a).filter((k) => /\|(pointermove|pointerup|pointercancel|touchmove|touchend|touchcancel)\|/.test(k));

      // a) un secondo dito durante il trascinamento: il pannello torna al suo posto e resta aperto
      let [x, y] = await apriPannello();
      await dito(p, 'touchstart', x, y);
      for (let i = 1; i <= 5; i++) { await dito(p, 'touchmove', x, y + i * 24); await p.waitForTimeout(20); }
      await ditoN(p, 'touchstart', [[x, y + 120], [x + 70, y + 120]], [[x + 70, y + 120]]);
      await p.waitForTimeout(450);
      assert.equal(await transform(), '', 'secondo dito: il pannello torna al suo posto');
      assert.equal(await p.locator('#layer .sheet').count(), 1, 'secondo dito: il pannello resta aperto');
      await ditoN(p, 'touchend', [], [[x, y + 120], [x + 70, y + 120]]);
      assert.equal(await p.locator('#layer .sheet').count(), 1, 'rilascio dopo il secondo dito: nessuna chiusura');
      // e dopo l'interruzione il gesto successivo funziona normalmente. Si aspetta che il pannello sia tornato davvero al suo posto:
      // su una macchina lenta l'animazione di ritorno può non essere ancora partita e il dito cadrebbe sullo sfondo, non sul pannello
      await animazioniFinite(p);
      await sulPannello(p, x, y);
      await trascina(p, [x, y], [x, y + 320]);
      await p.waitForFunction(() => !document.querySelector('#layer .sheet'));
      await p.waitForFunction(() => !document.querySelector('#layer .sh'), null, { timeout: 2500 });

      // b) pointercancel (mouse/penna): ripristina e non lascia nulla di attivo
      [x, y] = await apriPannello();
      await puntatore(p, 'pointerdown', x, y, '#layer .sheet .grab');
      await puntatore(p, 'pointermove', x, y + 140);
      assert.ok(/translateY\((1[0-9][0-9]|[2-9][0-9])/.test(await transform()), 'il pannello segue il puntatore');
      await puntatore(p, 'pointercancel', x, y + 140);
      await p.waitForTimeout(450);
      assert.equal(await transform(), '', 'pointercancel: il pannello torna al suo posto');
      assert.deepEqual(gestoDocumento(await p.evaluate(() => window.__ascolti())).filter((k) => !(k in base0)), [], 'pointercancel: nessun listener di gesto rimasto sul documento');
      await puntatore(p, 'pointermove', x, y + 320); await puntatore(p, 'pointerup', x, y + 320);
      await p.waitForTimeout(300);
      assert.equal(await p.locator('#layer .sheet').count(), 1, 'dopo pointercancel un movimento successivo non chiude il pannello');
      await chiudiPannello();

      // c) il dito esce dal pannello (di lato e fuori dallo schermo): il gesto continua a seguire la direzione verticale e si chiude con una trascinata lunga
      [x, y] = await apriPannello();
      await trascina(p, [x, y], [-40, y + 330], { passi: 10 });
      await p.waitForFunction(() => !document.querySelector('#layer .sheet'));
      await p.waitForFunction(() => !document.querySelector('#layer .sh'), null, { timeout: 2500 });

      // d) listener: aprire e chiudere pannelli, trascinare, annullare e cambiare schermata non lascia nulla in più
      for (let i = 0; i < 12; i++) {
        [x, y] = await apriPannello();
        if (i % 3 === 1) { await trascina(p, [x, y], [x, y + 200], { fine: 'cancel', passi: 4, ritardo: 5 }); await p.waitForTimeout(260); }
        if (i % 3 === 2) { await puntatore(p, 'pointerdown', x, y, '#layer .sheet .grab'); await puntatore(p, 'pointermove', x, y + 60); await puntatore(p, 'pointercancel', x, y + 60); await p.waitForTimeout(260); }
        await chiudiPannello();
      }
      for (const r of ['calendario', 'progressi', 'oggi', 'esercizi', 'schede', 'oggi']) { await vai(p, r); }
      await p.waitForSelector('#view > .page');
      const dopo = await p.evaluate(() => window.__ascolti());
      const diff = Object.fromEntries(Object.entries(dopo).filter(([k, n]) => n !== (base0[k] || 0)));
      assert.deepEqual(diff, {}, `listener su document/window cambiati dopo aperture, gesti annullati e cambi di schermata: ${JSON.stringify(diff)}`);

      // e) gesto «indietro» con un secondo dito: la schermata torna al suo posto e non si cambia pagina
      await vai(p, 'esercizi/per/tutti'); await p.waitForSelector('.list .cell');
      await p.locator('a.rowmain[href^="#/esercizi/"]').first().tap(); await p.waitForSelector('#view .vista-esercizio'); await animazioniFinite(p);
      const dett = await hash(p);
      const L = p.viewportSize().width;
      await dito(p, 'touchstart', 6, 400);
      for (let i = 1; i <= 6; i++) { await dito(p, 'touchmove', 6 + i * 25, 402); await p.waitForTimeout(20); }
      assert.notEqual(await p.evaluate(() => document.querySelector('#view > .page').style.transform), '', 'il gesto è in corso');
      await ditoN(p, 'touchstart', [[160, 402], [L - 60, 500]], [[L - 60, 500]]);
      await p.waitForTimeout(450);
      assert.equal(await p.evaluate(() => document.querySelector('#view > .page').style.transform), '', 'secondo dito: la schermata torna al suo posto');
      await ditoN(p, 'touchend', [], [[160, 402], [L - 60, 500]]);
      await p.waitForTimeout(400);
      assert.equal(await hash(p), dett, 'secondo dito: nessun ritorno alla schermata precedente');
      // f) gesto riuscito: la schermata esce di lato (non torna al centro per poi rientrare) e si arriva davvero indietro
      await trascina(p, [6, 400], [Math.round(L * 0.7), 405], { passi: 8 });
      await p.waitForFunction(() => location.hash === '#/esercizi/per/tutti');
      await p.waitForSelector('#view > .page .list');
      assert.equal(await p.locator('#view > .page').count(), 1, 'una sola schermata dopo il ritorno');
      assert.equal(await p.evaluate(() => document.querySelector('#view > .page').style.transform), '', 'nessuna trasformazione rimasta sulla schermata nuova');
    } finally { raccogli({ errori: e }); await c.close(); }
  });

  await prova('14. Pannelli: doppio tocco, aperture rapide, navigazione con un pannello aperto, stato sempre coerente', async () => {
    const { ctx: c, page: p, errori: e, dati } = await apri(browser, base, PRINCIPALE, { vivo: false });
    try {
      await riparti(p);
      const aperti = () => p.locator('#layer .sheet').count();
      const pulito = async () => { await p.waitForFunction(() => !document.querySelector('#layer .sh') && !document.querySelector('#layer .scrim')); assert.equal(await p.locator('#app[inert]').count(), 0, 'app inattiva senza pannelli'); };
      // doppio tocco veloce (due click a 30 ms) su pulsanti che aprono un pannello: ne deve comparire uno solo
      // (due tocchi veri nello stesso punto: il secondo cade sul pulsante o, se il pannello è già comparso, sullo sfondo)
      const doppio = async (loc, nome) => { const b = await loc.boundingBox(); const x = b.x + b.width / 2; const y = b.y + b.height / 2; await p.touchscreen.tap(x, y); await p.waitForTimeout(60); await p.touchscreen.tap(x, y); await p.waitForTimeout(900); assert.ok((await aperti()) <= 1, `${nome}: doppio tocco apre ${await aperti()} pannelli`); return aperti(); };
      assert.equal(await doppio(p.locator('.nav .navbtn[aria-label^="Aggiungi"]'), '«+» di Oggi'), 1, 'un doppio tocco su «+» lascia aperto il pannello (il secondo tocco non lo richiude)');
      await p.keyboard.press('Escape'); await pulito();
      await doppio(p.getByRole('button', { name: /Altre opzioni/ }).first(), 'Altre opzioni della seduta prevista');
      await p.keyboard.press('Escape'); await pulito();
      await doppio(p.getByRole('button', { name: 'Inizia la seduta' }).first(), 'Inizia la seduta');
      // «Inizia la seduta» porta alla seduta (o a un pannello): si torna a Oggi
      await riparti(p);
      // aperture e chiusure rapide: nessun resto di pannello, app attiva
      for (let i = 0; i < 8; i++) { await p.locator('.nav .navbtn[aria-label^="Aggiungi"]').evaluate((el) => el.click()); await p.keyboard.press('Escape'); }
      await p.waitForTimeout(500); await pulito();
      // riaprire subito dopo aver chiuso: il pannello nuovo non eredita nulla dal vecchio
      await p.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap(); await p.waitForSelector('#layer .sheet'); await p.keyboard.press('Escape');
      await p.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap();
      await p.waitForFunction(() => document.querySelectorAll('#layer .sheet').length === 1 && !document.querySelector('#layer .sh:not(.sheet)'), null, { timeout: 3000 });
      assert.equal(await aperti(), 1);
      // navigazione con un pannello aperto (tasto «indietro» di Safari o gesto di sistema): la schermata cambia e il pannello non resta sopra quella sbagliata
      await vai(p, 'progressi'); await vai(p, 'progressi/test');
      await p.getByRole('button', { name: 'Registra un risultato' }).first().tap(); await p.waitForSelector('#layer .sheet'); await animazioniFinite(p);
      await p.goBack(); // il tasto «indietro» di Safari
      await p.waitForFunction(() => location.hash === '#/progressi', null, { timeout: 5000 });
      await p.waitForFunction(() => !document.querySelector('#layer .sheet'), null, { timeout: 3000 });
      await p.waitForTimeout(400);
      assert.equal(await aperti(), 0, 'cambiando schermata con la cronologia non resta un pannello della schermata precedente');
      await pulito();
      // un pannello con modifiche non salvate: cambiando schermata la schermata NON cambia finché non si sceglie (vedi sezione 22)
      await vai(p, 'progressi/test');
      await p.getByRole('button', { name: 'Registra un risultato' }).first().tap();
      await p.waitForSelector('#layer .sheet input'); await animazioniFinite(p);
      await p.locator('#layer .sheet label.field', { hasText: 'Risultato' }).locator('input').fill('44');
      await p.evaluate(() => { location.hash = '#/oggi'; });
      await p.locator('#layer .sheet', { hasText: 'Scartare le modifiche?' }).waitFor();
      // il passo nella cronologia si annulla un istante dopo la domanda: su una macchina lenta si aspetta che sia tornato, poi si controlla
      await p.waitForFunction(() => location.hash === '#/progressi/test', null, { timeout: 5000 }).catch(() => {});
      assert.equal(await hash(p), '#/progressi/test', 'con modifiche non salvate la schermata non cambia finché non si sceglie');
      await p.locator('#layer .sheet', { hasText: 'Scartare le modifiche?' }).getByRole('button', { name: 'Scarta' }).tap();
      await p.waitForFunction(() => location.hash === '#/oggi');
      await pulito();
    } finally { raccogli({ errori: e }); await c.close(); }
  });

  await prova('15. Timer: ritorno in primo piano, nessun timer duplicato, navigazione durante la seduta', async () => {
    // a) ritorno in primo piano: l'orologio finto salta in avanti senza far scattare i timer (come quando Safari sospende JavaScript)
    const k = await apri(browser, base, PRINCIPALE, { clock: true });
    try {
      await vai(k.page, `seduta/${k.dati.vivoId}`); await k.page.waitForSelector('.panel');
      await k.page.getByLabel('carico (kg)').fill('20'); await k.page.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await k.page.getByRole('button', { name: 'Fatta', exact: true }).tap();
      await k.page.waitForSelector('.restpill'); await animazioniFinite(k.page);
      const sec = async (sel) => { const t = (await k.page.locator(sel).first().textContent()).trim(); const m = t.replace('+', '').split(':').map(Number); return m.length === 3 ? m[0] * 3600 + m[1] * 60 + m[2] : m[0] * 60 + m[1]; };
      const recupero0 = await sec('.restpill .time');
      const tempo0 = await sec('.sessionbar .meta .num');
      await k.page.clock.pauseAt(new Date(Date.now() + 300)); // i timer si fermano: come quando Safari sospende JavaScript
      await k.page.waitForTimeout(100);
      await k.page.clock.setSystemTime(new Date(Date.now() + 90000)); // 90 s «nel sonno»
      await k.page.waitForTimeout(150);
      // nessun timer è scattato: lo schermo è ancora vecchio
      assert.ok(Math.abs((await sec('.restpill .time')) - recupero0) <= 2, 'prima del ritorno in primo piano lo schermo è ancora quello di prima (prova ben impostata: nessun timer è scattato)');
      await k.page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pageshow')); });
      await k.page.waitForTimeout(150);
      const finito = await k.page.locator('.restpill').evaluate((el) => el.classList.contains('done'));
      const tempoDopo = await sec('.sessionbar .meta .num');
      assert.ok(tempoDopo - tempo0 >= 85, `il tempo di seduta si ricalcola subito al ritorno (${tempo0} → ${tempoDopo} s)`);
      assert.ok(finito || (await sec('.restpill .time')) <= recupero0 - 85, `il recupero si ricalcola subito al ritorno (da ${recupero0} s)`);
      // anche la pillola fuori dalla seduta
      await vai(k.page, 'calendario'); await k.page.waitForSelector('#restmini');
      const m0 = (await k.page.locator('#restmini .time').textContent()).trim();
      await k.page.clock.setSystemTime(new Date(Date.now() + 30000));
      await k.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await k.page.waitForTimeout(150);
      assert.notEqual((await k.page.locator('#restmini .time').textContent()).trim(), m0, 'anche la pillola fuori dalla seduta si aggiorna al ritorno');
    } finally { raccogli({ errori: k.errori }); await k.ctx.close(); }

    // b) nessun timer duplicato e nessuna perdita di stato cambiando schermata durante la seduta
    const c = await apri(browser, base, PRINCIPALE, { strumenti: true });
    try {
      const p = c.page;
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel');
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await p.getByRole('button', { name: 'Fatta', exact: true }).tap(); await p.waitForSelector('.restpill');
      const sulla = await p.evaluate(() => window.__intervalli());
      const fatte = await p.locator('.setrow.done').count();
      for (let i = 0; i < 5; i++) {
        await p.locator('.sessionbar a.back').tap(); await p.waitForSelector('.largetitle'); await p.waitForSelector('#restmini');
        await p.locator('#restmini').tap(); await p.waitForSelector('.sessionbar'); await p.waitForSelector('.restpill');
      }
      assert.equal(await p.evaluate(() => window.__intervalli()), sulla, 'dopo 5 andata e ritorno i timer attivi sono gli stessi (nessun duplicato)');
      assert.equal(await p.locator('.restpill').count(), 1, 'un solo timer sulla seduta');
      assert.equal(await p.locator('.setrow.done').count(), fatte, 'le serie fatte restano dopo aver cambiato schermata');
      assert.equal(await p.locator('.panel').count(), 1, 'un solo pannello attivo');
      // il recupero continua a contare mentre si è altrove e non riparte da capo
      const finePrima = await p.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return (await createRepo(await openBackend()).getWorkout(id)).rest.endsAt; }, c.dati.vivoId);
      await p.locator('.sessionbar a.back').tap(); await p.waitForSelector('#restmini'); await p.waitForTimeout(700);
      const fineDopo = await p.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return (await createRepo(await openBackend()).getWorkout(id)).rest.endsAt; }, c.dati.vivoId);
      assert.equal(fineDopo, finePrima, 'l\'istante di fine del recupero non cambia mentre si è su un\'altra schermata');
      // chiusa la seduta, nessun timer resta acceso
      await p.locator('#restmini').tap(); await p.waitForSelector('.sessionbar');
      await p.locator('.sessionbar').getByRole('button', { name: 'Termina' }).tap();
      await p.locator('#layer .sheet').getByRole('button', { name: 'Salva' }).tap();
      await p.waitForFunction(() => !document.querySelector('.restpill') && !document.querySelector('#restmini'));
      assert.ok((await p.evaluate(() => window.__intervalli())) <= 1, 'a seduta chiusa non restano timer del recupero');
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('16. Seduta: «Ora», recupero rapido, campi in sospeso salvati quando l\'app va in background', async () => {
    const c = await apri(browser, base, PRINCIPALE);
    try {
      const p = c.page;
      // con i comandi fissi (predefiniti) la serie in corso è sempre in vista in basso: la riga «Ora» non serve
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.dock-serie .panel'); await animazioniFinite(p);
      assert.equal(await p.locator('.sessionbar .nowline').count(), 0, 'con i comandi fissi non c\'è la riga «Ora»');
      assert.match(await p.locator('.dock-serie .panel .head').textContent(), /Goblet squat.*Serie 1 di 3/, 'la zona fissa dice esercizio e serie');
      // senza comandi fissi la riga «Ora» resta
      await comandiFissi(p, false);
      await vai(p, 'oggi'); await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.entry .panel'); await animazioniFinite(p);
      // a) la riga «Ora» dice sempre che cosa fare
      // compare solo quando la serie attiva è fuori schermo: all'apertura non c'è, scorrendo sì
      const ora = p.locator('.sessionbar .nowline');
      assert.equal(await ora.isVisible(), false, 'con la serie attiva in vista la riga «Ora» non serve');
      await p.evaluate(() => { document.getElementById('view').scrollTop = 1e6; });
      await p.waitForTimeout(400);
      const panelInVista = () => p.evaluate(() => { const r = document.querySelector('.panel').getBoundingClientRect(); const vis = Math.min(r.bottom, innerHeight) - Math.max(r.top, 96); return vis >= r.height / 2; });
      if (!(await panelInVista())) await ora.waitFor(); // fuori schermo la serie attiva: la riga «Ora» compare
      assert.match(await ora.textContent(), /Ora: Goblet squat.*serie 1 di 3/, 'la riga «Ora» indica esercizio e serie');
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await p.getByRole('button', { name: 'Fatta', exact: true }).tap();
      await p.waitForFunction(() => /serie 2 di 3/.test(document.querySelector('.sessionbar .nowline')?.textContent || ''));
      // la riga «Ora» è un pulsante: porta alla serie attiva anche se si è scorso altrove
      await p.evaluate(() => { document.getElementById('view').scrollTop = 1e6; });
      await p.waitForTimeout(400);
      if (await ora.isVisible()) await ora.tap(); // se la pagina scorre, la riga porta alla serie attiva
      await p.waitForTimeout(700);
      const r = await p.locator('.panel').boundingBox();
      assert.ok(r.y > 0 && r.y < p.viewportSize().height, 'la serie attiva è in vista (la riga «Ora» porta lì quando serve)');
      // b) recupero rapido dalla barra: senza cercare nel menu
      await p.getByRole('button', { name: 'Chiudi il timer' }).tap();
      assert.equal(await p.locator('.restpill').count(), 0);
      const rapido = p.locator('.sessionbar').getByRole('button', { name: 'Avvia il recupero' });
      assert.equal(await rapido.count(), 1, 'il pulsante di recupero è nella barra della seduta');
      const bb = await rapido.boundingBox(); assert.ok(bb.width >= 40 && bb.height >= 40, `bersaglio di tocco ≥ 40 px (${Math.round(bb.width)}×${Math.round(bb.height)})`);
      await rapido.tap(); await p.waitForSelector('.restpill');
      assert.equal(await p.locator('.sessionbar').getByRole('button', { name: 'Avvia il recupero' }).isVisible(), false, 'con il recupero in corso il pulsante non si ripete');
      await p.getByRole('button', { name: 'Chiudi il timer' }).tap();
      // c) un valore scritto e non confermato si salva quando l'app va in background
      await p.getByLabel('carico (kg)').fill('22,5'); // nessun blur: come quando si blocca il telefono con la tastiera aperta
      await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      await p.waitForTimeout(400);
      const salvato = await p.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const w = await createRepo(await openBackend()).getWorkout(id); return w.entries[0].sets.map((s) => s.load); }, c.dati.vivoId);
      assert.ok(salvato.includes(22.5), `il carico scritto (22,5) è salvato anche senza confermare (carichi salvati: ${salvato.join(', ')})`);
      // e lo stesso nella zona fissa (che sta fuori dalla pagina)
      await comandiFissi(p, true);
      await vai(p, 'oggi'); await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.dock-serie .panel');
      await p.getByLabel('carico (kg)').fill('24,5');
      await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      await p.waitForTimeout(400);
      const dopo = await p.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const w = await createRepo(await openBackend()).getWorkout(id); return w.entries[0].sets.map((s) => s.load); }, c.dati.vivoId);
      assert.ok(dopo.includes(24.5), `anche dalla zona fissa il carico scritto è salvato (carichi salvati: ${dopo.join(', ')})`);
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('17. Dashboard: la seduta prevista è la prima cosa, poi la settimana; gli avvisi non la spingono giù', async () => {
    for (const profilo of ['iPhone SE (3rd gen)', PRINCIPALE]) {
      const c = await apri(browser, base, profilo, { vivo: false });
      try {
        const p = c.page; await vai(p, 'oggi'); await p.waitForSelector('.hero');
        const alto = p.viewportSize().height;
        const hero = await p.locator('.hero').boundingBox(); const inizia = await p.getByRole('button', { name: 'Inizia la seduta' }).boundingBox();
        assert.ok(inizia.y + inizia.height <= alto - 56, `${profilo}: «Inizia la seduta» si vede senza scorrere (fondo a ${Math.round(inizia.y + inizia.height)} su ${alto})`);
        const ordine = await p.evaluate(() => [...document.querySelectorAll('#view .page > .hero, #view .page > .notice, #view .page > a.notice, #view .page > .sec')].map((e) => (e.matches('.hero') ? 'hero' : e.matches('.notice') ? 'avviso' : e.querySelector('h2')?.textContent || '?')));
        assert.equal(ordine[0], 'hero', `${profilo}: il primo blocco è la seduta prevista (ordine: ${ordine.join(' > ')})`);
        const iSett = ordine.indexOf('Questa settimana'); const iAvv = ordine.indexOf('avviso');
        assert.ok(iSett > 0 && (iAvv === -1 || iAvv > iSett), `${profilo}: la settimana viene prima degli avvisi (${ordine.join(' > ')})`);
        assert.ok(hero.y < 260, `${profilo}: la seduta prevista inizia in alto (${Math.round(hero.y)} px)`);
        await shot(`dashboard-${profilo.replace(/[^A-Za-z0-9]+/g, '-')}`, p);
      } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
    }
  });

  await prova('18. Movimento ridotto: nessuna animazione in corso nelle azioni principali', async () => {
    const c = await apri(browser, base, PRINCIPALE, { movimentoRidotto: true });
    try {
      const p = c.page;
      // Con «Riduci movimento» le animazioni durano un istante: su una macchina lenta possono risultare «in corso» fino al fotogramma
      // successivo. Si aspettano due fotogrammi prima di contare: una vera animazione (anche solo di 100 ms) è ancora in corso e fa fallire la prova.
      const animazioni = () => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(document.getAnimations().filter((a) => a.playState === 'running').length)))));
      assert.equal(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true, 'la preferenza è attiva');
      await vai(p, 'oggi'); assert.equal(await animazioni(), 0, 'cambio di schermata');
      await p.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap(); await p.waitForSelector('#layer .sheet');
      assert.equal(await animazioni(), 0, 'apertura di un pannello');
      await p.keyboard.press('Escape'); assert.equal(await animazioni(), 0, 'chiusura di un pannello');
      assert.equal(await p.locator('#layer .sh').count(), 0, 'il pannello sparisce subito');
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel');
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await p.getByRole('button', { name: 'Fatta', exact: true }).tap(); await p.waitForSelector('.setrow.done');
      assert.equal(await animazioni(), 0, 'completamento di una serie (rimbalzo, avviso, timer)');
      // gesti: con il movimento ridotto la schermata non si sposta seguendo il dito ma il gesto funziona lo stesso
      await vai(p, 'calendario'); await p.waitForSelector('.cal');
      await p.locator('.nav .navbtn[aria-label^="Aggiungi"]').first().tap().catch(() => {});
      await p.waitForTimeout(200);
      assert.equal(await animazioni(), 0, 'nessuna animazione anche dopo altre azioni');
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('19. Schermi piccoli (320 px) e testo grande: nessun taglio, sovrapposizione o scorrimento orizzontale', async () => {
    for (const [px, etichetta] of [[17, 'testo-normale'], [23, 'testo-grande']]) {
      const c = await apri(browser, base, 'iPhone SE (3rd gen)', { viewport: { width: 320, height: 568 }, testoPx: px === 17 ? null : px });
      try {
        const p = c.page;
        for (const [nome, rotta] of TUTTE_LE_SCHERMATE(c.dati)) { await vai(p, rotta); await shot(`piccolo-320-${etichetta}-${nome}`, p); }
        // il pannello della serie con testo grande e il pannello «Termina seduta»
        await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel');
        const lp = await p.locator('.panel').boundingBox(); assert.ok(lp.x >= 0 && lp.x + lp.width <= 320 + 1, `${etichetta}: il pannello della serie sta nello schermo (${Math.round(lp.x)}–${Math.round(lp.x + lp.width)})`);
        for (const b of await p.locator('.panel .rpe button, .panel .stepper button, .panel .btn').all()) { const r = await b.boundingBox(); if (r) assert.ok(r.width >= 36 && r.height >= 40, `${etichetta}: pulsante del pannello troppo piccolo (${Math.round(r.width)}×${Math.round(r.height)})`); }
        await p.locator('.sessionbar').getByRole('button', { name: 'Termina' }).tap(); await p.waitForSelector('#layer .sheet'); await animazioniFinite(p);
        await shot(`piccolo-320-${etichetta}-termina`, p);
        await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
        // la barra in basso: le cinque etichette stanno nella loro colonna
        await vai(p, 'oggi');
        const tab = await p.evaluate(() => [...document.querySelectorAll('#tabbar .tab')].map((a) => { const s = a.querySelector('span'); return { t: s.textContent, w: s.scrollWidth, c: a.clientWidth }; }));
        for (const t of tab) assert.ok(t.w <= t.c + 1, `${etichetta}: l'etichetta «${t.t}» sporge dalla sua colonna (${t.w} su ${t.c})`);
      } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
    }
  });

  // ===================================================================================================================
  // Revisione 0.11.0: fondo dello schermo, navigazione con modifiche non salvate, seduta e salvataggi
  // ===================================================================================================================
  await prova('21. Fondo dello schermo: nessuna fascia di colore diverso sotto l\'app, barra Home libera (verifica sui pixel)', async () => {
    // Su iPhone l'area visibile può scendere oltre l'app (vista lasciata spostata dopo la tastiera, area della pagina più corta
    // dello schermo nell'app installata). Qui la si fa scendere apposta di 60 px spostando l'app verso l'alto, poi si leggono i
    // colori veri dello screenshot nella fascia scoperta: devono essere quelli di ciò che sta in fondo (barra delle schede o pagina).
    const SPOSTA = 60;
    for (const tema of ['scuro', 'chiaro']) {
      const c = await apri(browser, base, PRINCIPALE, { tema });
      try {
        const p = c.page; const H = p.viewportSize().height; const W = p.viewportSize().width;
        const fascia = async (nome) => {
          await p.addStyleTag({ content: `#app { transform: translateY(-${SPOSTA}px) !important; }` }).then((el) => el.evaluate((n) => { n.id = 'prova-spostamento'; }));
          await p.waitForTimeout(150);
          const img = leggiPng(await p.screenshot({ scale: 'css' }));
          await p.evaluate(() => document.getElementById('prova-spostamento')?.remove());
          const campioni = [];
          // in fondo alla fascia scoperta: lontano dall'ombra morbida della barra flottante (che sta sopra la fascia), dove si vedrebbe una banda
          for (const y of [H - 10, H - 3]) for (const x of [12, Math.round(W / 2), W - 12]) campioni.push(img.px(x, y));
          return { campioni, nome };
        };
        const colore = (expr) => p.evaluate((e) => { const d = document.createElement('div'); d.style.background = e; document.body.append(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; }, expr).then(rgbDi);
        // a) con la barra delle schede (Oggi): la barra galleggia sopra la pagina, quindi sotto continua la pagina
        await vai(p, 'oggi');
        const barra = await colore('var(--bar-solid)'); const pagina = await colore('var(--bg)');
        const a = await fascia('con barra');
        for (const px of a.campioni) assert.ok(distanza(px, pagina) <= 8, `${tema}, con la barra delle schede: sotto l'app c'è ${px.join(',')} invece dello sfondo della pagina ${pagina.join(',')} (fascia visibile)`);
        // b) senza barra (seduta): sotto la pagina continua lo sfondo della pagina. La zona dei comandi fissi arriva apposta fino al bordo
        //    (controllato nella 29b): qui si toglie per guardare che cosa c'è sotto l'app
        await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.sessionbar');
        await p.addStyleTag({ content: '.dock-serie { display: none !important; }' });
        const b = await fascia('senza barra');
        for (const px of b.campioni) assert.ok(distanza(px, pagina) <= 8, `${tema}, senza barra delle schede: sotto la pagina c'è ${px.join(',')} invece dello sfondo ${pagina.join(',')} (fascia visibile)`);
        // c) lo sfondo oltre l'app segue la schermata: colore della barra con la barra, della pagina senza
        assert.deepEqual(rgbDi(await p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)), pagina, `${tema}: senza barra il fondo del documento è quello della pagina`);
        await vai(p, 'calendario');
        assert.deepEqual(rgbDi(await p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)), pagina, `${tema}: anche con la barra (flottante) il fondo del documento è quello della pagina`);
        assert.ok(barra.length === 3, 'colore della barra letto');
      } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
    }
    // d) app installata: l'app occupa almeno l'altezza intera dello schermo e la barra delle schede tocca il fondo
    const k = await apri(browser, base, PRINCIPALE, { standalone: true, area: { t: 47, b: 34, l: 0, r: 0 } });
    try {
      const p = k.page;
      assert.ok(await p.evaluate(() => document.documentElement.classList.contains('installata')), 'l\'app installata è riconosciuta prima del primo disegno');
      const m = await p.evaluate(() => ({ app: document.getElementById('app').getBoundingClientRect().height, H: innerHeight, tab: document.getElementById('tabbar').getBoundingClientRect().bottom }));
      assert.ok(m.app >= m.H, `app installata: l'app è alta quanto lo schermo (${m.app} su ${m.H})`);
      assert.equal(Math.round(m.tab), m.H - 34 - 8, 'app installata: la barra delle schede galleggia 8 px sopra la barra Home');
      // e) schermate senza barra delle schede: l'ultimo pulsante non finisce nella zona della barra Home (34 px)
      await vai(p, `seduta/${k.dati.vivoId}`); await p.waitForSelector('.sessionbar');
      await p.evaluate(() => { document.getElementById('view').scrollTop = 1e6; }); await p.waitForTimeout(150);
      const ultimo = await p.evaluate(() => { const b = [...document.querySelectorAll('#view button, #view a')].filter((e) => e.getBoundingClientRect().height > 0).pop(); return b.getBoundingClientRect().bottom; });
      assert.ok(ultimo <= m.H - 34, `seduta: l'ultimo pulsante finisce a ${Math.round(ultimo)} px, dentro la zona della barra Home (oltre ${m.H - 34})`);
      for (const r of ['attivita/nuova', 'schede/nuova', 'profilo/dati/0']) {
        await vai(p, r); await p.evaluate(() => { document.getElementById('view').scrollTop = 1e6; }); await p.waitForTimeout(150);
        const u = await p.evaluate(() => { const b = [...document.querySelectorAll('#view button, #view a, #view input, #view textarea, #view select')].filter((e) => e.getBoundingClientRect().height > 0).pop(); return b ? b.getBoundingClientRect().bottom : 0; });
        const conBarra = await p.evaluate(() => !document.getElementById('tabbar').classList.contains('hidden'));
        assert.ok(conBarra || u <= m.H - 34, `${r}: l'ultimo controllo finisce a ${Math.round(u)} px, dentro la zona della barra Home`);
      }
    } finally { raccogli({ errori: k.errori }); await k.ctx.close(); }
    // f) vista spostata dopo la tastiera (visualViewport.offsetTop > 0): l'app la riporta in posizione, ma non con la tastiera
    //    aperta né con la pagina ingrandita con due dita
    const t = await apri(browser, base, PRINCIPALE, { tastiera: true });
    try {
      const p = t.page;
      const prova = (offset, scala, kb) => p.evaluate(([o, sc, kb]) => {
        let chiamate = 0; const orig = window.scrollTo;
        window.scrollTo = (...a) => { chiamate++; return orig.apply(window, a); };
        window.__vista(o, sc);
        document.documentElement.classList.toggle('kb-aperta', kb);
        window.visualViewport.dispatchEvent(new Event('scroll'));
        window.scrollTo = orig;
        window.__vista(0, 1);
        document.documentElement.classList.remove('kb-aperta');
        return chiamate;
      }, [offset, scala, kb]);
      assert.ok((await prova(48, 1, false)) >= 1, 'vista spostata a tastiera chiusa: l\'app la riallinea');
      assert.equal(await prova(48, 1, true), 0, 'con la tastiera aperta lo spostamento serve: non si tocca');
      assert.equal(await prova(48, 2, false), 0, 'con la pagina ingrandita con due dita non si tocca lo zoom dell\'utente');
      assert.equal(await prova(0, 1, false), 0, 'vista al suo posto: nessuna azione');
    } finally { raccogli({ errori: t.errori }); await t.ctx.close(); }
  });

  await prova('22. Cambio di schermata con modifiche non salvate: si chiede, si resta o si scarta, mai pannelli sopra la schermata sbagliata', async () => {
    const c = await apri(browser, base, PRINCIPALE, { vivo: false });
    try {
      const p = c.page;
      const conferma = () => p.locator('#layer .sheet', { hasText: 'Scartare le modifiche?' });
      const scrivi = async (valore) => {
        await vai(p, 'progressi/test');
        await p.getByRole('button', { name: 'Registra un risultato' }).first().tap();
        await p.waitForSelector('#layer .sheet input'); await animazioniFinite(p);
        await p.locator('#layer .sheet label.field', { hasText: 'Risultato' }).locator('input').fill(valore);
      };
      const titolo = () => p.evaluate(() => document.querySelector('#view h1')?.textContent || '');
      // a) un link (o il codice) porta altrove: la schermata resta, si chiede una volta sola anche se si insiste
      await vai(p, 'oggi'); await scrivi('44');
      await p.evaluate(() => { location.hash = '#/calendario'; });
      await conferma().waitFor();
      await p.evaluate(() => { location.hash = '#/profilo'; }); // secondo tentativo mentre si chiede
      await p.waitForTimeout(300);
      assert.equal(await conferma().count(), 1, 'una sola richiesta di conferma');
      assert.equal(await hash(p), '#/progressi/test', 'l\'indirizzo resta quello della schermata mostrata');
      assert.equal(await titolo(), 'Progressi', 'la schermata sotto non è cambiata');
      // «Continua a modificare»: si resta nel pannello, con il valore scritto, senza cambiare schermata
      await conferma().getByRole('button', { name: 'Continua a modificare' }).tap();
      await conferma().waitFor({ state: 'detached' }); await p.waitForTimeout(300);
      assert.equal(await hash(p), '#/progressi/test');
      assert.equal(await p.locator('#layer .sheet').count(), 1, 'il pannello resta aperto');
      assert.equal(await p.locator('#layer .sheet label.field', { hasText: 'Risultato' }).locator('input').inputValue(), '44', 'il valore scritto resta');
      assert.equal(await p.locator('#app[inert]').count(), 1, 'la schermata dietro resta inattiva');
      // b) tasto «indietro» di Safari: stessa logica; con «Scarta» si arriva alla schermata precedente, pulita
      await p.goBack();
      await conferma().waitFor();
      // la richiesta compare subito; l'indirizzo viene rimesso a posto subito dopo (history.forward è asincrono): su una macchina lenta
      // il controllo non deve leggerlo un attimo prima. Il controllo resta lo stesso: alla fine l'indirizzo è quello della schermata mostrata.
      await p.waitForFunction(() => location.hash === '#/progressi/test', null, { timeout: 3000 }).catch(() => {});
      assert.equal(await hash(p), '#/progressi/test', '«indietro» con modifiche: la schermata non cambia finché non si sceglie');
      await conferma().getByRole('button', { name: 'Scarta' }).tap();
      await p.waitForFunction(() => location.hash === '#/oggi', null, { timeout: 4000 });
      await p.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
      assert.equal(await p.locator('#app[inert]').count(), 0, 'dopo «Scarta» l\'app è attiva');
      assert.equal(await titolo(), 'Oggi', 'si arriva davvero alla schermata di destinazione');
      // c) Esc chiede; se mentre chiede si tenta anche di cambiare schermata, la richiesta resta una sola
      await scrivi('45');
      await p.keyboard.press('Escape');
      await conferma().waitFor();
      await p.evaluate(() => { location.hash = '#/profilo'; });
      await p.waitForTimeout(400);
      assert.equal(await conferma().count(), 1, 'Esc e cambio di schermata insieme: una sola richiesta');
      assert.equal(await hash(p), '#/progressi/test');
      await conferma().getByRole('button', { name: 'Scarta' }).tap();
      await p.waitForFunction(() => location.hash === '#/profilo' && !document.querySelector('#layer .sheet'), null, { timeout: 4000 });
      // Esc da solo con «Scarta»: si chiude il pannello e si resta sulla schermata
      await scrivi('46');
      await p.keyboard.press('Escape'); await conferma().waitFor();
      await conferma().getByRole('button', { name: 'Scarta' }).tap();
      await p.waitForFunction(() => !document.querySelector('#layer .sheet'));
      assert.equal(await hash(p), '#/progressi/test', 'chiudere il pannello non cambia schermata');
      // d) pannello senza modifiche: si chiude e la schermata cambia subito, senza domande
      await p.getByRole('button', { name: 'Registra un risultato' }).first().tap(); await p.waitForSelector('#layer .sheet'); await animazioniFinite(p);
      await p.evaluate(() => { location.hash = '#/oggi'; });
      await p.waitForFunction(() => location.hash === '#/oggi' && !document.querySelector('#layer .sheet'));
      assert.equal(await conferma().count(), 0, 'nessuna domanda senza modifiche');
      // e) il fuoco torna nella pagina e la pagina è utilizzabile
      await p.waitForSelector('.largetitle');
      assert.equal(await p.locator('#app[inert]').count(), 0);
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('23. Seduta: doppio tocco su «Fatta», salvataggi rapidi, errore dell\'archivio, avviso della fase', async () => {
    const c = await apri(browser, base, PRINCIPALE);
    try {
      const p = c.page;
      const leggi = () => p.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const w = await createRepo(await openBackend()).getWorkout(id); return { fatte: w.entries.flatMap((e) => e.sets).filter((s) => s.done && !s.deletedAt).length, carichi: w.entries[0].sets.map((s) => s.load) }; }, c.dati.vivoId);
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel'); await animazioniFinite(p);
      // a) doppio tocco su «Fatta»: una sola serie fatta (il secondo tocco cadrebbe sul pannello della serie dopo)
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await p.getByRole('button', { name: 'Fatta', exact: true }).scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
      const b = await p.getByRole('button', { name: 'Fatta', exact: true }).boundingBox();
      // due tocchi veri nello stesso punto a 80 ms: il secondo cade su ciò che il primo ha messo lì (serie dopo, riga appena fatta)
      await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(80);
      await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await p.waitForTimeout(600);
      const nFatte = await p.locator('.setrow.done').count();
      assert.equal(nFatte, 1, `doppio tocco su «Fatta»: una sola serie fatta (${nFatte})`);
      assert.equal((await leggi()).fatte, 1, 'e nell\'archivio ce n\'è una sola');
      assert.match(await p.locator('.panel .head').textContent(), /Serie 2 di 3/, 'il pannello attivo è quello della serie dopo, non la serie appena fatta riaperta');
      // dopo una pausa normale il tocco successivo vale
      await p.waitForTimeout(500);
      await p.getByRole('button', { name: 'Fatta', exact: true }).tap();
      await p.waitForFunction(() => document.querySelectorAll('.setrow.done').length === 2);
      // b) tocchi rapidi in sequenza e uscita immediata dalla schermata: nulla si perde e la seduta riletta è quella giusta
      for (let i = 0; i < 6; i++) await p.getByRole('button', { name: 'Aumenta carico' }).tap();
      await p.getByRole('button', { name: 'Fatta', exact: true }).tap();
      await p.locator('.sessionbar a.back').tap(); // subito, mentre le scritture sono in coda
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.sessionbar');
      const dopo = await leggi();
      assert.equal(dopo.fatte, 3, `tre serie fatte nell'archivio (${dopo.fatte})`);
      // l'esercizio finito si rilegge come riga compatta con la spunta; aprendola si vedono le tre serie
      assert.match(await p.locator('.entry.compatta.fatta').first().textContent(), /3\/3 serie/, 'la schermata riletta mostra le tre serie fatte (card compatta)');
      assert.ok(dopo.carichi.includes(32), `il carico portato a 32 kg con sei tocchi (2 kg l'uno, kettlebell) è salvato (${dopo.carichi.join(', ')})`);
      // c) archivio che non scrive: niente «Salvato» né «Seduta salvata»; tornato l'archivio, «riprova» salva
      await p.evaluate(() => { window.__putOriginale = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'workouts') throw new DOMException('Disco pieno (prova)', 'QuotaExceededError'); return window.__putOriginale.apply(this, a); }; });
      await p.getByRole('button', { name: 'Aumenta carico' }).first().tap().catch(() => {});
      await p.getByRole('button', { name: 'Aggiungi serie' }).first().tap();
      await p.waitForSelector('.saved.err');
      assert.match(await p.locator('.saved').textContent(), /Non salvato/, 'scrittura fallita: la barra dice «Non salvato»');
      await p.locator('.sessionbar').getByRole('button', { name: 'Termina' }).tap();
      await p.locator('#layer .sheet').getByRole('button', { name: 'Salva' }).tap();
      await p.waitForFunction(() => /Non sono riuscito a salvare|Seduta salvata/.test(document.querySelector('.toast')?.textContent || '')); // non l'avviso di un record precedente
      const avviso = await p.locator('.toast').textContent();
      assert.ok(!/Seduta salvata/.test(avviso), `con l'archivio che non scrive non si dice «Seduta salvata» (avviso: «${avviso}»)`);
      assert.match(avviso, /Non sono riuscito a salvare/);
      await p.waitForSelector('.sessionbar');
      const righe = () => p.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const w = await createRepo(await openBackend()).getWorkout(id); return { status: w.status, n: w.entries.reduce((t, e) => t + e.sets.filter((x) => !x.deletedAt).length, 0) }; }, c.dati.vivoId);
      const prima = await righe();
      assert.equal(prima.status, 'in_corso', 'la seduta resta in corso: nulla è stato scritto a metà');
      await p.locator('.allarme-salvataggio').waitFor(); // lo schermo riletto dice ancora che non è salvato
      await p.evaluate(() => { IDBObjectStore.prototype.put = window.__putOriginale; });
      await p.getByRole('button', { name: 'Aggiungi serie' }).first().tap();
      await p.waitForFunction(() => document.querySelector('.saved')?.classList.contains('ok')); // «Salvato» non si mostra più: lo stato resta nella classe
      const dopoRiprova = await righe();
      assert.equal(dopoRiprova.n, prima.n + 2, `con l'archivio tornato si salvano anche le modifiche fatte mentre non scriveva (${prima.n} → ${dopoRiprova.n} serie)`);
      // d) avviso della fase in seduta: titolo una volta sola, una frase, il resto dietro «Dettagli»
      const fase = await p.evaluate(async (tra3) => {
        const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const { startFromProgram } = await import('/js/data/sessione.js');
        const repo = createRepo(await openBackend());
        await repo.saveEvent({ type: 'torneo', date: tra3, endDate: tra3, title: 'Torneo di prova', gamesPlanned: 6 });
        const prog = (await repo.listPrograms()).find((x) => x.isCurrent); const pr = await repo.getProgram(prog.id);
        const w = await startFromProgram(repo, prog.id, pr.active.id, pr.active.sessions[0].id); return w.id;
      }, giorno(3));
      await vai(p, `seduta/${fase}`); await p.waitForSelector('.sessionbar');
      // dalla 0.40.0 la fase è un gettone (dalla 0.58.0 in testa alla seduta, non più nella barra); il testo lungo si apre toccandolo
      const gettone = p.locator('.gettone-fase');
      await gettone.waitFor();
      assert.match((await gettone.textContent()).trim(), /^Gara tra 3 giorni$/, 'il gettone dice quanti giorni mancano');
      assert.equal(await p.locator('#view .notice.info').count(), 0, 'niente più riquadro della fase in seduta');
      await gettone.tap();
      await p.waitForSelector('#layer .sheet');
      await p.locator('#layer .sheet').getByRole('button', { name: 'Chiudi' }).tap();
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('24. Schermo acceso durante la seduta: chiesto in seduta, tolto uscendo, ripreso al ritorno, disattivabile', async () => {
    const c = await apri(browser, base, PRINCIPALE, { schermo: true });
    try {
      const p = c.page;
      const st = () => p.evaluate(() => ({ attive: window.__schermo.attive, richieste: window.__schermo.richieste }));
      const attive = async (n, perche) => { await p.waitForFunction((x) => window.__schermo.attive === x, n, { timeout: 3000 }).catch(() => {}); assert.equal((await st()).attive, n, perche); };
      await attive(0, 'su Oggi lo schermo si blocca normalmente');
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel');
      await attive(1, 'seduta aperta: lo schermo resta acceso');
      await p.locator('.sessionbar a.back').tap(); await p.waitForSelector('.largetitle');
      await attive(0, 'uscendo dalla seduta lo schermo torna a bloccarsi');
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel');
      await attive(1, 'rientrando si chiede di nuovo');
      // iOS toglie il blocco quando l'app va in background; al ritorno in primo piano lo si chiede di nuovo
      await p.evaluate(() => window.__schermo.ultimo.__sistema());
      await attive(0, 'tolto dal sistema');
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await attive(1, 'al ritorno in primo piano lo schermo resta di nuovo acceso');
      // ridisegni della seduta (una serie fatta): nessun blocco in più
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await p.getByRole('button', { name: 'Fatta', exact: true }).tap(); await p.waitForSelector('.setrow.done');
      await attive(1, 'mai più di un blocco attivo');
      // seduta chiusa: lo schermo torna a bloccarsi
      await p.locator('.sessionbar').getByRole('button', { name: 'Termina' }).tap();
      await p.locator('#layer .sheet').getByRole('button', { name: 'Salva' }).tap();
      await p.waitForSelector('text=Serie svolte');
      await attive(0, 'seduta conclusa: nessun blocco');
      // impostazione disattivata: nessuna richiesta
      await vai(p, 'profilo/impostazioni');
      const interruttore = p.getByRole('switch', { name: 'Schermo sempre acceso' });
      assert.equal(await interruttore.isChecked(), true, 'attivo per impostazione predefinita');
      await interruttore.tap();
      const nuova = await p.evaluate(async () => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); const { startFree } = await import('/js/data/sessione.js'); return (await startFree(createRepo(await openBackend()))).id; });
      const prima = (await st()).richieste;
      await vai(p, `seduta/${nuova}`); await p.waitForSelector('.sessionbar'); await p.waitForTimeout(400);
      assert.equal((await st()).richieste, prima, 'con l\'impostazione spenta non si chiede lo schermo acceso');
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('25. Tastiera aperta in seduta: barra «Chiudi · Fatta» sopra la tastiera, la serie si chiude con un tocco', async () => {
    const c = await apri(browser, base, PRINCIPALE, { tastiera: true });
    try {
      const p = c.page; const H = p.viewportSize().height; const KB = 336;
      const barra = p.locator('body > .barra-tastiera');
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel'); await animazioniFinite(p);
      assert.equal(await barra.isVisible(), false, 'senza tastiera la barra non c\'è');
      await p.getByLabel('carico (kg)').tap();
      await p.evaluate((px) => window.__tastiera(px), KB);
      await barra.waitFor({ state: 'visible', timeout: 2000 });
      const b = await barra.boundingBox();
      assert.ok(Math.abs(b.y + b.height - (H - KB)) <= 1, `la barra è appoggiata sulla tastiera (fondo a ${Math.round(b.y + b.height)}, tastiera da ${H - KB})`);
      for (const nome of ['Chiudi', 'Fatta']) { const r = await barra.getByRole('button', { name: nome }).boundingBox(); assert.ok(r.height >= 44 && r.width >= 44, `«${nome}»: bersaglio ≥ 44 px`); }
      // scritto il carico, «Fatta» sulla barra conclude la serie con il valore appena scritto
      await p.getByLabel('carico (kg)').fill('24');
      await barra.getByRole('button', { name: 'Fatta' }).tap();
      await p.waitForSelector('.setrow.done');
      assert.match(await p.locator('.setrow.done').first().textContent(), /24 kg/, 'il valore scritto è salvato');
      // «Chiudi» toglie la tastiera e conferma il valore
      await p.evaluate(() => window.__tastiera(0)); await p.waitForTimeout(150);
      await p.getByLabel('carico (kg)').tap(); await p.evaluate((px) => window.__tastiera(px), KB);
      await barra.waitFor({ state: 'visible' });
      await p.getByLabel('carico (kg)').fill('26');
      await barra.getByRole('button', { name: 'Chiudi' }).tap();
      await p.waitForTimeout(450);
      assert.notEqual(await p.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'carico (kg)', '«Chiudi» toglie il fuoco dal campo (e quindi la tastiera)');
      assert.equal(await barra.isVisible(), false, 'senza un campo della serie a fuoco la barra sparisce');
      const salvato = await p.evaluate(async (id) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return (await createRepo(await openBackend()).getWorkout(id)).entries[0].sets.map((s) => s.load); }, c.dati.vivoId);
      assert.ok(salvato.includes(26), `«Chiudi» salva il valore scritto (${salvato.join(', ')})`);
      // la nota della serie non è un campo numerico: niente barra
      await p.evaluate(() => window.__tastiera(0));
      // lasciando la seduta la barra non resta nel documento
      await p.locator('.sessionbar a.back').tap(); await p.waitForSelector('.largetitle');
      assert.equal(await p.locator('body > .barra-tastiera').count(), 0, 'la barra si toglie con la seduta');
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('26. Barra delle schede in vetro: capsula flottante, pastiglia che scivola, premi e trascina, barra ridotta scorrendo', async () => {
    const c = await apri(browser, base, PRINCIPALE, { vivo: false });
    try {
      const p = c.page; const W = p.viewportSize().width; const H = p.viewportSize().height;
      const barra = () => p.evaluate(() => {
        const t = document.getElementById('tabbar'); const r = t.getBoundingClientRect(); const cs = getComputedStyle(t);
        const pa = t.querySelector('.pastiglia')?.getBoundingClientRect(); const at = t.querySelector('.tab[aria-current="page"]')?.getBoundingClientRect();
        return { l: r.left, r: r.right, b: r.bottom, h: r.height, raggio: parseFloat(cs.borderTopLeftRadius), filtro: cs.webkitBackdropFilter || cs.backdropFilter || '', ombre: cs.boxShadow,
          pastiglia: pa ? pa.left + pa.width / 2 : null, attiva: at ? at.left + at.width / 2 : null, mini: t.classList.contains('mini'), trascina: t.classList.contains('trascina'),
          sopra: [...t.querySelectorAll('.tab')].findIndex((a) => a.classList.contains('sopra')), trasf: t.querySelector('.pastiglia')?.style.transform || '',
          etichetta: getComputedStyle(t.querySelector('.tab span')).opacity };
      });
      const centri = () => p.evaluate(() => [...document.querySelectorAll('#tabbar .tab')].map((a) => { const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, href: a.getAttribute('href') }; }));
      const attendiIndicatore = (href) => p.waitForFunction((destinazione) => {
        const indicatore = document.querySelector('#tabbar .pastiglia');
        const attiva = document.querySelector('#tabbar .tab[aria-current="page"]');
        if (!indicatore || attiva?.getAttribute('href') !== destinazione || indicatore.getAnimations().length) return false;
        const a = indicatore.getBoundingClientRect(); const b = attiva.getBoundingClientRect();
        return Math.abs(a.left + a.width / 2 - b.left - b.width / 2) <= 2;
      }, href);
      // a) capsula flottante: arrotondata, centrata, staccata dai bordi e dal fondo
      await vai(p, 'oggi'); await p.waitForTimeout(300);
      let s = await barra();
      assert.ok(s.raggio >= s.h / 2 - 1, `capsula: angoli arrotondati (${s.raggio} su altezza ${s.h})`);
      assert.ok(Math.abs((s.l + s.r) / 2 - W / 2) <= 1, 'capsula centrata');
      assert.ok(s.l >= 8 && W - s.r >= 8, `lontana dai bordi (${Math.round(s.l)} e ${Math.round(W - s.r)} px)`);
      assert.ok(Math.abs(H - s.b - 8) <= 1, `galleggia 8 px sopra il fondo (qui senza barra Home): ${Math.round(H - s.b)} px`);
      // b) materiale: sfocatura del fondo e luci sul bordo
      assert.match(s.filtro, /blur\(22px\)/, `sfoca il fondo (${s.filtro})`);
      assert.match(s.ombre, /inset/, 'luci sul bordo (ombre interne)');
      // c) la pastiglia sta sotto la scheda attiva; cambiando sezione scivola e si ferma sotto la nuova
      assert.ok(Math.abs(s.pastiglia - s.attiva) <= 2, 'pastiglia sotto la scheda attiva');
      const C = await centri();
      await p.touchscreen.tap(C[3].x, C[3].y);
      await p.waitForTimeout(40);
      assert.ok(await p.evaluate(() => (document.querySelector('#tabbar .pastiglia')?.getAnimations() || []).length > 0), 'cambiando sezione la pastiglia scivola (animazione in corso)');
      await p.waitForFunction(() => location.hash === '#/progressi');
      await attendiIndicatore('#/progressi');
      s = await barra();
      assert.ok(Math.abs(s.pastiglia - s.attiva) <= 2, `la pastiglia si ferma sotto la scheda nuova (${s.pastiglia} contro ${s.attiva}; centro prima del tocco ${C[3].x})`);
      // d) premi e trascina: il vetro si solleva e segue il dito; al rilascio si va alla scheda sotto il dito
      const punta = (tipo, x, y) => p.evaluate(([tipo, x, y]) => {
        const bar = document.getElementById('tabbar'); const t = tipo === 'pointerdown' ? (document.elementFromPoint(x, y) || bar) : bar;
        t.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, buttons: tipo === 'pointerup' || tipo === 'pointercancel' ? 0 : 1, clientX: x, clientY: y }));
      }, [tipo, x, y]);
      const trascina = async (da, a, passi = 8) => { await punta('pointerdown', da.x, da.y); for (let k = 1; k <= passi; k++) { await punta('pointermove', da.x + ((a.x - da.x) * k) / passi, da.y); await p.waitForTimeout(16); } };
      await trascina(C[3], C[1]);
      s = await barra();
      assert.ok(s.trascina, 'durante il trascinamento la pastiglia è sollevata');
      assert.ok(Math.abs(s.pastiglia - C[1].x) <= 12, `la pastiglia segue il dito (${Math.round(s.pastiglia)} contro ${Math.round(C[1].x)})`);
      assert.equal(s.sopra, 1, 'la scheda sotto il dito si accende');
      assert.equal(await hash(p), '#/progressi', 'finché il dito è giù non si cambia sezione');
      // la luce del tocco non resta sulla scheda da cui si è partiti (segnalato dal telefono: «rimane l'alone di quello selezionato»):
      // né la classe, né il riflesso disegnato dal suo ::before
      const alone = await p.evaluate(() => [...document.querySelectorAll('#tabbar .tab')].map((a) => ({ premuto: a.classList.contains('premuto'), luce: +getComputedStyle(a, '::before').opacity })));
      assert.ok(alone.every((x) => !x.premuto), `nessuna scheda resta «premuta» durante il trascinamento (${JSON.stringify(alone.map((x) => x.premuto))})`);
      assert.ok(alone.every((x) => x.luce === 0), `nessun alone sulle schede durante il trascinamento (${JSON.stringify(alone.map((x) => x.luce))})`);
      assert.equal(await p.evaluate(() => document.querySelectorAll('#tabbar .pastiglia').length), 1, 'una sola pastiglia: segue il dito, non ne resta una ferma');
      // al rilascio il browser manda anche un click sulla scheda da cui si era partiti: non deve sceglierla
      await punta('pointerup', C[1].x, C[1].y);
      await p.evaluate(() => document.querySelectorAll('#tabbar .tab')[3].click());
      await p.waitForFunction(() => location.hash === '#/calendario', null, { timeout: 3000 });
      await attendiIndicatore('#/calendario');
      assert.equal(await hash(p), '#/calendario', 'il click che segue il trascinamento è ignorato: si resta sulla scheda scelta con il dito');
      s = await barra();
      assert.ok(!s.trascina && s.sopra === -1 && Math.abs(s.pastiglia - C[1].x) <= 2, 'al rilascio: sezione scelta, pastiglia al suo posto, nessuno stato rimasto');
      // e) gesto interrotto dal sistema: nessun cambio, pastiglia a posto
      await trascina(C[1], C[4]); await punta('pointercancel', C[4].x, C[4].y); await attendiIndicatore('#/calendario');
      s = await barra();
      assert.equal(await hash(p), '#/calendario', 'pointercancel: nessun cambio di sezione');
      assert.ok(!s.trascina && s.trasf === '' && Math.abs(s.pastiglia - C[1].x) <= 2, 'pointercancel: pastiglia a posto, nessuno stato rimasto');
      // f) si trascina via e si torna sulla scheda di partenza: nessun cambio
      await trascina(C[1], C[3]); for (let k = 1; k <= 6; k++) { await punta('pointermove', C[3].x + ((C[1].x - C[3].x) * k) / 6, C[1].y); await p.waitForTimeout(16); }
      await punta('pointerup', C[1].x, C[1].y); await p.waitForTimeout(700);
      assert.equal(await hash(p), '#/calendario', 'tornando sulla scheda di partenza non cambia nulla');
      // g) un tocco semplice resta un tocco
      await p.touchscreen.tap(C[0].x, C[0].y);
      await p.waitForFunction(() => location.hash === '#/oggi', null, { timeout: 3000 });
      // h) scorrendo verso il basso la barra si riduce alle sole icone; risalendo torna intera
      await vai(p, 'esercizi'); await p.waitForSelector('.list .cell');
      const intera = (await barra()).h;
      await scorri(p, 300); await p.waitForTimeout(150); await scorri(p, 400);
      await p.waitForFunction(() => {
        const etichetta = document.querySelector('#tabbar.mini .tab span');
        return etichetta && Number(getComputedStyle(etichetta).opacity) === 0;
      });
      s = await barra();
      assert.ok(s.mini && s.h < intera - 8, `scorrendo in giù la barra si riduce (${Math.round(s.h)} contro ${Math.round(intera)})`);
      assert.equal(Number(s.etichetta), 0, 'ridotta: solo icone (i nomi restano per VoiceOver)');
      assert.equal(await p.locator('#tabbar .tab').first().getAttribute('href'), '#/oggi');
      await scorri(p, -200); await p.waitForTimeout(700);
      assert.equal((await barra()).mini, false, 'risalendo torna intera');
      await scorri(p, 500); await p.waitForTimeout(150); await scorri(p, 400); await p.waitForTimeout(500);
      await p.locator('#tabbar .tab').nth(1).tap(); await p.waitForTimeout(700);
      assert.equal((await barra()).mini, false, 'cambiando schermata torna intera');
      // i) l'ultimo contenuto non resta sotto la barra: scorrendo fino in fondo finisce sopra la capsula
      await vai(p, 'esercizi'); await p.evaluate(() => { document.getElementById('view').scrollTop = 1e6; }); await p.waitForTimeout(500);
      const ultimo = await p.evaluate(() => { const v = [...document.querySelectorAll('#view .page > *')].pop().getBoundingClientRect(); const t = document.getElementById('tabbar').getBoundingClientRect(); return { u: v.bottom, t: t.top }; });
      assert.ok(ultimo.u <= ultimo.t, `l'ultimo contenuto finisce sopra la barra (${Math.round(ultimo.u)} contro ${Math.round(ultimo.t)})`);
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
    // l) movimento ridotto: la pastiglia non scivola, il trascinamento non la deforma
    const r = await apri(browser, base, PRINCIPALE, { vivo: false, movimentoRidotto: true });
    try {
      const p = r.page;
      const C = await p.evaluate(() => [...document.querySelectorAll('#tabbar .tab')].map((a) => { const q = a.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; }));
      await p.touchscreen.tap(C[2].x, C[2].y); await p.waitForTimeout(40);
      assert.equal(await p.evaluate(() => (document.querySelector('#tabbar .pastiglia')?.getAnimations() || []).length), 0, 'movimento ridotto: la pastiglia non scivola');
    } finally { raccogli({ errori: r.errori }); await r.ctx.close(); }
  });

  await prova('27. Vetro fuori dalla barra: pannelli flottanti, avvisi, controlli segmentati, luce al tocco, contenuti pieni, contrasto alto', async () => {
    const c = await apri(browser, base, PRINCIPALE);
    try {
      const p = c.page; const W = p.viewportSize().width; const H = p.viewportSize().height;
      const stile = (sel, ...prop) => p.evaluate(([sel, prop]) => { const e = document.querySelector(sel); if (!e) return null; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return { r: { l: r.left, rr: r.right, b: r.bottom }, ...Object.fromEntries(prop.map((k) => [k, cs[k]])), filtro: cs.webkitBackdropFilter || cs.backdropFilter || '' }; }, [sel, prop]);
      const alfa = (col) => { const m = /rgba?\(([^)]+)\)/.exec(col || ''); if (!m) return 1; const v = m[1].split(',').map(Number); return v.length > 3 ? v[3] : 1; };
      // a) pannello flottante in vetro: staccato dai bordi e dal fondo, angoli concentrici
      await vai(p, 'oggi'); await p.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap(); await p.waitForSelector('#layer .sheet'); await animazioniFinite(p);
      const sh = await stile('#layer .sheet', 'borderTopLeftRadius', 'borderBottomLeftRadius', 'backgroundColor');
      assert.ok(sh.r.l >= 8 && W - sh.r.rr >= 8, 'pannello staccato dai bordi');
      assert.ok(Math.abs(H - 8 - sh.r.b) <= 1, `pannello staccato dal fondo (${Math.round(H - sh.r.b)} px)`);
      assert.ok(parseFloat(sh.borderTopLeftRadius) >= 30 && parseFloat(sh.borderBottomLeftRadius) >= 30, 'angoli arrotondati anche in basso (concentrici con lo schermo)');
      assert.match(sh.filtro, /blur/, 'il pannello è vetro (sfoca il fondo)');
      assert.ok(alfa(sh.backgroundColor) >= 0.85, `ma resta quasi pieno per leggere bene (opacità ${alfa(sh.backgroundColor)})`);
      await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('#layer .sh'));
      // b) avviso in vetro (0.42.0: dopo «Fatta» «Annulla» sta nel timer; l'avviso si prova con lo stesso componente in seduta)
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel');
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8');
      await p.getByRole('button', { name: 'Fatta', exact: true }).tap(); await p.waitForSelector('.restpill');
      await p.evaluate(async () => { const { toast } = await import('/js/ui/kit.js'); toast('Prova dell\'avviso', { action: { label: 'Annulla', fn: () => {} }, soloQui: true }); });
      await p.waitForSelector('.toast');
      assert.match((await stile('.toast')).filtro, /blur/, 'avviso in vetro');
      assert.match((await stile('.dock-serie')).filtro, /blur/, 'la zona fissa con il timer di recupero è in vetro');
      // c) contenuti pieni: card e pannello della serie restano opachi
      assert.equal(alfa((await stile('#view .card', 'backgroundColor')).backgroundColor), 1, 'le card restano superfici piene');
      // d) luce al punto del tocco su un pulsante
      await p.waitForFunction(() => new Promise((ok) => { const v = document.getElementById('view'); const a = v.scrollTop; setTimeout(() => ok(v.scrollTop === a), 150); })); // la pagina ha finito di portare in vista la serie
      const bt = await p.locator('.panel .fatta').boundingBox(); // un pulsante nel contenuto («Copia» compare solo se cambierebbe i valori)
      await p.evaluate(([x, y]) => { const b = document.elementFromPoint(x, y).closest('.btn'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true })); }, [bt.x + 10, bt.y + 10]);
      const luce = await p.evaluate(() => { const b = document.querySelector('.premuto'); return b ? { px: b.style.getPropertyValue('--px'), op: getComputedStyle(b, '::before').opacity } : null; });
      assert.ok(luce && luce.px === '10.0px', `la luce parte dal punto toccato (${JSON.stringify(luce)})`);
      await p.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));
      assert.equal(await p.locator('.premuto').count(), 0, 'alzando il dito la luce si spegne');
      // e) controllo segmentato: il cursore scivola dalla scelta vecchia alla nuova, poi sparisce
      await vai(p, 'profilo/impostazioni');
      await p.getByRole('button', { name: 'Automatico', exact: true }).tap();
      assert.equal(await p.locator('.segmented .cursore-seg').count(), 1, 'durante il cambio c\'è il cursore che scivola');
      await p.waitForTimeout(900);
      assert.equal(await p.locator('.segmented .cursore-seg').count(), 0, 'finito il movimento il cursore si toglie');
      assert.equal(await p.getByRole('button', { name: 'Automatico', exact: true }).getAttribute('aria-pressed'), 'true');
      await p.getByRole('button', { name: 'Scuro', exact: true }).tap(); await p.waitForTimeout(900);
      // f) pulsante «indietro» in vetro
      await vai(p, 'esercizi/goblet_squat'); await p.waitForSelector('.nav .back');
      const bk = await stile('.nav .back', 'backgroundColor', 'boxShadow', 'borderTopLeftRadius', 'height');
      assert.ok(alfa(bk.backgroundColor) < 1 && /inset/.test(bk.boxShadow), 'il pulsante «indietro» è una capsula di vetro');
      // g) contrasto alto: le superfici in vetro diventano piene
      await p.emulateMedia({ contrast: 'more' }).catch(() => {});
      const pieno = await stile('#tabbar', 'backgroundColor');
      const supportato = await p.evaluate(() => matchMedia('(prefers-contrast: more)').matches);
      if (supportato) {
        assert.equal(alfa(pieno.backgroundColor), 1, 'Aumenta contrasto: barra delle schede piena');
        assert.ok(!/blur/.test(pieno.filtro), 'Aumenta contrasto: nessuna sfocatura');
      } else console.log('   (questo motore non simula «Aumenta contrasto»: controllo saltato)');
      await p.emulateMedia({ contrast: 'no-preference' }).catch(() => {});
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
    // h) movimento ridotto: il cursore dei segmentati non scivola
    const r = await apri(browser, base, PRINCIPALE, { movimentoRidotto: true });
    try {
      const p = r.page;
      await vai(p, 'profilo/impostazioni'); await p.getByRole('button', { name: 'RIR', exact: true }).tap();
      assert.equal(await p.locator('.segmented .cursore-seg').count(), 0, 'movimento ridotto: nessun cursore che scivola');
      assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0, 'movimento ridotto: nessuna animazione');
    } finally { raccogli({ errori: r.errori }); await r.ctx.close(); }
  });

  // ===================================================================================================================
  // 0.13.0: pagina più corta dello schermo su iPhone installato (segnalazione dal telefono: contenuto tagliato in modo squadrato, ~60 px neri in fondo)
  // ===================================================================================================================
  await prova('28. Pagina più corta dello schermo (iPhone installato): l\'app, la barra e i pannelli arrivano al fondo vero', async () => {
    const SCHERMO = { w: 393, h: 852 }; const PAGINA = { width: 393, height: 792 }; // 59 px in meno: l'area sicura in alto di un iPhone con Dynamic Island
    const misure = (p) => p.evaluate(() => {
      const r = (e) => { const b = e?.getBoundingClientRect(); return b ? { top: Math.round(b.top), bottom: Math.round(b.bottom) } : null; };
      const cs = getComputedStyle(document.documentElement);
      return { extra: cs.getPropertyValue('--fondo-extra').trim(), schermoH: cs.getPropertyValue('--schermo-h').trim(), inner: innerHeight, app: r(document.getElementById('app')), layer: r(document.getElementById('layer')), view: r(document.getElementById('view')),
        tab: r(document.getElementById('tabbar')), doc: document.documentElement.scrollHeight };
    });
    // a) condizione del telefono: pagina 792, schermo 852, app installata
    const c = await apri(browser, base, PRINCIPALE, { standalone: true, viewport: PAGINA, schermoFisico: SCHERMO, area: { t: 59, b: 34, l: 0, r: 0 } });
    try {
      const p = c.page;
      await vai(p, 'oggi'); await p.waitForSelector('.largetitle');
      const m = await misure(p);
      assert.equal(m.extra, '60px', `la differenza è misurata (${m.extra})`);
      assert.equal(m.schermoH, '852px');
      assert.ok(m.app.bottom >= 851, `l'app arriva al fondo dello schermo (${m.app.bottom} su 852)`);
      assert.ok(m.layer.bottom >= 851, `i pannelli si appoggiano al fondo dello schermo (${m.layer.bottom})`);
      assert.ok(m.view.bottom >= 851, `la pagina scorrevole arriva al fondo (${m.view.bottom})`);
      assert.ok(m.doc >= 852, `anche il documento arriva al fondo (${m.doc})`);
      // la barra galleggia 8 px sopra la barra Home vera (area sicura 34): il suo bordo basso sta a 852 − 34 − 8
      assert.ok(Math.abs(m.tab.bottom - (852 - 34 - 8)) <= 1, `la barra delle schede è sopra la barra Home vera (${m.tab.bottom}, attesi ${852 - 34 - 8})`);
      // un pannello si appoggia allo stesso fondo
      await p.locator('.nav .navbtn[aria-label^="Aggiungi"]').tap(); await p.waitForSelector('#layer .sheet'); await animazioniFinite(p);
      const sh = await p.locator('#layer .sheet').boundingBox();
      assert.ok(sh.y + sh.height <= 852 - 34 + 1 && sh.y + sh.height >= 852 - 60, `il pannello sta sopra la barra Home vera (fondo a ${Math.round(sh.y + sh.height)})`);
      await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('#layer .sheet') && !document.querySelector('#layer .sh'));
      // anche la zona fissa dei comandi in seduta arriva al fondo vero, con «Fatta» sopra la barra Home
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.dock-serie .fatta'); await animazioniFinite(p);
      const dk = await p.evaluate(() => ({ fondo: document.querySelector('.dock-serie').getBoundingClientRect().bottom, fatta: document.querySelector('.dock-serie .fatta').getBoundingClientRect().bottom }));
      assert.ok(Math.abs(dk.fondo - 852) <= 1, `la zona fissa arriva al fondo dello schermo (${Math.round(dk.fondo)} su 852)`);
      assert.ok(dk.fatta <= 852 - 34 + 1, `«Fatta» sta sopra la barra Home vera (${Math.round(dk.fatta)})`);
      // Informazioni dice come stanno le cose, così da un'immagine si capisce
      await vai(p, 'profilo');
      await p.locator('button.cell', { hasText: 'Dettagli tecnici' }).click();
      const testo = await p.locator('.cell', { hasText: 'Schermo' }).first().textContent();
      assert.match(testo, /393×792/); assert.match(testo, /393×852/); assert.match(testo, /estesa di 60/); assert.match(testo, /installata/);
      await shot('schermo-piu-corto-profilo', p);
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
    // b) normale: schermo e pagina uguali, nessuna estensione
    const n = await apri(browser, base, PRINCIPALE, { standalone: true, viewport: { width: 393, height: 852 }, schermoFisico: SCHERMO, area: { t: 59, b: 34, l: 0, r: 0 } });
    try {
      await vai(n.page, 'oggi'); await n.page.waitForSelector('.largetitle');
      const m = await misure(n.page);
      assert.ok(m.extra === '0px' || m.extra === '', `nessuna estensione quando la pagina è alta quanto lo schermo (${m.extra})`);
      assert.equal(m.app.bottom, 852); assert.equal(m.tab.bottom, 852 - 34 - 8);
    } finally { raccogli({ errori: n.errori }); await n.ctx.close(); }
    // c) non installata (Safari): la pagina è più corta dello schermo per le barre del browser, e così deve restare
    const s = await apri(browser, base, PRINCIPALE, { standalone: false, viewport: PAGINA, schermoFisico: SCHERMO, area: { t: 0, b: 0, l: 0, r: 0 } });
    try {
      await vai(s.page, 'oggi'); await s.page.waitForSelector('.largetitle');
      const m = await misure(s.page);
      assert.ok(m.extra === '0px' || m.extra === '', `in Safari nessuna estensione (${m.extra})`);
      assert.equal(m.app.bottom, 792, 'in Safari l\'app resta nella pagina visibile');
    } finally { raccogli({ errori: s.errori }); await s.ctx.close(); }
    // d) iPad (schermo largo): mai toccato
    const ip = await apri(browser, base, 'iPad Mini', { standalone: true });
    try {
      await vai(ip.page, 'oggi'); await ip.page.waitForSelector('.largetitle');
      const m = await misure(ip.page);
      assert.ok(m.extra === '0px' || m.extra === '', `su iPad nessuna estensione (${m.extra})`);
    } finally { raccogli({ errori: ip.errori }); await ip.ctx.close(); }
  });

  // ===================================================================================================================
  // 0.13.0: serie Dx + Sx con un solo «Fatta», valori diversi per lato, riscaldamento aggiunto senza togliere serie di lavoro
  // ===================================================================================================================
  await prova('29. Seduta: una serie unilaterale è Dx + Sx con un tocco solo; il riscaldamento si aggiunge, non toglie serie', async () => {
    const c = await apri(browser, base, PRINCIPALE, { vivo: false });
    try {
      const p = c.page;
      const id = await p.evaluate(async () => {
        const { openBackend } = await import('/js/data/backends.js');
        const { createRepo } = await import('/js/data/repo.js');
        const { startFromProgram } = await import('/js/data/sessione.js');
        const repo = createRepo(await openBackend());
        const { program, version } = await repo.createProgram({ name: 'Prova lati', sessions: [{ id: 'sl', name: 'Gambe', order: 0, weekdays: [], exercises: [
          { id: 'q1', exerciseId: 'bulgarian_split_squat', sets: 3, repsMin: 8, repsMax: 8, perLato: true }, { id: 'q2', exerciseId: 'back_squat', sets: 3, repsMin: 5, repsMax: 5 }] }] });
        await repo.setCurrentProgram(program.id);
        return (await startFromProgram(repo, program.id, version.id, 'sl')).id;
      });
      const leggi = () => p.evaluate(async (wid) => {
        const { openBackend } = await import('/js/data/backends.js');
        const { createRepo } = await import('/js/data/repo.js');
        const w = await createRepo(await openBackend()).getWorkout(wid);
        const e = w.entries.find((x) => x.exerciseId === 'bulgarian_split_squat'); const q = w.entries.find((x) => x.exerciseId === 'back_squat');
        const rig = (en) => en.sets.filter((x) => !x.deletedAt && !x.warmup).map((x) => ({ side: x.side, done: x.done, reps: x.reps, coppia: x.coppia || null }));
        return { bulgaro: rig(e), squat: rig(q), warm: q.sets.filter((x) => !x.deletedAt && x.warmup).map((x) => ({ load: x.load, reps: x.reps, done: x.done })), rest: !!w.rest };
      }, id);
      const bulg = p.locator('.entry:has-text("Split squat bulgaro")'); const squat = p.locator('.entry:has-text("Back squat")');
      const att = p.locator('.panel'); // c'è un solo pannello alla volta: in basso (zona fissa) oppure nell'elenco, se i due lati sono diversi
      await vai(p, `seduta/${id}`); await p.waitForSelector('.panel'); await animazioniFinite(p);
      let st = await leggi();
      assert.equal(st.bulgaro.length, 6, 'tre serie per lato = sei righe nei dati');
      assert.deepEqual(st.bulgaro.map((r) => r.side), ['dx', 'sx', 'dx', 'sx', 'dx', 'sx']);
      assert.equal(new Set(st.bulgaro.map((r) => r.coppia)).size, 3, 'tre serie, ognuna con i suoi due lati');
      // a) l'esercizio unilaterale mostra TRE serie, non sei, e una è aperta: «Serie 1 di 3 · Dx e Sx», senza scelta del lato
      assert.equal(await bulg.locator('.setrow, .panel').count(), 3);
      assert.match(await att.locator('.head').textContent(), /Split squat bulgaro.*Serie 1 di 3.*Dx e Sx/);
      assert.equal(await att.locator('.head .chip').count(), 0, 'nessuna scelta del lato');
      assert.match(await p.locator('.sessionbar .meta').innerText(), /\b0\/6 serie/, '3 serie unilaterali + 3 bilaterali previste');
      // b) un solo «Fatta» chiude Dx e Sx
      await att.getByLabel('ripetizioni (ripetizioni)').fill('8'); await att.getByLabel('ripetizioni (ripetizioni)').press('Tab');
      await att.getByRole('button', { name: 'Fatta', exact: true }).tap();
      await p.waitForSelector('.restpill'); await animazioniFinite(p);
      st = await leggi();
      assert.deepEqual(st.bulgaro.slice(0, 2).map((r) => r.done), [true, true], 'entrambi i lati chiusi con un tocco');
      assert.deepEqual(st.bulgaro.slice(2).map((r) => r.done), [false, false, false, false]);
      assert.match(await p.locator('.sessionbar .meta').innerText(), /\b1\/6 serie/, 'Dx + Sx contano come UNA serie');
      assert.equal(await bulg.locator('.setrow.done').count(), 1);
      assert.match(await bulg.locator('.setrow.done').textContent(), /Dx e Sx/);
      await shot('serie-dx-sx-fatta', p);
      // c) «Annulla» dopo «Fatta» (nel timer appena partito) riporta da fare entrambi i lati
      await p.locator('.restpill').getByRole('button', { name: 'Annulla' }).tap(); await animazioniFinite(p);
      st = await leggi();
      assert.deepEqual(st.bulgaro.slice(0, 2).map((r) => r.done), [false, false], '«Annulla» riapre tutta la serie');
      // d) valori diversi per Dx e Sx: due campi separati, salvati sulle due righe
      await p.waitForTimeout(450);
      await att.getByRole('button', { name: 'Valori diversi per Dx e Sx' }).tap(); await animazioniFinite(p);
      assert.equal(await bulg.locator('.panel .stepper').count() >= 2, true, 'campi separati per i due lati');
      await bulg.getByLabel('ripetizioni Sx (ripetizioni)').fill('7'); await bulg.getByLabel('ripetizioni Sx (ripetizioni)').press('Tab');
      await p.waitForTimeout(150);
      st = await leggi();
      assert.deepEqual(st.bulgaro.slice(0, 2).map((r) => r.reps), [8, 7], 'Dx 8, Sx 7');
      await bulg.getByRole('button', { name: 'Fatta', exact: true }).tap(); await animazioniFinite(p);
      assert.match(await bulg.locator('.setrow.done').textContent(), /Dx .*8.* · Sx .*7/, 'la riga mostra i due lati quando sono diversi');
      // e) «Aggiungi serie» su un lavoro unilaterale aggiunge Dx e Sx insieme
      await p.waitForTimeout(450);
      await bulg.getByRole('button', { name: 'Aggiungi serie' }).tap(); await animazioniFinite(p);
      st = await leggi();
      assert.equal(st.bulgaro.length, 8);
      assert.deepEqual(st.bulgaro.slice(6).map((r) => r.side), ['dx', 'sx']);
      assert.equal(st.bulgaro[6].coppia, st.bulgaro[7].coppia);
      // f) «Togli questa serie» toglie Dx e Sx, e «Annulla» li rimette
      await att.getByRole('button', { name: 'Altro' }).first().tap();
      await p.getByRole('button', { name: 'Togli questa serie' }).tap(); await animazioniFinite(p);
      st = await leggi();
      assert.equal(st.bulgaro.length, 6, 'tolta la serie intera');
      await p.locator('.toast').getByRole('button', { name: 'Annulla' }).tap(); await animazioniFinite(p);
      st = await leggi();
      assert.equal(st.bulgaro.length, 8, 'Annulla rimette tutte e due le righe');
      // g) riscaldamento: più serie, carichi diversi, le serie di lavoro restano le stesse
      const lavoroPrima = (await leggi()).squat.length;
      if (await p.locator('.entry.compatta:has-text("Back squat")').count()) { await p.getByRole('button', { name: 'Apri Back squat' }).tap(); await animazioniFinite(p); } // da fare: riga compatta, si apre con un tocco
      assert.equal(await p.locator('.panel .chip:has-text("Riscaldamento")').count(), 0);
      const unRiscaldamento = async () => { // se la rampa ha senso si sceglie tra la rampa e una serie sola
        await squat.getByRole('button', { name: 'Aggiungi riscaldamento' }).tap(); await animazioniFinite(p);
        const una = p.locator('.sheet button', { hasText: 'Una serie, scelgo io il carico' });
        if (await una.count()) { await p.waitForTimeout(400); await una.tap(); await animazioniFinite(p); }
      };
      await unRiscaldamento();
      await att.getByLabel('carico (kg)').fill('40'); await att.getByLabel('carico (kg)').press('Tab');
      await att.getByLabel('ripetizioni (ripetizioni)').fill('8'); await att.getByLabel('ripetizioni (ripetizioni)').press('Tab');
      await att.getByRole('button', { name: 'Fatta', exact: true }).tap(); await animazioniFinite(p); await p.waitForTimeout(450);
      await unRiscaldamento();
      assert.match(await att.locator('.head').textContent(), /Riscaldamento 2/);
      await att.getByLabel('carico (kg)').fill('60'); await att.getByLabel('carico (kg)').press('Tab');
      await att.getByRole('button', { name: 'Fatta', exact: true }).tap(); await animazioniFinite(p);
      st = await leggi();
      assert.deepEqual(st.warm.map((x) => x.load), [40, 60], 'due riscaldamenti con carichi diversi, in ordine');
      assert.equal(st.squat.length, lavoroPrima, 'le serie di lavoro sono le stesse: il riscaldamento non ne toglie');
      assert.match(await p.locator('.sessionbar .meta').innerText(), /\b1\/6 serie/, 'il riscaldamento (due serie fatte) non conta: resta 1 serie fatta su 6 previste');
      await shot('riscaldamento-piu-serie', p);
      // h) dopo la ricarica è tutto com'era
      await p.reload(); await p.waitForSelector('.entry'); await animazioniFinite(p);
      assert.deepEqual(await leggi(), st, 'dopo la ricarica i dati sono quelli di prima della ricarica');
      assert.equal(await bulg.locator('.setrow, .panel').count(), 4, 'quattro serie unilaterali dopo la ricarica');
      assert.equal(await squat.locator('.setrow.warm').count(), 2);
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  // ===================================================================================================================
  await prova('29b. Comandi della serie in basso (predefiniti): «Fatta» sempre nello stesso punto, timer nella stessa zona, elenco sopra', async () => {
    const c = await apri(browser, base, PRINCIPALE, { standalone: true, area: { t: 47, b: 34, l: 0, r: 0 } });
    try {
      const p = c.page; const H = p.viewportSize().height;
      const imposta = (v) => p.evaluate(async (valore) => {
        const { openBackend } = await import('/js/data/backends.js');
        const { createRepo } = await import('/js/data/repo.js');
        await createRepo(await openBackend()).saveSettings({ comandiFissi: valore });
      }, v);
      // di default (0.47.0) il pannello sta nella zona fissa e l'elenco resta sopra
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.dock-serie .panel.dock');
      assert.equal(await p.locator('.entry .panel').count(), 0, 'nell\'elenco non resta un secondo pannello');
      assert.ok(await p.locator('.setrow.attiva').count() === 1, 'la serie in corso è una riga evidenziata');
      const zona = () => p.evaluate(() => { const r = document.querySelector('.dock-serie').getBoundingClientRect(); const f = document.querySelector('.dock-serie .fatta').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height, fattaBottom: f.bottom, fattaTop: f.top, pad: parseFloat(getComputedStyle(document.getElementById('view')).paddingBottom) }; });
      const z1 = await zona();
      assert.ok(Math.abs(H - z1.bottom) <= 1, `la zona fissa arriva al fondo dello schermo (${Math.round(H - z1.bottom)} px)`);
      assert.ok(z1.fattaBottom <= H - 34 + 1, `«Fatta» sta sopra la barra Home (area sicura di 34 px): ${Math.round(H - z1.fattaBottom)} px dal fondo`);
      assert.ok(z1.h <= H * 0.4, `la zona fissa non supera il 40% dello schermo (${Math.round(z1.h)} px su ${H})`);
      assert.ok(z1.pad >= z1.h, 'in fondo all\'elenco resta tanto spazio quanto è alta la zona fissa');
      // il primo «Fatta»: «Fatta» non si sposta di un pixel, il timer compare nella stessa zona, sopra i comandi
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8'); await p.getByLabel('ripetizioni (ripetizioni)').blur();
      await p.locator('.dock-serie .fatta').tap();
      await p.waitForSelector('.dock-serie .restpill'); await p.waitForSelector('.dock-serie .restpill .annulla-rec');
      const z2 = await zona();
      assert.ok(Math.abs(z2.fattaBottom - z1.fattaBottom) <= 1, `«Fatta» resta nello stesso punto (${z1.fattaBottom} → ${z2.fattaBottom})`);
      assert.ok(z2.h > z1.h, 'la zona cresce verso l\'alto per far posto al timer');
      assert.equal(await p.getByLabel('ripetizioni (ripetizioni)').inputValue(), '8', 'la serie che viene è già scritta sotto il timer');
      assert.equal(await p.locator('.setrow.done').count(), 1, 'la prima serie risulta fatta');
      assert.match(await p.locator('.dock-serie .dock-titolo').textContent(), /Serie 2 di/, 'il comando passa alla serie dopo');
      // (0.58.0) la barra dice in quale seduta si è; l'esercizio in corso ha il suo nome sulla card e, scorrendo via, nei comandi in basso
      assert.ok((await p.locator('.sessionbar .titolo').textContent()).trim().length > 0, 'la barra ha un titolo');
      // (0.42.0) «Annulla» sta nel timer, dentro la zona fissa: intero, visibile e non coperto da altro
      const av = await p.evaluate(() => { const b = document.querySelector('.dock-serie .restpill .annulla-rec').getBoundingClientRect(); const d = document.querySelector('.dock-serie').getBoundingClientRect(); const sopra = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { dentro: b.top >= d.top - 1 && b.bottom <= d.bottom + 1 && b.left >= d.left - 1 && b.right <= d.right + 1, libero: !!sopra?.closest('.annulla-rec'), h: b.height }; });
      assert.ok(av.dentro && av.libero, `«Annulla» sta nella zona fissa e non è coperto (${JSON.stringify(av)})`);
      assert.ok(av.h >= 44, `«Annulla» alto almeno 44 px (${av.h})`);
      // «Annulla» riporta la serie nella zona fissa
      await p.locator('.dock-serie .restpill .annulla-rec').tap(); await p.waitForFunction(() => document.querySelectorAll('.setrow.done').length === 0);
      assert.match(await p.locator('.dock-serie .dock-titolo').textContent(), /Serie 1 di/, 'dopo «Annulla» il comando è di nuovo sulla prima serie');
      // la fatica sta dietro un tocco
      assert.equal(await p.locator('.dock-serie .rpe:not([hidden])').count(), 0, 'la fatica è chiusa finché non serve');
      await p.locator('.dock-serie .rpe-toggle').tap(); await p.waitForSelector('.dock-serie .rpe:not([hidden])');
      await p.locator('.dock-serie .rpe button').nth(2).tap();
      assert.equal(await p.locator('.dock-serie .rpe button[aria-pressed="true"]').count(), 1, 'la fatica scelta resta evidenziata e aperta');
      await controlloLayout(p, 'seduta-comandi-in-basso'); await controlloFuoriSchermo(p, 'seduta-comandi-in-basso');
      await p.screenshot({ path: path.join(SHOTS, 'seduta-comandi-in-basso.png') });
      // spenta: si torna all'elenco di sempre
      await imposta(false);
      await vai(p, 'oggi'); await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.entry .panel');
      assert.equal(await p.locator('.dock-serie:not([hidden])').count(), 0, 'spenta l\'impostazione la zona fissa non c\'è più');
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('29c. Schermata di blocco (app per iPhone simulata): segue la seduta dall\'inizio alla fine, si spegne nelle Impostazioni', async () => {
    // il ponte di Capacitor è finto: si controlla che cosa la pagina chiede a iOS, non come iOS lo disegna
    const c = await apri(browser, base, PRINCIPALE, { standalone: true, area: { t: 47, b: 34, l: 0, r: 0 } });
    try {
      const p = c.page;
      await p.addInitScript(() => {
        window.__blocco = [];
        window.Capacitor = { isNativePlatform: () => true, nativePromise: (plugin, metodo, dati) => { if (/^(attivitaSeduta|chiudiAttivita)$/.test(metodo)) window.__blocco.push({ metodo, dati }); return Promise.resolve({}); } };
      });
      await p.reload(); await p.waitForSelector('.page');
      const ultimo = async (prova_, msg) => { try { await p.waitForFunction(prova_, null, { timeout: 5000 }); } catch { throw new Error(`${msg}: ${JSON.stringify(await p.evaluate(() => window.__blocco.slice(-3)))}`); } return p.evaluate(() => window.__blocco.at(-1).dati); };
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel');
      const aperta = await ultimo(() => window.__blocco.at(-1)?.metodo === 'attivitaSeduta', 'aprendo la seduta l\'attività parte');
      assert.match(aperta.dettaglio, /^Serie 1 di/); assert.equal(aperta.fatte, 0); assert.equal(aperta.fine, 0, 'nessun recupero in corso'); assert.ok(aperta.previste > 0 && aperta.iniziata > 0);
      await p.getByLabel('carico (kg)').fill('20'); await p.getByLabel('ripetizioni (ripetizioni)').fill('8'); await p.getByLabel('ripetizioni (ripetizioni)').blur();
      await p.getByRole('button', { name: 'Fatta', exact: true }).tap();
      const recupero = await ultimo(() => window.__blocco.at(-1).dati?.fine > Date.now(), 'dopo «Fatta» si vede il recupero');
      assert.equal(recupero.fatte, 1); assert.match(recupero.dettaglio, /^Serie 2 di .*20 kg/, 'e la serie che viene, con i suoi valori'); assert.ok(recupero.inizio < recupero.fine);
      await p.getByRole('button', { name: 'Chiudi il timer' }).tap();
      await ultimo(() => window.__blocco.at(-1).metodo === 'attivitaSeduta' && window.__blocco.at(-1).dati.fine === 0, 'chiuso il timer resta la serie da fare');
      // uscendo dalla seduta resta; spegnendo l'impostazione sparisce, riaccendendola torna
      await vai(p, 'profilo/impostazioni');
      assert.notEqual(await p.evaluate(() => window.__blocco.at(-1).metodo), 'chiudiAttivita', 'in un\'altra schermata resta');
      const interruttore = p.getByRole('switch', { name: 'Seduta nella schermata di blocco' });
      await interruttore.tap(); await ultimo(() => window.__blocco.at(-1).metodo === 'chiudiAttivita', 'spenta l\'impostazione si toglie');
      await interruttore.tap(); await ultimo(() => window.__blocco.at(-1).metodo === 'attivitaSeduta', 'riaccesa torna');
      await controlloLayout(p, 'impostazioni-nativa'); await controlloFuoriSchermo(p, 'impostazioni-nativa');
      await p.screenshot({ path: path.join(SHOTS, 'impostazioni-app-nativa.png'), fullPage: true });
      // chiudendo la seduta non resta niente
      await vai(p, `seduta/${c.dati.vivoId}`); await p.waitForSelector('.panel');
      await p.locator('.sessionbar').getByRole('button', { name: 'Termina' }).tap();
      await p.locator('#layer .sheet').getByRole('button', { name: 'Salva' }).tap();
      await p.waitForSelector('text=Serie svolte');
      await ultimo(() => window.__blocco.at(-1).metodo === 'chiudiAttivita', 'a seduta chiusa si toglie');
      await p.waitForTimeout(300);
      assert.equal(await p.evaluate(() => window.__blocco.at(-1).metodo), 'chiudiAttivita', 'e non torna');
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('29d. Editor della scheda: riordino con la maniglia, gesto interrotto, secondo dito, frecce, salvataggio', async () => {
    const c = await apri(browser, base, PRINCIPALE, { standalone: true });
    try {
      const p = c.page;
      const id = await p.evaluate(async () => {
        const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js');
        const repo = createRepo(await openBackend());
        const pe = (k, exerciseId, x = {}) => ({ id: k, exerciseId, sets: 3, repsMin: 6, repsMax: 8, rpe: 8, restSec: 90, ...x });
        return (await repo.createProgram({ name: 'Riordino', sessions: [{ id: 'R', name: 'Seduta R', order: 0, weekdays: [], exercises: [pe('r1', 'back_squat'), pe('r2', 'rdl'), pe('r3', 'barbell_bench_press'), pe('r4', 'barbell_curl')] }] })).program.id;
      });
      await vai(p, `schede/${id}/modifica`); await p.waitForSelector('.maniglia'); await animazioniFinite(p);
      const ordine = () => p.locator('.maniglia').evaluateAll((els) => els.map((e) => e.dataset.maniglia));
      const partenza = await ordine();
      assert.equal(partenza.length, 4, 'ogni esercizio ha la sua maniglia');
      const area = await p.locator('.maniglia').first().boundingBox();
      assert.ok(area.width >= 40 && area.height >= 44, `maniglia comoda da prendere (${Math.round(area.width)}×${Math.round(area.height)})`);
      // il dito è simulato con gli eventi del puntatore: la cattura vera esiste solo con un puntatore vero
      await p.evaluate(() => { Element.prototype.setPointerCapture = () => {}; });
      const trascina = async (i, righe, fine = 'pointerup') => {
        const m = p.locator('.maniglia').nth(i);
        const r = await m.evaluate((el) => { el.scrollIntoView({ block: 'center' }); const q = el.getBoundingClientRect(); // al centro: lontano dai bordi, dove l'elenco scorre da solo
          return { x: q.x + q.width / 2, y: q.y + q.height / 2, passo: el.closest('.cell').getBoundingClientRect().height }; });
        const ev = (t, y, altro = {}) => m.evaluate((el, a) => el.dispatchEvent(new PointerEvent(a.t, { pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: a.x, clientY: a.y, bubbles: true, cancelable: true, ...a.altro })), { t, x: r.x, y, altro });
        const dy = righe * r.passo;
        await ev('pointerdown', r.y);
        for (let k = 1; k <= 6; k++) { await ev('pointermove', r.y + (dy * k) / 6); await p.waitForTimeout(20); }
        assert.equal(await p.locator('.cell.trascinata').count(), 1, 'la riga segue il dito');
        if (fine === 'secondo') { await ev('pointerdown', r.y, { pointerId: 8, isPrimary: false }); await ev('pointerup', r.y + dy); } else await ev(fine, r.y + dy);
        await p.waitForTimeout(300); await animazioniFinite(p);
        assert.equal(await p.locator('.cell.trascinata').count(), 0, 'a gesto finito nessuna riga resta sollevata');
      };
      const [a, b2, c3, d] = partenza;
      await trascina(0, 2); assert.deepEqual(await ordine(), [b2, c3, a, d], 'giù di due posti');
      await trascina(2, -2); assert.deepEqual(await ordine(), partenza, 'e di nuovo in cima');
      await trascina(1, 2, 'pointercancel'); assert.deepEqual(await ordine(), partenza, 'gesto interrotto: tutto com\'era');
      await trascina(1, 2, 'secondo'); assert.deepEqual(await ordine(), partenza, 'secondo dito: tutto com\'era');
      // vicino al fondo: prendere la riga non fa scorrere l'elenco, trascinarla verso il bordo sì
      const bordo = await p.evaluate(async () => {
        const v = document.getElementById('view'); const m = [...document.querySelectorAll('.maniglia')].at(-1);
        v.scrollTop += m.getBoundingClientRect().top - (v.getBoundingClientRect().bottom - 70);
        const q = m.getBoundingClientRect(); const x = q.x + q.width / 2; const y = q.y + q.height / 2;
        const ev = (t, yy) => m.dispatchEvent(new PointerEvent(t, { pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: x, clientY: yy, bubbles: true, cancelable: true }));
        const attesa = () => new Promise((ok) => setTimeout(ok, 250));
        const s0 = v.scrollTop; ev('pointerdown', y); await attesa(); const fermo = v.scrollTop - s0;
        ev('pointermove', y + 30); await attesa(); const mosso = v.scrollTop - s0; ev('pointercancel', y + 30);
        return { fermo, mosso };
      });
      assert.equal(bordo.fermo, 0, 'dito fermo vicino al fondo: l\'elenco non scorre');
      assert.ok(bordo.mosso > 5, `dito verso il fondo: l'elenco scorre (${Math.round(bordo.mosso)} px)`);
      assert.deepEqual(await ordine(), partenza);
      await p.locator('.maniglia').nth(1).focus(); await p.keyboard.press('ArrowUp'); await animazioniFinite(p);
      assert.deepEqual(await ordine(), [b2, a, c3, d], 'freccia su');
      assert.equal(await p.evaluate(() => document.activeElement.dataset.maniglia), b2, 'il fuoco resta sull\'esercizio spostato');
      await shot('riordino-editor', p);
      await p.getByRole('button', { name: 'Salva', exact: true }).tap(); await p.waitForSelector('h1:text("Riordino")');
      const salvato = await p.evaluate(async (k) => { const { openBackend } = await import('/js/data/backends.js'); const { createRepo } = await import('/js/data/repo.js'); return (await createRepo(await openBackend()).getProgram(k)).active.sessions[0].exercises.map((x) => x.exerciseId); }, id);
      assert.deepEqual(salvato, ['rdl', 'back_squat', 'barbell_bench_press', 'barbell_curl'], 'l\'ordine nuovo è salvato');
    } finally { raccogli({ errori: c.errori }); await c.ctx.close(); }
  });

  await prova('30. Nessun errore nella console né eccezioni durante la prova', async () => {
    const unici = [...new Set(tuttiErrori)];
    unici.forEach((e) => console.log(' - ' + e));
    assert.deepEqual(unici, [], 'errori nel browser');
  });

  await browser.close(); server.close();

  // ---- riepilogo (per motore)
  const ko = esiti.filter((e) => !e.ok);
  console.log(`\n=== Riepilogo ${ETICHETTA} (${MOTORE}) — profilo ${PRINCIPALE} ===`);
  for (const e of esiti) console.log(`${e.ok ? '✓' : '✗'} ${e.nome}${e.motivo ? ' — ' + e.motivo : ''}`);
  if (problemi.length) { console.log(`\nSegnalazioni di impaginazione (${problemi.length}):`); problemi.forEach((p) => console.log(' - ' + p)); }
  console.log(`\n${ETICHETTA}: ${ko.length ? `NON SUPERATO (${ko.length} sezioni su ${esiti.length})` : `SUPERATO (${esiti.length} sezioni)`}`);
  console.log(MOTORE === 'webkit' ? 'Verifica del motore WebKit: non equivale a Safari su un iPhone fisico.' : 'Chromium con profilo iPhone: verifica del motore Chromium, non di Safari.');
  process.exit(ko.length ? 1 : 0);
})().catch((e) => { console.error('\nPROVA FALLITA:', e.message); process.exit(1); });
