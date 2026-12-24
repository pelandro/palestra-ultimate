// Nuovo motore delle schede (0.53): scelta degli esercizi per funzione e direzione, copertura dei muscoli, confronto tra
// strutture, esercizi obiettivo, 5 e 6 sedute solo con costanza dimostrata.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { generaBozza, POSTI, alternativePosto, sostituisciInBozza } from '../public/js/core/generatore.js';
import { controlliProgramma } from '../public/js/core/qualitaProgramma.js';
import { DIREZIONI, direzioneDi, funzioneDi, ORDINE_CURATO } from '../public/js/core/identita.js';
import { STRUTTURE } from '../public/js/core/strutture.js';
import { volumeSostenuto } from '../public/js/core/sostenuto.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { addDays } from '../public/js/core/dates.js';
import { p } from '../public/js/core/parametri.js';
import { PROFILI } from './aiuti/profili.js';

const bozza = (profilo, opzioni = {}, misure = {}, esercizi = CATALOGO) => generaBozza({ profilo, esercizi, opzioni, misure });
const ids = (r) => r.draft.sessions.map((s) => s.exercises.map((pe) => `${pe.exerciseId}×${pe.sets}`).join(', '));
const tutti = (r) => r.draft.sessions.flatMap((s) => s.exercises);
const inverti = (s) => [...s.toLowerCase()].map((c) => (/[a-z]/.test(c) ? String.fromCharCode(219 - c.charCodeAt(0)) : c)).join('');

test('il nome non decide mai: stessi esercizi con altri nomi danno la stessa scheda, su tutti i profili', () => {
  const altriNomi = CATALOGO.map((e) => ({ ...e, name: inverti(e.name) }));
  for (const [nome, profilo] of Object.entries(PROFILI)) assert.deepEqual(ids(bozza(profilo, {}, {}, altriNomi)), ids(bozza(profilo)), nome);
});

test('l\'ordine in cui arrivano gli esercizi non decide', () => {
  for (const [nome, profilo] of Object.entries(PROFILI)) assert.deepEqual(ids(bozza(profilo, {}, {}, [...CATALOGO].reverse())), ids(bozza(profilo)), nome);
});

test('identità: ogni spinta e tirata del catalogo ha una direzione, gli elenchi curati esistono nel catalogo e nel posto', () => {
  for (const e of CATALOGO.filter((x) => x.categoria === 'forza' && ['push', 'pull'].includes(x.pattern) && x.id !== 'shrug')) {
    assert.ok(direzioneDi(e) in DIREZIONI, `${e.id}: direzione mancante`);
  }
  for (const [posto, lista] of Object.entries(ORDINE_CURATO)) {
    assert.ok(POSTI[posto], `posto sconosciuto: ${posto}`);
    assert.equal(new Set(lista).size, lista.length, `${posto}: doppioni`);
    for (const id of lista) assert.ok(CATALOGO_MAP.get(id) && POSTI[posto].filtro(CATALOGO_MAP.get(id)), `${posto}: ${id} non adatto`);
  }
  assert.equal(funzioneDi(CATALOGO_MAP.get('db_pullover')), 'rifinitura');
  // un esercizio personale senza attributi resta usabile
  assert.equal(direzioneDi({ id: 'mio', pattern: 'push', gruppo: 'petto' }), 'spinta-orizzontale');
  assert.equal(direzioneDi({ id: 'mio', pattern: 'pull', gruppo: 'schiena' }), null);
});

test('un esercizio di rifinitura non occupa mai il posto di una spinta o tirata, se c\'è di meglio', () => {
  for (const [nome, profilo] of Object.entries(PROFILI)) {
    const r = bozza(profilo);
    for (const pe of tutti(r)) if (/^(spinta|tirata)/.test(r.meta.posti[pe.id])) assert.notEqual(funzioneDi(CATALOGO_MAP.get(pe.exerciseId)), 'rifinitura', `${nome}: ${pe.exerciseId}`);
  }
});

test('copertura: nessun muscolo dell\'obiettivo sotto metà del riferimento senza un avviso', () => {
  for (const [nome, profilo] of Object.entries(PROFILI)) {
    const r = bozza(profilo);
    const scoperti = r.volume.filter((v) => v.previsto < v.obiettivo * p('qualita.coperturaPct') / 100);
    const avviso = r.controlli.find((c) => c.id.startsWith('copertura-muscoli'));
    assert.equal(!!avviso, scoperti.length > 0, `${nome}: ${scoperti.map((v) => `${v.nome} ${v.previsto}/${v.obiettivo}`).join(', ')}`);
    for (const v of scoperti) assert.ok(avviso.testo.toLowerCase().includes(v.nome.toLowerCase()), `${nome}: ${v.nome} non nominato`);
  }
});

