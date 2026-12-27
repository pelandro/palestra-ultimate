// La scheda che cambia nel tempo (0.68): segue la stagione, l'esperienza e gli studi (docs/ricerca), senza andare avanti e indietro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { miglioraScheda } from '../public/js/core/migliora.js';
import { momentoScheda, regimeScheda, praticaRegistrata } from '../public/js/core/adattaFase.js';
import { preparaNuovoBlocco } from '../public/js/core/nuovoBlocco.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { applicaVariazioni, testoVariazione } from '../public/js/core/progressione.js';
import { contestoScheda, interventiDi } from '../public/js/core/contestoDecisione.js';
import { altraFascia, ritornoAllaForza } from '../public/js/core/stallo.js';
import { propostaScheda, segnaChiuso } from '../public/js/core/suggerimenti.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { contattiSettimana } from '../public/js/core/volume.js';
import { ruoloDi, CATALOGO_MAP as M } from '../public/js/core/catalog.js';
import { p } from '../public/js/core/parametri.js';
import { addDays } from '../public/js/core/dates.js';
import { serie, prescrizione, voce, seduta } from './aiuti/verita.js';

const OGGI = '2026-06-29'; const NATA = '2026-02-02';
const PREP = { sport: 'Ultimate', obiettivoPrimario: 'Prestazione nello sport', giorniSettimana: 3, minutiSeduta: 70, esperienzaPalestra: '1–3 anni', giorniDisponibili: [1, 3, 5], giorniCampo: [2, 4], faseStagione: 'Preparazione' };
const crea = (profilo, data = NATA) => ({ id: 'p', activeVersionId: 'v1', versions: [{ id: 'v1', programId: 'p', number: 1, createdAt: `${data}T08:00:00.000Z`, sessions: generaBozza({ profilo, esercizi: [...M.values()], misure: { oggi: data } }).draft.sessions.map((s, i) => ({ ...s, id: `s${i}` })) }] });
const attiva = (prog) => prog.versions.find((v) => v.id === prog.activeVersionId);
const passa = (prog, r, data = OGGI) => { const x = applicaVariazioni(attiva(prog), r.cambi.flatMap((c) => c.variazioni), M, `${data}T09:00:00.000Z`); assert.ok(x.ok, x.errors?.join()); const n = prog.versions.length + 1; return { ...prog, activeVersionId: `v${n}`, versions: [...prog.versions, { id: `v${n}`, programId: 'p', number: n, createdAt: `${data}T09:00:00.000Z`, sessions: x.sessions, changeLog: x.changeLog }] }; };
const voci = (prog) => attiva(prog).sessions.flatMap((s) => s.exercises.map((pe) => ({ pe, ex: M.get(pe.exerciseId), ruolo: pe.ruolo || ruoloDi(M.get(pe.exerciseId)) })));
const totale = (prog, f = () => true) => voci(prog).filter(f).reduce((n, x) => n + x.pe.sets, 0);
const cambioFase = (da, a, at = '2026-06-20T08:00:00.000Z') => ({ at, changes: [{ field: 'faseStagione', from: da, to: a }] });
const adatta = (prog, profilo, modifiche, oggi = OGGI) => miglioraScheda({ program: prog, exMap: M, profilo, oggi, storico: { profilo, modifiche }, solo: { momento: true } });

