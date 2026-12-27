// 0.76: il corpo e il bilanciere letti da un video. Le regole (movimento/) da sole, poi le schermate che le usano. I numeri sono inventati:
// quanto sbaglia la misura vera si prova in Nucleo e nel banco della posa (docs/ANALISI_VIDEO.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOGO } from '../../../public/js/core/catalog.js';
import { misurabile } from '../../../public/js/core/velocita.js';
import { PROFILI, profiloDi, perIlTelefono } from '../movimento/profili.js';
import { elencoSoglie, s, MARGINI } from '../movimento/soglie.js';
import { movimento } from '../movimento/record.js';
import { tecnica, CHIAVI, LIMITE } from '../movimento/tecnica.js';
import { affidabilita, stato } from '../movimento/affidabilita.js';
import { nelTempo, rispettoAlSolito, fraseSolito, simili } from '../movimento/confronto.js';
import { voci } from '../pagine/movimento.js';
import { ospite } from './ospite.mjs';
import { comandi } from './robot.mjs';
import { datiDiProva } from './dati.mjs';
import { accosciata, davanti, corpo } from './riprese.mjs';

const M = new Map(CATALOGO.map((e) => [e.id, e]));
const ORA = Date.parse('2026-05-10T17:00:00Z');
const rec = (c, altro = {}, ex = 'back_squat') => movimento({ ripresa: ORA, misurata: ORA + 1, corpo: c, ...altro }, ex);
const squat = profiloDi(M.get('back_squat'));
const trova = (v, id) => v.find((x) => x.id === id);

test('profili: esistono nel catalogo, usano solo parole note, e un esercizio nuovo si aggiunge con una riga', () => {
  const punti = ['spalla', 'anca', 'polso', 'caviglia', 'ginocchio'];
  for (const [id, p] of Object.entries(PROFILI)) {
    const ex = M.get(id);
    assert.ok(ex, `${id} non è nel catalogo`);
    assert.ok(['disco', 'corpo'].includes(p.attrezzo) && p.viste.length && p.vedere && p.ripresa, id);
    assert.ok(
      p.viste.every((v) => ['lato', 'fronte'].includes(v)),
      id,
    );
    assert.ok(
      p.angoli.every((a) => MARGINI[a]),
      `${id}: angolo sconosciuto`,
    );
    assert.ok(
      p.osserva.every((o) => CHIAVI.includes(o)),
      `${id}: ${p.osserva}`,
    );
    assert.ok(punti.includes(p.guida), id);
    // il disco c'è solo dove c'è un bilanciere: senza, niente metri
    assert.equal(p.attrezzo === 'disco', misurabile(ex), `${id}: attrezzo e catalogo non coincidono`);
    if (p.sdraiato) assert.equal(p.angoli.length, 0, `${id}: da sdraiati niente angoli`);
    const t = perIlTelefono(profiloDi(ex));
    assert.equal(t.profilo.id, id);
    assert.ok(
      t.viste.every((v) => v.dice && !/undefined|null/.test(v.dice)),
      id,
    );
  }
  for (const ex of CATALOGO.filter(misurabile)) assert.ok(profiloDi(ex), `${ex.id}: con il bilanciere si misura sempre`);
  assert.equal(profiloDi(M.get('pallof_press')), null);
  assert.deepEqual(
    perIlTelefono(profiloDi(M.get('trap_bar_deadlift'))).varianti.map((v) => v.nome),
    ['Maniglie alte', 'Maniglie basse'],
  );
});

