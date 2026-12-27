// Il consiglio sul peso dalla velocità (0.75) e come si muove il bilanciere: decide solo quando gli indizi non si contraddicono.
import test from 'node:test';
import assert from 'node:assert/strict';
import { consiglioVelocita, fasciaVelocita, scopoSerie, misuraDellaSeduta } from '../public/js/core/consiglioVelocita.js';
import { esecuzione } from '../public/js/core/esecuzione.js';
import { misuraVelocita, misurabile } from '../public/js/core/velocita.js';
import { riferimentoVelocita, velocitaAttesa, ESERCIZI_CON_RIFERIMENTO } from '../public/js/core/velocitaRiferimento.js';
import { applicaObiettivo, scriviObiettivo } from '../public/js/core/obiettivoSerie.js';
import { tornaAlCarico } from '../public/js/core/correzioneSerie.js';
import { visibleSets } from '../public/js/core/workout.js';
import { valutaEsercizio } from '../public/js/core/progressione.js';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';

const ORA = Date.parse('2026-12-10T17:00:00Z');
const GIORNO = 86400000;
const ex = (id) => CATALOGO_MAP.get(id);
// una misura: `medie` delle ripetizioni; `n` giorni fa
const misura = (medie, { n = 0, id = 'back_squat', kg = 80, serie = null, seduta = n ? `w-${n}` : 'w', minuti = 0, rip = {}, ...altro } = {}) => misuraVelocita({
  ripresa: ORA - n * GIORNO + minuti * 60000, misurata: ORA + 1, seduta, serie, kg, disco: 0.45, fps: 240, qualita: 'buona', margine: 0.01, difetti: [], verticale: true,
  ripetizioni: medie.map((media) => ({ media, picco: media * 1.5, corsa: 0.6, salita: 0.6 / media, discesa: 1.2, lato: 0.02, diversa: 0.01, certa: true, ...rip })), ...altro,
}, id);
const forza = { sets: 4, repsMin: 3, repsMax: 6, rpe: 8, restSec: 180 };
const voce = ({ id = 'back_squat', plan = forza, kg = 80, fatte = [{ reps: 5, rpe: 8 }], ...altro } = {}) => ({
  id: 'e', exerciseId: id, exerciseName: ex(id).name, measure: 'kg_reps', laterality: 'bilaterale', plan, caricoProposto: {},
  sets: Array.from({ length: plan.sets }, (_, i) => ({ id: `s${i}`, load: kg, reps: 5, autoLoad: i > 0, done: !!fatte[i], ...fatte[i] })), ...altro,
});
const solito = (v, altro = {}) => [21, 14, 7].map((n) => misura([v], { n, ...altro }));
const dai = (medie, { entry = voce(), misure = [], serie = 's0', passo = 2.5, ...altro } = {}) => {
  const m = misura(medie, { id: entry.exerciseId, kg: entry.sets[0].load, serie, ...altro });
  return consiglioVelocita({ m, misure: [...misure, m], ex: ex(entry.exerciseId), entry, passo });
};

test('valori degli studi: scendono con il peso, solo per esercizi che si misurano', () => {
  for (const id of ESERCIZI_CON_RIFERIMENTO) {
    const t = riferimentoVelocita(id);
    assert.ok(misurabile(ex(id)), id); assert.ok(t.fonte);
    t.punti.forEach(([x, y], i) => { if (i) assert.ok(x > t.punti[i - 1][0] && y < t.punti[i - 1][1], `${id} ${x}`); });
  }
  const sq = riferimentoVelocita('back_squat');
  assert.equal(velocitaAttesa(sq, 80), 0.53); assert.equal(velocitaAttesa(sq, 10), 1.03); assert.equal(velocitaAttesa(sq, 120), 0.24);
  assert.ok(Math.abs(velocitaAttesa(sq, 82.5) - 0.495) < 1e-9);
  assert.equal(riferimentoVelocita('hip_thrust'), null);
});

