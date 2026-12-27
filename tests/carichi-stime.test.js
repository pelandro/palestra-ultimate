// Massimali e carichi suggeriti: stima dalle sedute, prova di forza, gerarchia, robustezza, arrotondamento, riscaldamento.
import test from 'node:test';
import assert from 'node:assert/strict';
import { e1rmSerie, countedSets, exerciseHistory, personalRecords, workoutSummary, lastWorkingLoad } from '../public/js/core/calc.js';
import { stimePerSeduta, stimaCorrente, storiaStime, provaForza, riferimentoCarico, caricoSuggerito, arrotonda, passoPer, ultimoUsato } from '../public/js/core/carichi.js';
import { propagateLoad, newEntry, addSet, updateSet, suggestStatus, doneSetsOf } from '../public/js/core/workout.js';
import { PARAMETRI, p } from '../public/js/core/parametri.js';

const serie = (load, reps, extra = {}) => ({ id: `s${Math.random()}`, load, reps, done: true, deletedAt: null, warmup: false, ...extra });
const seduta = (date, sets, exerciseId = 'back_squat', extra = {}) => ({ id: `w-${date}`, date, startedAt: `${date}T10:00:00Z`, status: 'completata', entries: [{ exerciseId, skipped: false, sets }], ...extra });
const prova = (date, value, reps, extra = {}) => ({ id: `t-${date}`, typeId: 'forza', exerciseId: 'back_squat', date, value, reps, protocol: '', createdAt: `${date}T09:00:00Z`, deletedAt: null, ...extra });

test('e1RM di una serie: usa ripetizioni + riserva (RPE o RIR), mai da serie lontane dal cedimento', () => {
  assert.equal(e1rmSerie(serie(100, 5)).value, 116.7); // senza sforzo: come prima (Epley)
  assert.equal(e1rmSerie(serie(100, 5, { rpe: 10 })).value, 116.7);
  assert.equal(e1rmSerie(serie(100, 5, { rpe: 8 })).value, 123.3); // 5 + 2 in riserva = 7 ripetizioni effettive
  assert.equal(e1rmSerie(serie(100, 5, { rir: 2 })).value, 123.3);
  assert.equal(e1rmSerie(serie(100, 5, { rpe: 6 })), null); // 4 in riserva: troppo lontana dal cedimento
  assert.equal(e1rmSerie(serie(60, 12)), null); // oltre 10 ripetizioni
  assert.equal(e1rmSerie(serie(100, 1)).value, 100);
  assert.equal(e1rmSerie(serie(76, 8, { autoBodyweight: true })), null); // il peso corporeo automatico non è un carico scritto
});

test('affidabilità della serie: sforzo noto e poche ripetizioni effettive = alta; sforzo ignoto e serie lunga = bassa', () => {
  assert.equal(e1rmSerie(serie(100, 3, { rpe: 8 })).affidabilita, 'alta'); // 3 + 2 = 5
  assert.equal(e1rmSerie(serie(100, 8, { rpe: 8 })).affidabilita, 'media');
  assert.equal(e1rmSerie(serie(100, 4)).affidabilita, 'media'); // sforzo ignoto ma corta
  assert.equal(e1rmSerie(serie(100, 8)).affidabilita, 'bassa');
});

test('il riscaldamento non conta: né volume, né record, né stima, né serie fatte, né carico riproposto', () => {
  const sets = [serie(40, 8, { warmup: true }), serie(60, 5, { warmup: true }), serie(100, 5, { rpe: 8 }), serie(100, 5, { rpe: 8 })];
  const w = seduta('2026-11-02', sets);
  assert.equal(countedSets(w.entries[0]).length, 2);
  assert.equal(workoutSummary(w).sets, 2);
  assert.equal(workoutSummary(w).volume, 1000);
  assert.equal(personalRecords([w], 'back_squat').maxLoad.load, 100);
  assert.equal(exerciseHistory([w], 'back_squat')[0].topLoad, 100);
  // un riscaldamento più pesante di un set di lavoro (scarico) non diventa il carico da riproporre
  const w2 = seduta('2026-11-09', [serie(70, 3, { warmup: true }), serie(60, 5)]);
  assert.equal(lastWorkingLoad([w, w2], 'back_squat'), 60);
  // suggestStatus e serie svolte di una riga
  const wk = { entries: [{ plan: { sets: 2 }, sets: [serie(40, 8, { warmup: true }), serie(100, 5), serie(100, 5)] }] };
  assert.equal(suggestStatus(wk), 'completata');
  assert.equal(suggestStatus({ entries: [{ plan: { sets: 3 }, sets: [serie(40, 8, { warmup: true }), serie(100, 5), serie(100, 5)] }] }), 'parziale');
  assert.equal(doneSetsOf(wk.entries[0]).length, 2);
});

