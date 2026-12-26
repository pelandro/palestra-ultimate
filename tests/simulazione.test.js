// Sedici settimane di sedute vere (repo, sedute dalla scheda, proposte dell'app): chi progredisce non deve sentirsi dire «varia»,
// con il campionato gli aumenti devono arrivare e senza RPE la domanda sul margine basta per salire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { startFromProgram } from '../public/js/data/sessione.js';
import { finishWorkout } from '../public/js/core/workout.js';
import { addDays } from '../public/js/core/dates.js';
import { newPrescription } from '../public/js/core/programs.js';
import { CATALOGO_MAP } from '../public/js/core/catalog.js';
import { margineBasta } from '../public/js/core/progressione.js';

async function simula({ exId = 'back_squat', plan = { sets: 4, repsMin: 3, repsMax: 6, rpe: 8 }, settimane = 16, atleta, eventi = () => [] }) {
  const repo = createRepo(memoryBackend());
  const pe = { ...newPrescription(CATALOGO_MAP.get(exId)), ...plan, id: 'pe1' };
  const { program, version } = await repo.createProgram({ name: 'Simulazione', sessions: [{ id: 's1', name: 'A', order: 0, weekdays: [1], exercises: [pe] }] });
  let d = '2026-03-02';
  for (const e of eventi(d, settimane)) await repo.saveEvent(e);
  const sedute = [];
  for (let i = 0; i < settimane; i++, d = addDays(d, 7)) {
    let w = await startFromProgram(repo, program.id, version.id, 's1', { date: d, plannedDate: d, now: `${d}T17:00:00.000Z` });
    const proposta = w.entries[0].caricoProposto;
    const sets = atleta({ sets: w.entries[0].sets, i, dec: proposta?.decisione, plan: w.entries[0].plan });
    w = { ...w, entries: [{ ...w.entries[0], sets: sets.map((s) => ({ ...s, done: true, doneAt: `${d}T17:10:00.000Z` })) }] };
    sedute.push({ azione: proposta?.decisione?.azione || null, margine: !!proposta?.decisione?.margine, carico: Math.max(...w.entries[0].sets.map((s) => s.load || 0)) });
    await repo.saveWorkout(finishWorkout(w, 'completata', `${d}T18:00:00.000Z`));
  }
  return sedute;
}

// doppia progressione eseguita bene: una ripetizione in più a seduta, poi il carico proposto e si ricomincia dal basso
const doppia = (rpe) => ({ sets, i, dec, plan }) => sets.map((s) => {
  let load = s.load ?? 100;
  let reps = s.reps;
  const sale = dec?.azione === 'aumenta' ? dec.kg : dec?.margine && margineBasta(2, dec.margine.rpe) ? dec.margine.a : null;
  if (sale) { load = sale; reps = plan.repsMin; } else if (i) reps = Math.min(plan.repsMax, (s.reps || plan.repsMin) + 1);
  return { ...s, load, reps: reps || plan.repsMin, rpe };
});

test('doppia progressione per 16 settimane: mai «varia», il carico sale più volte', async () => {
  const s = await simula({ atleta: doppia(8) });
  assert.equal(s.filter((x) => x.azione === 'varia').length, 0);
  assert.ok(s[s.length - 1].carico >= s[0].carico + 5, `carico finale ${s[s.length - 1].carico}`);
});

test('senza RPE: l\'app chiede le ripetizioni di riserva e con il margine si sale', async () => {
  const s = await simula({ atleta: doppia(null) });
  assert.ok(s.some((x) => x.margine), 'compare la domanda');
  assert.equal(s.filter((x) => x.azione === 'varia').length, 0);
  assert.ok(s[s.length - 1].carico > s[0].carico);
});

test('con una partita ogni sabato gli aumenti arrivano comunque', async () => {
  const eventi = (d, n) => Array.from({ length: n + 2 }, (_, i) => ({ type: 'partita', title: 'Campionato', date: addDays(d, i * 7 + 5), status: 'programmato' }));
  const s = await simula({ atleta: doppia(8), eventi });
  assert.ok(s.filter((x) => x.azione === 'aumenta').length >= 2, JSON.stringify(s.map((x) => x.azione)));
});

test('chi ripete sempre gli stessi numeri viene riconosciuto fermo, ma dopo settimane e non dopo poche sedute', async () => {
  const s = await simula({ atleta: ({ sets }) => sets.map((x) => ({ ...x, load: x.load ?? 100, reps: 4, rpe: 8.5 })), settimane: 16 });
  const prima = s.findIndex((x) => x.azione === 'varia');
  assert.ok(prima >= 7 && prima <= 13, JSON.stringify(s.map((x) => x.azione)));
});

test('nella prevenzione a tempo restare uguali non è mai uno stallo', async () => {
  const s = await simula({ exId: 'copenhagen_plank', plan: { sets: 3, durationMin: 20, durationMax: 40, repsMin: null, repsMax: null, rpe: null }, settimane: 7, atleta: ({ sets }) => sets });
  assert.equal(s.filter((x) => x.azione === 'varia').length, 0);
});
