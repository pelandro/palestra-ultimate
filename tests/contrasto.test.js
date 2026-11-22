// Contrasto dei colori del sistema grafico (WCAG): testi ≥ 4,5:1 sugli sfondi in cui compaiono,
// nei due temi. I valori si leggono direttamente da app.css.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const css = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'css', 'app.css'), 'utf8');
function tokens(selector) {
  const start = css.indexOf(selector);
  const block = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}
const scuro = tokens(':root {');
const chiaro = { ...scuro, ...tokens(":root[data-theme='chiaro'] {") };

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const TESTI = ['label', 'label-2', 'accent-text', 'c-gym', 'c-ultimate', 'c-torneo', 'c-riposo', 'c-test', 'ok', 'partial', 'skip', 'danger', 'info'];
const SFONDI = ['bg', 'surface', 'surface-2'];

for (const [nome, t] of [['scuro', scuro], ['chiaro', chiaro]]) {
  test(`contrasto dei testi nel tema ${nome}`, () => {
    const bassi = [];
    for (const fg of TESTI) for (const bg of SFONDI) {
      assert.ok(t[fg] && t[bg], `token mancante: ${fg} o ${bg}`);
      const r = ratio(t[fg], t[bg]);
      if (r < 4.5) bassi.push(`${fg} su ${bg}: ${r.toFixed(2)}`);
    }
    assert.deepEqual(bassi, []);
  });
  test(`testo sui pulsanti principali nel tema ${nome}`, () => {
    assert.ok(ratio(t['on-accent'], t.accent) >= 4.5, `on-accent su accent: ${ratio(t['on-accent'], t.accent).toFixed(2)}`);
  });
}
