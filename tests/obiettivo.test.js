import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obiettivoSerie, obiettivoAttuale, applicaObiettivo } from '../public/js/core/obiettivoSerie.js';

const plan = { repsMin: 3, repsMax: 6, rpe: 8 };
const seduta = (patch = {}) => ({ saltato: false, righe: 3, minimo: 4, caricoTop: 100, caricoMisto: false, disagio: false, tutteFatte: true, sforzoNoto: true, sforzoMedio: 7, ...patch });

test('senza storico: stima dal massimale o «prima volta», mai un numero inventato', () => {
  assert.equal(obiettivoSerie({ plan }).tipo, 'prima');
  assert.equal(obiettivoSerie({ plan }).kg, null);
  const s = obiettivoSerie({ plan, formula: { kg: 80, motivo: 'dal massimale' } });
  assert.deepEqual([s.tipo, s.kg, s.reps], ['stima', 80, 3]);
  assert.equal(obiettivoSerie({ plan: { sets: 3 } }), null, 'senza ripetizioni previste non si propone nulla');
});

test('doppia progressione: una ripetizione in più, poi conferma in cima alla fascia', () => {
  assert.deepEqual(['tipo', 'kg', 'reps'].map((k) => obiettivoSerie({ plan, sedute: [seduta()] })[k]), ['una-in-piu', 100, 5]);
  assert.equal(obiettivoSerie({ plan, sedute: [seduta({ minimo: 6 })] }).tipo, 'conferma');
});

test('disagio, serie mancanti, sforzo alto, gara vicina: si ripete, non si aggiunge', () => {
  for (const p of [{ disagio: true }, { tutteFatte: false }, { sforzoMedio: 9 }]) {
    const o = obiettivoSerie({ plan, sedute: [seduta(p)] });
    assert.deepEqual([o.tipo, o.kg, o.reps], ['ripeti', 100, 4], JSON.stringify(p));
  }
  assert.equal(obiettivoSerie({ plan, sedute: [seduta()], consentiAumenti: false }).tipo, 'ripeti');
});

test('carichi diversi tra le serie, o esercizio da cambiare: nessun obiettivo', () => {
  assert.equal(obiettivoSerie({ plan, sedute: [seduta({ caricoMisto: true })] }), null);
  assert.equal(obiettivoSerie({ plan, sedute: [seduta()], decisione: { azione: 'chiedi' } }), null);
});

test('la risposta sul margine trasforma la domanda in un aumento solo se avanzavano abbastanza ripetizioni', () => {
  const base = { decisione: { azione: 'resta', margine: { da: 100, a: 102.5, ripetizioni: 3, rpe: 8 } }, obiettivo: { tipo: 'conferma', kg: 100, reps: 6 } };
  assert.equal(obiettivoAttuale(base).tipo, 'conferma');
  assert.equal(obiettivoAttuale({ ...base, margineRisposta: { v: 0 } }).tipo, 'conferma');
  assert.deepEqual(['tipo', 'kg', 'reps', 'da'].map((k) => obiettivoAttuale({ ...base, margineRisposta: { v: 3 } })[k]), ['aumenta', 102.5, 3, 100]);
});

test('applicare non sovrascrive ciò che l\'utente ha scritto', () => {
  const o = { tipo: 'aumenta', kg: 102.5, reps: 3, da: 100 };
  const serie = (patch) => ({ id: patch.id, load: 100, reps: 6, ...patch });
  assert.deepEqual(applicaObiettivo(o, [serie({ id: 'a', autoLoad: true }), serie({ id: 'b', autoLoad: true })]).modificabili, ['a', 'b']);
  assert.deepEqual(applicaObiettivo(o, [serie({ id: 'a', caricoManuale: true })]).modificabili, [], 'il carico scritto resta');
  assert.deepEqual(applicaObiettivo(o, [serie({ id: 'a', load: 90, autoLoad: true })]).modificabili, [], 'carico diverso: l\'utente ha già scelto');
  assert.equal(applicaObiettivo(o, [serie({ id: 'a', load: 102.5, reps: 3 })]).gia, true);
});
