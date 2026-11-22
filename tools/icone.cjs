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
  await browser.close();
})();
