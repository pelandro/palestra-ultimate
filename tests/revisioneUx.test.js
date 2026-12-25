// Revisione UI/UX: preferiti, recenti, filtri e attrezzatura, riscaldamento a tempo, confronto tra periodi.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { conPreferito, preferitiValidi, esercizioRecenti, statoAttrezzatura, applicaFiltri, filtriAttivi, FILTRI_VUOTI, LIMITE_RECENTI } from '../public/js/core/elenco.js';
import { emptyWorkout, newEntry, newSet } from '../public/js/core/workout.js';
import { riscaldamentoPossibile, addRiscaldamento, unitaSerie, conteggioSerie } from '../public/js/core/lati.js';
import { volumeSvolto } from '../public/js/core/volume.js';
import { workoutSummary, exerciseHistory } from '../public/js/core/calc.js';
import { confrontaBlocchi, periodiPredefiniti, validaPeriodi, giorniDelPeriodo } from '../public/js/core/confrontoBlocchi.js';
import { allTestTypes } from '../public/js/core/testAtletici.js';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
let n = 0;
const mk = () => createRepo(memoryBackend(), { now: () => '2026-11-20T10:00:00.000Z', newId: (p) => `${p}_${++n}` });
const NOW = '2026-11-20T10:00:00.000Z';

// ---------------------------------------------------------------- preferiti
test('preferiti: si aggiungono e si tolgono senza duplicati, senza toccare l\'elenco originale', () => {
  const base = ['a'];
  const con = conPreferito(base, 'b', true);
  assert.deepEqual(con, ['a', 'b']);
  assert.deepEqual(base, ['a'], 'l\'elenco passato non cambia');
  assert.deepEqual(conPreferito(con, 'b', true), ['a', 'b'], 'due tocchi di «aggiungi» non duplicano');
  assert.deepEqual(conPreferito(con, 'a', false), ['b']);
  assert.deepEqual(preferitiValidi(['x', 'x', 3, '', null, 'y']), ['x', 'y'], 'dati sporchi nelle impostazioni non rompono nulla');
  assert.deepEqual(preferitiValidi(undefined), []);
});

test('preferiti: restano salvati, entrano nel backup e si ripristinano', async () => {
  const repo = mk();
  assert.deepEqual((await repo.getSettings()).preferiti, [], 'all\'inizio nessun preferito');
  await repo.setPreferito('back_squat', true);
  await Promise.all([repo.setPreferito('goblet_squat', true), repo.setPreferito('back_squat', true)]); // tocchi vicini: nessuna perdita
  assert.deepEqual((await repo.getSettings()).preferiti.sort(), ['back_squat', 'goblet_squat']);
  await repo.setPreferito('goblet_squat', false);
  const backup = await repo.exportBackup();
  const nuovo = mk();
  await nuovo.importBackup(JSON.parse(JSON.stringify(backup)));
  assert.deepEqual((await nuovo.getSettings()).preferiti, ['back_squat'], 'dopo il ripristino la stella c\'è ancora');
});

test('preferiti: un backup senza l\'elenco (versioni precedenti) funziona e parte vuoto', async () => {
  const repo = mk();
  await repo.saveSettings({ theme: 'chiaro' });
  const b = await repo.exportBackup();
  const kv = b.stores?.kv || b.data?.kv || b.kv;
  assert.ok(kv, 'il backup contiene le impostazioni');
  const nuovo = mk();
  await nuovo.importBackup(JSON.parse(JSON.stringify(b)));
  assert.deepEqual((await nuovo.getSettings()).preferiti, []);
});

// ---------------------------------------------------------------- recenti
const seduta = (id, date, ids, extra = {}) => ({ ...emptyWorkout({ date, name: id }, NOW), id, status: 'completata', entries: ids.map((x) => ({ ...newEntry(CATALOGO_MAP.get(x), null, NOW), sets: [newSet({ done: true, reps: 5, load: 40 }, NOW)] })), ...extra });

