// 0.74–0.75: la velocità del bilanciere. Il telefono misura (qui finto), il diario conserva, il consiglio si applica con un tocco e solo alle
// serie rimaste di oggi. Nessuna scheda cambia.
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
  assert.equal(c.serie, attesa.id);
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
  assert.match(JSON.stringify(o.pagine.get(f)), /Con 80 kg la più veloce è stata di 0,\d\d m\/s più veloce rispetto a(l| il tuo)/);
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

// ---- la schermata «Velocità»: Swift chiede, il motore risponde
const obiettivo = (x) => (x && typeof x === 'object' ? x.obiettivo || Object.values(x).map(obiettivo).find(Boolean) : null);
async function inSeduta(altro = {}) {
  const dati = await datiDiProva({ inCorso: true });
  const w = dati.workouts.find((x) => x.status === 'in_corso');
  const e = w.entries.find((x) => x.exerciseId === 'rdl' && !x.skipped);
  // una serie da filmare e almeno due dopo, tutte a 80 kg
  const righe = Array.from({ length: 4 }, (_, i) => ({ id: `prova-${i}`, load: 80, reps: 6, done: false, revisions: [], autoLoad: i > 0 }));
  Object.assign(e, { sets: righe, plan: { ...e.plan, sets: 4, repsMin: 4, repsMax: 6, rpe: 8 }, caricoProposto: null, correzione: undefined });
  const giorni = [21, 14, 7].map((n) => {
    const t = Date.now() - n * 86400000;
    return { id: `vel-${t}`, tipo: 'velocita', exerciseId: 'rdl', ripresa: t, misurata: t, date: new Date(t).toISOString().slice(0, 10), kg: 80, disco: 0.45 };
  });
  const rip = [{ media: 0.5, picco: 0.8, corsa: 0.5, salita: 1, lato: 0.03, certa: true }];
  dati.kv = dati.kv.filter((x) => x.tipo !== 'velocita').concat(giorni.map((g) => ({ ...g, qualita: 'buona', margine: 0.01, fps: 240, ripetizioni: rip })));
  const o = await ospite(dati, altro);
  let n = 0;
  const chiedi = async (x) => {
    const id = `v${++n}`;
    o.P.velocita(id, JSON.stringify({ esercizio: 'rdl', ...x }));
    await o.fermo();
    return o.messaggi.find((m) => m.tipo === 'esito' && m.id === id).dati;
  };
  const voce = () => o.disco.workouts.find((x) => x.id === w.id).entries.find((x) => x.id === e.id);
  return { o, w, chiedi, voce };
}

