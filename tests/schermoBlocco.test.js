// La seduta sulla schermata di blocco (Live Activity, solo app per iPhone): che cosa si mostra, dall'inizio alla fine della seduta.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { statoBlocco, serieDaFare, ORE_ATTIVITA } from '../public/js/core/schermoBlocco.js';
import { valoriSerie } from '../public/js/ui/schermoBlocco.js';

const T0 = Date.parse('2026-12-20T18:00:00Z');
const serie = (id, x = {}) => ({ id, load: 70, reps: 8, done: false, ...x });
const voce = (id, nome, sets, x = {}) => ({ id, exerciseId: id, exerciseName: nome, measure: 'kg_reps', plan: { sets: sets.filter((s) => !s.warmup).length, restSec: 90 }, sets, ...x });
const seduta = (x = {}) => ({ id: 'w', name: 'Forza A', status: 'in_corso', startedAt: new Date(T0).toISOString(), activeMs: 0, rest: null,
  entries: [voce('sq', 'Back squat', [serie('r', { warmup: true, load: 40 }), serie('a'), serie('b'), serie('c')]), voce('tr', 'Trazioni', [serie('d', { load: null }), serie('e', { load: null })])], ...x });
const stato = (w, min = 10, x = {}) => statoBlocco(w, { adesso: T0 + min * 60000, valori: valoriSerie, ...x });
const fatta = (w, ...ids) => ({ ...w, entries: w.entries.map((e) => ({ ...e, sets: e.sets.map((s) => (ids.includes(s.id) ? { ...s, done: true } : s)) })) });

test('fuori dal recupero: esercizio, serie, valori, avanzamento e durata della seduta', () => {
  const s = stato(fatta(seduta(), 'r', 'a'));
  assert.equal(s.seduta, 'Forza A');
  assert.equal(s.esercizio, 'Back squat');
  assert.match(s.dettaglio, /^Serie 2 di 3 · .*70 kg/);
  assert.equal(s.fatte, 1, 'il riscaldamento non conta');
  assert.equal(s.previste, 5);
  assert.equal(s.iniziata, T0, 'la durata parte dall\'inizio della seduta');
  assert.equal(s.fine, 0, 'nessun recupero');
});

test('riscaldamento e valori mancanti: si dice solo ciò che si sa', () => {
  assert.match(stato(seduta()).dettaglio, /^Riscaldamento/);
  assert.equal(stato(fatta(seduta(), 'r', 'a', 'b', 'c')).dettaglio, 'Serie 1 di 2', 'senza carico niente trattini');
});

test('recupero in corso: orari veri; finito: di nuovo la serie da fare', () => {
  const fine = T0 + 11 * 60000;
  const w = { ...fatta(seduta(), 'r', 'a'), rest: { endsAt: new Date(fine).toISOString(), durationSec: 90 } };
  const s = stato(w);
  assert.equal(s.fine, fine);
  assert.equal(s.inizio, fine - 90000);
  assert.equal(stato(w, 12).fine, 0);
  // un recupero allungato non comincia mai nel futuro (l'intervallo rovesciato farebbe chiudere l'estensione)
  const lungo = stato({ ...w, rest: { endsAt: new Date(T0 + 20 * 60000).toISOString(), durationSec: 90 } });
  assert.ok(lungo.inizio <= T0 + 10 * 60000 && lungo.fine > lungo.inizio);
});

test('la serie scelta a mano vince sulla prossima; se è già fatta si torna alla prossima', () => {
  const w = fatta(seduta(), 'r', 'a');
  assert.equal(stato(w, 10, { attiva: 'd' }).esercizio, 'Trazioni');
  assert.equal(stato(w, 10, { attiva: 'a' }).dettaglio.startsWith('Serie 2 di 3'), true);
  assert.equal(serieDaFare(w), 'b');
});