test('la fascia segue lo scopo: più pesante e più lenta per la forza, più veloce per la massa', () => {
  const f = (repsMin, repsMax, rpe = 8) => fasciaVelocita(ex('back_squat'), { repsMin, repsMax, rpe });
  assert.ok(f(3, 6).da > 0.44 && f(3, 6).a < 0.56, JSON.stringify(f(3, 6)));
  assert.ok(f(8, 12).da > f(3, 6).da && f(8, 12).a > f(3, 6).a);
  assert.ok(f(3, 6, 9).a < f(3, 6, 7).a, 'più vicino al limite, più lento');
  assert.equal(fasciaVelocita(ex('rdl'), forza), null);
  assert.ok(fasciaVelocita(ex('hang_power_clean'), { repsMin: 3 }).da >= 1.8);
  assert.deepEqual([[3, 6], [6, 8], [8, 12]].map(([a, b]) => scopoSerie(ex('back_squat'), { repsMin: a, repsMax: b })), ['forza', 'misto', 'massa']);
  assert.equal(scopoSerie(ex('hang_power_clean'), forza), 'potenza');
});

test('più veloce del solito, confermato: un passo in più, solo oggi e solo sulle serie rimaste', () => {
  const entry = voce();
  const c = dai([0.62, 0.55], { entry, misure: solito(0.5) });
  assert.equal(c.tipo, 'aumenta'); assert.equal(c.kg, 82.5); assert.equal(c.da, 80); assert.ok(c.reps >= 3 && c.reps <= 6);
  assert.match(c.motivo, /solo per le serie rimaste di oggi/);
  const ids = applicaObiettivo(c.applica, visibleSets(entry).filter((s) => !s.done)).modificabili;
  const dopo = scriviObiettivo(entry, c.applica, ids, { now: 'x' });
  assert.deepEqual(dopo.sets.map((s) => s.load), [80, 82.5, 82.5, 82.5]);
  // la serie dopo è troppo dura: si torna, e per oggi basta
  const seconda = { ...dopo, sets: dopo.sets.map((s, i) => (i === 1 ? { ...s, done: true, reps: 2, rpe: 10 } : s)) };
  const m2 = misura([0.4, 0.3], { kg: 82.5, serie: 's1', minuti: 5 });
  const t = consiglioVelocita({ m: m2, misure: [...solito(0.5), m2], ex: ex('back_squat'), entry: seconda, passo: 2.5 });
  assert.equal(t.titolo, 'Torna a 80 kg'); assert.ok(t.applica.torna);
  const tornata = tornaAlCarico(seconda, 'y');
  assert.deepEqual(tornata.sets.map((s) => s.load), [80, 82.5, 80, 80]);
  assert.ok(!tornata.sets[2].corretta && tornata.correzione.a === 80);
});

test('un passo al giorno: dopo una correzione non se ne propone un\'altra', () => {
  const entry = voce({ correzione: { da: 77.5, a: 80 } });
  const c = dai([0.7], { entry, misure: solito(0.5) });
  assert.equal(c.tipo, 'tieni'); assert.match(c.motivo, /un passo al giorno/); assert.equal(c.applica, null);
});

test('più piano del solito: prima si recupera, si scende se la fatica lo conferma o se si ripete', () => {
  const uno = dai([0.4], { misure: solito(0.55) });
  assert.equal(uno.tipo, 'tieni'); assert.ok(uno.aspetta); assert.match(uno.motivo, /30 secondi in più/);
  assert.equal(dai([0.4], { misure: solito(0.55), entry: voce({ fatte: [{ reps: 5, rpe: 9 }] }) }).tipo, 'riduci');
  const entry = voce({ fatte: [{ reps: 5, rpe: 8 }, { reps: 5, rpe: 8 }] });
  const c = dai([0.4], { entry, serie: 's1', minuti: 5, misure: [...solito(0.55), misura([0.42], { serie: 's0' })] });
  assert.equal(c.tipo, 'riduci'); assert.equal(c.kg, 77.5);
});

test('segnali opposti: il peso non si tocca, e lo si dice', () => {
  for (const [v, rpe] of [[0.65, 9.5], [0.4, 6]]) {
    const c = dai([v], { misure: solito(0.52), entry: voce({ fatte: [{ reps: 5, rpe }] }) });
    assert.equal(c.tipo, 'tieni'); assert.match(c.motivo, /opposti/);
  }
});

