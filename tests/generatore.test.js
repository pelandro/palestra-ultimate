// Creazione guidata: la bozza rispetta profilo (attrezzatura, livello, esercizi evitati, giorni di partita), tempo e priorità,
// segue l'ordine della seduta (MB16), è una scheda valida per l'editor e passa dal controllo di qualità.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { generaBozza } from '../public/js/core/generatore.js';
import { emptyProfile } from '../public/js/core/profile.js';
import { validateProgramDraft } from '../public/js/core/programs.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { statoAttrezzatura } from '../public/js/core/elenco.js';
import { qualitaDi } from '../public/js/core/qualitaAtletiche.js';

const profilo = (x = {}) => ({ ...emptyProfile(), ...x });
const ids = (r) => r.draft.sessions.flatMap((s) => s.exercises.map((pe) => pe.exerciseId));

test('generatore: da 1 a 4 sedute, ognuna con esercizi del catalogo, senza doppioni nella stessa seduta', () => {
  for (const n of [1, 2, 3, 4]) {
    const r = generaBozza({ profilo: profilo(), esercizi: CATALOGO, opzioni: { sedute: n } });
    assert.equal(r.draft.sessions.length, n);
    for (const s of r.draft.sessions) {
      assert.ok(s.exercises.length >= 4, `${n}: ${s.name} ha pochi esercizi`);
      const e = s.exercises.map((pe) => pe.exerciseId);
      assert.equal(new Set(e).size, e.length);
      assert.ok(e.every((id) => CATALOGO_MAP.has(id)));
    }
    assert.ok(r.spiegazione.length > 0);
    assert.ok(Array.isArray(r.controlli));
  }
});

test('generatore: la bozza è una scheda valida per l\'importazione e l\'editor', () => {
  const r = generaBozza({ profilo: profilo(), esercizi: CATALOGO, opzioni: { sedute: 3 } });
  const v = validateProgramDraft({ name: r.draft.name, goal: r.draft.goal, sessions: r.draft.sessions }, new Set(CATALOGO.map((e) => e.id)), new Map(CATALOGO.map((e) => [e.id, e])));
  assert.equal(v.ok, true, JSON.stringify(v.errors));
  for (const pe of r.draft.sessions.flatMap((s) => s.exercises)) {
    assert.ok(pe.id && pe.sets > 0);
    assert.ok(r.perche[pe.id], 'ogni prescrizione ha il suo perché');
  }
});

test('generatore: ordine della seduta (salti prima della forza, prevenzione in fondo)', () => {
  const r = generaBozza({ profilo: profilo(), esercizi: CATALOGO, opzioni: { sedute: 2 } });
  for (const s of r.draft.sessions) {
    const cat = s.exercises.map((pe) => CATALOGO_MAP.get(pe.exerciseId).categoria);
    const primaForza = cat.indexOf('forza');
    const ultimoSalto = cat.lastIndexOf('pliometria');
    if (primaForza >= 0 && ultimoSalto >= 0) assert.ok(ultimoSalto < primaForza, `${s.name}: ${cat.join(',')}`);
  }
});

test('generatore: attrezzatura, esercizi evitati e livello del principiante sono rispettati', () => {
  const attrezzatura = ['manubri', 'banda', 'corpo-libero'];
  const p = profilo({ attrezzatura, esperienzaPalestra: 'Nessuna o quasi', eserciziEvitati: ['goblet_squat', 'copenhagen'] });
  const r = generaBozza({ profilo: p, esercizi: CATALOGO, opzioni: { sedute: 2 } });
  for (const id of ids(r)) {
    const e = CATALOGO_MAP.get(id);
    assert.notEqual(statoAttrezzatura(e, attrezzatura), 'manca', id);
    assert.ok((e.level || 1) <= 2, `${id} livello ${e.level}`);
  }
  assert.ok(!ids(r).includes('goblet_squat') && !ids(r).includes('copenhagen'));
  assert.ok(r.spiegazione.some((t) => /evitare/.test(t)));
});

test('generatore: con poco tempo toglie prima gli accessori, mai la prevenzione', () => {
  const lunga = generaBozza({ profilo: profilo(), esercizi: CATALOGO, opzioni: { sedute: 1, minuti: 240 } });
  const corta = generaBozza({ profilo: profilo(), esercizi: CATALOGO, opzioni: { sedute: 1, minuti: 45 } });
  const exMap = new Map(CATALOGO.map((e) => [e.id, e]));
  assert.ok(durataSeduta(corta.draft.sessions[0], exMap).minuti <= durataSeduta(lunga.draft.sessions[0], exMap).minuti);
  const prev = (r) => ids(r).filter((id) => ['hamstring', 'adductor'].includes(CATALOGO_MAP.get(id).pattern)).length;
  assert.equal(prev(corta), prev(lunga));
  assert.ok(corta.spiegazione.some((t) => /45 minuti/.test(t)));
});

test('generatore: le priorità aggiungono esercizi che le allenano', () => {
  const senza = generaBozza({ profilo: profilo(), esercizi: CATALOGO, opzioni: { sedute: 2 } });
  const con = generaBozza({ profilo: profilo(), esercizi: CATALOGO, opzioni: { sedute: 2, priorita: ['frenata'] } });
  const quanti = (r) => ids(r).filter((id) => qualitaDi(CATALOGO_MAP.get(id)).has('frenata')).length;
  assert.ok(quanti(con) > quanti(senza));
  assert.ok(con.spiegazione.some((t) => /Priorità/.test(t)));
});

