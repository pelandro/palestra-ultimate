// 0.72: meno passaggi e schermate più leggibili. Importare da testo, salvare dalla bozza, la risposta di Claude dagli appunti, Progressi, Calendario.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ospite } from './ospite.mjs';
import { comandi } from './robot.mjs';
import { datiDiProva } from './dati.mjs';

const pagina = (o, i) => o.pagine.get(i);
const testo = (o, i) => JSON.stringify(pagina(o, i));
const premi = async (o, i, nome, valore) => {
  const t = comandi(pagina(o, i));
  const c = t.find((x) => nome.test(x.nome));
  assert.ok(c, `manca ${nome} tra ${t.map((x) => x.nome).join(' | ')}`);
  await o.tocca(i, c.f, valore);
};
const tutti = (b) => [b, ...(b?.blocchi || []).flatMap(tutti)];
const blocchi = (o, i) => pagina(o, i).blocchi.flatMap(tutti);

test('importa da testo: si legge riga per riga, si salva solo con «Importa»', async () => {
  const o = await ospite(await datiDiProva());
  const b = await o.apri('#/schede/importa');
  const prima = o.disco.programs.length;
  await premi(o, b, /Testo della scheda/, 'Lunedì\nSquat 4x5, rec 3 min\nPlank 3x40 s\n\nGiovedì\nTrazioni 3x6');
  await premi(o, b, /Leggi la scheda/);
  assert.match(testo(o, b), /Controlla la scheda/);
  assert.equal(o.disco.programs.length, prima);
  while (/da confermare/.test(testo(o, b))) {
    const r = blocchi(o, b)
      .filter((x) => x?.tipo === 'lista')
      .flatMap((x) => x.righe)
      .find((x) => /conferm/i.test(JSON.stringify(x)));
    await o.tocca(b, r.azione);
    const d = o.domande.at(-1);
    await o.rispondi(d.voci[0].valore ?? 0);
  }
  await premi(o, b, /^Importa$/);
  assert.equal(o.disco.programs.length, prima + 1, JSON.stringify(o.messaggi.slice(-2)));
});

test('importa da testo: una riga senza senso non fa partire nulla', async () => {
  const o = await ospite(await datiDiProva());
  const b = await o.apri('#/schede/importa');
  const n = o.disco.programs.length;
  await premi(o, b, /Testo della scheda/, 'ciao come stai');
  await premi(o, b, /Leggi la scheda/);
  assert.match(testo(o, b), /Non posso importarla|non riconosciuto/);
  assert.equal(o.disco.programs.length, n);
});

test("la bozza guidata si salva senza passare dall'editor", async () => {
  const o = await ospite(await datiDiProva());
  const b = await o.apri('#/schede/guidata');
  const n = o.disco.programs.length;
  for (let i = 0; i < 8 && !/La tua bozza/.test(testo(o, b)); i++) {
    const c = pagina(o, b)
      .fondo.flatMap(tutti)
      .flatMap((x) => x?.bottoni || [x])
      .find((x) => x?.stile === 'principale');
    await o.tocca(b, c.azione);
  }
  assert.match(testo(o, b), /La tua bozza/);
  assert.equal(o.disco.programs.length, n);
  await premi(o, b, /^Salva la scheda$/);
  assert.equal(o.disco.programs.length, n + 1);
});

test('Claude: al ritorno riconosce un testo nuovo negli appunti, e lo legge solo al tocco', async () => {
  let appunti = { conto: 4, testo: true };
  let letti = 0;
  const o = await ospite(await datiDiProva(), {
    nativo: {
      appunti: () => appunti,
      incolla: () => {
        letti++;
        return 'non è una scheda';
      },
      copia: () => ({ conto: 4 }),
    },
  });
  const b = await o.apri('#/schede/claude');
  for (let i = 0; i < 6 && !comandi(pagina(o, b)).some((x) => /Copia e apri Claude/.test(x.nome)); i++) await premi(o, b, /^(Avanti|Prepara|Continua)/);
  await premi(o, b, /Copia e apri Claude/);
  assert.ok(!/Hai copiato la risposta/.test(testo(o, b)));
  appunti = { conto: 5, testo: true };
  o.P.aggiorna(b, true);
  await o.fermo();
  assert.match(testo(o, b), /Hai copiato la risposta/);
  assert.equal(letti, 0);
  await premi(o, b, /Leggi la risposta copiata/);
  assert.equal(letti, 1);
  assert.ok(!/Hai copiato la risposta/.test(testo(o, b)));
});

test('Progressi: in cima una frase con il suo numero e un grafico; senza dati dice che cosa serve', async () => {
  const o = await ospite(await datiDiProva());
  const b = await o.apri('#/progressi');
  const primo = pagina(o, b).blocchi[0];
  assert.equal(primo.evidenza, true);
  const g = primo.blocchi[0];
  assert.equal(g.genere, 'linea');
  assert.match(g.sommario.nome, /in salita|in calo|stabile|ancora incerto/);
  assert.match(g.sommario.sotto, /settiman|ultima seduta/);
  const v = await ospite({});
  const p = await v.apri('#/progressi');
  assert.match(testo(v, p), /Dopo 3 sedute/);
  assert.ok(comandi(pagina(v, p)).some((x) => x.nome === 'Registra un test'));
});

