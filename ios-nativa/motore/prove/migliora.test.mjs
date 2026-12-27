// «Migliora questa scheda», «Annulla», «Torna a questa versione» e i muscoli da far crescere nella guida (0.64), sull'app nativa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { datiDiProva } from './dati.mjs';
import { ospite } from './ospite.mjs';
import { comandi } from './robot.mjs';

const trova = (o, id, cerca) => {
  const c = comandi(o.pagine.get(id)).find((x) => cerca.test(x.nome));
  assert.ok(c, `manca il comando ${cerca}`);
  return c.f;
};
const testo = (o, id) => JSON.stringify(o.pagine.get(id));
const cima = (o) => o.fogli[o.fogli.length - 1];
const attiva = (o, p) => {
  const g = o.disco.programs.find((x) => x.id === p);
  return o.disco.programVersions.find((v) => v.id === g.activeVersionId);
};
// la proposta si apre da «Che cosa vuoi cambiare?», prima voce dell'elenco
const apriMigliora = async (o, s) => {
  await o.tocca(s, trova(o, s, /^Che cosa vuoi cambiare/));
  await o.tocca(cima(o), trova(o, cima(o), /^Rendila più efficace/));
};
const quante = (o, p) => o.disco.programVersions.filter((v) => v.programId === p).length;

async function conScheda() {
  const d = await datiDiProva({});
  const profilo = d.kv.find((x) => x.id === 'profile');
  Object.assign(profilo.fields, { muscoliCrescere: ['quadricipiti'], minutiSeduta: 60 });
  return { o: await ospite(d), p: d.programs.find((x) => x.isCurrent).id };
}

test('Migliora: ogni cambio con il perché, si applica, «Annulla» riporta la versione di prima', async () => {
  const { o, p } = await conScheda();
  const prima = attiva(o, p);
  const n = quante(o, p);
  const s = await o.apri(`#/schede/${p}`);
  await apriMigliora(o, s);
  const f = cima(o);
  assert.match(testo(o, f), /Che cosa sposta/);
  assert.match(testo(o, f), /Affidabilità/);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  assert.deepEqual(o.errori, []);
  assert.equal(attiva(o, p).number, prima.number + 1);
  assert.ok(attiva(o, p).changeLog.length);
  const avviso = o.messaggi.filter((m) => m.tipo === 'avviso').at(-1);
  assert.match(avviso.testo, /^Versione \d+ creata/);
  await o.tocca(s, avviso.azione);
  assert.equal(attiva(o, p).id, prima.id);
  assert.equal(quante(o, p), n);
});