// Il telefono decodifica il profilo con i nomi di Profilo.swift: un nome diverso qui farebbe sparire l'analisi, in silenzio.
test('profili: campi, viste e angoli sono quelli che Swift conosce', () => {
  const swift = readFileSync(new URL('../../Nucleo/Sources/Nucleo/Movimento/Profilo.swift', import.meta.url), 'utf8');
  const corpo = readFileSync(new URL('../../Nucleo/Sources/Nucleo/Movimento/MisuraCorpo.swift', import.meta.url), 'utf8');
  const punti = readFileSync(new URL('../../Nucleo/Sources/Nucleo/Movimento/Punti.swift', import.meta.url), 'utf8');
  const casi = (testo, nome) => {
    const dentro = testo.split(new RegExp(`enum ${nome}[^{]*\\{`))[1].split(/\n\s*\/\/\/ Le articolazioni|\n\s*\}|\}\n/)[0];
    return [...dentro.matchAll(/^\s*case ([^\n}]+)/gm)]
      .flatMap((m) => m[1].split(',').map((x) => x.trim()))
      .concat([...(testo.match(new RegExp(`enum ${nome}[^\\n]*\\{ case ([^}]+)\\}`))?.[1] || '').split(',')].map((x) => x.trim()).filter(Boolean));
  };
  const tipo = swift.split('struct Profilo')[1];
  const campi = [...tipo.matchAll(/^ {4}public var (\w+): ([^\n]+)$/gm)].map((m) => [m[1], m[2].endsWith('?')]);
  assert.ok(campi.length > 8);
  const viste = casi(swift, 'Vista');
  const angoli = casi(swift, 'Angolo');
  assert.deepEqual(angoli.toSorted(), Object.keys(MARGINI).toSorted(), 'ogni angolo ha il suo margine');
  for (const id of Object.keys(PROFILI)) {
    const t = perIlTelefono(profiloDi(M.get(id))).profilo;
    for (const k of Object.keys(t))
      assert.ok(
        campi.some(([n]) => n === k),
        `${id}: «${k}» non c'è in Profilo.swift`,
      );
    for (const [k, facoltativo] of campi) assert.ok(facoltativo || t[k] !== undefined, `${id}: manca «${k}», che Swift pretende`);
    for (const v of t.viste) assert.ok(viste.includes(v), `${id}: vista ${v}`);
    for (const a of t.angoli) assert.ok(angoli.includes(a), `${id}: angolo ${a}`);
    assert.ok(['disco', 'corpo'].includes(t.attrezzo));
    assert.ok(t.gamba === undefined || t.gamba === 'davanti');
    assert.ok(punti.includes(`${t.guida}S`), `${id}: punto guida ${t.guida}`);
  }
  // e al contrario: ogni difetto che Swift può segnalare ha il suo rimedio
  const difetti = casi(corpo, 'Difetto');
  assert.ok(difetti.length > 6);
  const v = (d) => rec(corpo_(d));
  const corpo_ = (d) => ({
    metodo: 1,
    profilo: 'back_squat',
    stimatore: 'vision',
    vista: 'lato',
    apertura: 0.1,
    fps: 30,
    copertura: 1,
    difetti: [d],
    ripetizioni: [accosciata()],
  });
  for (const d of difetti) assert.deepEqual(v(d).difetti, [d], `il motore non conosce il difetto ${d}`);
});

test('soglie e margini: ognuno con la sua origine e descritto in docs/ANALISI_VIDEO.md', () => {
  const doc = readFileSync(new URL('../../../docs/ANALISI_VIDEO.md', import.meta.url), 'utf8');
  for (const x of elencoSoglie()) {
    assert.ok(['studio', 'banco', 'scelta'].includes(x.origine) && x.nota, x.chiave);
    const riga = doc.split('\n').find((l) => l.includes(`\`${x.chiave}\``));
    assert.ok(riga, `manca nel documento: ${x.chiave}`);
    assert.ok(riga.includes(String(x.valore).replace('.', ',')), `${x.chiave}: il documento dice un altro valore (${riga})`);
  }
  for (const f of ['tecnica', 'affidabilita', 'confronto', 'profili']) {
    const testo = readFileSync(new URL(`../movimento/${f}.js`, import.meta.url), 'utf8').replace(/\/\/.*/g, '');
    assert.ok(!/[<>]=?\s*-?(\d*[.,])?[2-9]\d*\b/.test(testo.replace(/length\s*[<>]=?\s*\d|\* 3 <|\* 2\)/g, '')), `${f}.js: una soglia scritta nel codice`);
  }
});

