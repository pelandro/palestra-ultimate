// Revisione del motore (0.61): gli obiettivi scritti in docs/CONFRONTO_SCHEDE.md, su profili inventati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generaBozza } from '../public/js/core/generatore.js';
import { emptyProfile } from '../public/js/core/profile.js';
import { CATALOGO, CATALOGO_MAP as M } from '../public/js/core/catalog.js';
import { contattiSettimana } from '../public/js/core/volume.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { volumeFrazionario } from '../public/js/core/muscoli.js';
import { p } from '../public/js/core/parametri.js';

const ESPERIENZE = ['Nessuna o quasi', '1–3 anni', 'Più di 3 anni'];
const ULTIMATE = { sport: 'Ultimate', giorniCampo: [1, 3], giorniPartita: [6], obiettivoPrimario: 'Prestazione nello sport', faseStagione: 'Preparazione' };
const crea = (x, opzioni = {}) => {
  const r = generaBozza({ profilo: { ...emptyProfile(), ...x }, esercizi: CATALOGO, opzioni });
  const settimana = { sessions: r.draft.sessions.map((s) => ({ ...s, weekdays: [1] })) };
  const voci = settimana.sessions.flatMap((s) => s.exercises.map((pe) => ({ s, pe, ex: M.get(pe.exerciseId) })));
  return { r, voci, in: (f) => settimana.sessions.filter((s) => s.exercises.some((pe) => f(M.get(pe.exerciseId)))).length,
    contatti: contattiSettimana(settimana, M), vol: volumeFrazionario(settimana, M).muscoli, minuti: r.draft.sessions.map((s) => durataSeduta(s, M).minuti), testo: [...r.spiegazione, ...r.correzioni].join('\n') };
};

test('da 30 minuti in su resta sempre almeno una spinta e una tirata, nel tempo disponibile', () => {
  for (const obiettivoPrimario of ['Forma fisica generale', 'Massa muscolare', 'Forza', 'Prestazione nello sport']) for (const sport of ['Ultimate', 'Nessuno sport']) {
    for (const esperienzaPalestra of ESPERIENZE) for (const giorniSettimana of [1, 2, 3]) for (const minutiSeduta of [30, 45, 60]) {
      const b = crea({ sport, obiettivoPrimario, esperienzaPalestra, giorniSettimana, minutiSeduta });
      const chi = `${sport} ${obiettivoPrimario} ${esperienzaPalestra} ${giorniSettimana}x${minutiSeduta}`;
      for (const pattern of ['push', 'pull']) assert.ok(b.in((e) => e.categoria === 'forza' && e.pattern === pattern) >= 1, `${chi}: manca ${pattern}`);
      if (sport !== 'Ultimate' || minutiSeduta >= 45) assert.ok(b.minuti.every((m) => m <= minutiSeduta), `${chi}: ${b.minuti}`);
    }
  }
});

test('salti: con due sedute da un\'ora si parte da almeno 40 contatti, senza superare 60, e mai dai più difficili', () => {
  for (const esperienzaPalestra of ESPERIENZE.slice(1)) for (const giorniSettimana of [2, 3]) for (const minutiSeduta of [60, 75]) {
    const b = crea({ ...ULTIMATE, esperienzaPalestra, giorniSettimana, minutiSeduta });
    assert.ok(b.contatti >= p('plio.contattiSettimanaMin') && b.contatti <= p('plio.contattiSettimanaMax'), `${esperienzaPalestra} ${giorniSettimana}x${minutiSeduta}: ${b.contatti}`);
    for (const { ex } of b.voci.filter((v) => v.ex.categoria === 'pliometria')) assert.ok((ex.level || 1) <= p('plio.livelloPartenza'), ex.name);
  }
  // chi li fa già li tiene
  const b = crea({ ...ULTIMATE, esperienzaPalestra: 'Più di 3 anni', giorniSettimana: 3, minutiSeduta: 75 }, { continuita: ['depth_jump'] });
  assert.ok(b.voci.some((v) => v.pe.exerciseId === 'depth_jump'));
});

test('prevenzione: due volte a settimana prima della stagione, una in stagione; se non ci sta si dice dove farla', () => {
  for (const giorniSettimana of [2, 3]) {
    const prep = crea({ ...ULTIMATE, esperienzaPalestra: '1–3 anni', giorniSettimana, minutiSeduta: 90 });
    const inn = crea({ ...ULTIMATE, faseStagione: 'In stagione', esperienzaPalestra: '1–3 anni', giorniSettimana, minutiSeduta: 90 });
    for (const pattern of ['adductor', 'hamstring']) {
      assert.ok(prep.in((e) => e.pattern === pattern) >= 2, `${pattern} in preparazione`);
      assert.equal(inn.in((e) => e.pattern === pattern), 1, `${pattern} in stagione`);
    }
  }
  const corta = crea({ ...ULTIMATE, esperienzaPalestra: '1–3 anni', giorniSettimana: 2, minutiSeduta: 45 });
  assert.match(corta.testo, /seconda dose di .*riscaldamento in campo/);
});

