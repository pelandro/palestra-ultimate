// Banca dati della ricerca: riferimenti esistenti, esempi coerenti con le dosi dichiarate, documenti aggiornati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { volumeFrazionario } from '../public/js/core/muscoli.js';
import { contattiSettimana } from '../public/js/core/volume.js';
import { validateProgramDraft } from '../public/js/core/programs.js';
import { studi, principi, profili, guida, elencoStudi } from '../tools/ricerca.js';

const unici = (voci) => assert.equal(new Set(voci).size, voci.length);
const idStudi = new Set(studi.map((s) => s.id));
const scheda = (p) => ({
  name: p.nome,
  sessions: p.esempio.map((s) => ({
    name: s.nome,
    weekdays: [],
    exercises: s.esercizi.map((e) => ({
      exerciseId: e.esercizio, sets: e.serie, perLato: !!e.perLato,
      ...(e.secondi ? { durationMin: e.secondi[0], durationMax: e.secondi[1] } : { repsMin: e.ripetizioni[0], repsMax: e.ripetizioni[1] }),
    })),
  })),
});

test('studi: ID e DOI unici, campi completi, link sicuri', () => {
  unici(studi.map((s) => s.id));
  unici(studi.filter((s) => s.doi).map((s) => s.doi));
  for (const s of studi) {
    for (const k of ['titolo', 'autori', 'anno', 'rivista', 'tipo', 'campione', 'risultato', 'limiti']) assert.ok(s[k], `${s.id}: manca ${k}`);
    assert.match(s.link, /^https?:\/\//, s.id);
    if (s.doi) assert.match(s.doi, /^10\.\d{4,}\/\S+$/, s.id);
    assert.ok([0, 1, 2, 3].includes(s.solidita), s.id);
    assert.ok(['riassunto', 'in parte', 'testo completo'].includes(s.letto), s.id);
  }
});

test('principi e profili citano solo voci esistenti e ogni studio serve a qualcosa', () => {
  unici(principi.map((x) => x.id));
  unici(profili.map((x) => x.id));
  const idPrincipi = new Set(principi.map((x) => x.id));
  const citati = new Set();
  for (const x of principi) {
    assert.ok(x.fonti.length && x.cautela && x.dose, x.id);
    assert.ok(['regola', 'contesto'].includes(x.tipo), x.id);
    [...x.fonti, ...(x.contrarie || [])].forEach((f) => { assert.ok(idStudi.has(f), `${x.id}: ${f}`); citati.add(f); });
  }
  for (const x of profili) {
    x.principi.forEach((id) => assert.ok(idPrincipi.has(id), `${x.id}: ${id}`));
    x.fonti.forEach((f) => { assert.ok(idStudi.has(f), `${x.id}: ${f}`); citati.add(f); });
    assert.ok(x.lacune.length && x.attenzioni.length, x.id);
  }
  assert.deepEqual([...idStudi].filter((id) => !citati.has(id)), []);
});

test('gli esempi sono schede valide e rispettano le dosi dichiarate', () => {
  for (const p of profili) {
    const s = scheda(p);
    const r = validateProgramDraft(s, new Set(CATALOGO_MAP.keys()), CATALOGO_MAP);
    assert.ok(r.ok, `${p.id}: ${r.errors?.join()}`);
    const entro = (v, [min, max], cosa) => assert.ok(v >= min && v <= max, `${p.id}: ${cosa} ${v}, dichiarato ${min}-${max}`);
    assert.ok(p.esempio.length <= p.numeri.sedute[1], p.id);
    const { muscoli } = volumeFrazionario(s, CATALOGO_MAP);
    for (const m of ['quadricipiti', 'ischiocrurali', 'dorsali', 'petto']) entro(muscoli[m] || 0, p.numeri.serieGruppiGrandi, m);
    if (p.numeri.contatti) entro(contattiSettimana(s, CATALOGO_MAP), p.numeri.contatti, 'contatti');
  }
});

test('i documenti leggibili sono aggiornati', () => {
  const leggi = (f) => readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8');
  assert.equal(leggi('RICERCA_SCHEDE.md'), guida(), 'lanciare node tools/ricerca.js --documenti');
  assert.equal(leggi('ricerca/STUDI.md'), elencoStudi(), 'lanciare node tools/ricerca.js --documenti');
});
