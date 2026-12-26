// Muscoli da far crescere o da mantenere (0.64): la scheda sposta le serie nello stesso tempo, lo dice, e senza una scelta non cambia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generaBozza } from '../public/js/core/generatore.js';
import { contesto, volumeRiferimento } from '../public/js/core/obiettivi.js';
import { validaProfilo, MUSCOLI_CRESCITA, MUSCOLI_MAX } from '../public/js/core/profile.js';
import { volumeFrazionario } from '../public/js/core/muscoli.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { p } from '../public/js/core/parametri.js';

const esercizi = [...CATALOGO_MAP.values()];
const oggi = '2026-06-29';
const BASE = { sport: 'Ultimate', obiettivoPrimario: 'Prestazione nello sport', giorniSettimana: 2, minutiSeduta: 60, esperienzaPalestra: '1–3 anni', giorniDisponibili: [1, 5], giorniCampo: [2, 4] };
const bozza = (altro = {}) => generaBozza({ profilo: { ...BASE, ...altro }, esercizi, misure: { oggi } });
const serie = (b) => volumeFrazionario({ sessions: b.draft.sessions.map((s) => ({ ...s, weekdays: [] })) }, CATALOGO_MAP).muscoli;
const forma = (b) => b.draft.sessions.map((s) => s.exercises.map((e) => [e.exerciseId, e.sets, e.repsMin, e.repsMax].join()).join(';')).join('|');

test('far crescere i quadricipiti: più serie lì, stesso tempo, e la bozza dice che cosa cede', () => {
  const prima = serie(bozza()); const b = bozza({ muscoliCrescere: ['quadricipiti'] }); const dopo = serie(b);
  assert.ok(dopo.quadricipiti >= prima.quadricipiti + 2, `${prima.quadricipiti} → ${dopo.quadricipiti}`);
  for (const s of b.draft.sessions) assert.ok(durataSeduta(s, CATALOGO_MAP).secondi <= 60 * 60, s.name);
  assert.match(b.scambio.testo, /^Quadricipiti da 9 a \d+ serie a settimana\. In cambio /);
  assert.ok(b.sintesi.includes(b.scambio.testo));
  assert.deepEqual(b.scambio.piu.map((x) => x.muscolo), ['quadricipiti']);
  for (const x of b.scambio.meno) assert.equal(x.a, dopo[x.muscolo] || 0);
  // i muscoli grandi che non hai scelto restano almeno al loro riferimento
  const rif = volumeRiferimento(contesto(BASE, {}, { oggi }));
  assert.ok(dopo.ischiocrurali >= rif.ischiocrurali.min);
});

test('gli obiettivi che si toccano si spiegano: campo, tempo, velocità, stagione e pausa', () => {
  const ids = (altro) => bozza({ muscoliCrescere: ['quadricipiti'], ...altro }).contrasti.map((c) => c.id);
  assert.ok(ids().includes('gambe-campo'));
  assert.ok(ids().includes('tempo'));
  assert.ok(ids({ priorita: ['velocita'] }).includes('gambe-veloci'));
  assert.ok(ids({ faseStagione: 'In stagione' }).includes('stagione'));
  assert.deepEqual(ids({ faseStagione: 'Pausa o recupero' }), ['pausa']);
  assert.deepEqual(bozza().contrasti, []);
  assert.ok(!ids({ muscoliCrescere: ['petto'], giorniCampo: [] }).includes('gambe-campo'));
});

test('in stagione un muscolo scelto può crescere, gli altri restano al mantenimento; in pausa niente crescita', () => {
  const rif = (altro) => volumeRiferimento(contesto({ ...BASE, muscoliCrescere: ['petto'], ...altro }, {}, { oggi }));
  const inSt = rif({ faseStagione: 'In stagione' });
  assert.equal(inSt.petto.min, p('dose.ipertrofiaMin')); assert.equal(inSt.petto.crescere, true);
  for (const [m, r] of Object.entries(inSt)) if (m !== 'petto') assert.ok(r.min <= p('dose.mantenimentoSerie'), m);
  const pausa = rif({ faseStagione: 'Pausa o recupero' });
  assert.ok(!pausa.petto?.crescere && (pausa.petto?.min || 0) <= p('dose.mantenimentoSerie'));
  assert.ok(volumeRiferimento(contesto({ ...BASE, muscoliMantenere: ['glutei'] }, {}, { oggi })).glutei.min <= p('dose.mantenimentoSerie'));
});