test('in stagione: stessi esercizi, carichi e ripetizioni, meno serie, pochi salti, prevenzione intatta', () => {
  const prima = crea(PREP); const ora = { ...PREP, faseStagione: 'In stagione' };
  const r = adatta(prima, ora, [cambioFase('Preparazione', 'In stagione')]);
  assert.equal(r.cambi.length, 1); assert.equal(r.cambi[0].titolo, 'Scheda da stagione');
  const dopo = passa(prima, r); const forza = (x) => x.ex.categoria === 'forza' && ['principale', 'complementare'].includes(x.ruolo);
  assert.ok(totale(dopo, forza) < totale(prima, forza)); assert.equal(totale(dopo, (x) => x.ruolo === 'prevenzione'), totale(prima, (x) => x.ruolo === 'prevenzione'));
  assert.deepEqual(voci(dopo).map((x) => x.pe.exerciseId), voci(prima).map((x) => x.pe.exerciseId));
  voci(dopo).forEach((x, i) => { const y = voci(prima)[i]; if (!forza(x)) return; assert.ok(x.pe.sets >= Math.min(y.pe.sets, p('volume.serieMinPrincipale'))); assert.deepEqual([x.pe.repsMin, x.pe.repsMax, x.pe.rpe], [y.pe.repsMin, y.pe.repsMax, y.pe.rpe]); });
  const c = contattiSettimana(attiva(dopo), M); assert.ok(c >= p('plio.contattiSettimanaMin') && c <= p('plio.contattiSettimanaMax'), `contatti ${c}`);
  assert.deepEqual(adatta(dopo, ora, [cambioFase('Preparazione', 'In stagione')]).cambi, [], 'una volta sola');
});

test('finita la stagione le serie tolte tornano, senza andare oltre il tempo', () => {
  const nata = crea(PREP); const giu = [cambioFase('Preparazione', 'In stagione')]; const inStagione = passa(nata, adatta(nata, { ...PREP, faseStagione: 'In stagione' }, giu));
  const fuori = { ...PREP, faseStagione: 'Fuori stagione' }; const r = adatta(inStagione, fuori, [...giu, cambioFase('In stagione', 'Fuori stagione', '2026-10-01T08:00:00.000Z')], '2026-10-05');
  assert.equal(r.cambi[0].titolo, 'Torna a costruire');
  const dopo = passa(inStagione, r, '2026-10-05'); const forza = (x) => x.ex.categoria === 'forza';
  assert.equal(totale(dopo, forza), totale(nata, forza));
  for (const s of attiva(dopo).sessions) assert.ok(durataSeduta(s, M).secondi <= PREP.minutiSeduta * 60 || durataSeduta(s, M).secondi <= durataSeduta(attiva(nata).sessions.find((x) => x.id === s.id), M).secondi);
});

test('una scheda nata in stagione non viene alleggerita due volte, e senza una fase non si propone nulla', () => {
  const inS = { ...PREP, faseStagione: 'In stagione' };
  assert.deepEqual(adatta(crea(inS), inS, []).cambi, []);
  const senza = { ...PREP, faseStagione: '' }; assert.deepEqual(adatta(crea(PREP), senza, [cambioFase('Preparazione', '')]).cambi, []);
  const prog = crea(PREP); const storico = { profilo: { ...PREP, faseStagione: 'In stagione' }, modifiche: [cambioFase('Preparazione', 'In stagione')] };
  assert.equal(regimeScheda({ program: prog, storico }), 'costruisce');
  assert.equal(regimeScheda({ program: { ...prog, versions: [...prog.versions, { ...prog.versions[0], id: 'v2', number: 2, createdAt: '2026-06-25T08:00:00.000Z', sessions: attiva(prog).sessions.slice(1) }] }, storico }), 'mantiene', 'riscritta a mano dopo il cambio di fase: vale com\'è');
});

test('in pausa lo sforzo scende e poi torna', () => {
  const pausa = { ...PREP, faseStagione: 'Pausa o recupero' }; const m = [cambioFase('Preparazione', 'Pausa o recupero')]; const prog = crea(PREP); const giu = passa(prog, adatta(prog, pausa, m));
  const pesi = (x) => x.ex.categoria === 'forza' && ['principale', 'complementare'].includes(x.ruolo) && x.pe.rpe != null;
  assert.ok(voci(giu).filter(pesi).every((x) => x.pe.rpe <= p('stagione.rpeMaxPausa')));
  assert.match(testoVariazione(attiva(giu).changeLog.find((c) => c.tipo === 'sforzo'), M), /RPE obiettivo: 8 → 7/);
  const su = passa(giu, adatta(giu, PREP, [...m, cambioFase('Pausa o recupero', 'Preparazione', '2026-08-01T08:00:00.000Z')], '2026-08-03'), '2026-08-03');
  assert.ok(voci(su).filter((x) => x.ruolo === 'principale' && x.pe.rpe != null).every((x) => x.pe.rpe === p('scopo.forzaRpe')));
});