test('la fascia degli studi non decide mai da sola', () => {
  const c = dai([0.75], { entry: voce({ fatte: [{ reps: 5 }] }) });
  assert.equal(c.tipo, 'tieni'); assert.equal(c.serve, 'sforzo'); assert.equal(c.fascia.posto, 'sopra');
  assert.equal(dai([0.75], { entry: voce({ fatte: [{ reps: 5, rpe: 8 }] }) }).tipo, 'tieni', 'la fatica dice che va bene così');
  assert.equal(dai([0.75], { entry: voce({ fatte: [{ reps: 5, rpe: 6.5 }] }) }).tipo, 'aumenta', 'la fatica conferma');
  assert.equal(dai([0.3], { entry: voce({ fatte: [{ reps: 4, rpe: 9.5 }] }) }).tipo, 'riduci');
  assert.equal(dai([0.5], { entry: voce() }).tipo, 'tieni');
});

test('un giorno solo di confronto non basta senza la fatica', () => {
  const misure = [misura([0.5], { n: 7 })];
  assert.equal(dai([0.62], { misure, entry: voce({ fatte: [{ reps: 5, rpe: 8 }] }) }).tipo, 'tieni');
  assert.equal(dai([0.62], { misure, entry: voce({ fatte: [{ reps: 5, rpe: 7 }] }) }).tipo, 'aumenta');
});

test('mai un aumento con gara vicina, fastidio, corsa più corta, bilanciere storto o salto grande', () => {
  const su = (entry, altro = {}) => dai([0.62, 0.6], { entry, misure: solito(0.5), ...altro });
  assert.equal(su(voce()).tipo, 'aumenta');
  assert.match(su(voce({ caricoProposto: { fermaAumenti: true } })).motivo, /gara/);
  assert.equal(su(voce({ fatte: [{ reps: 5, rpe: 8, flag: true }] })).tipo, 'tieni');
  const corta = su(voce(), { rip: { corsa: 0.5 } });
  assert.equal(corta.tipo, 'tieni'); assert.match(corta.motivo, /corsa più corta/);
  assert.match(su(voce(), { rip: { lato: 0.09 } }).motivo, /non sale dritto/);
  const leggero = voce({ id: 'barbell_curl', kg: 15, plan: { ...forza, repsMin: 8, repsMax: 12 }, fatte: [{ reps: 9, rpe: 8 }] });
  const c = dai([0.7], { entry: leggero, misure: solito(0.55, { id: 'barbell_curl', kg: 15 }) });
  assert.equal(c.tipo, 'tieni'); assert.match(c.motivo, /una ripetizione in più/);
});

test('ripetizioni sotto la fascia: si scende comunque; vale ciò che è segnato, non ciò che conta il video', () => {
  assert.equal(dai([0.5, 0.4], { entry: voce({ fatte: [{ reps: 2, rpe: 10 }] }) }).tipo, 'riduci');
  assert.equal(dai([0.5, 0.45], { entry: voce({ fatte: [{ reps: 5, rpe: 8 }] }) }).tipo, 'tieni', 'il video ne ha viste solo 2');
  assert.equal(dai([0.5, 0.45], { entry: voce({ fatte: [] }) }).tipo, 'tieni', 'serie non ancora segnata');
});

test('esplosività: velocità massima, poco calo; se si perde velocità si fanno meno ripetizioni', () => {
  const plan = { sets: 4, repsMin: 3, repsMax: 3, rpe: null, restSec: 150 };
  const entry = voce({ id: 'hang_power_clean', kg: 50, plan, fatte: [{ reps: 3 }] });
  const g = (picchi, altro) => dai(picchi.map((x) => x / 1.5), { entry, ...altro });
  assert.equal(g([2, 1.95, 1.9]).tipo, 'tieni');
  const calo = g([2, 1.9, 1.7]);
  assert.match(calo.consigli[0], /esplosività/); assert.equal(calo.tipo, 'tieni');
  assert.equal(g([1.45, 1.4, 1.2]).tipo, 'riduci', 'troppo lenta e perde velocità');
  const prima = solito(1.9 / 1.5, { id: 'hang_power_clean', kg: 50 });
  assert.equal(g([2.1, 2.08, 2.05], { misure: prima }).tipo, 'aumenta');
  assert.equal(g([1.97, 1.95, 1.94], { misure: prima }).tipo, 'tieni', 'differenza troppo piccola per la velocità massima');
  // il salto con la trap bar non ha valori pubblicati: solo sé stessi
  const salto = voce({ id: 'trap_bar_jump', kg: 30, plan, fatte: [{ reps: 3 }] });
  assert.equal(dai([1.2, 1.2, 1.2], { entry: salto }).fascia, null);
});

