// I 14 scenari chiesti dall'utente per l'evoluzione del motore (0.62–0.67), uno per prova, più il principio che li tiene insieme:
// una modifica locale resta locale. Atleti e schede sono inventati.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generaBozza } from '../public/js/core/generatore.js';
import { CATALOGO, CATALOGO_MAP as M, ruoloDi } from '../public/js/core/catalog.js';
import { contestoScheda } from '../public/js/core/contestoDecisione.js';
import { miglioraScheda, anteprimaCambi } from '../public/js/core/migliora.js';
import { propostaScheda } from '../public/js/core/suggerimenti.js';
import { controlliProgramma } from '../public/js/core/qualitaProgramma.js';
import { seduteEsercizio } from '../public/js/core/progressione.js';
import { exerciseHistory } from '../public/js/core/calc.js';
import { pianificaSettimana } from '../public/js/core/settimana.js';
import { orizzonte, conseguenzeSalto } from '../public/js/core/orizzonte.js';
import { planInRange } from '../public/js/core/pianificazione.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { proponiGiorni } from '../public/js/core/giorniScheda.js';
import { capisci } from '../public/js/core/richieste.js';
import { addDays } from '../public/js/core/dates.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { createRepo } from '../public/js/data/repo.js';
import { p } from '../public/js/core/parametri.js';
import { serie, voce, seduta, vita } from './aiuti/verita.js';
import { simula } from './aiuti/atleta.js';
import { PROFILI } from './aiuti/profili.js';

const OGGI = '2026-06-29'; // lunedì
const GIORNI = { 1: [2], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] };
function scheda(persona) {
  const profilo = { ...persona, giorniDisponibili: persona.giorniDisponibili?.length ? persona.giorniDisponibili : GIORNI[persona.giorniSettimana] }; // i giorni li sceglie la guida
  const bozza = generaBozza({ profilo, esercizi: CATALOGO, misure: { oggi: OGGI } }).draft.sessions;
  const sessions = bozza.map((s, i) => ({ ...s, id: `s${i}`, weekdays: s.weekdays?.length ? s.weekdays : [GIORNI[bozza.length][i]] }));
  return { id: 'P', name: 'Prova', isCurrent: true, activeVersionId: 'V', planPeriods: [{ start: '2020-01-01', end: null }], settimane: [], versions: [{ id: 'V', programId: 'P', number: 1, createdAt: '2020-01-01T00:00:00Z', sessions }] };
}
const sessioni = (program) => program.versions[0].sessions;
// sedute svolte: ogni esercizio con la sua dose, carico `kg(settimane fa)` dove ha senso
function storia(program, settimane, { kg = () => 60, reps = (pe) => pe.repsMax ?? null, rpe = 8 } = {}) {
  const out = [];
  for (let k = settimane; k >= 1; k--) for (const s of sessioni(program)) {
    const d = addDays(OGGI, -7 * k + s.weekdays[0] - 1);
    out.push(seduta(d, s.exercises.map((pe) => { const ex = M.get(pe.exerciseId); return voce(pe, Array.from({ length: pe.sets }, () => serie(ex.measure.startsWith('kg') ? kg(k) : null, reps(pe, k), rpe, pe.durationMax ? { durationSec: pe.durationMax } : {}))); }), { name: s.name, source: { programId: 'P', versionId: 'V', sessionId: s.id } }));
  }
  return out;
}
const decisioni = (program, workouts, altro = {}) => contestoScheda({ program, workouts, exMap: M, oggi: OGGI, ...altro }).decisioni;
const inOggi = (program, workouts) => propostaScheda({ decisioni: decisioni(program, workouts), programId: 'P', today: OGGI });
const migliora = (program, profilo, altro = {}) => miglioraScheda({ program, exMap: M, profilo, oggi: OGGI, ...altro });
const scheletro = (ss) => ss.map((s) => [s.id, s.name, s.weekdays]);
const principali = (ss) => ss.flatMap((s) => s.exercises.filter((pe) => (pe.ruolo || ruoloDi(M.get(pe.exerciseId))) === 'principale').map((pe) => pe.exerciseId)).sort();

test('1. principiante con pochi dati: lo dice, resta semplice e non cambia nulla', () => {
  const profilo = PROFILI['principiante massa']; const program = scheda(profilo); const w = storia(program, 1);
  assert.ok(decisioni(program, w).every((d) => d.azione === 'dati' || !d.proposta)); assert.equal(inOggi(program, w), null);
  assert.ok(sessioni(program).every((s) => s.exercises.length <= 8 && !s.exercises.some((pe) => pe.leggere)));
});

