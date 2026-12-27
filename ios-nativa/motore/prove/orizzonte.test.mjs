// Le prossime settimane, «Sposta» con i giorni consigliati e la seduta saltata (0.65), sull'app nativa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { datiDiProva } from './dati.mjs';
import { ospite } from './ospite.mjs';
import { comandi } from './robot.mjs';
import { dateStr, addDays, weekStart, isoWeekday } from '../../../public/js/core/dates.js';

const trova = (o, id, cerca) => {
  const c = comandi(o.pagine.get(id)).find((x) => cerca.test(x.nome));
  assert.ok(
    c,
    `manca il comando ${cerca}: ${comandi(o.pagine.get(id))
      .map((x) => x.nome)
      .join(' | ')}`,
  );
  return c.f;
};
const testo = (o, id) => JSON.stringify(o.pagine.get(id));
const cima = (o) => o.fogli[o.fogli.length - 1];
const settimane = (o) => o.disco.kv.filter((x) => x.tipo === 'settimana' && !x.annullata);
const avviso = (o) => o.messaggi.filter((m) => m.tipo === 'avviso').at(-1);

// un torneo il sabato della prossima settimana: sempre abbastanza vicino da avere una proposta, in qualunque giorno si lanci la prova
async function conTorneo() {
  const d = await datiDiProva({});
  const sabato = addDays(weekStart(dateStr()), 12);
  d.events = [
    {
      id: 'torneo-prova',
      type: 'torneo',
      title: 'Torneo di prova',
      date: sabato,
      endDate: '',
      status: 'programmato',
      priority: 'A',
      deletedAt: null,
      createdAt: `${dateStr()}T08:00:00Z`,
      updatedAt: `${dateStr()}T08:00:00Z`,
    },
  ];
  return ospite(d);
}

test('Calendario: la settimana del torneo si apre, si applica e «Annulla» riporta la scheda', async () => {
  const o = await conTorneo();
  const versioni = structuredClone(o.disco.programVersions);
  const s = await o.apri('#/calendario');
  assert.match(testo(o, s), /Le prossime settimane/);
  await o.tocca(s, trova(o, s, /^La prossima/));
  const f = cima(o);
  assert.match(testo(o, f), /Che cosa cambia/);
  assert.match(testo(o, f), /Affidabilità/);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  assert.deepEqual(o.errori, []);
  assert.equal(settimane(o).length, 1);
  assert.deepEqual(o.disco.programVersions, versioni, 'la scheda non cambia');
  await o.tocca(s, avviso(o).azione);
  assert.equal(settimane(o).length, 0);
});

test('pagina del torneo: dice che cosa cambia in palestra', async () => {
  const o = await conTorneo();
  const s = await o.apri('#/attivita/torneo-prova');
  assert.match(testo(o, s), /In palestra/);
  assert.deepEqual(o.errori, []);
});

test("«Sposta»: giorni consigliati con ciò che c'è intorno; «Salta» dice che cosa resta e si annulla", async () => {
  const o = await conTorneo();
  const { programs, programVersions } = o.disco;
  const g = programs.find((x) => x.isCurrent);
  const v = programVersions.find((x) => x.id === g.activeVersionId);
  const lunedi = addDays(weekStart(dateStr()), 7);
  const giorno = v.sessions.flatMap((x) => x.weekdays || []).sort()[0];
  const data = addDays(lunedi, giorno - 1);
  assert.equal(isoWeekday(data), giorno);
  const s = await o.apri(`#/calendario/giorno/${data}`);
  const nome = v.sessions.find((x) => x.weekdays?.includes(giorno)).name;
  const apri = async () => {
    await o.tocca(s, trova(o, s, new RegExp(`^${nome}`)));
    return cima(o);
  };
  let f = await apri();
  await o.tocca(f, trova(o, f, /^Sposta a un altro giorno/));
  f = cima(o);
  assert.match(testo(o, f), /Giorni consigliati/);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  assert.ok(o.disco.workouts.some((w) => w.status === 'spostata' && w.plannedDate === data));
  await o.tocca(s, avviso(o).azione);
  f = await apri();
  await o.tocca(f, trova(o, f, /^Salta questa seduta/));
  f = cima(o);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  assert.ok(o.disco.workouts.some((w) => w.status === 'saltata' && w.plannedDate === data));
  if (o.fogli.length) await o.tocca(cima(o), o.pagine.get(cima(o)).fatto.azione);
  assert.deepEqual(o.errori, []);
  assert.ok(avviso(o));
});