test('il calo si legge secondo lo scopo', () => {
  const cali = [0.6, 0.55, 0.5, 0.42];
  assert.match(dai(cali).consigli[0], /per la forza/);
  const massa = voce({ plan: { ...forza, repsMin: 8, repsMax: 12 }, fatte: [{ reps: 9, rpe: 7 }] });
  assert.deepEqual(dai(cali, { entry: massa }).consigli, [], 'per la massa un calo così va bene');
  assert.match(dai([0.6, 0.58, 0.57, 0.56], { entry: massa }).consigli[0], /una ripetizione in più/);
});

test('niente consigli quando la misura non basta', () => {
  const niente = (medie, altro) => { const c = dai(medie, altro); assert.equal(c.tipo, 'niente'); assert.equal(c.applica, null); return c.motivo; };
  assert.match(niente([0.6], { qualita: 'scarsa' }), /precisa/);
  assert.match(niente([0.6], { rip: { certa: false } }), /per intero/);
  const m = misura([0.6], { serie: 's0', kg: null });
  assert.match(consiglioVelocita({ m, misure: [m], ex: ex('back_squat'), entry: voce(), passo: 2.5 }).motivo, /carico/);
  assert.match(niente([0.6], { serie: null }), /dalla seduta/);
  const e = voce(); e.sets[0].load = 90;
  const m2 = misura([0.6], { serie: 's0' });
  assert.match(consiglioVelocita({ m: m2, misure: [m2], ex: ex('back_squat'), entry: e, passo: 2.5 }).motivo, /correggi/);
  assert.match(niente([0.6], { entry: { ...voce(), sets: voce().sets.map((s, i) => (i ? s : { ...s, warmup: true })) } }), /riscaldamento/);
  assert.equal(consiglioVelocita({ m: null }), null);
});

test('finite le serie non si cambia niente adesso: decide la volta dopo', () => {
  const entry = voce({ fatte: [1, 2, 3, 4].map(() => ({ reps: 5, rpe: 8 })) });
  const c = dai([0.62], { entry, serie: 's3', misure: solito(0.5) });
  assert.equal(c.tipo, 'finito'); assert.equal(c.applica, null); assert.match(c.motivo, /prossima volta/);
  const s = dai([0.62], { entry: voce({ fatte: [{ reps: 5 }, { reps: 5 }] }), serie: 's0', misure: solito(0.5) });
  assert.equal(s.titolo, 'Serie già superata');
  const mie = voce(); mie.sets[2].load = 70;
  assert.equal(dai([0.62], { entry: mie, misure: solito(0.5) }).titolo, 'Carichi già scelti da te');
});

test('applicato una volta non si propone di nuovo; una serie ancora vuota non è un altro carico', () => {
  const entry = voce();
  const c = dai([0.62, 0.55], { entry, misure: solito(0.5) });
  const righe = visibleSets(entry).filter((s) => !s.done);
  const dopo = scriviObiettivo(entry, c.applica, applicaObiettivo(c.applica, righe).modificabili, { now: 'x' });
  const f = dai([0.62, 0.55], { entry: dopo, misure: solito(0.5) });
  assert.equal(f.tipo, 'fatto'); assert.equal(f.applica, null); assert.match(f.titolo, /82,5 kg/); assert.match(f.motivo, /scheda non cambia/);
  // dopo la serie al peso nuovo la prima è superata: si legge, non decide più
  const avanti = { ...dopo, sets: dopo.sets.map((s, i) => (i === 1 ? { ...s, done: true, reps: 5, rpe: 8 } : s)) };
  assert.equal(dai([0.62, 0.55], { entry: avanti, misure: solito(0.5) }).applica, null);
  const vuota = voce({ fatte: [] }); vuota.sets = vuota.sets.map((s) => ({ ...s, load: null }));
  const m = misura([0.62, 0.6, 0.58, 0.57, 0.56], { serie: 's0' });
  const v = consiglioVelocita({ m, misure: [...solito(0.5), m], ex: ex('back_squat'), entry: vuota, passo: 2.5 });
  assert.equal(v.tipo, 'aumenta', v.motivo);
});