test('serie finite, seduta vuota, seduta chiusa o dimenticata', () => {
  const tutte = stato(fatta(seduta(), 'r', 'a', 'b', 'c', 'd', 'e'));
  assert.deepEqual([tutte.esercizio, tutte.fatte, tutte.previste], ['Serie finite', 5, 5]);
  assert.equal(stato(seduta({ entries: [] })).dettaglio, 'Aggiungi il primo esercizio');
  assert.equal(stato(seduta({ status: 'completata' })), null);
  assert.equal(stato(null), null);
  assert.equal(stato(seduta(), ORE_ATTIVITA * 60 + 1), null, 'aperta da più di quanto iOS la mostrerebbe');
});

test('le pause non contano nella durata', () => {
  const w = seduta({ activeMs: 20 * 60000, resumedAt: new Date(T0 + 60 * 60000).toISOString() });
  assert.equal(stato(w, 70).iniziata, T0 + 40 * 60000);
});

test('i campi che manda la pagina sono quelli che l\'app per iPhone legge e mostra', () => {
  const nativo = fs.readFileSync(new URL('../ios-app/ios/App/App/Nativo.swift', import.meta.url), 'utf8');
  const corpo = nativo.slice(nativo.indexOf('@objc func attivitaSeduta'), nativo.indexOf('@objc func chiudiAttivita'));
  for (const k of Object.keys(stato(seduta()))) assert.ok(corpo.includes(`"${k}"`), k);
  const attributi = fs.readFileSync(new URL('../ios-app/ios/App/App/RecuperoAttributes.swift', import.meta.url), 'utf8');
  for (const k of Object.keys(stato(seduta()))) assert.match(attributi, new RegExp(`var ${k}:`), k);
  const pagina = fs.readFileSync(new URL('../public/js/ui/piattaforma.js', import.meta.url), 'utf8');
  for (const m of ['attivitaSeduta', 'chiudiAttivita']) { assert.ok(pagina.includes(`'${m}'`), m); assert.ok(nativo.includes(`CAPPluginMethod(name: "${m}"`), m); }
});

test('l\'ordine lo decide chi si allena: si resta sull\'esercizio cominciato, poi si riprende da ciò che è rimasto indietro', () => {
  const s = (id, at) => ({ id, done: !!at, doneAt: at || null, deletedAt: null });
  const e = (id, sets, plan = {}) => ({ id, exerciseId: id, laterality: 'bilaterale', plan, sets });
  const ore = (m) => `2026-01-10T10:${m}:00.000Z`;
  // niente ancora fatto: dal primo
  assert.equal(serieDaFare({ entries: [e('a', [s('a1'), s('a2')]), e('b', [s('b1'), s('b2')])] }), 'a1');
  // rack occupato: si comincia da B e si resta su B
  assert.equal(serieDaFare({ entries: [e('a', [s('a1'), s('a2')]), e('b', [s('b1', ore('01')), s('b2')])] }), 'b2');
  // finito B si torna ad A, anche se cominciato e lasciato a metà
  assert.equal(serieDaFare({ entries: [e('a', [s('a1', ore('00')), s('a2')]), e('b', [s('b1', ore('01')), s('b2', ore('03'))]), e('c', [s('c1')])] }), 'a2');
  // conta l'ultima serie fatta, non l'ultimo esercizio dell'elenco
  assert.equal(serieDaFare({ entries: [e('a', [s('a1', ore('09')), s('a2')]), e('b', [s('b1', ore('01')), s('b2')])] }), 'a2');
  // superset cominciato fuori ordine: si resta nella coppia, a giri
  const coppia = [e('z', [s('z1')]), e('a', [s('a1', ore('05')), s('a2')]), e('b', [s('b1'), s('b2')], { abbinato: true })];
  assert.equal(serieDaFare({ entries: coppia }), 'b1');
  // un esercizio terminato prima («Termina qui») non trattiene
  assert.equal(serieDaFare({ entries: [e('a', [s('a1')]), { ...e('b', [s('b1', ore('01')), s('b2')]), stopped: true }] }), 'a1');
  // sedute vecchie senza l'orario della serie: come sempre, dal primo
  assert.equal(serieDaFare({ entries: [e('a', [s('a1')]), e('b', [{ ...s('b1'), done: true }, s('b2')])] }), 'a1');
});