test('riscaldamento: il carico non si propaga alle serie di lavoro e il carico di lavoro non si propaga al riscaldamento', () => {
  let e = newEntry({ id: 'back_squat', name: 'Back squat', measure: 'kg_reps', laterality: 'bilaterale' }, { sets: 3 }, '2026-11-02T10:00:00Z');
  e = addSet(e, { reps: 8, warmup: true }, '2026-11-02T10:00:00Z');
  e = addSet(e, { reps: 5 }, '2026-11-02T10:00:00Z');
  e = addSet(e, { reps: 5 }, '2026-11-02T10:00:00Z');
  e = updateSet(e, e.sets[0].id, { load: 40, done: true }, '2026-11-02T10:01:00Z');
  assert.deepEqual(propagateLoad(e, e.sets[0].id).sets.map((s) => s.load), [40, null, null]);
  e = updateSet(e, e.sets[1].id, { load: 100, done: true }, '2026-11-02T10:02:00Z');
  assert.deepEqual(propagateLoad(e, e.sets[1].id).sets.map((s) => s.load), [40, 100, 100]);
});

test('stima corrente: la mediana delle ultime 3 sedute, robusta a una seduta anomala', () => {
  const w = [
    seduta('2026-10-05', [serie(100, 5, { rpe: 8 })]),
    seduta('2026-10-12', [serie(102.5, 5, { rpe: 8 })]),
    seduta('2026-10-19', [serie(300, 5, { rpe: 8 })]), // refuso: 300 kg
  ];
  const senza = stimaCorrente(w, 'back_squat', { today: '2026-10-20' });
  assert.equal(senza.n, 2, 'un valore strano non confermato resta fuori dalla stima');
  assert.equal(senza.value, 123.3);
  // se l'utente lo ha confermato conta, ma la mediana non si lascia spostare
  w[2].entries[0].sets[0].confermata = true;
  const s = stimaCorrente(w, 'back_squat', { today: '2026-10-20' });
  assert.equal(s.n, 3);
  assert.ok(s.value < 130, `la seduta anomala non deve spostare la stima (${s.value})`);
  assert.equal(s.value, 126.4); // mediana: 102,5 × (1 + 7/30)
});

test('stima corrente: con una sola seduta è solo indicativa; con due vale la più bassa', () => {
  const uno = stimaCorrente([seduta('2026-10-05', [serie(100, 5, { rpe: 8 })])], 'back_squat', { today: '2026-10-06' });
  assert.equal(uno.n, 1);
  assert.equal(uno.affidabilita, 'bassa');
  const due = stimaCorrente([seduta('2026-10-05', [serie(100, 5, { rpe: 8 })]), seduta('2026-10-12', [serie(120, 5, { rpe: 8 })])], 'back_squat', { today: '2026-10-13' });
  assert.equal(due.value, 123.3); // la più bassa
  assert.notEqual(due.affidabilita, 'alta');
  assert.equal(stimaCorrente([], 'back_squat'), null);
});

test('stima datata: dopo 12 settimane perde affidabilità e lo dice', () => {
  const w = ['2026-06-01', '2026-06-08', '2026-06-15'].map((d) => seduta(d, [serie(100, 3, { rpe: 8 })]));
  const fresca = stimaCorrente(w, 'back_squat', { today: '2026-06-20' });
  const vecchia = stimaCorrente(w, 'back_squat', { today: '2026-11-20' });
  assert.equal(fresca.datata, false);
  assert.equal(vecchia.datata, true);
  assert.ok(['bassa', 'media'].includes(vecchia.affidabilita));
  assert.notEqual(vecchia.affidabilita, fresca.affidabilita);
});

