// Progressione 0.54: taratura del carico nei due versi, rientro dopo una pausa, giornata storta, diagnosi dello stallo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { simula, inZona } from './aiuti/atleta.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { valutaEsercizio, revisioneScheda, applicaVariazioni } from '../public/js/core/progressione.js';
import { newPrescription } from '../public/js/core/programs.js';
import { addDays } from '../public/js/core/dates.js';
import { p } from '../public/js/core/parametri.js';

const ex = CATALOGO_MAP.get('back_squat');
const piano = { sets: 3, repsMin: 6, repsMax: 10, rpe: 8, restSec: 180 };
const pe = (extra = {}) => ({ ...newPrescription(ex), id: 'pe1', ...piano, ...extra });
const sed = (date, load, reps, rpe, extra = {}) => ({
  id: `w-${date}`, date, startedAt: `${date}T10:00:00Z`, status: 'completata',
  entries: [{ exerciseId: 'back_squat', laterality: 'bilaterale', measure: 'kg_reps', plan: pe(), sets: (Array.isArray(reps) ? reps : [reps, reps, reps]).map((r, i) => ({ id: `${date}-${i}`, done: true, deletedAt: null, warmup: false, load, reps: r, rpe, ...extra })) }],
});
const ogni = (n, giorni, f, da = '2026-03-02') => Array.from({ length: n }, (_, i) => f(addDays(da, i * giorni), i));
const valuta = (workouts, extra = {}) => valutaEsercizio({ pe: pe(), ex, workouts, oggi: addDays(workouts.at(-1).date, 7), ...extra });

test('partenza troppo leggera o troppo pesante: nella zona giusta entro 8 sedute', async () => {
  for (const [nome, c] of Object.entries({ leggera: { S0: 140, L0: 60 }, 'molto leggera': { S0: 150, L0: 60 }, pesante: { S0: 120, L0: 105 }, 'molto pesante': { S0: 110, L0: 105 } })) {
    const { out } = await simula({ ...c, settimane: 12 });
    const k = out.findIndex((o) => inZona(o));
    assert.ok(k >= 0 && k < 8, `${nome}: seduta ${k + 1} (${out.map((o) => o.L).join(' ')})`);
    for (let i = 1; i < out.length; i++) {
      assert.ok(out[i].L <= out[i - 1].L * 1.1 + 1.25, `${nome}: mai oltre il 10% in più (${out[i - 1].L} → ${out[i].L})`);
      assert.ok(out[i].L >= out[i - 1].L * 0.85 - 1.25, `${nome}: mai oltre il 15% in meno`);
    }
  }
});

test('una sola seduta molto facile basta per salire, ma solo se tutto è fatto e lo sforzo è ben sotto l’obiettivo', () => {
  const facile = valuta([sed('2026-03-02', 60, 10, 6)]);
  assert.equal(facile.azione, 'aumenta'); assert.ok(facile.carico.a > 60 && facile.carico.a <= 66, String(facile.carico.a));
  assert.match(facile.motivo, /facile/i);
  assert.equal(valuta([sed('2026-03-02', 60, 10, 7.5)]).azione, 'dati', 'sforzo vicino all’obiettivo: servono due sedute');
  assert.equal(valuta([sed('2026-03-02', 60, 10, null)]).azione, 'dati', 'senza sforzo registrato non si sa');
  assert.equal(valuta([sed('2026-03-02', 60, [10, 10, 8], 6)]).azione, 'dati', 'non tutte le serie in cima');
  assert.equal(valuta([sed('2026-03-02', 60, 10, 6)], { fase: { consentiAumenti: false, motivi: ['Gara vicina.'], indicazione: '' } }).azione, 'mantieni', 'vicino a una gara non si sale');
  assert.notEqual(valuta([sed('2026-03-02', 60, 10, 8), sed('2026-03-09', 60, 10, 6)]).motivo.includes('molto facile'), true, 'se la volta prima lo stesso carico era giusto vale la regola delle due sedute');
});

test('giornata storta: una seduta molto sotto la fascia dopo sedute buone non cambia il carico; due di fila sì', () => {
  const buone = [sed('2026-03-02', 100, 8, 8), sed('2026-03-09', 100, 8, 8)];
  const una = valuta([...buone, sed('2026-03-16', 100, 3, 10)]);
  assert.equal(una.azione, 'mantieni'); assert.match(una.motivo, /una seduta sola|giornata/i);
  const due = valuta([...buone, sed('2026-03-16', 100, 3, 10), sed('2026-03-23', 100, 3, 10)]);
  assert.equal(due.azione, 'riduci'); assert.ok(due.carico.a >= 85 && due.carico.a < 100);
  const prima = valuta([sed('2026-03-02', 100, 3, 10)]);
  assert.equal(prima.azione, 'riduci', 'alla prima seduta con quel carico si corregge subito');
});

