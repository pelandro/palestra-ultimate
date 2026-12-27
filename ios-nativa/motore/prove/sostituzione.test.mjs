// Cambiare un esercizio prima di approvare (0.69): nella proposta di Claude, nella bozza guidata e nell'editor. Nulla si salva da solo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { datiDiProva } from './dati.mjs';
import { ospite } from './ospite.mjs';

const righe = (x, out = []) => {
  if (Array.isArray(x)) x.forEach((y) => righe(y, out));
  else if (x && typeof x === 'object') {
    if (x.comando2?.icona === 'scambia') out.push(x);
    Object.values(x).forEach((y) => righe(y, out));
  }
  return out;
};
const primo = (x, f) => {
  if (!x || typeof x !== 'object') return null;
  if (f(x)) return x;
  for (const y of Object.values(x)) {
    const z = primo(y, f);
    if (z) return z;
  }
  return null;
};
const cima = (o) => o.fogli[o.fogli.length - 1];
const avviso = (o) => o.messaggi.filter((m) => m.tipo === 'avviso').at(-1);
const nomi = (o, id) => righe(o.pagine.get(id)).map((r) => r.titolo);
// tocca le due frecce di una riga (la prima è l'equilibrio, che non ha equivalenti: lì si apre subito il catalogo) e sceglie la prima alternativa
async function cambia(o, id, i = 1) {
  const r = righe(o.pagine.get(id))[i];
  await o.tocca(id, r.comando2.azione);
  const f = cima(o);
  assert.ok(f, 'si apre il pannello');
  assert.equal(o.pagine.get(f).titolo, 'Cambia esercizio');
  const alt = primo(o.pagine.get(f), (x) => x.tipo === 'sezione' && x.titolo === 'Alternative').blocchi[0].righe;
  assert.ok(alt.length);
  assert.ok(
    alt.every((x) => x.sotto),
    'ogni alternativa dice che cosa resta e che cosa cambia',
  );
  await o.tocca(f, alt[0].azione);
  assert.deepEqual(o.errori, []);
  return { prima: r.titolo, dopo: alt[0].titolo };
}

test('proposta di Claude: si cambia un esercizio, si annulla, si rimettono quelli di Claude', async () => {
  const d = await datiDiProva({});
  const id = d.proposals[0].id;
  const schede = JSON.stringify(d.programVersions);
  const o = await ospite(d);
  const p = await o.apri(`#/schede/claude/proposta/${id}`);
  const inizio = nomi(o, p);
  const c = await cambia(o, p);
  assert.equal(nomi(o, p)[1], c.dopo);
  assert.ok(!nomi(o, p).includes(c.prima));
  assert.match(JSON.stringify(o.pagine.get(p)), /scelto da te/);
  assert.equal(JSON.stringify(o.disco.programVersions), schede, 'finché non approvi nessuna scheda cambia');
  await o.tocca(p, avviso(o).azione);
  await o.tocca(p, primo(o.pagine.get(p), (x) => x.comando2?.icona === 'scambia').azione); // un disegno in più: la pagina è aggiornata
  assert.deepEqual(nomi(o, p), inizio);
  assert.equal(o.disco.proposals[0].sostituzioni?.length || 0, 0);
});
test('proposta di Claude: due cambi, poi tutti gli esercizi di Claude', async () => {
  const o = await ospite(await datiDiProva({}));
  const p = await o.apri(`#/schede/claude/proposta/${o.disco.proposals[0].id}`);
  const inizio = nomi(o, p);
  const prima = structuredClone(o.disco.proposals[0].proposal.sessions);
  await cambia(o, p, 1);
  await cambia(o, p, 3);
  assert.equal(o.disco.proposals[0].sostituzioni.length, 2);
  await o.tocca(p, primo(o.pagine.get(p), (x) => x.etichetta === 'Rimetti gli esercizi di Claude').azione);
  assert.deepEqual(nomi(o, p), inizio);
  assert.deepEqual(o.disco.proposals[0].proposal.sessions, prima);
});
test('bozza guidata: anche un esercizio dal catalogo, e resta dopo «Altri esercizi»', async () => {
  const o = await ospite(await datiDiProva({}));
  const p = await o.apri('#/schede/guidata');
  for (let i = 0; i < 8 && !righe(o.pagine.get(p)).length; i++) await o.tocca(p, primo(o.pagine.get(p).fondo, (x) => x.stile === 'principale').azione);
  assert.ok(righe(o.pagine.get(p)).length, 'la bozza si vede');
  await cambia(o, p, 2);
  const r = righe(o.pagine.get(p))[1];
  await o.tocca(p, r.comando2.azione);
  await o.tocca(cima(o), primo(o.pagine.get(cima(o)), (x) => x.titolo === 'Cerca in tutto il catalogo').azione);
  const f = cima(o);
  await o.tocca(f, primo(o.pagine.get(f), (x) => x.tipo === 'cerca').azione, 'curl');
  const scelto = primo(o.pagine.get(f), (x) => x.righe)?.righe[0];
  assert.ok(scelto, 'la ricerca trova qualcosa');
  await o.tocca(f, scelto.azione);
  assert.equal(nomi(o, p)[1], scelto.titolo);
  await o.tocca(p, primo(o.pagine.get(p), (x) => x.etichetta === 'Altri esercizi').azione);
  assert.ok(nomi(o, p).includes(scelto.titolo), "la scelta dell'utente resta");
  assert.deepEqual(o.errori, []);
});
test('editor: «Cambia» tiene serie e dose, toglie le indicazioni vecchie e si annulla', async () => {
  const d = await datiDiProva({});
  const id = d.programs.find((x) => x.isCurrent).id;
  const v = d.programVersions.find((x) => x.id === d.programs.find((y) => y.id === id).activeVersionId);
  v.sessions[0].exercises[1].intent = 'Indicazione del vecchio esercizio';
  const o = await ospite(d);
  const p = await o.apri(`#/schede/${id}/modifica`);
  const r0 = righe(o.pagine.get(p))[1];
  const c = await cambia(o, p);
  const r1 = righe(o.pagine.get(p))[1];
  assert.equal(r1.titolo, c.dopo);
  assert.equal(o.pagine.get(p).toccata, true);
  await o.tocca(p, avviso(o).azione);
  assert.equal(o.messaggi.filter((m) => m.tipo === 'pagina').at(-1).pagina.blocchi.length > 0, true);
  assert.equal(righe(o.pagine.get(p))[1].titolo, r0.titolo);
  await cambia(o, p);
  await o.tocca(p, o.pagine.get(p).fatto.azione);
  const nuova = o.disco.programVersions.find((x) => x.id === o.disco.programs.find((y) => y.id === id).activeVersionId).sessions[0].exercises[1];
  assert.equal(nuova.intent, '');
  assert.equal(nuova.sets, v.sessions[0].exercises[1].sets);
});
test('senza un equivalente chiaro si apre subito il catalogo, e uscendo non cambia nulla', async () => {
  const o = await ospite(await datiDiProva({}));
  const p = await o.apri(`#/schede/claude/proposta/${o.disco.proposals[0].id}`);
  const inizio = nomi(o, p);
  await o.tocca(p, righe(o.pagine.get(p))[0].comando2.azione);
  assert.equal(o.pagine.get(cima(o)).titolo, 'Sostituisci con…');
  assert.deepEqual(nomi(o, p), inizio);
  assert.equal(o.disco.proposals[0].sostituzioni, undefined);
  assert.deepEqual(o.errori, []);
});