test('recenti: dal più recente, senza duplicati, solo esercizi davvero usati', () => {
  const ws = [
    seduta('w1', '2026-11-01', ['back_squat', 'goblet_squat']),
    seduta('w2', '2026-11-10', ['back_squat', 'side_plank']),
    seduta('w3', '2026-11-15', ['goblet_squat'], { status: 'annullata' }), // annullata: non conta
  ];
  assert.deepEqual(esercizioRecenti(ws), ['side_plank', 'back_squat', 'goblet_squat']);
  ws[1].entries[1].skipped = true;
  assert.ok(!esercizioRecenti(ws).includes('side_plank'), 'un esercizio saltato non è «usato»');
  ws[0].entries[0].sets = [];
  assert.deepEqual(esercizioRecenti([ws[0]]), ['goblet_squat'], 'senza serie non è stato usato');
});

test('recenti: massimo circa 12 elementi', () => {
  const ids = CATALOGO.slice(0, 30).map((e) => e.id);
  const ws = ids.map((id, i) => seduta(`w${i}`, `2026-10-${String(i + 1).padStart(2, '0')}`, [id]));
  const r = esercizioRecenti(ws);
  assert.equal(r.length, LIMITE_RECENTI);
  assert.equal(new Set(r).size, r.length);
});

// ---------------------------------------------------------------- attrezzatura e filtri
test('attrezzatura: profilo vuoto o esercizio non giudicabile non escludono mai nulla', () => {
  const ex = (equipment) => ({ equipment });
  assert.equal(statoAttrezzatura(ex(['bilanciere']), []), 'sconosciuta', 'profilo senza attrezzatura indicata');
  assert.equal(statoAttrezzatura(ex(['corpo-libero']), ['manubri']), 'completa');
  assert.equal(statoAttrezzatura(ex(['manubri', 'corpo-libero']), ['manubri']), 'completa', 'basta il corpo libero');
  assert.equal(statoAttrezzatura(ex(['manubri', 'panca']), ['manubri']), 'parziale');
  assert.equal(statoAttrezzatura(ex(['bilanciere', 'rack']), ['manubri']), 'manca');
  assert.equal(statoAttrezzatura(ex(['attrezzo-che-non-esiste']), ['manubri']), 'sconosciuta', 'dato incompleto: non si esclude');
  assert.equal(statoAttrezzatura(ex([]), ['manubri']), 'completa');
});

test('filtri: l\'attrezzatura nasconde solo ciò che manca del tutto e dice quanti ne ha nascosti', () => {
  const profilo = ['manubri'];
  const base = applicaFiltri(CATALOGO, { ...FILTRI_VUOTI }, { profilo });
  assert.equal(base.items.length, CATALOGO.length, 'senza il filtro nessuno sparisce');
  const f = applicaFiltri(CATALOGO, { ...FILTRI_VUOTI, attrezzatura: true }, { profilo });
  assert.ok(f.nascostiAttrezzatura > 0 && f.items.length + f.nascostiAttrezzatura === CATALOGO.length);
  assert.ok(f.items.every((e) => statoAttrezzatura(e, profilo) !== 'manca'));
  const senza = applicaFiltri(CATALOGO, { ...FILTRI_VUOTI, attrezzatura: true }, { profilo: [] });
  assert.equal(senza.items.length, CATALOGO.length, 'profilo vuoto: il filtro non esclude nulla');
});

