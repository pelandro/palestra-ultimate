// L'assistente: «Sono fermo», la seduta secondo «Come stai», l'avviso di fine recupero proposto una volta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ospite } from './ospite.mjs';
import { comandi } from './robot.mjs';
import { datiDiProva } from './dati.mjs';
import { dateStr, addDays, isoWeekday } from '../../../public/js/core/dates.js';

const oggi = dateStr();
const wd = isoWeekday(oggi);
const impostazioni = (o) => o.disco.kv.find((x) => x.id === 'settings') || {};
const nomi = (o, i) => comandi(o.pagine.get(i)).map((x) => x.nome);
const premi = async (o, base, nome, valore) => {
  const i = o.fogli.at(-1) || base;
  const c = comandi(o.pagine.get(i)).find((x) => (nome instanceof RegExp ? nome.test(x.nome) : x.nome === nome));
  assert.ok(c, `manca «${nome}» tra ${nomi(o, i).join(' | ')}`);
  await o.tocca(i, c.f, valore);
};
const principale = async (o, b) => {
  const c = o.pagine.get(b).blocchi.find((x) => x.tipo === 'principale');
  await o.tocca(b, c.azione);
};
const scegli = async (o, testo) => {
  const d = o.domande.at(-1);
  const i = d.voci.findIndex((v) => testo.test(v.etichetta));
  assert.ok(i >= 0, `manca ${testo} tra ${d.voci.map((v) => v.etichetta).join(' | ')}`);
  await o.rispondi(d.voci[i].valore ?? i);
};
const testo = (o, i) => JSON.stringify(o.pagine.get(i));
// una seduta della scheda cade oggi, e oggi non c'è ancora niente di fatto
const conSedutaOggi = async () => {
  const d = await datiDiProva();
  for (const v of d.programVersions) for (const [i, s] of v.sessions.entries()) s.weekdays = i ? [((wd + i) % 7) + 1] : [wd];
  d.events = d.events.filter((e) => e.type === 'corsa');
  return d;
};
const sensazioni = (d, valori, data) => {
  (d.recovery ||= []).push({ id: `rec-${data}`, date: data, note: '', createdAt: 'x', updatedAt: 'x', deletedAt: null, ...valori });
};
const bene = { sonno: 4, stanchezza: 2, indolenzimento: 2, recupero: 4 };
const male = { sonno: 2, stanchezza: 4, indolenzimento: 2, recupero: 4 };

test('sono fermo: Oggi lo dice, niente previsto; «Riprendo oggi» rimette tutto e si annulla', async () => {
  const d = await conSedutaOggi();
  const kv = d.kv.find((x) => x.id === 'settings');
  kv.ferme = [{ id: 'f', dal: addDays(oggi, -2), al: '', motivo: 'malattia' }];
  const o = await ospite(d);
  const b = await o.apri('#/oggi');
  assert.match(testo(o, b), /Sei in pausa/);
  assert.ok(!/Inizia la seduta|Riprendi con calma/.test(testo(o, b)));
  assert.match(testo(o, await o.apri(`#/calendario/giorno/${oggi}`)), /In pausa: malattia/);
  await principale(o, b);
  assert.equal(impostazioni(o).ferme[0].al, addDays(oggi, -1));
  assert.match(testo(o, b), /Seduta di oggi/);
  const a = o.messaggi.findLast((m) => m.tipo === 'avviso');
  await o.tocca('', a.azione);
  assert.equal(impostazioni(o).ferme[0].al, '');
});

test('sono fermo: dopo una pausa lunga, riprendere apre la settimana di rientro', async () => {
  const d = await conSedutaOggi();
  d.workouts = d.workouts.filter((w) => w.date < addDays(oggi, -25));
  d.kv.find((x) => x.id === 'settings').ferme = [{ id: 'f', dal: addDays(oggi, -24), al: '', motivo: 'infortunio' }];
  const o = await ospite(d);
  const b = await o.apri('#/oggi');
  await principale(o, b);
  assert.match(testo(o, o.fogli.at(-1)), /Settimana diversa/);
});

test('sono fermo: dal «+», con le date controllate e «Annulla»', async () => {
  const o = await ospite(await conSedutaOggi());
  const b = await o.apri('#/oggi');
  await premi(o, b, /Aggiungi: seduta/);
  const x = o.domande.at(-1);
  assert.ok(x.voci.some((v) => /Mi fermo/.test(v.etichetta)));
  await scegli(o, /Mi fermo/);
  const f = o.fogli.at(-1);
  assert.match(testo(o, f), /Non risultano saltati/);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  assert.equal(impostazioni(o).ferme.length, 1);
  assert.match(testo(o, b), /Sei in pausa/);
});