test('da Storia si torna a una versione vecchia: nasce una versione nuova uguale, le altre restano', async () => {
  const { o, p } = await conScheda();
  const s = await o.apri(`#/schede/${p}`);
  const vecchia = attiva(o, p);
  await apriMigliora(o, s);
  await o.tocca(cima(o), o.pagine.get(cima(o)).fatto.azione);
  const n = quante(o, p);
  await o.tocca(s, trova(o, s, /^Vista della scheda/), 2);
  await o.tocca(s, trova(o, s, /^Versione #$/)); // il robot scrive # al posto dei numeri: l'altra è «Versione # · attiva»
  await o.tocca(cima(o), trova(o, cima(o), /^Torna a questa versione/));
  assert.deepEqual(o.errori, []);
  assert.equal(quante(o, p), n + 1);
  assert.equal(attiva(o, p).ripristina, vecchia.number);
  assert.deepEqual(attiva(o, p).sessions, vecchia.sessions);
});

test('guida: un muscolo sta in un solo elenco e la bozza dice che cosa si sposta', async () => {
  const { o } = await conScheda();
  const s = await o.apri('#/schede/guidata');
  const scelti = (nome) => {
    const cerca = (x) => {
      if (!x || typeof x !== 'object') return null;
      if (x.tipo === 'chips' && nome.test(x.nome)) return x;
      for (const y of Object.values(x)) {
        const z = cerca(y);
        if (z) return z;
      }
      return null;
    };
    return cerca(o.pagine.get(s))
      .opzioni.filter((x) => x.scelta)
      .map((x) => x.etichetta);
  };
  assert.deepEqual(scelti(/^Da far crescere/), ['Quadricipiti']);
  await o.tocca(s, trova(o, s, /^Basta mantenerli/), 0);
  assert.deepEqual([scelti(/^Da far crescere/), scelti(/^Basta mantenerli/)], [[], ['Quadricipiti']]);
  await o.tocca(s, trova(o, s, /^Da far crescere/), 0);
  assert.deepEqual([scelti(/^Da far crescere/), scelti(/^Basta mantenerli/)], [['Quadricipiti'], []]);
  assert.deepEqual(o.errori, []);
});

// ---------------------------------------------------------------- la scheda segue la stagione (0.68)
async function inStagione() {
  const d = await datiDiProva({});
  const profilo = d.kv.find((x) => x.id === 'profile');
  const prog = d.programs.find((x) => x.isCurrent);
  const v = d.programVersions.find((x) => x.id === prog.activeVersionId);
  profilo.fields = { ...profilo.fields, sport: 'Ultimate', faseStagione: 'Preparazione', minutiSeduta: 90, muscoliCrescere: [] };
  for (const s of v.sessions) for (const pe of s.exercises) if (pe.sets < 4 && pe.sets > 1) pe.sets = 4; // piena: c'è qualcosa da togliere
  return { d, p: prog.id };
}
test('cambia la stagione: «Adatta questa scheda» toglie serie, segna la fase nel profilo e «Annulla» rimette tutto', async () => {
  const { d, p } = await inStagione();
  const o = await ospite(d);
  const prima = attiva(o, p);
  const s = await o.apri(`#/schede/${p}`);
  const fase = () => o.disco.kv.find((x) => x.id === 'profile').fields.faseStagione;
  const serie = () =>
    attiva(o, p)
      .sessions.flatMap((x) => x.exercises)
      .reduce((n, x) => n + x.sets, 0);
  const n = serie();
  await o.tocca(s, trova(o, s, /^Che cosa vuoi cambiare/));
  const f = cima(o);
  await o.tocca(f, trova(o, f, /^La tua richiesta/), 'inizia la stagione');
  await o.tocca(f, trova(o, f, /^Continua/));
  await o.tocca(f, trova(o, f, /^Adatta questa scheda/));
  const g = cima(o);
  assert.match(testo(o, g), /Scheda da stagione/);
  assert.match(testo(o, g), /Durante le gare la palestra serve a mantenere/);
  await o.tocca(g, o.pagine.get(g).fatto.azione);
  assert.deepEqual(o.errori, []);
  assert.ok(serie() < n);
  assert.equal(fase(), 'In stagione');
  assert.ok(attiva(o, p).changeLog.every((c) => c.stagione === 'in' && c.motivoId === 'fase'));
  await o.tocca(s, o.messaggi.filter((m) => m.tipo === 'avviso').at(-1).azione);
  assert.equal(attiva(o, p).id, prima.id);
  assert.equal(fase(), 'Preparazione');
});
test('Oggi lo propone quando la fase cambia nel profilo, e apre gli stessi cambi', async () => {
  const { d, p } = await inStagione();
  d.kv.find((x) => x.id === 'profile').fields.faseStagione = 'In stagione';
  d.profileHistory = [
    ...(d.profileHistory || []),
    { id: 'ph', at: new Date().toISOString(), changes: [{ field: 'faseStagione', from: 'Preparazione', to: 'In stagione' }] },
  ];
  d.workouts = [];
  const prog = d.programs.find((x) => x.id === p);
  d.programVersions.find((x) => x.id === prog.activeVersionId).createdAt = '2026-01-10T08:00:00.000Z';
  const o = await ospite(d);
  const s = await o.apri('#/oggi');
  await o.tocca(s, trova(o, s, /^Altri suggerimenti/));
  assert.match(testo(o, s), /Scheda da stagione/);
  await o.tocca(s, trova(o, s, /^Guarda i cambi/));
  assert.match(testo(o, cima(o)), /Aggiorna la scheda/);
  assert.deepEqual(o.errori, []);
});