test('Ultimate e massa: petto e dorsali prima delle braccia, mai due curl', () => {
  for (const esperienzaPalestra of ESPERIENZE.slice(1)) for (const giorniSettimana of [3, 4]) for (const minutiSeduta of [60, 75, 90]) {
    const b = crea({ ...ULTIMATE, obiettiviSecondari: ['massa'], esperienzaPalestra, giorniSettimana, minutiSeduta });
    // il petto può restare mezza serie sotto: le tirate contano a metà anche per i bicipiti
    for (const m of ['petto', 'dorsali']) assert.ok((b.vol[m] || 0) + 1 >= b.vol.bicipiti, `${esperienzaPalestra} ${giorniSettimana}x${minutiSeduta}: ${m} ${b.vol[m]}, bicipiti ${b.vol.bicipiti}`);
    assert.ok(b.voci.filter((v) => v.ex.pattern === 'arms' && /curl/i.test(v.ex.name)).length <= 1);
  }
});

test('forza: stesso squat, stacco e panca in due sedute (una pesante e una moderata), non oltre tre serie quando si ripetono', () => {
  const b = crea({ sport: 'Nessuno sport', obiettivoPrimario: 'Forza', esperienzaPalestra: '1–3 anni', giorniSettimana: 3, minutiSeduta: 75 });
  for (const id of ['back_squat', 'barbell_bench_press']) {
    const volte = b.voci.filter((v) => v.pe.exerciseId === id);
    assert.equal(volte.length, 2, id);
    assert.notEqual(volte[0].pe.repsMax, volte[1].pe.repsMax, `${id}: una pesante e una moderata`);
    assert.ok(volte.every((v) => v.pe.ruolo === 'principale' || v.ex.ruolo === 'principale'));
  }
  const pesanti = b.voci.filter((v) => v.pe.repsMax === p('scopo.forzaRepsMax') && (v.pe.ruolo || v.ex.ruolo) === 'principale');
  assert.ok(pesanti.length && pesanti.every((v) => v.pe.sets <= p('motore.forzaSerieUnica')));
});

test('chi inizia: esercizi ripetuti, poche serie, niente sbarra se c\'è altro, sforzo contenuto ovunque', () => {
  for (const base of [ULTIMATE, { sport: 'Nessuno sport', obiettivoPrimario: 'Forma fisica generale' }]) {
    const b = crea({ ...base, esperienzaPalestra: 'Nessuna o quasi', giorniSettimana: 3, minutiSeduta: 60 });
    const [a, , c] = b.r.draft.sessions.map((s) => new Set(s.exercises.map((e) => e.exerciseId)));
    assert.ok([...c].filter((id) => a.has(id)).length >= c.size - 1, 'la terza seduta ripete la prima');
    assert.ok(!b.voci.some((v) => v.ex.pesoCorporeo && v.ex.pattern === 'pull'));
    for (const v of b.voci) if (v.pe.rpe != null) assert.ok(v.pe.rpe <= p('prescrizione.rpeMaxPrincipiante'), v.ex.name);
    assert.match(b.testo, /Per iniziare/);
  }
  const senza = crea({ sport: 'Nessuno sport', obiettivoPrimario: 'Forza', esperienzaPalestra: 'Nessuna o quasi', giorniSettimana: 2, minutiSeduta: 60 }, { preferiti: ['pull_up'] });
  assert.ok(senza.voci.some((v) => v.pe.exerciseId === 'pull_up'), 'se l\'hai scelta tu resta');
});

test('età: dai 60 anni equilibrio due volte, salita veloce e niente salti senza sport; sotto i 18 un adulto e ripetizioni medie', () => {
  for (const obiettivoPrimario of ['Forma fisica generale', 'Potenza e velocità']) {
    const b = crea({ sport: 'Nessuno sport', eta: 67, obiettivoPrimario, esperienzaPalestra: '1–3 anni', giorniSettimana: 2, minutiSeduta: 60 });
    assert.ok(!b.voci.some((v) => v.ex.categoria === 'pliometria'));
    assert.match(b.testo, /medico/);
    const veloce = b.voci.find((v) => /Sali in fretta/.test(v.pe.intent || ''));
    assert.ok(veloce && veloce.pe.rpe <= p('eta.salitaVeloceRpe') && veloce.pe.repsMax >= p('scopo.moderataRepsMax'));
    if (obiettivoPrimario === 'Forma fisica generale') assert.equal(b.in((e) => e.pattern === 'balance'), 2);
  }
  const g = crea({ ...ULTIMATE, eta: 14, esperienzaPalestra: 'Nessuna o quasi', giorniSettimana: 2, minutiSeduta: 60 });
  assert.match(g.testo, /adulto competente/);
  for (const v of g.voci.filter((x) => x.ex.categoria === 'forza' && x.pe.repsMin)) assert.ok(v.pe.repsMin >= p('scopo.moderataRepsMin'), v.ex.name);
  // senza età non si dice né si cambia nulla
  assert.doesNotMatch(crea(ULTIMATE).testo, /18 anni|60 anni/);
});

test('la scheda dice ciò che non contiene: sprint in campo e attività aerobica', () => {
  assert.match(crea(ULTIMATE).testo, /Sprint: non sono in questa scheda/);
  assert.doesNotMatch(crea({ ...ULTIMATE, fattoAltrove: ['sprint'] }).testo, /Sprint: non sono/);
  assert.match(crea({ sport: 'Nessuno sport', obiettivoPrimario: 'Forma fisica generale' }).testo, /150–300 minuti/);
});
