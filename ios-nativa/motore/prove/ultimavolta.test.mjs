// L'ultima volta si legge accanto alla serie da fare: è il confronto che serve mentre ci si allena.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ospite } from './ospite.mjs';
import { datiDiProva } from './dati.mjs';
import { serieBreve } from '../vista/base.js';

test("accanto a ogni serie c'è la stessa serie dell'ultima volta, anche nei lavori su un lato", async () => {
  const d = await datiDiProva({ inCorso: true });
  const o = await ospite(d);
  const w = d.workouts.find((x) => x.status === 'in_corso');
  const id = await o.apri(`#/seduta/${w.id}`);
  const voci = () => o.pagine.get(id).seduta.esercizi;
  let viste = 0;
  let lati = 0;
  for (let i = 0; i < voci().length; i++) {
    if (voci()[i].forma !== 'aperta') await o.tocca(id, voci()[i].apri);
    const e = voci()[i];
    if (!e.ultimaVolta?.colonna) continue;
    viste += 1;
    const lavoro = e.serie.filter((s) => !s.riscaldamento);
    for (const s of lavoro) {
      assert.ok(s.prima, `${e.nome}: manca l'ultima volta`);
      assert.ok(s.nome.includes(s.prima), `${e.nome}: la voce non la legge`);
      assert.ok(!/ \/ .*kg.* kg/.test(s.prima), `${e.nome}: carico ripetuto in «${s.prima}»`);
      if (s.prima.includes(' / ')) lati += 1;
    }
  }
  assert.ok(viste > 3, 'nessun esercizio con la colonna');
  assert.ok(lati > 0, 'nessuna serie con i lati diversi');
  assert.deepEqual(o.errori, []);
});

test('le serie svolte si leggono in una riga, senza ripetere il carico', () => {
  const r = (reps, load, side = null) => ({ reps, load, side });
  assert.equal(serieBreve([r(4, 40), r(5, 40), r(4, 40)], 'kg_reps'), '4, 5, 4 rip · 40 kg');
  assert.equal(serieBreve([r(10, 65, 'dx'), r(9, 65, 'sx'), r(9, 65, 'dx'), r(10, 65, 'sx')], 'kg_reps'), 'Dx 10, 9 · Sx 9, 10 rip · 65 kg');
  assert.equal(serieBreve([r(5, 40), r(5, 40)], 'kg_reps'), '2 × 5 · 40 kg');
  assert.match(serieBreve([r(5, 40), r(4, 45)], 'kg_reps'), /40 kg.*45 kg/); // carichi diversi: ognuno col suo
});
