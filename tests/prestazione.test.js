// Prestazione atletica: confronto tra periodi dello stesso test, forza relativa, lati, forza stimata, lettura prudente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { confrontoTest, differenzaLati, forzaStimata, lettura, pesiDaStorico, pesoAl, capacitaDi, sogliaCambio } from '../public/js/core/prestazione.js';
import { allTestTypes } from '../public/js/core/testAtletici.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';

const types = allTestTypes();
let n = 0;
const t = (typeId, date, value, extra = {}) => ({ id: `t${++n}`, typeId, date, value, side: null, exerciseId: null, reps: null, protocol: 'Protocollo standard', createdAt: `${date}T09:00:00Z`, deletedAt: null, ...extra });
const confronto = (tests, extra = {}) => confrontoTest({ tests, types, from: '2026-10-01', to: '2026-11-30', ...extra });

test('CMJ migliorato: ultimo del periodo contro l\'ultimo prima del periodo', () => {
  const c = confronto([t('cmj', '2026-09-10', 40), t('cmj', '2026-11-10', 44)]);
  assert.equal(c.length, 1);
  assert.equal(c[0].stato, 'migliorato');
  assert.equal(c[0].delta, 4);
  assert.equal(c[0].pct, 10);
  assert.equal(c[0].capacita, 'salto');
});

test('negli sprint il tempo più basso è meglio: un tempo più alto è un peggioramento', () => {
  const c = confronto([t('sprint_20', '2026-09-10', 3.4), t('sprint_20', '2026-11-10', 3.55)]);
  assert.equal(c[0].stato, 'peggiorato');
  const m = confronto([t('sprint_20', '2026-09-10', 3.4), t('sprint_20', '2026-11-10', 3.3)]);
  assert.equal(m[0].stato, 'migliorato');
});

test('variazioni piccole sono «stabile»: potrebbe essere errore di misura', () => {
  const c = confronto([t('cmj', '2026-09-10', 40), t('cmj', '2026-11-10', 40.5)]);
  assert.equal(c[0].stato, 'stabile');
});

test('con un solo risultato non si dice nulla; senza risultati nel periodo lo si dichiara', () => {
  assert.equal(confronto([t('cmj', '2026-11-10', 40)])[0].stato, 'dati-insufficienti');
  assert.equal(confronto([t('cmj', '2026-08-10', 40), t('cmj', '2026-09-10', 41)])[0].stato, 'nessun-dato-nel-periodo');
});

test('protocolli diversi non si confrontano', () => {
  const c = confronto([t('sprint_10', '2026-09-10', 1.9, { protocol: 'fotocellule' }), t('sprint_10', '2026-11-10', 1.7, { protocol: 'cronometro a mano' })]);
  assert.equal(c[0].stato, 'protocollo-diverso');
  assert.ok(c[0].note.some((x) => /protocolli diversi/.test(x)));
});

test('lato ed esercizio separano le serie: Dx e Sx non si mescolano', () => {
  const c = confronto([t('cod_505', '2026-09-10', 2.5, { side: 'dx' }), t('cod_505', '2026-11-10', 2.4, { side: 'dx' }), t('cod_505', '2026-09-10', 2.7, { side: 'sx' }), t('cod_505', '2026-11-10', 2.7, { side: 'sx' })]);
  assert.equal(c.length, 2);
  assert.deepEqual(c.map((x) => [x.side, x.stato]).sort(), [['dx', 'migliorato'], ['sx', 'stabile']]);
});

test('un test vicino a una gara si segnala', () => {
  const ev = [{ id: 'e', type: 'torneo', date: '2026-11-11', status: 'programmato', deletedAt: null }];
  const c = confronto([t('cmj', '2026-09-10', 40), t('cmj', '2026-11-10', 44)], { events: ev });
  assert.ok(c[0].note.some((x) => /vicino a una gara/.test(x)));
});