test('massa, 3 sedute da 60 minuti: petto e ischiocrurali coperti e il tempo che non basta è dichiarato', () => {
  const r = bozza(PROFILI['massa in stallo']);
  const v = new Map(r.volume.map((x) => [x.muscolo, x]));
  for (const m of ['petto', 'ischiocrurali', 'dorsali']) assert.ok(v.get(m).previsto >= v.get(m).obiettivo / 2, `${m}: ${v.get(m).previsto}/${v.get(m).obiettivo}`);
  assert.ok(tutti(r).some((pe) => direzioneDi(CATALOGO_MAP.get(pe.exerciseId)) === 'spinta-orizzontale'), 'almeno una panca');
  for (const s of r.draft.sessions) assert.ok(durataSeduta(s, CATALOGO_MAP).minuti <= 60);
  if (r.volume.some((x) => x.mancano > 0)) assert.ok(r.controlli.some((c) => c.id === 'obiettivo-tempo'), 'il limite di tempo si dichiara');
  assert.equal(r.sintesi.length, 3, 'perché la struttura, che cosa riceve più lavoro, a che cosa si rinuncia');
});

test('controllo di copertura anche sulle schede scritte a mano, e mai senza un obiettivo dichiarato', () => {
  const version = { sessions: [{ id: 'a', name: 'A', weekdays: [], exercises: [{ id: '1', exerciseId: 'back_squat', sets: 4, repsMin: 6, repsMax: 8 }] }] };
  const ha = (profile) => controlliProgramma({ version, exMap: CATALOGO_MAP, profile }).some((c) => c.id.startsWith('copertura-muscoli'));
  assert.equal(ha(PROFILI['massa in stallo']), true);
  assert.equal(ha({}), false);
});

test('strutture: più modi di distribuire il lavoro, una scelta con il perché e al massimo due alternative', () => {
  for (const s of STRUTTURE) for (const g of [...s.giorni, ...(s.giorniMassa || [])]) for (const x of g) assert.ok(POSTI[x], `${s.id}: ${x}`);
  const r = bozza(PROFILI['massa in stallo']);
  assert.ok(r.struttura.nome && r.struttura.perche);
  assert.ok(r.alternative.length >= 1 && r.alternative.length <= p('motore.struttureAlternative'));
  const altra = bozza(PROFILI['massa in stallo'], { struttura: r.alternative[0].id });
  assert.equal(altra.struttura.id, r.alternative[0].id);
  assert.notDeepEqual(ids(altra), ids(r));
  assert.ok(altra.alternative.some((x) => x.id === r.struttura.id), 'si può tornare alla prima');
  for (const a of r.alternative) assert.ok(a.differenza.length > 10, 'ogni alternativa dice che cosa cambia');
});

test('5 e 6 sedute solo con 4 a settimana già sostenute con costanza e con esperienza', () => {
  const senza = bozza(PROFILI.avanzato);
  assert.equal(senza.draft.sessions.length, 4);
  assert.ok(senza.contesto.some((d) => d.chiave === 'sedute' && /5/.test(String(d.valore)) && /4/.test(String(d.valore))), 'si dice che ne aveva chieste 5');
  const misure = { sostenuto: { settimane: 4, sedute: 4, muscoli: {} } };
  assert.equal(bozza(PROFILI.avanzato, {}, misure).draft.sessions.length, 5);
  assert.equal(bozza({ ...PROFILI.avanzato, giorniSettimana: 6 }, {}, misure).draft.sessions.length, 6);
  assert.equal(bozza({ ...PROFILI.avanzato, esperienzaPalestra: 'Nessuna o quasi' }, {}, misure).draft.sessions.length, 4);
  assert.equal(bozza({ ...PROFILI.ultimate, giorniSettimana: 6 }, {}, misure).draft.sessions.length, 4, 'con il campo restano 4');
});

test('esercizi obiettivo: entrano in 2 sedute, come primo lavoro di forza, e si dichiarano se manca l\'attrezzo', () => {
  const profilo = { ...PROFILI.avanzato, eserciziObiettivo: ['barbell_bench_press'] };
  const r = bozza(profilo);
  const con = r.draft.sessions.filter((s) => s.exercises.some((pe) => pe.exerciseId === 'barbell_bench_press'));
  assert.ok(con.length >= p('dose.forzaEsposizioni'), `${con.length} sedute`);
  for (const s of con) {
    const forza = s.exercises.filter((pe) => CATALOGO_MAP.get(pe.exerciseId).categoria === 'forza');
    assert.equal(forza[0].exerciseId, 'barbell_bench_press', s.name);
    assert.equal(s.exercises.find((pe) => pe.exerciseId === 'barbell_bench_press').ruolo, 'principale');
  }
  const senza = bozza({ ...profilo, attrezzatura: ['manubri', 'corpo-libero'] });
  assert.ok(!tutti(senza).some((pe) => pe.exerciseId === 'barbell_bench_press'));
  assert.ok(senza.spiegazione.some((t) => /Panca piana.*attrezzatura/i.test(t)));
});

// ---- volume sostenuto: ciò che si è fatto davvero nelle ultime settimane
const oggi = '2026-06-29'; // lunedì
const seduta = (date, serie, exerciseId = 'barbell_bench_press') => ({ id: `w${date}${exerciseId}`, date, startedAt: `${date}T10:00:00Z`, status: 'completata', entries: [{ exerciseId, measure: 'kg_reps', laterality: 'bilaterale', sets: Array.from({ length: serie }, (_, i) => ({ id: `${date}${i}`, done: true, load: 60, reps: 8 })) }] });

