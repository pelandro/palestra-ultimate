// Memoria (0.66): esiti delle modifiche, preferenze imparate, risposta agli esercizi, confronto tra schede.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { addDays, dateStr } from '../public/js/core/dates.js';
import { p } from '../public/js/core/parametri.js';
import { createRepo } from '../public/js/data/repo.js';
import { memoryBackend } from '../public/js/data/backends.js';
import { esitiModifiche, giaProvate, rispostaEsercizi, cheRispondono, segnaRifiuti, segnaDetto, dimentica, preferenzeAttive, nonProporre, elencoPreferenze, chiaveCambio, chiaveDecisione, chiaviAccettate } from '../public/js/core/memoria.js';
import { contestoScheda } from '../public/js/core/contestoDecisione.js';
import { propostaScheda, suggerimentoChiuso, segnaChiuso } from '../public/js/core/suggerimenti.js';
import { diagnosiStallo, diagnosiCalo, variazioneIndietro } from '../public/js/core/stallo.js';
import { miglioraScheda } from '../public/js/core/migliora.js';
import { preparaNuovoBlocco } from '../public/js/core/nuovoBlocco.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { confrontaBlocchi, schedeConfrontabili } from '../public/js/core/confrontoBlocchi.js';
import { buildSummary } from '../public/js/core/proposteAI.js';
import { serie, voce, seduta, prescrizione } from './aiuti/verita.js';

const LUNEDI = '2026-01-05';
const giorno = (sett) => addDays(LUNEDI, Math.round(sett * 7));
// un esercizio due volte a settimana: `reps(settimana)` ripetizioni a carico fisso (e quindi un andamento noto)
const storia = (plan, settimane, kg, reps, { da = 0, altro = {} } = {}) => Array.from({ length: settimane * 2 + 1 }, (_, k) => da + k / 2).map((s) => seduta(giorno(s), [voce(plan, [0, 1, 2].map(() => serie(typeof kg === 'function' ? kg(s) : kg, reps(s), 8)))], altro));
const version = (...pes) => ({ id: 'V', number: 1, sessions: [{ id: 'A', name: 'A', weekdays: [1], exercises: pes }] });
const cambio = (plan, sett, altro = {}) => ({ id: `c${sett}`, at: `${giorno(sett)}T20:00:00.000Z`, tipo: 'serie', sessionId: 'A', peId: plan.id, da: '3', a: '4', daId: plan.exerciseId, aId: plan.exerciseId, ruolo: 'principale', motivoId: 'stallo', motivo: 'Fermo', ...altro });
const esiti = (plan, workouts, interventi, sett) => esitiModifiche({ interventi, version: version(plan), programId: 'P', workouts, exMap: CATALOGO_MAP, oggi: giorno(sett) });

test('esito di una modifica: prima e dopo, con il margine e senza dare il merito alla modifica', () => {
  const plan = prescrizione('back_squat', { sets: 4 });
  const w = storia(plan, 24, (s) => (s <= 12 ? 100 : 100 + Math.round((s - 12) / 2) * 2.5), () => 8);
  const [e] = esiti(plan, w, [cambio(plan, 12)], 24);
  assert.equal(e.kind, 'sale'); assert.equal(e.prima, 'fermo');
  assert.ok(e.pct >= 12 && e.pct <= 17, String(e.pct));
  assert.match(e.testo, /Prima era fermo\..*Non è detto che dipenda dalla modifica/);
  assert.equal(e.indietro, null, 'se va bene non si propone di tornare indietro');
});

test('troppo presto, poche sedute o una pausa in mezzo: si dice, non si indovina', () => {
  const plan = prescrizione('back_squat', { sets: 4 }); const w = storia(plan, 14, 100, () => 8);
  const [presto] = esiti(plan, w, [cambio(plan, 12)], 14);
  assert.equal(presto.kind, 'presto'); assert.equal(presto.riguarda, giorno(16));
  const conPausa = [...storia(plan, 13, 100, () => 8), ...storia(plan, 4, 100, () => 8, { da: 18 })];
  assert.equal(esiti(plan, conPausa, [cambio(plan, 12)], 22)[0].kind, 'dati');
});

