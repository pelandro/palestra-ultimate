// «Che cosa vuoi cambiare?» (0.67): dalle parole a un'azione che esiste già, a una domanda o alla richiesta per Claude.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { addDays } from '../public/js/core/dates.js';
import { ESEMPI, capisci, riconosci, risolvi, pronte, eserciziNominati } from '../public/js/core/richieste.js';

const OGGI = '2026-03-04'; // mercoledì
const pe = (id) => ({ id: `pe_${id}`, exerciseId: id, sets: 3, repsMin: 6, repsMax: 8 });
const sessions = [{ id: 'A', name: 'Seduta A', weekdays: [1], exercises: ['back_squat', 'db_bench_press', 'rdl', 'db_curl'].map(pe) }, { id: 'B', name: 'Seduta B', weekdays: [4], exercises: ['bulgarian_split_squat', 'pull_up', 'leg_curl', 'pallof_press'].map(pe) }];
const torneo = { id: 'T', type: 'torneo', date: '2026-03-07', endDate: '2026-03-08', status: 'programmato' };
const stato = { sessions, esercizi: CATALOGO, eventi: [], oggi: OGGI, inCorso: false, previstaOggi: false, giorniPartita: [] };
const dopo = (t, altro = {}) => capisci(t, { ...stato, ...altro });
const breve = (r) => (r.tipo === 'azione' ? r.azione : r.tipo);