test('record: solo valori possibili, niente punti del corpo né immagini', () => {
  const v = rec(
    corpo([accosciata(), { ...accosciata({ i: 1 }), angoli: { ginocchio: { massimo: 900, minimo: 5 }, ali: { massimo: 3 } } }], {
      scheletro: [[1, 2]],
      difetti: ['altri', 'boh'],
    }),
    {
      kg: 80,
      variante: 'alto',
      seduta: 'w1',
      serie: 's1',
    },
  );
  assert.equal(v.id, `mov-${ORA}`);
  assert.deepEqual([v.kg, v.variante, v.workoutId, v.serie, v.vista, v.metodo], [80, 'alto', 'w1', 's1', 'lato', 1]);
  assert.deepEqual(v.ripetizioni[1].angoli, { ginocchio: { minimo: 5 } }, 'un angolo impossibile non si salva, uno sconosciuto nemmeno');
  assert.deepEqual(v.difetti, ['altri']);
  assert.ok(!JSON.stringify(v).includes('scheletro'));
  assert.equal(movimento({ ripresa: ORA }, 'back_squat'), null, 'senza corpo né bilanciere non resta niente');
  assert.equal(movimento({ ripresa: 'x', corpo: corpo([]) }, 'back_squat'), null);
  const solo = movimento({ ripresa: ORA, ripetizioni: [{ giuMedia: 0.5, lungo: 0.6 }] }, 'deadlift');
  assert.deepEqual([solo.corpo, solo.barra[0].giuMedia], [false, 0.5]);
});

test('tecnica: si confronta la serie con sé stessa, e sotto il rumore della misura non si dice niente', () => {
  const pari = tecnica(rec(corpo([0, 2, -3, 1, 4].map((coscia, i) => accosciata({ coscia, i, busto: 40 + i })))), squat);
  assert.ok(pari.length >= 3 && pari.every((x) => x.stato !== 'guarda'), JSON.stringify(pari));
  assert.match(trova(pari, 'profondita').testo, /circa parallela a terra, in tutte/);
  const stanco = tecnica(rec(corpo([0, 0, 1, 12, 18].map((coscia, i) => accosciata({ coscia, i, busto: i > 2 ? 58 : 42, primo: i > 2 ? 14 : 1 })))), squat);
  assert.deepEqual([trova(stanco, 'profondita').stato, trova(stanco, 'profondita').titolo], ['guarda', 'Scendi meno']);
  assert.match(trova(stanco, 'profondita').testo, /nelle ripetizioni 4 e 5 scendi circa 20° in meno/);
  assert.equal(trova(stanco, 'busto').stato, 'guarda');
  assert.match(trova(stanco, 'anticipo').testo, /le ginocchia si stendono prima delle anche/);
  // una sola ripetizione diversa in mezzo alla serie può essere un errore di lettura
  const strana = tecnica(rec(corpo([0, 0, 0, 20, 0].map((coscia, i) => accosciata({ coscia, i })))), squat);
  assert.equal(trova(strana, 'profondita').stato, 'regolare');
  // con una o due ripetizioni si descrive soltanto
  assert.ok(tecnica(rec(corpo([accosciata(), accosciata({ i: 1, coscia: 20 })])), squat).every((x) => ['info', 'regolare'].includes(x.stato)));
});

test('tecnica: un busto molto inclinato, uguale in tutta la serie, non è un errore', () => {
  const v = tecnica(rec(corpo([0, 1, 2, 3].map((i) => accosciata({ i, busto: 65 })))), squat);
  assert.equal(trova(v, 'busto').stato, 'regolare');
  assert.ok(v.every((x) => x.stato !== 'guarda'));
});