test('dalla schermata «Velocità»: la serie si segna con le ripetizioni viste, la fatica pure, e il peso cambia solo con un tocco', async () => {
  const { o, w, chiedi, voce } = await inSeduta();
  const schede = JSON.stringify([o.disco.programs, o.disco.programVersions]);
  const x = misura([0.62, 0.61, 0.6, 0.58, 0.56, 0.55], { seduta: w.id, serie: 'prova-0', kg: 80, verticale: true, difetti: [] });
  let r = await chiedi({ misura: x });
  assert.equal(r.segna, 'Segna la serie: 80 kg × 6');
  assert.equal(voce().sets[0].done, false, 'aprire la schermata non segna niente');
  assert.equal(voce().sets[1].load, 80);
  r = await chiedi({ misura: x, azione: 'segna' });
  assert.equal(r.segna ?? null, null);
  assert.deepEqual([voce().sets[0].done, voce().sets[0].reps], [true, 6]);
  assert.ok(o.disco.workouts.find((y) => y.id === w.id).rest, 'parte il recupero, come dalla seduta');
  const scala = r.sforzo.valori.includes(0) ? 'rir' : 'rpe';
  r = await chiedi({ misura: x, azione: 'sforzo', valore: scala === 'rir' ? 3 : 7 });
  assert.equal(voce().sets[0][scala], scala === 'rir' ? 3 : 7);
  assert.equal(r.consiglio.tipo, 'aumenta', JSON.stringify(r.consiglio));
  assert.match(r.consiglio.applica, /^Usa 8\d(,5)? kg/);
  assert.equal(voce().sets[1].load, 80, 'finché non si tocca non cambia niente');
  // la stessa proposta nella seduta, una sola
  const s = await o.apri(`#/seduta/${w.id}`);
  const carta = () => o.pagine.get(s).seduta.esercizi.find((y) => y.id === voce().id);
  if (carta().forma !== 'aperta') await o.tocca(s, carta().apri);
  assert.equal(obiettivo(o.pagine.get(s).seduta).titolo, 'Prossime serie');
  assert.match(r.consiglio.applica, new RegExp(obiettivo(o.pagine.get(s).seduta).valore.match(/\d+(,\d+)? kg/)[0]));
  r = await chiedi({ misura: x, azione: 'applica' });
  assert.equal(r.consiglio.tipo, 'fatto');
  assert.equal(r.consiglio.applica ?? null, null);
  assert.ok(r.consiglio.annulla);
  assert.ok(voce().sets[1].load > 80 && voce().sets[3].load > 80);
  assert.equal(voce().sets[0].load, 80, "la serie fatta resta com'era");
  await o.fermo();
  assert.equal(obiettivo(o.pagine.get(s).seduta).titolo, 'Solo per oggi');
  r = await chiedi({ misura: x, azione: 'annulla' });
  assert.deepEqual(
    voce().sets.map((y) => y.load),
    [80, 80, 80, 80],
  );
  assert.equal(r.consiglio.tipo, 'aumenta');
  assert.equal(JSON.stringify([o.disco.programs, o.disco.programVersions]), schede, 'la scheda non cambia');
  assert.equal(o.disco.kv.filter((y) => y.tipo === 'velocita').length, 4, 'chiedere più volte non crea doppioni');
});

test('il consiglio si applica anche dalla seduta, e si annulla', async () => {
  const { o, w, chiedi, voce } = await inSeduta();
  const x = misura([0.62, 0.6, 0.6, 0.58, 0.56, 0.55], { seduta: w.id, serie: 'prova-0', kg: 80 });
  await chiedi({ misura: x, azione: 'segna' });
  const s = await o.apri(`#/seduta/${w.id}`);
  const carta = () => o.pagine.get(s).seduta.esercizi.find((y) => y.id === voce().id);
  if (carta().forma !== 'aperta') await o.tocca(s, carta().apri);
  await o.tocca(s, obiettivo(o.pagine.get(s).seduta).perche);
  assert.match(JSON.stringify(o.pagine.get(o.fogli.at(-1))), /Dalla velocità.*Il tuo solito con 80 kg: 0,50/s);
  await o.tocca(s, obiettivo(o.pagine.get(s).seduta).applica);
  await o.fermo();
  assert.ok(voce().sets[2].load > 80);
  const a = o.messaggi.findLast((y) => y.tipo === 'avviso');
  assert.match(a.testo, /solo oggi/);
  await o.tocca('', a.azione);
  await o.fermo();
  assert.equal(voce().sets[2].load, 80);
  // la riga della velocità apre la misura, con il bilanciere
  await o.tocca(s, carta().apriVelocita);
  assert.match(JSON.stringify(o.pagine.get(o.fogli.at(-1))), /Come si muove il bilanciere/);
});

test('fuori da una seduta, a seduta chiusa o con una ripresa scarsa: niente comandi e nessun peso', async () => {
  const { o, w, chiedi, voce } = await inSeduta();
  let n = 0;
  for (const altro of [
    {},
    { seduta: w.id, serie: 'non-esiste' },
    { seduta: 'mai-vista', serie: 'prova-0' },
    { seduta: w.id, serie: 'prova-0', qualita: 'scarsa' },
  ]) {
    const r = await chiedi({ misura: misura([0.6, 0.6], { kg: 80, ripresa: Date.now() - 60000 * ++n, ...altro }), azione: 'applica' });
    assert.equal(r.consiglio.applica ?? null, null);
    assert.equal(r.consiglio.tipo, 'niente', JSON.stringify(altro));
  }
  assert.ok(voce().sets.every((y) => y.load === 80 && !y.done));
  assert.equal((await chiedi({ misura: { ripresa: 'x' } })) ?? null, null);
  assert.equal(o.errori.length, 0);
});
