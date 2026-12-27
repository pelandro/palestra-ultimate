// «Migliora questa scheda» (0.64): pochi cambi, ognuno provato; sedute, giorni e lavori principali restano. E come si torna indietro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { miglioraScheda } from '../public/js/core/migliora.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { applicaVariazioni } from '../public/js/core/progressione.js';
import { controlliProgramma } from '../public/js/core/qualitaProgramma.js';
import { interventiDi } from '../public/js/core/contestoDecisione.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { ruoloDi, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { MUSCOLI_CRESCITA } from '../public/js/core/profile.js';
import { p } from '../public/js/core/parametri.js';
import { addDays } from '../public/js/core/dates.js';
import { createRepo } from '../public/js/data/repo.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { serie, prescrizione, voce, seduta } from './aiuti/verita.js';

const esercizi = [...CATALOGO_MAP.values()];
const oggi = '2026-06-29';
const PROFILO = { sport: 'Ultimate', obiettivoPrimario: 'Prestazione nello sport', giorniSettimana: 2, minutiSeduta: 60, esperienzaPalestra: '1–3 anni', giorniDisponibili: [1, 5], giorniCampo: [2, 4] };
const schedaDi = (profilo) => { let n = 0; const v = { id: 'v1', programId: 'p1', number: 1, sessions: generaBozza({ profilo, esercizi, misure: { oggi } }).draft.sessions.map((s) => ({ ...s, id: `s${n++}` })) }; return { id: 'p1', activeVersionId: 'v1', versions: [v] }; };
const migliora = (program, profilo, altro = {}) => miglioraScheda({ program, exMap: CATALOGO_MAP, profilo, oggi, ...altro });
const tutte = (r) => r.cambi.flatMap((c) => c.variazioni);
const nomi = (ss) => ss.map((s) => `${s.name}|${(s.weekdays || []).join()}`);
const principali = (ss) => ss.flatMap((s) => s.exercises.filter((pe) => (pe.ruolo || ruoloDi(CATALOGO_MAP.get(pe.exerciseId))) === 'principale').map((pe) => `${pe.id}:${pe.exerciseId}`)).sort();

test('una scheda appena creata per lo stesso profilo non ha nulla da migliorare, e lo si dice', () => {
  const r = migliora(schedaDi(PROFILO), PROFILO);
  assert.deepEqual(r.cambi, []); assert.match(r.nota, /tienila così/);
});

test('quadricipiti da far crescere: un cambio con motivo, dati, affidabilità ed effetti, nello stesso tempo', () => {
  const profilo = { ...PROFILO, muscoliCrescere: ['quadricipiti'] };
  const r = migliora(schedaDi(PROFILO), profilo);
  assert.equal(r.cambi.length, 1);
  const c = r.cambi[0];
  for (const k of ['titolo', 'perche', 'dati', 'affidabilita']) assert.ok(c[k]?.length, k);
  assert.match(c.effetti[0], /^Quadricipiti: da 9 a 11 serie a settimana$/);
  assert.match(c.perche, /Il tempo resta lo stesso: in cambio/);
  assert.ok(c.effetti.some((t) => /^Polpacci: da /.test(t)), `chi perde serie si dice sempre: ${c.effetti}`);
});

test('un esercizio da evitare si cambia in tutte le sedute con lo stesso', () => {
  const forza = { sport: 'Nessuno sport', obiettivoPrimario: 'Forza', giorniSettimana: 3, minutiSeduta: 75, esperienzaPalestra: 'Più di 3 anni' };
  const program = schedaDi(forza);
  const volte = program.versions[0].sessions.flatMap((s) => s.exercises).filter((x) => x.exerciseId === 'back_squat').length;
  const r = migliora(program, { ...forza, eserciziEvitati: ['back_squat'] });
  const c = r.cambi.find((x) => x.id === 'cambia:back_squat');
  assert.ok(volte > 1 && c); assert.equal(c.variazioni.length, volte);
  assert.equal(new Set(c.variazioni.map((v) => v.aExerciseId)).size, 1);
});

test('meno tempo: si accorcia finché si può; se toglierebbe troppo lo si dice', () => {
  const inizio = { sport: 'Nessuno sport', obiettivoPrimario: 'Forma fisica generale', giorniSettimana: 2, minutiSeduta: 45, esperienzaPalestra: 'Nessuna o quasi' };
  const program = schedaDi(inizio); const r = migliora(program, { ...inizio, minutiSeduta: 40 });
  const res = applicaVariazioni(program.versions[0], tutte(r), CATALOGO_MAP, oggi);
  assert.ok(res.ok && r.cambi.length); for (const s of res.sessions) assert.ok(durataSeduta(s, CATALOGO_MAP).secondi <= 40 * 60, s.name);
  const corta = migliora(schedaDi(PROFILO), { ...PROFILO, minutiSeduta: 40 });
  assert.match(corta.nota, /oltre i 40 minuti/);
});

