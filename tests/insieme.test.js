// «Tutto insieme»: carico e dati dell'orologio allineati per giorno, senza interpolare né calcolare correlazioni.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { serieInsieme, caricoPerGiorno, giorniTra } from '../public/js/core/insieme.js';

const w = (date, extra = {}) => ({ id: `w${date}`, date, status: 'completata', sessionRpe: 7, durationMin: 60, entries: [], ...extra });
const g = (date, extra = {}) => ({ id: `garmin-${date}`, tipo: 'garmin-giorno', date, restingHr: 50, hrvNotte: 60, ...extra });

test('insieme: un valore per ogni giorno del periodo, null dove manca (mai interpolato)', () => {
  const r = serieInsieme({ workouts: [w('2026-05-02')], events: [], garmin: [g('2026-05-01'), g('2026-05-03', { hrvNotte: 70 })], from: '2026-05-01', to: '2026-05-04' });
  assert.deepEqual(r.giorni, giorniTra('2026-05-01', '2026-05-04'));
  const hrv = r.righe.find((x) => x.id === 'hrv');
  assert.deepEqual(hrv.valori, [60, null, 70, null]);
  const carico = r.righe.find((x) => x.id === 'carico');
  assert.equal(carico.valori[1].gym, 420);
  assert.equal(carico.valori[0], null);
  assert.ok(!r.righe.some((x) => x.id === 'sonno'), 'le righe senza dati nel periodo non si mostrano');
});

test('insieme: il carico ripartito di un torneo resta stimato; senza RPE o durata non c\'è carico (si conta a parte)', () => {
  const torneo = { id: 't', type: 'torneo', date: '2026-05-02', endDate: '2026-05-03', status: 'svolto', actual: { durationMin: 200, rpe: 8 } };
  const c = caricoPerGiorno([w('2026-05-02', { sessionRpe: null })], [torneo], '2026-05-01', '2026-05-04');
  assert.equal(c['2026-05-02'].sport, 800);
  assert.equal(c['2026-05-02'].stimato, 800);
  assert.equal(c['2026-05-02'].gym, 0);
  assert.equal(c['2026-05-02'].mancanti, 1);
  // saltate e annullate non contano
  const nulla = caricoPerGiorno([w('2026-05-01', { status: 'saltata' }), w('2026-05-01', { id: 'x', status: 'annullata' })], [], '2026-05-01', '2026-05-01');
  assert.deepEqual(nulla, {});
});

test('insieme: nessun coefficiente di correlazione nel codice (si mostra, non si conclude)', () => {
  for (const f of ['public/js/core/insieme.js', 'public/js/ui/chart.js', 'public/js/ui/recupero.js']) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(!/pearson|spearman|coefficiente/i.test(s.replace(/\/\/.*$/gm, '')), f);
  }
});