test('rientro: dopo 3–12 settimane si riparte più leggeri, si risale verso il carico di prima, nessuno stallo nelle prime 4 sedute', async () => {
  for (const pausa of [3, 4, 8, 12]) {
    const { out } = await simula({ settimane: 20 + pausa, salta: (i) => i >= 6 && i < 6 + pausa, fatica: (i) => (i === 6 + pausa ? 0.08 : i === 7 + pausa ? 0.05 : 0) });
    const prima = out.filter((o) => o.i < 6).at(-1); const dopo = out.filter((o) => o.i >= 6 + pausa);
    assert.equal(dopo[0].azione, 'rientro', `${pausa} settimane: ${dopo[0].azione}`);
    assert.ok(dopo[0].L < prima.L && dopo[0].L >= prima.L * 0.85 - 1.25, `${prima.L} → ${dopo[0].L}`);
    for (const o of dopo.slice(0, 5)) assert.ok(!o.stallo, `${pausa}: stallo alla seduta ${o.d}`);
    assert.ok(dopo.slice(0, 8).some((o) => o.L >= prima.L), `${pausa}: torna al carico di prima (${dopo.map((o) => o.L).join(' ')})`);
  }
});

test('pausa breve (fino a 2 settimane): si riprende da dove si era', () => {
  const w = ogni(3, 7, (d) => sed(d, 100, 8, 8));
  assert.notEqual(valuta(w, { oggi: addDays(w.at(-1).date, 14) }).azione, 'rientro');
  assert.equal(valuta(w, { oggi: addDays(w.at(-1).date, 28) }).azione, 'rientro');
  assert.equal(valutaEsercizio({ pe: pe(), ex, workouts: w }).azione !== 'rientro', true, 'senza la data di oggi non si può dire');
});

test('se lo stesso esercizio è stato fatto in un’altra seduta non è una pausa', () => {
  const w = ogni(3, 7, (d) => sed(d, 100, 8, 8));
  const altrove = [sed('2026-03-30', 80, 8, 7)];
  assert.notEqual(valutaEsercizio({ pe: pe(), ex, workouts: w, tutti: [...w, ...altrove], oggi: '2026-04-06' }).azione, 'rientro');
});

test('stallo: quattro cause, ognuna con la sua proposta e quanto è sicura', () => {
  const casi = {
    'poca-continuita': ogni(9, 14, (d) => sed(d, 100, 7, 8)),
    'sforzo-basso': ogni(13, 7, (d) => sed(d, 100, 7, 7)),
    'troppa-fatica': ogni(13, 7, (d) => sed(d, 100, 7, 8.5)),
    'stimolo-esaurito': ogni(13, 7, (d) => sed(d, 100, 7, 8)),
  };
  for (const [causa, w] of Object.entries(casi)) {
    const d = valuta(w);
    assert.equal(d.stallo, true, causa); assert.equal(d.causa, causa, `${causa}: ${d.causa}`);
    assert.ok(d.proposta && d.proposta.testo.length > 10, `${causa}: una proposta`);
    assert.ok(['bassa', 'media', 'alta'].includes(d.sicurezza), causa);
    assert.match(d.motivo, /ferm|progressi/i);
  }
  assert.equal(valuta(ogni(13, 7, (d) => sed(d, 100, 7, null))).causa, 'sforzo-ignoto', 'senza sforzo registrato si chiede di registrarlo, non si indovina');
});

test('stimolo esaurito: prima una serie, poi la fascia, la variante solo dopo altri interventi', () => {
  const w = ogni(13, 7, (d) => sed(d, 100, 7, 8));
  assert.equal(valuta(w).proposta.tipo, 'serie');
  // un cambio di dose fa ripartire il conto: prima si guarda se ha funzionato
  assert.notEqual(valuta(w, { interventi: [{ at: '2026-05-01T10:00:00Z', tipo: 'serie', peId: 'pe1', aId: 'back_squat', motivoId: 'stallo' }] }).azione, 'varia');
  const dopoSerie = [{ at: '2026-03-09T10:00:00Z', tipo: 'serie', peId: 'pe1', aId: 'back_squat', motivoId: 'stallo' }];
  assert.equal(valuta(w, { interventi: dopoSerie }).proposta.tipo, 'ripetizioni');
  const dopoFascia = [...dopoSerie, { at: '2026-03-09T11:00:00Z', tipo: 'ripetizioni', peId: 'pe1', aId: 'back_squat', motivoId: 'stallo' }];
  assert.equal(valuta(w, { interventi: dopoFascia }).proposta.tipo, 'sostituisci');
});

