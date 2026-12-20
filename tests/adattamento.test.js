// Progressione di salti e mobilità (dalla qualità, non dalle ripetizioni) e adattamento della scheda intera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { valutaEsercizio } from '../public/js/core/progressione.js';
import { adattamentoScheda } from '../public/js/core/adattamento.js';
import { newPrescription } from '../public/js/core/programs.js';
import { addDays } from '../public/js/core/dates.js';

const exMap = CATALOGO_MAP;
const ex = (id) => exMap.get(id);
const riga = (x) => ({ id: `s${Math.random()}`, done: true, deletedAt: null, warmup: false, ...x });
const seduta = (date, exerciseId, sets, plan, extra = {}) => ({ id: `w-${date}-${exerciseId}`, date, startedAt: `${date}T10:00:00Z`, status: 'completata', entries: [{ exerciseId, laterality: ex(exerciseId).laterality, measure: ex(exerciseId).measure, plan, sets }], ...extra });
const date5 = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02'];

test('salti a ripetizioni fisse: mai «aumenta» né richiesta di RPE; dopo diverse sedute complete si propone la variante', () => {
  for (const rpe of [null, 8]) {
    const pe = { ...newPrescription(ex('cmj')), id: 'p' };
    const w = date5.map((d) => seduta(d, 'cmj', [riga({ load: 0, reps: 3, quality: 'mantenuta', rpe }), riga({ load: 0, reps: 3, quality: 'mantenuta', rpe }), riga({ load: 0, reps: 3, quality: 'mantenuta', rpe })], pe));
    const d = valutaEsercizio({ pe, ex: ex('cmj'), workouts: w });
    assert.equal(d.azione, 'mantieni');
    assert.doesNotMatch(d.motivo, /RPE o RIR|aggiungere ripetizioni/);
    assert.match(d.motivo, /qualità/);
    assert.ok(d.alternative.includes('box_jump'), 'propone la progressione');
    // con due sedute soltanto non si propone ancora la variante
    const due = valutaEsercizio({ pe, ex: ex('cmj'), workouts: w.slice(0, 2) });
    assert.equal(due.azione, 'mantieni');
    assert.deepEqual(due.alternative, []);
  }
});

test('mobilità: si mantiene, senza chiedere sforzo né stalli', () => {
  const pe = { ...newPrescription(ex('hip_9090')), id: 'p' };
  const w = date5.map((d) => seduta(d, 'hip_9090', [riga({ reps: 8 }), riga({ reps: 8 })], pe));
  const d = valutaEsercizio({ pe, ex: ex('hip_9090'), workouts: w });
  assert.equal(d.azione, 'mantieni');
  assert.match(d.motivo, /mobilità/);
  assert.equal(d.stallo, false);
});

// ---- adattamento della scheda intera
const oggi = '2026-11-30'; // lunedì
const scheda = (sessions) => ({ id: 'prog1', name: 'Blocco', activeVersionId: 'v1', planPeriods: [{ start: '2026-09-01', end: null }], versions: [{ id: 'v1', number: 1, sessions }] });
const sForza = { id: 'sA', name: 'Forza', weekdays: [1, 4], exercises: [{ ...newPrescription(ex('back_squat')), id: 'pA' }] };
const svolta = (date, extra = {}) => ({ ...seduta(date, 'back_squat', [riga({ load: 100, reps: 5, rpe: 8 }), riga({ load: 100, reps: 5, rpe: 8 }), riga({ load: 100, reps: 5, rpe: 8 }), riga({ load: 100, reps: 5, rpe: 8 })], sForza.exercises[0]), source: { programId: 'prog1', sessionId: 'sA' }, durationMin: 60, ...extra });