test('storia delle stime: com\'era la stima dopo ogni seduta; lo storico non cambia', () => {
  const w = [seduta('2026-10-05', [serie(100, 5, { rpe: 8 })]), seduta('2026-10-12', [serie(105, 5, { rpe: 8 })]), seduta('2026-10-19', [serie(110, 5, { rpe: 8 })])];
  const copia = JSON.stringify(w);
  const h = storiaStime(w, 'back_squat');
  assert.equal(h.length, 3);
  assert.deepEqual(h.map((x) => x.n), [1, 2, 3]);
  assert.equal(JSON.stringify(w), copia);
});

test('unilaterale: la stima è per lato se ci sono i dati, altrimenti insieme', () => {
  const w = [0, 7, 14].map((g, i) => seduta(`2026-10-${String(5 + g).padStart(2, '0')}`, [serie(30, 8, { rpe: 8, side: 'dx' }), serie(24, 8, { rpe: 8, side: 'sx' })], 'bulgarian_split_squat'));
  const dx = stimaCorrente(w, 'bulgarian_split_squat', { side: 'dx' });
  const sx = stimaCorrente(w, 'bulgarian_split_squat', { side: 'sx' });
  assert.ok(dx.value > sx.value);
  const nessuno = stimaCorrente(w, 'bulgarian_split_squat', { side: null });
  assert.ok(nessuno.value >= sx.value && nessuno.value <= dx.value);
});

test('prova di forza: resta un dato misurato; a 1 ripetizione è il massimale, fino a 10 si converte, oltre no', () => {
  assert.equal(provaForza([prova('2026-10-01', 140, 1)], 'back_squat').e1rm, 140);
  assert.equal(provaForza([prova('2026-10-01', 120, 5)], 'back_squat').e1rm, 140);
  const lunga = provaForza([prova('2026-10-01', 80, 15)], 'back_squat');
  assert.equal(lunga.kg, 80);
  assert.equal(lunga.e1rm, null);
  assert.equal(provaForza([prova('2026-10-01', 80, 5, { deletedAt: '2026-10-02' })], 'back_squat'), null);
  assert.equal(provaForza([prova('2026-10-01', 80, 5)], 'altro'), null);
});

test('riferimento: una prova recente vince; una nuova prova aggiorna il riferimento', () => {
  const w = ['2026-10-05', '2026-10-12', '2026-10-19'].map((d) => seduta(d, [serie(100, 5, { rpe: 8 })]));
  const solaStima = riferimentoCarico({ workouts: w, tests: [], exerciseId: 'back_squat', today: '2026-10-25' });
  assert.equal(solaStima.fonte, 'stima');
  const conProva = riferimentoCarico({ workouts: w, tests: [prova('2026-10-22', 130, 1)], exerciseId: 'back_squat', today: '2026-10-25' });
  assert.equal(conProva.fonte, 'prova');
  assert.equal(conProva.e1rm, 130);
  assert.equal(conProva.stima.value, solaStima.stima.value, 'la stima resta distinta dalla prova');
});

test('riferimento: la stima più recente supera una prova più vecchia, e lo scarto si dichiara', () => {
  const w = ['2026-10-05', '2026-10-12', '2026-10-19'].map((d) => seduta(d, [serie(120, 5, { rpe: 8 })]));
  const rif = riferimentoCarico({ workouts: w, tests: [prova('2026-08-20', 110, 1)], exerciseId: 'back_squat', today: '2026-10-25' });
  assert.equal(rif.fonte, 'stima');
  assert.ok(rif.scartoPct >= 10);
  assert.ok(rif.note.some((n) => /differisce/.test(n)));
  assert.equal(rif.prova.kg, 110, 'la prova resta visibile');
});

test('riferimento: due sedute poco affidabili (senza RPE) non scalzano una prova recente', () => {
  const w = ['2026-10-12', '2026-10-19'].map((d) => seduta(d, [serie(80, 8)]));
  const rif = riferimentoCarico({ workouts: w, tests: [prova('2026-10-05', 140, 1)], exerciseId: 'back_squat', today: '2026-10-25' });
  assert.equal(rif.stima.affidabilita, 'bassa');
  assert.equal(rif.fonte, 'prova');
  assert.equal(rif.e1rm, 140);
  assert.ok(caricoSuggerito(rif, { repsMin: 5, rpe: 8 }).kg > 0, 'la prova buona permette di proporre un carico');
});