// Frase → che cosa deve capire (l'intento) → dove porta. Le prime sono quelle scritte dall'utente nella sua richiesta.
const FRASI = [
  ['Voglio far crescere maggiormente i quadricipiti', 'crescere', 'crescere'],
  ['Questa settimana ho un torneo', 'evento', 'nuovoEvento'],
  ['Ho soltanto 45 minuti', 'tempo', 'domanda'],
  ['Voglio mantenere la forza senza arrivare affaticato alle partite', 'fresco', 'domanda'],
  ['Questo esercizio non mi piace, sostituiscilo', 'esercizio', 'domanda'],
  ['Voglio mantenere la struttura della scheda, ma renderla più efficace', 'migliora', 'migliora'],
  ['vorrei petto più grosso', 'crescere', 'crescere'], ['i bicipiti non mi crescono', 'crescere', 'crescere'], ['Più volume per il bicipite femorale', 'crescere', 'crescere'],
  ['mi basta mantenere il petto', 'crescere', 'crescere'], ['quadricipiti', 'muscolo', 'domanda'],
  ['non mi piace lo stacco rumeno', 'esercizio', 'esercizio'], ['odio lo squat', 'esercizio', 'domanda'], ['cambia lo split squat bulgaro', 'esercizio', 'esercizio'], ['togli il curl con manubri', 'esercizio', 'esercizio'], ['cambia esercizio per i bicipiti', 'esercizio', 'esercizio'],
  ['aggiungi la leg press', 'aggiungi', 'domanda'], ['sono fermo in panca', 'progressione', 'progressione'], ['non miglioro più', 'progressione', 'progressione'],
  ['mi fa male il ginocchio', 'fastidio', 'domanda'], ['ho mal di schiena con lo stacco', 'fastidio', 'domanda'], ['fastidio alla spalla', 'fastidio', 'domanda'],
  ['questa settimana posso solo martedì e giovedì', 'giorni', 'settimana'], ['da ora in poi mi alleno lunedì e venerdì', 'giorni', 'giorniScheda'], ['posso solo martedì e sabato', 'giorni', 'domanda'],
  ['voglio allenarmi 3 volte a settimana', 'volte', 'guidata'], ['faccio due sedute a settimana', 'volte', 'nota'],
  ['questa settimana sono stanco', 'leggera', 'settimana'], ['vorrei una settimana più leggera', 'leggera', 'settimana'],
  ['oggi non riesco ad allenarmi', 'salta', 'salta'], ['salto la seduta di domani', 'salta', 'salta'], ['sposta la seduta di giovedì', 'sposta', 'sposta'], ['non posso giovedì', 'sposta', 'domanda'],
  ['voglio una nuova scheda', 'nuova', 'domanda'], ['nuova scheda di forza, 3 volte a settimana da 60 minuti', 'nuova', 'guidata'],
  ['voglio diventare più veloce', 'obiettivo', 'domanda'], ['vorrei saltare più in alto', 'obiettivo', 'domanda'], ['più forza', 'obiettivo', 'domanda'], ['più forte nello stacco rumeno', 'obiettivo', 'domanda'], ['voglio dimagrire', 'dimagrire', 'domanda'],
  ['non mi alleno il venerdì', 'sposta', 'domanda'], ['troppo volume di gambe', 'crescere', 'crescere'], ['voglio togliere una seduta', 'volte', 'guidata'], ['una seduta in più a settimana', 'volte', 'guidata'], ['ho saltato due allenamenti', 'saltate', 'nota'],
  ['mi sono annoiato di questa scheda', 'nuova', 'domanda'], ['fammi una scheda per la massa in 3 giorni', 'nuova', 'guidata'], ['la scheda è troppo facile', 'progressione', 'progressione'], ['vorrei migliorare in panca', 'progressione', 'progressione'], ['come posso migliorare il salto', 'obiettivo', 'domanda'],
  ['non voglio più fare i box jump', 'niente', 'niente'], ['non voglio più fare il leg curl', 'esercizio', 'esercizio'], ['togli i bicipiti', 'esercizio', 'esercizio'], ['tra dieci giorni ho i campionati', 'evento', 'nuovoEvento'], ['sono in vacanza la prossima settimana', 'via', 'settimana'],
  ['la stagione è finita', 'fase', 'domanda'], ['ricomincio dopo una pausa', 'rientro', 'domanda'], ['le sedute sono troppo lunghe', 'tempo', 'domanda'], ['da ora in poi ho un\'ora a seduta', 'tempo', 'tempoSempre'], ['questa settimana ho poco tempo', 'tempo', 'settimana'],
  // 0.71: ciò che prima non si capiva o si capiva male
  ['la palestra è chiusa', 'fermo', 'fermo'], ['ad agosto la palestra è chiusa per due settimane', 'fermo', 'fermo'], ['la palestra è chiusa domani', 'sposta', 'sposta'], ['sono malato', 'fermo', 'fermo'], ['ho l\'influenza, sto fermo una settimana', 'fermo', 'fermo'], ['sono stato malato una settimana', 'rientro', 'domanda'], ['parto per due settimane', 'fermo', 'fermo'], ['mi sono infortunato', 'fermo', 'fermo'], ['mi sono infortunato al ginocchio', 'fastidio', 'domanda'],
  ['questa settimana sono senza bilanciere', 'palestra', 'palestra'], ['domani sono in un\'altra palestra con solo manubri', 'palestra', 'palestra'], ['non ho i manubri', 'palestra', 'palestra'], ['mi alleno in hotel', 'palestra', 'palestra'],
  ['quanto carico metto nello stacco rumeno?', 'carico', 'carico'], ['recupero male dal campo', 'fresco', 'domanda'], ['recupero male', 'leggera', 'settimana'], ['più recupero tra le serie', 'recuperi', 'domanda'], ['recuperi più corti nel leg curl', 'recuperi', 'recuperi'],
  ['meno serie di leg curl', 'serie', 'serie'], ['una serie in più di stacco rumeno', 'serie', 'serie'], ['stacco rumeno 5x5', 'schema', 'schema'], ['leg curl 3 serie da 12', 'schema', 'schema'], ['non riesco a fare le trazioni', 'facile', 'domanda'], ['vorrei qualcosa di più divertente', 'varieta', 'domanda'],
  ['sposta lo stacco rumeno al giovedì', 'spostaEsercizio', 'spostaEsercizio'], ['troppi esercizi per le gambe', 'esercizio', 'domanda'], ['sostituisci il leg curl con il nordic', 'scambio', 'domanda'], ['metti la leg press al posto dello stacco rumeno', 'scambio', 'scambia'], ['sostituisci lo stacco rumeno con qualcosa di più facile', 'esercizio', 'esercizio'],
];
test('ogni frase porta a una cosa sola: quella giusta', () => {
  const errori = [];
  for (const [t, intento, dove] of FRASI) { const xs = riconosci(t, stato).map((x) => x.id); const r = breve(dopo(t)); if ((xs.join() || 'niente') !== intento || r !== dove) errori.push(`${t} → ${xs.join('+') || 'niente'} / ${r} (attesi ${intento} / ${dove})`); }
  assert.deepEqual(errori, []);
});

test('ciò che non è una richiesta di modifica non diventa mai un\'azione', () => {
  for (const t of ['', '   ', 'ciao', 'quanto pesa il bilanciere?', 'che tempo fa', 'grazie mille', 'asdf qwer', 'come si fa lo squat', '12345']) assert.equal(dopo(t).tipo, 'niente', t);
  assert.equal(dopo('ciao').scelte[0].esito.azione, 'claude');
});