test('tecnica: di sbieco non si dice niente; da davanti solo spostamenti, mai gradi di valgo', () => {
  assert.deepEqual(tecnica(rec(corpo([accosciata()], { vista: 'sbieco' })), squat), []);
  const f = tecnica(
    rec(
      corpo(
        [0, 1, 2].map((i) => davanti({ i, bacino: 0.25, dentro: 0.3 })),
        { vista: 'fronte' },
      ),
    ),
    squat,
  );
  assert.deepEqual(
    f.map((x) => [x.id, x.stato]),
    [
      ['dentro', 'guarda'],
      ['bacino', 'guarda'],
    ],
  );
  assert.match(trova(f, 'bacino').testo, /verso la tua sinistra/);
  assert.match(trova(f, 'dentro').testo, /non un angolo del ginocchio/);
  const tutto = JSON.stringify([f, LIMITE]);
  assert.ok(!/valgo|infortun|diagnos|corrett[oa]|sbagliat[oa],/i.test(tutto.replace(/giusto o sbagliato/, '')), tutto);
  assert.ok(!/\d°/.test(JSON.stringify(f)));
});

test('stacchi, ponte, spinte, rematore: ognuno le sue osservazioni', () => {
  const di = (id, angoli, n = 4) =>
    tecnica(rec(corpo(Array.from({ length: n }, (_, i) => ({ ...accosciata({ i }), angoli: angoli(i) }))), {}, id), profiloDi(M.get(id)));
  const a = (partenza, arrivo, minimo, massimo, primo = 0) => ({ partenza, arrivo, minimo, massimo, primo });
  const trap = di('trap_bar_deadlift', (i) => ({
    tronco: a(40 + (i > 2 ? 14 : 0), 2, 0, 41 + (i > 2 ? 14 : 0)),
    ginocchio: a(70, 5, 3, 72),
    anca: a(80, 5 + (i === 3 ? 16 : 0), 4, 82),
  }));
  assert.equal(trova(trap, 'partenza').titolo, 'Parti in modo diverso');
  assert.match(trova(trap, 'chiusura').testo, /Nella 4ª ripetizione l'anca si ferma prima/);
  assert.equal(trova(trap, 'profondita'), undefined, 'la profondità non riguarda uno stacco');
  // con i dischi davanti all'anca la chiusura la dice il busto
  const coperta = di('trap_bar_deadlift', (i) => ({ tronco: a(45, 5 + (i === 3 ? 14 : 0), 4, 47), ginocchio: a(80, 10, 8, 82) }));
  assert.match(trova(coperta, 'chiusura').testo, /Nella 4ª ripetizione il busto resta più avanti/);
  const rdl = di('rdl', (i) => ({ tronco: a(80, 4, 2, 82), anca: a(85, 5, 4, 88), ginocchio: a(20 + 5 * i, 5, 4, 22 + 6 * i) }));
  assert.equal(trova(rdl, 'cerniera').titolo, 'Le ginocchia si piegano di più');
  const sopra = di('overhead_press', (i) => ({ tronco: a(0, 0, i > 2 ? -18 : -4, 3), gomito: a(120, 5, 4, 125) }));
  assert.equal(trova(sopra, 'inarca').titolo, 'Vai indietro con il busto');
  const rema = di('barbell_row', () => ({ tronco: a(60, 55, 54, 61), gomito: a(10, 90, 8, 95) }));
  assert.equal(trova(rema, 'fermo').stato, 'regolare');
  assert.deepEqual(
    di('barbell_bench_press', () => ({})),
    [],
    'da sdraiati il corpo non si legge',
  );
});

const barra = (altro = {}) => ({
  exerciseId: 'back_squat',
  date: '2026-05-10',
  qualita: 'buona',
  fps: 240,
  margine: 0.01,
  difetti: [],
  verticale: true,
  ripetizioni: [1, 2, 3].map(() => ({ media: 0.6, corsa: 0.55, certa: true, lato: 0.02, salita: 0.9 })),
  ...altro,
});

test('affidabilità: ogni gruppo da solo; un angolo da una fotocamera non è mai «misurato»', () => {
  const buona = affidabilita({ m: barra(), v: rec(corpo([accosciata()]), { ripetizioni: [{ accelerazione: 4 }] }), p: squat });
  assert.deepEqual(
    ['conteggio', 'velocita', 'picco', 'accelerazione', 'percorso', 'angoli', 'fronte'].map((k) => stato(buona, k)),
    ['misurata', 'misurata', 'misurata', 'stimata', 'misurata', 'stimata', 'assente'],
  );
  // il corpo coperto non rovina la velocità, e la velocità scarsa non rovina gli angoli
  const coperto = affidabilita({ m: barra(), v: rec(corpo([{ ...accosciata(), angoli: {} }], { difetti: ['coperto'] })), p: squat });
  assert.deepEqual([stato(coperto, 'velocita'), stato(coperto, 'angoli')], ['misurata', 'assente']);
  assert.match(coperto.find((x) => x.id === 'angoli').migliora, /libero lo spazio/);
  // il disco davanti alle gambe è normale: si dice, ma non è un errore da correggere
  const trap = { ...accosciata(), angoli: { ginocchio: { ...accosciata().angoli.ginocchio, ricavato: true } } };
  const dietro = affidabilita({ m: barra(), v: rec(corpo([trap], { difetti: ['disco'] })), p: profiloDi({ id: 'trap_bar_deadlift' }) }).find(
    (x) => x.id === 'angoli',
  );
  assert.equal(dietro.stato, 'stimata');
  assert.match(dietro.perche, /ricavati da altri punti: ginocchio\. Non si vedeva abbastanza: anca e busto\. Il disco ti copriva/);
  assert.equal(dietro.migliora, null);
  const lenta = affidabilita({ m: barra({ qualita: 'scarsa', difetti: ['mosso'] }), v: rec(corpo([accosciata()])), p: squat });
  assert.deepEqual(
    [stato(lenta, 'velocita'), stato(lenta, 'picco'), stato(lenta, 'percorso'), stato(lenta, 'angoli')],
    ['assente', 'assente', 'assente', 'stimata'],
  );
  // a 30 fotogrammi la media sì, il picco no
  const trenta = affidabilita({ m: barra({ fps: 30, qualita: 'discreta', difetti: ['pochiFotogrammi'] }), v: null, p: squat });
  assert.deepEqual([stato(trenta, 'velocita'), stato(trenta, 'picco'), stato(trenta, 'accelerazione')], ['stimata', 'assente', 'assente']);
  assert.ok(stato(affidabilita({ m: barra({ verticale: false }), v: null, p: squat }), 'percorso') === 'assente');
});

test('affidabilità: senza un disco niente metri, da sdraiati niente angoli, e ogni limite dice perché', () => {
  const p = profiloDi(M.get('bulgarian_split_squat'));
  const g = affidabilita({ m: null, v: rec(corpo([accosciata()]), {}, p.id), p });
  assert.equal(stato(g, 'velocita'), 'assente');
  assert.match(g.find((x) => x.id === 'velocita').perche, /pixel non si trasformano in metri/);
  const panca = affidabilita({ m: barra(), v: null, p: profiloDi(M.get('barbell_bench_press')) });
  assert.equal(stato(panca, 'angoli'), 'assente');
  for (const x of [...g, ...panca]) assert.ok(x.perche.length > 10 && !/undefined|NaN|null/.test(JSON.stringify([x.perche, x.titolo])), JSON.stringify(x));
  const vuoto = affidabilita({ m: null, v: null, p });
  assert.ok(vuoto.every((x) => x.stato === 'assente'));
});

test('dove corpo e bilanciere si contraddicono vale il bilanciere, che è misurato', () => {
  const v = rec(corpo([0, 0, 0, 15, 15].map((coscia, i) => accosciata({ coscia, i }))));
  assert.equal(trova(tecnica(v, squat), 'profondita').stato, 'guarda');
  const uguale = voci(
    barra({ ripetizioni: [1, 2, 3, 4, 5].map(() => ({ media: 0.6, corsa: 0.55, certa: true, lato: 0.02, salita: 0.9 })) }),
    v,
    squat,
    M.get('back_squat'),
    [],
  );
  assert.equal(trova(uguale, 'corsa').stato, 'regolare');
  assert.equal(trova(uguale, 'profondita'), undefined);
  const senza = voci(null, v, squat, M.get('back_squat'), []);
  assert.equal(senza[0].id, 'profondita', 'ciò che c’è da guardare viene prima');
});

test('nel tempo: solo riprese fatte allo stesso modo, e solo differenze più grandi di quelle del telefono', () => {
  const g = (giorno, coscia, altro = {}, mov = {}) =>
    movimento(
      {
        ripresa: Date.parse(`2026-0${giorno}T17:00:00Z`),
        corpo: corpo(
          [0, 1, 2].map((i) => accosciata({ i, coscia })),
          altro,
        ),
        ...mov,
      },
      'back_squat',
    );
  const storia = [
    g('4-01', 0),
    g('4-08', 3),
    g('4-15', 40, { vista: 'sbieco' }),
    g('4-16', 40, { stimatore: 'altro' }),
    g('4-17', 40, {}, { variante: 'basso' }),
    g('4-22', 1),
  ];
  const ora = g('4-29', 20);
  assert.deepEqual(
    nelTempo([...storia, ora], 'coscia', ora).map((x) => x.y),
    [0, 3, 1, 20],
  );
  assert.ok(!simili(storia[4], ora) && !simili(storia[3], ora));
  assert.match(fraseSolito(rispettoAlSolito(ora, storia, squat)), /^Rispetto al tuo solito scendi meno \(circa 20°\)/);
  assert.match(fraseSolito(rispettoAlSolito(g('4-29', 10), storia, squat)), /^Come nelle altre riprese/);
  assert.equal(fraseSolito(rispettoAlSolito(ora, storia.slice(0, 1), squat)), null, 'un giorno solo non è un solito');
});

// ---- nelle schermate
const chiedi = async (o, x) => {
  const id = `m${Math.random()}`;
  o.P.analisi(id, JSON.stringify(x));
  await o.fermo();
  return o.messaggi.find((m) => m.tipo === 'esito' && m.id === id).dati;
};
const premi = async (o, i, nome) => {
  const c = comandi(o.pagine.get(i)).find((x) => nome.test(x.nome));
  assert.ok(c, `manca ${nome}`);
  await o.tocca(i, c.f);
};

test('manubri: si contano le ripetizioni e si leggono gli angoli, senza velocità né consigli sul peso', async () => {
  const dati = await datiDiProva({ inCorso: true });
  const w = dati.workouts.find((x) => x.status === 'in_corso');
  const e = w.entries[0];
  Object.assign(e, {
    exerciseId: 'goblet_squat',
    exerciseName: 'Goblet squat',
    sets: [0, 1].map((i) => ({ id: `g-${i}`, load: null, reps: 10, done: false, revisions: [] })),
  });
  const o = await ospite(dati);
  const misura = {
    ripresa: Date.now() - 1000,
    misurata: Date.now(),
    kg: 24,
    seduta: w.id,
    serie: 'g-0',
    corpo: corpo(
      [0, 1, 2, 3, 4, 5, 6, 7].map((i) => accosciata({ i })),
      { profilo: 'goblet_squat' },
    ),
  };
  let r = await chiedi(o, { esercizio: 'goblet_squat', misura });
  assert.equal(r.consiglio ?? null, null);
  assert.equal(r.segna, 'Segna la serie: 24 kg × 8');
  assert.equal(r.affidabilita.find((x) => x.id === 'velocita').stato, 'assente');
  assert.deepEqual(
    r.curve.map((x) => x.id),
    ['ginocchio', 'anca', 'tronco', 'coscia', 'gamba'],
  );
  assert.ok(r.voci.length >= 3 && /una sola fotocamera/.test(r.limite));
  r = await chiedi(o, { esercizio: 'goblet_squat', misura, azione: 'segna' });
  const fatta = o.disco.workouts.find((x) => x.id === w.id).entries.find((x) => x.id === e.id).sets[0];
  assert.deepEqual([fatta.done, fatta.reps, fatta.load], [true, 8, 24]);
  assert.equal(o.disco.kv.filter((x) => x.tipo === 'velocita' && x.exerciseId === 'goblet_squat').length, 0);
  assert.equal(o.disco.kv.filter((x) => x.id === `mov-${misura.ripresa}`).length, 1);
  // nella seduta, sotto l'esercizio, e il dettaglio si apre
  const s = await o.apri(`#/seduta/${w.id}`);
  const carta = () => o.pagine.get(s).seduta.esercizi.find((x) => x.id === e.id);
  if (carta().forma !== 'aperta') await o.tocca(s, carta().apri);
  assert.match(carta().velocita, /^8 ripetizioni/);
  await o.tocca(s, carta().apriVelocita);
  const f = o.fogli.at(-1);
  assert.match(JSON.stringify(o.pagine.get(f)), /Come ti muovi.*Quanto fidarsi/s);
  await premi(o, f, /Elimina la misura/);
  assert.ok(o.disco.kv.find((x) => x.id === `mov-${misura.ripresa}`).deletedAt);
  assert.equal(carta().velocita ?? null, null);
});

test('il telefono riceve il profilo, con la variante e la posizione dell’ultima volta', async () => {
  const chiesti = [];
  const dati = await datiDiProva();
  dati.kv.push(
    movimento({ ripresa: Date.now() - 86400000, corpo: corpo([accosciata()], { profilo: 'trap_bar_deadlift' }), variante: 'basse' }, 'trap_bar_deadlift'),
  );
  const o = await ospite(dati, { nativo: { filmati: (x) => (chiesti.push(x), 0), 'filmati-misure': () => [] } });
  await premi(o, await o.apri('#/esercizi/trap_bar_deadlift'), /^Filmati/);
  const [{ analisi }] = chiesti;
  assert.deepEqual([analisi.profilo.id, analisi.profilo.attrezzo, analisi.variante, analisi.vista], ['trap_bar_deadlift', 'disco', 'basse', 'lato']);
  await premi(o, await o.apri('#/esercizi/pallof_press'), /^Filmati/);
  assert.equal(chiesti[1].analisi ?? null, null, 'senza profilo si filma soltanto');
});

test('maniglie alte e basse non si confrontano: la corsa è un’altra', async () => {
  const { confrontoVelocita } = await import('../../../public/js/core/velocita.js');
  const m = (date, media, variante) => ({
    id: date,
    exerciseId: 'trap_bar_deadlift',
    date,
    ripresa: Date.parse(date),
    kg: 100,
    qualita: 'buona',
    margine: 0.01,
    ripetizioni: [{ media, corsa: 0.5, certa: true }],
    ...(variante ? { variante } : {}),
  });
  const storia = [m('2026-04-01', 0.5, 'basse'), m('2026-04-08', 0.5, 'basse')];
  assert.equal(confrontoVelocita(m('2026-04-15', 0.7, 'alte'), storia), null);
  assert.equal(confrontoVelocita(m('2026-04-15', 0.7, 'basse'), storia).verso, 'su');
  assert.equal(confrontoVelocita(m('2026-04-15', 0.7), storia).verso, 'su', 'le misure senza variante valgono come prima');
});
