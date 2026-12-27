// I dati al sicuro: record rovinati, valori assurdi, copia automatica, metodo dei test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ospite } from './ospite.mjs';
import { comandi } from './robot.mjs';
import { datiDiProva } from './dati.mjs';

const VIE = [
  'oggi',
  'calendario',
  'calendario/elenco',
  'schede',
  'progressi',
  'progressi/esercizi',
  'progressi/recupero',
  'progressi/test',
  'progressi/confronto',
  'profilo',
  'profilo/backup',
  'esercizi/back_squat',
];
const giorno = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const impostazioni = (o) => o.disco.kv.find((x) => x.id === 'settings') || {};
const premi = async (o, base, nome, valore) => {
  const i = o.fogli.at(-1) || base;
  const c = comandi(o.pagine.get(i)).find((x) => (nome instanceof RegExp ? nome.test(x.nome) : x.nome === nome));
  assert.ok(
    c,
    `manca «${nome}» tra ${comandi(o.pagine.get(i))
      .map((x) => x.nome)
      .join(' | ')}`,
  );
  await o.tocca(i, c.f, valore);
};

for (const [nome, rovina, quanti] of [
  [
    'una scheda rimasta senza versioni',
    (d) => {
      d.programVersions = [];
    },
    1,
  ],
  [
    'una data che non è una data',
    (d) => {
      d.workouts[3].date = 'boh';
    },
    1,
  ],
  [
    'una data vuota',
    (d) => {
      delete d.workouts[2].date;
    },
    1,
  ],
  [
    'un giorno che non esiste',
    (d) => {
      d.tests[0].date = '2026-99-99';
    },
    1,
  ],
  [
    'una seduta senza esercizi',
    (d) => {
      delete d.workouts[3].entries;
    },
    0,
  ],
  [
    "un'attività senza tipo noto",
    (d) => {
      d.events[0].type = 'xyz';
    },
    1,
  ],
])
  test(`dati rovinati: con ${nome} ogni schermata si apre, e il dato resta nel backup`, async () => {
    const d = await datiDiProva();
    rovina(d);
    const o = await ospite(d);
    for (const v of VIE) {
      const p = o.pagine.get(await o.apri(`#/${v}`));
      assert.ok(p && !p.errore, `${v}: ${p?.errore}`);
    }
    const p = JSON.stringify(o.pagine.get(await o.apri('#/profilo/backup')));
    assert.equal(/non si legg/.test(p), quanti > 0);
    for (const s of ['workouts', 'programs', 'tests', 'events']) assert.equal(o.disco[s].length, d[s].length, `${s}: nessun record cancellato`);
  });

test('test atletici: un valore assurdo si chiede prima di salvarlo; «Correggo» non salva', async () => {
  const o = await ospite(await datiDiProva());
  const b = await o.apri('#/progressi/test');
  const n = o.disco.tests.length;
  await premi(o, b, /nuovo|Registra/i);
  const f = o.fogli.at(-1);
  const valore = comandi(o.pagine.get(f)).find((c) => /^Risultato/.test(c.nome));
  await o.tocca(f, valore.f, 99999);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  assert.equal(o.domande.length, 1);
  assert.match(o.domande[0].titolo, /99999|99\.999/);
  await o.rispondi(false);
  assert.equal(o.disco.tests.length, n);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  await o.rispondi(true);
  assert.equal(o.disco.tests.length, n + 1, 'se è giusto si salva');
});

test('test atletici: manca il metodo, un tocco lo conferma e si annulla', async () => {
  const d = await datiDiProva();
  d.tests = [
    [-60, 40],
    [-30, 42],
    [-2, 43],
  ].map(([g, value], i) => ({ id: `t${i}`, typeId: 'cmj', date: giorno(g), value, unit: 'cm', createdAt: 'x', updatedAt: 'x' }));
  const o = await ospite(d);
  const b = await o.apri('#/progressi/atleta');
  await premi(o, b, 'Conferma il metodo');
  await o.tocca(o.fogli.at(-1), o.pagine.get(o.fogli.at(-1)).fatto.azione);
  assert.ok(
    o.disco.tests.every((t) => t.protocol),
    'il metodo è scritto',
  );
  const a = o.messaggi.findLast((m) => m.tipo === 'avviso');
  await o.tocca('', a.azione);
  assert.ok(
    o.disco.tests.every((t) => !t.protocol),
    'annullato',
  );
});

test('copia automatica: accesa una volta per tutti, una al giorno, di nuovo dopo una seduta; chi la spegne resta spento', async () => {
  const d = await datiDiProva();
  d.kv = d.kv.filter((x) => x.id !== 'settings');
  const copie = [];
  const o = await ospite(d, {
    nativo: {
      'copia-giornaliera': (x) => {
        copie.push(x);
        return true;
      },
    },
  });
  const primo = async () => {
    o.P.primoPiano();
    await o.fermo();
    await o.fermo();
  };
  await primo();
  assert.equal(copie.length, 1);
  assert.equal(JSON.parse(copie[0].testo).data.workouts.length, d.workouts.length);
  assert.equal(impostazioni(o).backupAutomatico, true);
  await primo();
  assert.equal(copie.length, 1, 'una al giorno');
  const b = await o.apri('#/profilo/impostazioni');
  await premi(o, b, /Copia automatica/, false);
  await primo();
  assert.equal(impostazioni(o).backupAutomatico, false);
  assert.equal(copie.length, 1);
});