test('filtri: viste preferiti e recenti, ricerca e filtri attivi azzerabili', () => {
  const r = applicaFiltri(CATALOGO, { ...FILTRI_VUOTI, vista: 'preferiti' }, { preferiti: ['back_squat', 'inesistente'] });
  assert.deepEqual(r.items.map((e) => e.id), ['back_squat']);
  const rec = applicaFiltri(CATALOGO, { ...FILTRI_VUOTI, vista: 'recenti' }, { recenti: ['goblet_squat', 'back_squat'] });
  assert.deepEqual(rec.items.map((e) => e.id), ['goblet_squat', 'back_squat'], 'l\'ordine dei recenti è quello d\'uso');
  assert.ok(applicaFiltri(CATALOGO, { ...FILTRI_VUOTI, query: 'schiena' }, {}).items.length > 0, 'la ricerca per muscolo resta');
  const cerca = applicaFiltri(CATALOGO, { ...FILTRI_VUOTI, vista: 'recenti', query: 'goblet' }, { recenti: ['back_squat'] });
  assert.ok(cerca.items.some((e) => e.id === 'goblet_squat'), 'cercando per nome si trova anche ciò che non è tra i recenti');
  const f = { ...FILTRI_VUOTI, ambito: 'ultimate', gruppo: 'gambe', categoria: 'forza', attrezzatura: true };
  const att = filtriAttivi(f, { profilo: ['manubri'] });
  assert.deepEqual(att.map((a) => a.chiave), ['ambito', 'gruppo', 'categoria', 'attrezzatura']);
  assert.deepEqual(filtriAttivi({ ...FILTRI_VUOTI, attrezzatura: true }, { profilo: [] }), [], 'il filtro attrezzatura senza profilo non risulta attivo');
});

// ---------------------------------------------------------------- riscaldamento
test('riscaldamento: possibile con carico e nella forza, mai in mobilità, pliometria, potenza o esercizi saltati', () => {
  const sq = CATALOGO_MAP.get('back_squat');
  assert.ok(riscaldamentoPossibile(newEntry(sq, null, NOW), sq));
  const mob = CATALOGO.find((e) => e.categoria === 'mobilita');
  assert.ok(mob && !riscaldamentoPossibile(newEntry(mob, null, NOW), mob));
  const plio = CATALOGO.find((e) => e.categoria === 'pliometria');
  assert.ok(plio && !riscaldamentoPossibile(newEntry(plio, null, NOW), plio));
  const pot = CATALOGO.find((e) => e.categoria === 'potenza');
  assert.ok(pot && !riscaldamentoPossibile(newEntry(pot, null, NOW), pot));
  const tempo = CATALOGO.find((e) => e.measure === 'time' && ['forza', 'core', 'prevenzione'].includes(e.categoria));
  assert.ok(tempo, 'esiste un esercizio a tempo');
  assert.ok(riscaldamentoPossibile(newEntry(tempo, null, NOW), tempo), 'a tempo: una serie più breve');
  const saltato = { ...newEntry(sq, null, NOW), skipped: true };
  assert.ok(!riscaldamentoPossibile(saltato, sq));
});

test('riscaldamento a tempo: non conta nel volume, nei record, nei conteggi né nella cronologia', () => {
  const ex = CATALOGO.find((e) => e.measure === 'time' && e.categoria === 'core');
  let e = { ...newEntry(ex, { sets: 2, durationMin: 30, durationMax: 45 }, NOW), sets: [newSet({ done: true, durationSec: 40 }, NOW), newSet({ done: true, durationSec: 40 }, NOW)] };
  const prima = { vol: volumeSvolto([{ ...emptyWorkout({ date: '2026-11-10' }, NOW), status: 'completata', entries: [e] }], new Map([[ex.id, ex]]), '2026-11-10', '2026-11-10'), ser: conteggioSerie(e) };
  e = addRiscaldamento(e, { durationSec: 90 }, NOW).entry; // 90 s «di riscaldamento»: se contasse, sarebbe il massimo
  e.sets.find((s) => s.warmup).done = true;
  const w = { ...emptyWorkout({ date: '2026-11-10' }, NOW), status: 'completata', entries: [e] };
  const dopo = { vol: volumeSvolto([w], new Map([[ex.id, ex]]), '2026-11-10', '2026-11-10'), ser: conteggioSerie(e) };
  assert.equal(dopo.vol.serie, prima.vol.serie, 'volume invariato');
  assert.deepEqual(dopo.ser, prima.ser, 'serie fatte e previste invariate');
  assert.equal(exerciseHistory([w], ex.id)[0].maxDuration, 40, 'il record di durata non prende il riscaldamento');
  assert.equal(workoutSummary(w).sets, 2);
  assert.equal(unitaSerie(e).filter((u) => u.warmup).length, 1);
});

