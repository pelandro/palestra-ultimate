// Dati di prova: un atleta inventato, con undici settimane di storia fino a oggi. Nessun dato vero. Li usano le prove del motore e
// le schermate nel simulatore (node prove/dati.mjs > file.json).
import { accosciata, corpo } from './riprese.mjs';
import { salvaMovimenti } from '../movimento/record.js';
import { generaBozza } from '../../../public/js/core/generatore.js';
import { CATALOGO, CATALOGO_MAP as M } from '../../../public/js/core/catalog.js';
import { memoryBackend } from '../../../public/js/data/backends.js';
import { createRepo } from '../../../public/js/data/repo.js';
import { startFromProgram } from '../../../public/js/data/sessione.js';
import { finishWorkout } from '../../../public/js/core/workout.js';
import { validaRisposta } from '../../../public/js/core/proposteAI.js';
import { addDays, dateStr, weekStart, isoWeekday } from '../../../public/js/core/dates.js';

export const PROFILO = {
  nome: 'Atleta Prova',
  annoNascita: '1998',
  altezzaCm: '180',
  pesoKg: '78',
  esperienzaPalestra: 'intermedio',
  sport: 'ultimate',
  obiettivoPrimario: 'Prestazione nello sport',
  priorita: ['forza', 'velocita'],
  giorniCampo: [2, 4],
  sedutePerSettimana: '3',
  minutiSeduta: '70',
  attrezzatura: ['bilanciere', 'manubri', 'rack', 'panca', 'cavi', 'macchina', 'corpo', 'trazioni', 'box', 'elastici', 'kettlebell'],
};