test('una modifica successiva allo stesso esercizio chiude il periodo di quella prima', () => {
  const plan = prescrizione('back_squat', { sets: 4 }); const w = storia(plan, 24, 100, () => 8);
  const [seconda, prima] = esiti(plan, w, [cambio(plan, 8), cambio(plan, 16, { tipo: 'recupero', da: '120', a: '180' })], 24);
  assert.equal(prima.settimane, 8); assert.equal(seconda.settimane, 8);
});

test('solo i lavori di forza hanno un esito: salti, core e prevenzione restano fuori', () => {
  const plan = prescrizione('nordic_curl'); const w = storia(plan, 24, null, () => 6);
  assert.deepEqual(esiti(plan, w, [cambio(plan, 12)], 24), []);
});

test('se dopo cala si può rimettere com\'era, ma mai con più lavoro', () => {
  const plan = prescrizione('back_squat', { sets: 4 });
  const w = storia(plan, 24, 100, (s) => (s <= 12 ? 10 : 10 - Math.round((s - 12) / 2.5)));
  const [e] = esiti(plan, w, [cambio(plan, 12)], 24);
  assert.equal(e.kind, 'cala'); assert.deepEqual(e.indietro, { tipo: 'serie', peId: plan.id, delta: -1 });
  // aveva tolto una serie: tornare indietro vorrebbe dire aggiungerla a chi cala
  assert.equal(variazioneIndietro(cambio(plan, 12, { da: '5', a: '4' }), plan), null);
  assert.deepEqual(variazioneIndietro(cambio(plan, 12, { tipo: 'recupero', da: '180', a: '120' }), plan), { tipo: 'recupero', peId: plan.id, restSec: 180 });
  assert.equal(variazioneIndietro(cambio(plan, 12, { tipo: 'recupero', da: '120', a: '180' }), { ...plan, restSec: 180 }), null);
  assert.deepEqual(variazioneIndietro(cambio(plan, 12, { tipo: 'ripetizioni', da: '4–6', a: '6–8' }), plan), { tipo: 'ripetizioni', peId: plan.id, repsMin: 4, repsMax: 6 });
  assert.equal(variazioneIndietro(cambio(plan, 12), { ...plan, sets: 5 }), null, 'nel frattempo è cambiato altro');
});

test('un calo iniziato dopo una modifica: la prima cosa da provare è rimettere com\'era', () => {
  const pe = prescrizione('back_squat', { sets: 3, repsMin: 8, repsMax: 10 });
  const finestra = Array.from({ length: 8 }, (_, i) => ({ date: addDays(LUNEDI, i * 4) }));
  const d = diagnosiCalo({ pe, finestra, modifica: cambio(pe, 0, { tipo: 'ripetizioni', da: '4–6', a: '8–10' }), exMap: CATALOGO_MAP });
  assert.equal(d.causa, 'dopo-modifica'); assert.equal(d.proposta.tipo, 'indietro'); assert.equal(d.proposta.variazione.repsMin, 4);
  assert.match(d.perche, /può essere una coincidenza/);
});

test('lo stesso cambio rifiutato tre volte in giorni diversi diventa una preferenza, che si può togliere', () => {
  let s = {}; const k = 'nuovo:hip_thrust';
  const rifiuta = (oggi) => { const r = segnaRifiuti(s, [k], oggi); s = { ...s, ...r.patch }; return r.nuove; };
  assert.equal(rifiuta('2026-03-01').length, 0); assert.equal(rifiuta('2026-03-01').length, 0, 'due tocchi lo stesso giorno sono un rifiuto');
  assert.equal(rifiuta('2026-03-20').length, 0); assert.equal(rifiuta('2026-04-10').length, 1);
  assert.deepEqual(nonProporre(s), ['hip_thrust']); assert.deepEqual(s.rifiuti, []);
  const [riga] = elencoPreferenze(s, CATALOGO_MAP);
  assert.match(riga.titolo, /^Non proporre: /); assert.equal(riga.sotto, `Rifiutato ${p('memoria.rifiuti')} volte`);
  s = { ...s, ...dimentica(s, [k]) };
  assert.equal(preferenzeAttive(s).size, 0);
  assert.equal(segnaRifiuti({ rifiuti: [{ k, data: '2024-01-01' }, { k, data: '2024-02-01' }] }, [k], '2026-04-10').nuove.length, 0, 'i rifiuti di più di un anno fa non contano');
});