test('volume sostenuto: mediana delle ultime settimane complete, una settimana anomala non lo sposta', () => {
  const settimane = [4, 4, 12, 4].map((serie, i) => seduta(addDays(oggi, -7 * (4 - i)), serie));
  const v = volumeSostenuto(settimane, CATALOGO_MAP, oggi);
  assert.equal(v.muscoli.petto, 4);
  assert.equal(v.settimane, 4);
  assert.equal(volumeSostenuto(settimane.slice(0, 1), CATALOGO_MAP, oggi), null, 'con poche settimane non si conclude');
  assert.equal(volumeSostenuto([...settimane, seduta(oggi, 20)], CATALOGO_MAP, oggi).muscoli.petto, 4, 'la settimana in corso non conta');
});

test('si riparte dal volume sostenuto: il riferimento non salta di colpo, e si dice', () => {
  const misure = { sostenuto: { settimane: 4, sedute: 3, muscoli: { petto: 6, dorsali: 6, quadricipiti: 6, glutei: 6, ischiocrurali: 5, spalle: 6, bicipiti: 5, tricipiti: 5 } } };
  const r = bozza(PROFILI['massa in stallo'], {}, misure);
  const petto = r.volume.find((v) => v.muscolo === 'petto');
  assert.ok(petto.obiettivo < 14 && petto.obiettivo >= 6, `${petto.obiettivo}`);
  assert.match(petto.perche, /abituale/);
  // e il controllo segnala un muscolo molto sopra l'abituale, solo con dati
  const alta = { sessions: [{ id: 'a', name: 'A', weekdays: [], exercises: [{ id: '1', exerciseId: 'barbell_bench_press', sets: 5 }, { id: '2', exerciseId: 'db_bench_press', sets: 5 }, { id: '3', exerciseId: 'cable_fly', sets: 5 }] }] };
  const id = (x) => controlliProgramma({ version: alta, exMap: CATALOGO_MAP, profile: {}, ...x }).map((c) => c.id);
  assert.ok(id({ sostenuto: misure.sostenuto }).some((x) => x.startsWith('volume-abituale')));
  assert.ok(!id({}).some((x) => x.startsWith('volume-abituale')));
});

test('nuovi controlli: esercizi quasi uguali e stesso distretto in giorni consecutivi, troppi aumenti insieme', () => {
  const pe = (id, sets) => ({ id: `${id}${sets}`, exerciseId: id, sets, repsMin: 6, repsMax: 10 });
  const version = { sessions: [{ id: 'a', name: 'A', weekdays: [1], exercises: [pe('barbell_bench_press', 4), pe('db_fly', 3)] }, { id: 'b', name: 'B', weekdays: [2], exercises: [pe('db_bench_press', 4), pe('cable_fly', 3)] }] };
  const c = controlliProgramma({ version, exMap: CATALOGO_MAP, profile: {} }).map((x) => x.id);
  assert.ok(c.some((x) => x.startsWith('quasi-uguali')), c.join());
  assert.ok(c.some((x) => x.startsWith('distretto-consecutivo')), c.join());
  const lontane = { sessions: version.sessions.map((s, i) => ({ ...s, weekdays: [i ? 4 : 1] })) };
  assert.ok(!controlliProgramma({ version: lontane, exMap: CATALOGO_MAP, profile: {} }).some((x) => /quasi-uguali|distretto-consecutivo/.test(x.id)));
  const piu = controlliProgramma({ version: { sessions: [...version.sessions, { ...version.sessions[0], id: 'c', name: 'C', weekdays: [5] }] }, exMap: CATALOGO_MAP, profile: {}, sostenuto: { settimane: 4, sedute: 1, muscoli: { petto: 4, dorsali: 8 }, serie: 10 } }).map((x) => x.id);
  assert.ok(piu.includes('troppi-aumenti'), piu.join());
});

test('sintesi: tre righe, aggiornate dopo una sostituzione; le scelte tra pari si dichiarano e il nome non c’entra', () => {
  const profilo = PROFILI['massa in stallo'];
  const r = generaBozza({ profilo, esercizi: CATALOGO });
  assert.equal(r.sintesi.length, 3);
  assert.ok(Object.keys(r.meta.equivalenti).length > 0, 'qualche scelta è tra pari');
  const s = r.draft.sessions.flatMap((x) => x.exercises).find((pe) => alternativePosto(r, pe.id, { profilo, esercizi: CATALOGO }).length);
  const altro = alternativePosto(r, s.id, { profilo, esercizi: CATALOGO })[0];
  const dopo = sostituisciInBozza(r, s.id, altro, { profilo, esercizi: CATALOGO });
  assert.equal(dopo.sintesi.length, 3);
  assert.equal(dopo.sintesi[0], r.sintesi[0]);
  assert.equal(dopo.meta.equivalenti[s.id], undefined, 'una scelta fatta a mano non è più «tra pari»');
});