test('riferimento: prova datata senza stime = bassa affidabilità e nessun carico calcolato', () => {
  const rif = riferimentoCarico({ workouts: [], tests: [prova('2026-03-01', 140, 1)], exerciseId: 'back_squat', today: '2026-11-20' });
  assert.equal(rif.fonte, 'prova');
  assert.equal(rif.affidabilita, 'bassa');
  assert.equal(rif.datato, true);
  assert.equal(caricoSuggerito(rif, { repsMin: 5, rpe: 8 }).kg, null);
});

test('riferimento: senza dati non si inventa niente', () => {
  const rif = riferimentoCarico({ workouts: [], tests: [], exerciseId: 'back_squat', today: '2026-11-20' });
  assert.equal(rif.fonte, null);
  assert.equal(rif.e1rm, null);
  const c = caricoSuggerito(rif, { repsMin: 5, rpe: 8 });
  assert.equal(c.kg, null);
  assert.match(c.ragione, /massimale/);
});

test('carico suggerito: coerente con ripetizioni e RPE obiettivo, arrotondato al passo', () => {
  const rif = { fonte: 'prova', e1rm: 140, date: '2026-10-01', affidabilita: 'alta', n: 0, prova: { kg: 140, reps: 1 } };
  const a = caricoSuggerito(rif, { repsMin: 5, rpe: 8 }); // 5 + 2 = 7 effettive: 140 / (1 + 7/30) = 113,5
  assert.equal(a.kg, 112.5);
  assert.equal(a.grezzo, 113.5);
  const b = caricoSuggerito(rif, { repsMin: 3, rpe: 8 }); // 5 effettive: 140 / (1 + 5/30) = 120
  assert.equal(b.kg, 120);
  const c = caricoSuggerito(rif, { repsMin: 5, rpe: 9 }); // più sforzo = più carico
  assert.ok(c.kg > a.kg);
  const d = caricoSuggerito(rif, { repsMin: 5, rpe: 7 }); // meno sforzo = meno carico
  assert.ok(d.kg < a.kg);
  assert.equal(caricoSuggerito(rif, { repsMin: 5, rpe: 8 }, { passo: 2 }).kg, 114);
  assert.equal(caricoSuggerito(rif, { repsMin: 5 }).kg, null); // senza RPE obiettivo non si calcola
  assert.equal(caricoSuggerito(rif, { repsMin: 12, rpe: 8 }).kg, null); // troppe ripetizioni effettive
  assert.match(a.ragione, /prova di forza/);
});

test('carico suggerito: una stima poco affidabile non produce un carico', () => {
  const rif = { fonte: 'stima', e1rm: 140, date: '2026-10-01', affidabilita: 'bassa', n: 1 };
  assert.equal(caricoSuggerito(rif, { repsMin: 5, rpe: 8 }).kg, null);
});

test('arrotondamento e passo per attrezzo', () => {
  assert.equal(arrotonda(113.5, 2.5), 112.5);
  assert.equal(arrotonda(114, 2.5), 115);
  assert.equal(arrotonda(0.4, 2.5), 2.5);
  assert.equal(arrotonda(null, 2.5), null);
  assert.equal(passoPer({ equipment: ['bilanciere', 'rack'] }), p('carico.passoKg'));
  assert.equal(passoPer({ equipment: ['manubri', 'kettlebell'] }), p('carico.passoManubriKg'));
  assert.equal(passoPer({ equipment: ['manubri', 'panca'] }), p('carico.passoManubriKg'), 'manubri e panca: salti da 2 kg');
  assert.equal(passoPer({ equipment: ['manubri', 'bilanciere'] }), p('carico.passoKg'), 'se si può fare anche con il bilanciere, salti da 2,5 kg');
  assert.equal(passoPer({ equipment: ['bilanciere'] }, { weightStep: 1.25 }), 1.25);
  assert.equal(passoPer({ equipment: ['manubri'] }, { weightStep: 2.5 }), p('carico.passoManubriKg'), 'il passo predefinito non cancella la regola dell\'attrezzo');
});