test('Oggi propone il passaggio una volta: dopo un calo, prima di un fermo, e chiuso non torna', () => {
  const prog = crea(PREP); const profilo = { ...PREP, faseStagione: 'In stagione' };
  const momento = momentoScheda({ program: prog, version: attiva(prog), exMap: M, profilo, storico: { profilo, modifiche: [cambioFase('Preparazione', 'In stagione')] }, oggi: OGGI });
  const d = (azione, x) => ({ azione, peId: 'a', nome: 'Squat', motivo: 'x', ruolo: 'principale', proposta: { testo: 'x' }, ...x });
  const s = propostaScheda({ decisioni: [d('varia', { stallo: true })], programId: 'p', today: OGGI, momento });
  assert.equal(s.title, 'Scheda da stagione');
  assert.match(propostaScheda({ decisioni: [d('cala', { calo: true })], programId: 'p', today: OGGI, momento }).title, /in calo/);
  assert.equal(propostaScheda({ decisioni: [], programId: 'p', today: addDays(OGGI, 60), momento, dismissed: [segnaChiuso(s.id, OGGI)] }), null);
});

// ---------------------------------------------------------------- esperienza
const pratica = (settimane) => Array.from({ length: settimane }, (_, k) => seduta(addDays(OGGI, -7 * (settimane - k)), [voce(prescrizione('goblet_squat'), [serie(20, 10, 7)])]));
test('chi inizia: dopo un anno di sedute vere la scheda e il profilo si aggiornano, prima no', () => {
  const profilo = { sport: 'Nessuno sport', obiettivoPrimario: 'Massa muscolare', giorniSettimana: 3, minutiSeduta: 60, esperienzaPalestra: 'Meno di 1 anno', giorniDisponibili: [1, 3, 5] };
  const prog = crea(profilo, '2025-06-01'); const dopo = (workouts) => miglioraScheda({ program: prog, exMap: M, profilo, workouts, oggi: OGGI, storico: { profilo, modifiche: [] }, solo: { momento: true } });
  assert.deepEqual(dopo(pratica(30)).cambi, []);
  assert.deepEqual(dopo([...pratica(56).slice(0, 5), ...pratica(3)]).cambi, [], 'un anno sul calendario non basta');
  const w = pratica(56); assert.ok(praticaRegistrata(w, OGGI).settimane >= p('esperienza.settimane'));
  const r = dopo(w); assert.equal(r.cambi[0].id, 'livello'); assert.deepEqual(r.cambi[0].profilo, { esperienzaPalestra: '1–3 anni' });
  const nuova = passa(prog, r); const pesi = voci(nuova).filter((x) => x.ruolo === 'principale' && x.pe.rpe != null);
  assert.ok(pesi.every((x) => x.pe.rpe === p('scopo.forzaRpe') && x.pe.repsMin < x.pe.repsMax));
  assert.ok(attiva(nuova).sessions.every((s) => durataSeduta(s, M).secondi <= 60 * 60 || durataSeduta(s, M).secondi <= durataSeduta(attiva(prog).sessions.find((x) => x.id === s.id), M).secondi));
});

// ---------------------------------------------------------------- stalli e blocchi
const squat = prescrizione('back_squat', { sets: 3, repsMin: 3, repsMax: 6 });
const programma = (pe, changeLog = [], altri = []) => ({ id: 'P', activeVersionId: 'V', versions: [{ id: 'V', number: 1, createdAt: `${NATA}T08:00:00.000Z`, sessions: [{ id: 'A', name: 'A', weekdays: [1], exercises: [pe, ...altri] }], changeLog }] });
const ferme = (pe, n = 24) => Array.from({ length: n }, (_, k) => seduta(addDays(OGGI, -3 * (n - k)), [voce(pe, Array.from({ length: pe.sets }, () => serie(100, 5, 8)))], { source: { programId: 'P', versionId: 'V', sessionId: 'A' } }));
const fascia = (giorno, da, a) => ({ id: `r${giorno}`, at: `${giorno}T08:00:00.000Z`, tipo: 'ripetizioni', sessionId: 'A', peId: squat.id, daId: 'back_squat', aId: 'back_squat', da, a, motivoId: 'stallo', motivo: 'Fermo' });

