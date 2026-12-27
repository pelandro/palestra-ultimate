// «Che cosa vuoi cambiare?» (0.67): dalle parole alla proposta giusta, che cambia una cosa sola e si annulla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { datiDiProva } from './dati.mjs';
import { ospite } from './ospite.mjs';
import { comandi } from './robot.mjs';
import { CATALOGO_MAP } from '../../../public/js/core/catalog.js';

const cerca = (o, id, re) => comandi(o.pagine.get(id)).find((x) => re.test(x.nome));
const trova = (o, id, re) => {
  const c = cerca(o, id, re);
  assert.ok(
    c,
    `manca il comando ${re}: ${comandi(o.pagine.get(id))
      .map((x) => x.nome)
      .join(' | ')}`,
  );
  return c.f;
};
const testo = (o, id) => JSON.stringify(o.pagine.get(id));
const cima = (o) => o.fogli[o.fogli.length - 1];
const rigaDi = (x, titolo) => {
  if (!x || typeof x !== 'object') return null;
  if (x.titolo === titolo && x.azione) return x;
  for (const y of Object.values(x)) {
    const z = rigaDi(y, titolo);
    if (z) return z;
  }
  return null;
}; // il robot prova solo alcune righe degli elenchi lunghi
const avviso = (o) => o.messaggi.filter((m) => m.tipo === 'avviso').at(-1);
const andato = (o) => o.messaggi.filter((m) => m.tipo === 'vai').at(-1)?.href;
const attiva = (o, p) => {
  const g = o.disco.programs.find((x) => x.id === p);
  return o.disco.programVersions.find((v) => v.id === g.activeVersionId);
};
const profilo = (o) => o.disco.kv.find((x) => x.id === 'profile').fields;
const senza = (sessions, ...campi) => sessions.map((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !campi.includes(k))));

async function chiedi(frase, prepara = null) {
  const d = await datiDiProva({});
  d.events = [];
  d.workouts = d.workouts.filter((w) => w.status !== 'in_corso');
  prepara?.(d);
  const o = await ospite(d);
  const p = d.programs.find((x) => x.isCurrent).id;
  const s = await o.apri(`#/schede/${p}`);
  await o.tocca(s, trova(o, s, /^Che cosa vuoi cambiare/));
  const f = cima(o);
  if (frase) {
    await o.tocca(f, trova(o, f, /^La tua richiesta/), frase);
    await o.tocca(f, trova(o, f, /^Continua/));
  }
  return { o, p, s, f, prima: structuredClone(attiva(o, p)), profiloPrima: structuredClone(profilo(o)) };
}
const applica = async (o) => {
  const f = cima(o);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  assert.deepEqual(o.errori, []);
};

test("«Che cosa vuoi cambiare?»: si apre da Oggi e dalla scheda, con l'elenco pronto; un testo vuoto non fa nulla", async () => {
  const { o, f, s } = await chiedi(null);
  assert.match(testo(o, f), /Rendila più efficace/);
  assert.match(testo(o, f), /Ho una gara vicina/);
  await o.tocca(f, trova(o, f, /^Continua/));
  assert.match(avviso(o).testo, /Scrivi che cosa vuoi/);
  assert.equal(cima(o), f);
  const oggi = await o.apri('#/oggi');
  await o.tocca(oggi, trova(o, oggi, /^Che cosa vuoi cambiare/));
  assert.notEqual(cima(o), f);
  assert.deepEqual(o.errori, []);
  assert.ok(s);
});

test('crescere: solo quel muscolo, profilo compreso, e «Annulla» riporta tutto', async () => {
  const { o, p, s, prima, profiloPrima } = await chiedi('voglio far crescere di più i quadricipiti');
  const f = cima(o);
  assert.match(testo(o, f), /Nel profilo/);
  assert.match(testo(o, f), /Quadricipiti/);
  await applica(o);
  assert.ok(profilo(o).muscoliCrescere.includes('quadricipiti'));
  const dopo = attiva(o, p);
  if (dopo.id !== prima.id)
    assert.ok(
      dopo.changeLog.every((c) => /quadricipiti/i.test(c.motivo)),
      JSON.stringify(dopo.changeLog.map((c) => c.motivo)),
    );
  assert.deepEqual(senza(dopo.sessions, 'exercises'), senza(prima.sessions, 'exercises'), 'sedute e giorni restano');
  await o.tocca(s, avviso(o).azione);
  assert.deepEqual(attiva(o, p).sessions, prima.sessions);
  assert.deepEqual(profilo(o), profiloPrima);
});

