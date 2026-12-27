// 0.74: la velocità del bilanciere. Il telefono misura (qui finto), il diario conserva, la seduta e l'esercizio mostrano. Nessuna scheda cambia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ospite } from './ospite.mjs';
import { comandi } from './robot.mjs';
import { datiDiProva } from './dati.mjs';

const tutti = (b) => [b, ...(b?.blocchi || []).flatMap(tutti)];
const blocchi = (o, i) => o.pagine.get(i).blocchi.flatMap(tutti);
const righe = (o, i) =>
  blocchi(o, i)
    .filter((x) => x?.tipo === 'lista')
    .flatMap((x) => x.righe);
const premi = async (o, i, nome) => {
  const t = comandi(o.pagine.get(i));
  const c = t.find((x) => nome.test(x.nome));
  assert.ok(c, `manca ${nome} tra ${t.map((x) => x.nome).join(' | ')}`);
  await o.tocca(i, c.f);
};
const misura = (medie, altro = {}) => ({
  ripresa: Date.now() - 5000,
  misurata: Date.now(),
  disco: 0.45,
  fps: 240,
  qualita: 'buona',
  margine: 0.01,
  ripetizioni: medie.map((media) => ({ media, picco: media * 1.5, corsa: 0.5, salita: 0.5 / media, lato: 0.03, certa: true })),
  ...altro,
});

test('in seduta: «Misura la velocità» apre subito la fotocamera con carico e seduta, e i numeri restano sotto le serie', async () => {
  const chiesti = [];
  let misure = [];
  const o = await ospite(await datiDiProva({ inCorso: true }), {
    nativo: {
      filmati: (x) => {
        chiesti.push(x);
        misure = [misura([0.6, 0.62, 0.5], { seduta: x.seduta, kg: x.kg })];
        return 1;
      },
      'filmati-misure': () => misure,
    },
  });
  const w = o.disco.workouts.find((x) => x.status === 'in_corso');
  const e = w.entries.find((x) => x.exerciseId === 'rdl' && !x.skipped);
  assert.ok(e, `nella seduta di prova serve lo stacco rumeno: ${w.entries.map((x) => x.exerciseId)}`);
  const schede = JSON.stringify([o.disco.programs, o.disco.programVersions]);
  const s = await o.apri(`#/seduta/${w.id}`);
  const carta = () => o.pagine.get(s).seduta.esercizi.find((x) => x.nome === e.exerciseName);
  if (carta().forma !== 'aperta') await o.tocca(s, carta().apri);
  assert.equal(carta().velocita ?? null, null);
  await o.tocca(s, carta().menu);
  const d = o.domande.at(-1);
  const voce = d.voci.findIndex((x) => /Misura la velocità/.test(x.etichetta));
  assert.ok(voce >= 0, d.voci.map((x) => x.etichetta).join(' | '));
  assert.ok(!d.voci.some((x) => /Filma la tua tecnica/.test(x.etichetta)), 'una voce sola per i filmati');
  await o.rispondi(d.voci[voce].valore ?? voce);
  await o.fermo();
  const [c] = chiesti;
  assert.deepEqual([c.esercizio, c.misurabile, c.subito, c.seduta], ['rdl', true, true, w.id]);
  const attesa = e.sets.filter((x) => !x.warmup && !x.deletedAt).find((x) => !x.done);
  assert.equal(c.kg, attesa.load > 0 ? attesa.load : null);
  assert.match(carta().velocita, /^La più veloce 0,62 m\/s · calo 19%/);
  assert.equal(o.disco.kv.filter((x) => x.tipo === 'velocita' && x.workoutId === w.id).length, 1);
  assert.equal(JSON.stringify([o.disco.programs, o.disco.programVersions]), schede, 'la scheda non cambia');
});

test("nell'esercizio: andamento a parità di carico, elenco, dettaglio, eliminazione con «Annulla»", async () => {
  const o = await ospite(await datiDiProva());
  const b = await o.apri('#/progressi/esercizio/back_squat');
  const sez = () => blocchi(o, b).find((x) => x?.tipo === 'sezione' && x.titolo === 'Velocità del bilanciere');
  assert.ok(sez(), 'manca la sezione');
  assert.match(JSON.stringify(sez()), /La più veloce con 80 kg/);
  assert.match(JSON.stringify(sez()), /da 0,58 a 0,69|da 0,6 a 0,7/);
  assert.match(JSON.stringify(sez().info), /non si ricava un massimale/);
  const prima = righe(o, b).filter((x) => /^vel-/.test(x.id || ''));
  assert.match(prima[0].sotto, /qualità scarsa/);
  await o.tocca(b, prima.find((x) => /80 kg · 3 ripetizioni/.test(x.sotto)).azione);
  const f = o.fogli.at(-1);
  assert.match(JSON.stringify(o.pagine.get(f)), /Con 80 kg la più veloce è stata di 0,09 m\/s più veloce/);
  await premi(o, f, /Elimina la misura/);
  assert.ok(!o.fogli.includes(f), 'il pannello si chiude');
  assert.equal(o.disco.kv.filter((x) => x.tipo === 'velocita' && !x.deletedAt).length, 4);
  const avviso = o.messaggi.findLast((x) => x.tipo === 'avviso');
  assert.match(JSON.stringify(avviso), /Misura eliminata/);
});

test('manubri e corpo libero: si filma soltanto, senza velocità', async () => {
  const chiesti = [];
  const o = await ospite(await datiDiProva(), {
    nativo: {
      filmati: (x) => {
        chiesti.push(x);
        return 1;
      },
      'filmati-misure': () => assert.fail('non si chiede una velocità che non esiste'),
    },
  });
  await premi(o, await o.apri('#/esercizi/pull_up'), /^Filmati/);
  assert.equal(chiesti[0].misurabile, false);
});