test('un nuovo risultato di prova aggiorna il carico suggerito (e la stima dalle sedute non cambia)', () => {
  const w = ['2026-10-05', '2026-10-12', '2026-10-19'].map((d) => seduta(d, [serie(100, 5, { rpe: 8 })]));
  const prima = riferimentoCarico({ workouts: w, tests: [], exerciseId: 'back_squat', today: '2026-10-25' });
  const dopo = riferimentoCarico({ workouts: w, tests: [prova('2026-10-24', 150, 1)], exerciseId: 'back_squat', today: '2026-10-25' });
  const piano = { repsMin: 5, rpe: 8 };
  assert.ok(caricoSuggerito(dopo, piano).kg > caricoSuggerito(prima, piano).kg);
  assert.equal(dopo.stima.value, prima.stima.value);
});

test('una prestazione normale aggiorna la stima; una serie anomala isolata non produce un aumento ingiustificato', () => {
  const base = ['2026-10-05', '2026-10-12', '2026-10-19'].map((d) => seduta(d, [serie(100, 5, { rpe: 8 })]));
  const prima = stimaCorrente(base, 'back_squat', { today: '2026-10-26' }).value;
  const migliore = [...base, seduta('2026-10-26', [serie(110, 5, { rpe: 8 })]), seduta('2026-11-02', [serie(112.5, 5, { rpe: 8 })])];
  assert.ok(stimaCorrente(migliore, 'back_squat', { today: '2026-11-03' }).value > prima);
  const anomala = [...base, seduta('2026-10-26', [serie(100, 5, { rpe: 8 }), serie(200, 5, { rpe: 8 })])];
  assert.equal(stimaCorrente(anomala, 'back_squat', { today: '2026-10-27' }).value, prima, 'la mediana ignora l\'unica seduta anomala');
});

test('ultimo usato: carico, ripetizioni e sforzo dell\'ultima seduta, mai il riscaldamento', () => {
  const w = [seduta('2026-10-05', [serie(40, 8, { warmup: true }), serie(100, 5, { rpe: 8 }), serie(100, 5, { rpe: 9 })])];
  const u = ultimoUsato(w, 'back_squat');
  assert.equal(u.load, 100);
  assert.equal(u.rpe, 8.5);
  assert.equal(u.sets, 2);
  assert.equal(ultimoUsato([], 'back_squat'), null);
});

test('stimePerSeduta non modifica i dati e ignora sedute saltate o in corso', () => {
  const w = [seduta('2026-10-05', [serie(100, 5, { rpe: 8 })], 'back_squat', { status: 'saltata' }), seduta('2026-10-12', [serie(100, 5, { rpe: 8 })], 'back_squat', { status: 'in_corso' })];
  const copia = JSON.stringify(w);
  assert.equal(stimePerSeduta(w, 'back_squat').length, 0);
  assert.equal(JSON.stringify(w), copia);
});

test('ogni parametro ha una provenienza dichiarata: documento (con riferimento) o scelta applicata', () => {
  for (const [k, x] of Object.entries(PARAMETRI)) {
    assert.ok(['documento', 'scelta', 'progetto'].includes(x.fonte), `${k}: provenienza mancante`);
    assert.ok(x.nota && x.nota.length > 10, `${k}: manca la nota`);
    if (x.fonte === 'documento') assert.match(x.rif || '', /^MB\d+$/, `${k}: manca il riferimento al documento`);
    assert.equal(typeof x.v, 'number', k);
  }
});

test('più voci dello stesso esercizio danno una sola stima per allenamento', () => {
  const w = seduta('2026-10-05', [serie(80, 5, { rpe: 8 })]);
  w.entries.push({ exerciseId: 'back_squat', sets: [serie(100, 5, { rpe: 8 })] });
  const righe = stimePerSeduta([w], 'back_squat');
  assert.equal(righe.length, 1);
  assert.equal(righe[0].load, 100);
  assert.equal(stimaCorrente([w], 'back_squat').affidabilita, 'bassa');
});