test('«Non mi piace» vale subito, una volta sola', () => {
  const patch = segnaDetto({}, 'nuovo:back_squat', '2026-03-01');
  assert.equal(patch.preferenzeImparate[0].da, 'detto');
  assert.equal(segnaDetto(patch, 'nuovo:back_squat', '2026-03-02'), null);
  assert.equal(elencoPreferenze(patch, CATALOGO_MAP)[0].sotto, 'Hai detto che non ti piace');
});

test('calo, stanchezza e consigli senza modifiche non hanno una chiave: non si possono spegnere', () => {
  const d = { exerciseId: 'back_squat', stallo: true, causa: 'stimolo-esaurito', proposta: { tipo: 'serie', delta: 1 } };
  assert.equal(chiaveDecisione(d), 'serie-piu:back_squat');
  assert.equal(chiaveDecisione({ ...d, stallo: false, calo: true, proposta: { tipo: 'serie', delta: -1 } }), null);
  assert.equal(chiaveDecisione({ ...d, causa: 'troppa-fatica', proposta: { tipo: 'serie', delta: -1 } }), null);
  assert.equal(chiaveDecisione({ ...d, proposta: { tipo: 'nessuna' } }), null);
  assert.equal(chiaveCambio({ tipo: 'aggiungi', aExerciseId: 'x' }), 'nuovo:x');
  assert.equal(propostaScheda({ decisioni: [{ ...d, azione: 'cala', calo: true, stallo: false, peId: 'p', nome: 'Squat', motivo: 'x', ruolo: 'principale', proposta: { tipo: 'serie', delta: -1, testo: 'x' } }], programId: 'P', today: LUNEDI }).rifiuto, null);
});