test('muscoli: chi cresce e chi si mantiene nella stessa frase, anche con il verbo dopo', () => {
  const m = (t) => { const r = dopo(t); return [r.muscoli, r.mantenere]; };
  assert.deepEqual(m('fai crescere quadricipiti e glutei, mantenendo il petto'), [['quadricipiti', 'glutei'], ['petto']]);
  assert.deepEqual(m('i dorsali e le spalle vorrei farli crescere'), [['dorsali', 'spalle'], []]);
  assert.deepEqual(m('non voglio far crescere le braccia'), [[], ['bicipiti', 'tricipiti']]);
  assert.deepEqual(m('più ischiocrurali ma meno bicipiti'), [['ischiocrurali'], ['bicipiti']]);
  const troppi = dopo('più petto, dorsali, spalle e quadricipiti');
  assert.equal(troppi.tipo, 'domanda'); assert.match(troppi.testo, /3 per volta/); assert.equal(troppi.scelte.length, 4);
});

test('con un dolore si parla solo di quello, senza diagnosi e senza promesse', () => {
  const r = dopo('mi fa male la schiena e vorrei più quadricipiti');
  assert.deepEqual(r.capito.length, 1); assert.match(r.avviso, /Non posso dirti che cos'è/);
  assert.ok(r.scelte.every((x) => x.esito.motivo === 'disagio')); assert.ok(r.scelte.some((x) => x.titolo === 'Back squat')); assert.ok(!r.scelte.some((x) => x.titolo === 'Leg curl'));
});

test('una gara già in calendario apre la sua settimana; altrimenti si aggiunge con la data capita', () => {
  assert.deepEqual([dopo('sabato ho un torneo', { eventi: [torneo] })].map((r) => [r.azione, r.eventoId]), [['gara', 'T']]);
  assert.equal(dopo('ho un torneo', { eventi: [{ ...torneo, status: 'svolto' }] }).azione, 'nuovoEvento');
  const d = (t) => dopo(t).data;
  assert.equal(d('sabato ho un torneo'), '2026-03-07'); assert.equal(d('torneo sabato prossimo'), '2026-03-14'); assert.equal(d('ho una partita domani'), '2026-03-05');
  assert.equal(d('torneo tra due settimane'), addDays(OGGI, 14)); assert.equal(d('questo weekend ho un torneo'), '2026-03-07'); assert.equal(d('ho un torneo'), null);
  assert.equal(dopo('lunedì ho una partita').data, '2026-03-09');
});

test('tempo: oggi, questa settimana o sempre sono scelte diverse, quindi si chiede', () => {
  const r = dopo('ho 45 minuti', { previstaOggi: true });
  assert.deepEqual(r.scelte.map((x) => x.esito.azione), ['tempoOggi', 'settimana', 'tempoSempre']); assert.ok(r.scelte.every((x) => x.esito.minuti === 45));
  assert.deepEqual(dopo('ho 45 minuti').scelte.map((x) => x.titolo), ['Questa settimana', 'Da ora in poi'], 'senza una seduta oggi non si offre «oggi»');
  assert.equal(dopo('oggi ho mezz\'ora', { inCorso: true }).azione, 'tempoOggi'); assert.equal(dopo('oggi ho mezz\'ora', { inCorso: true }).minuti, 30);
  const s = dopo('questa settimana posso solo martedì e giovedì, 45 minuti'); assert.deepEqual([s.azione, s.giorni, s.minuti], ['settimana', [2, 4], 45]);
  assert.equal(dopo('da ora in poi 5 minuti').tipo, 'niente', 'un valore impossibile non passa');
});

test('le negazioni non si leggono al contrario', () => {
  for (const t of ['non mi alleno il venerdì', 'la palestra è chiusa giovedì', 'il lunedì non posso, da ora in poi']) assert.ok(!riconosci(t, stato).find((x) => x.id === 'giorni')?.giorni.length, t);
  assert.deepEqual([dopo('troppo volume di gambe').muscoli, dopo('niente bicipiti').muscoli, dopo('niente bicipiti').mantenere], [[], [], ['bicipiti']]);
  assert.equal(dopo('voglio togliere una seduta').patch.giorniSettimana, 1); assert.equal(dopo('una seduta in più a settimana').patch.giorniSettimana, 3);
  assert.equal(dopo('non voglio più fare il leg curl').exId, 'leg_curl');
});

test('più richieste insieme: una alla volta fino a due, Claude per prime oltre', () => {
  const due = dopo('voglio migliorare lo sprint e aumentare il volume delle gambe');
  assert.equal(due.tipo, 'domanda'); assert.match(due.testo, /Da quale parto/); assert.equal(due.scelte.length, 3); assert.equal(due.scelte[2].esito.azione, 'claude');
  const tre = dopo('più petto, ho un torneo sabato, ho solo 40 minuti e odio lo stacco rumeno');
  assert.ok(tre.capito.length > 2); assert.equal(tre.scelte[0].esito.azione, 'claude');
});

test('esercizi nominati: il più preciso vince, l\'attrezzo sceglie tra nomi simili, i muscoli non sono esercizi', () => {
  const nomi = (t) => eserciziNominati(t, CATALOGO).map((e) => e.name);
  assert.deepEqual(nomi('lo split squat bulgaro'), ['Split squat bulgaro']); assert.deepEqual(nomi('curl con bilanciere'), ['Curl con bilanciere']);
  assert.ok(nomi('le trazioni').includes('Trazioni alla sbarra')); assert.deepEqual(nomi('il petto'), []); assert.deepEqual(nomi('non mi piace'), []);
});

test('ogni strada finisce: domande con scelte vere, azioni conosciute, esercizi che esistono', () => {
  const AZIONI = new Set(['fermo', 'palestra', 'carico', 'scambia', 'serie', 'schema', 'recuperi', 'spostaEsercizio', 'crescere', 'gara', 'nuovoEvento', 'giorniScheda', 'settimana', 'guidata', 'esercizio', 'aggiungi', 'tempoOggi', 'tempoSempre', 'sposta', 'salta', 'progressione', 'migliora', 'blocco', 'profilo', 'claude']);
  const ids = new Set(sessions.flatMap((s) => s.exercises.map((x) => x.exerciseId)));
  const visita = (r, dove) => {
    if (r.tipo === 'azione') { assert.ok(AZIONI.has(r.azione), `${dove}: ${r.azione}`); if (r.azione === 'esercizio') assert.ok(ids.has(r.exId)); if (r.exId) assert.ok(CATALOGO_MAP.has(r.exId)); return; }
    if (r.tipo === 'nota' || r.tipo === 'niente') return assert.ok(r.testo, dove);
    assert.equal(r.tipo, 'domanda', dove); assert.ok(r.scelte.length, dove); assert.equal(new Set(r.scelte.map((x) => `${x.titolo}${x.sotto || ''}`)).size, r.scelte.length, `${dove}: scelte doppie`);
    r.scelte.forEach((x) => visita(x.esito, `${dove} → ${x.titolo}`));
  };
  for (const altro of [{}, { eventi: [torneo], previstaOggi: true, giorniPartita: [6] }]) {
    for (const [t] of FRASI) visita(dopo(t, altro), t);
    for (const x of pronte({ ...stato, ...altro })) visita(x.esito, x.titolo);
  }
  assert.equal(risolvi({ id: 'sconosciuto' }, stato).tipo, 'niente');
});

test('gli esempi da toccare si capiscono tutti', () => { for (const t of ESEMPI) assert.notEqual(dopo(t).tipo, 'niente', t); });

test('richieste precise: la data di fine, gli attrezzi, lo schema e la seduta di arrivo si leggono dalla frase', () => {
  assert.equal(dopo('sono malato, sto fermo una settimana').al, addDays(OGGI, 6)); assert.equal(dopo('sono malato').al, ''); assert.equal(dopo('la palestra è chiusa questa settimana').al, '2026-03-08');
  assert.deepEqual([dopo('ho solo i manubri').attrezzi, dopo('non c\'è il bilanciere').senza], [['manubri'], ['bilanciere']]);
  const s = dopo('stacco rumeno 4x8-10'); assert.deepEqual([s.exId, s.sets, s.repsMin, s.repsMax], ['rdl', 4, 8, 10]); assert.equal(dopo('sposta lo stacco rumeno al giovedì').aSessionId, 'B');
  const x = dopo('sostituisci il leg curl con la leg press'); assert.deepEqual([x.exId, x.aExId], ['leg_curl', 'leg_press']);
  const d = dopo('la palestra non ha più il bilanciere, da ora in poi', { attrezzatura: ['bilanciere', 'manubri'] }); assert.deepEqual(d.scelte.map((k) => k.esito.azione), ['palestra', 'guidata']); assert.deepEqual(d.scelte[1].esito.patch.attrezzatura, ['manubri']);
});
