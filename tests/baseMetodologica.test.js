// Base metodologica: ogni punto deve corrispondere al documento di partenza, con provenienza ed evidenza dichiarate.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, BASE_IDS, EVIDENZE, testoBase, baseById } from '../public/js/core/baseMetodologica.js';
import { buildSummary, buildRequestText, riassuntoContenuto, validaRisposta } from '../public/js/core/proposteAI.js';
import { CATALOGO, mergeExercises } from '../public/js/core/catalog.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const leggi = (f) => fs.readFileSync(path.join(here, '..', 'docs', 'kit', f), 'utf8').replace(/\s+/g, ' ').toLowerCase();
const docs = { 1: leggi('01_base_scientifica_metodologica.md'), 4: leggi('04_ricerche_integrative.md'), 5: leggi('05_verifica_fonti.md'), 6: leggi('06_motore_schede_fonti.md'), 7: leggi('07_isometrie_sprint_caviglia.md'), 8: leggi('08_pliometria_isometrie.md'), 9: leggi('09_revisione_motore_fonti.md') };
const esercizi = mergeExercises(CATALOGO, []);
const known = new Set(esercizi.map((e) => e.id));

test('base: ID in sequenza e unici, evidenza e fonte sempre dichiarate', () => {
  assert.deepEqual(BASE.map((b) => b.id), BASE.map((_, i) => `MB${i + 1}`));
  assert.equal(BASE_IDS.size, BASE.length);
  for (const b of BASE) {
    assert.ok(EVIDENZE[b.ev], `${b.id}: livello di evidenza`);
    assert.ok(b.fonte && b.tema && b.testo.length > 40, b.id);
    assert.ok(b.riscontri.length >= 1, `${b.id}: serve almeno un frammento verificabile`);
  }
  assert.equal(baseById('MB6').ev, 'coach');
});

test('base: ogni punto ha frammenti presenti nel documento di partenza (nessuna deriva)', () => {
  for (const b of BASE) for (const r of b.riscontri) {
    assert.ok(docs[Number(b.doc || 1)].includes(r.replace(/\s+/g, ' ').toLowerCase()), `${b.id}: «${r}» non compare in docs/kit/0${Number(b.doc || 1)}`);
  }
});

test('base: i dosaggi riportati coincidono con quelli del documento e restano «orientativi»', () => {
  const t = testoBase();
  for (const x of ['3–5 serie × 3–6', '75–88% 1RM', '70–85% 1RM', '3–4 × 5–8 per gamba', '10–20%', '90 secondi–3 minuti', '8–12 minuti', '3 × 4–8', '3/10']) assert.ok(t.includes(x), x);
  assert.match(BASE.find((b) => b.id === 'MB6').testo, /orientativi e non prescrizioni universali/);
  assert.match(t, /Non è una verifica indipendente degli studi/);
  assert.match(BASE.find((b) => b.id === 'MB12').testo, /NON promettere/);
  assert.match(BASE.find((b) => b.id === 'MB18').testo, /non definiscono/);
});

test('richiesta: base inclusa di default (prima dei dati), escludibile, JSON sempre integro in fondo', () => {
  const s = buildSummary({ today: '2026-10-12', profile: {}, programs: [], workouts: [], events: [], tests: [], testTypes: [], exercises: esercizi, versioneApp: '0.3.1' });
  const con = buildRequestText(s);
  const senza = buildRequestText(s, { base: false });
  assert.ok(con.includes('BASE METODOLOGICA') && BASE.every((b) => con.includes(`${b.id} [${b.ev}]`)));
  assert.ok(con.indexOf('BASE METODOLOGICA') < con.indexOf('DATI (JSON)'));
  assert.ok(!senza.includes('BASE METODOLOGICA') && !senza.includes('"basis"') && !senza.includes('MB6'));
  assert.match(con, /citalo in "basis"/);
  assert.match(con, /elenco di al massimo 4 ID/);
  assert.match(con, /al massimo 300 caratteri/);
  for (const t of [con, senza]) assert.deepEqual(JSON.parse(t.slice(t.lastIndexOf('DATI (JSON)') + 'DATI (JSON)'.length).trim()), s);
  assert.ok(!/api[_-]?key|sk-ant/i.test(con));
  assert.ok(riassuntoContenuto(s, con, { base: true }).righe.some((r) => r.includes(`${BASE.length} punti`)));
  assert.ok(riassuntoContenuto(s, senza, { base: false }).righe.some((r) => r.includes('non inclusa')));
  assert.ok(con.length > senza.length);
});

const piano = (basis) => JSON.stringify({ type: 'plan', schemaVersion: 1, name: 'Blocco', rationale: 'Motivazione sufficientemente lunga per superare il minimo richiesto.',
  sessions: [{ name: 'A', exercises: [{ exerciseId: 'goblet_squat', sets: 3, repsMin: 5, repsMax: 6, rationale: 'Forza di base', ...(basis === undefined ? {} : { basis }) }] }],
  assumptions: [], uncertainties: [{ topic: 'x', level: 'media' }], missingData: [], warnings: [] });

test('validazione: «basis» facoltativo, con ID noti, senza doppioni, massimo 4', () => {
  const ctx = { knownIds: known };
  const ok = validaRisposta(piano(['MB6', 'MB7', 'MB6']), ctx);
  assert.equal(ok.ok, true, (ok.errors || []).join(' '));
  assert.deepEqual(ok.proposta.sessions[0].exercises[0].basis, ['MB6', 'MB7']);
  assert.deepEqual(validaRisposta(piano(), ctx).proposta.sessions[0].exercises[0].basis, []);
  for (const [b, parola] of [[['MB99'], 'sconosciuto'], [['xx'], 'sconosciuto'], ['MB6', 'basis'], [['MB1', 'MB2', 'MB3', 'MB4', 'MB5'], 'basis']]) {
    const r = validaRisposta(piano(b), ctx);
    assert.equal(r.ok, false);
    assert.ok(r.errors.join(' ').includes(parola), r.errors.join(' | '));
  }
});