const finestra = Array.from({ length: 8 }, (_, i) => ({ date: addDays(LUNEDI, i * 4), sforzoNoto: true, sforzoMedio: 8 }));
test('contro uno stallo si salta il passo che l\'utente non vuole o che ha già provato senza risultati', () => {
  const pe = prescrizione('back_squat');
  const passo = (salta) => diagnosiStallo({ pe, finestra, salta: new Map(salta) });
  assert.equal(passo([]).proposta.tipo, 'serie');
  const scelta = passo([['serie', 'scelta']]);
  assert.equal(scelta.proposta.tipo, 'ripetizioni'); assert.match(scelta.perche, /Hai scelto di non aggiungere serie/);
  assert.match(passo([['serie', 'provato']]).perche, /l'hai già provata, senza risultati/);
  assert.equal(passo([['serie', 'provato'], ['ripetizioni', 'provato']]).proposta.tipo, 'sostituisci');
  const tutto = passo([['serie', 'scelta'], ['ripetizioni', 'scelta'], ['sostituisci', 'scelta']]);
  assert.equal(tutto.proposta.tipo, 'nessuna'); assert.ok(tutto.proposta.scelto);
});

// una scheda con lo squat fermo da mesi
const fermo = () => {
  const plan = prescrizione('back_squat', { ruolo: 'complementare' });
  const w = storia(plan, 14, 100, () => 7);
  return { plan, w, oggi: giorno(14.5), program: { id: 'P', name: 'S', activeVersionId: 'V', versions: [version(plan)] } };
};
const soloSquat = new Map([...CATALOGO_MAP].filter(([id]) => ['back_squat', 'front_squat', 'leg_press', 'goblet_squat'].includes(id))); // niente altro da aggiungere: resta solo lo stallo
test('la preferenza cambia la proposta in Oggi, in «Migliora» e nel nuovo blocco, tutti allo stesso modo', () => {
  const { w, oggi, program } = fermo();
  const con = (preferenze) => { const settings = { preferenzeImparate: preferenze.map((k) => ({ k, dal: oggi, da: 'rifiuti' })) }; return {
    d: contestoScheda({ program, workouts: w, exMap: CATALOGO_MAP, settings, oggi }).decisioni[0],
    m: miglioraScheda({ program, workouts: w, exMap: soloSquat, settings, oggi }).cambi.filter((c) => c.id.startsWith('fermo:')),
    b: preparaNuovoBlocco({ version: program.versions[0], programId: 'P', exMap: CATALOGO_MAP, workouts: w, today: oggi, settings }).proposte } };
  const senza = con([]);
  assert.equal(senza.d.proposta.tipo, 'serie'); assert.equal(senza.m[0].variazioni[0].tipo, 'serie'); assert.equal(senza.m[0].rifiuto, 'serie-piu:back_squat'); assert.equal(senza.b[0].variazione.tipo, 'sostituisci');
  const noSerie = con(['serie-piu:back_squat']);
  assert.equal(noSerie.d.proposta.tipo, 'ripetizioni'); assert.equal(noSerie.m[0].variazioni[0].tipo, 'ripetizioni');
  const noCambio = con(['cambia:back_squat']);
  assert.ok(!noCambio.b.some((x) => x.variazione.tipo === 'sostituisci'));
  const niente = con(['serie-piu:back_squat', 'fascia:back_squat', 'cambia:back_squat']);
  assert.equal(niente.d.azione, 'mantieni'); assert.equal(niente.m.length, 0); assert.equal(niente.b.length, 0);
  assert.equal(propostaScheda({ decisioni: [niente.d], programId: 'P', today: oggi }), null);
  assert.match(niente.d.motivo, /Hai scelto di tenere questo esercizio/);
});

test('una serie in più già provata senza risultati non è di nuovo la prima proposta', () => {
  const plan = prescrizione('back_squat', { sets: 3 });
  const w = storia(plan, 40, 100, () => 7);
  const interventi = [cambio(plan, 10, { da: '3', a: '4' }), cambio(plan, 24, { da: '4', a: '3', motivoId: 'esigenze' })];
  const oggi = giorno(40);
  const e = esiti(plan, w, interventi, 40);
  assert.deepEqual([...giaProvate(e, oggi).get('back_squat')], ['serie']);
  const program = { id: 'P', name: 'S', activeVersionId: 'V', versions: [{ ...version(plan), changeLog: interventi }] };
  const d = contestoScheda({ program, workouts: w, exMap: CATALOGO_MAP, oggi }).decisioni[0];
  assert.equal(d.proposta.tipo, 'ripetizioni'); assert.match(d.motivo, /già provata, senza risultati/);
});

test('risposta agli esercizi: servono almeno due periodi, mai uno solo', () => {
  const plan = prescrizione('back_squat');
  const cresce = (s) => 100 + Math.floor(s / 2) * 2.5;
  const oggi = (n) => giorno(n);
  const r = (w, n) => rispostaEsercizi({ workouts: w, exMap: CATALOGO_MAP, oggi: oggi(n) });
  assert.equal(r(storia(plan, 8, cresce, () => 8), 8).size, 0, 'un periodo solo non basta');
  const due = r(storia(plan, 24, cresce, () => 8), 24);
  assert.deepEqual(cheRispondono(due, 'bene'), ['back_squat']);
  assert.deepEqual(cheRispondono(r(storia(plan, 24, 100, () => 8), 24), 'poco'), ['back_squat']);
});

test('creazione guidata: senza storico nulla cambia; con lo storico l\'esercizio che risponde viene prima e lo si dice', () => {
  const profilo = { sport: 'Nessuno sport', obiettivoPrimario: 'Aumentare la massa muscolare', giorniSettimana: 3, minutiSeduta: 60, esperienzaPalestra: 'Da 1 a 3 anni' };
  const crea = (opzioni) => generaBozza({ profilo, esercizi: CATALOGO, opzioni });
  const nomi = (r) => r.draft.sessions.map((s) => s.exercises.map((x) => x.exerciseId));
  const base = crea({});
  assert.deepEqual(nomi(crea({ nonProporre: [], risposta: { bene: [], poco: [] } })), nomi(base));
  assert.ok(!base.spiegazione.some((t) => /già saliti/.test(t)));
  const primo = nomi(base)[0].find((id) => CATALOGO_MAP.get(id).categoria === 'forza');
  const altro = crea({ nonProporre: [primo] });
  assert.ok(!nomi(altro).flat().includes(primo)); assert.ok(altro.spiegazione.some((t) => /Non proposti, per le tue scelte/.test(t)));
  assert.ok(nomi(crea({ nonProporre: [primo], preferiti: [primo] })).flat().includes(primo), 'una scelta aperta vince su una imparata');
  const con = crea({ risposta: { bene: [primo], poco: [] } });
  assert.ok(nomi(con).flat().includes(primo)); assert.ok(con.spiegazione.some((t) => /già saliti in più periodi/.test(t) && /non è una garanzia/.test(t)));
});

test('la richiesta a Claude non offre gli esercizi rifiutati, salvo quelli già nella scheda', () => {
  const { program } = fermo();
  const ids = (nonP, programs = []) => buildSummary({ today: LUNEDI, exercises: CATALOGO, nonProporre: nonP, programs }).allowedExercises.map((e) => e.id);
  assert.ok(ids([]).includes('back_squat')); assert.ok(!ids(['back_squat']).includes('back_squat'));
  assert.ok(ids(['back_squat'], [{ ...program, isCurrent: true, planPeriods: [] }]).includes('back_squat'));
});

test('repo: rifiuti, «Non mi piace», accettare e annullare; tutto nelle impostazioni e nel backup', async () => {
  const repo = createRepo(memoryBackend());
  assert.equal('rifiuti' in (await repo.getSettings()), false, 'niente campi nuovi finché non servono');
  const oggi = dateStr();
  await repo.saveSettings({ rifiuti: [{ k: 'cambia:back_squat', data: addDays(oggi, -40) }, { k: 'cambia:back_squat', data: addDays(oggi, -20) }] });
  const r = await repo.registraScelte({ rifiutate: ['cambia:back_squat', null], nonPiace: 'nuovo:pull_up' });
  assert.deepEqual(r.nuove.map((x) => x.k), ['cambia:back_squat']);
  assert.deepEqual([...preferenzeAttive(await repo.getSettings())].sort(), ['cambia:back_squat', 'nuovo:pull_up']);
  await r.annulla();
  assert.equal(preferenzeAttive(await repo.getSettings()).size, 0); assert.equal((await repo.getSettings()).rifiuti.length, 2);
  await repo.registraScelte({ accettate: chiaviAccettate([{ tipo: 'sostituisci', peId: 'x', aExerciseId: 'hip_thrust' }], () => 'back_squat') });
  assert.deepEqual((await repo.getSettings()).rifiuti, [], 'chi accetta il cambio cancella i rifiuti di prima');
  await repo.registraScelte({ nonPiace: 'nuovo:pull_up' });
  const copia = createRepo(memoryBackend()); await copia.importBackup(await repo.exportBackup());
  assert.deepEqual(nonProporre(await copia.getSettings()), ['pull_up']);
  await copia.dimenticaPreferenze(['nuovo:pull_up']);
  assert.deepEqual(nonProporre(await copia.getSettings()), []);
});

test('una proposta chiusa torna dopo due settimane finché non diventa una preferenza', () => {
  const chiusa = [segnaChiuso('scheda:pe1', '2026-03-01')];
  assert.ok(suggerimentoChiuso('scheda:pe1', chiusa, '2026-03-10')); assert.ok(!suggerimentoChiuso('scheda:pe1', chiusa, '2026-03-20'));
});

test('confronto tra due schede: ognuna con le sue sedute, anche se le date si toccano', () => {
  const plan = prescrizione('back_squat');
  const fatte = (programId, da, kg, n) => storia(plan, n, kg, () => 8, { da, altro: { source: { programId, versionId: 'V', sessionId: 'A' } } });
  const w = [...fatte('P1', 0, 100, 6), ...fatte('P2', 5, 120, 6)];
  const programs = [{ id: 'P1', name: 'Vecchia', versions: [] }, { id: 'P2', name: 'Nuova', isCurrent: true, versions: [] }, { id: 'P3', name: 'Mai usata', versions: [] }, { id: 'P4', name: 'Via', eliminata: true, versions: [] }];
  const [b, a] = schedeConfrontabili(programs, w, giorno(12));
  assert.equal(b.nome, 'Nuova'); assert.equal(a.nome, 'Vecchia'); assert.equal(schedeConfrontabili(programs, w, giorno(12)).length, 2);
  const r = confrontaBlocchi({ workouts: w, exercises: CATALOGO, a, b });
  assert.equal(r.nA, a.sedute); assert.equal(r.nB, b.sedute); assert.equal(r.nA + r.nB, w.length);
  assert.ok(r.avvisi.some((t) => /si sono alternate/.test(t)));
  const es = r.gruppi.find((g) => g.id === 'esercizi').righe.find((x) => x.id === 'es-back_squat');
  assert.ok(es.b > es.a && Math.abs(es.pct - 20) < 1, JSON.stringify(es));
});
