// Genera le icone PNG dall'illustrazione SVG (richiede Playwright, già presente in questo ambiente).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'public', 'icons');
const ART = `<circle cx="256" cy="256" r="168" fill="#C6F135"/><g fill="#0E1116"><rect x="176" y="246" width="160" height="20"/><rect x="140" y="206" width="30" height="100" rx="12"/><rect x="170" y="222" width="22" height="68" rx="8"/><rect x="342" y="206" width="30" height="100" rx="12"/><rect x="320" y="222" width="22" height="68" rx="8"/></g>`;
const quadrato = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0E1116"/>${ART}</svg>`;
const mappa = { 'icon-192.png': 192, 'icon-512.png': 512, 'icon-maskable-512.png': 512, 'apple-touch-icon.png': 180 };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [nome, dim] of Object.entries(mappa)) {
    await page.setViewportSize({ width: dim, height: dim });
    await page.setContent(`<body style="margin:0;background:#0E1116">${quadrato.replace('<svg ', `<svg width="${dim}" height="${dim}" `)}</body>`);
    await page.screenshot({ path: path.join(out, nome) });
    console.log('creata', nome);
  }
  // App iOS (TestFlight, cartella ios-app): icona 1024 (senza trasparenza, come chiede l'App Store) e schermata iniziale scura con il disco
  const xc = path.join(__dirname, '..', 'ios-app', 'ios', 'App', 'App', 'Assets.xcassets');
  if (fs.existsSync(xc)) {
    await page.setViewportSize({ width: 1024, height: 1024 });
    await page.setContent(`<body style="margin:0;background:#0E1116">${quadrato.replace('<svg ', '<svg width="1024" height="1024" ')}</body>`);
    await page.screenshot({ path: path.join(xc, 'AppIcon.appiconset', 'AppIcon-512@2x.png') });
    console.log('creata icona iOS 1024');
    await page.setViewportSize({ width: 2732, height: 2732 });
    // il disco occupa circa un quinto: con «riempi lo schermo» sui lati lunghi resta sempre al centro e intero
    await page.setContent(`<body style="margin:0;background:#0E1116;display:grid;place-items:center;height:100vh"><svg width="640" height="640" viewBox="0 0 512 512">${ART}</svg></body>`);
    for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await page.screenshot({ path: path.join(xc, 'Splash.imageset', f) });
    console.log('creata schermata iniziale iOS');
  }
  await browser.close();
})();