test('un esercizio in calo: meno serie, e i muscoli scelti non ricevono lavoro proprio lì', () => {
  const plan = prescrizione('back_squat', { sets: 4 });
  const program = { id: 'p1', activeVersionId: 'v1', versions: [{ id: 'v1', programId: 'p1', number: 1, sessions: [{ id: 's1', name: 'A', weekdays: [1], exercises: [plan, prescrizione('panca_manubri')] }] }] };
  const workouts = Array.from({ length: 10 }, (_, i) => { const w = seduta(addDays(oggi, -7 * (10 - i)), [voce(plan, [0, 1, 2, 3].map(() => serie(100 - i * 2.5, 6, 9.5)))]); w.source = { programId: 'p1', versionId: 'v1', sessionId: 's1' }; return w; });
  const r = migliora(program, { ...PROFILO, giorniSettimana: 1, muscoliCrescere: ['quadricipiti'] }, { workouts });
  const su = r.cambi.flatMap((c) => c.variazioni).filter((v) => v.peId === plan.id && v.tipo === 'serie');
  assert.ok(su.every((v) => v.delta < 0), JSON.stringify(su));
});

test('le serie in più si lasciano lavorare: prima di tre settimane non se ne aggiungono altre', () => {
  const profilo = { ...PROFILO, muscoliCrescere: ['quadricipiti'] };
  const program = schedaDi(PROFILO);
  const applica = (r) => { const res = applicaVariazioni(program.versions[0], tutte(r), CATALOGO_MAP, `${oggi}T10:00:00.000Z`); return { id: 'p1', activeVersionId: 'v2', versions: [program.versions[0], { id: 'v2', programId: 'p1', number: 2, sessions: res.sessions, changeLog: res.changeLog }] }; };
  const dopo = applica(migliora(program, profilo));
  const subito = migliora(dopo, profilo, { oggi: addDays(oggi, 7) });
  assert.deepEqual(subito.cambi, []); assert.match(subito.nota, /recente/);
  assert.doesNotMatch(migliora(dopo, profilo, { oggi: addDays(oggi, p('migliora.attesaGiorni') + 1) }).nota || '', /recente/);
});

test('con una gara vicina non si aggiunge lavoro', () => {
  const events = [{ id: 'e1', type: 'torneo', title: 'Torneo', date: addDays(oggi, 4), endDate: addDays(oggi, 5), status: 'programmato', priority: 'A', deletedAt: null }];
  const r = migliora(schedaDi(PROFILO), { ...PROFILO, muscoliCrescere: ['quadricipiti'] }, { events });
  assert.deepEqual(r.cambi, []); assert.match(r.nota, /non è il momento di aggiungere lavoro/);
});

test('90 schede inventate: al massimo tre cambi, struttura e principali fermi, niente problemi nuovi, tempi rispettati', () => {
  let seme = 5; const rnd = () => (seme = (seme * 1103515245 + 12345) % 2147483648) / 2147483648; const un = (a) => a[Math.floor(rnd() * a.length)];
  const mus = Object.keys(MUSCOLI_CRESCITA); let conCambi = 0;
  for (let i = 0; i < 90; i++) {
    const base = { sport: un(['Ultimate', 'Nessuno sport']), obiettivoPrimario: un(['Forza', 'Massa muscolare', 'Prestazione nello sport', 'Forma fisica generale']), giorniSettimana: un([1, 2, 3, 4]), minutiSeduta: un([45, 60, 75]), esperienzaPalestra: un(['Nessuna o quasi', '1–3 anni', 'Più di 3 anni']), giorniCampo: un([[], [2, 4]]) };
    const program = schedaDi(base); const v = program.versions[0];
    const profilo = { ...base, muscoliCrescere: [un(mus)], minutiSeduta: un([base.minutiSeduta, base.minutiSeduta, 45]) };
    const r = migliora(program, profilo); const dove = `${i} ${JSON.stringify(profilo)}`;
    assert.ok(r.cambi.length <= p('migliora.cambiMax'), dove);
    assert.ok(r.cambi.length || r.nota, dove);
    if (r.cambi.length) conCambi++;
    const res = applicaVariazioni(v, tutte(r), CATALOGO_MAP, oggi);
    assert.ok(res.ok, dove); assert.deepEqual(nomi(res.sessions), nomi(v.sessions), dove); assert.deepEqual(principali(res.sessions), principali(v.sessions), dove);
    for (const s of res.sessions) { const prima = durataSeduta(v.sessions.find((x) => x.id === s.id), CATALOGO_MAP).secondi; assert.ok(durataSeduta(s, CATALOGO_MAP).secondi <= Math.max(prima, profilo.minutiSeduta * 60), `${dove} ${s.name}`); }
    const importanti = (ss) => controlliProgramma({ version: { sessions: ss }, exMap: CATALOGO_MAP, profile: profilo }).filter((c) => c.livello !== 'suggerimento' && !c.id.startsWith('copertura-muscoli')).map((c) => c.id);
    const noti = new Set(importanti(v.sessions)); assert.deepEqual(importanti(res.sessions).filter((id) => !noti.has(id)), [], dove);
    for (const c of r.cambi) assert.ok(applicaVariazioni(v, c.variazioni, CATALOGO_MAP, oggi).ok, `${dove}: «${c.titolo}» da solo`);
  }
  assert.ok(conCambi >= 45, `solo ${conCambi} schede con un cambio`);
});