test('adattamento: con pochi dati nessuna conclusione e nessuna proposta', () => {
  // scheda attuale da una settimana: 3 sedute previste, troppo poche per parlare di aderenza
  const r = adattamentoScheda({ program: { ...scheda([sForza]), planPeriods: [{ start: '2026-11-23', end: null }] }, workouts: [svolta('2026-11-26')], exMap, profile: {}, today: oggi });
  assert.equal(r.datiInsufficienti, true);
  assert.equal(r.proposte.length, 0);
  assert.equal(r.segnali.length, 0);
});

test('adattamento: aderenza bassa → scheda più sostenibile (mai recuperare)', () => {
  // previste lunedì e giovedì per 4 settimane (8), svolte 2
  const w = [svolta('2026-11-05'), svolta('2026-11-19')];
  const r = adattamentoScheda({ program: scheda([sForza, { ...sForza, id: 'sB', name: 'B', weekdays: [3] }]), workouts: w, exMap, profile: {}, today: oggi });
  assert.ok(r.segnali.some((x) => x.id === 'aderenza'));
  const pr = r.proposte.find((x) => x.id === 'sostenibile');
  assert.ok(pr && /non si recuperano/.test(pr.perche));
  assert.ok(!r.proposte.some((x) => /recupera le sedute/i.test(x.testo)));
});

test('adattamento: durata reale oltre il tempo disponibile', () => {
  const giorni = ['2026-11-05', '2026-11-09', '2026-11-12', '2026-11-16', '2026-11-19', '2026-11-23', '2026-11-26'];
  const w = giorni.map((d) => svolta(d, { durationMin: 80 }));
  const r = adattamentoScheda({ program: scheda([sForza]), workouts: w, exMap, profile: { minutiSeduta: 60 }, today: oggi });
  assert.ok(r.segnali.some((x) => x.id === 'durata'));
  assert.ok(r.proposte.some((x) => x.id === 'accorcia'));
  assert.ok(!adattamentoScheda({ program: scheda([sForza]), workouts: w, exMap, profile: { minutiSeduta: 75 }, today: oggi }).segnali.some((x) => x.id === 'durata'), 'entro il margine');
});

test('adattamento: una settimana più leggera solo con almeno due segnali concordi', () => {
  const giorni = ['2026-11-05', '2026-11-09', '2026-11-12', '2026-11-16', '2026-11-19', '2026-11-23', '2026-11-26'];
  const dure = giorni.map((d) => svolta(d, { entries: [{ exerciseId: 'back_squat', laterality: 'bilaterale', measure: 'kg_reps', plan: sForza.exercises[0], sets: [1, 2, 3, 4].map(() => riga({ load: 100, reps: 5, rpe: 9.5 })) }] }));
  const soloSforzo = adattamentoScheda({ program: scheda([sForza]), workouts: dure, exMap, profile: {}, today: oggi });
  assert.ok(soloSforzo.segnali.some((x) => x.id === 'sforzo'));
  assert.ok(!soloSforzo.proposte.some((x) => x.id === 'leggera'), 'un segnale solo non basta');
  const fase = { fase: 'lontano', carico: { sportUltimaSettimana: 2000, sportMediaPrecedenti: 1000 } };
  const due = adattamentoScheda({ program: scheda([sForza]), workouts: dure, exMap, profile: {}, today: oggi, fase });
  const leggera = due.proposte.find((x) => x.id === 'leggera');
  assert.ok(leggera && /MB37/.test(leggera.affidabilita));
});

test('adattamento: gara vicina → ridurre le serie mantenendo i carichi', () => {
  const fase = { fase: 'settimana-gara', etichetta: 'Settimana di gara', evento: { titolo: 'Campionato' }, carico: null };
  const r = adattamentoScheda({ program: scheda([sForza]), workouts: [], exMap, profile: {}, today: oggi, fase });
  const t = r.proposte.find((x) => x.id === 'taper');
  assert.ok(t && /mantenendo carichi/.test(t.testo) && /MB36/.test(t.affidabilita));
  assert.equal(addDays(oggi, 0), oggi);
});
