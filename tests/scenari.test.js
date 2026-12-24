// Motore di creazione (0.23.0): caviglia, sprint di accelerazione, continuità con la scheda attuale, tenute isometriche,
// fase della stagione stimata dal calendario e una matrice di scenari (esperienza × sedute × obiettivi × tempo × stagione)
// che controlla che nessuna bozza abbia volumi eccessivi, doppioni, livelli troppo alti o durate non dichiarate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { emptyProfile } from '../public/js/core/profile.js';
import { generaBozza, alternativePosto } from '../public/js/core/generatore.js';
import { contesto } from '../public/js/core/obiettivi.js';
import { gareVicine } from '../public/js/core/fase.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { volumeFrazionario } from '../public/js/core/muscoli.js';
import { validateProgramDraft } from '../public/js/core/programs.js';
import { p } from '../public/js/core/parametri.js';

const exMap = CATALOGO_MAP;
const P = (x) => ({ ...emptyProfile(), ...x });
const bozza = (profilo, opzioni = {}, misure = {}) => generaBozza({ profilo, esercizi: CATALOGO, opzioni, misure });
const tutti = (r) => r.draft.sessions.flatMap((s) => s.exercises);
const ex = (pe) => exMap.get(pe.exerciseId);
const minuti = (s) => durataSeduta(s, exMap).minuti;