test('si applica anche dopo l\'obiettivo di inizio seduta; un peso scritto a mano resta e il consiglio si legge soltanto', () => {
  const entry = voce(); entry.sets = entry.sets.map((s) => ({ ...s, autoLoad: false, doseManuale: true }));
  const c = dai([0.62, 0.55], { entry, misure: solito(0.5) });
  const { modificabili } = applicaObiettivo(c.applica, visibleSets(entry).filter((s) => !s.done));
  assert.deepEqual(modificabili, ['s1', 's2', 's3']);
  const mano = { ...entry, sets: entry.sets.map((s) => ({ ...s, caricoManuale: true })) };
  const m = dai([0.62, 0.55], { entry: mano, misure: solito(0.5) });
  assert.equal(m.tipo, 'aumenta'); assert.equal(m.applica, null); assert.match(m.motivo, /lo hai scritto tu/);
  assert.equal(dai([0.62, 0.55], { entry: scriviObiettivo(entry, c.applica, modificabili, { now: 'x' }), misure: solito(0.5) }).tipo, 'fatto');
});

test('la stima delle ripetizioni non ferma un aumento per una sola, se la velocità è sicura', () => {
  const plan = { sets: 4, repsMin: 3, repsMax: 5, rpe: 8, restSec: 150 };
  const con = (reps, misure) => dai([0.62, 0.6, 0.58].concat(0.55).slice(0, reps), { entry: voce({ plan, fatte: [{ reps, rpe: 8 }] }), misure });
  assert.equal(con(4, solito(0.5)).tipo, 'aumenta');
  assert.equal(con(3, solito(0.5)).tipo, 'tieni', 'in fondo alla fascia prima si aggiunge una ripetizione');
  assert.match(con(3, solito(0.5)).motivo, /una ripetizione in più/);
});

test('la misura che conta è quella dell\'ultima serie pesante filmata', () => {
  const a = misura([0.6], { serie: 's0' }); const b = misura([0.5], { serie: 's1', minuti: 5 }); const altra = misura([0.5], { serie: 'zz', minuti: 9 });
  assert.equal(misuraDellaSeduta([a, b, altra], voce(), 'w'), b);
  assert.equal(misuraDellaSeduta([a, b], voce(), 'altra'), null);
});

// ---- come si muove il bilanciere
const viste = (rip, { id = 'back_squat', misure = [], ...altro } = {}) => {
  const m = misuraVelocita({ ripresa: ORA, seduta: 'w', kg: 80, fps: 240, qualita: 'buona', margine: 0.01, difetti: [], verticale: true,
    ripetizioni: rip.map((r) => ({ media: 0.5, picco: 0.8, corsa: 0.6, salita: 1.2, discesa: 1.2, lato: 0.02, diversa: 0.01, certa: true, ...r })), ...altro }, id);
  const e = esecuzione(m, ex(id), [...misure, m]);
  return { ...e, stati: Object.fromEntries((e?.voci || []).map((v) => [v.id, v.stato])) };
};

test('esecuzione: una serie pulita è regolare in tutto', () => {
  const e = viste([{}, {}, {}]);
  assert.deepEqual(e.stati, { dritto: 'regolare', uguali: 'regolare', corsa: 'regolare', discesa: 'regolare' });
  assert.equal(e.daGuardare, 0); assert.equal(e.frena, null);
});