test('generatore: i giorni evitano la partita e il giorno prima, se possibile', () => {
  const r = generaBozza({ profilo: profilo({ giorniPartita: [7] }), esercizi: CATALOGO, opzioni: { sedute: 2, giorni: [2, 4, 6] } });
  const giorni = r.draft.sessions.flatMap((s) => s.weekdays);
  assert.deepEqual(giorni, [2, 4]);
  const senzaGiorni = generaBozza({ profilo: profilo(), esercizi: CATALOGO, opzioni: { sedute: 2 } });
  assert.ok(senzaGiorni.draft.sessions.every((s) => s.weekdays.length === 0));
});

test('generatore: con un catalogo senza esercizi adatti dichiara i posti vuoti invece di inventare', () => {
  const pochi = CATALOGO.filter((e) => e.categoria !== 'pliometria');
  const r = generaBozza({ profilo: profilo(), esercizi: pochi, opzioni: { sedute: 1 } });
  assert.ok(r.vuoti.includes('salto verticale'));
  assert.ok(r.spiegazione.some((t) => /non riempiti/.test(t)));
});

// 0.43.0: con il riordino per giorno le sedute cambiano nome; le spiegazioni scritte prima devono usare i nomi finali,
// e i tagli per il tempo non lasciano alla prevenzione la serie in più della priorità mentre i principali scendono al minimo.
test('generatore: nomi delle sedute nel «Perché così» uguali a quelli finali, tagli per il tempo equilibrati', () => {
  const pr = profilo({
    esperienzaPalestra: '1–3 anni', sport: 'Ultimate', faseStagione: 'Preparazione', obiettivoPrimario: 'Prestazione nello sport',
    priorita: ['potenza', 'frenata', 'prevenzione'], giorniSettimana: 3, minutiSeduta: 60, giorniDisponibili: [1, 3, 5],
    attrezzatura: ['corpo-libero', 'bilanciere', 'rack', 'manubri', 'kettlebell', 'panca', 'box', 'banda', 'cavo', 'palla-medica'],
    giorniCampo: [2, 4], giorniPartita: [7],
  });
  const r = generaBozza({ profilo: pr, esercizi: CATALOGO, opzioni: {} });
  const perNome = new Map(r.draft.sessions.map((s) => [s.name, new Set(s.exercises.map((pe) => CATALOGO_MAP.get(pe.exerciseId).name))]));
  const testi = [...r.spiegazione, ...r.correzioni].join('\n');
  // ogni «Seduta X: … Nome esercizio» parla di un esercizio che sta davvero in quella seduta (o che è stato tolto)
  for (const m of testi.matchAll(/Seduta ([A-D]): ([^;\n]+)/g)) {
    const presenti = perNome.get(`Seduta ${m[1]}`);
    const citati = CATALOGO.filter((e) => m[2].includes(e.name) && !m[2].includes(`tolto ${e.name}`) && !m[2].includes(`aggiunto ${e.name}`));
    const lunghi = citati.filter((e) => !citati.some((f) => f !== e && f.name.includes(e.name)));
    for (const e of lunghi) assert.ok(presenti.has(e.name), `«${e.name}» citato in Seduta ${m[1]} ma non c'è`);
  }
  const tagli = r.spiegazione.find((t) => t.startsWith('Per stare nei')) || '';
  for (const parte of tagli.replace(/^Per stare nei \d+ minuti: /, '').split('; ')) {
    const voci = parte.replace(/^Seduta [A-D]: /, '').split(', ').map((v) => v.replace(/ con .* in meno\.?$/, ''));
    assert.equal(new Set(voci).size, voci.length, `tagli ripetuti invece che sommati: ${parte}`);
  }
  const pes = r.draft.sessions.flatMap((s) => s.exercises.map((pe) => ({ pe, ex: CATALOGO_MAP.get(pe.exerciseId) })));
  const minPrincipali = Math.min(...pes.filter((x) => x.pe.ruolo === 'principale' || x.ex.ruolo === 'principale').map((x) => x.pe.sets));
  for (const x of pes.filter((y) => y.ex.categoria === 'prevenzione')) {
    assert.ok(!(x.pe.sets > 3 && minPrincipali <= 2), `${x.ex.name} a ${x.pe.sets} serie mentre un principale è a ${minPrincipali}`);
  }
});

test('generatore (0.49): con tre sedute per chi gioca le gambe hanno squat e stacco, il Nordic c’è e le sedute sono bilanciate', () => {
  const r = generaBozza({ profilo: profilo({ sport: 'Ultimate', priorita: ['potenza', 'prevenzione'], esperienzaPalestra: '1–3 anni' }), esercizi: CATALOGO, opzioni: { sedute: 3, minuti: 75 } });
  const tutti = ids(r);
  assert.ok(tutti.some((id) => ['trap_bar_deadlift', 'rdl', 'deadlift'].includes(id)), `la forza d'anca è uno stacco: ${tutti.join(' ')}`);
  assert.ok(tutti.includes('nordic_curl'), 'il Nordic è nella scheda');
  const spinte = r.draft.sessions.filter((s) => s.exercises.some((pe) => CATALOGO_MAP.get(pe.exerciseId).pattern === 'push')).length;
  assert.ok(spinte >= 2, `spinta in almeno due sedute (${spinte})`);
  const n = r.draft.sessions.map((s) => s.exercises.length);
  assert.ok(Math.max(...n) - Math.min(...n) <= 1, `sedute simili per numero di esercizi (${n.join(', ')})`);
  assert.ok(!r.controlli.some((c) => c.id === 'gambe-frequenza'), 'la bozza non ha il difetto che il controllo segnala');
});