test('fatica diffusa: molti esercizi fermi e faticosi insieme sono trattati come fatica, non come esercizi da cambiare', () => {
  const ids = ['back_squat', 'barbell_bench_press', 'barbell_row', 'overhead_press'];
  const version = { id: 'v1', programId: 'p1', sessions: [{ id: 's1', name: 'A', exercises: ids.map((id, i) => ({ ...pe(), id: `pe${i}`, exerciseId: id })) }] };
  const w = ogni(13, 7, (d) => ({ id: `w-${d}`, date: d, startedAt: `${d}T10:00:00Z`, status: 'completata', source: { programId: 'p1', sessionId: 's1' }, entries: ids.map((id) => ({ ...sed(d, 60, 7, 8).entries[0], exerciseId: id })) }));
  const r = revisioneScheda({ version, exMap: CATALOGO_MAP, workouts: w, oggi: '2026-06-01' });
  assert.equal(r.filter((x) => x.causa === 'troppa-fatica').length, 4, r.map((x) => x.causa).join());
});

test('passo grande rispetto al carico: prima qualche ripetizione in più, poi il peso', () => {
  const curl = CATALOGO_MAP.get('barbell_curl');
  const w = ['2026-03-02', '2026-03-09'].map((d) => { const x = sed(d, 15, 10, 8); x.entries[0].exerciseId = 'barbell_curl'; return x; });
  const d = valutaEsercizio({ pe: { ...pe(), exerciseId: 'barbell_curl' }, ex: curl, workouts: w, oggi: '2026-03-16' });
  assert.equal(d.azione, 'mantieni'); assert.match(d.motivo, /ripetizion/i); assert.equal(d.ripetizioniExtra, 10 + p('progressione.repsExtraPassoGrande'));
  const w2 = ['2026-03-02', '2026-03-09'].map((dd) => { const x = sed(dd, 15, 12, 8); x.entries[0].exerciseId = 'barbell_curl'; return x; });
  assert.equal(valutaEsercizio({ pe: { ...pe(), exerciseId: 'barbell_curl' }, ex: curl, workouts: w2, oggi: '2026-03-16' }).azione, 'aumenta');
});

test('variazione delle ripetizioni: nuova fascia nella versione nuova, con il motivo, senza toccare la vecchia', () => {
  const version = { sessions: [{ id: 's1', name: 'A', exercises: [pe()] }] };
  const r = applicaVariazioni(version, [{ tipo: 'ripetizioni', peId: 'pe1', repsMin: 4, repsMax: 6, motivoId: 'stallo', motivo: 'Fermo da un mese' }], CATALOGO_MAP, '2026-03-30T10:00:00Z');
  assert.ok(r.ok, r.errors.join()); assert.deepEqual([r.sessions[0].exercises[0].repsMin, r.sessions[0].exercises[0].repsMax], [4, 6]);
  assert.equal(version.sessions[0].exercises[0].repsMin, 6); assert.equal(r.changeLog[0].da, '6–10'); assert.equal(r.changeLog[0].a, '4–6');
  assert.equal(applicaVariazioni(version, [{ tipo: 'ripetizioni', peId: 'pe1', repsMin: 8, repsMax: 5, motivoId: 'stallo', motivo: 'Fermo da un mese' }], CATALOGO_MAP, 'x').ok, false);
});

test('stabilità: con una seduta anomala su venti le proposte non oscillano', async () => {
  for (const seme of [3, 11, 29, 47]) {
    const { out } = await simula({ settimane: 30, seme, anomalia: (i, rnd) => { const x = rnd(); return i > 3 && x < 0.05 ? (x < 0.025 ? { reps: 3, rpe: 10 } : { rpe: 5 }) : null; } });
    let inversioni = 0; let ultimo = 0;
    for (let i = 1; i < out.length; i++) { const s = Math.sign(out[i].L - out[i - 1].L); if (s && ultimo && s !== ultimo) inversioni += 1; if (s) ultimo = s; }
    assert.ok(inversioni <= 2, `seme ${seme}: ${inversioni} inversioni (${out.map((o) => o.L).join(' ')})`);
  }
});

test('un anno: chi migliora continua a salire, nessuna diagnosi di stallo a chi progredisce', async () => {
  const { out } = await simula({ settimane: 52, crescita: () => 0.004, salta: (i) => i === 24 || i === 25 });
  assert.ok(out.at(-1).L > out[0].L * 1.12, out.map((o) => o.L).join(' '));
  assert.ok(out.filter((o) => o.stallo).length <= out.length * 0.1, `${out.filter((o) => o.stallo).length} segnalazioni di stallo su ${out.length}: ${out.filter((o) => o.stallo).map((o) => `${o.d} ${o.causa}`).join(', ')}`);
});