export async function datiDiProva({ oggi = dateStr(), settimane = 11, inCorso = false, collegato = false, velocita = false } = {}) {
  let seme = 7;
  const caso = () => {
    seme = (Math.imul(seme, 1103515245) + 12345) & 0x7fffffff;
    return seme / 0x7fffffff;
  };
  const back = memoryBackend();
  const repo = createRepo(back);
  const { validaProfilo } = await import('../../../public/js/core/profile.js');
  const pro = {};
  for (const [k, v] of Object.entries(PROFILO)) if (validaProfilo({ ...pro, [k]: v }).ok) pro[k] = v;
  await repo.saveSettings({ avvisoProposto: true }); // la domanda sulla notifica ha la sua prova (assistente.test.mjs)
  await repo.saveProfile(pro);
  const profilo = await repo.getProfile();
  const bozza = generaBozza({ profilo, esercizi: CATALOGO });
  const inizio = addDays(weekStart(oggi), -7 * settimane);
  const g = [1, 3, 5];
  const sessions = bozza.draft.sessions.map((s, i) => ({ ...s, weekdays: [g[i % 3]] }));
  const vecchia = await repo.createProgram({ name: 'Scheda di prova', sessions: sessions.slice(0, 2) });
  const { program } = await repo.createProgram({ name: 'Forza e campo', goal: 'Più forza senza perdere velocità', sessions });
  await repo.setCurrentProgram(program.id, inizio);
  await repo.archiveProgram?.(vecchia.program.id);
  const forza = new Map();
  const prog = await repo.getProgram(program.id);
  for (let i = 0; i <= settimane; i++) {
    const lun = addDays(inizio, i * 7);
    for (const s of prog.active.sessions) {
      const date = addDays(lun, s.weekdays[0] - 1);
      if (date >= oggi || caso() < 0.1) continue;
      const w = await startFromProgram(repo, prog.id, prog.active.id, s.id, { date, plannedDate: date, now: `${date}T17:00:00.000Z` });
      const entries = w.entries.map((e) => {
        const ex = M.get(e.exerciseId);
        const kg = Math.round((forza.get(e.exerciseId) ?? 20 + caso() * 50) / 2.5) * 2.5;
        forza.set(e.exerciseId, kg * (1 + 0.012 * caso()));
        return {
          ...e,
          sets: e.sets.map((x) => ({
            ...x,
            ...(ex.measure.startsWith('kg') ? { load: kg, autoLoad: false, autoBodyweight: false } : {}),
            ...(ex.measure.endsWith('time') ? { durationSec: e.plan?.durationMax ?? 30 } : { reps: (e.plan?.repsMax ?? 10) - (caso() < 0.3 ? 1 : 0) }),
            ...(ex.categoria === 'mobilita' ? {} : { rpe: 7 + Math.round(caso() * 3) / 2 }),
            done: true,
            doneAt: `${date}T17:30:00.000Z`,
          })),
        };
      });
      await repo.saveWorkout({
        ...finishWorkout({ ...w, entries }, caso() < 0.12 ? 'parziale' : 'completata', `${date}T18:05:00.000Z`),
        sessionRpe: 6 + Math.round(caso() * 3),
      });
    }
    for (const wd of [2, 4]) {
      const date = addDays(lun, wd - 1);
      if (date < oggi && caso() > 0.2)
        await repo.saveEvent({
          type: 'ultimate',
          date,
          status: 'svolto',
          plannedMin: 100,
          actual: { durationMin: 95 + Math.round(caso() * 25), rpe: 6 + Math.round(caso() * 2), note: '' },
        });
    }
  }
  await repo.saveEvent({
    type: 'torneo',
    title: 'Torneo di prova',
    date: addDays(oggi, -23),
    endDate: addDays(oggi, -22),
    status: 'svolto',
    dailyActual: { [addDays(oggi, -23)]: { games: 4, durationMin: 160, rpe: 8, note: '' } },
    priority: 'B',
  });
  await repo.saveEvent({
    type: 'torneo',
    title: 'Campionato',
    date: addDays(oggi, 19),
    endDate: addDays(oggi, 20),
    status: 'programmato',
    priority: 'A',
    gamesPlanned: 6,
    location: 'Rimini',
  });
  await repo.saveEvent({
    type: 'corsa',
    date: addDays(oggi, -3),
    status: 'svolto',
    orologio: { durataMin: 41, distanzaM: 7850, fcMedia: 151, fcMax: 176, n: 1 },
    origine: 'orologio',
    garminIds: ['900001'],
    actual: { durationMin: 41, rpe: null, note: '' },
  });
  await repo.saveEvent({ type: 'ultimate', date: addDays(oggi, 1), status: 'programmato', plannedMin: 110, time: '19:30' });
  for (const [k, vals] of [
    ['sprint_20', [3.21, 3.17, 3.12]],
    ['cmj', [41, 42.5, 44]],
  ])
    for (const [i, v] of vals.entries()) await repo.saveTest({ typeId: k, date: addDays(oggi, -70 + i * 30), value: v });
  for (let i = 1; i < 24; i += 2)
    await repo.saveRecovery({ date: addDays(oggi, -i), sonno: 3 + (i % 3 ? 1 : 0), stanchezza: 2 + (i % 4 ? 0 : 1), indolenzimento: 2, recupero: 4, note: '' });
  const giorni = [];
  for (let i = 50; i >= 1; i--) {
    const date = addDays(oggi, -i);
    giorni.push({
      id: `garmin-${date}`,
      tipo: 'garmin-giorno',
      date,
      restingHr: 50 + Math.round(caso() * 4),
      hrvNotte: 60 + Math.round(caso() * 12),
      sonnoSec: 24000 + Math.round(caso() * 5000),
      stress: 25 + Math.round(caso() * 10),
      aggiornatoAl: `${oggi}T06:00:00.000Z`,
      ...(i === 3
        ? { attivita: [{ id: '900001', tipo: 'running', inizio: `${date}T07:00:00`, durataMin: 41, distanzaM: 7850, fcMedia: 151, fcMax: 176 }] }
        : {}),
    });
  }
  await repo.saveGarminGiorni(giorni);
  // velocità misurate dal video: tre giorni con lo stesso carico, uno con più peso, una ripresa venuta male
  const ripresa = (i, kg, medie, altro = {}) => ({
    ripresa: Date.parse(`${addDays(oggi, -i)}T17:30:00.000Z`),
    kg,
    disco: 0.45,
    fps: 240,
    qualita: 'buona',
    margine: 0.01,
    ripetizioni: medie.map((media) => ({ media, picco: media * 1.6, corsa: 0.52, salita: 0.52 / media, discesa: 1.4, sosta: 0.1, lato: 0.04, certa: true })),
    ...altro,
  });
  await repo.salvaVelocita('back_squat', [
    ripresa(24, 80, [0.58, 0.56, 0.5]),
    ripresa(17, 80, [0.6, 0.59, 0.55]),
    ripresa(10, 80, [0.69, 0.66, 0.61]),
    ripresa(10, 90, [0.44], { ripresa: Date.parse(`${addDays(oggi, -10)}T17:40:00.000Z`) }),
    ripresa(3, 80, [0.4, 0.3], { qualita: 'scarsa', fps: 30 }),
  ]);
  // le stesse riprese, viste dal corpo, e una serie di bulgari senza bilanciere
  const quando = (n) => Date.parse(`${addDays(oggi, -n)}T17:30:00.000Z`);
  const serie = (n, f) => Array.from({ length: n }, (_, i) => accosciata({ i, ...f(i) }));
  const video = (n, c, kg) => ({ ripresa: quando(n), misurata: quando(n), kg, corpo: c });
  await salvaMovimenti(repo, 'back_squat', [
    video(24, corpo(serie(3, () => ({ coscia: 8, busto: 44 }))), 80),
    video(17, corpo(serie(3, () => ({ coscia: 4, busto: 42 }))), 80),
    video(10, corpo(serie(5, (i) => ({ coscia: i > 2 ? 14 : 0, busto: i > 2 ? 56 : 41, primo: i > 2 ? 12 : 2 }))), 80),
  ]);
  await salvaMovimenti(repo, 'bulgarian_split_squat', [
    video(
      9,
      corpo(
        serie(8, () => ({ coscia: 6, busto: 20 })),
        { profilo: 'bulgarian_split_squat' },
      ),
      16,
    ),
  ]);
  // una proposta di Claude da rivedere: la scheda di oggi con qualche differenza (una serie in meno, un esercizio nuovo, uno tolto)
  const attive = prog.active.sessions.slice(0, 2).map((x) => ({
    name: x.name,
    weekdays: x.weekdays,
    exercises: x.exercises.slice(0, 5).map((e, i) => ({
      exerciseId: e.exerciseId,
      sets: i === 1 ? Math.max(1, e.sets - 1) : e.sets,
      repsMin: e.repsMin ?? undefined,
      repsMax: e.repsMax ?? undefined,
      durationMin: e.durationMin ?? undefined,
      durationMax: e.durationMax ?? undefined,
      rpe: e.rpe ?? undefined,
      restSec: e.restSec ?? undefined,
      perLato: e.perLato || undefined,
      rationale: 'Serve a mantenere la forza in questa fase',
      intent: 'Discesa controllata, salita veloce',
    })),
  }));
  if (!attive[0].exercises.some((e) => e.exerciseId === 'pallof_press'))
    attive[0].exercises.push({
      exerciseId: 'pallof_press',
      sets: 3,
      repsMin: 8,
      repsMax: 10,
      perLato: true,
      restSec: 60,
      rationale: 'Controllo del tronco nei cambi di direzione',
      alternatives: ['side_plank'],
    });
  const letta = validaRisposta(
    JSON.stringify({
      type: 'plan',
      schemaVersion: 1,
      name: 'Verso il campionato',
      goal: 'Meno volume, stessa intensità',
      rationale: 'Mancano meno di tre settimane al campionato: tengo i movimenti principali e tolgo il lavoro che stanca di più.',
      sessions: attive,
      changes: [{ what: 'Due sedute al posto di tre', why: 'Più recupero prima della gara' }],
      assumptions: ['La gara dura due giorni'],
      uncertainties: [{ topic: 'Volume in gara', level: 'alta', note: 'Dipende dal recupero' }],
      missingData: [],
      warnings: ['Se senti dolore, fermati'],
    }),
    { knownIds: new Set(CATALOGO.map((e) => e.id)), profile: profilo, esercizi: M, attuale: prog.active },
  );
  if (!letta.ok) throw new Error(letta.errors.join(' | '));
  await repo.createProposal({ proposal: letta.proposta, controlli: letta.controlli, meta: {} });
  if (inCorso) {
    const s = prog.active.sessions[(isoWeekday(oggi) - 1) % prog.active.sessions.length];
    const w = await startFromProgram(repo, prog.id, prog.active.id, s.id, { date: oggi, plannedDate: oggi });
    // per la prova del consiglio dal video: solo squat, quattro serie a 80 kg, con tre giorni misurati in cui andava più piano (sopra)
    if (velocita) {
      const ex = M.get('back_squat');
      const e = w.entries.find((x) => ex.measure === M.get(x.exerciseId).measure && !M.get(x.exerciseId).unilaterale) || w.entries[0];
      const riga = e.sets[0];
      const sets = [0, 1, 2, 3].map((i) => ({ ...riga, id: `prova-${i}`, load: 80, reps: 4, side: null, coppia: undefined, autoLoad: false, warmup: false }));
      const plan = { ...e.plan, exerciseId: ex.id, sets: 4, repsMin: 3, repsMax: 5, rpe: 8, restSec: 150, perLato: false, leggere: undefined };
      const solo = { ...e, exerciseId: ex.id, exerciseName: ex.name, sets, plan, abbinato: false, caricoProposto: null };
      await repo.saveWorkout({ ...w, entries: [solo] });
    }
  }
  void collegato;
  return back.dump();
}
if (process.argv[1]?.endsWith('dati.mjs'))
  process.stdout.write(JSON.stringify(await datiDiProva({ inCorso: process.argv.includes('--in-corso'), velocita: process.argv.includes('--velocita') })));