test('esecuzione: storto, diverso, più corto, discesa che sfugge: si dice in quale ripetizione e che cosa fare', () => {
  const v = (rip, id, altro) => { const e = viste(rip, altro); const x = e.voci.find((y) => y.id === id); assert.equal(x.stato, 'guarda', id); assert.ok(x.fare); return x; };
  assert.match(v([{}, {}, { lato: 0.09 }], 'dritto').testo, /9 cm in orizzontale nella 3ª ripetizione/);
  assert.match(v([{}, { diversa: 0.05 }, { diversa: 0.06 }], 'uguali').testo, /ripetizioni 2 e 3/);
  assert.match(v([{}, {}, { corsa: 0.52 }], 'corsa').testo, /8 cm in meno/);
  assert.match(v([{}, {}, { discesa: 0.6 }], 'discesa').testo, /0,6 s/);
  assert.equal(viste([{}, {}, { corsa: 0.57 }]).stati.corsa, 'regolare', '3 cm sono dentro l\'errore');
  assert.equal(viste([{}, {}, {}, {}, { lato: 0.09 }]).stati.dritto, 'regolare', 'una su cinque può capitare');
  // ma si dice: la frase non deve contraddire la voce accanto
  assert.match(viste([{}, {}, {}, {}, { lato: 0.09 }]).voci[0].testo, /Di solito .* nella 5ª ripetizione fino a 9 cm/);
});

test('esecuzione: sotto il centimetro non si scrive «0 cm»', () => {
  const v = viste([{ lato: 0.002, diversa: 0.001 }, { lato: 0.003, diversa: 0.002 }, { lato: 0.002, diversa: 0.001 }]).voci;
  assert.ok(!/\b0 cm/.test(JSON.stringify(v)), JSON.stringify(v)); assert.match(v[0].testo, /meno di 1 cm/); assert.equal(v[0].valore, '< 1 cm');
});

test('esecuzione: ogni esercizio con il suo criterio', () => {
  const storta = [{ lato: 0.15 }, { lato: 0.15 }, { lato: 0.15 }];
  for (const id of ['barbell_bench_press', 'hang_power_clean', 'barbell_curl']) assert.equal(viste(storta, { id }).stati.dritto, 'info', id);
  assert.match(viste(storta, { id: 'barbell_bench_press' }).voci[0].testo, /curvando/);
  assert.equal(viste([{}, {}, { discesa: 0.3 }], { id: 'deadlift' }).stati.discesa, undefined, 'nello stacco la discesa non conta');
  for (const e of CATALOGO.filter(misurabile)) assert.ok(viste([{}, {}, {}], { id: e.id }).voci.length, e.id);
});

test('esecuzione: ciò che la ripresa non permette di dire non si dice', () => {
  assert.equal(viste([{}, {}, {}], { qualita: 'scarsa' }).voci, undefined);
  assert.deepEqual(['sbieco', 'mosso', 'profondita'].map((d) => viste([{}, {}, {}], { difetti: [d] }).stati), Array(3).fill({ dritto: 'no', corsa: 'regolare', discesa: 'regolare' }));
  assert.equal(viste([{ lato: 0.2 }], { verticale: false }).stati.dritto, 'no');
});

test('esecuzione: corsa più corta delle altre volte, con almeno due giorni di confronto', () => {
  const g = (n, corsa) => misura([0.5, 0.5], { n, rip: { corsa } });
  assert.equal(viste([{ corsa: 0.52 }, { corsa: 0.52 }], { misure: [g(14, 0.6), g(7, 0.61)] }).stati.corsa, 'guarda');
  assert.equal(viste([{ corsa: 0.52 }, { corsa: 0.52 }], { misure: [g(7, 0.61)] }).stati.corsa, 'regolare');
});

// ---- la volta dopo: la velocità può far aspettare un aumento o spiegare uno stallo che non c'è, mai proporre un aumento da sola
const giorni = (n) => new Date(ORA - n * GIORNO).toISOString().slice(0, 10);
const svolta = (n, reps, rpe) => ({ id: `w-${n}`, date: giorni(n), startedAt: `${giorni(n)}T17:00:00Z`, status: 'completata', entries: [{ id: `e${n}`, exerciseId: 'back_squat', measure: 'kg_reps', laterality: 'bilaterale', plan: { ...forza, id: 'pe', exerciseId: 'back_squat', sets: 3 }, sets: [0, 1, 2].map((i) => ({ id: `${n}-${i}`, load: 80, reps, rpe, done: true })) }] });
const decidi = (workouts, velocita) => valutaEsercizio({ pe: { ...forza, id: 'pe', exerciseId: 'back_squat', sets: 3 }, ex: ex('back_squat'), workouts, oggi: giorni(0), velocita });