test('un esercizio di forza non scivola verso le ripetizioni alte: dopo un blocco torna alla sua fascia', () => {
  assert.deepEqual(altraFascia({ ...squat, repsMin: 6, repsMax: 8 }, '3–6'), { ...altraFascia({ ...squat, repsMin: 6, repsMax: 8 }, '3–6'), repsMin: 3, repsMax: 6 });
  const moderato = { ...squat, repsMin: 6, repsMax: 8 }; const da = (g) => [fascia(addDays(OGGI, -g), '3–6', '6–8')];
  assert.equal(ritornoAllaForza({ pe: moderato, interventi: da(20), oggi: OGGI }), null);
  assert.deepEqual(ritornoAllaForza({ pe: moderato, interventi: da(45), oggi: OGGI }), { repsMin: 3, repsMax: 6, settimane: 6 });
  assert.equal(ritornoAllaForza({ pe: moderato, interventi: [{ ...da(45)[0], motivoId: 'esigenze' }], oggi: OGGI }), null, 'se l\'hai chiesto tu, resta');
  const prog = programma(moderato, da(45)); const b = preparaNuovoBlocco({ version: prog.versions[0], programId: 'P', exMap: M, workouts: [], interventi: interventiDi(prog), today: OGGI });
  assert.deepEqual([b.proposte[0].variazione.repsMin, b.proposte[0].variazione.repsMax], [3, 6]);
});

test('una serie in più si propone solo se sta nel tempo della seduta', () => {
  const decisione = (profilo) => contestoScheda({ program: programma(squat), workouts: ferme(squat), exMap: M, oggi: OGGI, profilo }).decisioni[0];
  assert.equal(decisione(null).proposta.tipo, 'serie'); assert.equal(decisione({ minutiSeduta: 60 }).proposta.tipo, 'serie');
  const stretta = decisione({ minutiSeduta: 5 }); assert.equal(stretta.proposta.tipo, 'ripetizioni'); assert.match(stretta.motivo + stretta.proposta.testo + (stretta.dettagli || []).join(), /non sta nel tempo/);
});

test('…e non oltre il tetto di serie per muscolo', () => {
  const altri = ['front_squat', 'leg_press', 'bulgarian_split_squat'].map((id) => prescrizione(id, { sets: 4 }));
  const c = contestoScheda({ program: programma(squat, [], altri), workouts: ferme(squat), exMap: M, oggi: OGGI, profilo: {} });
  assert.equal(c.postoPer(squat), 'volume'); assert.notEqual(c.decisioni[0].proposta.tipo, 'serie');
});

test('in stagione restare uguali va bene: nessuna proposta contro lo stallo, salvo i muscoli da far crescere', () => {
  const d = (altro) => contestoScheda({ program: programma(squat), workouts: ferme(squat), exMap: M, oggi: OGGI, profilo: { sport: 'Ultimate', faseStagione: 'In stagione', ...altro } }).decisioni[0];
  assert.equal(d().azione, 'mantieni'); assert.match(d().motivo, /serve a mantenere/); assert.equal(d({ muscoliCrescere: ['quadricipiti'] }).azione, 'varia');
});

test('una serie appena aggiunta non si toglie al blocco dopo', () => {
  const quattro = { ...squat, sets: 4 }; const vecchie = ferme(squat, 8); const nuove = [seduta(addDays(OGGI, -1), [voce(quattro, [1, 2, 3, 4].map(() => serie(100, 5, 8)))], { source: { programId: 'P', versionId: 'V', sessionId: 'A' } })];
  const b = preparaNuovoBlocco({ version: programma(quattro).versions[0], programId: 'P', exMap: M, workouts: [...vecchie, ...nuove], today: OGGI });
  assert.ok(!b.proposte.some((x) => x.variazione.tipo === 'serie' && x.variazione.delta < 0), JSON.stringify(b.proposte.map((x) => x.titolo)));
});
