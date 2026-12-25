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

const TESTI = ['label', 'label-2', 'accent-text', 'c-gym', 'c-ultimate', 'c-corsa', 'c-torneo', 'c-riposo', 'c-test', 'ok', 'partial', 'skip', 'danger', 'info', 'c-tempo', 'c-sforzo', 'c-volume', 'c-cuore']; // gli ultimi quattro: numeri colorati e icone (0.60.0)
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

// La selezione di chip, periodi e giorni è una tinta d'accento (--accent-soft, semitrasparente) con il testo --accent-text:
// si controlla il contrasto sul fondo finale, cioè la tinta sopra le superfici in cui compare.
function sopra(rgba, base) {
  const m = rgba.match(/rgba\(([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)\)/);
  const [r, g, b, a] = [1, 2, 3, 4].map((i) => Number(m[i]));
  const bs = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16));
  return `#${[r, g, b].map((v, i) => Math.round(a * v + (1 - a) * bs[i]).toString(16).padStart(2, '0')).join('')}`;
}
function tinta(selector) {
  const start = css.indexOf(selector);
  return css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start)).match(/--accent-soft:\s*(rgba\([^)]*\))/)[1];
}
for (const [nome, t, sel] of [['scuro', scuro, ':root {'], ['chiaro', chiaro, ":root[data-theme='chiaro'] {"]]) {
  test(`testo d'accento sulla tinta di selezione nel tema ${nome}`, () => {
    const soft = tinta(sel);
    for (const bg of SFONDI) {
      const r = ratio(t['accent-text'], sopra(soft, t[bg]));
      assert.ok(r >= 4.5, `accent-text sulla tinta su ${bg}: ${r.toFixed(2)}`);
    }
  });
}

// Mappa dei muscoli (0.41.0): il colore dei muscoli allenati si distingue dalla sagoma (elementi grafici: almeno 3:1, WCAG 1.4.11).
for (const [nome, t] of [['scuro', scuro], ['chiaro', chiaro]]) {
  test(`mappa dei muscoli leggibile nel tema ${nome}`, () => {
    assert.ok(t['c-muscolo'] && t['mm-corpo'] && t['mm-riposo'], 'token della mappa mancanti');
    for (const fondo of ['mm-corpo', 'mm-riposo']) {
      const r = ratio(t['c-muscolo'], t[fondo]);
      assert.ok(r >= 3, `c-muscolo su ${fondo}: ${r.toFixed(2)}`);
    }
  });
}

// Barre dei grafici (0.42.0): palestra e fuori palestra si leggono sul fondo della card (elementi grafici: almeno 3:1). Nel tema
// scuro sono gli stessi colori dei testi (var(--c-gym), var(--c-torneo)); nel chiaro hanno valori propri, più vivi.
for (const [nome, t] of [['scuro', scuro], ['chiaro', chiaro]]) {
  test(`barre dei grafici leggibili nel tema ${nome}`, () => {
    const palestra = t['g-palestra'] || t['c-gym'];
    const fuori = t['g-fuori'] || t['c-torneo'];
    for (const [n, c] of [['palestra', palestra], ['fuori palestra', fuori]]) {
      const r = ratio(c, t.surface);
      assert.ok(r >= 3, `${n} su surface: ${r.toFixed(2)}`);
    }
  });
}
