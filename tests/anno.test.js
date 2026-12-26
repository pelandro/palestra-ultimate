// Un anno simulato per ogni profilo di prova, sul motore vero (archivio in memoria): l'atleta è un'ipotesi delle prove, non dell'app.
// Accetta le proposte di carico, salta qualche seduta, fa una pausa di quattro settimane e a volte cambia la settimana.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILI } from './aiuti/profili.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { CATALOGO, CATALOGO_MAP as M } from '../public/js/core/catalog.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { startFromProgram } from '../public/js/data/sessione.js';
import { finishWorkout } from '../public/js/core/workout.js';
import { revisioneScheda, applicaVariazioni } from '../public/js/core/progressione.js';
import { propostaScheda, segnaChiuso } from '../public/js/core/suggerimenti.js';
import { preparaNuovoBlocco } from '../public/js/core/nuovoBlocco.js';
import { pianificaSettimana } from '../public/js/core/settimana.js';
import { addDays, daysBetween } from '../public/js/core/dates.js';
import { p } from '../public/js/core/parametri.js';

const INIZIO = '2026-01-05'; // lunedì
const SETTIMANE = 52;
const PAUSA = [28, 29, 30, 31];

async function anno(profilo, seme) {
  let seed = seme; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const bozza = generaBozza({ profilo, esercizi: CATALOGO });
  const repo = createRepo(memoryBackend());
  const { program } = await repo.createProgram({ name: 'Anno', sessions: bozza.draft.sessions });
  await repo.setCurrentProgram(program.id, INIZIO);
  const forza = new Map(); const carico = new Map(); const chiusi = [];
  const esito = { sedute: 0, proposte: [], cambi: [], salti: [], blocchi: 0 };
  for (let i = 0; i < SETTIMANE; i++) {
    const lun = addDays(INIZIO, i * 7);
    let prog = await repo.getProgram(program.id);
    if (i && i % 8 === 0) { // nuovo blocco: si accettano le proposte
      const r = preparaNuovoBlocco({ version: prog.active, programId: prog.id, exMap: M, workouts: await repo.listWorkouts(), today: lun, interventi: prog.versions.flatMap((v) => v.changeLog || []) });
      assert.ok(r.proposte.filter((x) => x.variazione.tipo === 'sostituisci').length <= p('blocco.sostituzioniMax'));
      if (r.proposte.length) {
        const res = applicaVariazioni(prog.active, r.proposte.map((x) => x.variazione), M, `${lun}T08:00:00.000Z`);
        assert.equal(res.ok, true, res.errors.join());
        await repo.saveProgramVersion(prog.id, { sessions: res.sessions, note: '', origin: 'progressione', changeLog: res.changeLog });
        esito.blocchi++; esito.cambi.push(...res.changeLog);
        prog = await repo.getProgram(program.id);
      }
    }
    if (PAUSA.includes(i)) continue;
    const versioni = prog.versions.length; const contenuto = JSON.stringify(prog.active.sessions);
    const giorni = prog.active.sessions.map((s, k) => ({ s, date: addDays(lun, (s.weekdays?.[0] || Math.min(7, 1 + k * 2)) - 1) }));
    let settimana = null; let fatte = giorni;
    if (i % 9 === 5 && giorni.length > 1) { // una settimana con un giorno in meno
      const date = giorni.slice(1).map((g) => g.date);
      const piano = pianificaSettimana({ version: prog.active, exMap: M, date, minuti: profilo.minutiSeduta });
      settimana = { sessions: piano.sessions };
      fatte = piano.sessions.map((s, k) => ({ s, date: s.data || date[k] || date[0] }));
      assert.ok(fatte.length <= date.length);
    }
    for (const { s, date } of [...fatte].sort((a, b) => a.date.localeCompare(b.date))) {
      if (rnd() < 0.08) continue;
      const w = await startFromProgram(repo, prog.id, prog.active.id, s.id, { date, plannedDate: date, now: `${date}T17:00:00.000Z`, ...(settimana ? { settimana } : {}) });
      const entries = w.entries.map((e) => {
        const ex = M.get(e.exerciseId); const dec = e.caricoProposto?.decisione; const plan = e.plan || {};
        if (!forza.has(e.exerciseId)) forza.set(e.exerciseId, 60 + 60 * rnd());
        const S = forza.get(e.exerciseId);
        // lo stesso esercizio pesante in una seduta e moderato nell'altra ha due carichi diversi, come nell'app
        const chiave = `${e.exerciseId}:${plan.repsMax ?? ''}`;
        const prima = carico.get(chiave) ?? null;
        const L = dec?.kg && ['aumenta', 'riduci', 'rientro'].includes(dec.azione) ? dec.kg : prima ?? Math.round(S * 0.62 / 2.5) * 2.5;
        if (prima && dec?.kg && dec.azione === 'aumenta') esito.salti.push({ ex: e.exerciseId, prima, dopo: dec.kg, caso: dec.caso || null });
        carico.set(chiave, L);
        forza.set(e.exerciseId, S * (1 + 0.004 * Math.max(0, 1 - i / 60)));
        return { ...e, sets: e.sets.map((x, k) => {
          const poss = 30 * (S / L - 1) - 0.4 * k;
          const reps = Math.max(1, Math.min(plan.repsMax ?? 10, Math.floor(poss - 2)));
          const rpe = Math.min(10, Math.max(5, Math.round((10 - (poss - reps)) * 2) / 2));
          const carica = ex.measure.startsWith('kg');
          return { ...x, ...(carica ? { load: L } : {}), autoLoad: false, ...(ex.measure.endsWith('time') ? { durationSec: plan.durationMax ?? 30 } : { reps }), ...(ex.categoria === 'mobilita' ? {} : { rpe }), done: true, doneAt: `${date}T17:20:00.000Z` };
        }) };
      });
      await repo.saveWorkout(finishWorkout({ ...w, entries }, 'completata', `${date}T18:00:00.000Z`));
      esito.sedute++;
    }
    // Oggi, a fine settimana: al massimo una proposta; l'atleta la chiude sempre
    const today = addDays(lun, 6);
    const decisioni = revisioneScheda({ version: prog.active, programId: prog.id, exMap: M, workouts: await repo.listWorkouts(), oggi: today, interventi: prog.versions.flatMap((v) => v.changeLog || []) });
    const prop = propostaScheda({ decisioni, programId: prog.id, dismissed: chiusi, today });
    if (prop) { esito.proposte.push({ id: prop.id, i, today }); chiusi.push(segnaChiuso(prop.id, today)); }
    const dopo = await repo.getProgram(program.id);
    assert.equal(dopo.versions.length, versioni, 'la scheda non cambia senza approvazione');
    assert.equal(JSON.stringify(dopo.active.sessions), contenuto);
  }
  esito.finale = await repo.getProgram(program.id);
  return esito;
}