test('«Annulla» toglie la versione appena creata; se è già stata usata resta, e si torna indietro con una versione nuova', async () => {
  const repo = createRepo(memoryBackend());
  const { program, version } = await repo.createProgram({ name: 'Prova', goal: '', sessions: schedaDi(PROFILO).versions[0].sessions });
  const cambia = async () => { const v = (await repo.getProgram(program.id)).active; const res = applicaVariazioni(v, [{ tipo: 'serie', peId: v.sessions[0].exercises[0].id, delta: 1, motivoId: 'esigenze', motivo: 'Prova di modifica' }], CATALOGO_MAP, `${oggi}T10:00:00.000Z`); return repo.saveProgramVersion(program.id, { sessions: res.sessions, origin: 'progressione', changeLog: res.changeLog }); };
  const v2 = await cambia();
  assert.equal(await repo.annullaVersione(program.id, v2.id, version.id), true);
  let prog = await repo.getProgram(program.id);
  assert.deepEqual([prog.versions.length, prog.active.id, interventiDi(prog).length], [1, version.id, 0]);
  const v3 = await cambia();
  await repo.saveWorkout({ id: 'w1', date: oggi, status: 'completata', name: 'A', entries: [], source: { programId: program.id, versionId: v3.id, sessionId: 's0' } });
  assert.equal(await repo.annullaVersione(program.id, v3.id, version.id), false);
  const v4 = await repo.ripristinaVersione(program.id, version.id);
  prog = await repo.getProgram(program.id);
  assert.deepEqual([prog.versions.length, prog.active.id, prog.active.ripristina, interventiDi(prog).length], [3, v4.id, 1, 0]);
  assert.deepEqual(prog.active.sessions, version.sessions);
  assert.equal(await repo.ripristinaVersione(program.id, v4.id), null);
});

test('una richiesta precisa cambia solo quello, e ogni muscolo nominato ha una risposta', () => {
  const program = schedaDi({ ...PROFILO, giorniSettimana: 3, giorniDisponibili: [1, 3, 5] }); const nomeDi = (m) => MUSCOLI_CRESCITA[m].toLowerCase();
  for (const cresce of [[], ['quadricipiti'], ['spalle'], ['petto', 'dorsali']]) for (const cala of [[], ['petto'], ['glutei', 'bicipiti']]) {
    const si = cresce.filter((m) => !cala.includes(m)); if (!si.length && !cala.length) continue;
    const r = migliora(program, { ...PROFILO, giorniSettimana: 3, muscoliCrescere: si, muscoliMantenere: cala }, { solo: { cresce: si, cala } });
    const attesi = [...si.map((m) => [`cresce:${m}`, m]), ...cala.map((m) => [`mantiene:${m}`, m])];
    assert.ok(r.cambi.every((c) => attesi.some(([id]) => id === c.id)), r.cambi.map((c) => c.id).join());
    for (const [id, m] of attesi) assert.ok(r.cambi.some((c) => c.id === id) || r.altri || r.nota?.toLowerCase().includes(nomeDi(m)), `${id}: ${r.nota}`);
    for (const c of r.cambi.filter((x) => x.id.startsWith('mantiene'))) assert.ok(c.variazioni.every((v) => v.tipo === 'serie' && v.delta < 0));
  }
});