test('forza relativa (carico ÷ peso corporeo) solo se si conosce il peso, senza inventare il passato', () => {
  const tests = [t('forza', '2026-09-10', 120, { exerciseId: 'back_squat', reps: 5 }), t('forza', '2026-11-10', 130, { exerciseId: 'back_squat', reps: 5 })];
  const hist = [{ at: '2026-08-01T10:00:00Z', changes: [{ field: 'pesoKg', from: '', to: '80' }] }, { at: '2026-10-20T10:00:00Z', changes: [{ field: 'pesoKg', from: '80', to: '78' }] }];
  const pesi = pesiDaStorico(hist, 78);
  const c = confronto(tests, { pesi });
  assert.equal(c[0].relativa.da, 1.5);
  assert.equal(c[0].relativa.a, 1.67);
  assert.ok(c[0].relativa.pct > c[0].pct, 'il peso sceso rende il miglioramento relativo più grande');
  assert.equal(pesoAl(pesi, '2026-07-01'), null, 'prima della prima registrazione il peso non si conosce');
  assert.equal(pesoAl(pesiDaStorico([], 80), '2026-07-01'), 80, 'senza cronologia vale il peso attuale');
  const senza = confronto(tests, { pesi: null });
  assert.equal(senza[0].relativa, undefined);
});

test('differenza tra i lati: descrittiva', () => {
  const d = differenzaLati([t('sl_broad_jump', '2026-11-10', 200, { side: 'dx' }), t('sl_broad_jump', '2026-11-10', 180, { side: 'sx' })], types);
  assert.equal(d.length, 1);
  assert.equal(d[0].diffPct, 10);
  assert.deepEqual(differenzaLati([t('sl_broad_jump', '2026-11-10', 200, { side: 'dx' })], types), []);
});

test('forza stimata dalle sedute: da inizio a fine periodo, con affidabilità', () => {
  const riga = (load) => ({ id: `s${Math.random()}`, load, reps: 5, rpe: 8, done: true, deletedAt: null });
  const w = (date, load) => ({ id: date, date, startedAt: `${date}T10:00:00Z`, status: 'completata', entries: [{ exerciseId: 'back_squat', skipped: false, sets: [riga(load), riga(load)] }] });
  const ws = [w('2026-09-14', 100), w('2026-09-21', 100), w('2026-10-12', 105), w('2026-10-26', 110), w('2026-11-09', 115)];
  const f = forzaStimata({ workouts: ws, exMap: CATALOGO_MAP, from: '2026-10-01', to: '2026-11-30', today: '2026-11-30' });
  assert.equal(f.length, 1);
  assert.equal(f[0].stato, 'migliorato');
  assert.ok(f[0].a > f[0].da);
  assert.ok(['bassa', 'media', 'alta'].includes(f[0].affidabilita));
});