for (const [nome, profilo] of Object.entries(PROFILI)) test(`un anno: ${nome}`, async (t) => {
  const r = await anno(profilo, 11);
  assert.ok(r.sedute > SETTIMANE, 'ha svolto le sedute');
  // un aumento non supera il tetto della seduta molto facile, o un solo scatto del peso più piccolo
  for (const s of r.salti) assert.ok(s.dopo <= s.prima * 1.1 + 1e-9 || s.dopo - s.prima <= 5, `${s.ex}: ${s.prima} → ${s.dopo}`);
  // chi chiude una proposta non ne vede altre prima di due settimane
  for (const [k, x] of r.proposte.entries()) for (const y of r.proposte.slice(k + 1)) assert.ok(daysBetween(x.today, y.today) >= p('suggerimenti.giorniRifiuto'));
  // la scheda resta riconoscibile: ogni cambio ha un motivo e nessuna seduta si svuota
  for (const c of r.cambi) assert.ok(c.motivo.length > 5);
  const lasciati = r.cambi.filter((c) => c.tipo === 'sostituisci').map((c) => c.daId);
  for (const c of r.cambi.filter((x) => x.tipo === 'sostituisci')) assert.ok(!lasciati.slice(0, lasciati.indexOf(c.daId)).includes(c.aId), `${c.aId}: si torna a un esercizio appena lasciato`);
  assert.ok(r.finale.active.sessions.every((s) => s.exercises.length));
  t.diagnostic(`${nome}: ${r.sedute} sedute, ${r.salti.length} aumenti, ${r.proposte.length} proposte in Oggi, ${r.cambi.length} cambi in ${r.blocchi} blocchi: ${r.cambi.map((c) => `${c.tipo} ${c.daId} ${c.da}→${c.a}`).join('; ')}`);
});