test('2. esperto con tre anni di storico: veloce, e una seduta storta non cambia il giudizio', () => {
  const profilo = PROFILI.avanzato; const program = scheda(profilo); const w = storia(program, 156, { kg: (k) => 60 + Math.floor((156 - k) / 8) * 2.5, reps: (pe, k) => (pe.repsMax ? pe.repsMin + (k % 3) : null) });
  assert.ok(w.length >= 156 * 3, String(w.length)); const t = Date.now(); const prima = decisioni(program, w); migliora(program, profilo, { workouts: w }); assert.ok(Date.now() - t < 4000, `${Date.now() - t} ms`);
  const ultima = w.at(-1); const storta = { ...ultima, entries: ultima.entries.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, reps: s.reps ? Math.max(1, s.reps - 3) : s.reps, rpe: 10 })) })) };
  const dopo = decisioni(program, [...w.slice(0, -1), storta]);
  assert.ok(!dopo.some((d, i) => ['cala', 'varia'].includes(d.azione) && d.azione !== prima[i].azione));
});

test('3. forza e massa insieme: la forza decide i principali, la massa aggiunge, nessun lavoro doppio', () => {
  const profilo = PROFILI['intermedio forza e massa']; const program = scheda(profilo); const ids = controlliProgramma({ version: program.versions[0], exMap: M, profile: profilo }).map((c) => c.id);
  assert.ok(!ids.some((id) => /^(doppio|quasi-uguali):/.test(id)), ids.join()); assert.ok(principali(sessioni(program)).length >= 3);
});

test('4. Ultimate con partite e torneo: gambe pesanti lontane dalla gara, in tutta la settimana', () => {
  const profilo = PROFILI['mantenimento con gare']; const program = scheda(profilo);
  assert.ok(!controlliProgramma({ version: program.versions[0], exMap: M, profile: profilo }).some((c) => c.id.startsWith('partita-stesso')));
  const events = [{ id: 'T', type: 'torneo', title: 'Torneo', date: '2026-07-04', endDate: '2026-07-05', status: 'programmato', priority: 'A', deletedAt: null }];
  const [questa] = orizzonte({ program, programs: [program], events, profilo, exMap: M, oggi: OGGI });
  assert.equal(questa.tipo, 'gara'); if (questa.piano?.date) assert.ok(questa.piano.date.every((d) => d <= '2026-07-02'));
});

test('5. sedute saltate: nessun arretrato, la settimana dopo è la scheda', () => {
  const profilo = PROFILI.ultimate; const program = scheda(profilo); const occ = planInRange([program], [], OGGI, addDays(OGGI, 6), OGGI).items;
  const rec = { id: 'x', date: occ[0].date, plannedDate: occ[0].date, status: 'saltata', entries: [], source: { programId: 'P', versionId: 'V', sessionId: occ[0].sessionId }, createdAt: `${OGGI}T10:00:00Z`, updatedAt: `${OGGI}T10:00:00Z` };
  const c = conseguenzeSalto({ occ: occ[0], program, programs: [program], workouts: [rec], profilo, exMap: M, oggi: OGGI, motivo: 'Impegni' });
  const quante = (xs) => xs.reduce((t, s) => t + s.exercises.reduce((k, pe) => k + pe.sets, 0), 0);
  if (c.foglio) assert.ok(quante(c.foglio.sessions) <= quante(sessioni(program).filter((s) => s.id !== occ[0].sessionId)));
  const dopo = planInRange([program], [rec], addDays(OGGI, 7), addDays(OGGI, 13), OGGI).items; assert.deepEqual(dopo.map((o) => o.sessionId), sessioni(program).map((s) => s.id)); assert.ok(dopo.every((o) => !o.settimana));
});

test('6. poco tempo: resta l\'essenziale e il tempo è rispettato', () => {
  const profilo = PROFILI.ultimate; const program = scheda(profilo); const version = program.versions[0];
  const r = pianificaSettimana({ version, exMap: M, date: [OGGI, '2026-07-02'], minuti: 45 });
  assert.ok(r.sessions.every((s) => durataSeduta(s, M).minuti <= 45), r.sessions.map((s) => durataSeduta(s, M).minuti).join());
  const restano = r.sessions.flatMap((s) => s.exercises.map((pe) => M.get(pe.exerciseId))); for (const g of ['gambe']) assert.ok(restano.some((e) => e.gruppo === g && e.categoria === 'forza')); assert.ok(r.cambi.length);
});

test('7. chi cresce con costanza non viene disturbato', () => {
  for (const seme of [1, 2, 3, 4]) { const { decisioni: ds } = vita({ forza: (s) => 1 + 0.012 * s, seme, settimane: 16 }); const strane = ds.filter(({ d }) => ['varia', 'cala'].includes(d.azione)); assert.ok(strane.length <= ds.length * 0.05, `seme ${seme}: ${strane.length} su ${ds.length}`); }
});