test('la volta dopo: pronti per salire, ma l\'ultima volta più lento del solito: si aspetta', () => {
  const pronte = [svolta(14, 6, 8), svolta(7, 6, 8)];
  const v = (ultima) => [28, 21, 14].map((n) => misura([0.55], { n })).concat(misura([ultima], { n: 7 }));
  assert.equal(decidi(pronte, []).azione, 'aumenta');
  assert.equal(decidi(pronte, v(0.55)).azione, 'aumenta');
  assert.equal(decidi(pronte, v(0.7)).azione, 'aumenta');
  const piano = decidi(pronte, v(0.42));
  assert.equal(piano.azione, 'mantieni'); assert.match(piano.motivo, /più piano del solito/);
  assert.equal(decidi(pronte, [misura([0.55], { n: 14 }), misura([0.42], { n: 7 })]).azione, 'aumenta', 'un giorno solo di confronto non basta');
  assert.equal(decidi([svolta(14, 4, 8), svolta(7, 4, 8)], v(0.7)).azione, 'mantieni', 'più veloce non basta per salire');
});

test('peso e ripetizioni fermi, ma il bilanciere sale più veloce: non è uno stallo', () => {
  const ferme = Array.from({ length: 18 }, (_, i) => svolta(72 - i * 4, 5, 8));
  const v = (ultima) => [24, 16, 12].map((n) => misura([0.5], { n })).concat(misura([ultima], { n: 4 }));
  assert.equal(decidi(ferme, v(0.5)).stallo, true);
  const d = decidi(ferme, v(0.62));
  assert.equal(d.stallo, false); assert.match(d.motivo, /stai migliorando/);
});

// ---- atleti inventati con la verità nota: un cambio sbagliato deve essere raro, uno al contrario quasi impossibile
test('affidabilità: se la forza è quella di sempre il peso resta quasi sempre dov\'è', () => {
  let seme = 7; const caso = () => { seme = (seme * 1664525 + 1013904223) % 4294967296; return seme / 4294967296; };
  const N = (s) => s * Math.sqrt(-2 * Math.log(caso() + 1e-12)) * Math.cos(2 * Math.PI * caso());
  const rif = riferimentoVelocita('back_squat');
  const conta = (vera, giorni) => {
    const c = { aumenta: 0, riduci: 0 };
    for (let k = 0; k < 800; k++) {
      const suo = N(0.06); // quanto questa persona è più veloce o più lenta della media degli studi
      const serie = (n, f) => {
        const forza = 100 * f * (1 + N(0.02)); const possibili = 30 * (forza / 80 - 1);
        const v = velocitaAttesa(rif, 8000 / forza) + suo + N(0.02) + N(0.012);
        const reps = Math.max(1, Math.min(6, Math.round(possibili - 2 + N(0.5))));
        const rpe = Math.max(5, Math.min(10, Math.round(2 * (10 - possibili + reps + N(0.7))) / 2));
        return { reps, rpe, m: misura(Array.from({ length: reps }, (_, i) => Math.max(0.12, v * (1 - 0.05 * i))), { n, serie: 's0' }) };
      };
      const prima = Array.from({ length: giorni }, (_, i) => serie(7 * (i + 1), 1).m);
      const oggi = serie(0, vera);
      const t = consiglioVelocita({ m: oggi.m, misure: [...prima, oggi.m], ex: ex('back_squat'), entry: voce({ fatte: [{ reps: oggi.reps, rpe: oggi.rpe }] }), passo: 2.5 }).tipo;
      if (t in c) c[t] += 1 / 8;
    }
    return c;
  };
  for (const giorni of [0, 3]) {
    const uguale = conta(1, giorni);
    assert.ok(uguale.aumenta + uguale.riduci < 8, `${giorni} giorni: ${JSON.stringify(uguale)}`);
    assert.ok(conta(1.08, giorni).riduci < 1 && conta(1.08, giorni).aumenta > 70, 'l\'8% più forte');
    assert.ok(conta(0.92, giorni).aumenta < 1 && conta(0.92, giorni).riduci > 45, 'l\'8% più debole');
  }
});