test('come stai: se è peggio del solito Oggi chiede; il sì toglie una serie ai secondari, il no non cambia niente', async () => {
  for (const [risposta, meno] of [
    [/Sì, togli/, true],
    [/No, resta/, false],
  ]) {
    const d = await conSedutaOggi();
    for (let i = 1; i < 8; i++) sensazioni(d, bene, addDays(oggi, -i));
    sensazioni(d, male, oggi);
    const o = await ospite(d);
    const b = await o.apri('#/oggi');
    assert.match(testo(o, b), /stai peggio del solito/);
    await premi(o, b, risposta);
    assert.ok(!/stai peggio del solito/.test(testo(o, b)), 'si chiede una volta sola');
    assert.equal(/Una serie in meno negli/.test(testo(o, b)), meno);
    await principale(o, b);
    const w = o.disco.workouts.find((x) => x.status === 'in_corso');
    const scheda = d.programVersions.flatMap((v) => v.sessions).find((s) => s.id === w.source.sessionId);
    const serie = (pe) => w.entries.find((e) => e.exerciseId === pe.exerciseId).plan.sets;
    const diff = scheda.exercises.filter((pe) => serie(pe) !== pe.sets);
    assert.equal(diff.length > 0, meno);
    assert.ok(diff.every((pe) => serie(pe) === pe.sets - 1 && !['principale', 'potenza', 'prevenzione'].includes(pe.ruolo)));
  }
});

test('come stai: una giornata normale non fa domande', async () => {
  const d = await conSedutaOggi();
  for (let i = 0; i < 8; i++) sensazioni(d, bene, addDays(oggi, -i));
  const o = await ospite(d);
  assert.ok(!/stai peggio/.test(testo(o, await o.apri('#/oggi'))));
});

test('avviso di fine recupero: si propone al primo recupero, una volta sola', async () => {
  for (const si of [true, false]) {
    const d = await conSedutaOggi();
    delete d.kv.find((x) => x.id === 'settings').avvisoProposto;
    const o = await ospite(d, { nativo: { 'notifiche-autorizza': true } });
    const b = await o.apri('#/oggi');
    await principale(o, b);
    const w = o.disco.workouts.find((x) => x.status === 'in_corso');
    const s = await o.apri(`#/seduta/${w.id}`);
    for (let i = 0; i < 4 && !o.domande.length; i++) await o.tocca(s, o.pagine.get(s).seduta.pannello.fatto);
    assert.match(o.domande.at(-1).titolo, /recupero finisce/);
    await o.rispondi(si);
    assert.equal(!!impostazioni(o).avvisoRecupero, si);
    assert.equal(impostazioni(o).avvisoProposto, true);
  }
});

test('altra palestra: si dicono gli attrezzi, si vede che cosa cambia, si inizia; la scheda resta uguale', async () => {
  const d = await conSedutaOggi();
  const o = await ospite(d);
  const schede = JSON.stringify(o.disco.programVersions);
  const b = await o.apri('#/oggi');
  await o.tocca(b, o.pagine.get(b).blocchi.find((x) => x.tipo === 'principale').altro);
  await premi(o, b, /altra palestra/);
  const f = o.fogli.at(-1);
  const chips = () =>
    o.pagine
      .get(f)
      .blocchi.flatMap((x) => x.blocchi || [x])
      .find((x) => x.tipo === 'chips' && /Attrezzi/.test(x.nome));
  for (const [i, v] of chips().opzioni.entries())
    if (!/Manubri/.test(typeof v === 'string' ? v : v.testo || v.etichetta || JSON.stringify(v))) await o.tocca(f, chips().azione, i);
  assert.match(testo(o, f), /Al posto di/);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  const w = o.disco.workouts.find((x) => x.status === 'in_corso');
  assert.equal(w.adattamento, 'palestra');
  assert.equal(JSON.stringify(o.disco.programVersions), schede);
});

test("richieste a parole: dalle frasi nuove si arriva all'anteprima, che si applica e si annulla", async () => {
  const d = await conSedutaOggi();
  const attuale = d.programs.find((p) => p.isCurrent);
  const v = d.programVersions.find((x) => x.programId === attuale.id);
  const o = await ospite(d);
  const b = await o.apri('#/oggi');
  const chiedi = async (t) => {
    await premi(o, b, /Che cosa vuoi cambiare/);
    const f = o.fogli.at(-1);
    await premi(o, b, /La tua richiesta/, t);
    await premi(o, b, 'Continua');
    return f;
  };
  await chiedi('più recupero tra le serie');
  await premi(o, b, 'Tutti');
  assert.match(testo(o, o.fogli.at(-1)), /Che cosa cambia/);
  const n = o.disco.programVersions.length;
  await o.tocca(o.fogli.at(-1), o.pagine.get(o.fogli.at(-1)).fatto.azione);
  assert.equal(o.disco.programVersions.length, n + 1);
  const a = o.messaggi.findLast((m) => m.tipo === 'avviso');
  await o.tocca('', a.azione);
  assert.equal(o.disco.programs.find((p) => p.isCurrent).activeVersionId, v.id);
  await chiedi('sono malato');
  assert.match(testo(o, o.fogli.at(-1)), /Sono fermo/);
});