// ---------------------------------------------------------------- confronto tra periodi
const sedutaConCarico = (date, kg, reps = 5, serie = 3, id = 'back_squat') => {
  const ex = CATALOGO_MAP.get(id);
  return { ...emptyWorkout({ date, name: 'S' }, NOW), id: `w-${date}-${id}`, status: 'completata', sessionRpe: 7, durationMin: 60,
    entries: [{ ...newEntry(ex, { sets: serie }, NOW), sets: Array.from({ length: serie }, () => newSet({ done: true, load: kg, reps, rpe: 7 }, NOW)) }] };
};

test('confronto: periodi predefiniti contigui e della stessa lunghezza; validazione delle date a scelta', () => {
  const { a, b } = periodiPredefiniti('2026-11-24', 8);
  assert.equal(giorniDelPeriodo(a), 56);
  assert.equal(giorniDelPeriodo(b), 56);
  assert.equal(b.to, '2026-11-24');
  assert.equal(a.to, '2026-09-29');
  assert.equal(b.from, '2026-09-30', 'nessun giorno in comune e nessun buco');
  assert.equal(validaPeriodi(a, b), null);
  assert.match(validaPeriodi({ from: '2026-01-10', to: '2026-01-01' }, b), /prima/);
  assert.match(validaPeriodi({ from: '2026-09-01', to: '2026-10-15' }, b), /sovrappor/);
  assert.match(validaPeriodi({ from: '', to: '' }, b), /date/);
});

test('confronto: differenze assolute e percentuali, carichi dello stesso esercizio, senza conclusioni di causa', () => {
  const { a, b } = periodiPredefiniti('2026-11-24', 8);
  // 12 ripetizioni: oltre 10 non c'è stima del massimale, quindi la metrica è il carico scritto
  const ws = [sedutaConCarico('2026-08-20', 80, 12), sedutaConCarico('2026-09-10', 80, 12), sedutaConCarico('2026-10-10', 90, 12), sedutaConCarico('2026-11-10', 100, 12), sedutaConCarico('2026-11-15', 100, 12)];
  const r = confrontaBlocchi({ workouts: ws, exercises: CATALOGO, a, b });
  assert.equal(r.nA, 2); assert.equal(r.nB, 3);
  const sedute = r.gruppi.find((g) => g.id === 'allenamenti').righe.find((x) => x.id === 'sedute');
  assert.deepEqual([sedute.a, sedute.b, sedute.delta], [2, 3, 1]);
  assert.equal(sedute.pct, null, 'sui conteggi non si calcola la percentuale');
  const serie = r.gruppi.find((g) => g.id === 'volume').righe.find((x) => x.id === 'serie');
  assert.deepEqual([serie.a, serie.b, serie.delta, serie.pct], [6, 9, 3, 50]);
  const es = r.gruppi.find((g) => g.id === 'esercizi').righe.find((x) => x.id === 'es-back_squat');
  assert.equal(es.a, 80); assert.equal(es.b, 100); assert.equal(es.pct, 25);
  assert.equal(es.metrica, 'carico', 'si confronta sempre la stessa metrica');
  const testo = JSON.stringify(r);
  assert.ok(!/perché ha|a causa|grazie a/i.test(testo), 'nessuna spiegazione causale');
});