test("«non mi piace»: si cambia solo quell'esercizio, con l'anteprima", async () => {
  const { o, p, prima, f } = await chiedi('questo esercizio non mi piace, sostituiscilo');
  assert.match(testo(o, f), /Quale esercizio vuoi cambiare/);
  const pe = prima.sessions[0].exercises.at(-1);
  const { name } = CATALOGO_MAP.get(pe.exerciseId);
  await o.tocca(f, rigaDi(o.pagine.get(f), name).azione);
  const g = cima(o);
  assert.match(testo(o, g), /Cambia esercizio/);
  const alt = o.pagine
    .get(g)
    .blocchi.flatMap((b) => b.blocchi || [])
    .flatMap((b) => b.righe || [])[0];
  await o.tocca(g, alt.azione);
  assert.match(testo(o, cima(o)), /Che cosa cambia/);
  await applica(o);
  const dopo = attiva(o, p);
  assert.equal(dopo.number, prima.number + 1);
  const diversi = dopo.sessions.flatMap((s, i) =>
    s.exercises.filter((x, k) => JSON.stringify(x) !== JSON.stringify(prima.sessions[i].exercises[k])).map((x) => x.id),
  );
  const attesi = prima.sessions.flatMap((s) => s.exercises.filter((x) => x.exerciseId === pe.exerciseId).map((x) => x.id));
  assert.deepEqual(diversi, attesi);
});

test('giorni: cambiano solo i giorni e si annulla', async () => {
  const { o, p, s, prima } = await chiedi('da ora in poi mi alleno lunedì, mercoledì, venerdì e sabato');
  assert.match(testo(o, cima(o)), /Giorni della scheda/);
  await applica(o);
  const dopo = attiva(o, p);
  if (dopo.id === prima.id) assert.match(avviso(o).testo, /già questi|Servono/);
  else {
    assert.deepEqual(senza(dopo.sessions, 'weekdays'), senza(prima.sessions, 'weekdays'));
    assert.ok(dopo.sessions.flatMap((x) => x.weekdays).every((g) => [1, 3, 5, 6].includes(g)));
    await o.tocca(s, avviso(o).azione);
    assert.equal(attiva(o, p).id, prima.id);
  }
});

test('tempo, settimana, gara, Claude: ogni strada apre la sua schermata e la scheda non si tocca', async () => {
  const casi = [
    ['questa settimana ho solo 40 minuti', (o) => assert.match(testo(o, cima(o)), /Settimana diversa.*40 min/s)],
    ['questa settimana vorrei andare più leggero, sono stanco', (o) => assert.match(testo(o, cima(o)), /Settimana diversa/)],
    ['sabato ho un torneo', (o) => assert.match(andato(o), /^#\/attivita\/nuova\?tipo=torneo&data=\d{4}-\d\d-\d\d$/)],
    ['voglio allenarmi 3 volte a settimana', (o) => assert.match(andato(o), /^#\/schede\/guidata\?da=/)],
    ['sono fermo da settimane', (o) => assert.match(andato(o), /\/progressione$/)],
    [
      'ho mal di schiena',
      (o) => {
        assert.match(testo(o, cima(o)), /Non posso dirti che cos'è/);
      },
    ],
  ];
  await Promise.all(
    casi.map(async ([frase, controlla]) => {
      const { o, p, prima } = await chiedi(frase);
      controlla(o);
      assert.deepEqual(o.errori, [], frase);
      assert.equal(attiva(o, p).id, prima.id, frase);
    }),
  );
  const { o, f } = await chiedi('qualcosa di davvero strano');
  assert.match(testo(o, f), /Non ho capito/);
  await o.tocca(f, trova(o, f, /^Prepara la richiesta per Claude/));
  assert.equal(andato(o), '#/schede/claude');
  assert.equal(o.disco.kv.find((x) => x.id === 'settings').assistente.richiestaUtente, 'qualcosa di davvero strano');
});

test('«ho 45 minuti» chiede per quando; «da ora in poi» accorcia solo ciò che è troppo lungo', async () => {
  const { o, p, s, f, prima, profiloPrima } = await chiedi('ho soltanto 30 minuti');
  assert.match(testo(o, f), /Per quando vale/);
  await o.tocca(f, trova(o, f, /^Da ora in poi/));
  assert.match(testo(o, cima(o)), /Sedute da 30 minuti/);
  await applica(o);
  assert.equal(Number(profilo(o).minutiSeduta), 30);
  assert.deepEqual(senza(attiva(o, p).sessions, 'exercises'), senza(prima.sessions, 'exercises'));
  await o.tocca(s, avviso(o).azione);
  assert.deepEqual(attiva(o, p).sessions, prima.sessions);
  assert.deepEqual(profilo(o), profiloPrima);
});

test('la guida parte dalle risposte già date a parole; un indirizzo rovinato non la blocca', async () => {
  const o = await ospite(await datiDiProva({}));
  const s = await o.apri(`#/schede/guidata?da=${encodeURIComponent(JSON.stringify({ giorniSettimana: 3, obiettivoPrimario: 'Massa muscolare', nome: 'x' }))}`);
  assert.match(testo(o, s), /Massa muscolare/);
  const t = await o.apri('#/schede/guidata?da=%7Brotto');
  assert.ok(o.pagine.get(t).titolo);
  assert.deepEqual(o.errori, []);
});