test('8. stallo: una causa e una proposta, non un elenco', () => {
  const { workouts, decisioni: ds } = vita({ forza: () => 1, seme: 3, settimane: 26, cv: 0.01 }); const fermi = ds.filter(({ d }) => d.stallo);
  assert.ok(workouts.length && fermi.length); for (const { d } of fermi) { assert.ok(d.causa); assert.ok(!Array.isArray(d.proposta)); assert.ok(d.motivo && d.sicurezza); }
});

test('9. peggioramento ripetuto: è un calo, non uno stallo, e non si aggiunge mai lavoro', () => {
  let cali = 0;
  for (const seme of [1, 2, 3, 4]) for (const { d } of vita({ forza: (s) => (s < 4 ? 1 : 1 - 0.015 * (s - 4)), seme, settimane: 18 }).decisioni) if (d.azione === 'cala') { cali++; assert.ok(!(d.proposta?.tipo === 'serie' && d.proposta.delta > 0)); assert.ok(!d.stallo); }
  assert.ok(cali > 10, String(cali));
});

test('10. ritorno da una pausa: riparte più leggero e risale in fretta', async () => {
  const PAUSA = [10, 11, 12, 13]; const { out } = await simula({ settimane: 24, salta: (i) => PAUSA.includes(i) });
  const prima = out.filter((o) => o.i === 9).at(-1).L; const rientro = out.find((o) => o.i === 14);
  assert.equal(rientro.azione, 'rientro'); assert.ok(rientro.L < prima && rientro.L >= prima * 0.6, `${prima} → ${rientro.L}`);
  assert.ok(out.some((o) => o.i > 14 && o.i <= 20 && o.L >= prima), 'entro sei settimane è tornato al carico di prima');
});

test('11. cambio di obiettivo a metà ciclo: pochi cambi, la struttura e i carichi restano', () => {
  const prima = PROFILI.ultimate; const program = scheda(prima); const w = storia(program, 5); const copia = structuredClone([program, w]);
  const r = migliora(program, { ...prima, obiettivoPrimario: 'Massa muscolare', obiettiviSecondari: [] }, { workouts: w });
  assert.ok(r.cambi.length <= p('migliora.cambiMax')); const res = anteprimaCambi({ program, variazioni: r.cambi.flatMap((c) => c.variazioni), exMap: M, profilo: prima, oggi: OGGI });
  assert.deepEqual(scheletro(res.sessions), scheletro(sessioni(program))); assert.deepEqual(principali(res.sessions), principali(sessioni(program))); assert.deepEqual([program, w], copia, 'niente si applica da solo');
});

test('12. esercizio sostituito: le due storie non si mescolano, e tornando indietro la vecchia è ancora lì', () => {
  const program = scheda(PROFILI.ultimate); const w = storia(program, 6, { kg: () => 80 }); const s = sessioni(program)[0]; const pe = s.exercises.find((x) => M.get(x.exerciseId).measure === 'kg_reps'); const nuovo = M.get(pe.exerciseId).equivalents.map((id) => M.get(id)).find((e) => e?.measure === 'kg_reps' && !s.exercises.some((x) => x.exerciseId === e.id));
  const res = anteprimaCambi({ program, variazioni: [{ tipo: 'sostituisci', peId: pe.id, aExerciseId: nuovo.id, motivoId: 'esigenze', motivo: 'Non mi piace' }], exMap: M, oggi: OGGI }); const p2 = { ...program, versions: [{ ...program.versions[0], sessions: res.sessions }] };
  const d = decisioni(p2, w).find((x) => x.peId === pe.id); assert.equal(d.exerciseId, nuovo.id); assert.equal(d.azione, 'dati'); assert.ok(!d.carico);
  assert.ok(exerciseHistory(w, pe.exerciseId).length >= 6); assert.ok(seduteEsercizio(w, pe.exerciseId, pe).length >= 6);
});

test('13. dati incompleti o strani: nessun valore inventato e nessuna proposta da un errore di battitura', () => {
  const program = scheda(PROFILI.ultimate); const w = storia(program, 5, { kg: () => 60, rpe: null });
  assert.ok(decisioni(program, w).every((d) => !d.carico || d.carico.a <= 66)); const u = w.at(-1); u.entries = u.entries.map((e) => ({ ...e, sets: e.sets.map((x, i) => (i ? x : { ...x, load: x.load ? 6000 : x.load })) }));
  assert.ok(decisioni(program, w).every((d) => !d.carico || d.carico.a <= 66), 'il carico assurdo non entra nelle proposte');
  assert.deepEqual(decisioni(program, []).filter((d) => d.carico), []);
});

