// La memoria (0.66) sull'app nativa: rifiutare tre volte, le preferenze imparate, «Dopo i cambi», il confronto tra due schede.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ospite } from './ospite.mjs';
import { comandi } from './robot.mjs';
import { memoryBackend } from '../../../public/js/data/backends.js';
import { createRepo } from '../../../public/js/data/repo.js';
import { addDays, dateStr, isoWeekday } from '../../../public/js/core/dates.js';
import { serie, voce, seduta, prescrizione } from '../../../tests/aiuti/verita.js';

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
const avviso = (o) => o.messaggi.filter((m) => m.tipo === 'avviso').at(-1);
const impostazioni = (o) => o.disco.kv.find((x) => x.id === 'settings') || {};
const oggi = dateStr();
const dopodomani = isoWeekday(addDays(oggi, 2)); // la seduta non è mai prevista per oggi: conta la proposta sulla scheda

// uno squat due volte a settimana per `settimane`: `kg(settimane fa)` dà un andamento noto
async function atleta({ settimane = 14, kg = () => 100, sets = 3, seconda = false } = {}) {
  const back = memoryBackend();
  const repo = createRepo(back);
  const plan = prescrizione('back_squat', { ruolo: 'complementare', sets });
  const crea = async (name) => (await repo.createProgram({ name, sessions: [{ id: 'A', name: 'Forza', weekdays: [dopodomani], exercises: [plan] }] })).program;
  const p = await crea('Attuale');
  await repo.setCurrentProgram(p.id, addDays(oggi, -settimane * 7));
  const altra = seconda ? await crea('Vecchia') : null;
  const prog = await repo.getProgram(p.id);
  const pe = prog.active.sessions[0].exercises[0];
  for (let g = settimane * 7; g > 0; g -= 3.5) {
    const w = seduta(addDays(oggi, -Math.floor(g)), [
      voce(
        pe,
        [0, 1, 2].map(() => serie(kg(g / 7), 7, 8)),
      ),
    ]);
    await repo.saveWorkout({
      ...w,
      source: { ...w.source, programId: seconda && g > settimane * 3.5 ? altra.id : p.id, versionId: prog.active.id, sessionId: prog.active.sessions[0].id },
    });
  }
  return { back, repo, p, prog, pe };
}

test('Oggi: al terzo rifiuto la proposta diventa una preferenza; si annulla e si toglie dal Profilo', async () => {
  const { back, repo } = await atleta();
  await repo.saveSettings({
    campoInCalendario: false,
    rifiuti: [40, 20].map((n) => ({ k: 'serie-piu:back_squat', data: addDays(oggi, -n) })),
    lastBackupAt: `${oggi}T08:00:00Z`,
  });
  const o = await ospite(await back.dump());
  const s = await o.apri('#/oggi');
  if (!/Squat/.test(testo(o, s))) await o.tocca(s, trova(o, s, /^Altri suggerimenti/));
  const cerca = (x) => {
    if (!x || typeof x !== 'object') return null;
    if (x.tipo === 'suggerimento' && /^scheda:/.test(x.id)) return x;
    for (const y of Object.values(x)) {
      const z = cerca(y);
      if (z) return z;
    }
    return null;
  };
  const carta = cerca(o.pagine.get(s));
  assert.ok(carta, 'manca la proposta sulla scheda');
  await o.tocca(s, carta.chiudi);
  assert.deepEqual(o.errori, []);
  assert.match(avviso(o).testo, /non lo propongo più/);
  assert.deepEqual(
    impostazioni(o).preferenzeImparate.map((x) => x.k),
    ['serie-piu:back_squat'],
  );
  await o.tocca(s, avviso(o).azione);
  assert.deepEqual(impostazioni(o).preferenzeImparate, []);
  assert.equal(impostazioni(o).rifiuti.length, 2);
});

test('Impostazioni: le preferenze imparate si leggono e si tolgono', async () => {
  const { back, repo } = await atleta();
  await repo.saveSettings({ preferenzeImparate: [{ k: 'nuovo:hip_thrust', dal: oggi, da: 'rifiuti' }] });
  const o = await ospite(await back.dump());
  const s = await o.apri('#/profilo/impostazioni');
  await o.tocca(s, trova(o, s, /^Preferenze imparate/));
  const f = cima(o);
  assert.match(testo(o, f), /Non proporre: Hip thrust/);
  await o.tocca(f, trova(o, f, /^Togli «Non proporre/));
  assert.deepEqual(impostazioni(o).preferenzeImparate, []);
  assert.match(testo(o, f), /Nessuna, per ora/);
  assert.deepEqual(o.errori, []);
});

test("Progressione: dopo un cambio andato male si può rimettere com'era, con il motivo e «Annulla»", async () => {
  const { back, repo, p, prog, pe } = await atleta({ settimane: 24, sets: 3, kg: (fa) => (fa > 12 ? 120 : 120 - (12 - fa) * 1.5) });
  await repo.saveProgramVersion(p.id, {
    sessions: [{ ...prog.active.sessions[0], exercises: [{ ...pe, sets: 4 }] }],
    note: '',
    origin: 'progressione',
    changeLog: [
      {
        id: 'c1',
        at: `${addDays(oggi, -84)}T20:00:00.000Z`,
        tipo: 'serie',
        sessionId: prog.active.sessions[0].id,
        peId: pe.id,
        da: '3',
        a: '4',
        daId: pe.exerciseId,
        aId: pe.exerciseId,
        ruolo: 'complementare',
        motivoId: 'stallo',
        motivo: 'Fermo',
      },
    ],
  });
  const o = await ospite(await back.dump());
  const s = await o.apri(`#/schede/${p.id}/progressione`);
  const n = o.disco.programVersions.length;
  assert.match(testo(o, s), /Dopo i cambi/);
  assert.match(testo(o, s), /↓ Sceso/);
  const cerca = (x) => {
    if (!x || typeof x !== 'object') return null;
    if (x.etichetta === '↓ Sceso') return x;
    for (const y of Object.values(x)) {
      const z = cerca(y);
      if (z) return z;
    }
    return null;
  };
  await o.tocca(s, cerca(o.pagine.get(s)).azione);
  const f = cima(o);
  assert.match(testo(o, f), /Dopo la modifica è sceso/);
  await o.tocca(f, o.pagine.get(f).fatto.azione);
  assert.deepEqual(o.errori, []);
  assert.equal(o.disco.programVersions.length, n + 1);
  const attiva = () => o.disco.programVersions.find((v) => v.id === o.disco.programs.find((x) => x.id === p.id).activeVersionId);
  assert.equal(attiva().sessions[0].exercises[0].sets, 3);
  await o.tocca(s, avviso(o).azione);
  assert.equal(attiva().sessions[0].exercises[0].sets, 4);
});

test('Confronto: due schede, ognuna con le sue sedute', async () => {
  const { back, p } = await atleta({ settimane: 16, seconda: true });
  const o = await ospite(await back.dump());
  const s = await o.apri(`#/progressi/confronto?s=${p.id}`);
  assert.match(testo(o, s), /A · Vecchia/);
  assert.match(testo(o, s), /B · Attuale/);
  assert.deepEqual(o.errori, []);
});
