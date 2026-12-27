// Chi scrive in fretta manda più tocchi di quante pagine lo schermo abbia già ricevuto: nessuna lettera, cifra o conferma deve perdersi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ospite } from './ospite.mjs';
import { datiDiProva } from './dati.mjs';

const cerca = (x, ok) => {
  if (!x || typeof x !== 'object') return null;
  if (!Array.isArray(x) && ok(x)) return x;
  for (const y of Object.values(x)) {
    const r = cerca(y, ok);
    if (r) return r;
  }
  return null;
};

test('il nome della scheda si salva intero anche se lo schermo è rimasto alla prima pagina', async () => {
  const d = await datiDiProva();
  const o = await ospite(d);
  const p = d.programs.find((x) => x.isCurrent);
  const id = await o.apri(`#/schede/${p.id}/modifica`);
  const pagina = o.pagine.get(id);
  const campo = cerca(pagina, (x) => x.titolo === 'Nome' && x.controllo && x.azione);
  const nome = 'Forza e campo due';
  for (let i = 1; i <= nome.length; i++) await o.tocca(id, campo.azione, nome.slice(0, i));
  await o.tocca(id, pagina.fatto.azione);
  assert.equal(o.disco.programs.find((x) => x.id === p.id).name, nome);
  assert.deepEqual(o.errori, []);
});

test('un carico scritto cifra per cifra e confermato subito resta intero', async () => {
  const d = await datiDiProva({ inCorso: true });
  const o = await ospite(d);
  const w = d.workouts.find((x) => x.status === 'in_corso');
  const id = await o.apri(`#/seduta/${w.id}`);
  const pagina = o.pagine.get(id);
  const campo = cerca(pagina, (x) => x.chiave && x.azione && 'passo' in x);
  assert.ok(campo, 'manca il campo del valore');
  for (const v of [1, 12, 123]) o.P.tocca(id, campo.azione, JSON.stringify(v)); // senza aspettare nessun disegno
  await o.fermo();
  const s = o.disco.workouts.find((x) => x.id === w.id);
  assert.ok(JSON.stringify(s).includes('123'), 'il valore scritto non è arrivato sul disco');
});

test('un comando troppo vecchio non fa danni: la pagina si ridisegna', async () => {
  const o = await ospite(await datiDiProva());
  const id = await o.apri('#/schede');
  const prima = o.messaggi.length;
  await o.tocca(id, '99.0');
  assert.ok(o.messaggi.slice(prima).some((m) => m.tipo === 'pagina' && m.istanza === id));
  assert.deepEqual(o.errori, []);
});