test('14. modifiche a mano: restano come le hai scritte, qualunque schermata si apra', async () => {
  const profilo = PROFILI.ultimate; const repo = createRepo(memoryBackend()); const { program } = await repo.createProgram({ name: 'Mia', sessions: sessioni(scheda(profilo)) }); await repo.setCurrentProgram(program.id, '2026-05-01');
  const v = (await repo.getProgram(program.id)).active; const mie = structuredClone(v.sessions); mie[0].exercises[0].sets = 5; mie[0].exercises.pop();
  await repo.saveProgramVersion(program.id, { sessions: mie, note: 'a mano' }); const ora = await repo.getProgram(program.id); const copia = structuredClone(ora); const w = storia({ ...ora, versions: [ora.active] }, 6);
  contestoScheda({ program: ora, workouts: w, exMap: M, oggi: OGGI }); migliora(ora, profilo, { workouts: w }); orizzonte({ program: ora, programs: [ora], workouts: w, profilo, exMap: M, oggi: OGGI }); proponiGiorni({ sessions: ora.active.sessions, exMap: M, profilo, giorni: [1, 2, 3, 4, 5] });
  assert.deepEqual(ora, copia); assert.deepEqual((await repo.getProgram(program.id)).active.sessions, copia.active.sessions); assert.equal(ora.active.sessions[0].exercises[0].sets, 5);
});

test('una modifica locale resta locale: cambia un esercizio e tutto il resto della programmazione è identico', () => {
  for (const nome of ['ultimate', 'intermedio forza e massa', 'poco tempo']) {
    const program = scheda(PROFILI[nome]); const w = storia(program, 6); const ss = sessioni(program); const s = ss[0]; const pe = s.exercises.at(-1); const prima = decisioni(program, w); const m = { motivoId: 'esigenze', motivo: 'Richiesta tua' };
    const altro = M.get(pe.exerciseId).measure === 'kg_reps' ? 'db_curl' : 'dead_bug'; const nuovo = [altro, 'plank', 'cable_crunch'].find((id) => M.has(id) && !ss.some((x) => x.exercises.some((y) => y.exerciseId === id)));
    const casi = [[{ tipo: 'serie', peId: pe.id, delta: 1, ...m }], [{ tipo: 'togli', peId: pe.id, ...m }], [{ tipo: 'sostituisci', peId: pe.id, aExerciseId: nuovo, ...m }], [{ tipo: 'aggiungi', aSessionId: s.id, aExerciseId: nuovo, ...m }]];
    for (const variazioni of casi) {
      const res = anteprimaCambi({ program, variazioni, exMap: M, profilo: PROFILI[nome], oggi: OGGI }); assert.equal(res.ok, true, res.errors?.join()); const dove = `${nome}, ${variazioni[0].tipo}`;
      assert.deepEqual(scheletro(res.sessions), scheletro(ss), dove); assert.deepEqual(res.sessions.slice(1), ss.slice(1), `${dove}: le altre sedute`);
      const resto = (xs) => xs.filter((x) => x.id !== pe.id && x.exerciseId !== nuovo); assert.deepEqual(resto(res.sessions[0].exercises), resto(s.exercises), `${dove}: gli altri esercizi`);
      const dopo = decisioni({ ...program, versions: [{ ...program.versions[0], sessions: res.sessions }] }, w); const altre = (ds) => ds.filter((d) => d.exerciseId !== pe.exerciseId && d.exerciseId !== nuovo); assert.deepEqual(altre(dopo), altre(prima), `${dove}: carichi e proposte degli altri`);
    }
  }
});

test('anche una richiesta a parole resta locale: «più quadricipiti» tocca solo ciò che dichiara', () => {
  const profilo = { ...PROFILI.ultimate, giorniPartita: [] }; const program = scheda(profilo); const ss = sessioni(program);
  const r = capisci('voglio far crescere maggiormente i quadricipiti', { sessions: ss, esercizi: CATALOGO, oggi: OGGI }); assert.deepEqual(r.muscoli, ['quadricipiti']);
  const { cambi } = migliora(program, { ...profilo, muscoliCrescere: r.muscoli }, { solo: { cresce: r.muscoli } }); assert.ok(cambi.every((c) => c.id === 'cresce:quadricipiti'));
  const variazioni = cambi.flatMap((c) => c.variazioni); const toccati = new Set(variazioni.map((v) => v.peId)); if (!cambi.length) return;
  const { sessions } = anteprimaCambi({ program, variazioni, exMap: M, profilo, oggi: OGGI }); assert.deepEqual(scheletro(sessions), scheletro(ss));
  const prima = new Map(ss.flatMap((s) => s.exercises.map((x) => [x.id, x]))); for (const x of sessions.flatMap((s) => s.exercises)) if (prima.has(x.id) && !toccati.has(x.id)) assert.deepEqual(x, prima.get(x.id));
});