const ULTIMATE = { esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Prestazione nello sport', sport: 'Ultimate', giorniSettimana: 2, minutiSeduta: 60 };

test('caviglia: chi gioca a Ultimate ha l\'equilibrio su una gamba in una seduta, a inizio seduta, con il perché', () => {
  const r = bozza(P(ULTIMATE));
  const conEq = r.draft.sessions.filter((s) => s.exercises.some((pe) => pe.exerciseId === 'single_leg_balance'));
  assert.equal(conEq.length, p('motore.cavigliaSedute'));
  assert.equal(conEq[0].exercises[0].exerciseId, 'single_leg_balance', 'a inizio seduta');
  assert.ok(r.spiegazione.some((t) => /caviglia.*MB53/.test(t)), 'il perché è dichiarato');
  // senza sport di campo non si aggiunge
  const palestra = bozza(P({ ...ULTIMATE, sport: 'Nessuno sport', obiettivoPrimario: 'Forza' }));
  assert.ok(!tutti(palestra).some((pe) => ex(pe).pattern === 'balance'));
});

test('caviglia: se non entra nel tempo non toglie altro lavoro e lo dice, con il riscaldamento come alternativa', () => {
  const r = bozza(P({ ...ULTIMATE, giorniSettimana: 1, minutiSeduta: 45, faseStagione: 'In stagione' }));
  for (const s of r.draft.sessions) assert.ok(minuti(s) <= 45);
  if (!tutti(r).some((pe) => pe.exerciseId === 'single_leg_balance')) assert.ok(r.spiegazione.some((t) => /riscaldamento in campo/.test(t)));
  // con la priorità prevenzione l'equilibrio può entrare come posto della priorità
  const prev = bozza(P({ ...ULTIMATE, priorita: ['prevenzione'] }));
  assert.ok(tutti(prev).some((pe) => pe.exerciseId === 'single_leg_balance'));
});

test('sprint di accelerazione: solo con la priorità velocità, al massimo in 2 sedute, prima della forza', () => {
  assert.ok(!tutti(bozza(P(ULTIMATE))).some((pe) => pe.exerciseId === 'acceleration_sprint'), 'senza priorità niente sprint');
  const r = bozza(P({ ...ULTIMATE, giorniSettimana: 3, priorita: ['velocita'] }));
  const sedute = r.draft.sessions.filter((s) => s.exercises.some((pe) => pe.exerciseId === 'acceleration_sprint'));
  assert.ok(sedute.length >= 1 && sedute.length <= p('dose.forzaEsposizioni'));
  for (const s of sedute) {
    const i = s.exercises.findIndex((pe) => pe.exerciseId === 'acceleration_sprint');
    assert.ok(s.exercises.slice(0, i).every((pe) => ex(pe).categoria !== 'forza'), `${s.name}: lo sprint va prima della forza`);
  }
  const sp = CATALOGO_MAP.get('acceleration_sprint');
  assert.equal(sp.proposta.fonte, 'orientativo');
  assert.match(sp.proposta.nota, /MB52/);
});

test('continuità: a parità di scopo si tengono gli esercizi della scheda attuale e si dice perché', () => {
  const base = bozza(P({ ...ULTIMATE, obiettivoPrimario: 'Forza', esperienzaPalestra: 'Più di 3 anni' }));
  const principale = (pe) => (pe.ruolo || CATALOGO_MAP.get(pe.exerciseId).ruolo) === 'principale';
  const principali = tutti(base).filter(principale).map((pe) => pe.exerciseId);
  // un'alternativa per ognuno dei principali scelti, presa dalle alternative dello stesso posto
  const attuale = [];
  for (const pe of tutti(base).filter(principale)) {
    const alt = alternativePosto(base, pe.id, { profilo: P({ ...ULTIMATE, obiettivoPrimario: 'Forza', esperienzaPalestra: 'Più di 3 anni' }), esercizi: CATALOGO }).find((e) => !principali.includes(e.id));
    if (alt) attuale.push(alt.id);
  }
  assert.ok(attuale.length);
  const r = bozza(P({ ...ULTIMATE, obiettivoPrimario: 'Forza', esperienzaPalestra: 'Più di 3 anni' }), { continuita: attuale });
  const scelti = new Set(tutti(r).map((pe) => pe.exerciseId));
  assert.ok(attuale.some((id) => scelti.has(id)), 'almeno un esercizio della scheda attuale resta');
  assert.ok(r.spiegazione.some((t) => /scheda attuale/.test(t)));
});

test('tenute isometriche: complete nel catalogo, mai prima scelta, ma tra le alternative dello stesso posto', () => {
  for (const id of ['iso_split_squat', 'iso_calf_hold']) {
    const e = CATALOGO_MAP.get(id);
    assert.equal(e.measure, 'kg_time');
    assert.match(e.proposta.nota, /MB5[01]/);
    assert.ok(e.caution.length > 20);
  }
  for (const n of [1, 2, 3, 4]) for (const esp of ['Nessuna o quasi', '1–3 anni', 'Più di 3 anni']) {
    const r = bozza(P({ ...ULTIMATE, giorniSettimana: n, esperienzaPalestra: esp }));
    assert.ok(!tutti(r).some((pe) => ['iso_split_squat', 'iso_calf_hold'].includes(pe.exerciseId)), `${n} sedute, ${esp}`);
  }
  const r = bozza(P({ ...ULTIMATE, esperienzaPalestra: 'Più di 3 anni' }));
  const uni = tutti(r).find((pe) => r.meta.posti[pe.id] === 'unilaterale');
  const alt = alternativePosto(r, uni.id, { profilo: P({ ...ULTIMATE, esperienzaPalestra: 'Più di 3 anni' }), esercizi: CATALOGO }).map((e) => e.id);
  assert.ok(alt.includes('iso_split_squat'), alt.join(', '));
});

test('fase della stagione: dichiarata vince; senza risposta si stima dal calendario e si dichiara «stimato»', () => {
  const oggi = '2026-05-04';
  const ev = (date, type = 'torneo', extra = {}) => ({ id: `e${date}`, type, date, status: 'programmato', ...extra });
  assert.deepEqual(gareVicine([ev('2026-05-20'), ev('2026-04-20', 'partita', { status: 'svolto' })], oggi), { future: 1, passate: 1 });
  assert.deepEqual(gareVicine([ev('2026-08-20'), ev('2026-05-10', 'torneo', { status: 'saltato' })], oggi), { future: 0, passate: 0 });
  const prof = P(ULTIMATE);
  const inCorso = contesto(prof, {}, { gare: { future: 1, passate: 2 } });
  assert.equal(inCorso.stagione, 'in');
  assert.equal(inCorso.dati.find((d) => d.chiave === 'faseStagione').origine, 'stimato');
  assert.equal(contesto(prof, {}, { gare: { future: 2, passate: 0 } }).stagione, 'pre');
  assert.equal(contesto(prof, {}, {}).stagione, null, 'senza calendario resta mancante');
  const dich = contesto(P({ ...ULTIMATE, faseStagione: 'Fuori stagione' }), {}, { gare: { future: 3, passate: 3 } });
  assert.equal(dich.stagione, 'off');
  assert.equal(dich.dati.find((d) => d.chiave === 'faseStagione').origine, 'dichiarato');
  const r = bozza(prof, {}, { gare: { future: 1, passate: 1 } });
  assert.equal(r.metodo.tipo, 'mantenimento');
  assert.ok(r.spiegazione.some((t) => /stimata dal calendario/.test(t)));
  // senza sport di campo il calendario non decide
  assert.equal(contesto(P({ ...ULTIMATE, sport: 'Nessuno sport' }), {}, { gare: { future: 1, passate: 1 } }).stagione, null);
});

// ---------------------------------------------------------------- matrice di scenari
const ESPERIENZE = ['Nessuna o quasi', '1–3 anni', 'Più di 3 anni'];
const OBIETTIVI = ['Forza', 'Massa muscolare', 'Potenza e velocità', 'Prestazione nello sport', 'Forma fisica generale'];
const SPORT = ['Ultimate', 'Nessuno sport'];
const STAGIONI = ['', 'In stagione'];
const IDS = new Set(CATALOGO.map((e) => e.id));
const LIVELLO_MAX = { 'Nessuna o quasi': 2, '1–3 anni': 3, 'Più di 3 anni': 3 };

test('scenari: ogni combinazione dà una scheda valida, senza doppioni, volumi eccessivi o durate taciute', () => {
  let casi = 0;
  for (const esperienzaPalestra of ESPERIENZE) for (const obiettivoPrimario of OBIETTIVI) for (const sport of SPORT)
    for (const giorniSettimana of [1, 2, 3, 4]) for (const minutiSeduta of [30, 45, 75]) for (const faseStagione of STAGIONI) {
      const profilo = P({ esperienzaPalestra, obiettivoPrimario, sport, giorniSettimana, minutiSeduta, faseStagione, giorniCampo: sport === 'Ultimate' ? [1, 3] : [], giorniPartita: sport === 'Ultimate' ? [6] : [] });
      const nome = `${esperienzaPalestra}/${obiettivoPrimario}/${sport}/${giorniSettimana}×${minutiSeduta}/${faseStagione || '-'}`;
      const r = bozza(profilo);
      casi++;
      assert.equal(r.draft.sessions.length, giorniSettimana, nome);
      const v = validateProgramDraft({ name: r.draft.name, goal: r.draft.goal, sessions: r.draft.sessions }, IDS, exMap);
      assert.equal(v.ok, true, `${nome}: ${JSON.stringify(v.errors)}`);
      for (const s of r.draft.sessions) {
        const ids = s.exercises.map((pe) => pe.exerciseId);
        assert.equal(new Set(ids).size, ids.length, `${nome}: doppioni in ${s.name}`);
        assert.ok(s.exercises.length >= 1, `${nome}: seduta vuota`);
        for (const pe of s.exercises) {
          assert.ok(pe.sets >= 1 && pe.sets <= p('volume.serieMaxPrincipale'), `${nome}: ${pe.exerciseId} ${pe.sets} serie`);
          assert.ok((ex(pe).level || 1) <= LIVELLO_MAX[esperienzaPalestra], `${nome}: ${pe.exerciseId} livello troppo alto`);
        }
        // per muscolo e seduta mai oltre il limite del motore
        const vol = volumeFrazionario({ sessions: [s] }, exMap, { perSeduta: true }).muscoli;
        for (const [m, n] of Object.entries(vol)) assert.ok(n <= p('dose.serieMaxMuscoloSeduta') + p('volume.serieMaxPrincipale'), `${nome}: ${m} ${n} serie in ${s.name}`);
        // la durata o sta nel tempo o è dichiarata oltre, mai taciuta
        if (minuti(s) > minutiSeduta) assert.ok(r.spiegazione.some((t) => t.includes(s.name) && /oltre/.test(t)), `${nome}: ${s.name} ${minuti(s)} min non dichiarati`);
      }
      // in stagione mai più del volume di mantenimento come riferimento, e il metodo è il mantenimento
      if (faseStagione === 'In stagione' && sport === 'Ultimate') assert.equal(r.metodo.tipo, 'mantenimento', nome);
      // senza sport di campo e senza obiettivo atletico niente salti né sprint
      if (sport === 'Nessuno sport' && obiettivoPrimario !== 'Potenza e velocità') assert.ok(!tutti(r).some((pe) => ['pliometria'].includes(ex(pe).categoria) || ex(pe).pattern === 'sprint'), `${nome}: salti senza sport`);
      // chi gioca a Ultimate ha sempre un lavoro per ischiocrurali o adduttori
      if (sport === 'Ultimate') assert.ok(tutti(r).some((pe) => ['hamstring', 'adductor'].includes(ex(pe).pattern)), `${nome}: prevenzione`);
    }
  assert.equal(casi, ESPERIENZE.length * OBIETTIVI.length * SPORT.length * 4 * 3 * STAGIONI.length);
});

test('scenari: molte partite (campo 3 giorni, partite nel weekend) e poco tempo restano coerenti', () => {
  const r = bozza(P({ ...ULTIMATE, giorniSettimana: 3, minutiSeduta: 30, giorniCampo: [1, 3, 5], giorniPartita: [6, 7], giorniDisponibili: [1, 2, 3, 4, 5] }));
  assert.equal(r.draft.sessions.length, 3);
  for (const s of r.draft.sessions) {
    assert.ok(minuti(s) <= 30 || r.spiegazione.some((t) => t.includes(s.name) && /oltre/.test(t)));
    // mai sedute sui giorni di partita
    assert.ok(!(s.weekdays || []).some((d) => [6, 7].includes(d)), `${s.name}: giorno di partita`);
  }
  assert.ok(tutti(r).some((pe) => ex(pe).categoria === 'prevenzione'), 'la prevenzione resta');
});

test('promemoria del campo: il giorno dopo un allenamento di Ultimate abituale non registrato, mai se è registrato', async () => {
  const { buildSuggestions } = await import('../public/js/core/suggerimenti.js');
  // 2026-05-05 è martedì: lunedì 4 è un giorno di campo
  const base = { today: '2026-05-05', plan: [], workouts: [], exercises: [], giorniCampo: [1, 3] };
  const s = buildSuggestions({ ...base, events: [] }).find((x) => x.id === 'campo:2026-05-04');
  assert.ok(s, 'promemoria presente');
  assert.match(s.title, /lunedì/);
  assert.equal(s.actions[0].href, '#/attivita/nuova?data=2026-05-04&tipo=ultimate');
  const registrato = [{ id: 'u1', type: 'ultimate', date: '2026-05-04', status: 'svolto' }];
  assert.ok(!buildSuggestions({ ...base, events: registrato }).some((x) => x.id.startsWith('campo:')));
  assert.ok(!buildSuggestions({ ...base, events: [], giorniCampo: [] }).some((x) => x.id.startsWith('campo:')), 'senza giorni di campo niente promemoria');
  assert.ok(!buildSuggestions({ ...base, events: [], dismissed: ['campo:2026-05-04'] }).some((x) => x.id === 'campo:2026-05-04'), 'chiuso resta chiuso');
  // oltre la finestra non compare più
  assert.ok(!buildSuggestions({ ...base, today: '2026-05-08', events: [], giorniCampo: [1] }).some((x) => x.id.startsWith('campo:')));
});