test('confronto: dati mancanti, periodo vuoto e lunghezze diverse sono dichiarati, mai riempiti', () => {
  const a = { from: '2026-09-01', to: '2026-09-14' }; // 14 giorni
  const b = { from: '2026-10-01', to: '2026-10-28' }; // 28 giorni
  const ws = [sedutaConCarico('2026-10-05', 60), sedutaConCarico('2026-10-20', 62)];
  const r = confrontaBlocchi({ workouts: ws, exercises: CATALOGO, a, b });
  assert.ok(r.avvisi.some((x) => /Nel periodo A non ci sono sedute/.test(x)));
  assert.ok(r.avvisi.some((x) => /lunghezze diverse/.test(x)), 'i totali diventano «a settimana»');
  const freq = r.gruppi[0].righe.find((x) => x.id === 'frequenza');
  assert.deepEqual([freq.a, freq.b], [0, 0.5], '2 sedute in 28 giorni = 0,5 a settimana; 0 in 14 giorni = 0');
  const es = r.gruppi.find((g) => g.id === 'esercizi');
  assert.equal(es.righe.length, 0, 'un esercizio presente in un solo periodo non si confronta');
  assert.match(es.nota, /in un solo periodo/);
  const vuoto = confrontaBlocchi({ workouts: [], exercises: CATALOGO, a, b });
  assert.ok(vuoto.avvisi.some((x) => /nessuno dei due periodi/.test(x)));
});

test('confronto: carico stesso esercizio — carico contro ripetizioni non si mescolano', () => {
  const { a, b } = periodiPredefiniti('2026-11-24', 4);
  const pull = CATALOGO_MAP.get('push_up') || CATALOGO.find((e) => e.measure === 'reps' && e.categoria === 'forza');
  const s = (date, reps) => ({ ...emptyWorkout({ date, name: 'S' }, NOW), id: `w-${date}`, status: 'completata', entries: [{ ...newEntry(pull, { sets: 3 }, NOW), sets: [newSet({ done: true, reps, load: 0 }, NOW)] }] });
  const r = confrontaBlocchi({ workouts: [s('2026-10-05', 10), s('2026-11-15', 14)], exercises: CATALOGO, a, b });
  const riga = r.gruppi.find((g) => g.id === 'esercizi').righe[0];
  assert.equal(riga.metrica, 'rip');
  assert.deepEqual([riga.a, riga.b], [10, 14]);
});

test('confronto: test atletici — stesso protocollo si confronta, protocolli diversi no, un solo periodo no', () => {
  const { a, b } = periodiPredefiniti('2026-11-24', 8);
  const types = allTestTypes([]);
  const cmj = types.find((t) => t.id === 'cmj');
  const t = (id, date, value, protocol = 'tappetino') => ({ id, typeId: 'cmj', date, value, protocol, side: null, exerciseId: null, reps: null, createdAt: `${date}T08:00:00Z`, deletedAt: null });
  let r = confrontaBlocchi({ workouts: [], tests: [t('1', '2026-08-30', 30), t('2', '2026-11-10', 34)], testTypes: types, a, b });
  let riga = r.gruppi.find((g) => g.id === 'test').righe[0];
  assert.equal(riga.stato, 'ok'); assert.equal(riga.esito, 'migliorato');
  assert.equal(cmj.better, 'higher');
  r = confrontaBlocchi({ workouts: [], tests: [t('1', '2026-08-30', 30, 'tappetino'), t('2', '2026-11-10', 34, 'app sul telefono')], testTypes: types, a, b });
  riga = r.gruppi.find((g) => g.id === 'test').righe[0];
  assert.equal(riga.stato, 'non-confrontabile'); assert.match(riga.nota, /Protocolli diversi/);
  assert.equal(riga.esito, undefined, 'niente «migliorato» tra protocolli diversi');
  r = confrontaBlocchi({ workouts: [], tests: [t('2', '2026-11-10', 34)], testTypes: types, a, b });
  riga = r.gruppi.find((g) => g.id === 'test').righe[0];
  assert.equal(riga.stato, 'non-confrontabile'); assert.match(riga.nota, /solo nel periodo B/);
  r = confrontaBlocchi({ workouts: [], tests: [t('1', '2026-08-30', 30), t('2', '2026-11-10', 30.1)], testTypes: types, a, b });
  assert.equal(r.gruppi.find((g) => g.id === 'test').righe[0].esito, 'stabile', 'sotto la soglia di variabilità del test: stabile');
});