test('Calendario: si apre sulla settimana, con ciò che arriva dopo e senza ripeterlo', async () => {
  const o = await ospite(await datiDiProva());
  const b = await o.apri('#/calendario');
  const p = pagina(o, b);
  assert.equal(p.schede.attiva, 'settimana');
  assert.equal(p.schede.voci[0].id, 'settimana');
  assert.equal(p.blocchi[0].tipo, 'passo');
  const m = await o.apri('#/calendario/mese');
  assert.equal(pagina(o, m).blocchi[0].tipo, 'mese');
  const arrivo = p.blocchi.find((x) => x.titolo === 'In arrivo');
  const nella = p.blocchi[1].righe.map((r) => r.id);
  for (const r of arrivo?.blocchi[0].righe || []) assert.ok(!nella.some((x) => x.endsWith(r.id)), r.titolo);
});

test('«Tutto insieme»: due misure per volta, ognuna con scala e frase; mai una correlazione', async () => {
  const o = await ospite(await datiDiProva());
  const b = await o.apri('#/progressi/recupero');
  const g = () => blocchi(o, b).find((x) => x?.genere === 'insieme');
  assert.equal(g().serie.length, 2);
  for (const s of g().serie) {
    assert.ok(s.alto && s.basso && s.frase, s.nome);
    assert.ok(s.tinta);
  }
  const c = blocchi(o, b).find((x) => x?.tipo === 'chips' && /due misure/.test(x.nome));
  await o.tocca(b, c.azione, c.opzioni.length - 1);
  assert.equal(g().serie.length, 2);
  assert.equal(g().serie.at(-1).nome, c.opzioni.at(-1).etichetta);
  assert.ok(!/correlat|\br = |dipende/i.test(JSON.stringify(g())));
});

test('Garmin: il codice letto da un altro telefono collega; negato o chiuso non cambia nulla', async () => {
  for (const [r, frase] of [
    ['negata', /[Ff]otocamera/],
    ['chiusa', null],
  ]) {
    const o = await ospite(await datiDiProva(), { nativo: { 'garmin-leggi-qr': r } });
    const b = await o.apri('#/profilo/garmin');
    await premi(o, b, /Leggi il codice/);
    assert.deepEqual(o.errori, []);
    if (frase) assert.match(JSON.stringify(o.messaggi.findLast((m) => m.tipo === 'avviso') || pagina(o, b)), frase);
  }
  const o = await ospite(await datiDiProva(), {
    nativo: { 'garmin-stato': { url: 'https://esempio.invalid', token: true, ultimaProva: '2026-01-01T10:00:00.000Z' }, 'garmin-qr': true },
  });
  const b = await o.apri('#/profilo/garmin');
  assert.ok(!/token.{0,5}":"[^"]/.test(testo(o, b)));
  await premi(o, b, /Mostra il codice/);
  assert.deepEqual(o.errori, []);
});

test('Riepilogo della settimana: che cosa hai fatto, che cosa è cambiato e una proposta sola', async () => {
  const d = await datiDiProva();
  const w = d.workouts.filter((x) => x.status === 'completata').sort((x, y) => y.date.localeCompare(x.date))[0];
  const o = await ospite(d);
  const b = await o.apri(`#/calendario/riepilogo/${w.date}`);
  const t = testo(o, b);
  assert.match(t, /La tua settimana/);
  assert.match(t, /Che cosa è cambiato/);
  assert.ok(blocchi(o, b).filter((x) => x?.tipo === 'suggerimento').length <= 1);
  assert.ok(!/punteggio|voto|colpa/i.test(t));
  const vuota = await o.apri('#/calendario/riepilogo/2001-01-01');
  assert.match(testo(o, vuota), /Niente di registrato/);
  const c = await o.apri(`#/calendario/settimana/${w.date}`);
  await premi(o, c, /Com'è andata questa settimana/);
  assert.ok(o.messaggi.some((m) => m.tipo === 'vai' && /riepilogo/.test(m.href)));
});

test('Filmati: si aprono dal telefono, e al ritorno si vede quanti sono', async () => {
  let n = 0;
  const chiesti = [];
  const o = await ospite(await datiDiProva(), {
    nativo: {
      'filmati-conta': () => n,
      filmati: (x) => {
        chiesti.push(x);
        n = 2;
        return n;
      },
    },
  });
  const b = await o.apri('#/esercizi/back_squat');
  const riga = () =>
    blocchi(o, b)
      .filter((x) => x?.tipo === 'lista')
      .flatMap((x) => x.righe)
      .find((x) => x.titolo === 'Filmati');
  assert.equal(riga().valore, undefined);
  await premi(o, b, /^Filmati/);
  assert.equal(chiesti[0].esercizio, 'back_squat');
  assert.equal(riga().valore, '2');
});