test('lettura: prudente, senza cause, e dice cosa non si misura', () => {
  const l = lettura(confronto([t('cmj', '2026-09-10', 40), t('cmj', '2026-11-10', 44), t('sprint_20', '2026-09-10', 3.4), t('sprint_20', '2026-11-10', 3.3)]), { costanza: { previste: 24, svolte: 20 }, periodoGiorni: 60 });
  assert.equal(l.confrontabili, 2);
  assert.equal(l.n.migliorato, 2);
  assert.match(l.testo, /20 sedute su 24/);
  assert.match(l.testo, /non dimostrano che una abbia causato l'altra/);
  assert.ok(l.limiti.some((x) => /non il gioco/.test(x)));
  const vuota = lettura([]);
  assert.equal(vuota.titolo, 'Dati ancora insufficienti');
});

test('una lettura con un periodo breve lo segnala', () => {
  const l = lettura(confronto([t('cmj', '2026-10-05', 40), t('cmj', '2026-10-15', 44)]), { periodoGiorni: 10 });
  assert.ok(l.limiti.some((x) => /periodo è breve/.test(x)));
});

test('le capacità: salto, accelerazione, direzione, forza', () => {
  assert.deepEqual(['cmj', 'sprint_10', 'cod_505', 'forza', 'x'].map(capacitaDi), ['salto', 'velocita', 'direzione', 'forza', 'altro']);
});

test('i confronti non modificano i risultati dei test', () => {
  const tests = [t('cmj', '2026-09-10', 40), t('cmj', '2026-11-10', 44)];
  const copia = JSON.stringify(tests);
  confronto(tests); lettura(confronto(tests));
  assert.equal(JSON.stringify(tests), copia);
});

test('soglie dalle ricerche: CMJ sotto il coefficiente di variazione, sprint sotto la variazione minima con fotocellule', () => {
  // CMJ: +3,75% è dentro la variabilità (3,8–5,8%): stabile; +10% no
  assert.equal(confronto([t('cmj', '2026-09-10', 40), t('cmj', '2026-11-10', 41.5)])[0].stato, 'stabile');
  assert.equal(confronto([t('cmj', '2026-09-10', 40), t('cmj', '2026-11-10', 44)])[0].stato, 'migliorato');
  assert.match(confronto([t('cmj', '2026-09-10', 40), t('cmj', '2026-11-10', 44)])[0].soglia.fonte, /MB26/);
  // sprint 20 m con fotocellule: 0,05 s è sotto la variazione minima (0,057 s), 0,07 s no
  const foto = (v) => t('sprint_20', v[0], v[1], { protocol: 'Fotocellule, 3 risultati, migliore' });
  assert.equal(confronto([foto(['2026-09-10', 2.71]), foto(['2026-11-10', 2.66])])[0].stato, 'stabile');
  assert.equal(confronto([foto(['2026-09-10', 2.71]), foto(['2026-11-10', 2.64])])[0].stato, 'migliorato');
  // senza fotocellule resta la soglia di partenza, dichiarata non validata
  const senza = confronto([t('sprint_20', '2026-09-10', 2.71), t('sprint_20', '2026-11-10', 2.64)])[0];
  assert.match(senza.soglia.fonte, /non validata/);
});

test('due test a meno di 7 giorni si segnalano (la finestra più usata negli studi)', () => {
  const c = confronto([t('cmj', '2026-11-01', 40), t('cmj', '2026-11-04', 46)]);
  assert.ok(c[0].note.some((x) => /3 giorni di distanza/.test(x)));
  const ok = confronto([t('cmj', '2026-10-01', 40), t('cmj', '2026-11-04', 46)]);
  assert.ok(!ok[0].note.some((x) => /giorni di distanza/.test(x)));
});

test('l\'RSI da drop jump è un test di salto, con protocollo da indicare', () => {
  const c = confronto([t('rsi_dj', '2026-09-10', 1.8, { protocol: 'box 30 cm' }), t('rsi_dj', '2026-11-10', 2.1, { protocol: 'box 30 cm' })]);
  assert.equal(c[0].capacita, 'salto');
  assert.equal(c[0].stato, 'migliorato');
  assert.equal(capacitaDi('rsi_dj'), 'salto');
});

test('Yo-Yo IR1 e sprint lanciato: capacità e soglia dal loro errore di misura', () => {
  assert.equal(capacitaDi('yoyo_ir1'), 'resistenza');
  assert.equal(capacitaDi('sprint_lanciato'), 'velocita');
  assert.equal(sogliaCambio('yoyo_ir1').pct, 4.9);
  assert.match(sogliaCambio('sprint_lanciato', 'fotocellule').fonte, /non validata/);
  assert.match(sogliaCambio('sprint_lanciato', 'cronometro').fonte, /fotocellule, radar o video/);
  // +4% nello Yo-Yo resta sotto il coefficiente di variazione (4,9%): stabile; +10% è un miglioramento
  const stabile = confronto([t('yoyo_ir1', '2026-09-10', 1000), t('yoyo_ir1', '2026-11-10', 1040)]);
  assert.equal(stabile[0].stato, 'stabile');
  const meglio = confronto([t('yoyo_ir1', '2026-09-10', 1000), t('yoyo_ir1', '2026-11-10', 1100)]);
  assert.equal(meglio[0].stato, 'migliorato');
});