// ---------------------------------------------------------------- struttura delle schermate
const leggi = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('Oggi: nessuna duplicazione delle azioni di aggiunta e ordine delle sezioni', () => {
  const oggi = leggi('js/ui/oggi.js');
  assert.ok(!/section\('Registra'/.test(oggi), 'la griglia «Registra» duplicava il «+» in alto');
  assert.match(oggi, /menuAggiungi\(ctx, today\)/, 'una sola funzione per tutte le azioni di aggiunta');
  assert.ok(!/async function (aggiungi|occMenu)\b/.test(oggi), 'i menu stanno in azioni.js, condivisi con il calendario');
  // 0.48.0: un solo suggerimento, subito sotto la seduta (gli altri dietro un tocco)
  const ordine = ['heroOggi(', 'root.append(postoSuggerimento)', 'recoveryToday(', "'Questa settimana'"].map((k) => oggi.indexOf(k, oggi.indexOf('export async function view')));
  assert.ok(ordine.every((x) => x > 0), 'tutte le sezioni ci sono');
  assert.deepEqual([...ordine].sort((a, b) => a - b), ordine, 'seduta di oggi, suggerimento, sensazioni di oggi (0.58.0: riguardano oggi, stanno con il resto di oggi), settimana');
  // 0.34.0: Oggi non ripete il Calendario («Attività recenti» e «Prossimi appuntamenti» stanno altrove: «In arrivo» è nel Calendario)
  const vista = oggi.slice(oggi.indexOf('export async function view'));
  assert.ok(!/'Attività recenti'|'Prossimi appuntamenti'|rings\(/.test(vista), 'Oggi è corta: niente elenchi che ripetono il Calendario né anelli');
  assert.match(leggi('js/ui/calendario.js'), /sezioneInArrivo\(/, '«In arrivo» sta nel Calendario');
});

test('Test atletici: un solo comando «Registra un risultato» nell\'elenco', () => {
  const t = leggi('js/ui/testatletici.js');
  const elenco = t.slice(t.indexOf('export async function elenco'), t.indexOf('export async function serie'));
  assert.equal((elenco.match(/'Registra un risultato'/g) || []).length, 1);
  assert.ok(!/label: 'Registra un risultato'/.test(elenco), 'niente «+» in alto che fa la stessa cosa');
});

test('Editor schede: i comandi di spostamento si disattivano ai bordi', () => {
  const s = leggi('js/ui/schede.js');
  assert.match(s, /si > 0 \? \{ label: 'Sposta su'/, 'il menu della seduta non offre «Sposta su» alla prima');
  assert.match(s, /si < draft\.sessions\.length - 1 \? \{ label: 'Sposta giù'/, 'né «Sposta giù» all\'ultima');
  assert.match(s, /'Sposta su', disabled: ei === 0/);
  assert.match(s, /'Sposta giù', disabled: ei === sess\.exercises\.length - 1/);
  assert.match(leggi('css/app.css'), /\.iconbtn\[disabled\] \{ opacity/);
});

test('Progressi: la valutazione «atleta migliore» e il confronto tra periodi sono nella pagina principale', () => {
  const p = leggi('js/ui/progressi.js');
  assert.match(p, /cardAtleta\(ctx, data\)/);
  assert.match(p, /#\/progressi\/confronto/);
  assert.match(leggi('js/main.js'), /'progressi\/confronto', confronto\.view/);
});

test('Selettore e catalogo usano lo stesso componente con preferiti, recenti e filtri', () => {
  const e = leggi('js/ui/esercizi.js'); const c = leggi('js/ui/comuni.js'); const el = leggi('js/ui/elencoEsercizi.js');
  assert.match(e, /elencoEsercizi\(\{/);
  assert.ok(!/export function pickExercise/.test(c), 'un solo selettore, nel componente condiviso');
  assert.match(el, /export function pickExercise/);
  assert.match(el, /'Quali esercizi vedere'/);
  assert.match(el, /aria-pressed/);
});