test('con pochi dati o ripartendo si sale per gradi: il riferimento non salta oltre il volume abituale', () => {
  const sostenuto = { settimane: 4, sedute: 2, serie: 20, muscoli: { quadricipiti: 6 } };
  const r = volumeRiferimento(contesto({ ...BASE, muscoliCrescere: ['quadricipiti'] }, {}, { oggi, sostenuto })).quadricipiti;
  assert.ok(r.min <= Math.round(6 * p('volume.saltoSettimana')) && r.pieno > r.min);
});

test('il profilo accetta al massimo tre muscoli e un muscolo sta in un solo elenco', () => {
  const ok = validaProfilo({ muscoliCrescere: ['petto', 'glutei'], muscoliMantenere: ['petto', 'spalle'] });
  assert.ok(ok.ok); assert.deepEqual(ok.fields.muscoliMantenere, ['spalle']);
  assert.equal(MUSCOLI_MAX, 3);
  assert.equal(contesto({ muscoliCrescere: Object.keys(MUSCOLI_CRESCITA) }).crescere.length, MUSCOLI_MAX);
});

// 120 profili inventati: con una scelta il muscolo non perde serie rispetto a prima (salvo mezza serie indiretta o un muscolo già sopra
// il riferimento), le sedute non si allungano oltre il tempo più di quanto facesse la scheda senza la scelta
test('profili inventati: la scelta non toglie mai al muscolo scelto e non allunga le sedute', () => {
  let seme = 11; const rnd = () => (seme = (seme * 1103515245 + 12345) % 2147483648) / 2147483648; const un = (a) => a[Math.floor(rnd() * a.length)];
  const mus = Object.keys(MUSCOLI_CRESCITA); let guadagni = 0; const N = 120;
  for (let i = 0; i < N; i++) {
    const profilo = { sport: un(['Ultimate', 'Nessuno sport']), obiettivoPrimario: un(['Forza', 'Massa muscolare', 'Prestazione nello sport', 'Forma fisica generale']), giorniSettimana: un([1, 2, 3, 4]), minutiSeduta: un([45, 60, 75]), esperienzaPalestra: un(['Nessuna o quasi', '1–3 anni', 'Più di 3 anni']), faseStagione: un(['', 'In stagione']), giorniCampo: un([[], [2, 4]]) };
    const m = un(mus);
    const base = bozza({ ...profilo, giorniDisponibili: [], giorniCampo: profilo.giorniCampo }); const con = generaBozza({ profilo: { ...BASE, ...profilo, giorniDisponibili: [], muscoliCrescere: [m] }, esercizi, misure: { oggi } });
    const [a, b] = [serie(base)[m] || 0, serie(con)[m] || 0];
    if (b > a) guadagni++;
    assert.ok(b >= a - 0.5 || b >= con.meta.riferimento[m].min, `${i} ${m}: ${a} → ${b}`);
    const lunghe = (x) => x.draft.sessions.filter((s) => durataSeduta(s, CATALOGO_MAP).secondi > profilo.minutiSeduta * 60).length;
    assert.ok(lunghe(con) <= lunghe(base), `${i} ${m}: sedute più lunghe`);
  }
  assert.ok(guadagni >= N * 0.6, `solo ${guadagni} su ${N} ci guadagnano`);
});

test('senza una scelta la bozza è la stessa', () => {
  assert.equal(forma(bozza()), forma(bozza({ muscoliCrescere: [], muscoliMantenere: [] })));
  assert.equal(bozza().scambio, null);
});
